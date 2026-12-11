'use strict';
// Texto brasileiro continua idêntico; outros alfabetos, mph, códigos postais, idiomas e unidades funcionam.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const raiz = path.resolve(__dirname, '..');
const window = {}; vm.runInNewContext(fs.readFileSync(path.join(raiz, 'js/mapa/geocodificacao.js'), 'utf8'), { window, console, setTimeout, clearTimeout });
const G = window.PacoteEMatoGeocodificacao, E = require('../js/engine/radian-engine.js'), M = require('../js/engine/manobras.js'), L = require('../js/geocoder/locales.js'), GC = require('../js/geocoder/radian-geocoder.js'), R = require('../js/core/regiao.js');

// 1) a nova limpeza de texto dá o MESMO resultado que a antiga para endereços brasileiros
const antiga = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
const fonte = fs.readFileSync(path.join(raiz, 'js/mapa/geocodificacao.js'), 'utf8').match(/function normalizarTexto\(valor\) \{[\s\S]*?\n  \}/)[0];
const nova = vm.runInNewContext('(' + fonte + ')');
for (const t of ['Rua São Vitório, nº 12', 'Av. Brigadeiro Luís Antônio, 1.500 - 3º andar', 'Praça da Sé, s/nº', 'Estrada do M\'Boi Mirim, 100-A (fundos) 2ª casa', 'R. Dr. João, 45 m² ½', 'Rodovia BR-163, KM 750']) assert.equal(nova(t), antiga(t), t);

// 2) endereço em outro alfabeto deixa de ser recusado
const aceita = (consulta, rua, cidade) => G.avaliarResultados({ enderecoConsulta: consulta, numero: '12', cidade }, { results: [{ lat: 1, lon: 1, housenumber: '12', street: rua, city: cidade, result_type: 'building', rank: { confidence: 1 } }] }).status;
for (const [c, r, cid] of [['улица Раковски 12', 'улица Раковски', 'София'], ['شارع طلعت حرب 12', 'شارع طلعت حرب', 'القاهرة'], ['ถนนสุขุมวิท 12', 'ถนนสุขุมวิท', 'กรุงเทพ'], ['Hauptstraße 12', 'Hauptstraße', 'Köln'], ['Łąkowa 12', 'Łąkowa', 'Łódź']]) assert.equal(aceita(c, r, cid), 'ok', c);
assert.notEqual(aceita('улица Раковски 12', 'улица Витоша', 'София'), 'ok', 'rua diferente continua recusada');
for (const [c, r] of [['12 Oak Street', 'Main Street'], ['Calle Mayor 12', 'Calle Alcalá'], ['12 rue Cler', 'rue Monge']]) assert.notEqual(aceita(c, r, ''), 'ok', c + ' x ' + r);
assert.equal(aceita('12 Oak Street', 'Oak St', ''), 'ok'); assert.equal(aceita('Rua das Flores 12', 'Rua das Flores', ''), 'ok'); assert.notEqual(aceita('Rua das Flores 12', 'Rua das Acácias', ''), 'ok');

// 3) velocidade em mph
const via = maxspeed => E.criarMotor({ elements: [{ type: 'node', id: 1, lat: 0, lon: 0 }, { type: 'node', id: 2, lat: 0, lon: 0.01 }, { type: 'way', id: 9, nodes: [1, 2], tags: { highway: 'primary', maxspeed } }] }).rota(0, 0, 0, 0.01);
const kmh = r => r.metros / r.tempoS * 3.6;
assert.ok(Math.abs(kmh(via('20 mph')) - 32.19) < 0.2, 'mph convertido'); assert.ok(Math.abs(kmh(via('20')) - 20) < 0.2, 'km/h sem mudança');

// 4) códigos postais
for (const [loc, linha, cep] of [['pt-BR', 'Rua A, 10, 03195-010', '03195010'], ['pt-PT', 'Rua Augusta, 10, 1100-053 Lisboa', '1100053'], ['en', '10 Main St, New York, 10001', '10001'], ['en', '10 Downing Street, London, SW1A 2AA', 'SW1A2AA'], ['en', '100 Queen Street, Toronto, M5H 2N2', 'M5H2N2'], ['de', 'Hauptstraße 5, 10178 Berlin', '10178']]) assert.equal(GC.interpretarEndereco(linha, L.obter(loc)).cep, cep, linha);

for (const [loc, linha, rua, n] of [['es', 'Calle del Carmen, 22', 'calle del carmen', 22], ['pt-PT', 'Rua da Betesga, 3, Lisboa', 'rua da betesga', 3], ['de', 'Oranienburger Straße, 87', 'oranienburger straße', 87], ['en', '350 5th Ave, New York', '5th ave', 350]]) { const r = GC.interpretarEndereco(linha, L.obter(loc)); assert.equal(r.numero, n, linha); assert.equal(r.logradouro.toLowerCase(), rua, linha); }
// 5) idiomas das manobras (pt-BR é o padrão)
const trecho = { pontos: [[0, 0], [0, 0.001], [0.001, 0.001]], segNomes: ['A', 'B'], segMetros: [111, 111], segTempo: [10, 10] };
assert.equal(M.gerar(trecho)[1].instruction.text, 'Vire à direita na B'); assert.equal(M.gerar(trecho, { idioma: 'en' })[1].instruction.text, 'Turn right onto B'); assert.equal(M.gerar(trecho, { idioma: 'es-AR' })[1].instruction.text, 'Gire a la derecha por B');

// 6) unidades, datas e fusos
assert.equal(R.formatarDistancia(1500, { pais: 'BR' }), '1,5 km'); assert.equal(R.formatarDistancia(1609.344, { pais: 'US', locale: 'en-US' }), '1 mi'); assert.equal(R.formatarDistancia(30, { pais: 'GB', locale: 'en-GB' }), '100 ft');
const t = Date.UTC(2026, 11, 11, 15, 0); assert.notEqual(R.formatarDataHora(t, { timeZone: 'America/Sao_Paulo' }), R.formatarDataHora(t, { timeZone: 'Asia/Tokyo' }));
console.log('internacional OK');
