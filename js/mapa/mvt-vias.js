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
  /* feats: [{cls, nome, linhas:[[[x,y],...],...]}] em coordenadas locais do tile (0..4096) → MVT com rótulo 'nome' */
  function codificarLinhas(feats) {
    const nomes = [], idxN = new Map(), L = B(); L.uint(15, 2); L.str(1, 'vias');
    for (const ft of feats) { const g = B(); let ox = 0, oy = 0;
      for (const ln of ft.linhas) { if (ln.length < 2) continue; g.v((1 & 7) | (1 << 3)); g.v(zz(ln[0][0] - ox)); g.v(zz(ln[0][1] - oy)); ox = ln[0][0]; oy = ln[0][1]; g.v((2 & 7) | ((ln.length - 1) << 3)); for (let i = 1; i < ln.length; i++) { g.v(zz(ln[i][0] - ox)); g.v(zz(ln[i][1] - oy)); ox = ln[i][0]; oy = ln[i][1]; } }
      if (!g.a.length) continue; const f = B(), tg = B(); tg.v(0); tg.v(ft.cls); if (ft.mao) { tg.v(2); tg.v(3); } if (ft.nome) { let k = idxN.get(ft.nome); if (k === undefined) { k = nomes.length; nomes.push(ft.nome); idxN.set(ft.nome, k); } tg.v(1); tg.v(4 + k); }
      f.bytes(2, Uint8Array.from(tg.a)); f.uint(3, 2); f.bytes(4, Uint8Array.from(g.a)); L.bytes(2, Uint8Array.from(f.a)); }
    L.str(3, 'cls'); L.str(3, 'nome'); L.str(3, 'mao'); for (let c = 0; c < 3; c++) { const v = B(); v.uint(5, c); L.bytes(4, Uint8Array.from(v.a)); } { const v = B(); v.uint(5, 1); L.bytes(4, Uint8Array.from(v.a)); } /* valor 3 = mão única */ for (const n of nomes) { const v = B(); v.str(1, n); L.bytes(4, Uint8Array.from(v.a)); } L.uint(5, EXT);
    const T = B(); T.bytes(3, Uint8Array.from(L.a)); return Uint8Array.from(T.a);
  }
  // estilo com rótulos, para o pacote de tiles pré-gerados (.rtiles)
  function estiloPacote(glyphs) {
    const lin = (id, f, minzoom, cor, w) => ({ id, type: 'line', source: 'radian', 'source-layer': 'vias', filter: f, minzoom, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cor, 'line-width': w } });
    const W = (a, b, c) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, a, 16, b, 19, c];
    const rot = (id, cls, minzoom, tam, fonte) => ({ id, type: 'symbol', source: 'radian', 'source-layer': 'vias', filter: ['all', ['==', 'cls', cls], ['has', 'nome']], minzoom, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'nome'], 'text-font': [fonte], 'text-size': tam, 'text-max-angle': 35, 'symbol-spacing': 280 }, paint: { 'text-color': '#2b2b2b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 } });
    return { version: 8, glyphs, sources: { radian: { type: 'vector', tiles: ['radian://{z}/{x}/{y}'], minzoom: 10, maxzoom: 15, attribution: '© OpenStreetMap contributors (ODbL)' } },
      layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#f4f1ea' } },
        lin('c-local', ['==', 'cls', 0], 13, '#cfc9bd', W(1.2, 6.5, 17)), lin('c-col', ['==', 'cls', 1], 11, '#d9a85b', W(1.2, 8.5, 21)), lin('c-art', ['==', 'cls', 2], 10, '#d9873a', W(1.2, 10.5, 25)),
        lin('v-local', ['==', 'cls', 0], 13, '#ffffff', W(0.6, 5, 15)), lin('v-col', ['==', 'cls', 1], 11, '#fdd9a0', W(0.6, 7, 19)), lin('v-art', ['==', 'cls', 2], 10, '#f6a74b', W(0.6, 9, 23)),
        // setas de mão única: '>' ao longo da via, no sentido do traçado (só nos pacotes novos, que têm 'mao')
        { id: 'setas-mao', type: 'symbol', source: 'radian', 'source-layer': 'vias', filter: ['==', ['get', 'mao'], 1], minzoom: 15, layout: { 'symbol-placement': 'line', 'symbol-spacing': 110, 'text-field': '>', 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 18, 15], 'text-keep-upright': false, 'text-rotation-alignment': 'map', 'text-allow-overlap': false }, paint: { 'text-color': '#5a6b85', 'text-halo-color': '#ffffff', 'text-halo-width': 1 } },
        rot('n-art', 2, 12, 13, 'Noto Sans Bold'), rot('n-col', 1, 14, 12, 'Noto Sans Regular'), rot('n-local', 0, 15, 11, 'Noto Sans Regular')] };
  }
  // estilo MapLibre que consome radian://{z}/{x}/{y}
  function estilo() {
    return { version: 8, sources: { radian: { type: 'vector', tiles: ['radian://{z}/{x}/{y}'], minzoom: 8, maxzoom: 16, attribution: '© OpenStreetMap contributors (ODbL)' } },
      layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#f4f1ea' } },
        { id: 'vias-local', type: 'line', source: 'radian', 'source-layer': 'vias', filter: ['==', 'cls', 0], minzoom: 13, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.8, 16, 5, 19, 14] } },
        { id: 'vias-coletora', type: 'line', source: 'radian', 'source-layer': 'vias', filter: ['==', 'cls', 1], minzoom: 11, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fdd9a0', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, 0.8, 16, 7, 19, 18] } },
        { id: 'vias-arterial', type: 'line', source: 'radian', 'source-layer': 'vias', filter: ['==', 'cls', 2], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#f6a74b', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 0.8, 16, 9, 19, 22] } }] };
  }
  return Object.freeze({ codificar, codificarLinhas, tileBox, estilo, estiloPacote, EXT });
});
