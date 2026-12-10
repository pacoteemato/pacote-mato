'use strict';
// O guia nativo precisa do índice global da manobra (toIndex recomeça a cada trecho) e só da próxima parada.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '../js/navegacao/navegacao.js'), 'utf8').replace(/\r\n/g, '\n');
const pegar = nome => { const i = src.indexOf('  function ' + nome + '('); assert.ok(i > 0, nome); return src.slice(i, src.indexOf('\n  }\n', i) + 5); };
const rota = { geometria: {}, instrucoes: [
  { toIndex: 2, globalToIndex: 2, f: 'A' }, { toIndex: 9, globalToIndex: 9, f: 'reta sem rua nova', reta: true },
  { toIndex: 5, globalToIndex: 172, f: 'B' }, { toIndex: 40, f: 'C (rota antiga, sem índice global)' }] };
const dados = new Function('rota', 'geometriaPontos', 'retaRelevante', 'fraseManobra', 'proxima', 'coordenadaValida', 'vozAtiva',
  pegar('indiceGlobalInstrucao') + pegar('dadosGuiaNativo') + 'return dadosGuiaNativo();')(
  rota, () => [[-46, -23], [-46.1, -23.1]], (l, k) => !l[k].reta, i => i.f, () => ({ id: 7, latitude: -23.5, longitude: -46.5 }), () => true, false);
assert.deepEqual(dados.manobras.map(m => m.idx), [2, 172, 40]);
assert.deepEqual(dados.paradas, [{ id: '7', lat: -23.5, lon: -46.5 }]);
assert.equal(dados.voz, false);
console.log('guia-nativo-dados OK');
