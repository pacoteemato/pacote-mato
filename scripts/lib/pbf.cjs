'use strict';
// Leitor mínimo do formato .osm.pbf (OpenStreetMap), em streaming, sem dependências.
// lerPbf(arquivo, { no(id,lat,lon,tags), via(id,tags,refs), relacao(id,tags,membros), progresso(pct), tagsDeNos:boolean })
const fs = require('node:fs'), zlib = require('node:zlib');
class Leitor { constructor(b, i = 0, f = b.length) { this.b = b; this.i = i; this.f = f; }
  varint() { let r = 0, m = 1, x; do { x = this.b[this.i++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; }
  campos(cb) { while (this.i < this.f) { const k = this.varint(), n = Math.floor(k / 8), t = k & 7; let v; if (t === 0) v = this.varint(); else if (t === 2) { const l = this.varint(); v = [this.i, this.i + l]; this.i += l; } else if (t === 1) { v = this.i; this.i += 8; } else if (t === 5) { v = this.i; this.i += 4; } else throw new Error('wire ' + t); cb(n, t, v); } }
  packed(ini, fim, sinal) { const o = [], r = new Leitor(this.b, ini, fim); while (r.i < r.f) { const n = r.varint(); o.push(sinal ? (n % 2 ? -(n + 1) / 2 : n / 2) : n); } return o; } }
function lerPbf(arq, cb) {
  const fd = fs.openSync(arq, 'r'), tam = fs.fstatSync(fd).size; let pos = 0, ultimo = 0;
  const ler = n => { const b = Buffer.alloc(n); pos += fs.readSync(fd, b, 0, n, pos); return b; };
  while (pos + 4 <= tam) {
    const hl = ler(4).readUInt32BE(0); if (pos + hl > tam) break; const hdr = ler(hl); let tipo = '', dsz = 0; new Leitor(hdr).campos((n, t, v) => { if (n === 1) tipo = hdr.toString('utf8', v[0], v[1]); else if (n === 3) dsz = v; });
    if (pos + dsz > tam) break; const blob = ler(dsz); if (tipo !== 'OSMData') continue;
    let raw = null, z = null; new Leitor(blob).campos((n, t, v) => { if (n === 1) raw = blob.subarray(v[0], v[1]); else if (n === 3) z = blob.subarray(v[0], v[1]); });
    const buf = raw || zlib.inflateSync(z); const P = new Leitor(buf); const st = [], gr = []; let gran = 100, oLa = 0, oLo = 0;
    P.campos((n, t, v) => { if (n === 1) new Leitor(buf, v[0], v[1]).campos((_, __, s) => st.push(buf.toString('utf8', s[0], s[1]))); else if (n === 2) gr.push(v); else if (n === 17) gran = v; else if (n === 19) oLa = v; else if (n === 20) oLo = v; });
    const pk = (s, sg) => P.packed(s[0], s[1], sg), tg = (ks, vs) => { const o = {}; for (let k = 0; k < ks.length; k++) o[st[ks[k]]] = st[vs[k]]; return o; };
    for (const g of gr) new Leitor(buf, g[0], g[1]).campos((n, t, v) => {
      if (n === 2 && cb.no) { let pid = [], pla = [], plo = [], kv = null; new Leitor(buf, v[0], v[1]).campos((m, _, s) => { if (m === 1) pid = pk(s, true); else if (m === 8) pla = pk(s, true); else if (m === 9) plo = pk(s, true); else if (m === 10 && cb.tagsDeNos) kv = pk(s, false); });
        let id = 0, la = 0, lo = 0, q = 0; for (let k = 0; k < pid.length; k++) { id += pid[k]; la += pla[k]; lo += plo[k]; let tags = null; if (kv) { while (kv[q] !== 0 && q < kv.length) { (tags || (tags = {}))[st[kv[q]]] = st[kv[q + 1]]; q += 2; } q++; } cb.no(id, (oLa + gran * la) * 1e-9, (oLo + gran * lo) * 1e-9, tags); } }
      else if (n === 3 && cb.via) { let id = 0, ks = [], vs = [], refs = []; new Leitor(buf, v[0], v[1]).campos((m, _, s) => { if (m === 1) id = s; else if (m === 2) ks = pk(s, false); else if (m === 3) vs = pk(s, false); else if (m === 8) refs = pk(s, true); }); let a = 0; cb.via(id, tg(ks, vs), refs.map(d => (a += d))); }
      else if (n === 4 && cb.relacao) { let id = 0, ks = [], vs = [], roles = [], mem = [], tps = []; new Leitor(buf, v[0], v[1]).campos((m, _, s) => { if (m === 1) id = s; else if (m === 2) ks = pk(s, false); else if (m === 3) vs = pk(s, false); else if (m === 8) roles = pk(s, false); else if (m === 9) mem = pk(s, true); else if (m === 10) tps = pk(s, false); }); let a = 0; cb.relacao(id, tg(ks, vs), mem.map((d, k) => { a += d; return { type: ['node', 'way', 'relation'][tps[k]], ref: a, role: st[roles[k]] }; })); }
    });
    if (cb.progresso && Date.now() - ultimo > 15000) { ultimo = Date.now(); cb.progresso(pos / tam); }
  }
  fs.closeSync(fd);
}
module.exports = { lerPbf };
