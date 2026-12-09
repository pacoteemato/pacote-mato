'use strict';
// Contador em lote de pacotes físicos: mesmo resultado da versão individual, mas O(n) em vez de O(n²).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '../js/bipagem/operacoes-pacotes.js'), 'utf8');
const win = { addEventListener() {}, document: { readyState: 'loading', getElementById: () => null, addEventListener() {} } };
new Function('window', 'document', 'global', src.replace(/\}\)\(window\);\s*$/, '})(window);'))(win, win.document, win);
const O = win.PacoteEMatoOperacoesPacotes;
assert.ok(O && typeof O.criarContadorPacotesFisicos === 'function');
const mk = n => ({ paradas: Array.from({ length: n }, (_, i) => ({
  id: 'p' + i, enderecoOriginal: `Rua ${i % 37} ${i % 5 ? 'Alfa' : 'Beta'}, ${100 + (i % 61)}`, logradouro: `Rua ${i % 37}`, numero: String(100 + (i % 61)),
  pacotes: ['C' + i, 'C' + (i % 7)], statusEntrega: i % 11 === 0 ? 'entregue' : 'pendente' })) });
const rota = mk(300);
const contar = O.criarContadorPacotesFisicos(rota);
for (const p of rota.paradas) assert.equal(contar(p), O.quantidadePacotesFisicos(rota, p));
assert.equal(contar(null), 0);
const grande = mk(500); const t0 = Date.now(); const c = O.criarContadorPacotesFisicos(grande); grande.paradas.forEach(p => c(p)); const ms = Date.now() - t0;
const t1 = Date.now(); grande.paradas.forEach(p => O.quantidadePacotesFisicos(grande, p)); const msAntigo = Date.now() - t1;
console.log(`contador em lote 500: ${ms} ms | individual (O(n²)): ${msAntigo} ms`);
assert.ok(ms < msAntigo || ms < 50);
console.log('contador-pacotes-fisicos OK');
