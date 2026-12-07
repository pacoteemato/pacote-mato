'use strict';
const assert = require('node:assert/strict'); const G = require('../js/geocoder/radian-geocoder.js');
const base = [];
for (let n = 100; n <= 200; n += 2) base.push({ rua: 'Rua Doutor João da Silva', numero: n, lat: -23.55 - n * 1e-5, lon: -46.65, cep: '05413010', bairro: 'Pinheiros', fonte: 'teste' });
for (let n = 10; n <= 90; n += 10) base.push({ rua: 'Avenida Professor Fonseca', numero: n, lat: -23.56, lon: -46.64 + n * 1e-5, fonte: 'teste' });
base.push({ rua: 'Rua Santa Rita', numero: 5, lat: -23.5, lon: -46.6 }, { rua: 'Rua Santo Rito', numero: 5, lat: -23.9, lon: -46.9 });
const idx = G.criarIndice(base);
assert.deepEqual(G.normalizarLogradouro('R. Dr. João da Silva'), { tipo: 'rua', nucleo: 'doutor joao silva', tokens: ['doutor', 'joao', 'silva'] });
assert.equal(G.interpretarEndereco('Rua X, 123 apto 4 - Pinheiros, 05413-010').numero, 123); assert.equal(G.interpretarEndereco('Rua X, 123 apto 4 - Pinheiros, 05413-010').cep, '05413010');
assert.equal(G.interpretarEndereco('Av Paulista 1578').numero, 1578); assert.equal(G.interpretarEndereco('Rua Y s/n').numero, null);
// exata, com abreviações e acentos diferentes
for (const q of ['R. Dr. Joao da Silva, 120', 'RUA DOUTOR JOÃO DA SILVA 120 - Pinheiros', 'r dr joao silva n 120']) { const r = G.geocodificar(idx, q); assert.equal(r.precisao, 'exata', q); assert.equal(r.ok, true); }
// interpolada (número ímpar fora da base não existe; par ausente: removido 150)
const sem150 = G.criarIndice(base.filter(p => p.numero !== 150)); const it = G.geocodificar(sem150, 'Rua Dr João da Silva, 150'); assert.equal(it.precisao, 'interpolada'); assert.equal(it.exigeConfirmacao, true);
// NÃO inventar: número ímpar entre pares, número muito fora, rua inexistente, sem número
assert.equal(G.geocodificar(idx, 'Rua Dr João da Silva, 151').ok, false); assert.equal(G.geocodificar(idx, 'Rua Dr João da Silva, 900').ok, false);
assert.equal(G.geocodificar(idx, 'Rua Inexistente Alfa, 10').motivo, 'rua_nao_encontrada');
const sn = G.geocodificar(idx, 'Rua Dr João da Silva'); assert.equal(sn.ok, false); assert.equal(sn.motivo, 'sem_numero'); assert.equal(sn.candidato.precisao, 'rua');
// erro de digitação (1 letra) e ambiguidade
assert.equal(G.geocodificar(idx, 'Avenida Professor Fonsea, 30').precisao, 'exata');
assert.equal(G.geocodificar(idx, 'Rua Santa Rit, 5').ok === true || G.geocodificar(idx, 'Rua Santa Rit, 5').motivo === 'ambiguo', true);
console.log('PASSOU: normalização, interpretação, exata/interpolada, e recusa de inventar coordenadas.');
