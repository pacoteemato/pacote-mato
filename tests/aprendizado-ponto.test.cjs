'use strict';
// Aprendizado de ponto pelo GPS: dois "celulares" de mentira falam com o Worker de verdade (SQL em memória), sem rede e sem conta.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { DatabaseSync } = require('node:sqlite'), { pathToFileURL } = require('node:url');
const G = require('../js/geocoder/radian-geocoder.js'), C = require('../js/geocoder/ponto-colaborativo.js'), A = require('../js/geocoder/aprendizado-ponto.js');
(async () => {
  const W = await import(pathToFileURL(path.join(__dirname, '../cloudflare/pontos/worker.mjs')).href);
  const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync(path.join(__dirname, '../cloudflare/pontos/schema.sql'), 'utf8'));
  const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...args) || null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => db.prepare(sql).run(...args), _x: () => db.prepare(sql).run(...args) });
  const env = { DB: { prepare: s => stmt(s), batch: async l => { db.exec('BEGIN'); l.forEach(s => s._x()); db.exec('COMMIT'); } }, ALLOWED_ORIGINS: 'https://pacoteemato.github.io', SAL_DISPOSITIVO: 's', LIMITE_DIARIO: '200', MAX_ITENS: '40' };
  const nuvem = (u, init = {}) => W.default.fetch(new Request(u, Object.assign({}, init, { headers: Object.assign({ Origin: 'https://pacoteemato.github.io' }, init.headers || {}) })), env);
  const memoria = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

  // ---- detector ----
  const alvo = { lat: -23.5614, lon: -46.6559 };
  const parado = (t0, seg, d = {}) => { const r = []; for (let s = 0; s <= seg; s += 2) r.push({ lat: alvo.lat + (d.dl || 0) + (s % 4 ? 1e-5 : -1e-5), lon: alvo.lon + (d.dn || 0), at: t0 + s * 1000, accuracy: d.acc == null ? 8 : d.acc, velocidade: d.v == null ? 0.2 : d.v }); return r; };
  let det = A.criarDetector(), ev = []; for (const a of parado(0, 40)) { const e = det.amostra(a); if (e) ev.push(e); } assert.equal(ev.length, 1, 'uma parada = um evento'); assert.ok(A.dist(ev[0], alvo) < 3);
  det = A.criarDetector(); ev = []; for (const a of parado(0, 12)) { const e = det.amostra(a); if (e) ev.push(e); } assert.equal(ev.length, 0, 'parada curta (semáforo) não conta');
  det = A.criarDetector(); ev = []; for (const a of parado(0, 60, { v: 6 })) { const e = det.amostra(a); if (e) ev.push(e); } assert.equal(ev.length, 0, 'andando não conta');
  det = A.criarDetector(); ev = []; for (const a of parado(0, 60, { acc: 80 })) { const e = det.amostra(a); if (e) ev.push(e); } assert.equal(ev.length, 0, 'GPS ruim não decide');
  det = A.criarDetector(); ev = []; for (let s = 0; s < 60; s += 2) { const e = det.amostra({ lat: alvo.lat + s * 4e-5, lon: alvo.lon, at: s * 1000, accuracy: 6, velocidade: 8 }); if (e) ev.push(e); } assert.equal(ev.length, 0);

  // ---- paradas da rota (a "Rua Dr João da Silva" não existe no OSM aqui: o motor é simulado) ----
  const paradaCom = (id, end, lat, lon) => ({ id, enderecoConsulta: end, latitude: lat, longitude: lon });
  const p1 = paradaCom('a', 'Rua Dr João da Silva, 120 - Pinheiros, 01310-100', alvo.lat + 0.0003, alvo.lon), p2 = paradaCom('b', 'Rua das Flores, 55, 01310-100', alvo.lat + 0.01, alvo.lon);
  const ch = p => A.chaveDaParada(G, C, p); assert.equal(ch(p1).chave, 'doutor joao silva|120|01310100');
  assert.equal(A.associarParada({ lat: alvo.lat, lon: alvo.lon }, [p1, p2], ch).parada.id, 'a');                      // a 33 m da entrega "a"
  assert.equal(A.associarParada({ lat: alvo.lat + 0.005, lon: alvo.lon }, [p1, p2], ch), null);                        // longe de todas: ignora
  const vizinha = paradaCom('c', 'Rua das Flores, 57, 01310-100', alvo.lat + 0.0003, alvo.lon + 0.00005);
  assert.equal(A.associarParada({ lat: alvo.lat, lon: alvo.lon }, [p1, vizinha], ch), null, 'duas entregas diferentes coladas: ambíguo');
  const mesma = paradaCom('d', 'Rua Dr João da Silva, 120 apto 2 - Pinheiros, 01310-100', alvo.lat + 0.0003, alvo.lon + 0.00005);
  assert.equal(A.associarParada({ lat: alvo.lat, lon: alvo.lon }, [p1, mesma], ch).chave, 'doutor joao silva|120|01310100', 'dois pacotes no mesmo endereço não são ambíguos');
  assert.equal(ch(paradaCom('x', 'Rua Sem Cep 10', 0, 0)), null);

  // ---- ponta a ponta: dois celulares, motor diz "alta" ----
  const altaSempre = async () => ({ qualidade: 'alta' });
  const celular = (extra) => { const arm = memoria(); return { arm, c: A.iniciar(Object.assign({ url: 'https://worker.exemplo', G, C, armazem: arm, fetchFn: nuvem, avaliarRua: altaSempre, agora: () => 1_800_000_000_000 }, extra)) }; };
  const A1 = celular(), B1 = celular();
  async function parar(cel, lat, lon, paradas) { let r = null; for (const a of parado(0, 40, { dl: lat - alvo.lat, dn: lon - alvo.lon })) { const x = cel.c.amostra(a, paradas); if (x) r = await x; } return r; }
  assert.equal(await parar(A1, alvo.lat, alvo.lon, [p1, p2]), 'guardado'); assert.equal(A1.c.fila.tamanho(), 1);
  const rA = await A1.c.enviar(true); assert.notEqual(A.idAnonimo(A1.arm), A.idAnonimo(B1.arm), 'cada aparelho tem o seu id'); assert.equal(rA.enviados, 1); assert.equal(db.prepare('SELECT COUNT(*) c FROM pontos').get().c, 0, 'um aparelho só não promove');
  assert.equal(await parar(B1, alvo.lat + 0.00005, alvo.lon, [p1, p2]), 'guardado'); assert.equal((await B1.c.enviar(true)).enviados, 1);
  assert.equal(db.prepare('SELECT n FROM pontos').get().n, 2, 'dois aparelhos concordam: promovido');
  assert.equal(await A1.c.atualizarBase(), 1); const pc = A1.c.pontoCompartilhado(p1); assert.ok(pc && pc.n === 2 && A.dist(pc, alvo) < 10);
  assert.equal(A1.c.pontoCompartilhado(p2), null);
  // quem já tem o ponto igual não reenvia
  const A2 = celular({ armazem: A1.arm }); assert.equal(await parar(A2, alvo.lat, alvo.lon, [p1, p2]), 'ja_conhecido'); assert.equal(A2.c.fila.tamanho(), 0);
  // rua não confere (motor diz "media"/"baixa") → descarta; sem motor → descarta; parou longe → ignora
  const C1 = celular({ avaliarRua: async () => ({ qualidade: 'media' }) }); assert.equal(await parar(C1, alvo.lat, alvo.lon, [p1, p2]), 'rua_nao_confere'); assert.equal(C1.c.fila.tamanho(), 0);
  const C2 = celular({ avaliarRua: undefined }); assert.equal(await parar(C2, alvo.lat, alvo.lon, [p1, p2]), 'sem_motor');
  const C3 = celular(); assert.equal(await parar(C3, alvo.lat + 0.004, alvo.lon, [p1, p2]), 'sem_parada');
  // sem URL = inerte (nada é guardado nem enviado)
  const off = A.iniciar({ url: '', G, C, armazem: memoria() }); assert.equal(off.ativo, false); assert.equal(off.pontoCompartilhado(p1), null); assert.equal(await off.atualizarBase(), 0);
  // falha de rede: mantém na fila e adia; 429 adia 6 h
  const F = celular({ fetchFn: async () => { throw new Error('sem rede'); } }); await parar(F, alvo.lat, alvo.lon, [p1, p2]); assert.equal((await F.c.enviar(true)).erro, true); assert.equal(F.c.fila.tamanho(), 1); assert.equal((await F.c.enviar(true)).enviados, 0);
  // fila pequena espera juntar (não gasta envio à toa)
  const L = celular(); await parar(L, alvo.lat, alvo.lon, [p1, p2]); assert.equal((await L.c.enviar(false)).enviados, 0); assert.equal(L.c.fila.tamanho(), 1);
  // o que vai para a nuvem é só chave + coordenada + id anônimo
  const corpo = []; const E = celular({ fetchFn: async (u, init) => { corpo.push(init && init.body); return nuvem(u, init); } }); await parar(E, alvo.lat + 0.00002, alvo.lon, [p1, p2]); await E.c.enviar(true); const j = JSON.parse(corpo[0]); assert.deepEqual(Object.keys(j).sort(), ['d', 'itens', 'v']); assert.deepEqual(Object.keys(j.itens[0]).sort(), ['k', 'la', 'lo']);
  assert.ok(!/joao silva, 120|apto|Pinheiros/i.test(corpo[0]), 'endereço completo não sai do aparelho');
  // o entregador pode desligar: nada é guardado nem enviado, e o que estava na fila é apagado
  let liga = true; const O = celular({ permitido: () => liga }); assert.equal(await parar(O, alvo.lat, alvo.lon, [p1, p2]), 'guardado'); assert.equal(O.c.fila.tamanho(), 1);
  liga = false; assert.equal((await O.c.enviar(true)).desligado, true); assert.equal(O.c.fila.tamanho(), 0, 'desligar apaga a fila');
  assert.equal(await parar(O, alvo.lat + 0.00001, alvo.lon, [p1, p2]), null, 'desligado: nem detecta'); assert.equal(O.c.fila.tamanho(), 0);
  liga = true; assert.equal(await parar(O, alvo.lat, alvo.lon, [p1, p2]), 'guardado', 'ligou de novo: volta a aprender');
  console.log('PASSOU: aprendizado de ponto (detector, associação à entrega, rua, fila, dois aparelhos com o Worker, privacidade, inerte sem URL).');
})().catch(e => { console.error(e); process.exit(1); });
