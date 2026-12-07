'use strict';
// Abre o pacote .rgraph e mede: abertura, memória, snap, rota e matriz esparsa. Uso: node --expose-gc tests/bench/engine-binario.bench.cjs <pacote.rgraph> <sul> <oeste> <norte> <leste>
const fs = require('node:fs'), E = require('../../js/engine/radian-engine.js'); const [arq, S, W, N, Ee] = process.argv.slice(2), bb = { s: +S, w: +W, n: +N, e: +Ee };
const mem = () => { global.gc && global.gc(); const m = process.memoryUsage(); return (m.rss) / 1048576; };
const m0 = mem(); let t = process.hrtime.bigint(); const bytes = fs.readFileSync(arq); const g = E.abrirGrafo(bytes); const motor = E.criarMotorDeGrafo(g); const ms = Number(process.hrtime.bigint() - t) / 1e6; const m1 = mem();
console.log(`${(bytes.length / 1048576).toFixed(1)} MB | abrir+motor ${ms.toFixed(0)} ms | RSS +${(m1 - m0).toFixed(0)} MB |`, JSON.stringify(motor.stats));
let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, cLa = (bb.s + bb.n) / 2, cLo = (bb.w + bb.e) / 2;
const sort = () => { for (let i = 0; i < 5000; i++) { const la = cLa + (rnd() - .5) * .07, lo = cLo + (rnd() - .5) * .08; if (motor.snap(la, lo, 40)) return { lat: la, lon: lo }; } throw new Error('sem nó'); };
for (const n of [20, 50, 100, 200, 300, 500]) { const pts = Array.from({ length: n + 1 }, sort); t = process.hrtime.bigint(); const mx = motor.matrizEsparsa(pts, 12); const msM = Number(process.hrtime.bigint() - t) / 1e6; t = process.hrtime.bigint(); const o = E.otimizarEsparso(motor, pts, mx, { limiteMs: 3000 }); const msO = Number(process.hrtime.bigint() - t) / 1e6;
  console.log(`  ${n} paradas (zona 8x8 km): matriz esparsa ${msM.toFixed(0)} ms | otimização ${msO.toFixed(0)} ms (${o.rodadas} rodadas, exato=${o.exato}) | rota ${(o.custo / 60).toFixed(0)} min`); }
console.log('RSS final', mem().toFixed(0), 'MB');
