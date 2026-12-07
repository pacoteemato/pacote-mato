/* Radian Mapa Offline — codifica vias do grafo (.rgraph) como tile vetorial MVT (Mapbox Vector Tile v2), 100% no aparelho.
 * Camada "vias": LineString com propriedade cls (0 = local, 1 = coletora, 2 = arterial/rápida). Sem rótulos (glifos não são distribuídos offline ainda). */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianMvtVias = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  const EXT = 4096;
  function tileBox(z, x, y) { const n = 2 ** z, lon = t => t / n * 360 - 180, lat = t => Math.atan(Math.sinh(Math.PI * (1 - 2 * t / n))) * 180 / Math.PI; return { w: lon(x), e: lon(x + 1), n: lat(y), s: lat(y + 1) }; }
  function proj(z, x, y, lo, la) { const n = 2 ** z, fx = (lo + 180) / 360 * n, s = Math.sin(la * Math.PI / 180), fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n; return [Math.round((fx - x) * EXT), Math.round((fy - y) * EXT)]; }
  // --- protobuf mínimo ---
  const B = () => { const a = []; return { a, v(n) { n = n >>> 0 === n ? n : n >>> 0; while (n > 127) { a.push((n & 127) | 128); n >>>= 7; } a.push(n); }, tag(f, t) { this.v((f << 3) | t); }, bytes(f, u8) { this.tag(f, 2); this.v(u8.length); for (let i = 0; i < u8.length; i++) a.push(u8[i]); }, str(f, s) { this.bytes(f, new TextEncoder().encode(s)); }, uint(f, n) { this.tag(f, 0); this.v(n); } }; };
  const zz = n => (n << 1) ^ (n >> 31);
  /* segs: [{a:[lon,lat], b:[lon,lat], cls}] → Uint8Array */
  function codificar(segs, z, x, y) {
    const feats = [];
    for (const s of segs) {
      const p = proj(z, x, y, s.a[0], s.a[1]), q = proj(z, x, y, s.b[0], s.b[1]); if (p[0] === q[0] && p[1] === q[1]) continue;
      const g = B(); g.v((1 & 7) | (1 << 3)); g.v(zz(p[0])); g.v(zz(p[1])); g.v((2 & 7) | (1 << 3)); g.v(zz(q[0] - p[0])); g.v(zz(q[1] - p[1]));
      const f = B(); const tags = B(); tags.v(0); tags.v(s.cls); f.bytes(2, Uint8Array.from(tags.a)); f.uint(3, 2); f.bytes(4, Uint8Array.from(g.a)); feats.push(Uint8Array.from(f.a));
    }
    const L = B(); L.uint(15, 2); L.str(1, 'vias'); for (const f of feats) L.bytes(2, f); L.str(3, 'cls');
    for (let c = 0; c < 3; c++) { const v = B(); v.uint(5, c); L.bytes(4, Uint8Array.from(v.a)); } L.uint(5, EXT);
    const T = B(); T.bytes(3, Uint8Array.from(L.a)); return Uint8Array.from(T.a);
  }
  // estilo MapLibre que consome radian://{z}/{x}/{y}
  function estilo() {
    return { version: 8, sources: { radian: { type: 'vector', tiles: ['radian://{z}/{x}/{y}'], minzoom: 8, maxzoom: 16, attribution: '© OpenStreetMap contributors (ODbL)' } },
      layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#f4f1ea' } },
        { id: 'vias-local', type: 'line', source: 'radian', 'source-layer': 'vias', filter: ['==', 'cls', 0], minzoom: 13, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.8, 16, 5, 19, 14] } },
        { id: 'vias-coletora', type: 'line', source: 'radian', 'source-layer': 'vias', filter: ['==', 'cls', 1], minzoom: 11, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fdd9a0', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, 0.8, 16, 7, 19, 18] } },
        { id: 'vias-arterial', type: 'line', source: 'radian', 'source-layer': 'vias', filter: ['==', 'cls', 2], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#f6a74b', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 0.8, 16, 9, 19, 22] } }] };
  }
  return Object.freeze({ codificar, tileBox, estilo, EXT });
});
