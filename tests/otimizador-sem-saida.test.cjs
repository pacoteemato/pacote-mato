'use strict';
// Caso real (ruas de São Paulo, tests/otimizacao/dados): uma das 300 paradas fica em fim de rua de mão única (não se sai dela).
// Antes, o otimizador a deixava no meio da sequência e a rota saía com um trecho sem caminho (custo infinito).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), E = require('../js/engine/radian-engine.js');
const motor = E.criarMotorDeGrafo(E.abrirGrafo(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'otimizacao/dados/sp.rgraph.gz')))));
let s = 7 + 300; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pts = [];
for (let t = 0; t < 200000 && pts.length < 301; t++) { const la = -23.54 + (rnd() - .5) * .034, lo = -46.575 + (rnd() - .5) * .034; if (motor.snap(la, lo, 40)) pts.push({ lat: la, lon: lo }); }
const mx = motor.matrizEsparsa(pts, 12), r = E.otimizarComRestricoes(motor, pts, mx, { limiteMs: 800, ilsMs: 600 }), seq = [0, ...r.ordem];
let falhas = 0; for (let i = 1; i < seq.length; i++) if (!motor.rota(pts[seq[i - 1]].lat, pts[seq[i - 1]].lon, pts[seq[i]].lat, pts[seq[i]].lon)) falhas++;
assert.equal(falhas, 0, 'nenhum trecho sem caminho'); assert.ok(Number.isFinite(r.custo) && r.custo < 1e6, 'custo finito'); assert.equal(new Set(r.ordem).size, 300);
console.log('otimizador sem saída OK');
