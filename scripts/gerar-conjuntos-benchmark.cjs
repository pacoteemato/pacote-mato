// Gera conjuntos REPRODUTÍVEIS de entregas (semente fixa) sobre a malha de teste: 20, 50, 100, 200, 300 e 500 paradas,
// em dois perfis — "proximas" (uma região densa de ~6 km) e "espalhadas" (6 polos distantes, ~20 km entre extremos).
// Uso: node scripts/gerar-conjuntos-benchmark.cjs <malha.rgraph> [pasta-saida=benchmarks/conjuntos]
// Os CSV gerados (id,lat,lon) ficam no repositório: qualquer app (Radian, Spoke, Circuit) pode receber exatamente os mesmos pontos.
'use strict';
const fs = require('fs'), path = require('path'), E = require('../js/engine/radian-engine.js');
const b = fs.readFileSync(process.argv[2]), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
const out = process.argv[3] || 'benchmarks/conjuntos'; fs.mkdirSync(out, { recursive: true });
const POLOS = [[-23.55, -46.50], [-23.60, -46.45], [-23.50, -46.55], [-23.58, -46.57], [-23.52, -46.43], [-23.61, -46.52]];
for (const tipo of ['proximas', 'espalhadas']) for (const n of [20, 50, 100, 200, 300, 500]) {
  let s = 1000 + n * (tipo === 'proximas' ? 1 : 7); const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ponto = (la, lo, r) => { for (let i = 0; i < 3000; i++) { const a = la + (rnd() - .5) * r, o = lo + (rnd() - .5) * r * 1.1; if (M.snap(a, o, 25)) return { lat: a, lon: o }; } return null; };
  const pts = [ponto(-23.55, -46.50, 0.01)]; // partida = depósito fixo no centro do recorte
  while (pts.length < n + 1) { const c = tipo === 'proximas' ? POLOS[0] : POLOS[pts.length % POLOS.length], p = ponto(c[0], c[1], tipo === 'proximas' ? 0.06 : 0.03); if (p) pts.push(p); }
  fs.writeFileSync(path.join(out, `${tipo}-${n}.csv`), 'id,lat,lon\n' + pts.map((p, i) => `${i === 0 ? 'partida' : 'E' + String(i).padStart(3, '0')},${p.lat.toFixed(6)},${p.lon.toFixed(6)}`).join('\n') + '\n');
}
console.log('conjuntos gerados em', out);
