/* Referência JS do sequenciador para o porte Kotlin (OtimizadorMatrizTest). Uso: node tests/bench/otimizador-matriz.bench.cjs <pastaSaida> [ilsMs]
 * Grava matriz-<n>.bin (Float64 LE, n×n, assimétrica, temFim) e referencia.json. Medidas de PC, NÃO de celular. */
const fs = require('fs'), path = require('path'), E = require('../../js/engine/radian-engine.js');
const out = process.argv[2]; if (!out) { console.error('informe a pasta de saída'); process.exit(1); } fs.mkdirSync(out, { recursive: true });
const ILS = +process.argv[3] || 3000, ref = { ilsMs: ILS, casos: [] };
for (const n of [22, 102, 202, 502]) {
  let s = 12345 + n; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const P = Array.from({ length: n }, () => [-23.7 + rnd() * 0.3, -46.8 + rnd() * 0.3]);
  const C = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) C[i * n + j] = E.haversine(P[i][0], P[i][1], P[j][0], P[j][1]) * (1.2 + 0.4 * rnd());
  fs.writeFileSync(path.join(out, `matriz-${n}.bin`), Buffer.from(C.buffer));
  const nn = E.otimizarMatriz(C, n, true, { somenteVizinho: true }), ls = E.otimizarMatriz(C, n, true, { limiteMs: 120000 });
  const ils = [0, 1, 2].map(i => { const r = E.otimizarMatriz(C, n, true, { limiteMs: ILS, ilsMs: ILS, semente: i }); return { custo: r.custo, iter: r.iter, ms: r.ms }; });
  ref.casos.push({ n, nn: nn.custo, busca: { custo: ls.custo, ms: ls.ms, passes: ls.passes, ordem: ls.ordem }, ils });
  console.log(`n=${n} NN ${nn.custo.toFixed(0)} | busca local ${ls.custo.toFixed(0)} (${ls.ms} ms) | ILS ${ils.map(x => x.custo.toFixed(0) + '/' + x.iter + 'it').join(' ')}`);
}
fs.writeFileSync(path.join(out, 'referencia.json'), JSON.stringify(ref));
