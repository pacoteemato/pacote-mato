import assert from 'node:assert/strict';
import { custos, estadoInicial, reservar, concluir, resumo, tetoOperacional, PADROES, segundosAteMeiaNoiteUTC } from '../cloudflare/consumo/consumo.js';
import { ConsumoDO } from '../cloudflare/consumo/consumo-do.js';
import { comGuarda } from '../cloudflare/consumo/guarda.js';
const T0 = Date.UTC(2026, 11, 7, 10, 0, 0);
// custos conforme regras publicadas
assert.equal(custos.geocodificacao(), 1); assert.equal(custos.rota({ pontos: 12 }), 22); assert.equal(custos.planejador({ locais: 100 }), 1000); assert.equal(custos.planejador({ locais: 5 }), 25);
assert.equal(tetoOperacional(PADROES), 2700);
// 1) teto preventivo, reserva de segurança, alertas 70/85/95 (uma única vez cada)
{ const e = estadoInicial(T0), cfg = { tetoUsuarioDiaFracao: 1, maxReqPorUsuarioMinuto: 1e9, maxSimultaneasGlobal: 1e9, maxSimultaneasPorUsuario: 1e9 }; const disparos = []; let n = 0;
  while (true) { const r = reservar(e, { uid: 'u' + (n % 7), tipo: 'rota', creditos: 100, chave: 'k' + n }, T0 + n, cfg); if (!r.ok) { assert.equal(r.motivo, 'limite_diario'); break; } disparos.push(...r.alertas); concluir(e, r.reservaId, 200, T0 + n); n++; }
  assert.equal(e.usadoDia, 2700); assert.deepEqual(disparos, [0.7, 0.85, 0.95]); assert.ok(e.usadoDia <= PADROES.cotaDiariaOficial - 300, 'reserva de 300 créditos preservada'); }
// 2) limite por usuário e rajada
{ const e = estadoInicial(T0); let ok = 0; for (let i = 0; i < 20; i++) { const r = reservar(e, { uid: 'abusador', tipo: 'rota', creditos: 100, chave: 'a' + i }, T0 + i, { maxSimultaneasPorUsuario: 99, maxSimultaneasGlobal: 99 }); if (r.ok) { ok++; concluir(e, r.reservaId, 200, T0 + i); } else assert.equal(r.motivo, 'limite_usuario_dia'); } assert.equal(ok, 5, '20% de 2700 = 540 → 5 chamadas de 100'); }
{ const e = estadoInicial(T0); let neg = null; for (let i = 0; i < 40; i++) { const r = reservar(e, { uid: 'x', tipo: 'geocodificacao', creditos: 1 }, T0 + i * 10, { maxSimultaneasPorUsuario: 99, maxSimultaneasGlobal: 99 }); if (r.ok) concluir(e, r.reservaId, 200, T0 + i * 10); else { neg = r.motivo; break; } } assert.equal(neg, 'rajada'); }
// 3) duplicadas em andamento e simultaneidade
{ const e = estadoInicial(T0); const a = reservar(e, { uid: 'u', tipo: 'rota', creditos: 10, chave: 'mesma' }, T0); assert.ok(a.ok); assert.equal(reservar(e, { uid: 'v', tipo: 'rota', creditos: 10, chave: 'mesma' }, T0 + 1).motivo, 'duplicada_em_andamento');
  concluir(e, a.reservaId, 200, T0 + 2); assert.ok(reservar(e, { uid: 'v', tipo: 'rota', creditos: 10, chave: 'mesma' }, T0 + 3).ok, 'após concluir, a chave é liberada'); }
{ const e = estadoInicial(T0); const ids = []; for (let i = 0; i < 4; i++) { const r = reservar(e, { uid: 'u' + i, tipo: 'rota', creditos: 5, chave: 'c' + i }, T0); assert.ok(r.ok); ids.push(r.reservaId); } assert.equal(reservar(e, { uid: 'u9', tipo: 'rota', creditos: 5, chave: 'c9' }, T0).motivo, 'simultaneas'); }
// 4) falha do provedor devolve créditos; 429 do provedor bloqueia o dia; 4xx mantém cobrança; lease expira
{ const e = estadoInicial(T0); let r = reservar(e, { uid: 'u', tipo: 'rota', creditos: 40 }, T0); concluir(e, r.reservaId, 503, T0); assert.equal(e.usadoDia, 0);
  r = reservar(e, { uid: 'u', tipo: 'rota', creditos: 40 }, T0); concluir(e, r.reservaId, 400, T0); assert.equal(e.usadoDia, 40);
  r = reservar(e, { uid: 'u', tipo: 'rota', creditos: 40 }, T0); const c = concluir(e, r.reservaId, 429, T0); assert.ok(c.bloqueioAteMeiaNoite); const neg = reservar(e, { uid: 'z', tipo: 'geocodificacao', creditos: 1 }, T0 + 5); assert.equal(neg.motivo, 'provedor_esgotado'); assert.ok(neg.retryAfterS > 0 && neg.modoAlternativo === 'local');
  assert.ok(reservar(e, { uid: 'z', tipo: 'geocodificacao', creditos: 1 }, T0 + 86400_000).ok, 'novo dia UTC libera'); }
{ const e = estadoInicial(T0); reservar(e, { uid: 'u', tipo: 'rota', creditos: 50 }, T0); assert.equal(e.usadoDia, 50); reservar(e, { uid: 'w', tipo: 'rota', creditos: 1 }, T0 + PADROES.leaseMs + 1); assert.equal(e.usadoDia, 1, 'reserva abandonada expira e devolve'); }
assert.equal(reservar(estadoInicial(T0), { uid: 'u', tipo: 'planejador', creditos: 5000 }, T0).motivo, 'pedido_grande_demais');
// 5) CONCORRÊNCIA: 300 pedidos simultâneos contra o Durable Object nunca ultrapassam o teto
{ const mem = new Map(); const ctx = { storage: { get: async k => { await null; return mem.get(k); }, put: async (k, v) => { await null; mem.set(k, JSON.parse(JSON.stringify(v))); } }, blockConcurrencyWhile: async f => f() };
  const objeto = new ConsumoDO(ctx, { GEOAPIFY_COTA_DIARIA: '3000', CONSUMO_FRACAO: '0.9' }); await new Promise(r => setTimeout(r, 5));
  // modela o input gate do Cloudflare: uma requisição por vez
  let fila = Promise.resolve(); const stub = { fetch: (u, init) => (fila = fila.then(() => objeto.fetch(new Request(u, init)))) };
  const env = { CONSUMO: { idFromName: () => 'g', get: () => stub } };
  let liberados = 0, negados = 0, pendentes = []; const cfgOrig = objeto.est;
  for (let i = 0; i < 300; i++) pendentes.push(comGuarda(env, { uid: 'U' + (i % 40), tipo: 'rota', creditos: 100, chave: 'k' + i }, async () => { await new Promise(r => setTimeout(r, 1)); return new Response('{}', { status: 200 }); }).then(r => r.negado ? negados++ : liberados++));
  await Promise.all(pendentes); const s = await (await stub.fetch('https://consumo/resumo', { method: 'POST', body: '{}' })).json();
  assert.ok(s.usadoDia <= 2700, 'nunca passa do teto: ' + s.usadoDia); assert.ok(liberados <= 27 && liberados >= 1, 'liberados=' + liberados); assert.equal(liberados + negados, 300); assert.equal(s.emAndamento, 0);
  // contador indisponível → falha fechada (não chama o provedor pago)
  let chamou = false; const quebrado = { CONSUMO: { idFromName: () => 'g', get: () => ({ fetch: async () => { throw new Error('DO fora do ar'); } }) } };
  const r = await comGuarda(quebrado, { uid: 'u', tipo: 'rota', creditos: 10 }, async () => { chamou = true; return new Response('{}'); }); assert.equal(r.negado, true); assert.equal(chamou, false); assert.equal(r.corpo429.modo, 'local');
  console.log('PASSOU: custos, teto 2.700 + reserva 300, alertas 70/85/95, usuário/rajada/duplicada/simultâneas, falhas do provedor, 300 requisições concorrentes (liberadas ' + liberados + ', negadas ' + negados + ', gasto ' + s.usadoDia + '), falha fechada.'); }
// 6) ondas de requisições simultâneas até esgotar: o gasto fecha no teto, nunca acima
{ const mem = new Map(); const ctx = { storage: { get: async k => mem.get(k), put: async (k, v) => { mem.set(k, JSON.parse(JSON.stringify(v))); } }, blockConcurrencyWhile: async f => f() };
  const objeto = new ConsumoDO(ctx, { GEOAPIFY_COTA_DIARIA: '3000', CONSUMO_FRACAO: '0.9' }); await new Promise(r => setTimeout(r, 5));
  let fila = Promise.resolve(); const stub = { fetch: (u, init) => (fila = fila.then(() => objeto.fetch(new Request(u, init)))) }; const env = { CONSUMO: { idFromName: () => 'g', get: () => stub } };
  let negou = null, onda = 0; while (!negou && onda < 200) { const rs = await Promise.all(Array.from({ length: 4 }, (_, i) => comGuarda(env, { uid: 'U' + ((onda * 4 + i) % 60), tipo: 'rota', creditos: 100, chave: 'o' + onda + '_' + i }, async () => new Response('{}', { status: 200 })))); negou = rs.find(r => r.negado && r.corpo429.motivo === 'limite_diario'); onda++; }
  const s = await (await stub.fetch('https://consumo/resumo', { method: 'POST', body: '{}' })).json(); assert.ok(negou, 'chegou ao teto'); assert.ok(s.usadoDia <= 2700 && s.usadoDia >= 2600, 'gasto final ' + s.usadoDia); assert.deepEqual(s.alertasDisparados, [0.7, 0.85, 0.95]);
  console.log('PASSOU: ondas concorrentes fecham em ' + s.usadoDia + '/2700 (reserva de 300 intacta), alertas ' + s.alertasDisparados.join('/')); }
