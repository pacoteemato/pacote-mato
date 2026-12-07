// Qualidade e tempo da otimização: cenários próximos × espalhados, sobre a malha real (.rgraph).
// Uso: node tests/bench/otimizacao-qualidade.bench.cjs <malha.rgraph> [limiteMs] [modulo-engine]
'use strict';
const fs = require('fs'), path = require('path');
const [, , arq, lim = '2000', mod] = process.argv; const E = require(path.resolve(mod || path.join(__dirname, '../../js/engine/radian-engine.js')));
const b = fs.readFileSync(arq), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const ponto = (la, lo, r) => { for (let i = 0; i < 2000; i++) { const a = la + (rnd() - .5) * r, o = lo + (rnd() - .5) * r * 1.1; if (M.snap(a, o, 40)) return { lat: a, lon: o }; } return null; };
function cenario(nome, n, centros, raio) { const pts = [ponto(-23.55, -46.50, 0.02)]; while (pts.length < n + 1) { const c = centros[pts.length % centros.length], p = ponto(c[0], c[1], raio); if (p) pts.push(p); } return { nome, pts }; }
const C = [[-23.55, -46.50], [-23.60, -46.45], [-23.50, -46.55], [-23.58, -46.57], [-23.52, -46.43], [-23.61, -46.52]];
const cen = [cenario('próximas 100 (raio 4 km)', 100, [C[0]], 0.04), cenario('próximas 200 (raio 8 km)', 200, [C[0]], 0.08), cenario('espalhadas 100 (6 bairros)', 100, C, 0.03), cenario('espalhadas 200 (6 bairros)', 200, C, 0.03), cenario('próximas 500', 500, [C[0]], 0.08), cenario('espalhadas 300 (6 bairros)', 300, C, 0.03)];
console.log('cenário | matriz ms | otim ms | custo (min) | km | arcos exatos');
for (const c of cen) { const t0 = Date.now(), mx = M.matrizEsparsa(c.pts, 12), t1 = Date.now(), o = E.otimizarEsparso(M, c.pts, mx, { limiteMs: +lim, ilsMs: +(process.env.ILS || 0) }), t2 = Date.now();
  // distância real da sequência
  const seq = [0, ...o.ordem]; let km = 0; const n = mx.n; for (let q = 1; q < seq.length; q++) km += mx.metros[seq[q - 1] * n + seq[q]]; console.log(`${c.nome} | ${t1 - t0} | ${t2 - t1} | ${(o.custo / 60).toFixed(1)} | ${(km / 1000).toFixed(1)} | ${o.exato}`); }
