/* Pacote de tiles vetoriais .rtiles (pré-gerados no PC a partir da malha viária; abrir = ler o cabeçalho, sem construir grafo).
 * Layout: "RTL1" | u32 metaLen | meta JSON | pad→4 | u32 n | n×(z,x,y,off,len : u32) ordenados por (z,x,y) | dados. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianRTiles = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  function abrir(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint32(0, false) !== 0x52544c31) throw new Error('arquivo .rtiles inválido');
    const ml = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + ml)));
    let p = 8 + ml; p = (p + 3) & ~3; const n = dv.getUint32(p, true); p += 4; const tab = p, dados = p + n * 20;
    const cmp = (i, z, x, y) => { const o = tab + i * 20, a = dv.getUint32(o, true); if (a !== z) return a - z; const b = dv.getUint32(o + 4, true); if (b !== x) return b - x; return dv.getUint32(o + 8, true) - y; };
    function tile(z, x, y) { let a = 0, b = n - 1; while (a <= b) { const m = (a + b) >> 1, c = cmp(m, z, x, y); if (c === 0) { const o = tab + m * 20, off = dv.getUint32(o + 12, true), len = dv.getUint32(o + 16, true); return bytes.subarray(dados + off, dados + off + len); } if (c < 0) a = m + 1; else b = m - 1; } return null; }
    return { meta, total: n, tile };
  }
  return Object.freeze({ abrir });
});
