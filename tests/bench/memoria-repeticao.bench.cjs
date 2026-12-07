// Vazamento de memória (PC/Node): repete matriz+otimização+inserção N vezes e confere se o heap volta ao patamar após GC.
// Uso: node --expose-gc tests/bench/memoria-repeticao.bench.cjs <malha.rgraph> <entregas.csv> [rodadas=15]
'use strict';
const fs = require('fs'), E = require('../../js/engine/radian-engine.js');
if (!global.gc) { console.error('rode com: node --expose-gc'); process.exit(1); }
const [g, csv, rod] = process.argv.slice(2), b = fs.readFileSync(g), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
const pts = fs.readFileSync(csv, 'utf8').trim().split(/\r?\n/).slice(1).map(l => { const c = l.split(','); return { lat: +c[1], lon: +c[2] }; });
const mb = () => { global.gc(); return +(process.memoryUsage().heapUsed / 1048576).toFixed(1); }; const serie = [mb()];
for (let i = 0; i < (+rod || 15); i++) { const mx = M.matrizEsparsa(pts, 12), r = E.otimizarComRestricoes(M, pts, mx, { limiteMs: 800, ilsMs: 300, fixas: { 5: 2 }, prioritarias: [1, 2] }); E.inserirParada(M, pts.slice(0, 50), r.ordem.filter(x => x < 50), pts[60]); serie.push(mb()); }
const ini = serie[2], fim = serie[serie.length - 1]; console.log('heap (MB) após cada rodada:', serie.join(' '));
console.log(`crescimento da rodada 2 até a última: ${(fim - ini).toFixed(1)} MB em ${serie.length - 3} rodadas →`, fim - ini < 8 ? 'sem vazamento relevante' : 'ATENÇÃO: crescimento');
