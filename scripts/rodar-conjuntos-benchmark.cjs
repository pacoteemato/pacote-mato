// Roda o Radian em todos os conjuntos de benchmarks/conjuntos e imprime uma tabela (markdown). Ordem externa opcional: <nome>.externo.csv com colunas id,ordem_externa.
// Uso: node scripts/rodar-conjuntos-benchmark.cjs <malha.rgraph> [ils_ms=2000] [pasta=benchmarks/conjuntos]
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const [, , malha, ils = '2000', pasta = 'benchmarks/conjuntos'] = process.argv, tmp = path.join(require('os').tmpdir(), 'bm-' + process.pid); fs.mkdirSync(tmp, { recursive: true });
const arqs = fs.readdirSync(pasta).filter(f => /^(proximas|espalhadas)-\d+\.csv$/.test(f)).sort((a, b) => a.split('-')[0].localeCompare(b.split('-')[0]) || parseInt(a.split('-')[1]) - parseInt(b.split('-')[1]));
console.log('| conjunto | entregas | tempo total (s) | matriz (s) | otimização (s) | deslocamento (min) | distância (km) | ganho sobre vizinho mais próximo | trechos sem caminho | externo (min) | diferença |\n|---|---|---|---|---|---|---|---|---|---|---|');
for (const f of arqs) { const j = path.join(tmp, f + '.json'); execFileSync('node', [path.join(__dirname, 'benchmark-rota.cjs'), malha, path.join(pasta, f), '--ils=' + ils, '--json=' + j], { stdio: 'ignore' });
  const r = JSON.parse(fs.readFileSync(j, 'utf8')), x = r.externo; console.log(`| ${f.replace('.csv', '')} | ${r.entregas} | ${(r.radian.ms_total / 1000).toFixed(1)} | ${(r.radian.ms_matriz / 1000).toFixed(1)} | ${(r.radian.ms_otimizacao / 1000).toFixed(1)} | ${r.radian.min} | ${r.radian.km} | ${r.ganho_sobre_vizinho_pct}% | ${r.radian.semCaminho} | ${x ? x.min : '—'} | ${r.diferenca ? r.diferenca.pct_tempo + '%' : '—'} |`); }
