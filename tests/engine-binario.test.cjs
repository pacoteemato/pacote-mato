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
// matriz esparsa dividida por linhas (Workers auxiliares) == matriz inteira
{
  const E = require('../js/engine/radian-engine.js'), fs = require('fs'), os = require('os'), path = require('path');
  const nos = [], ways = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) nos.push({ type: 'node', id: 10 * r + c + 1, lat: -23.5 - r * 0.001, lon: -46.6 + c * 0.001 });
  for (let r = 0; r < 6; r++) ways.push({ type: 'way', id: 100 + r, nodes: [0, 1, 2, 3, 4, 5].map(c => 10 * r + c + 1), tags: { highway: 'residential' } });
  for (let c = 0; c < 6; c++) ways.push({ type: 'way', id: 200 + c, nodes: [0, 1, 2, 3, 4, 5].map(r => 10 * r + c + 1), tags: { highway: 'residential' } });
  const m = E.criarMotor({ elements: [...nos, ...ways] }), pts = nos.filter((_, i) => i % 3 === 0).map(n => ({ lat: n.lat, lon: n.lon })), n = pts.length;
  const cheia = m.matrizEsparsa(pts, 5), a = m.matrizEsparsa(pts, 5, undefined, pts.map((_, i) => i).filter(i => i % 2 === 0)), b = m.matrizEsparsa(pts, 5, undefined, pts.map((_, i) => i).filter(i => i % 2 === 1));
  for (let i = 0; i < n; i++) { const f = i % 2 === 0 ? a : b; for (let j = 0; j < n; j++) { assert.equal(f.tempo[i * n + j], cheia.tempo[i * n + j]); assert.equal(f.conhecido[i * n + j], cheia.conhecido[i * n + j]); } }
  console.log('PASSOU: matriz esparsa dividida por linhas = matriz inteira.');
}
