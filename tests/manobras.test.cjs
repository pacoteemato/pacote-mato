'use strict';
const assert = require('node:assert/strict');
const M = require('../js/engine/manobras.js');
// Rota: segue ao norte pela Rua A (3 trechos), vira à direita (leste) na Rua B (2 trechos), depois à esquerda (norte) na Rua C
const la = (k) => -23.5 + k * 0.0005, lo = (k) => -46.6 + k * 0.0005;
const pontos = [[lo(0), la(0)], [lo(0), la(1)], [lo(0), la(2)], [lo(0), la(3)], [lo(1), la(3)], [lo(2), la(3)], [lo(2), la(4)], [lo(2), la(5)]];
const t = { pontos, segNomes: ['Rua A', 'Rua A', 'Rua A', 'Rua B', 'Rua B', 'Rua C', 'Rua C'], segMetros: [55, 55, 55, 51, 51, 55, 55], segTempo: [10, 10, 10, 9, 9, 10, 10] };
const p = M.gerar(t, { destino: 'Parada 1' });
assert.deepEqual(p.map(x => x.instruction.type), ['depart', 'turn', 'turn', 'destination']);
assert.equal(p[1].instruction.modifier, 'right'); assert.match(p[1].instruction.text, /direita na Rua B/);
assert.equal(p[2].instruction.modifier, 'left'); assert.match(p[2].instruction.text, /esquerda na Rua C/);
assert.equal(p[0].from_index, 0); assert.equal(p[0].to_index, 3); assert.equal(p[1].from_index, 3); assert.equal(p[3].from_index, 7);
assert.ok(Math.abs(p[0].distance - 165) < 1e-9 && p.reduce((s, x) => s + x.distance, 0) === 55 * 5 + 51 * 2);
assert.match(p[3].instruction.text, /chegou a Parada 1/);
// curva suave (<25°) na mesma rua não gera passo
const suave = { pontos: [[0, 0], [0, 0.001], [0.0001, 0.002], [0.0001, 0.003]], segNomes: ['X', 'X', 'X'], segMetros: [111, 111, 111], segTempo: [9, 9, 9] };
assert.equal(M.gerar(suave).length, 2);
// retorno em U
const u = { pontos: [[0, 0], [0, 0.001], [0, 0]], segNomes: ['X', 'X'], segMetros: [111, 111], segTempo: [9, 9] };
assert.equal(M.gerar(u)[1].instruction.type, 'uturn');
console.log('PASSOU: manobras curva a curva (partida, direita/esquerda, curva suave ignorada, retorno, chegada).');
