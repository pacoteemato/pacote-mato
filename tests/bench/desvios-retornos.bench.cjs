// Investiga retornos/desvios: trechos CURTOS em linha reta (<500 m) cujo caminho real é muito maior (mão única, avenidas separadas por canteiro, barreiras).
// Uso: node tests/bench/desvios-retornos.bench.cjs <malha.rgraph> <entregas.csv>
'use strict';
const fs = require('fs'), E = require('../../js/engine/radian-engine.js');
const b = fs.readFileSync(process.argv[2]), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
const pts = fs.readFileSync(process.argv[3], 'utf8').trim().split(/\r?\n/).slice(1).map(l => { const c = l.split(','); return { lat: +c[1], lon: +c[2] }; });
const mx = M.matrizEsparsa(pts, 12), o = E.otimizarEsparso(M, pts, mx, { limiteMs: 2000, ilsMs: 1500 }), seq = [0, ...o.ordem]; let curtos = 0, ruins = 0, extraM = 0, totM = 0; const pior = [];
for (let i = 1; i < seq.length; i++) { const a = pts[seq[i - 1]], c = pts[seq[i]], h = E.haversine(a.lat, a.lon, c.lat, c.lon), r = M.rota(a.lat, a.lon, c.lat, c.lon); if (!r) continue; totM += r.metros;
  if (h < 500) { curtos++; if (r.metros > 2.5 * h + 150) { ruins++; extraM += r.metros - h; pior.push([h | 0, r.metros | 0]); } } }
pior.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
console.log(`trechos da rota: ${seq.length - 1} | curtos (<500 m em linha reta): ${curtos} | com desvio grande (caminho > 2,5× + 150 m): ${ruins} (${(100 * ruins / Math.max(1, curtos)).toFixed(0)}% dos curtos) | metros extras nesses desvios: ${(extraM / 1000).toFixed(1)} km de ${(totM / 1000).toFixed(1)} km (${(100 * extraM / totM).toFixed(1)}%)`);
console.log('piores (reta m → caminho m):', pior.slice(0, 6).map(x => x.join('→')).join(' | '));
