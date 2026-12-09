'use strict';
// Ponto de partida: GPS frio tem até 3 tentativas; permissão negada desiste na hora; com origem válida, 1 tentativa.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '../js/roteirizacao/roteirizacao.js'), 'utf8').replace(/\r\n/g, '\n');
const ini = src.indexOf('  async function garantirPontoInicialParaOtimizacao()'), fim = src.indexOf('  function preencherRevisaoOtimizacao()');
assert.ok(ini > 0 && fim > ini);
async function rodar(respostas, pontoInicial) {
  let chamadas = 0; const msgs = [];
  const global = { PacoteEMatoLocalizacaoAtual: { obter: () => { const r = respostas[chamadas++]; if (r === 'timeout') return Promise.reject(Object.assign(new Error('t'), { code: 'GEO_TIMEOUT' }));
    if (r === 'negada') return Promise.reject(Object.assign(new Error('n'), { code: 'GEO_NEGADA' })); return Promise.resolve(r); } } };
  const rotaAtual = { pontoInicial };
  const f = new Function('global', 'rotaAtual', 'atualizarProcessamento', 'pontoValido', 'coordenadaValida', 'setTimeout', src.slice(ini, fim) + '\nreturn garantirPontoInicialParaOtimizacao();');
  try { const p = await f(global, rotaAtual, t => msgs.push(t), p => !!p && Number.isFinite(p.lat), (a, b) => Number.isFinite(Number(a)) && Number.isFinite(Number(b)), () => 0);
    return { p, chamadas, msgs }; } catch (e) { return { erro: e.message, chamadas, msgs }; }
}
(async () => {
  const pos = { lat: -23.5, lon: -46.5 };
  let r = await rodar(['timeout', 'timeout', pos], null); assert.equal(r.chamadas, 3); assert.equal(r.p.lat, -23.5); assert.ok(r.msgs.includes('Procurando sinal de GPS'));
  r = await rodar(['timeout', 'timeout', 'timeout'], null); assert.equal(r.chamadas, 3); assert.match(r.erro, /GPS não respondeu/);
  r = await rodar(['negada', pos], null); assert.equal(r.chamadas, 1); assert.match(r.erro, /permissão/);
  r = await rodar(['timeout'], { lat: -23, lon: -46 }); assert.equal(r.chamadas, 1); assert.equal(r.p.lat, -23);
  r = await rodar([pos], null); assert.equal(r.chamadas, 1); assert.equal(r.p.tipo, 'gps');
  console.log('gps-partida-tentativas OK');
})().catch(e => { console.error(e); process.exit(1); });
