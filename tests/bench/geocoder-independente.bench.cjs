// Precisão do Geocoder com amostra INDEPENDENTE: os endereços do OSM (coletados por voluntários) são a "verdade" para um índice feito do CNEFE (IBGE).
// Fontes diferentes → o erro medido não é circular. Limite: o OSM também tem erros; divergência mediana OSM×CNEFE é ~11 m, então "exata" usa 40 m.
// Uso: node tests/bench/geocoder-independente.bench.cjs <enderecos-osm.json> <indice.rgeo2> [n=3000]
'use strict';
const fs = require('node:fs'), G = require('../../js/geocoder/radian-geocoder.js'), IC = require('../../js/geocoder/indice-compacto.js');
const [osmArq, idxArq, nA] = process.argv.slice(2), N = +nA || 3000;
const osm = JSON.parse(fs.readFileSync(osmArq, 'utf8')).enderecos.filter(p => p.rua && p.numero > 0), idx = IC.abrir(fs.readFileSync(idxArq));
let s = 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const amostra = []; const vistos = new Set();
while (amostra.length < Math.min(N, osm.length) && vistos.size < osm.length) { const i = Math.floor(rnd() * osm.length); if (vistos.has(i)) continue; vistos.add(i); amostra.push(osm[i]); }
const erro = t => { if (t.length < 5) return t; const i = 1 + Math.floor(rnd() * (t.length - 2)); return t.slice(0, i) + t.slice(i + 1); }; // remove 1 letra no meio
const abrev = r => r.replace(/^Rua\b/i, 'R.').replace(/^Avenida\b/i, 'Av.').replace(/^Travessa\b/i, 'Tv.').replace(/^Alameda\b/i, 'Al.').replace(/^Doutor\b/i, 'Dr.').replace(/^Professor\b/i, 'Prof.');
const variantes = { completo: p => `${p.rua}, ${p.numero}`, abreviado: p => `${abrev(p.rua)} ${p.numero}`, digitacao: p => `${erro(p.rua)}, ${p.numero}`, 'sem número': p => `${p.rua}` };
const cepFmt = p => p.cep ? p.cep.slice(0, 5) + '-' + p.cep.slice(5) : '';
variantes['digitação + CEP'] = p => `${erro(p.rua)}, ${p.numero} ${cepFmt(p)}`; variantes['rua errada + CEP'] = p => `${p.rua.split(' ')[0]} Xyzw Qwerty, ${p.numero} ${cepFmt(p)}`; variantes['bairro'] = p => p.bairro ? `${p.rua}, ${p.numero} - ${p.bairro}` : `${p.rua}, ${p.numero}`;
const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
console.log(`amostra independente: ${amostra.length} endereços do OSM × índice ${idx.total} pontos (CNEFE)\n`);
console.log('variante | exata ≤40 m | aproximada 40–150 m | ERRADA >150 m | ambígua (pede confirmação) | só a rua (pede confirmação) | não encontrada | erro mediano / p90 (m)');
for (const [nome, f] of Object.entries(variantes)) {
  const c = { exata: 0, aprox: 0, errada: 0, ambigua: 0, soRua: 0, nao: 0, candPerto: 0 }, d = [];
  for (const p of amostra) { const r = G.geocodificar(idx, f(p));
    if (!r.ok) { if (r.motivo === 'ambiguo_homonimo' || r.motivo === 'ambigua') c.ambigua++; else if (r.candidato) { c.soRua++; if (G.dist(p, r.candidato) <= 150) c.candPerto++; } else c.nao++; continue; }
    if (r.exigeConfirmacao && r.precisao === 'rua') { c.soRua++; continue; }
    const e = G.dist(p, r); d.push(e); if (e <= 40) c.exata++; else if (e <= 150) c.aprox++; else c.errada++; }
  d.sort((a, b) => a - b); const n = amostra.length, pc = v => (100 * v / n).toFixed(1) + '%';
  console.log(`${nome} | ${pc(c.exata)} | ${pc(c.aprox)} | ${pc(c.errada)} | ${pc(c.ambigua)} | ${pc(c.soRua)} (candidato ≤150 m: ${pc(c.candPerto)}) | ${pc(c.nao)} | ${d.length ? q(d, .5).toFixed(0) + ' / ' + q(d, .9).toFixed(0) : '-'}`);
}
