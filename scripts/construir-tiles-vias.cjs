// Gera o pacote de mapa visual offline (.rtiles) a partir de um .rgraph.
// Uso: node scripts/construir-tiles-vias.cjs <entrada.rgraph> <saida.rtiles> [zmin=10] [zmax=15]
// Dados: © OpenStreetMap contributors (ODbL) — o pacote herda a licença ODbL.
'use strict';
const fs = require('fs'), E = require('../js/engine/radian-engine.js'), V = require('../js/mapa/mvt-vias.js');
const [, , entrada, saida, zminA, zmaxA] = process.argv; if (!entrada || !saida) { console.error('uso: construir-tiles-vias.cjs entrada.rgraph saida.rtiles [zmin] [zmax]'); process.exit(1); }
const zmin = +zminA || 10, zmax = +zmaxA || 15, EXT = 4096, BUF = 64;
const buf = fs.readFileSync(entrada), g = E.abrirGrafo(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
const nN = g.lat.length, nE = g.eDe.length, t0 = Date.now();
// 1) arestas não dirigidas únicas, classe por velocidade, nome
const chave = new Map(), arestas = []; // {a,b,cls,nome,mao}  mao=1: só se anda de a para b (mão única)
const dirigida = new Set(); for (let e = 0; e < nE; e++) dirigida.add(g.eDe[e] * nN + g.ePara[e]);
for (let e = 0; e < nE; e++) { const a = g.eDe[e], b = g.ePara[e]; if (!g.forte[a] && !g.forte[b]) continue; const k = a < b ? a * nN + b : b * nN + a; if (chave.has(k)) continue; const v = g.eLen[e] / Math.max(g.eTempo[e], 0.1), cls = v >= 15 ? 2 : v >= 8.5 ? 1 : 0; chave.set(k, arestas.length); arestas.push({ a, b, cls, nome: g.nomes[g.eNome[e]] || '', mao: dirigida.has(b * nN + a) ? 0 : 1 }); }
// 2) encadeia arestas de mesma rua/classe em polilinhas (nó de grau 2)
const inc = new Map(); arestas.forEach((r, i) => { for (const n of [r.a, r.b]) { let l = inc.get(n); if (!l) inc.set(n, (l = [])); l.push(i); } });
const usada = new Uint8Array(arestas.length), poli = [];
const mesmo = (i, j) => arestas[i].cls === arestas[j].cls && arestas[i].nome === arestas[j].nome && arestas[i].mao === arestas[j].mao;
function estender(no, ant, pts, frente) { for (;;) { const l = inc.get(no); if (!l || l.length !== 2) return; const prox = l[0] === ant ? l[1] : l[0]; if (usada[prox] || !mesmo(prox, ant)) return; if (arestas[prox].mao && (frente ? arestas[prox].a !== no : arestas[prox].b !== no)) return; /* mão única: só junta se o sentido continua */ usada[prox] = 1; const r = arestas[prox], ou = r.a === no ? r.b : r.a; pts.push(ou); ant = prox; no = ou; } }
for (let i = 0; i < arestas.length; i++) { if (usada[i]) continue; usada[i] = 1; const r = arestas[i], fim = [r.a, r.b]; estender(r.b, i, fim, true); const ini = []; estender(r.a, i, ini, false); const nos = [...ini.reverse(), ...fim]; poli.push({ nos, cls: r.cls, nome: r.nome, mao: r.mao }); }
console.log('arestas', arestas.length, '→ polilinhas', poli.length, (Date.now() - t0) + ' ms');
// 3) por zoom: projeta, simplifica, recorta por tile
const lonLat = n => [g.lon[n] / 1e7, g.lat[n] / 1e7];
function mundo(z, lo, la) { const n = 2 ** z, s = Math.sin(la * Math.PI / 180); return [(lo + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; }
function clipSeg(x0, y0, x1, y1, lo, hi) { let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0; for (const [p, q] of [[-dx, x0 - lo], [dx, hi - x0], [-dy, y0 - lo], [dy, hi - y0]]) { if (p === 0) { if (q < 0) return null; } else { const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } } } return [x0 + t0 * dx, y0 + t0 * dy, x0 + t1 * dx, y0 + t1 * dy]; }
const tiles = []; // {z,x,y,bytes}
for (let z = zmin; z <= zmax; z++) {
  const minCls = z >= 14 ? 0 : z >= 12 ? 1 : 2, tol = z >= 15 ? 0.6 : z >= 13 ? 1.2 : 2.5, porTile = new Map();
  for (const pl of poli) { if (pl.cls < minCls) continue;
    // projeção em unidades de tile*EXT
    const P = []; for (const n of pl.nos) { const [lo, la] = lonLat(n), [wx, wy] = mundo(z, lo, la), x = wx * EXT, y = wy * EXT, u = P[P.length - 1]; if (!u || Math.hypot(x - u[0], y - u[1]) >= tol) P.push([x, y]); }
    if (P.length < 2) continue;
    let minX = 1e18, maxX = -1e18, minY = 1e18, maxY = -1e18; for (const [x, y] of P) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    const tx0 = Math.floor((minX - BUF) / EXT), tx1 = Math.floor((maxX + BUF) / EXT), ty0 = Math.floor((minY - BUF) / EXT), ty1 = Math.floor((maxY + BUF) / EXT);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const ox = tx * EXT, oy = ty * EXT, linhas = []; let atual = null;
      for (let i = 1; i < P.length; i++) { const c = clipSeg(P[i - 1][0] - ox, P[i - 1][1] - oy, P[i][0] - ox, P[i][1] - oy, -BUF, EXT + BUF); if (!c) { atual = null; continue; }
        const a = [Math.round(c[0]), Math.round(c[1])], b = [Math.round(c[2]), Math.round(c[3])];
        if (atual && atual[atual.length - 1][0] === a[0] && atual[atual.length - 1][1] === a[1]) { if (a[0] !== b[0] || a[1] !== b[1]) atual.push(b); } else { atual = [a, b]; if (a[0] !== b[0] || a[1] !== b[1]) linhas.push(atual); else atual = null; } }
      if (!linhas.length) continue; const k = tx + ',' + ty; let l = porTile.get(k); if (!l) porTile.set(k, (l = [])); l.push({ cls: pl.cls, nome: pl.nome, mao: pl.mao, linhas }); }
  }
  for (const [k, feats] of porTile) { const [x, y] = k.split(',').map(Number); tiles.push({ z, x, y, bytes: V.codificarLinhas(feats) }); }
  console.log('z' + z, porTile.size, 'tiles', (Date.now() - t0) + ' ms');
}
tiles.sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y);
// 4) arquivo
let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180; for (let i = 0; i < nN; i++) { if (!g.forte[i]) continue; const la = g.lat[i] / 1e7, lo = g.lon[i] / 1e7; if (la < minLa) minLa = la; if (la > maxLa) maxLa = la; if (lo < minLo) minLo = lo; if (lo > maxLo) maxLo = lo; }
const meta = Buffer.from(JSON.stringify({ formato: 'rtiles-1', zmin, zmax, bbox: [minLa, minLo, maxLa, maxLo], atribuicao: '© OpenStreetMap contributors (ODbL)', gerado: new Date().toISOString().slice(0, 10) }));
let p = 8 + meta.length; const pad = ((p + 3) & ~3) - p, tab = 4 + tiles.length * 20, total = p + pad + tab + tiles.reduce((s, t) => s + t.bytes.length, 0);
const out = Buffer.alloc(total); out.writeUInt32BE(0x52544c31, 0); out.writeUInt32LE(meta.length, 4); meta.copy(out, 8); p += pad; out.writeUInt32LE(tiles.length, p); p += 4;
let off = 0, d = p + tiles.length * 20; tiles.forEach((t, i) => { const o = p + i * 20; out.writeUInt32LE(t.z, o); out.writeUInt32LE(t.x, o + 4); out.writeUInt32LE(t.y, o + 8); out.writeUInt32LE(off, o + 12); out.writeUInt32LE(t.bytes.length, o + 16); Buffer.from(t.bytes).copy(out, d + off); off += t.bytes.length; });
fs.writeFileSync(saida, out); console.log('gravado', saida, tiles.length, 'tiles', (out.length / 1048576).toFixed(1), 'MB', (Date.now() - t0) + ' ms');
