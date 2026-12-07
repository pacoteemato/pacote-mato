'use strict';
// Extrai de um .pbf do OpenStreetMap (ex.: Geofabrik) as vias roteáveis por moto + restrições de conversão dentro de um
// retângulo, e grava NDJSON (uma linha por elemento) para o Radian Engine. Leitura em streaming, sem dependências.
// Uso: node --max-old-space-size=6144 scripts/extrair-pbf.cjs <arquivo.pbf> <sul> <oeste> <norte> <leste> <saida.ndjson>
// Dados © contribuidores do OpenStreetMap (ODbL).
const fs = require('node:fs'), zlib = require('node:zlib');
const [arq, S, W, N, E, saida] = process.argv.slice(2);
if (![arq, S, W, N, E, saida].every(Boolean)) { console.error('uso: <pbf> <sul> <oeste> <norte> <leste> <saida.ndjson>'); process.exit(1); }
const bbox = { s: +S, w: +W, n: +N, e: +E };

// ---- protobuf mínimo ----
class Leitor { constructor(b, i = 0, f = b.length) { this.b = b; this.i = i; this.f = f; }
  varint() { let r = 0, m = 1, x; do { x = this.b[this.i++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; }
  sv() { const n = this.varint(); return n % 2 ? -(n + 1) / 2 : n / 2; }
  campos(cb) { while (this.i < this.f) { const k = this.varint(), n = Math.floor(k / 8), t = k & 7; let v; if (t === 0) v = this.varint(); else if (t === 2) { const l = this.varint(); v = [this.i, this.i + l]; this.i += l; } else if (t === 1) { v = this.i; this.i += 8; } else if (t === 5) { v = this.i; this.i += 4; } else throw new Error('wire ' + t); cb(n, t, v); } }
  packed(ini, fim, sinal) { const o = [], r = new Leitor(this.b, ini, fim); while (r.i < r.f) o.push(sinal ? r.sv() : r.varint()); return o; } }

const HW_OK = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service']);
// nós dentro do retângulo: ids ordenados (PBF) + lat/lon em 1e-7 grau
const ids = [], las = [], los = []; const blocosIds = [];
let vias = [], restricoes = [];
let nNos = 0, nVias = 0, nRel = 0;

function bloco(buf) {
  let st = [], gr = [], gran = 100, offLa = 0, offLo = 0;
  new Leitor(buf).campos((n, t, v) => { if (n === 1) { const r = new Leitor(buf, v[0], v[1]); r.campos((_, __, s) => st.push(buf.toString('utf8', s[0], s[1]))); } else if (n === 2) gr.push(v); else if (n === 17) gran = v; else if (n === 19) offLa = v; else if (n === 20) offLo = v; });
  for (const g of gr) new Leitor(buf, g[0], g[1]).campos((n, t, v) => {
    if (n === 2) { // DenseNodes
      let pid, pla, plo; new Leitor(buf, v[0], v[1]).campos((m, _, s) => { if (m === 1) pid = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], true); else if (m === 8) pla = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], true); else if (m === 9) plo = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], true); });
      let id = 0, la = 0, lo = 0; for (let k = 0; k < pid.length; k++) { id += pid[k]; la += pla[k]; lo += plo[k]; nNos++; const lat = (offLa + gran * la) * 1e-9, lon = (offLo + gran * lo) * 1e-9; if (lat >= bbox.s && lat <= bbox.n && lon >= bbox.w && lon <= bbox.e) { ids.push(id); las.push(Math.round(lat * 1e7)); los.push(Math.round(lon * 1e7)); } }
    } else if (n === 3) { // Way
      let id = 0, ks = [], vs = [], refs = []; new Leitor(buf, v[0], v[1]).campos((m, _, s) => { if (m === 1) id = s; else if (m === 2) ks = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], false); else if (m === 3) vs = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], false); else if (m === 8) refs = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], true); });
      nVias++; const tags = {}; for (let k = 0; k < ks.length; k++) tags[st[ks[k]]] = st[vs[k]];
      if (!HW_OK.has(tags.highway)) return; let a = 0; const nodes = refs.map(d => (a += d));
      const keep = {}; for (const k of ['highway', 'name', 'ref', 'oneway', 'junction', 'maxspeed', 'access', 'motor_vehicle', 'motorcycle', 'area']) if (tags[k] !== undefined) keep[k] = tags[k];
      vias.push({ type: 'way', id, nodes, tags: keep });
    } else if (n === 4) { // Relation
      let id = 0, ks = [], vs = [], roles = [], mem = [], tps = []; new Leitor(buf, v[0], v[1]).campos((m, _, s) => { if (m === 1) id = s; else if (m === 2) ks = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], false); else if (m === 3) vs = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], false); else if (m === 8) roles = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], false); else if (m === 9) mem = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], true); else if (m === 10) tps = new Leitor(buf).packed.call(new Leitor(buf), s[0], s[1], false); });
      nRel++; const tags = {}; for (let k = 0; k < ks.length; k++) tags[st[ks[k]]] = st[vs[k]];
      if (tags.type !== 'restriction') return; let a = 0; const members = mem.map((d, k) => { a += d; return { type: ['node', 'way', 'relation'][tps[k]], ref: a, role: st[roles[k]] }; });
      restricoes.push({ type: 'relation', id, tags: { type: 'restriction', restriction: tags.restriction, ...(tags.except ? { except: tags.except } : {}) }, members });
    }
  });
}

const fd = fs.openSync(arq, 'r'); const tam = fs.fstatSync(fd).size; let pos = 0; const t0 = Date.now(); let ultimo = 0;
const lerBytes = (n) => { const b = Buffer.alloc(n); const r = fs.readSync(fd, b, 0, n, pos); pos += r; return b; };
while (pos < tam) {
  if (pos + 4 > tam) break; const hl = lerBytes(4).readUInt32BE(0); if (pos + hl > tam) break; const hdr = lerBytes(hl); let tipo = '', dsz = 0; new Leitor(hdr).campos((n, t, v) => { if (n === 1) tipo = hdr.toString('utf8', v[0], v[1]); else if (n === 3) dsz = v; });
  if (pos + dsz > tam) break; const blob = lerBytes(dsz); if (tipo !== 'OSMData') continue; let raw = null, z = null; new Leitor(blob).campos((n, t, v) => { if (n === 1) raw = blob.subarray(v[0], v[1]); else if (n === 3) z = blob.subarray(v[0], v[1]); });
  bloco(raw || zlib.inflateSync(z));
  if (Date.now() - ultimo > 15000) { ultimo = Date.now(); console.log(((pos / tam) * 100).toFixed(1) + '% | nós na área ' + ids.length + ' | vias roteáveis ' + vias.length + ' | ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
}
fs.closeSync(fd);
// nós usados pelas vias (busca binária nos ids ordenados)
const ord = ids.every((x, i) => i === 0 || ids[i - 1] < x); if (!ord) throw new Error('nós fora de ordem no PBF');
const achar = id => { let a = 0, b = ids.length - 1; while (a <= b) { const m = (a + b) >> 1; if (ids[m] === id) return m; if (ids[m] < id) a = m + 1; else b = m - 1; } return -1; };
const usados = new Set(); const viasNaArea = vias.filter(w => w.nodes.some(r => achar(r) >= 0));
viasNaArea.forEach(w => w.nodes.forEach(r => { if (achar(r) >= 0) usados.add(r); }));
const resR = restricoes.filter(r => r.members.some(m => m.type === 'node' && achar(m.ref) >= 0));
const out = fs.openSync(saida, 'w'); const esc = o => fs.writeSync(out, JSON.stringify(o) + '\n');
for (const id of usados) { const k = achar(id); esc({ type: 'node', id, lat: las[k] / 1e7, lon: los[k] / 1e7 }); }
viasNaArea.forEach(esc); resR.forEach(esc); fs.closeSync(out);
console.log(`FIM em ${((Date.now() - t0) / 1000).toFixed(0)} s: nós lidos ${nNos}, nós na área ${ids.length}, vias roteáveis na área ${viasNaArea.length}, nós usados ${usados.size}, restrições ${resR.length}, relações ${nRel}. Saída ${(fs.statSync(saida).size / 1048576).toFixed(1)} MB`);
