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
assert.equal(G.geocodificar(idx, 'Rua Dr João da Silva, 151', { estimar: false }).ok, false); assert.equal(G.geocodificar(idx, 'Rua Dr João da Silva, 900').ok, false);
// ponto inicial estimado pelos vizinhos (número ausente): ímpar com só pares na base cai perto, do lado oposto; longe demais continua recusado
const e151 = G.geocodificar(idx, 'Rua Dr João da Silva, 151'); assert.equal(e151.ok, true); assert.equal(e151.precisao, 'estimada'); assert.equal(e151.lado, 'oposto'); assert.ok(G.dist(e151, G.geocodificar(idx, 'Rua Dr João da Silva, 150').lat ? G.geocodificar(idx, 'Rua Dr João da Silva, 150') : e151) < 30);
assert.equal(G.geocodificar(idx, 'Rua Inexistente Alfa, 10').motivo, 'rua_nao_encontrada');
const sn = G.geocodificar(idx, 'Rua Dr João da Silva'); assert.equal(sn.ok, false); assert.equal(sn.motivo, 'sem_numero'); assert.equal(sn.candidato.precisao, 'rua');
// erro de digitação (1 letra) e ambiguidade
assert.equal(G.geocodificar(idx, 'Avenida Professor Fonsea, 30').precisao, 'exata');
assert.equal(G.geocodificar(idx, 'Rua Santa Rit, 5').ok === true || G.geocodificar(idx, 'Rua Santa Rit, 5').motivo === 'ambiguo', true);
console.log('PASSOU: normalização, interpretação, exata/interpolada, e recusa de inventar coordenadas.');
// localidades (expansão mundial): mesmo motor, outro país
{
  const G2 = require('../js/geocoder/radian-geocoder.js'), assert2 = require('node:assert/strict');
  const idx = G2.criarIndice([{ rua: 'North Main Street', numero: 100, lat: 39.80, lon: -89.65 }, { rua: 'North Main Street', numero: 200, lat: 39.801, lon: -89.65 }, { rua: 'Oak Avenue', numero: 10, lat: 39.79, lon: -89.64 }], 'en');
  const r = G2.geocodificar(idx, '100 N Main St, Springfield, IL 62704'); assert2.ok(r.ok && r.precisao === 'exata', 'en: ' + JSON.stringify(r).slice(0, 120));
  const r2 = G2.geocodificar(idx, '10 Oak Ave'); assert2.ok(r2.ok, 'en: avenida abreviada');
  const br = G2.criarIndice([{ rua: 'Rua Augusta', numero: 100, lat: -23.55, lon: -46.65 }]); assert2.ok(G2.geocodificar(br, 'R. Augusta, 100').ok, 'pt-BR continua igual');
  console.log('PASSOU: localidades (en/pt-BR) no mesmo motor.');
}
// mais países: francês (número antes, tipo prefixo) e italiano
{
  require('../js/geocoder/locales.js'); const G3 = require('../js/geocoder/radian-geocoder.js'), as3 = require('node:assert/strict');
  const fr = G3.criarIndice([{ rua: 'Rue de la Paix', numero: 12, lat: 48.8686, lon: 2.3314, cep: '75002' }, { rua: 'Rue de la Paix', numero: 14, lat: 48.8688, lon: 2.3315, cep: '75002' }], 'fr');
  as3.ok(G3.geocodificar(fr, '12 R. de la Paix, 75002 Paris', { localidade: 'fr' }).ok, 'fr'); const it3 = G3.criarIndice([{ rua: 'Via Giuseppe Garibaldi', numero: 5, lat: 45.07, lon: 7.68 }], 'it');
  as3.ok(G3.geocodificar(it3, 'V. Giuseppe Garibaldi 5, Torino', { localidade: 'it' }).ok, 'it');
  const c = G3.geocodificar(fr, 'Rue Inconnue Xyz, 75002 Paris', { localidade: 'fr' }); as3.equal(c.ok, false); as3.equal(c.candidato && c.candidato.precisao, 'cep', 'CEP vira candidato, nunca resposta confirmada');
  console.log('PASSOU: francês/italiano e candidato por código postal (sempre com confirmação).');
}
// nível de confiança nunca promove candidato por CEP/rua a resposta confirmada
{
  const G4 = require('../js/geocoder/radian-geocoder.js'), a4 = require('node:assert/strict'), ix = G4.criarIndice([{ rua: 'Rua Augusta', numero: 100, lat: -23.55, lon: -46.65, cep: '01305000' }, { rua: 'Rua Augusta', numero: 102, lat: -23.5501, lon: -46.65, cep: '01305000' }]);
  a4.equal(G4.geocodificar(ix, 'Rua Augusta, 100').nivel, 'alta'); const cep = G4.geocodificar(ix, 'Rua Inexistente Zzz, 5, 01305-000'); a4.equal(cep.ok, false); a4.equal(cep.nivel, 'baixa'); a4.equal(G4.geocodificar(ix, 'Rua Augusta').ok, false);
  console.log('PASSOU: nível de confiança (alta/baixa) sem confirmação automática por CEP.');
}
{ // homônimas: o número só existe em um dos trechos distantes → pede confirmação, nunca escolhe por sorte
  const h = G.criarIndice([{ rua: 'Rua São Bento', numero: 96, lat: -23.618, lon: -46.730 }, { rua: 'Rua São Bento', numero: 100, lat: -23.6185, lon: -46.730 }, { rua: 'Rua São Bento', numero: 10, lat: -23.546, lon: -46.636 }, { rua: 'Rua São Bento', numero: 12, lat: -23.5461, lon: -46.636 }]);
  const r = G.geocodificar(h, 'Rua São Bento, 96'); assert.equal(r.ok, false); assert.equal(r.motivo, 'ambiguo_homonimo'); assert.equal(r.exigeConfirmacao, true);
  const longa = G.criarIndice([10, 20, 30, 40].map((n, i) => ({ rua: 'Avenida Longa', numero: n, lat: -23.5 - i * 0.003, lon: -46.6 }))); // rua contínua (≈330 m entre pontos) segue aceita
  assert.equal(G.geocodificar(longa, 'Avenida Longa, 30').ok, true);
  console.log('PASSOU: rua homônima em trechos distantes pede confirmação; rua contínua é aceita.');
}
{ // CEP divergente, região como sugestão, município, digitação (Damerau/trigramas)
  const pts = [{ rua: 'Rua Senador Flaquer', numero: 435, lat: -23.6566, lon: -46.7040, cep: '04744030' }, { rua: 'Rua Senador Flaquer', numero: 500, lat: -23.6570, lon: -46.7045, cep: '04744030' }];
  const i1 = G.criarIndice(pts); i1.municipio = 'São Paulo';
  let r = G.geocodificar(i1, 'Rua Senador Flaquer, 435, 09010-160'); assert.equal(r.ok, false); assert.equal(r.motivo, 'cep_divergente'); assert.ok(r.candidatos.length >= 1);
  assert.equal(G.geocodificar(i1, 'Rua Senador Flaquer, 435, 04744-030').ok, true);
  r = G.geocodificar(i1, 'Rua Senador Flaquer, 435', { cidade: 'Santo André' }); assert.equal(r.ok, false); assert.equal(r.motivo, 'fora_da_cobertura');
  assert.equal(G.geocodificar(i1, 'Rua Senador Flaquer, 435', { cidade: 'sao paulo' }).ok, true);
  const h = G.criarIndice([{ rua: 'Rua São Bento', numero: 96, lat: -23.618, lon: -46.730 }, { rua: 'Rua São Bento', numero: 10, lat: -23.546, lon: -46.636 }]);
  r = G.geocodificar(h, 'Rua São Bento, 96', { regiao: { lat: -23.546, lon: -46.636 } }); assert.equal(r.ok, false); assert.equal(r.candidatos[0].sugerida, true); assert.ok(r.candidatos[0].distKm < r.candidatos[1].distKm); // só ordena, não aceita
  assert.equal(G.damerau('flaquer', 'falquer', 1), 1); assert.equal(G.damerau('abc', 'xyz', 1) > 1, true);
  const f = G.criarIndice(pts); assert.equal(G.geocodificar(f, 'Rua Senador Falquer, 435').ok, true); assert.equal(G.geocodificar(f, 'Rua Senador Flaqer, 435').ok, true);
  console.log('PASSOU: CEP divergente, município, região só ordena candidatos, Damerau/trigramas.');
}
{ // número longe de qualquer vizinho (rua com poucos números): o pino sugerido segue a numeração, mas continua pedindo confirmação
  const reta = n => ({ rua: 'Avenida Longa', numero: n, lat: -10, lon: -50 + n * 0.000009 }); // ~1 m por número, sentido leste
  const i = G.criarIndice([reta(10), reta(20), reta(900), reta(910)]);
  let r = G.geocodificar(i, 'Avenida Longa, 500');
  assert.equal(r.ok, false); assert.equal(r.exigeConfirmacao, true); assert.equal(r.candidato.precisao, 'rua');
  const real = reta(500); assert.ok(G.dist(r.candidato, real) < 40, 'entre vizinhos distantes interpola: ' + G.dist(r.candidato, real));
  const centroAntigo = G.geocodificar(i, 'Avenida Longa, 500', { candidatoModo: 'centro' }).candidato; assert.ok(G.dist(centroAntigo, real) > G.dist(r.candidato, real) - 1);
  r = G.geocodificar(i, 'Avenida Longa, 1100'); // só há vizinhos menores: prolonga a direção, com teto de 300 m
  const ate = G.dist(r.candidato, reta(910)); assert.ok(ate > 150 && ate <= 301, 'prolonga até o teto: ' + ate); assert.ok(G.dist(r.candidato, reta(1100)) < 60);
  console.log('PASSOU: número longe dos vizinhos segue a numeração (interpola/prolonga), sempre como candidato.');
}
