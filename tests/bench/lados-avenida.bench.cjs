// Quanto custa escolher o lado errado da via? Para os trechos curtos com desvio grande da rota otimizada, testa nós alternativos (até 40 m) na origem/destino,
// com penalidade de caminhar (d/1,3 m/s + 20 s se o nó for diferente). Mostra a economia possível se o otimizador "escolhesse o lado" (limite superior, por trecho).
// Uso: node tests/bench/lados-avenida.bench.cjs <malha.rgraph> <entregas.csv>
'use strict';
const fs = require('fs'), E = require('../../js/engine/radian-engine.js');
const b = fs.readFileSync(process.argv[2]), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
const pts = fs.readFileSync(process.argv[3], 'utf8').trim().split(/\r?\n/).slice(1).map(l => { const c = l.split(','); return { lat: +c[1], lon: +c[2] }; });
const mx = M.matrizEsparsa(pts, 12), o = E.otimizarEsparso(M, pts, mx, { limiteMs: 2000, ilsMs: 1500 }), seq = [0, ...o.ordem];
const alt = p => { const vistos = new Map(); for (const [dy, dx] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const la = p.lat + dy * 0.00025, lo = p.lon + dx * 0.00028, s = M.snap(la, lo, 40); if (s && !vistos.has(s.no)) vistos.set(s.no, { lat: la, lon: lo, pen: (dy || dx) ? Math.hypot(dy * 27.8, dx * 25.6) / 1.3 + 20 : 0 }); } return [...vistos.values()]; };
let tot = 0, ganho = 0, trechos = 0, melhorados = 0; const t0 = Date.now();
for (let i = 1; i < seq.length; i++) { const a = pts[seq[i - 1]], c = pts[seq[i]], h = E.haversine(a.lat, a.lon, c.lat, c.lon), r0 = M.rota(a.lat, a.lon, c.lat, c.lon); if (!r0) continue; tot += r0.tempoS;
  if (!(h < 500 && r0.metros > 2.5 * h + 150)) continue; trechos++; let melhor = r0.tempoS;
  for (const A of alt(a)) for (const C of alt(c)) { if (!A.pen && !C.pen) continue; const r = M.rota(A.lat, A.lon, C.lat, C.lon); if (r && r.tempoS + A.pen + C.pen < melhor) melhor = r.tempoS + A.pen + C.pen; }
  if (melhor < r0.tempoS - 1) { melhorados++; ganho += r0.tempoS - melhor; } }
console.log(`rota: ${(tot / 60).toFixed(0)} min | trechos com desvio grande: ${trechos} | melhoram escolhendo outro lado: ${melhorados} | economia possível: ${(ganho / 60).toFixed(1)} min (${(100 * ganho / tot).toFixed(1)}% da rota) [${((Date.now() - t0) / 1000).toFixed(0)} s]`);
