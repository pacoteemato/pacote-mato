'use strict';
// Mapa offline: ruas de mão única saem marcadas (mao=1) e a linha vai NO SENTIDO permitido; o estilo desenha a seta '>'.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const E = require('../js/engine/radian-engine.js'), V = require('../js/mapa/mvt-vias.js');
const n = (id, lat, lon) => ({ type: 'node', id, lat, lon }), via = (id, nodes, tags) => ({ type: 'way', id, nodes, tags: Object.assign({ highway: 'residential' }, tags) });
// quadra: A mão única para o leste, B mão dupla; mais vias para tudo ficar conectado
const osm = { elements: [n(1, -10, -48), n(2, -10, -47.996), n(3, -10.004, -47.996), n(4, -10.004, -48),
  via(10, [1, 2], { oneway: 'yes', name: 'Rua A' }), via(11, [2, 3], { name: 'Rua B' }), via(12, [3, 4], { name: 'Rua C' }), via(13, [4, 1], { name: 'Rua D' })] };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setas-')), g = path.join(dir, 't.rgraph'), t = path.join(dir, 't.rtiles');
fs.writeFileSync(g, E.serializarGrafo(E.construirGrafo(osm)));
execFileSync(process.execPath, [path.join(__dirname, '../scripts/construir-tiles-vias.cjs'), g, t, '15', '15'], { stdio: 'pipe' });
const R = require('../js/mapa/rtiles.js'), pac = R.abrir(new Uint8Array(fs.readFileSync(t)));
// decodificador mínimo de MVT (só o necessário: chaves, valores, tags e a 1ª linha de cada feição)
function lerVarint(b, p) { let v = 0, s = 0, c; do { c = b[p.i++]; v += (c & 127) * 2 ** s; s += 7; } while (c & 128); return v; }
function campos(b) { const p = { i: 0 }, out = []; while (p.i < b.length) { const k = lerVarint(b, p), f = k >> 3, w = k & 7; if (w === 0) out.push([f, lerVarint(b, p)]); else if (w === 2) { const L = lerVarint(b, p); out.push([f, b.subarray(p.i, p.i + L)]); p.i += L; } else if (w === 5) { out.push([f, null]); p.i += 4; } else throw new Error('wire ' + w); } return out; }
const zz = v => (v >>> 1) ^ -(v & 1), feicoes = [];
for (const t2 of pac.tiles ? pac.tiles() : []) void t2;
const lista = typeof pac.listar === 'function' ? pac.listar() : null;
const bytesDe = (z, x, y) => pac.tile(z, x, y);
const [x0, y0] = (() => { const z = 15, nz = 2 ** z, lo = -47.998, la = -10.002, s = Math.sin(la * Math.PI / 180); return [Math.floor((lo + 180) / 360 * nz), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * nz)]; })();
let achou = 0;
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const b = bytesDe(15, x0 + dx, y0 + dy); if (!b) continue; achou++;
  for (const [f, cam] of campos(b)) { if (f !== 3) continue; const L = campos(cam), chaves = L.filter(c => c[0] === 3).map(c => new TextDecoder().decode(c[1])), vals = L.filter(c => c[0] === 4).map(c => { const v = campos(c[1])[0]; return v[0] === 1 ? new TextDecoder().decode(v[1]) : v[1]; });
    for (const [ff, ft] of L) { if (ff !== 2) continue; const F = campos(ft), tg = []; let geo = null; for (const [k, v] of F) { if (k === 2) { const p = { i: 0 }; while (p.i < v.length) tg.push(lerVarint(v, p)); } if (k === 4) geo = v; }
      const props = {}; for (let i = 0; i < tg.length; i += 2) props[chaves[tg[i]]] = vals[tg[i + 1]]; const p = { i: 0 }; const pts = []; let cx = 0, cy = 0; while (p.i < geo.length) { const c = lerVarint(geo, p), id = c & 7, cnt = c >> 3; for (let q = 0; q < cnt; q++) { cx += zz(lerVarint(geo, p)); cy += zz(lerVarint(geo, p)); pts.push([cx, cy]); } if (id !== 1 && id !== 2) break; }
      feicoes.push({ props, pts }); } } }
assert.ok(achou > 0, 'tiles gerados');
const A = feicoes.filter(f => f.props.nome === 'Rua A'), B = feicoes.filter(f => f.props.nome === 'Rua B');
assert.ok(A.length && A.every(f => f.props.mao === 1), 'Rua A marcada como mão única');
assert.ok(A.every(f => f.pts[f.pts.length - 1][0] > f.pts[0][0]), 'linha da Rua A vai para o leste (sentido permitido)');
assert.ok(B.length && B.every(f => f.props.mao === undefined), 'Rua B (mão dupla) sem marca');
const estilo = V.estiloPacote('x'), seta = estilo.layers.find(l => l.id === 'setas-mao'); assert.ok(seta && seta.layout['text-field'] === '>' && seta.layout['text-keep-upright'] === false);
console.log('PASSOU: mapa offline marca mão única no sentido certo e o estilo desenha as setas.');
