'use strict';
// Mede um pacote de malha (.rgraph) de um estado inteiro: abre, memória, rota longa entre cidades e otimização de 100/300 paradas na capital.
// Uso: node scripts/ci/medir-estado.cjs <pacote.rgraph> <nome> <latCapital> <lonCapital> <lat2> <lon2>
const fs = require('node:fs'), path = require('node:path'), raiz = path.resolve(__dirname, '../..'), E = require(raiz + '/js/engine/radian-engine.js');
const [arq, nome, cLa, cLo, dLa, dLo] = process.argv.slice(2); if (!arq || !dLo) { console.error('uso: <rgraph> <nome> <lat> <lon> <lat2> <lon2>'); process.exit(1); }
const mb = () => Math.round(process.memoryUsage().rss / 1048576); let pico = 0; setInterval(() => { pico = Math.max(pico, mb()); }, 100).unref();
const r = { nome, arquivoMB: +(fs.statSync(arq).size / 1048576).toFixed(1) }; let t = performance.now();
const buf = fs.readFileSync(arq), g = E.abrirGrafo(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)), motor = E.criarMotorDeGrafo(g);
r.abrir_s = +((performance.now() - t) / 1000).toFixed(2); r.nos = g.lat.length; r.arestas = g.eDe.length; r.memAposAbrirMB = mb();
t = performance.now(); const leg = motor.rota(+cLa, +cLo, +dLa, +dLo); r.rotaLonga = leg ? { km: +(leg.metros / 1000).toFixed(1), min: +(leg.tempoS / 60).toFixed(0), s: +((performance.now() - t) / 1000).toFixed(2) } : null;
r.otimizacao = [];
for (const n of [100, 300]) { let s = 7 + n; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pts = [];
  for (let k = 0; k < 200000 && pts.length < n + 1; k++) { const la = +cLa + (rnd() - .5) * .06, lo = +cLo + (rnd() - .5) * .06; if (motor.snap(la, lo, 40)) pts.push({ lat: la, lon: lo }); }
  if (pts.length < n + 1) { r.otimizacao.push({ paradas: n, erro: 'poucos pontos na rua (' + pts.length + ')' }); continue; }
  const t0 = performance.now(), mx = motor.matrizEsparsa(pts, E.vizinhasMatriz(pts.length)), t1 = performance.now(), o = E.otimizarComRestricoes(motor, pts, mx, { temFim: false, limiteMs: 3000, ilsMs: 3000 }), t2 = performance.now();
  const seq = [0, ...o.ordem]; let km = 0, falhas = 0; for (let i = 1; i < seq.length; i++) { const l = motor.rota(pts[seq[i - 1]].lat, pts[seq[i - 1]].lon, pts[seq[i]].lat, pts[seq[i]].lon); if (!l) falhas++; else km += l.metros / 1000; }
  r.otimizacao.push({ paradas: n, matriz_s: +((t1 - t0) / 1000).toFixed(2), otimizar_s: +((t2 - t1) / 1000).toFixed(2), total_s: +((performance.now() - t0) / 1000).toFixed(2), km: +km.toFixed(1), semCaminho: falhas }); }
r.memPicoMB = Math.max(pico, mb()); console.log(JSON.stringify(r, null, 1));
fs.mkdirSync('relatorios', { recursive: true }); fs.writeFileSync('relatorios/estado-' + nome + '-malha.json', JSON.stringify(r, null, 1));
