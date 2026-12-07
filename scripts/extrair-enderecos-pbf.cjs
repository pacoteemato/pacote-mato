'use strict';
// Extrai endereços do OSM (nós/vias com addr:housenumber + addr:street) e conta edificações, dentro de um retângulo.
// Saída: JSON { enderecos:[{rua,numero,lat,lon,cep,bairro,fonte:'osm'}], estatisticas:{...} }
// Uso: node --max-old-space-size=6144 scripts/extrair-enderecos-pbf.cjs <pbf> <sul> <oeste> <norte> <leste> <saida.json>
const fs = require('node:fs'), { lerPbf } = require('./lib/pbf.cjs');
const [arq, S, W, N, E, saida] = process.argv.slice(2); if (![arq, S, W, N, E, saida].every(Boolean)) { console.error('uso: <pbf> <s> <w> <n> <e> <saida.json>'); process.exit(1); }
const b = { s: +S, w: +W, n: +N, e: +E }, ids = [], las = [], los = [], enderecos = []; const est = { nosNaArea: 0, nosComEndereco: 0, viasEdificacao: 0, viasComEndereco: 0, comRuaESemNumero: 0 };
const pend = []; const t0 = Date.now();
lerPbf(arq, { tagsDeNos: true,
  no: (id, lat, lon, t) => { if (lat < b.s || lat > b.n || lon < b.w || lon > b.e) return; est.nosNaArea++; ids.push(id); las.push(lat); los.push(lon); if (t && t['addr:street']) { if (t['addr:housenumber']) { est.nosComEndereco++; enderecos.push({ rua: t['addr:street'], numero: parseInt(t['addr:housenumber'], 10), numeroTexto: t['addr:housenumber'], lat, lon, cep: (t['addr:postcode'] || '').replace(/\D/g, '') || null, bairro: t['addr:suburb'] || t['addr:neighbourhood'] || null, fonte: 'osm' }); } else est.comRuaESemNumero++; } },
  via: (id, t, refs) => { if (t.building && t.building !== 'no') { est.viasEdificacao++; } if (t['addr:street'] && t['addr:housenumber']) pend.push({ t, refs }); } });
const achar = id => { let a = 0, c = ids.length - 1; while (a <= c) { const m = (a + c) >> 1; if (ids[m] === id) return m; if (ids[m] < id) a = m + 1; else c = m - 1; } return -1; };
for (const { t, refs } of pend) { const ks = refs.map(achar).filter(k => k >= 0); if (!ks.length) continue; est.viasComEndereco++; enderecos.push({ rua: t['addr:street'], numero: parseInt(t['addr:housenumber'], 10), numeroTexto: t['addr:housenumber'], lat: ks.reduce((a, k) => a + las[k], 0) / ks.length, lon: ks.reduce((a, k) => a + los[k], 0) / ks.length, cep: (t['addr:postcode'] || '').replace(/\D/g, '') || null, bairro: t['addr:suburb'] || t['addr:neighbourhood'] || null, fonte: 'osm' }); }
est.enderecosTotal = enderecos.length; est.segundos = Math.round((Date.now() - t0) / 1000);
fs.writeFileSync(saida, JSON.stringify({ enderecos, estatisticas: est })); console.log(est);
