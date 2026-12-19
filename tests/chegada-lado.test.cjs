'use strict';
// Chegada: diz de que lado da rua fica o destino (motoboy olha para o lado certo) e a frase da chegada do motor offline não vira "Siga a rota destacada".
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const M = require('../js/engine/manobras.js');
// rua reta para o norte (lon fixa), destino 15 m a leste (direita) / oeste (esquerda) do fim
const t = { pontos: [[-46.6, -23.6], [-46.6, -23.599]], segNomes: ['Rua A'], segMetros: [111], segTempo: [20] };
const dir = M.gerar(t, { destino: 'a parada 2', destinoPonto: { lat: -23.599, lon: -46.6 + 15 / 102000 } }).pop().instruction;
assert.equal(dir.modifier, 'right'); assert.equal(dir.text, 'Você chegou à parada 2, à direita');
const esq = M.gerar(t, { destino: 'a parada 2', destinoPonto: { lat: -23.599, lon: -46.6 - 15 / 102000 } }).pop().instruction; assert.equal(esq.modifier, 'left'); assert.match(esq.text, /à esquerda$/);
const frente = M.gerar(t, { destino: 'a parada 2', destinoPonto: { lat: -23.599 + 30 / 110540, lon: -46.6 + 1 / 102000 } }).pop().instruction; assert.equal(frente.modifier, ''); assert.equal(frente.text, 'Você chegou à parada 2');
assert.equal(M.gerar(t, { destino: 'Parada 1' }).pop().instruction.text, 'Você chegou a Parada 1'); // sem ponto: igual a antes
assert.match(M.gerar(t, { idioma: 'en', destinoPonto: { lat: -23.599, lon: -46.6 + 15 / 102000 } }).pop().instruction.text, /on the right$/);
// frase que o app fala/mostra para a chegada do motor offline
const nav = fs.readFileSync(path.join(__dirname, '../js/navegacao/navegacao.js'), 'utf8');
const a = nav.indexOf('  function tipoGeoapifyNormalizado(inst)'), b = nav.indexOf('  function indiceGlobalInstrucao(inst, campo)', a);
const ctx = { window: null }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(nav.slice(a, b).replace(/^  /gm, '') + '\nthis.F=fraseManobra;this.M=tipoVisualManobra;', ctx);
assert.equal(ctx.F({ type: 'destination', modifier: 'right', text: dir.text }, { comRua: true, pontuar: true }), 'Você chegou ao destino, à direita.');
assert.equal(ctx.F({ type: 'destination', modifier: '' }, { comRua: true, pontuar: true }), 'Você chegou ao destino.');
assert.equal(ctx.M({ type: 'destination', modifier: 'left' }), 'chegada');
assert.equal(ctx.F({ type: 'DestinationReachedLeft' }, { comRua: false }), 'Você chegou ao destino, à esquerda');
console.log('PASSOU: chegada diz o lado do destino; motor offline não fala "Siga a rota destacada" na chegada.');
{ // voz "Seu destino está próximo, à direita": lado pela direção do GPS
  const src = nav.replace(/\r\n/g, '\n'), i = src.indexOf('  function ladoDaParada(');
  const lado = new Function('coordenadaValida', src.slice(i, src.indexOf('\n  }\n', i) + 5) + 'return ladoDaParada;')((a, b) => Number.isFinite(+a) && Number.isFinite(+b));
  const pos = { lat: -23.6, lon: -46.6, heading: 0 }, m = 1 / 102000, n = 1 / 110540;
  assert.equal(lado(pos, { latitude: -23.6 + 80 * n, longitude: -46.6 + 20 * m }), 'right');
  assert.equal(lado(pos, { latitude: -23.6 + 40 * n, longitude: -46.6 - 15 * m }), 'left');
  assert.equal(lado(pos, { latitude: -23.6 + 80 * n, longitude: -46.6 + 2 * m }), '', 'em frente: não afirma lado');
  assert.equal(lado({ ...pos, heading: NaN }, { latitude: -23.5, longitude: -46.6 }), '', 'sem rumo: não afirma');
  assert.equal(lado({ ...pos, heading: 90 }, { latitude: -23.6 - 20 * n, longitude: -46.6 + 50 * m }), 'right', 'indo para leste, o sul fica à direita');
  assert.ok(/Seu destino está próximo\$\{txtLado\}/.test(nav), 'a voz usa o lado');
  console.log('PASSOU: voz de chegada diz o lado pela direção do GPS.');
}
