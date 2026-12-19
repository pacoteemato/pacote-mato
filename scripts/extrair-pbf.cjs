'use strict';
// Extrai de um .pbf do OpenStreetMap (ex.: Geofabrik) as vias roteáveis por moto + restrições de conversão dentro de um
// retângulo, e grava NDJSON (uma linha por elemento) para o Radian Engine.
// Uso: node --max-old-space-size=6144 scripts/extrair-pbf.cjs <arquivo.pbf> <sul> <oeste> <norte> <leste> <saida.ndjson>
// Dados © contribuidores do OpenStreetMap (ODbL).
const fs = require('node:fs'), { lerPbf } = require('./lib/pbf.cjs');
const [arq, S, W, N, E, saida] = process.argv.slice(2);
if (![arq, S, W, N, E, saida].every(Boolean)) { console.error('uso: <pbf> <sul> <oeste> <norte> <leste> <saida.ndjson>'); process.exit(1); }
const b = { s: +S, w: +W, n: +N, e: +E };
const HW = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service']);
const ids = [], las = [], los = [], vias = [], restr = []; let nNos = 0; const t0 = Date.now();
lerPbf(arq, {
  no: (id, lat, lon) => { nNos++; if (lat >= b.s && lat <= b.n && lon >= b.w && lon <= b.e) { ids.push(id); las.push(Math.round(lat * 1e7)); los.push(Math.round(lon * 1e7)); } },
  via: (id, t, refs) => { if (!HW.has(t.highway)) return; const k = {}; for (const c of ['highway', 'name', 'ref', 'oneway', 'junction', 'maxspeed', 'access', 'motor_vehicle', 'motorcycle', 'area', 'bridge', 'tunnel', 'layer']) if (t[c] !== undefined) k[c] = t[c]; vias.push({ type: 'way', id, nodes: refs, tags: k }); },
  relacao: (id, t, m) => { if (t.type === 'restriction') restr.push({ type: 'relation', id, tags: { type: 'restriction', restriction: t.restriction, ...(t.except ? { except: t.except } : {}) }, members: m }); },
  progresso: p => console.log((p * 100).toFixed(1) + '% | nós na área ' + ids.length + ' | vias ' + vias.length + ' | ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s')
});
for (let i = 1; i < ids.length; i++) if (ids[i - 1] >= ids[i]) throw new Error('nós fora de ordem no PBF');
const achar = id => { let a = 0, c = ids.length - 1; while (a <= c) { const m = (a + c) >> 1; if (ids[m] === id) return m; if (ids[m] < id) a = m + 1; else c = m - 1; } return -1; };
const usados = new Set(), naArea = vias.filter(w => w.nodes.some(r => achar(r) >= 0)); naArea.forEach(w => w.nodes.forEach(r => { if (achar(r) >= 0) usados.add(r); }));
const rr = restr.filter(r => r.members.some(m => m.type === 'node' && achar(m.ref) >= 0));
const out = fs.openSync(saida, 'w'), esc = o => fs.writeSync(out, JSON.stringify(o) + '\n');
for (const id of usados) { const k = achar(id); esc({ type: 'node', id, lat: las[k] / 1e7, lon: los[k] / 1e7 }); } naArea.forEach(esc); rr.forEach(esc); fs.closeSync(out);
console.log(`FIM em ${((Date.now() - t0) / 1000).toFixed(0)} s: nós lidos ${nNos}, nós na área ${ids.length}, vias roteáveis ${naArea.length}, nós usados ${usados.size}, restrições ${rr.length}. Saída ${(fs.statSync(saida).size / 1048576).toFixed(1)} MB`);
