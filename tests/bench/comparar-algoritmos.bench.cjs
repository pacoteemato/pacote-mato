// Compara algoritmos de roteirização com as MESMAS entregas, mesma malha e mesmo custo (tempo de moto exato na malha).
// Uso: node tests/bench/comparar-algoritmos.bench.cjs <malha.rgraph>
'use strict';
const fs = require('fs'), path = require('path'), E = require('../../js/engine/radian-engine.js');
const b = fs.readFileSync(process.argv[2]), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
let s = 21; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const ponto = (la, lo, r) => { for (let i = 0; i < 2000; i++) { const a = la + (rnd() - .5) * r, o = lo + (rnd() - .5) * r * 1.1; if (M.snap(a, o, 40)) return { lat: a, lon: o }; } return null; };
const C = [[-23.55, -46.50], [-23.60, -46.45], [-23.50, -46.55], [-23.58, -46.57], [-23.52, -46.43], [-23.61, -46.52]];
const gen = (n, centros, raio) => { const pts = [ponto(-23.55, -46.50, 0.02)]; while (pts.length < n + 1) { const c = centros[pts.length % centros.length], p = ponto(c[0], c[1], raio); if (p) pts.push(p); } return pts; };
const custoReal = (pts, ordem) => { let t = 0, m = 0, prev = pts[0]; for (const i of ordem) { const r = M.rota(prev.lat, prev.lon, pts[i].lat, pts[i].lon); if (!r) return { t: Infinity, km: Infinity }; t += r.tempoS; m += r.metros; prev = pts[i]; } return { t: t / 60, km: m / 1000 }; };
const algs = { 'vizinho mais próximo': { somenteVizinho: true }, 'NN + Or-opt + 2-opt': {}, '+ ILS 2 s': { ilsMs: 2000 }, '+ ILS 6 s': { ilsMs: 6000 } };
const cenarios = [['próximas 200', gen(200, [C[0]], 0.08)], ['espalhadas 200', gen(200, C, 0.03)], ['espalhadas 300', gen(300, C, 0.03)]];
console.log('cenário | algoritmo | custo real (min) | km | tempo de cálculo (ms)'); const guardado = {};
for (const [nome, pts] of cenarios) for (const [alg, op] of Object.entries(algs)) { const t0 = Date.now(), mx = M.matrizEsparsa(pts, 12), o = E.otimizarEsparso(M, pts, mx, Object.assign({ limiteMs: 2000 }, op)), ms = Date.now() - t0, r = custoReal(pts, o.ordem); console.log(`${nome} | ${alg} | ${r.t.toFixed(1)} | ${r.km.toFixed(1)} | ${ms}`); if (alg === '+ ILS 2 s') guardado[nome] = { pts, ordem: o.ordem, r }; }
// inserção em rota ativa: remove 10 entregas, reinsere uma a uma na rota existente × reotimizar tudo
console.log('\ninserção de 10 entregas novas numa rota ativa (200 espalhadas): custo extra e tempo');
{ const { pts, ordem, r } = guardado['espalhadas 200']; const novos = []; for (let i = 0; i < 10; i++) novos.push(ponto(C[i % 6][0], C[i % 6][1], 0.03));
  let P = pts.slice(), ord = ordem.slice(); const t0 = Date.now(); let aval = 0; for (const nv of novos) { P.push(nv); const ni = P.length - 1; const ins = E.inserirParada(M, P.slice(0, ni), ord, nv); aval += ins ? ins.avaliadas : 0; if (!ins) { ord.push(ni); continue; } ord.splice(ins.posicao, 0, ni); }
  const tIns = Date.now() - t0, rIns = custoReal(P, ord);
  const t1 = Date.now(), mx = M.matrizEsparsa(P, 12), o = E.otimizarEsparso(M, P, mx, { limiteMs: 2000, ilsMs: 2000 }), tFull = Date.now() - t1, rFull = custoReal(P, o.ordem);
  console.log(`rota original (200): ${r.t.toFixed(1)} min | + 10 inserções: ${rIns.t.toFixed(1)} min (+${(rIns.t - r.t).toFixed(1)}) em ${tIns} ms (${aval} rotas exatas) | reotimizar tudo: ${rFull.t.toFixed(1)} min em ${tFull} ms | diferença da inserção p/ reotimizar: ${(100 * (rIns.t / rFull.t - 1)).toFixed(1)}%`); }
