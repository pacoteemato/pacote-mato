'use strict';
// PoC do Radian Engine sobre um recorte real do OpenStreetMap (Pinheiros/Vila Madalena, SP). Paradas SINTÉTICAS
// (nós aleatórios da malha) — nenhum dado pessoal. Mesmos dados e restrições em todas as comparações.
// Uso: node tests/bench/engine-poc.bench.cjs <caminho-do-pinheiros.json>
const fs = require('node:fs'), E = require('../../js/engine/radian-engine.js'), L = require('../../js/roteirizacao/otimizador-local.js');
const arq = process.argv[2]; if (!arq) { console.error('informe o JSON do Overpass'); process.exit(1); }
const osm = JSON.parse(fs.readFileSync(arq, 'utf8'));
let t = process.hrtime.bigint(); const m0 = process.memoryUsage().heapUsed;
const motor = E.criarMotor(osm); const msGrafo = Number(process.hrtime.bigint() - t) / 1e6;
console.log('Grafo:', motor.stats, 'construção ' + msGrafo.toFixed(0) + ' ms, heap +' + ((process.memoryUsage().heapUsed - m0) / 1048576).toFixed(0) + ' MB');
let s = 42; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const noReal = () => { for (;;) { const la = -23.572 + rnd() * 0.029, lo = -46.702 + rnd() * 0.029; const sn = motor.snap(la, lo, 40); if (sn) return { lat: la, lon: lo }; } };
const ini = { lat: -23.5575, lon: -46.6865 };
const linhas = [];
for (const n of [20, 50, 80, 100, 150, 200, 300, 500]) {
  const ps = Array.from({ length: n }, noReal); const pts = [ini, ...ps];
  t = process.hrtime.bigint(); const mx = motor.matriz(pts); const msMat = Number(process.hrtime.bigint() - t) / 1e6;
  const N = pts.length; let inalc = 0; for (let i = 0; i < N * N; i++) if (!Number.isFinite(mx.tempo[i])) inalc++;
  // reparar inalcançáveis (ilhas desconectadas) com penalidade alta para a comparação ser possível
  const Ct = Float64Array.from(mx.tempo, v => Number.isFinite(v) ? v : 36000);
  // B: otimizador local atual (haversine) — sequência avaliada na malha real
  const b = L.otimizar(ini, ps, { limiteMs: 1500 }); const ordB = [0, ...b.ordem.map(i => i + 1)];
  // C: Radian Engine (matriz viária)
  const c = E.otimizarMatriz(Ct, N, false, { limiteMs: 3000 });
  const nn = E.otimizarMatriz(Ct, N, false, { somenteVizinho: true });
  const ordC = [0, ...c.ordem], ordNN = [0, ...nn.ordem], ordImp = Array.from({ length: N }, (_, i) => i);
  const km = o => { let x = 0; for (let i = 1; i < o.length; i++) { const v = mx.metros[o[i - 1] * N + o[i]]; x += Number.isFinite(v) ? v : 0; } return x / 1000; };
  const min = o => E.custoSequencia(Ct, N, o) / 60;
  linhas.push({ paradas: n, matriz_ms: Math.round(msMat), otim_C_ms: c.ms, B_haversine_min: +min(ordB).toFixed(0), C_engine_min: +min(ordC).toFixed(0), ganho_C_vs_B: ((1 - min(ordC) / min(ordB)) * 100).toFixed(1) + '%', NN_viario_min: +min(ordNN).toFixed(0), importada_min: +min(ordImp).toFixed(0), B_km: +km(ordB).toFixed(1), C_km: +km(ordC).toFixed(1), pares_inalcancaveis: inalc, heap_MB: +(process.memoryUsage().heapUsed / 1048576).toFixed(0) });
}
console.log('Tempo = soma do tempo de viagem na malha moto (sem tempo de parada). Node ' + process.version + ', i5-6300U.');
console.table(linhas);
