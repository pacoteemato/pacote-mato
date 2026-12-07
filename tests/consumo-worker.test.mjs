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
// 7) REINICIALIZAÇÃO: o estado persiste quando o Durable Object é recriado (eviction/deploy); virada de dia e de mês zeram o que devem
{ const mem = new Map(); const mk = () => { const ctx = { storage: { get: async k => mem.get(k), put: async (k, v) => { mem.set(k, JSON.parse(JSON.stringify(v))); } }, blockConcurrencyWhile: async f => f() }; return new ConsumoDO(ctx, { GEOAPIFY_COTA_DIARIA: '3000' }); };
  const chamar = async (o, rota, corpo) => (await o.fetch(new Request('https://consumo/' + rota, { method: 'POST', body: JSON.stringify(corpo) }))).json();
  let o = mk(); await new Promise(r => setTimeout(r, 5)); const r = await chamar(o, 'reservar', { uid: 'u', tipo: 'rota', creditos: 200, chave: 'p1' }); assert.ok(r.ok); await chamar(o, 'concluir', { reservaId: r.reservaId, status: 200 });
  o = mk(); await new Promise(r => setTimeout(r, 5)); let s = await (await o.fetch(new Request('https://consumo/resumo', { method: 'POST', body: '{}' }))).json(); assert.equal(s.usadoDia, 200, 'reiniciou e manteve o contador');
  // reinício no meio de uma chamada: a reserva persistida expira pelo lease e devolve os créditos (não trava nem duplica cobrança)
  const r2 = await chamar(o, 'reservar', { uid: 'u2', tipo: 'rota', creditos: 100, chave: 'p2' }); assert.ok(r2.ok); o = mk(); await new Promise(r => setTimeout(r, 5)); assert.equal(Object.keys(o.est.reservas).length, 1, 'reserva sobreviveu ao reinício');
  const E = estadoInicial(T0); const a = reservar(E, { uid: 'u', tipo: 'rota', creditos: 100 }, T0); concluir(E, a.reservaId, 200, T0);
  assert.equal(E.usadoDia, 100); reservar(E, { uid: 'u', tipo: 'rota', creditos: 1 }, T0 + 86400_000); assert.equal(E.usadoDia, 1, 'dia novo zera diário'); assert.equal(E.usadoMes, 101, 'mesmo mês mantém o mensal');
  reservar(E, { uid: 'u', tipo: 'rota', creditos: 1 }, Date.UTC(2027, 0, 5)); assert.equal(E.usadoMes, 1, 'mês novo zera o mensal');
  console.log('PASSOU: reinicialização do contador (estado persistido, reserva órfã, virada de dia e mês).'); }
// 8) INDISPONIBILIDADE em todas as formas: exceção, HTTP 500, resposta que não é JSON, e provedor lançando erro (reserva é concluída/devolvida)
{ let chamou = 0; const provedor = async () => { chamou++; return new Response('{}'); };
  for (const falha of [async () => { throw new Error('fora'); }, async () => new Response('erro', { status: 500 }), async () => new Response('<html>', { status: 200 })]) {
    const env = { CONSUMO: { idFromName: () => 'g', get: () => ({ fetch: falha }) } }; const r = await comGuarda(env, { uid: 'u', tipo: 'rota', creditos: 10 }, provedor); assert.equal(r.negado, true); }
  assert.equal(chamou, 0, 'nenhuma chamada paga com o controle indisponível');
  const mem = new Map(); const ctx = { storage: { get: async k => mem.get(k), put: async (k, v) => { mem.set(k, JSON.parse(JSON.stringify(v))); } }, blockConcurrencyWhile: async f => f() }; const objeto = new ConsumoDO(ctx, {}); await new Promise(r => setTimeout(r, 5));
  const env = { CONSUMO: { idFromName: () => 'g', get: () => ({ fetch: (u, i) => objeto.fetch(new Request(u, i)) }) } };
  await assert.rejects(comGuarda(env, { uid: 'u', tipo: 'rota', creditos: 10 }, async () => { throw new Error('rede'); })); assert.equal(Object.keys(objeto.est.reservas).length, 0, 'erro do provedor não deixa reserva presa'); assert.equal(objeto.est.usadoDia, 0, 'e devolve os créditos');
  // requisições duplicadas simultâneas: só uma passa
  let passou = 0; await Promise.all(Array.from({ length: 10 }, () => comGuarda(env, { uid: 'u', tipo: 'rota', creditos: 10, chave: 'igual' }, async () => { await new Promise(r => setTimeout(r, 5)); passou++; return new Response('{}'); })));
  assert.equal(passou, 1, 'dez pedidos idênticos simultâneos → uma chamada paga');
  console.log('PASSOU: indisponibilidade (exceção/500/não-JSON) falha fechada, erro do provedor devolve créditos, 10 duplicadas → 1 chamada.'); }
// 9) CUSTO OPERACIONAL do próprio contador: pedidos negados não gravam no armazenamento; chamada paga = 2 requisições DO + 2 escritas
{ let escritas = 0; const mem = new Map(); const ctx = { storage: { get: async k => mem.get(k), put: async (k, v) => { escritas++; mem.set(k, JSON.parse(JSON.stringify(v))); } }, blockConcurrencyWhile: async f => f() }; const o = new ConsumoDO(ctx, { GEOAPIFY_COTA_DIARIA: '3000' }); await new Promise(r => setTimeout(r, 5));
  const env = { CONSUMO: { idFromName: () => 'g', get: () => ({ fetch: (u, i) => o.fetch(new Request(u, i)) }) } };
  await comGuarda(env, { uid: 'u', tipo: 'rota', creditos: 10, chave: 'a' }, async () => new Response('{}')); assert.equal(escritas, 2, 'uma chamada paga = 2 escritas (reservar + concluir)');
  const antes = escritas; for (let i = 0; i < 500; i++) await comGuarda(env, { uid: 'u', tipo: 'rota', creditos: 99999 }, async () => new Response('{}')); assert.equal(escritas, antes, '500 pedidos negados = 0 escritas');
  console.log('PASSOU: custo operacional do contador (2 req + 2 escritas por chamada paga; negados não escrevem). No teto de 2.700 créditos/dia: ≤ ~5.400 req e ≤ ~5.400 escritas/dia, contra 100.000 e 100.000 da cota gratuita.'); }
