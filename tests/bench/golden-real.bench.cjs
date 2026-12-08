// Paridade JS×Kotlin em DADOS REAIS: sorteia endereços do próprio índice (.rgeo2), gera variações de digitação e grava as respostas do JS (+ tempos).
// Uso: node tests/bench/golden-real.bench.cjs <indice.rgeo2> <saida.json> [n=3000]   (depois: RADIAN_RGEO2=... RADIAN_GOLDEN=... ./gradlew testDebugUnitTest --tests *Real*)
'use strict';
const fs = require('node:fs'), G = require('../../js/geocoder/radian-geocoder.js'), IC = require('../../js/geocoder/indice-compacto.js');
const [arq, saida, nA] = process.argv.slice(2), N = +nA || 3000;
const m0 = process.memoryUsage().rss, t0 = Date.now(), idx = IC.abrir(fs.readFileSync(arq)); const tAbrir = Date.now() - t0; idx.municipio = 'São Paulo';
let s = 99; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const ruas = [...idx.ruas.values()], erro = t => { if (t.length < 5) return t; const i = 1 + ri(0, t.length - 3); return t.slice(0, i) + t.slice(i + 1); }, troca = t => { if (t.length < 5) return t; const i = 1 + ri(0, t.length - 4); return t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2); };
const casos = []; while (casos.length < N) { const r = ruas[ri(0, ruas.length - 1)], pts = r.pontos; if (!pts.length) continue; const p = pts[ri(0, pts.length - 1)], k = casos.length % 6, nome = r.nome;
  const linha = k === 0 ? `${nome}, ${p.numero}` : k === 1 ? `${erro(nome)}, ${p.numero}` : k === 2 ? `${troca(nome)}, ${p.numero} - ${p.bairro || ''}` : k === 3 ? `${nome}, ${p.numero}, ${p.cep ? p.cep.slice(0, 5) + '-' + p.cep.slice(5) : ''}` : k === 4 ? nome : `${nome}, ${p.numero + 7}`; casos.push({ linha, opc: k === 5 ? { regiao: { lat: -23.55, lon: -46.63 } } : {} }); }
const t1 = Date.now(); const out = casos.map(c => ({ linha: c.linha, opc: c.opc, res: JSON.parse(JSON.stringify(G.geocodificar(idx, c.linha, c.opc))) })); const tJs = Date.now() - t1;
fs.writeFileSync(saida, JSON.stringify({ municipio: 'São Paulo', casos: out, js: { abrirMs: tAbrir, consultasMs: tJs, n: N, rssMB: Math.round((process.memoryUsage().rss - m0) / 1048576) } }));
console.log(`JS: abrir ${tAbrir} ms, ${N} consultas ${tJs} ms (${(tJs / N).toFixed(2)} ms/consulta), RSS +${Math.round((process.memoryUsage().rss - m0) / 1048576)} MB, ok=${out.filter(o => o.res.ok).length}`);
