'use strict';
// Avenida de pista dupla: a pista NORTE tem um trecho longo sem nós; a pista SUL tem um nó bem em frente ao endereço.
// O endereço fica junto da pista NORTE. Antes, a parada ia para o nó da pista SUL (mais perto como NÓ); agora vai para a pista NORTE (mais perto como RUA).
const assert = require('node:assert/strict'); const E = require('../js/engine/radian-engine.js');
const n = (id, lat, lon) => ({ type: 'node', id, lat, lon });
const via = (id, nodes, tags) => ({ type: 'way', id, nodes, tags: Object.assign({ highway: 'primary' }, tags) });
const D = 0.00027; // ~30 m entre as pistas
const osm = { elements: [
  n(1, 0, 0), n(2, 0, 0.02),                    // pista norte: leste, um trecho de ~2,2 km sem nós no meio
  n(3, -D, 0.02), n(4, -D, 0.0102), n(5, -D, 0),  // pista sul: oeste, com nó no meio
  via(10, [1, 2], { oneway: 'yes', name: 'Avenida Norte' }), via(11, [3, 4, 5], { oneway: 'yes', name: 'Avenida Sul' }),
  via(12, [2, 3], { name: 'Retorno Leste' }), via(13, [5, 1], { name: 'Retorno Oeste' }) ] };
const motor = E.criarMotor(osm);
const endereco = { lat: 0.00006, lon: 0.0102 }; // ~7 m da pista norte, ~37 m do nó 4 da pista sul, ~1,1 km dos nós da pista norte
motor.configurar({ snapAresta: false }); const antigo = motor.snapParada(endereco.lat, endereco.lon, 1500);
motor.configurar({ snapAresta: true }); const novo = motor.snapParada(endereco.lat, endereco.lon, 1500);
assert.ok(antigo && novo);
assert.ok(novo.distRuaM < 10, 'parada na pista certa (a ' + novo.distRuaM + ' m da rua)');
assert.notEqual(antigo.no, novo.no, 'o nó escolhido mudou de pista');
// o nó novo é o fim do trecho da pista norte (mão única: chega-se por ela)
const r = motor.rota(-D, 0.005, endereco.lat, endereco.lon); assert.ok(r && r.ruas.includes('Avenida Norte'), 'a rota chega pela pista norte: ' + (r && r.ruas.join(' > ')));
// mão dupla: fica na ponta mais próxima do segmento
const m2 = E.criarMotor({ elements: [n(1, 0, 0), n(2, 0, 0.01), n(3, 0.001, 0), via(20, [1, 2], { name: 'Rua A' }), via(21, [1, 3], { name: 'Rua B' })] });
const s2 = m2.snapParada(0.00005, 0.009, 500); assert.ok(s2 && s2.distanciaM < 150, 'ponta mais próxima do trecho');
console.log('PASSOU: parada em avenida de pista dupla fica na pista do endereço (rua mais próxima, não nó mais próximo).');
