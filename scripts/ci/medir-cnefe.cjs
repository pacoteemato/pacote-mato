'use strict';
// Compara os pacotes do IBGE (CNEFE) e do OSM nos MESMOS endereços, dentro da mesma caixa. A posição do CNEFE é a referência
// (isso favorece o CNEFE: é a mesma fonte; e a coordenada é a do recenseador, não uma porta conferida). Só imprime números.
// Uso: node scripts/ci/medir-cnefe.cjs <cnefe.rgeo> <osm.rgeo2> "<sul oeste norte leste>" [amostra]
const fs = require('node:fs'), zlib = require('node:zlib');
const G = require('../../js/geocoder/radian-geocoder.js'), I = require('../../js/geocoder/indice-compacto.js');
const [aC, aO, caixa, n] = process.argv.slice(2), N = +(n || 2000), [s, w, nn, e] = caixa.split(/\s+/).map(Number);
const abrir = f => { let b = fs.readFileSync(f); if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b); return I.abrir(b, { lru: 400 }); };
const C = abrir(aC), O = fs.existsSync(aO) ? abrir(aO) : null; let sem = 7; const rnd = () => (sem = (sem * 1664525 + 1013904223) >>> 0) / 4294967296;
const casos = []; let vistos = 0;
for (const r of C.ruas.values()) for (const p of r.pontos) { if (!(p.numero > 0) || p.lat < s || p.lat > nn || p.lon < w || p.lon > e) continue; vistos++;
  const c = { rua: r.nome, numero: p.numero, bairro: p.bairro, cep: p.cep, r }; if (casos.length < N) casos.push(c); else { const j = Math.floor(rnd() * vistos); if (j < N) casos[j] = c; } }
for (const c of casos) { const ig = c.r.pontos.filter(q => q.numero === c.numero && q.bairro === c.bairro && q.cep === c.cep); c.la = ig.reduce((t, q) => t + q.lat, 0) / ig.length; c.lo = ig.reduce((t, q) => t + q.lon, 0) / ig.length; delete c.r; }
function medir(idx, semNumero) {
  if (!idx) return null; const erros = [];
  for (const c of casos) { const r = G.geocodificar(idx, `${c.rua} ${c.numero}${c.bairro ? ' - ' + c.bairro : ''}`, semNumero ? { excluir: p => p.numero === c.numero } : {});
    const pt = r.ok ? r : (r.candidato && Number.isFinite(r.candidato.lat) ? r.candidato : null); if (pt) erros.push(G.dist(pt, { lat: c.la, lon: c.lo })); }
  erros.sort((a, b) => a - b); const dentro = m => +(erros.filter(x => x <= m).length / casos.length * 100).toFixed(1);
  return { semPontoPct: +((casos.length - erros.length) / casos.length * 100).toFixed(1), medianaM: erros.length ? Math.round(erros[Math.floor(erros.length / 2)]) : null, ate25: dentro(25), ate50: dentro(50), ate100: dentro(100) };
}
console.log(JSON.stringify({ enderecosCnefeNaCaixa: vistos, amostra: casos.length, numeroAusente: { cnefe: medir(C, true), osm: medir(O, true) }, osmComoEsta: medir(O, false) }));
