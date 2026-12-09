'use strict';
// A busca de âncoras na geometria foi reescrita (O(n²) com haversine -> distância plana + memória).
// Garante o MESMO resultado da versão antiga (congelada em tests/fixtures) e mede o ganho.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const carregar = (codigo) => { const win = { addEventListener() {}, dispatchEvent() {}, document: undefined }; const doc = { addEventListener() {}, createElement: () => ({ getContext: () => null }), readyState: 'loading' };
  new Function('window', 'document', codigo)(win, doc); return win.PacoteEMatoMarcadores; };
const novo = carregar(fs.readFileSync(path.resolve(__dirname, '../js/mapa/marcadores.js'), 'utf8'));
const antigoSrc = fs.readFileSync(path.resolve(__dirname, 'fixtures/marcadores-antigo-referencia.js'), 'utf8'); // versão anterior (haversine O(n²)) congelada como referência
const antigo = carregar(antigoSrc);
assert.ok(novo.segmentosStatusDaRota && antigo.segmentosStatusDaRota);
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
function rota(n, pts, concluidas) {
  const coords = []; let lon = -46.5, lat = -23.55; for (let i = 0; i < pts; i++) { lon += (rnd() - 0.45) * 0.0004; lat += (rnd() - 0.45) * 0.0004; coords.push([+lon.toFixed(6), +lat.toFixed(6)]); }
  const paradas = Array.from({ length: n }, (_, i) => { const c = coords[Math.floor((i + 0.5) * pts / n)]; return { id: 'p' + i, longitude: c[0] + (rnd() - 0.5) * 0.0003, latitude: c[1] + (rnd() - 0.5) * 0.0003, statusEntrega: i < concluidas ? 'entregue' : 'pendente' }; });
  return { paradas, ordem: paradas.map(p => p.id), geometria: { type: 'LineString', coordinates: coords }, proximaParadaId: 'p' + concluidas };
}
for (const [n, pts, conc] of [[10, 400, 0], [10, 400, 4], [60, 3000, 20], [120, 8000, 119]]) {
  const r = rota(n, pts, conc); const a = JSON.stringify(antigo.segmentosStatusDaRota(r)), b = JSON.stringify(novo.segmentosStatusDaRota(r));
  assert.equal(b, a, `diferença com n=${n} pts=${pts} conc=${conc}`);
}
const g = rota(500, 70000, 0); let t = Date.now(); const rn = novo.segmentosStatusDaRota(g); const msNovo = Date.now() - t;
t = Date.now(); const ra = antigo.segmentosStatusDaRota(g); const msAntigo = Date.now() - t; assert.equal(JSON.stringify(rn), JSON.stringify(ra));
t = Date.now(); novo.segmentosStatusDaRota(g); const msCache = Date.now() - t;
console.log(`500 paradas / 70 mil pontos: antigo ${msAntigo} ms | novo ${msNovo} ms | repetido (memória) ${msCache} ms`);
assert.ok(msNovo < msAntigo);
console.log('segmentos-status-equivalencia OK');
