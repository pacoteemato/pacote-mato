// Benchmark comparativo de rotas (Radian × qualquer app externo) com o MESMO custo: tempo/km de moto exatos na malha Radian.
// Uso: node scripts/benchmark-rota.cjs <malha.rgraph> <entregas.csv> [--ils=2000] [--json=saida.json]
// CSV (cabeçalho obrigatório): id,lat,lon[,ordem_externa]   — a 1ª linha de dados é a PARTIDA; ordem_externa = posição (1..n) que o app
// concorrente (Spoke/Circuit/outro) deu à entrega, quando houver. Sem ordem_externa mede só o Radian.
// O app externo não é executado aqui: exporte a ordem dele e compare no mesmo critério. Nada é enviado para fora do computador.
'use strict';
const fs = require('fs'), E = require('../js/engine/radian-engine.js');
const [, , grafo, csv, ...flags] = process.argv; if (!grafo || !csv) { console.error('uso: node scripts/benchmark-rota.cjs <malha.rgraph> <entregas.csv> [--ils=ms] [--json=arq]'); process.exit(1); }
const opt = Object.fromEntries(flags.map(f => f.replace(/^--/, '').split('=')));
const b = fs.readFileSync(grafo), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
const linhas = fs.readFileSync(csv, 'utf8').split(/\r?\n/).filter(Boolean), cab = linhas.shift().split(',').map(s => s.trim().toLowerCase()), ix = n => cab.indexOf(n);
if (ix('lat') < 0 || ix('lon') < 0) throw new Error('CSV precisa das colunas lat e lon');
const pts = linhas.map((l, i) => { const c = l.split(','); return { id: ix('id') >= 0 ? c[ix('id')] : String(i), lat: +c[ix('lat')], lon: +c[ix('lon')], ext: ix('ordem_externa') >= 0 && c[ix('ordem_externa')] ? +c[ix('ordem_externa')] : null }; });
const fora = pts.filter(p => !M.snap(p.lat, p.lon, 200)); if (fora.length) console.log(`AVISO: ${fora.length} ponto(s) fora da malha (>200 m de via) — excluídos: ${fora.map(p => p.id).join(', ')}`);
const P = pts.filter(p => M.snap(p.lat, p.lon, 200));
const custo = (ordem) => { let t = 0, m = 0, prev = P[0], semCaminho = 0, voltas = 0; for (const i of ordem) { const r = M.rota(prev.lat, prev.lon, P[i].lat, P[i].lon); if (!r) { semCaminho++; continue; } t += r.tempoS; m += r.metros; prev = P[i]; } return { min: +(t / 60).toFixed(1), km: +(m / 1000).toFixed(1), semCaminho }; };
const t0 = Date.now(), mx = M.matrizEsparsa(P, 12), tMat = Date.now() - t0, t1 = Date.now(), o = E.otimizarEsparso(M, P, mx, { limiteMs: 3000, ilsMs: +opt.ils || 2000 }), tOpt = Date.now() - t1;
const saida = { entregas: P.length - 1, radian: Object.assign({ ms_matriz: tMat, ms_otimizacao: tOpt, ms_total: tMat + tOpt }, custo(o.ordem)) };
const ext = P.map((p, i) => [p.ext, i]).filter(x => x[0] != null && x[1] > 0).sort((a, b) => a[0] - b[0]).map(x => x[1]);
if (ext.length === P.length - 1) { saida.externo = custo(ext); saida.diferenca = { min: +(saida.externo.min - saida.radian.min).toFixed(1), km: +(saida.externo.km - saida.radian.km).toFixed(1), pct_tempo: +(100 * (saida.externo.min / saida.radian.min - 1)).toFixed(1) }; }
console.log(JSON.stringify(saida, null, 2)); if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(saida, null, 2));
