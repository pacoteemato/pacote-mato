'use strict';
// Pino aprendido no aparelho: 1 entrega = provisório; 2 que concordam = confirmado; guarda o sentido de chegada (pista) e o motor usa esse sentido.
const assert = require('node:assert/strict');
const P = require('../js/geocoder/pino-local.js'), A = require('../js/geocoder/aprendizado-ponto.js'), G = require('../js/geocoder/radian-geocoder.js'), C = require('../js/geocoder/ponto-colaborativo.js'), E = require('../js/engine/radian-engine.js');
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
{ // guardar, confirmar, ignorar ponto fora, exportar/importar, apagar
  const loja = mem(), p = P.criar(loja), k = 'rua x|10|01001000';
  assert.equal(p.registrar(k, { lat: -23.5, lon: -46.6, rumo: 90 }).status, 'provisorio');
  const r = p.registrar(k, { lat: -23.50005, lon: -46.60005, rumo: 85 }); assert.equal(r.status, 'confirmado'); assert.equal(r.n, 2); assert.ok(Math.abs(r.rumo - 87.5) < 2);
  assert.equal(p.registrar(k, { lat: -23.51, lon: -46.6, rumo: 270 }).n, 2, 'ponto a 1 km não entra na conta');
  assert.deepEqual(p.contar(), { confirmados: 1, provisorios: 0 });
  const arq = p.exportar(), outro = P.criar(mem()); assert.equal(outro.importar(arq), 1); assert.equal(outro.obter(k).status, 'confirmado'); assert.equal(outro.importar(arq), 0, 'importar de novo não duplica');
  assert.throws(() => outro.importar('{"x":1}'), /arquivo_invalido/);
  p.apagarTudo(); assert.equal(p.obter(k), null); assert.equal(P.criar(loja).obter(k), null, 'apagado de verdade');
  assert.equal(P.rumoMedio([10, 190]), null, 'sentidos opostos: não afirma pista');
}
(async () => {
{ // ponta a ponta: o entregador para duas vezes no mesmo lugar → pino confirmado com o rumo de chegada; sem servidor nenhum
  const loja = mem(), local = P.criar(loja); let t = 0;
  const c = A.iniciar({ url: '', local, G, C, armazem: loja, agora: () => t, avaliarRua: async () => ({ qualidade: 'alta' }) });
  assert.equal(c.ativo, true, 'funciona sem servidor (só no aparelho)');
  const parada = { latitude: -10.0, longitude: -50.0, enderecoOriginal: 'Rua das Flores, 10, 01001-000' };
  async function visita() { let r = null; for (let i = 0; i < 4; i++) { t += 3000; c.amostra({ lat: -10.0 + i * 0.0004, lon: -50.0, at: t, accuracy: 5, velocidade: 6, rumo: 0 }, [parada]); } // chegando para o norte
    for (let i = 0; i < 12; i++) { t += 3000; const x = c.amostra({ lat: -10.0001, lon: -50.0, at: t, accuracy: 6, velocidade: 0 }, [parada]); if (x) r = await x; } return r; }
  assert.equal(await visita(), 'guardado_local'); assert.equal(c.pinoLocal(parada).status, 'provisorio');
  await visita(); const pin = c.pinoLocal(parada); assert.equal(pin.status, 'confirmado'); assert.ok(pin.rumo < 5 || pin.rumo > 355, 'rumo de chegada = norte: ' + pin.rumo);
  assert.equal(await c.enviar(true).then(x => x.enviados), 0, 'nada é enviado sem servidor');
}
{ // motor: com o rumo aprendido, a parada vai para a pista desse sentido (avenida de pista dupla, endereço no meio)
  const n = (id, lat, lon) => ({ type: 'node', id, lat, lon }), via = (id, nodes, tags) => ({ type: 'way', id, nodes, tags: Object.assign({ highway: 'primary' }, tags) }), D = 0.00027;
  const m = E.criarMotor({ elements: [n(1, 0, 0), n(2, 0, 0.004), n(3, -D, 0.004), n(4, -D, 0), via(10, [1, 2], { oneway: 'yes', name: 'Pista Leste' }), via(11, [3, 4], { oneway: 'yes', name: 'Pista Oeste' }), via(12, [2, 3], { name: 'R1' }), via(13, [4, 1], { name: 'R2' })] });
  const meio = { lat: -D * 0.45, lon: 0.002 }; // um pouco mais perto da pista norte (leste)
  const sem = m.snapParada(meio.lat, meio.lon, 150), oeste = m.snapParada(meio.lat, meio.lon, 150, 270), leste = m.snapParada(meio.lat, meio.lon, 150, 90);
  assert.equal(sem.aresta, leste.aresta, 'sem rumo: a mais perto (pista leste)');
  assert.notEqual(oeste.aresta, leste.aresta, 'rumo oeste aprendido: vai para a pista oeste');
  const r = m.rota(0, 0.0005, meio.lat, meio.lon, undefined, 270), fim = r && r.pontos[r.pontos.length - 1]; assert.ok(fim && Math.abs(fim[1] + D) < 1e-6, 'a rota termina na pista oeste (a do pino): ' + JSON.stringify(fim));
}
})().then(() => console.log('PASSOU: pino aprendido no aparelho (provisório → confirmado), sentido de chegada e motor na pista certa; sem servidor.')).catch(e => { console.error(e); process.exit(1); });
