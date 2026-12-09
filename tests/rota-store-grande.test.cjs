'use strict';
// Rotas grandes: compactação de geometria (6 casas), retrato visual deduplicado, snapshot com limite de cota.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '../js/core/rota-store.js'), 'utf8');
const mem = new Map(); const QUOTA = 5 * 1024 * 1024;
const localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, removeItem: k => mem.delete(k),
  setItem(k, v) { let t = v.length; for (const [kk, vv] of mem) if (kk !== k) t += vv.length; if (t > QUOTA) { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } mem.set(k, String(v)); } };
const win = { addEventListener() {}, dispatchEvent() {}, localStorage, CustomEvent: class {} };
new Function('window', 'localStorage', 'document', 'structuredClone', src)(win, localStorage, { addEventListener() {} }, structuredClone);
const S = win.PacoteEMatoRotaStore; assert.ok(S);
const N = 500, PTS = 70000;
const coords = Array.from({ length: PTS }, (_, i) => [-46.4964463829174 - i * 0.0000123456789, -23.5478261234567 + (i % 100) * 0.00001234567891]);
const base = () => ({ id: 'r1', nome: 'grande', status: 'ativa', paradas: Array.from({ length: N }, (_, i) => ({ id: 'p' + i, latitude: -23.55 + i * 1e-4, longitude: -46.49 + i * 1e-4, endereco: 'Rua ' + i, pacotes: ['A' + i] })),
  ordem: Array.from({ length: N }, (_, i) => 'p' + i), rotaOtimizada: true, otimizadoEm: 1, geometria: { type: 'LineString', coordinates: coords }, distanciaTotalMetros: 90000, duracaoDirecaoSegundos: 9000 });
const r = base(); r.visualStatusBase = { geometria: JSON.parse(JSON.stringify(r.geometria)), ordem: r.ordem.slice(), capturadoEm: 1 };
const antes = JSON.stringify(r).length;
const n = S.normalizarRota(r);
const depois = JSON.stringify(n).length;
console.log(`texto da rota: ${(antes / 1024) | 0} KB -> ${(depois / 1024) | 0} KB`);
assert.ok(n.visualStatusBase.geometria === n.geometria, 'retrato idêntico compartilha referência');
// qualidade: nenhum ponto se desloca mais que ~0,15 m; contagem e extremos preservados
const hav = (a, b) => { const k = Math.PI / 180, x = Math.sin((b[1] - a[1]) * k / 2) ** 2 + Math.cos(a[1] * k) * Math.cos(b[1] * k) * Math.sin((b[0] - a[0]) * k / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
assert.equal(n.geometria.coordinates.length, PTS);
let max = 0; n.geometria.coordinates.forEach((c, i) => { max = Math.max(max, hav(c, coords[i])); });
console.log(`maior deslocamento de ponto: ${max.toFixed(3)} m`); assert.ok(max < 0.15);
// idempotente
assert.deepEqual(S.normalizarRota(n).geometria, n.geometria);
// retrato DIFERENTE (rota recalculada) é preservado
const r2 = base(); r2.visualStatusBase = { geometria: { type: 'LineString', coordinates: coords.slice(0, 100) }, ordem: r2.ordem.slice(), capturadoEm: 1 };
const n2 = S.normalizarRota(r2); assert.equal(n2.visualStatusBase.geometria.coordinates.length, 100); assert.notEqual(n2.visualStatusBase.geometria, n2.geometria);
// MultiLineString também
const r3 = base(); r3.geometria = { type: 'MultiLineString', coordinates: [coords.slice(0, 10), coords.slice(10, 20)] };
assert.equal(S.normalizarRota(r3).geometria.coordinates[1].length, 10);
// snapshot: rota grande cabe na cota (versão leve), e o snapshot antigo não fica obsoleto
(async () => {
  await S.salvarRota(base(), { ativa: true, firestore: false });
  const chave = [...mem.keys()].find(k => /snapshot/.test(k)); assert.ok(chave, 'snapshot gravado');
  const snap = JSON.parse(mem.get(chave)); assert.equal(snap.paradas.length, N); assert.equal(snap.id, 'r1');
  console.log(`snapshot: ${(mem.get(chave).length / 1024) | 0} KB, geometria ${snap.geometria ? 'inclusa' : 'omitida (marcada para recalcular)'}`);
  assert.ok(mem.get(chave).length < QUOTA);
  console.log('rota-store-grande OK');
})().catch(e => { console.error(e); process.exit(1); });
