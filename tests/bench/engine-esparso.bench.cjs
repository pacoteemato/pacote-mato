'use strict';
// Compara matriz COMPLETA x ESPARSA (k vizinhas + arcos completados sob demanda) no mesmo recorte. Uso: <pinheiros.json|ndjson> [k]
const fs = require('node:fs'), E = require('../../js/engine/radian-engine.js');
const arq = process.argv[2], k = +(process.argv[3] || 12);
const osm = arq.endsWith('.ndjson') ? { elements: fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) } : JSON.parse(fs.readFileSync(arq, 'utf8'));
const motor = E.criarMotor(osm); let s = 42; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const bb = [-23.572, -46.702, 0.029, 0.029]; const noReal = () => { for (;;) { const la = bb[0] + rnd() * bb[2], lo = bb[1] + rnd() * bb[3]; if (motor.snap(la, lo, 40)) return { lat: la, lon: lo }; } };
const ini = { lat: -23.5575, lon: -46.6865 }, linhas = [];
for (const n of [50, 100, 200, 300, 500]) {
  const pts = [ini, ...Array.from({ length: n }, noReal)], N = pts.length;
  let t = process.hrtime.bigint(); const full = motor.matriz(pts); const msFull = Number(process.hrtime.bigint() - t) / 1e6;
  const Cf = Float64Array.from(full.tempo, v => Number.isFinite(v) ? v : 36000); t = process.hrtime.bigint(); const of = E.otimizarMatriz(Cf, N, false, { limiteMs: 3000 }); const msOf = Number(process.hrtime.bigint() - t) / 1e6;
  t = process.hrtime.bigint(); const sp = motor.matrizEsparsa(pts, k); const msSp = Number(process.hrtime.bigint() - t) / 1e6; t = process.hrtime.bigint(); const os = E.otimizarEsparso(motor, pts, sp); const msOs = Number(process.hrtime.bigint() - t) / 1e6;
  const custoReal = ordem => E.custoSequencia(Cf, N, [0, ...ordem]) / 60; let conhecidos = 0; for (let i = 0; i < N * N; i++) conhecidos += sp.conhecido[i];
  linhas.push({ paradas: n, completa_ms: Math.round(msFull + msOf), esparsa_ms: Math.round(msSp + msOs), aceleracao: (((msFull + msOf) / (msSp + msOs))).toFixed(1) + 'x', pares_calc_pct: (100 * conhecidos / (N * N)).toFixed(1) + '%', rodadas: os.rodadas, completa_min: +custoReal(of.ordem).toFixed(1), esparsa_min: +custoReal(os.ordem).toFixed(1), diferenca: (((custoReal(os.ordem) / custoReal(of.ordem)) - 1) * 100).toFixed(2) + '%', exato: os.exato });
}
console.log('k =', k, '| grafo', motor.stats); console.table(linhas);
