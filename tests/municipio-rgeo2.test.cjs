// O município vai no cabeçalho do .rgeo2 (opcional) e ativa o aviso fora_da_cobertura; pacotes antigos (sem o campo) seguem iguais.
'use strict';
const assert = require('node:assert'), G = require('../js/geocoder/radian-geocoder.js'), IC = require('../js/geocoder/indice-compacto.js');
const grupos = [{ nome: 'Rua A', nucleo: 'a', tipo: 'rua', pontos: [{ b: 0, num: 10, la: -23550000, lo: -46630000, cep: 1000000 }] }];
const com = IC.abrir(IC.serializar(grupos, ['X'], 'teste', 'São Paulo')), sem = IC.abrir(IC.serializar(grupos, ['X'], 'teste'));
assert.strictEqual(com.municipio, 'São Paulo'); assert.strictEqual(sem.municipio, undefined);
assert.strictEqual(G.geocodificar(com, 'Rua A, 10', { cidade: 'Guarulhos' }).motivo, 'fora_da_cobertura');
assert.strictEqual(G.geocodificar(com, 'Rua A, 10', { cidade: 'SAO PAULO' }).ok, true);
assert.strictEqual(G.geocodificar(sem, 'Rua A, 10', { cidade: 'Guarulhos' }).ok, true); // sem o campo: comportamento anterior
console.log('municipio-rgeo2: ok');
