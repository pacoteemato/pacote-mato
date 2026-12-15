'use strict';
// Worker "radian-pontos" com SQL de verdade (node:sqlite), sem Cloudflare, sem rede, sem conta.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { DatabaseSync } = require('node:sqlite'), { pathToFileURL } = require('node:url');
const G = require('../js/geocoder/radian-geocoder.js'), C = require('../js/geocoder/ponto-colaborativo.js');
(async () => {
  const W = await import(pathToFileURL(path.join(__dirname, '../cloudflare/pontos/worker.mjs')).href);
  function novoDB() { const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync(path.join(__dirname, '../cloudflare/pontos/schema.sql'), 'utf8')); const conta = { escritas: 0 };
    const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...args) || null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => { const r = db.prepare(sql).run(...args); conta.escritas += Number(r.changes); return r; }, _x: () => { const r = db.prepare(sql).run(...args); conta.escritas += Number(r.changes); } });
    return { db, conta, DB: { prepare: sql => stmt(sql), batch: async l => { db.exec('BEGIN'); try { l.forEach(s => s._x()); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } } } }; }
  const env = (DB, extra) => Object.assign({ DB, ALLOWED_ORIGINS: 'https://pacoteemato.github.io', SAL_DISPOSITIVO: 'sal-de-teste', LIMITE_DIARIO: '200', MAX_ITENS: '40' }, extra);
  const req = corpo => new Request('https://x/pontos/confirmar', { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) });
  const K = 'doutor joao silva|120|01310100', T = 1_800_000_000, aparelho = n => 'aparelho-anonimo-000' + n;
  const env1 = novoDB(), e1 = env(env1.DB);

  // chave: mesma rua escrita de formas diferentes dá a mesma chave; sem CEP ou número não compartilha
  assert.equal(C.chavePonto(G.normalizarLogradouro, 'R. Dr. João da Silva', 120, '01310-100'), K);
  assert.equal(C.chavePonto(G.normalizarLogradouro, 'RUA DOUTOR JOÃO DA SILVA', '120', '01310100'), K);
  assert.equal(C.chavePonto(G.normalizarLogradouro, 'Rua X', null, '01310100'), null); assert.equal(C.chavePonto(G.normalizarLogradouro, 'Rua X', 5, '123'), null);

  // um aparelho sozinho NUNCA promove, nem repetindo o mesmo ponto
  let r = await W.confirmar(req({ v: 1, d: aparelho(1), itens: [{ k: K, la: -23.5614, lo: -46.6559 }] }), e1, T); assert.equal(r.status, 200); assert.equal(r.corpo.promovidos, 0);
  r = await W.confirmar(req({ v: 1, d: aparelho(1), itens: [{ k: K, la: -23.5614, lo: -46.6559 }] }), e1, T + 10); assert.equal(r.corpo.promovidos, 0);
  assert.equal(env1.db.prepare('SELECT COUNT(*) c FROM pontos').get().c, 0);
  // o segundo aparelho, a 8 m, promove: ponto = mediana dos dois
  r = await W.confirmar(req({ v: 1, d: aparelho(2), itens: [{ k: K, la: -23.56145, lo: -46.65585 }] }), e1, T + 20); assert.equal(r.corpo.promovidos, 1);
  const p = env1.db.prepare('SELECT * FROM pontos WHERE chave = ?').get(K); assert.equal(p.n, 2); assert.ok(W.distM(p, { lat: -23.5614, lon: -46.6559 }) < 10);
  // repetir sem mudar nada não gasta escrita em `pontos`
  const antes = env1.conta.escritas; r = await W.confirmar(req({ v: 1, d: aparelho(2), itens: [{ k: K, la: -23.56145, lo: -46.65585 }] }), e1, T + 30); assert.equal(r.corpo.promovidos, 0); assert.ok(env1.conta.escritas - antes <= 2, 'só confirmação + limite');
  // aparelho que marcou em OUTRA rua (200 m longe) não mexe no ponto nem forma grupo com os outros
  r = await W.confirmar(req({ v: 1, d: aparelho(3), itens: [{ k: K, la: -23.5632, lo: -46.6559 }] }), e1, T + 40); assert.equal(r.corpo.promovidos, 0); const p2 = env1.db.prepare('SELECT * FROM pontos WHERE chave = ?').get(K); assert.equal(p2.n, 2); assert.equal(p2.lat, p.lat);
  // um terceiro concorda: n sobe para 3
  r = await W.confirmar(req({ v: 1, d: aparelho(4), itens: [{ k: K, la: -23.56142, lo: -46.65592 }] }), e1, T + 50); assert.equal(r.corpo.promovidos, 1); assert.equal(env1.db.prepare('SELECT n FROM pontos WHERE chave = ?').get(K).n, 3);
  // dois aparelhos longe um do outro (100 m): nada é promovido
  const K2 = 'rua das flores|10|01001000'; await W.confirmar(req({ v: 1, d: aparelho(1), itens: [{ k: K2, la: -23.55, lo: -46.63 }] }), e1, T); r = await W.confirmar(req({ v: 1, d: aparelho(2), itens: [{ k: K2, la: -23.551, lo: -46.63 }] }), e1, T + 1); assert.equal(r.corpo.promovidos, 0);

  // entradas inválidas: chave ruim, fora do Brasil, número absurdo, JSON quebrado, corpo grande, id curto
  r = await W.confirmar(req({ v: 1, d: aparelho(5), itens: [{ k: 'Rua X|1|1', la: -23, lo: -46 }, { k: K, la: 40, lo: -46 }, { k: K, la: 'abc', lo: 1 }, { k: "x'; DROP TABLE pontos;--|1|01310100", la: -23, lo: -46 }] }), e1, T); assert.equal(r.status, 400);
  assert.equal((await W.confirmar(req('{quebrado'), e1, T)).status, 400); assert.equal((await W.confirmar(req({ v: 1, d: 'curto', itens: [] }), e1, T)).status, 400);
  assert.equal((await W.confirmar(req('x'.repeat(20000)), e1, T)).status, 413); assert.ok(env1.db.prepare('SELECT COUNT(*) c FROM pontos').get().c >= 1);
  // limite diário por aparelho
  const e2 = env(novoDB().DB, { LIMITE_DIARIO: '3' }); const lote = n => ({ v: 1, d: aparelho(9), itens: Array.from({ length: n }, (_, i) => ({ k: 'rua teste|' + (i + 1) + '|01001000', la: -23.55, lo: -46.63 })) });
  r = await W.confirmar(req(lote(5)), e2, T); assert.equal(r.corpo.aceitos, 3); assert.equal(r.corpo.descartados, 2); r = await W.confirmar(req(lote(1)), e2, T + 5); assert.equal(r.status, 429);
  r = await W.confirmar(req(lote(1)), e2, T + 86400); assert.equal(r.status, 200); // no dia seguinte volta
  // delta: só pontos promovidos e mais novos que `desde`
  let d = await W.delta(new URL('https://x/pontos/delta?desde=0'), e1); assert.equal(d.corpo.pontos.length, 1); assert.equal(d.corpo.pontos[0].k, K); assert.equal(d.corpo.pontos[0].n, 3);
  d = await W.delta(new URL('https://x/pontos/delta?desde=' + (T + 100)), e1); assert.equal(d.corpo.pontos.length, 0);
  // privacidade: o banco não tem coluna de nome, telefone ou IP, e o id do aparelho não aparece em claro
  for (const t of ['pontos', 'confirmacoes', 'limite_diario']) for (const col of env1.db.prepare(`PRAGMA table_info(${t})`).all()) assert.ok(!/nome|telefone|fone|ip|email|cpf|cliente/i.test(col.name), col.name);
  assert.ok(!JSON.stringify(env1.db.prepare('SELECT * FROM confirmacoes').all()).includes('aparelho-anonimo'));
  // HTTP: origem não permitida é barrada; rota desconhecida 404
  let h = await W.default.fetch(new Request('https://x/pontos/delta', { headers: { Origin: 'https://site-estranho.com' } }), e1); assert.equal(h.status, 403);
  h = await W.default.fetch(new Request('https://x/pontos/delta', { headers: { Origin: 'https://pacoteemato.github.io' } }), e1); assert.equal(h.status, 200); assert.equal(h.headers.get('Access-Control-Allow-Origin'), 'https://pacoteemato.github.io');
  h = await W.default.fetch(new Request('https://x/outra', { headers: { Origin: 'https://pacoteemato.github.io' } }), e1); assert.equal(h.status, 404);
  // defesa contra aparelhos falsos: no máximo 25 aparelhos diferentes por rede por dia; o IP não fica guardado
  const e3 = env(novoDB().DB, { MAX_APARELHOS_REDE: '25' }); const ipA = '203.0.113.7', um = (n, k) => ({ v: 1, d: 'aparelho-falso-0000' + String(n).padStart(3, '0'), itens: [{ k: k || 'rua falsa|' + n + '|01001000', la: -23.55, lo: -46.63 }] });
  for (let n = 0; n < 25; n++) { r = await W.confirmar(req(um(n)), e3, T, ipA); assert.equal(r.status, 200, 'aparelho ' + n); }
  r = await W.confirmar(req(um(25)), e3, T, ipA); assert.equal(r.status, 429); assert.equal(r.corpo.erro, 'limite_rede');
  r = await W.confirmar(req(um(3, 'outra rua|3|01001000')), e3, T + 5, ipA); assert.equal(r.status, 200, 'aparelho que já usou hoje continua valendo');
  r = await W.confirmar(req(um(25)), e3, T, '198.51.100.9'); assert.equal(r.status, 200, 'outra rede não é afetada');
  r = await W.confirmar(req(um(26)), e3, T + 86400, ipA); assert.equal(r.status, 200, 'no dia seguinte volta');
  assert.equal(await (async () => { const { results } = await e3.DB.prepare("SELECT ip FROM ip_dia").all(); return JSON.stringify(results).includes('203.0.113') || JSON.stringify(results).includes('198.51.100'); })(), false, 'IP em claro não pode ficar no banco');
  assert.equal((await e3.DB.prepare('SELECT COUNT(*) AS c FROM ip_dia WHERE dia < ?').bind(Math.floor(T / 86400)).first()).c, 0);
  console.log('PASSOU: pontos colaborativos (promoção só com 2+ aparelhos, outra rua ignorada, limite diário, delta, privacidade, origem).');
})().catch(e => { console.error(e); process.exit(1); });
