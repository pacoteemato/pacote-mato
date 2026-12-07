'use strict';
const L = require('../../js/roteirizacao/otimizador-local.js');
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const inicio = { lat: -23.55, lon: -46.63 };
const gerar = n => Array.from({ length: n }, () => ({ lat: -23.62 + rnd() * 0.16, lon: -46.72 + rnd() * 0.18 }));
const custo = (ps, ord) => { let c = 0, a = inicio; for (const i of ord) { c += L.haversine(a, ps[i]) * L.FATOR_DESVIO; a = ps[i]; } return c / 1000; };
const meta = { 20: 1000, 50: 2000, 100: 3000, 200: 5000, 300: 10000 };
const rows = [];
for (const n of [10, 20, 50, 80, 100, 150, 200, 300]) {
  const ps = gerar(n), t = process.hrtime.bigint(); const r = L.otimizar(inicio, ps, { limiteMs: 1500 }); const ms = Number(process.hrtime.bigint() - t) / 1e6;
  const nn = L.otimizar(inicio, ps, { somenteVizinhoProximo: true });
  const aleat = custo(ps, ps.map((_, i) => i));
  rows.push({ paradas: n, tempo_ms: +ms.toFixed(0), meta_ms: meta[n] || '-', meta_ok: meta[n] ? ms <= meta[n] : '-', km_local: +custo(ps, r.ordem).toFixed(1), km_vizinho_prox: +custo(ps, nn.ordem).toFixed(1), km_ordem_importada: +aleat.toFixed(1), memoria_MB: +(process.memoryUsage().heapUsed / 1048576).toFixed(0) });
}
console.log('Otimizador local — Node ' + process.version + ', CPU desta máquina (i5-6300U). Coordenadas sintéticas (Grande SP). km = estimativa haversine×1,3.');
console.table(rows);
