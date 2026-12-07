'use strict';
// Escala do Radian Engine em recortes grandes (NDJSON gerado por scripts/extrair-pbf.cjs).
// Uso: node --max-old-space-size=8192 tests/bench/engine-escala.bench.cjs <arquivo.ndjson> <rotulo> <sul> <oeste> <norte> <leste>
const fs = require('node:fs'), E = require('../../js/engine/radian-engine.js');
const [arq, rotulo, S, W, N, Ee] = process.argv.slice(2); const bb = { s: +S, w: +W, n: +N, e: +Ee };
const mb = () => Math.round(process.memoryUsage().rss / 1048576);
let t = Date.now(); const elements = []; for (const l of fs.readFileSync(arq, 'utf8').split('\n')) if (l) elements.push(JSON.parse(l)); const msLeitura = Date.now() - t;
t = Date.now(); const motor = E.criarMotor({ elements }); const msGrafo = Date.now() - t; elements.length = 0;
console.log(`[${rotulo}] arquivo ${(fs.statSync(arq).size / 1048576).toFixed(0)} MB | leitura ${msLeitura} ms | grafo ${msGrafo} ms | RSS ${mb()} MB |`, motor.stats);
let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const sorteio = (a, o, h, w) => { for (let i = 0; i < 5000; i++) { const la = a + rnd() * h, lo = o + rnd() * w; if (motor.snap(la, lo, 40)) return { lat: la, lon: lo }; } throw new Error('sem nó'); };
const cLa = (bb.s + bb.n) / 2, cLo = (bb.w + bb.e) / 2, linhas = [];
const cenarios = [['zona 8x8 km', cLa - 0.036, cLo - 0.04, 0.072, 0.08], ['região inteira', bb.s, bb.w, bb.n - bb.s, bb.e - bb.w]];
for (const [nome, a, o, h, w] of cenarios) for (const n of [20, 50, 100, 200]) {
  const pts = [sorteio(a, o, h, w), ...Array.from({ length: n }, () => sorteio(a, o, h, w))], N2 = pts.length; const lim = 240000; // 4 min por caso
  let r = { cenario: nome, paradas: n };
  try { t = Date.now(); const mx = motor.matrizEsparsa(pts, 12); r.esparsa_ms = Date.now() - t; t = Date.now(); const os = E.otimizarEsparso(motor, pts, mx, { limiteMs: 3000 }); r.otim_esparsa_ms = Date.now() - t; r.rodadas = os.rodadas; r.exato = os.exato; r.min_esparsa = +(os.custo / 60).toFixed(0);
    if (r.esparsa_ms < 30000) { t = Date.now(); const full = motor.matriz(pts); r.completa_ms = Date.now() - t; const Cf = Float64Array.from(full.tempo, v => Number.isFinite(v) ? v : 36000); const of = E.otimizarMatriz(Cf, N2, false, { limiteMs: 3000 }); r.min_completa = +(of.custo / 60).toFixed(0); r.dif = (((E.custoSequencia(Cf, N2, [0, ...os.ordem]) / of.custo) - 1) * 100).toFixed(1) + '%'; }
  } catch (e) { r.erro = e.message.slice(0, 60); }
  r.rss_MB = mb(); linhas.push(r); console.log(JSON.stringify(r));
}
console.table(linhas);
