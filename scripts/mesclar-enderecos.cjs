// Mescla um índice .rgeo2 (CNEFE) com endereços do OSM e grava novo .rgeo2.  Uso:
//   node scripts/mesclar-enderecos.cjs <cnefe.rgeo2> <osm.json> <saida.rgeo2> [sul oeste norte leste]
// ATENÇÃO (licença): o OSM é ODbL (atribuição + mesma licença para o banco derivado). CNEFE: redistribuição NÃO confirmada → o resultado é só para teste local.
'use strict';
const fs = require('node:fs'), IC = require('../js/geocoder/indice-compacto.js'), G = require('../js/geocoder/radian-geocoder.js'), M = require('../js/geocoder/mesclar-fontes.js');
const [cnefeArq, osmArq, saida, S, W, N, E] = process.argv.slice(2); if (!saida) { console.error('uso: <cnefe.rgeo2> <osm.json> <saida.rgeo2> [s w n e]'); process.exit(1); }
const bb = S ? { s: +S, w: +W, n: +N, e: +E } : null, dentro = p => !bb || (p.lat >= bb.s && p.lat <= bb.n && p.lon >= bb.w && p.lon <= bb.e);
const idx = IC.abrir(fs.readFileSync(cnefeArq)), norm = r => G.normalizarLogradouro(r).nucleo;
const principal = [], meta = new Map(); // nucleo → {nome,tipo}
for (const r of idx.ruas.values()) for (const p of r.pontos) if (p.numero > 0 && dentro(p)) { principal.push({ rua: r.nome, numero: p.numero, lat: p.lat, lon: p.lon, cep: p.cep, bairro: p.bairro }); if (!meta.has(r.nucleo)) meta.set(r.nucleo, { nome: r.nome, tipo: r.tipo }); }
const osm = JSON.parse(fs.readFileSync(osmArq, 'utf8')).enderecos.filter(p => p.rua && p.numero > 0 && dentro(p));
const t0 = Date.now(), { pontos, estatisticas: e } = M.mesclar(principal, osm, norm);
const q = f => e.divergenciaM[Math.floor(e.divergenciaM.length * f)] || 0;
console.log(`CNEFE ${e.principal} | OSM ${osm.length} → novos ${e.secundariaNovos}, duplicados ${e.duplicadosIgnorados}, divergentes(mantido CNEFE) ${e.divergentesMantidoPrincipal}, conflitos descartados ${e.conflitosDescartados}, repetidos ${e.repetidosNaFonte} | divergência mediana ${q(.5).toFixed(1)} m, p90 ${q(.9).toFixed(1)} m | ${Date.now() - t0} ms`);
const bairros = new Map(), grupos = new Map(); const bi = b => { b = b || ''; let i = bairros.get(b); if (i === undefined) { i = bairros.size; bairros.set(b, i); } return i; };
for (const p of pontos) { const nu = norm(p.rua); let g = grupos.get(nu); if (!g) { const m = meta.get(nu) || { nome: p.rua, tipo: G.normalizarLogradouro(p.rua).tipo }; grupos.set(nu, (g = { nome: m.nome, nucleo: nu, tipo: m.tipo || '', pontos: [] })); } g.pontos.push({ b: bi(p.bairro), num: p.numero, la: Math.round(p.lat * 1e6), lo: Math.round(p.lon * 1e6), cep: parseInt(String(p.cep || '0').replace(/\D/g, ''), 10) || 0 }); }
const lista = [...grupos.values()]; lista.forEach(g => g.pontos.sort((a, b) => a.b - b.b || a.num - b.num));
fs.writeFileSync(saida, IC.serializar(lista, [...bairros.keys()], 'IBGE CNEFE 2022 + © OpenStreetMap contributors (ODbL) — mesclado', idx.municipio)); console.log('gravado', saida, (fs.statSync(saida).size / 1048576).toFixed(1) + ' MB,', pontos.length, 'endereços');
