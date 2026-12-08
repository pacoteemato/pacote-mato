// Geocoder × amostra independente (OSM x índice CNEFE), estratificado por zona, tipo de via e variante de digitação.
// Uso: node tests/bench/geocoder-estratificado.bench.cjs <enderecos-osm.json> <indice.rgeo2> [n=6000] [saida.json]
'use strict';
const fs = require('node:fs'), G = require('../../js/geocoder/radian-geocoder.js'), IC = require('../../js/geocoder/indice-compacto.js');
const [osmArq, idxArq, nA, saida] = process.argv.slice(2), N = +nA || 6000;
// CEP_FAIXAS="1000-5999,8000-8499" (prefixos de 5 dígitos): só endereços OSM desse município. O OSM extraído por retângulo inclui municípios vizinhos, que NÃO estão no índice e distorcem 'não achou' e 'errada' na periferia.
const FX = (process.env.CEP_FAIXAS || '').split(',').filter(Boolean).map(f => f.split('-').map(Number)), faixaCep = p => !FX.length || (p.cep && FX.some(([a, b]) => +String(p.cep).slice(0, 5) >= a && +String(p.cep).slice(0, 5) <= b));
const osm = JSON.parse(fs.readFileSync(osmArq, 'utf8')).enderecos.filter(p => p.rua && p.numero > 0).filter(faixaCep), idx = IC.abrir(fs.readFileSync(idxArq));
let s = 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const am = [], vis = new Set(); while (am.length < Math.min(N, osm.length)) { const i = Math.floor(rnd() * osm.length); if (!vis.has(i)) { vis.add(i); am.push(osm[i]); } }
const km = p => G.dist(p, { lat: -23.5505, lon: -46.6333 }) / 1000;
const zona = p => { const d = km(p); return d < 6 ? 'central (<6 km)' : d < 13 ? 'intermediária (6–13 km)' : 'periferia (>13 km)'; };
const tipo = r => { const t = r.split(' ')[0].toLowerCase(); return ['rua', 'avenida', 'travessa', 'alameda', 'estrada', 'viela', 'beco', 'praça'].includes(t) ? t : 'outro'; };
const erro = t => { if (t.length < 5) return t; const i = 1 + Math.floor(rnd() * (t.length - 2)); return t.slice(0, i) + t.slice(i + 1); };
const troca = t => { if (t.length < 5) return t; const i = 1 + Math.floor(rnd() * (t.length - 3)); return t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2); };
const V = { completo: p => `${p.rua}, ${p.numero}`, 'letra faltando': p => `${erro(p.rua)}, ${p.numero}`, 'letras trocadas': p => `${troca(p.rua)}, ${p.numero}`, 'sem número': p => p.rua, 'completo + CEP (só endereços com CEP)': p => p.cep ? `${p.rua}, ${p.numero}, ${p.cep.slice(0, 5)}-${p.cep.slice(5)}` : null };
const faixa = (e) => e <= 40 ? 'exata≤40m' : e <= 150 ? 'aprox40-150m' : 'ERRADA>150m';
const linhas = []; const t0 = Date.now();
for (const [vn, f] of Object.entries(V)) { for (const p of am) {
  const q0 = f(p); if (q0 == null) continue; const r = G.geocodificar(idx, q0); let cat, e = null;
  if (!r.ok) cat = r.candidato ? 'pede confirmação (só rua/candidato)' : (/ambig/.test(r.motivo || '') ? 'ambígua (pede confirmação)' : 'não encontrada');
  else if (r.exigeConfirmacao) cat = 'pede confirmação (só rua/candidato)';
  else { e = G.dist(p, r); cat = faixa(e); }
  linhas.push({ q: q0, p: [p.lat, p.lon, p.cep], r: r.ok ? [r.lat, r.lon, r.precisao, r.cep] : null, v: vn, z: zona(p), t: tipo(p.rua), cat, e, nivel: r.nivel || null, prec: r.precisao || null }); }
  console.error(vn, 'ok', ((Date.now() - t0) / 1000).toFixed(0) + 's'); }
const q = (a, f) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * f))].toFixed(0) : '-';
const tab = (chave, titulo) => { console.log(`\n### ${titulo}\n| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |\n|---|---|---|---|---|---|---|---|`);
  const gr = {}; linhas.forEach(l => chave(l) && (gr[chave(l)] = gr[chave(l)] || []).push(l));
  for (const [g, a] of Object.entries(gr).sort()) { const n = a.length, c = x => (100 * a.filter(l => l.cat.startsWith(x)).length / n).toFixed(1) + '%', d = a.filter(l => l.e != null).map(l => l.e).sort((x, y) => x - y);
    console.log(`| ${g} | ${n} | ${c('exata')} | ${c('aprox')} | ${c('ERRADA')} | ${c('pede') } + amb ${c('amb')} | ${c('não')} | ${q(d, .5)} / ${q(d, .9)} |`); } };
console.log(`amostra: ${am.length} endereços OSM (voluntários) × índice CNEFE (IBGE). Fontes distintas.`);
tab(l => l.v, 'Por variante de digitação'); tab(l => l.v === 'completo' ? l.z : null, 'Endereço completo por zona (centro→periferia)'); tab(l => l.v === 'completo' ? l.t : null, 'Endereço completo por tipo de via'); tab(l => l.v === 'letra faltando' ? l.z : null, 'Letra faltando por zona');
const certos = linhas.filter(l => l.e != null && l.e > 150), porNivel = {}; linhas.filter(l => l.e != null).forEach(l => { const k = l.nivel || '?'; porNivel[k] = porNivel[k] || [0, 0]; porNivel[k][0]++; if (l.e > 150) porNivel[k][1]++; });
console.log('\n### Respostas aceitas automaticamente: erradas por nível de confiança'); for (const [k, [n, er]] of Object.entries(porNivel)) console.log(`- ${k}: ${n} aceitas, ${er} erradas (${(100 * er / n).toFixed(2)}%)`);
if (saida) fs.writeFileSync(saida, JSON.stringify(linhas.filter(l => l.e > 150)));
