'use strict';
// Mede, por etapa, o tempo de otimizar 100 / 300 / 500 paradas no Radian Engine, em ruas reais de 3 cidades.
// Etapas como no app (js/engine/engine-worker.js): matriz esparsa -> otimização -> traçado + manobras de cada trecho.
// Mede também qualidade (custo da sequência, km e minutos do percurso) e memória. É medição em Node na nuvem:
// NÃO é medida em celular (o celular costuma ser várias vezes mais lento) e NÃO inclui a tela.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const raiz = path.resolve(__dirname, '../..'), E = require(raiz + '/js/engine/radian-engine.js'), M = require(raiz + '/js/engine/manobras.js');
const PERFIS = { leve: { limiteMs: 2000, ilsMs: 1500 }, equilibrado: { limiteMs: 3000, ilsMs: 3000 }, alto: { limiteMs: 4000, ilsMs: 6000 } }; // js/core/perfil-dispositivo.js
const perfil = process.env.PERFIL || 'equilibrado', P = PERFIS[perfil], rotulo = process.env.ROTULO || 'base';
const CIDADES = [['sp', 'São Paulo (Tatuapé)', -23.54, -46.575], ['curitiba', 'Curitiba (centro)', -25.4296, -49.2719], ['recife', 'Recife (centro)', -8.0630, -34.8730]], TAMANHOS = (process.env.TAMANHOS || '100,300,500').split(',').map(Number);
const mb = () => Math.round(process.memoryUsage().rss / 1048576); let pico = 0; const amostra = setInterval(() => { pico = Math.max(pico, mb()); }, 50); amostra.unref();
const linhas = [];
for (const [id, nome, cLa, cLo] of CIDADES) {
  const motor = E.criarMotorDeGrafo(E.abrirGrafo(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'dados', id + '.rgraph.gz')))));
  for (const n of TAMANHOS) {
    let s = 7 + n; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pts = [];
    for (let t = 0; t < 200000 && pts.length < n + 1; t++) { const la = cLa + (rnd() - .5) * .034, lo = cLo + (rnd() - .5) * .034; if (motor.snap(la, lo, 40)) pts.push({ lat: la, lon: lo }); }
    if (pts.length < n + 1) { console.log(nome, n, 'não achou pontos suficientes'); continue; }
    pico = 0; const t0 = performance.now();
    const mx = motor.matrizEsparsa(pts, E.vizinhasMatriz(pts.length)), t1 = performance.now();
    const r = E.otimizarComRestricoes(motor, pts, mx, { temFim: false, limiteMs: P.limiteMs, ilsMs: P.ilsMs }), t2 = performance.now();
    const seq = [0, ...r.ordem]; let km = 0, min = 0, falhas = 0, manobras = 0;
    for (let i = 1; i < seq.length; i++) { const a = pts[seq[i - 1]], b = pts[seq[i]], leg = motor.rota(a.lat, a.lon, b.lat, b.lon); if (!leg) { falhas++; continue; } km += leg.metros / 1000; min += leg.tempoS / 60; manobras += M.gerar(leg, { destino: 'parada ' + i }).length; }
    const t3 = performance.now();
    const l = { rotulo, perfil, cidade: nome, paradas: n, matriz_s: +((t1 - t0) / 1000).toFixed(2), otimizar_s: +((t2 - t1) / 1000).toFixed(2), tracar_s: +((t3 - t2) / 1000).toFixed(2), total_s: +((t3 - t0) / 1000).toFixed(2), km: +km.toFixed(1), min: +min.toFixed(0), custo_min: +(r.custo / 60).toFixed(0), exato: r.exato, rodadas: r.rodadas, trechos_sem_caminho: falhas, manobras, rss_pico_MB: Math.max(pico, mb()) };
    linhas.push(l); console.log(JSON.stringify(l));
  }
}
const META = { 100: 5, 300: 10, 500: 15 };
const md = [`### Otimização (${rotulo}, perfil ${perfil}: limite ${P.limiteMs} ms + busca extra ${P.ilsMs} ms)`, '', '| Cidade | Paradas | Matriz | Otimizar | Traçar | **Total** | Meta | Percurso | Custo estimado | Sem caminho | Memória pico |', '|---|---|---|---|---|---|---|---|---|---|---|',
  ...linhas.map(l => `| ${l.cidade} | ${l.paradas} | ${l.matriz_s} s | ${l.otimizar_s} s | ${l.tracar_s} s | **${l.total_s} s** | ${META[l.paradas] || '-'} s ${META[l.paradas] ? (l.total_s <= META[l.paradas] ? '✅' : '❌') : ''} | ${l.km} km / ${l.min} min | ${l.custo_min} min | ${l.trechos_sem_caminho} | ${l.rss_pico_MB} MB |`)].join('\n');
console.log('\n' + md);
const saida = path.join(raiz, 'relatorios'); fs.mkdirSync(saida, { recursive: true });
fs.writeFileSync(path.join(saida, `otimizacao-${rotulo}-${perfil}.json`), JSON.stringify(linhas, null, 1)); fs.writeFileSync(path.join(saida, `otimizacao-${rotulo}-${perfil}.md`), md + '\n');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
