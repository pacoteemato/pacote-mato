'use strict';
// Converte endereços do OpenStreetMap (saída de extrair-enderecos-pbf.cjs) em um pacote .rgeo2 SÓ com OSM (sem CNEFE).
// Uso: node scripts/osm-para-rgeo2.cjs <enderecos.json> <saida.rgeo2> [municipio]
// Licença: dados © contribuidores do OpenStreetMap (ODbL): o pacote exige atribuição e herda a ODbL.
const fs = require('node:fs'), IC = require('../js/geocoder/indice-compacto.js'), G = require('../js/geocoder/radian-geocoder.js'), M = require('../js/geocoder/mesclar-fontes.js');
const [arq, saida, municipio] = process.argv.slice(2); if (!arq || !saida) { console.error('uso: <enderecos.json> <saida.rgeo2> [municipio]'); process.exit(1); }
const osm = JSON.parse(fs.readFileSync(arq, 'utf8')).enderecos.filter(p => p.rua && Number.isFinite(p.lat) && Number.isFinite(p.lon)), norm = r => G.normalizarLogradouro(r).nucleo;
const num = p => parseInt(String(p.numero).replace(/\D/g, ''), 10); osm.forEach(p => { p.numero = num(p); }); const validos = osm.filter(p => p.numero > 0 && p.numero < 100000);
const { pontos, estatisticas: e } = M.mesclar([], validos, norm); // remove repetidos da própria fonte
const bairros = new Map(), grupos = new Map(); const bi = b => { b = b || ''; let i = bairros.get(b); if (i === undefined) { i = bairros.size; bairros.set(b, i); } return i; };
for (const p of pontos) { const nu = norm(p.rua); if (!nu) continue; let g = grupos.get(nu); if (!g) { grupos.set(nu, (g = { nome: p.rua, nucleo: nu, tipo: G.normalizarLogradouro(p.rua).tipo || '', pontos: [] })); }
  g.pontos.push({ b: bi(p.bairro), num: p.numero, la: Math.round(p.lat * 1e6), lo: Math.round(p.lon * 1e6), cep: parseInt(String(p.cep || '0').replace(/\D/g, '').slice(0, 8) || '0', 10) || 0 }); }
const lista = [...grupos.values()]; lista.forEach(g => g.pontos.sort((a, b) => a.b - b.b || a.num - b.num));
fs.writeFileSync(saida, IC.serializar(lista, [...bairros.keys()], '© OpenStreetMap contributors (ODbL)', municipio || undefined));
console.log(`OSM: ${osm.length} lidos, ${validos.length} com número válido, ${pontos.length} únicos, ${lista.length} ruas → ${saida} (${(fs.statSync(saida).size / 1048576).toFixed(1)} MB)`);
