/* Radian Geocoder — índice COMPACTO sob demanda (formato .rgeo2).
 * Em vez de materializar milhões de objetos, mantém só: diretório de logradouros (nome, núcleo normalizado, tipo — pré-calculados no PC)
 * + um único Uint8Array com os pontos de cada logradouro em varint/delta. Os pontos de UMA rua só são decodificados quando ela é consultada
 * (cache LRU pequeno). Devolve um objeto compatível com RadianGeocoder.geocodificar (ruas/porToken/total).
 * Formato: u32 tamanhoCabeçalho | cabeçalho JSON (preenchido com espaços até múltiplo de 4) | Int32[nr+1] offsets | Int32[nr] contagens | dados.
 * Bloco de uma rua (ordenado por bairro, número): por ponto zigzag-varint de Δbairro, Δnúmero, Δlat(1e-6°), Δlon, Δcep. */
(function (raiz, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else raiz.RadianIndiceCompacto = fab(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const zz = v => (v << 1) ^ (v >> 31), uz = v => (v >>> 1) ^ -(v & 1);
  class Escritor { constructor() { this.b = new Uint8Array(1 << 20); this.n = 0; } v(x) { x = x >>> 0; if (this.n + 5 > this.b.length) { const nb = new Uint8Array(this.b.length * 2); nb.set(this.b); this.b = nb; } while (x > 127) { this.b[this.n++] = (x & 127) | 128; x >>>= 7; } this.b[this.n++] = x; } z(x) { this.v(zz(x)); } fim() { return this.b.subarray(0, this.n); } }

  /** grupos: [{nome, nucleo, tipo, pontos:[{b:idxBairro,num,la(1e6),lo(1e6),cep}] já ordenados por (b,num)}] ; bairros: string[] */
  function serializar(grupos, bairros, fonte, municipio) {
    const w = new Escritor(), off = new Int32Array(grupos.length + 1), cnt = new Int32Array(grupos.length);
    grupos.forEach((g, i) => { off[i] = w.n; cnt[i] = g.pontos.length; let b0 = 0, n0 = 0, la0 = 0, lo0 = 0, c0 = 0; for (const p of g.pontos) { w.z(p.b - b0); w.z(p.num - n0); w.z(p.la - la0); w.z(p.lo - lo0); w.z(p.cep - c0); b0 = p.b; n0 = p.num; la0 = p.la; lo0 = p.lo; c0 = p.cep; } }); off[grupos.length] = w.n;
    let cab = JSON.stringify({ versao: 2, nr: grupos.length, total: cnt.reduce((a, b) => a + b, 0), ruas: grupos.map(g => [g.nome, g.nucleo, g.tipo || '']), bairros, fonte, municipio: municipio || undefined }); while (new TextEncoder().encode(cab).length % 4) cab += ' ';
    const cb = new TextEncoder().encode(cab), dados = w.fim(), out = new Uint8Array(4 + cb.length + off.byteLength + cnt.byteLength + dados.length), dv = new DataView(out.buffer);
    dv.setUint32(0, cb.length, true); out.set(cb, 4); out.set(new Uint8Array(off.buffer), 4 + cb.length); out.set(new Uint8Array(cnt.buffer), 4 + cb.length + off.byteLength); out.set(dados, 4 + cb.length + off.byteLength + cnt.byteLength); return out;
  }

  /** Abre o arquivo (já descompactado do gzip). `lru` = quantas ruas decodificadas ficam em cache. */
  function abrir(bytes, opc) {
    const lru = (opc && opc.lru) || 64; let u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); if (u8.byteOffset % 4) u8 = Uint8Array.from(u8);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), hl = dv.getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl))), nr = cab.nr;
    const oOff = u8.byteOffset + 4 + hl, off = new Int32Array(u8.buffer, oOff, nr + 1), cnt = new Int32Array(u8.buffer, oOff + (nr + 1) * 4, nr), dados = u8.subarray(4 + hl + (nr + 1) * 4 + nr * 4);
    const cache = new Map(); // i → pontos[]
    function decodificar(i) {
      let pts = cache.get(i); if (pts) { cache.delete(i); cache.set(i, pts); return pts; }
      let p = off[i]; const n = cnt[i]; pts = new Array(n); let b = 0, num = 0, la = 0, lo = 0, cep = 0;
      const lerz = () => { let x = 0, s = 0, c; do { c = dados[p++]; x |= (c & 127) << s; s += 7; } while (c & 128); return uz(x); };
      for (let k = 0; k < n; k++) { b += lerz(); num += lerz(); la += lerz(); lo += lerz(); cep += lerz(); pts[k] = { numero: num, lat: la / 1e6, lon: lo / 1e6, cep: cep ? String(cep).padStart(8, '0') : null, bairro: cab.bairros[b] || null, fonte: cab.fonte }; }
      cache.set(i, pts); if (cache.size > lru) cache.delete(cache.keys().next().value); return pts;
    }
    const ruas = new Map(); // mesmo contrato do índice em memória, mas `pontos` é calculado sob demanda
    for (let i = 0; i < nr; i++) { const [nome, nucleo, tipo] = cab.ruas[i]; ruas.set(nucleo, { tipo, nucleo, nome, get pontos() { return decodificar(i); }, qtd: cnt[i] }); }
    const porToken = new Map(); for (const r of ruas.values()) for (const t of new Set(r.nucleo.split(' '))) { const a = porToken.get(t); if (a) a.push(r); else porToken.set(t, [r]); }
    return { ruas, porToken, total: cab.total, fonte: cab.fonte, municipio: cab.municipio || undefined, compacto: true, cacheTamanho: () => cache.size, bytes: u8.byteLength };
  }
  return { serializar, abrir };
});
