'use strict';
// Quanto a rota melhora com mais tempo de busca? Mede o percurso real (minutos traçados) para vários orçamentos de busca extra (ilsMs).
// Serve para decidir um orçamento menor sem piorar a rota. Medição em Node na nuvem, não em celular.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), E = require('../../js/engine/radian-engine.js');
const CIDADES = [['sp', 'São Paulo', -23.54, -46.575], ['curitiba', 'Curitiba', -25.4296, -49.2719], ['recife', 'Recife', -8.0630, -34.8730]], ORC = (process.env.ORCAMENTOS || '0,500,1500,3000,6000').split(',').map(Number);
const linhas = [];
for (const [id, nome, cLa, cLo] of CIDADES) {
  const motor = E.criarMotorDeGrafo(E.abrirGrafo(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'dados', id + '.rgraph.gz')))));
  for (const n of [100, 300, 500]) {
    let s = 7 + n; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pts = [];
    for (let t = 0; t < 200000 && pts.length < n + 1; t++) { const la = cLa + (rnd() - .5) * .034, lo = cLo + (rnd() - .5) * .034; if (motor.snap(la, lo, 40)) pts.push({ lat: la, lon: lo }); }
    const mx0 = motor.matrizEsparsa(pts, 12);
    for (const ils of ORC) for (const sem of [0, 1]) {
      const mx = { n: mx0.n, tempo: Float64Array.from(mx0.tempo), metros: Float64Array.from(mx0.metros), conhecido: Uint8Array.from(mx0.conhecido), nos: mx0.nos };
      const t0 = performance.now(), r = E.otimizarComRestricoes(motor, pts, mx, { limiteMs: 3000, ilsMs: ils, semente: sem }), seg = (performance.now() - t0) / 1000, seq = [0, ...r.ordem]; let min = 0, falhas = 0;
      for (let i = 1; i < seq.length; i++) { const leg = motor.rota(pts[seq[i - 1]].lat, pts[seq[i - 1]].lon, pts[seq[i]].lat, pts[seq[i]].lon); if (leg) min += leg.tempoS / 60; else falhas++; }
      const l = { cidade: nome, paradas: n, ilsMs: ils, semente: sem, otimizar_s: +seg.toFixed(2), percurso_min: +min.toFixed(1), falhas }; linhas.push(l); console.log(JSON.stringify(l));
    }
  }
}
const md = ['### Qualidade x tempo de busca (média de 2 sementes)', '', '| Cidade | Paradas | Busca extra | Tempo | Percurso | vs. 6000 ms |', '|---|---|---|---|---|---|'];
for (const [, nome] of CIDADES) for (const n of [100, 300, 500]) { const ref = linhas.filter(l => l.cidade === nome && l.paradas === n && l.ilsMs === Math.max(...ORC)); const refMin = ref.reduce((a, l) => a + l.percurso_min, 0) / ref.length;
  for (const ils of ORC) { const g = linhas.filter(l => l.cidade === nome && l.paradas === n && l.ilsMs === ils), t = g.reduce((a, l) => a + l.otimizar_s, 0) / g.length, m = g.reduce((a, l) => a + l.percurso_min, 0) / g.length; md.push(`| ${nome} | ${n} | ${ils} ms | ${t.toFixed(2)} s | ${m.toFixed(1)} min | ${(100 * (m / refMin - 1)).toFixed(1)}% |`); } }
console.log(md.join('\n')); fs.mkdirSync(path.resolve(__dirname, '../../relatorios'), { recursive: true });
fs.writeFileSync(path.resolve(__dirname, '../../relatorios/otimizacao-curva.md'), md.join('\n') + '\n'); fs.writeFileSync(path.resolve(__dirname, '../../relatorios/otimizacao-curva.json'), JSON.stringify(linhas));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n');
