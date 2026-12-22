'use strict';
// Até 60 paradas a matriz é completa (acima, 40 vizinhas) (todas as distâncias reais): a ordem sai melhor que com 12 vizinhas e nunca pior.
const assert = require('node:assert/strict'), fs = require('node:fs'), zlib = require('node:zlib'), path = require('node:path'); const E = require('../js/engine/radian-engine.js');
assert.equal(E.vizinhasMatriz(61), 61); assert.equal(E.vizinhasMatriz(62), 40); assert.equal(E.vizinhasMatriz(301), 40);
const motor = E.criarMotorDeGrafo(E.abrirGrafo(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'otimizacao/dados/recife.rgraph.gz')))));
let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pts = []; for (let t = 0; t < 50000 && pts.length < 61; t++) { const la = -8.063 + (rnd() - .5) * .03, lo = -34.873 + (rnd() - .5) * .03; if (motor.snap(la, lo, 40)) pts.push({ lat: la, lon: lo }); }
const cheia = motor.matriz(pts), n = cheia.n, custo = o => { const q = [0, ...o]; let c = 0; for (let i = 1; i < q.length; i++) { const v = cheia.tempo[q[i - 1] * n + q[i]]; c += Number.isFinite(v) ? v : 1e7; } return c; };
const op = { temFim: false, limiteMs: 1500, ilsMs: 1500 };
const comp = E.otimizarComRestricoes(motor, pts, motor.matrizEsparsa(pts, E.vizinhasMatriz(pts.length)), op), esp = E.otimizarComRestricoes(motor, pts, motor.matrizEsparsa(pts, 12), op);
assert.equal(comp.exato, true); assert.equal(comp.rodadas, 1, 'matriz completa: uma rodada só');
assert.ok(custo(comp.ordem) <= custo(esp.ordem) * 1.005, 'completa não pode sair pior: ' + Math.round(custo(comp.ordem)) + ' vs ' + Math.round(custo(esp.ordem)));
console.log('PASSOU: matriz completa até 60 paradas (60 paradas em Recife: ' + Math.round(custo(comp.ordem) / 60) + ' min contra ' + Math.round(custo(esp.ordem) / 60) + ' min com 12 vizinhas).');
