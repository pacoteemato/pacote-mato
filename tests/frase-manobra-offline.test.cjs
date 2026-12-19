'use strict';
// Rotas do motor offline (tipo "turn" + modificador) precisam falar a direção; sem modificador, frase neutra.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '../js/navegacao/navegacao.js'), 'utf8').replace(/\r\n/g, '\n');
const pegar = nome => { const i = src.indexOf('  function ' + nome + '('); assert.ok(i > 0, nome); return src.slice(i, src.indexOf('\n  }\n', i) + 5); };
const frase = new Function('valorSaidaRotatoria', pegar('tipoGeoapifyNormalizado') + pegar('tipoGeoapifyCompacto') + pegar('fraseBaseManobra') + 'return fraseBaseManobra;')(() => null);
const f = (tipo, modificador) => frase({ tipo, modificador });
assert.equal(f('turn', 'right'), 'Vire à direita');
assert.equal(f('turn', 'left'), 'Vire à esquerda');
assert.equal(f('turn', 'slight left'), 'Mantenha-se à esquerda');
assert.equal(f('new name', 'straight'), 'Continue em frente');
assert.equal(f('end of road', 'uturn'), 'Faça o retorno');
assert.equal(f('Right'), 'Vire à direita', 'tipo do serviço online continua igual');
assert.equal(f('depart', 'right'), 'Siga a rota destacada');
assert.equal(f('destination'), 'Você chegou ao destino', 'chegada do motor offline igual à do serviço online (DestinationReached)');
assert.equal(f('destination', 'right'), 'Você chegou ao destino, à direita');
assert.equal(f('turn'), 'Siga a rota destacada');
console.log('frase-manobra-offline OK');
