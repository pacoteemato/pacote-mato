'use strict';
// Sem serviço online, mas com o mapa da cidade aberto no celular, a navegação recalcula sozinha (desvio, próxima parada, desfazer).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../js/navegacao/navegacao.js'), 'utf8').replace(/\r\n/g, '\n');
const i = src.indexOf('  function podeRecalcular(){'), corpo = src.slice(i, src.indexOf('\n', i));
const pode = g => new Function('global', corpo + '\nreturn podeRecalcular();')(g);
assert.equal(pode({}), false, 'sem serviço e sem motor: não');
assert.equal(pode({ PacoteEMatoServicoRota: { endpoint: () => '' }, RadianMotorLocal: { pronto: () => true } }), true, 'motor offline pronto: sim');
assert.equal(pode({ PacoteEMatoServicoRota: { endpoint: () => 'https://x/route' } }), true, 'serviço online: sim');
assert.equal(pode({ PacoteEMatoServicoRota: { endpoint: () => '' }, RadianMotorLocal: { pronto: () => false } }), false);
assert.ok(!/global\.PacoteEMatoServicoRota\?\.endpoint\?\.\('route'\)\)\s*(await\s+)?recalcular/.test(src), 'nenhum recálculo automático depende só do serviço online');
assert.equal((src.match(/podeRecalcular\(\)/g) || []).length >= 4, true);
console.log('PASSOU: recálculo automático funciona com o motor offline (sem internet).');
