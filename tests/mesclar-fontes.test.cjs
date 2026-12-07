'use strict';
const assert = require('node:assert/strict'), M = require('../js/geocoder/mesclar-fontes.js'), G = require('../js/geocoder/radian-geocoder.js');
const norm = r => G.normalizarLogradouro(r).nucleo, la = -23.55, off = m => m / 110540;
const cnefe = [{ rua: 'Rua Augusta', numero: 100, lat: la, lon: -46.65 }, { rua: 'Rua Augusta', numero: 102, lat: la + off(10), lon: -46.65 }, { rua: 'Rua Augusta', numero: 100, lat: la, lon: -46.65 } /* repetido */];
const osm = [
  { rua: 'R. Augusta', numero: 100, lat: la + off(8), lon: -46.65 },       // duplicado (8 m): ignora
  { rua: 'Rua Augusta', numero: 102, lat: la + off(80), lon: -46.65 },     // diverge 70 m: mantém CNEFE
  { rua: 'Rua Augusta', numero: 104, lat: la + off(20), lon: -46.65 },     // novo no OSM: entra
  { rua: 'Rua Augusta', numero: 104, lat: la + off(25), lon: -46.65 },     // repetido no OSM: 1 só
  { rua: 'Rua Augusta', numero: 100, lat: la + off(900), lon: -46.65 },    // conflito > 150 m: descarta
  { rua: 'Rua Nova', numero: 5, lat: la + off(300), lon: -46.66 }];        // rua inexistente no CNEFE: entra
const r = M.mesclar(cnefe, osm, norm), e = r.estatisticas;
assert.equal(e.principal, 2); assert.equal(e.repetidosNaFonte, 2); assert.equal(e.duplicadosIgnorados, 1); assert.equal(e.divergentesMantidoPrincipal, 1);
assert.equal(e.conflitosDescartados, 1); assert.equal(e.secundariaNovos, 2); assert.equal(r.pontos.length, 4);
assert.ok(r.pontos.filter(p => p.fonte === 'secundaria').length === 2 && r.pontos.filter(p => p.fonte === 'principal').length === 2);
const c100 = r.pontos.find(p => p.numero === 100); assert.equal(c100.lat, la, 'coordenada do CNEFE preservada');
console.log('PASSOU: mesclagem de fontes (duplicados, divergência, conflito, novos, repetidos).');
