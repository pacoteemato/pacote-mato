'use strict';
const assert = require('node:assert/strict'), E = require('../js/engine/radian-engine.js');
// malha 12x12 com algumas mãos únicas e uma conversão proibida; compara motor direto × motor aberto do pacote binário
const el = []; const N = 12, id = (i, j) => 1 + i * N + j; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) el.push({ type: 'node', id: id(i, j), lat: -23.5 + i * 0.0009, lon: -46.7 + j * 0.0009 });
let w = 1000; for (let i = 0; i < N; i++) el.push({ type: 'way', id: w++, nodes: Array.from({ length: N }, (_, j) => id(i, j)), tags: { highway: 'residential', name: 'Rua ' + i, ...(i % 4 === 1 ? { oneway: 'yes' } : {}) } });
for (let j = 0; j < N; j++) el.push({ type: 'way', id: w++, nodes: Array.from({ length: N }, (_, i) => id(i, j)), tags: { highway: 'tertiary', name: 'Av ' + j } });
el.push({ type: 'relation', id: 9, tags: { type: 'restriction', restriction: 'no_left_turn' }, members: [{ type: 'way', role: 'from', ref: 1000 + 2 }, { type: 'node', role: 'via', ref: id(2, 3) }, { type: 'way', role: 'to', ref: 1000 + N + 3 }] });
const direto = E.criarMotor({ elements: el }), g = E.abrirGrafo(E.serializarGrafo(E.construirGrafo({ elements: el }))), bin = E.criarMotorDeGrafo(g);
assert.deepEqual(bin.stats, direto.stats); const pts = [[-23.5 + 0.0003, -46.7 + 0.0002], [-23.5 + 0.0095, -46.7 + 0.0090], [-23.5 + 0.0051, -46.7 + 0.0012], [-23.5 + 0.0020, -46.7 + 0.0100], [-23.5 + 0.0085, -46.7 + 0.0040]].map(([lat, lon]) => ({ lat, lon }));
const m1 = direto.matriz(pts), m2 = bin.matriz(pts); for (let k = 0; k < m1.tempo.length; k++) { const a = m1.tempo[k], b = m2.tempo[k]; assert.ok((a === Infinity && b === Infinity) || Math.abs(a - b) / (a || 1) < 1e-4, `matriz ${k}: ${a} vs ${b}`); }
const r1 = direto.rota(pts[0].lat, pts[0].lon, pts[1].lat, pts[1].lon), r2 = bin.rota(pts[0].lat, pts[0].lon, pts[1].lat, pts[1].lon); assert.ok(Math.abs(r1.tempoS - r2.tempoS) < 0.5); assert.equal(r1.pontos.length, r2.pontos.length);
assert.equal(bin.snap(pts[2].lat, pts[2].lon, 60).no, direto.snap(pts[2].lat, pts[2].lon, 60).no);
console.log('PASSOU: pacote binário da malha (.rgraph) reproduz matriz, rota, snap e restrições do motor direto.');
