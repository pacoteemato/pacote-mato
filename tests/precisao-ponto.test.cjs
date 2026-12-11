'use strict';
// Duas ruas paralelas a ~44 m uma da outra (0,0004° ≈ 44 m): o ponto do endereço cai mais perto da rua errada.
const assert = require('node:assert/strict'), E = require('../js/engine/radian-engine.js');
const el = []; let id = 1, w = 1; const nos = {};
const no = (x, y) => { const k = x + ',' + y; if (!nos[k]) { nos[k] = id++; el.push({ type: 'node', id: nos[k], lat: -23.5 + y * 0.0004, lon: -46.6 + x * 0.001 }); } return nos[k]; };
const via = (pts, nome) => el.push({ type: 'way', id: w++, nodes: pts.map(([x, y]) => no(x, y)), tags: { highway: 'residential', name: nome } });
via([[0, 0], [1, 0], [2, 0], [3, 0]], 'Rua das Flores'); via([[0, 1], [1, 1], [2, 1], [3, 1]], 'Rua dos Cravos'); via([[0, 10], [1, 10], [2, 10], [3, 10]], 'Avenida Longe');
via([[0, 0], [0, 1]], 'Travessa Um'); via([[3, 0], [3, 1]], 'Travessa Dois'); via([[0, 1], [0, 10]], 'Travessa Tres');
const motor = E.criarMotor({ elements: el });
const P = (x, y) => [-23.5 + y * 0.0004, -46.6 + x * 0.001];
// ponto a ~34 m da Rua das Flores e ~10 m da Rua dos Cravos (rua do endereço é Flores)
const [la, lo] = [-23.5 + 0.0003, -46.6 + 0.0015];
const semNome = motor.avaliarPonto(la, lo, {}); assert.equal(semNome.rua, 'Rua dos Cravos', 'sem nome: pega a mais próxima (a errada)');
const comNome = motor.avaliarPonto(la, lo, { nome: 'R. das Flores' }); assert.equal(comNome.rua, 'Rua das Flores', 'com o nome do endereço: escolhe a rua certa'); assert.notEqual(comNome.qualidade, 'alta'); assert.match(comNome.motivo, /escolhida|dela|confirm/);
const errado = motor.avaliarPonto(la, lo, { nome: 'Rua Que Nao Existe' }); assert.equal(errado.qualidade, 'baixa', 'nome que não existe perto: baixa precisão'); assert.match(errado.motivo, /não existe/);
const [a1, o1] = P(1.5, 0); const sobre = motor.avaliarPonto(a1, o1, { nome: 'Rua das Flores' }); assert.equal(sobre.qualidade, 'alta'); assert.ok(sobre.distM < 1);
const meio = motor.avaliarPonto(-23.5 + 0.0002, -46.6 + 0.0015, {}); assert.equal(meio.qualidade, 'media', 'no meio de duas ruas: pede confirmação'); assert.ok(meio.alternativa);
const longe = motor.avaliarPonto(-23.5 + 0.0022, -46.6 + 0.0015, {}); assert.equal(longe.qualidade, 'baixa', 'longe de qualquer rua'); 
const nada = motor.avaliarPonto(-22, -45, {}); assert.equal(nada.qualidade, 'baixa'); assert.equal(nada.rua, '');
console.log('precisão do ponto OK');
