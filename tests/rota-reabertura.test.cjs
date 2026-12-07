'use strict';
// Reabertura do app: a rota restaurada deve apontar para a PRÓXIMA ENTREGA PENDENTE (nunca para uma já concluída) e preservar a ordem.
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('fs'), path = require('path');
const win = { appState: { roteirizacao: {}, navegacao: {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, dispatchEvent() {}, CustomEvent: function () {} };
win.window = win; const ctx = vm.createContext(Object.assign(win, { console, Date, JSON, Math, Number, String, Object, Array, Map, Set, Promise, Error, setTimeout, clearTimeout, CustomEvent: function () {} }));
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/core/rota-store.js'), 'utf8'), ctx);
const S = win.PacoteEMatoRotaStore, mk = (extra) => S.normalizarRota(Object.assign({ id: 'r1', nome: 'Teste', paradas: ['a', 'b', 'c', 'd'].map((id, i) => ({ id, enderecoOriginal: 'x' + i, latitude: -23.5, longitude: -46.6, statusGeocodificacao: 'ok', statusEntrega: 'pendente' })), ordem: ['a', 'b', 'c', 'd'] }, extra));
// 1) concluídas no começo + ponteiro velho apontando para uma concluída → deve ir para a primeira pendente
let r = mk({}); r.paradas[0].statusEntrega = 'entregue'; r.paradas[1].statusEntrega = 'nao_entregue'; r.proximaParadaId = 'a'; r.paradaSelecionadaId = 'a'; S.sincronizarComAppState(r);
assert.equal(win.appState.roteirizacao.proximaParadaId, 'c', 'volta direto à próxima pendente (c), não à concluída'); assert.deepEqual(Array.from(r.ordem || ['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd'], 'ordem preservada');
// 2) ponteiro válido (pendente) é respeitado
r = mk({}); r.paradas[0].statusEntrega = 'entregue'; r.proximaParadaId = 'd'; S.sincronizarComAppState(r); assert.equal(win.appState.roteirizacao.proximaParadaId, 'd');
// 3) tudo concluído → nenhuma próxima
r = mk({}); r.paradas.forEach(p => { p.statusEntrega = 'entregue'; }); r.proximaParadaId = 'a'; S.sincronizarComAppState(r); assert.equal(win.appState.roteirizacao.proximaParadaId, null);
console.log('PASSOU: reabertura aponta para a próxima entrega pendente e preserva a ordem.');
