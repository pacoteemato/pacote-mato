'use strict';
// Compara cobertura e divergência de coordenadas entre endereços do OSM (JSON de extrair-enderecos-pbf) e o CNEFE (.rgeo2) numa caixa.
// Uso: node tests/bench/osm-vs-cnefe.bench.cjs <enderecos-osm.json> <sp.rgeo2> <sul> <oeste> <norte> <leste>
const fs = require('node:fs'), G = require('../../js/geocoder/radian-geocoder.js'), IC = require('../../js/geocoder/indice-compacto.js');
const [osmArq, cnefeArq, S, W, N, E] = process.argv.slice(2), bb = { s: +S, w: +W, n: +N, e: +E }, dentro = p => p.lat >= bb.s && p.lat <= bb.n && p.lon >= bb.w && p.lon <= bb.e;
const osm = JSON.parse(fs.readFileSync(osmArq, 'utf8')).enderecos.filter(p => p.rua && p.numero > 0 && dentro(p)), idx = IC.abrir(fs.readFileSync(cnefeArq));
const cn = new Map(); let nCn = 0, ruasCn = new Set(); for (const r of idx.ruas.values()) for (const p of r.pontos) if (dentro(p)) { nCn++; ruasCn.add(r.nucleo); const k = r.nucleo + '|' + p.numero; (cn.get(k) || cn.set(k, []).get(k)).push(p); }
const ruasOsm = new Set(osm.map(p => G.normalizarLogradouro(p.rua).nucleo)); let par = 0, soOsm = 0; const d = [];
for (const p of osm) { const c = cn.get(G.normalizarLogradouro(p.rua).nucleo + '|' + p.numero); if (c) { par++; d.push(Math.min(...c.map(q => G.dist(p, q)))); } else soOsm++; }
const chavesOsm = new Set(osm.map(p => G.normalizarLogradouro(p.rua).nucleo + '|' + p.numero)); let soCn = 0; for (const k of cn.keys()) if (!chavesOsm.has(k)) soCn++; d.sort((a, b) => a - b); const q = f => d[Math.floor(d.length * f)];
console.log(`caixa ${S},${W},${N},${E}\n  OSM: ${osm.length} endereços numerados, ${ruasOsm.size} ruas | CNEFE: ${nCn} endereços numerados, ${ruasCn.size} ruas`);
console.log(`  pares rua+número em ambos: ${par} (${(100 * par / osm.length).toFixed(0)}% do OSM) | só no OSM: ${soOsm} | números distintos só no CNEFE: ${soCn} de ${cn.size}`);
console.log(`  divergência entre fontes (mesmo rua+número): mediana ${q(0.5).toFixed(1)} m, p90 ${q(0.9).toFixed(1)} m, p99 ${q(0.99).toFixed(1)} m`);
