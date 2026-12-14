'use strict';
const assert = require('node:assert/strict'), G = require('../js/geocoder/radian-geocoder.js'), IC = require('../js/geocoder/indice-compacto.js');
const mk = (nome, b, pts) => { const n = G.normalizarLogradouro(nome); return { nome, nucleo: n.nucleo, tipo: n.tipo, pontos: pts.map(([num, la, lo, cep]) => ({ b, num, la: Math.round(la * 1e6), lo: Math.round(lo * 1e6), cep: cep || 0 })) }; };
// "Rua das Flores" existe em dois bairros distantes (homônimas) e é agrupada pelo mesmo núcleo
const flores = mk('RUA DAS FLORES', 0, [[100, -23.5, -46.6, 1000100], [102, -23.5003, -46.6, 1000100], [104, -23.5006, -46.6, 1000100]]);
flores.pontos.push(...[[100, -23.7, -46.8, 2000200], [102, -23.7003, -46.8, 2000200]].map(([num, la, lo, cep]) => ({ b: 1, num, la: Math.round(la * 1e6), lo: Math.round(lo * 1e6), cep })));
const outra = mk('AVENIDA PAULISTA', 2, [[1000, -23.561, -46.656, 1310100], [1100, -23.5640, -46.6540, 1310100]]);
const bytes = IC.serializar([flores, outra], ['Centro', 'Vila Nova', 'Bela Vista'], 'teste'), idx = IC.abrir(bytes);
assert.equal(idx.total, 7); assert.equal(idx.compacto, true);
// exata com bairro decidindo o homônimo
let r = G.geocodificar(idx, 'R. das Flores, 100 - Vila Nova'); assert.equal(r.ok, true); assert.equal(r.precisao, 'exata'); assert.ok(Math.abs(r.lat + 23.7) < 1e-5);
// CEP também decide
r = G.geocodificar(idx, 'rua das flores 102, 01000-100'); assert.ok(r.ok && Math.abs(r.lat + 23.5003) < 1e-5);
// homônimas sem bairro/CEP: NÃO escolhe por sorte
r = G.geocodificar(idx, 'Rua das Flores 100'); assert.equal(r.ok, false); assert.equal(r.motivo, 'ambiguo_homonimo'); assert.ok(r.opcoes.length >= 2);
// interpolada só dentro do mesmo bairro (103 não existe; vizinhos 102 e 104 só são pares e ímpar≠par → recusa)
r = G.geocodificar(idx, 'Rua das Flores 103 - Centro', { estimar: false }); assert.equal(r.ok, false);
r = G.geocodificar(idx, 'Rua das Flores 103 - Centro'); assert.equal(r.ok, true); assert.equal(r.precisao, 'estimada'); // com a estimativa por vizinhos (lado oposto), cai perto em vez de recusar
// avenida: interpolação entre 1000 e 1100 (intervalo 100 > 60 → recusa; não inventa)
r = G.geocodificar(idx, 'Av Paulista 1050', { estimar: false }); assert.equal(r.ok, false); assert.ok(r.candidato && r.exigeConfirmacao);
r = G.geocodificar(idx, 'Av Paulista 1050'); assert.equal(r.ok, true); assert.equal(r.precisao, 'estimada'); // entre 1000 e 1100: estima pelos dois vizinhos
// erro de digitação e abreviação
r = G.geocodificar(idx, 'Av. Paulista, 1000'); assert.ok(r.ok && r.precisao === 'exata'); r = G.geocodificar(idx, 'Avenida Paulsta 1000'); assert.ok(r.ok && r.rua === 'AVENIDA PAULISTA');
// só decodifica a rua consultada (cache pequeno)
assert.ok(idx.cacheTamanho() <= 2); console.log('PASSOU: índice compacto (homônimos, CEP, bairro, interpolação restrita, digitação, decodificação sob demanda).');
