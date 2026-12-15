'use strict';
// Mede o quanto o ponto inicial de um endereço fica perto do ponto real quando o número NÃO existe na base ("deixa de fora" cada número).
// Roda só no PC, com um pacote .rgeo2 local (não vai para o Git nem para a nuvem). Uso: node tests/ponto-inicial/medir.cjs <pacote.rgeo2> [amostra] [semente]
const fs = require('node:fs'), zlib = require('node:zlib'), path = require('node:path');
const G = require('../../js/geocoder/radian-geocoder.js'), I = require('../../js/geocoder/indice-compacto.js');
const arq = process.argv[2], N = +(process.argv[3] || 3000); let sem = +(process.argv[4] || 7);
if (!arq) { console.error('uso: node tests/ponto-inicial/medir.cjs <pacote.rgeo2> [amostra] [semente]'); process.exit(1); }
let b = fs.readFileSync(arq); if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b);
const idx = I.abrir(b, { lru: 400 }); const rnd = () => (sem = (sem * 1664525 + 1013904223) >>> 0) / 4294967296;
const ruas = [...idx.ruas.values()].filter(r => r.qtd >= (+process.env.MIN_PONTOS || 12) && r.qtd <= 400); const casos = [];
while (casos.length < N) { const r = ruas[Math.floor(rnd() * ruas.length)], pts = r.pontos.filter(p => p.numero > 0), p = pts[Math.floor(rnd() * pts.length)]; if (!p) continue;
  const iguais = pts.filter(q => q.numero === p.numero); const la = iguais.reduce((s, q) => s + q.lat, 0) / iguais.length, lo = iguais.reduce((s, q) => s + q.lon, 0) / iguais.length;
  casos.push({ rua: r.nome, numero: p.numero, bairro: p.bairro, cep: p.cep, la, lo }); }
const pct = (a, q) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(q * a.length))];
const erros = [], semPonto = [], porTipo = {}; let tipos = {};
for (const c of casos) {
  const r = G.geocodificar(idx, `${c.rua} ${c.numero}${c.bairro ? ' - ' + c.bairro : ''}`, Object.assign({ excluir: p => p.numero === c.numero }, JSON.parse(process.env.OPC || '{}')));
  const pt = r.ok ? r : (r.candidato && Number.isFinite(r.candidato.lat) ? r.candidato : null); const t = r.ok ? r.precisao + (r.lado ? ':' + r.lado : '') : (r.candidato ? 'candidato:' + (r.candidato.precisao || '?') : r.motivo); tipos[t] = (tipos[t] || 0) + 1;
  if (!pt) { semPonto.push(c); continue; } const e = G.dist(pt, { lat: c.la, lon: c.lo }); erros.push(e); (porTipo[t] ||= []).push(e);
}
const f = v => v.toFixed(0) + ' m';
const dentro = m => (erros.filter(e => e <= m).length / casos.length * 100).toFixed(1) + '%';
const detalhe = {}; for (const [t, v] of Object.entries(porTipo)) detalhe[t] = { n: v.length, mediana: f(pct(v, .5)), p90: f(pct(v, .9)), ate50m: (v.filter(e => e <= 50).length / v.length * 100).toFixed(0) + '%' };
console.log(JSON.stringify({ detalhe, amostra: casos.length, semPonto: semPonto.length, tipos, mediana: f(pct(erros, .5)), p75: f(pct(erros, .75)), p90: f(pct(erros, .9)), media: f(erros.reduce((a, b) => a + b, 0) / erros.length), ate25m: dentro(25), ate50m: dentro(50), ate100m: dentro(100), ate200m: dentro(200) }, null, 1));
