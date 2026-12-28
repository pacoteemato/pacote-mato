'use strict';
// 2.0.29: parada múltipla = mesma rua + mesmo número. Apartamento não conta; letra no número é outra casa. Endereços inventados.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'), src = ler('js/app.js');
const nomes = [...src.matchAll(/\n    function ([A-Za-z0-9_]+)\(/g)].map(m => m[1]), mapa = new Map();
const corpo = n => { const i = src.indexOf('\n    function ' + n + '(') + 1; return src.slice(i, src.indexOf('\n    }\n', i) + 7); };
const juntar = n => { if (mapa.has(n)) return; const c = corpo(n); mapa.set(n, c); for (const m of c.matchAll(/\b([A-Za-z0-9_]+)\b/g)) if (nomes.includes(m[1])) juntar(m[1]); };
const uso = ['reconstruirEntregasOriginaisV81', 'unificarChavesSemelhantesPdf', 'extrairCodigosDoBlocoPdfV71']; uso.forEach(juntar);
const consts = [...src.matchAll(/\n    const ([A-Z_][A-Z0-9_]*PDF\w*) = [^\n]*/g)].map(m => m[0]).join('\n');
const f = new Function(consts + '\n' + [...mapa.values()].join('\n') + '\nreturn {' + uso.join(',') + '};')();
const mesma = (a, b) => { const e = f.reconstruirEntregasOriginaisV81([a, b].map((x, i) => ({ endereco: x, numeroParada: i + 1, numeroOriginalPdf: i + 1, codigos: ['BR26000000000' + i + 'A'], _indice: i })));
  const u = e.map(x => ({ endKey: x.chaveFisica, enderecoExibicao: x.endereco })); f.unificarChavesSemelhantesPdf(u); return u[0].endKey === u[1].endKey; };
const T = 'Rua da Tia, ';
const juntam = [
  [T + '234', T + '234 ap 5'], [T + '234 ap 1', T + '234 bloco B ap 2'], [T + '234, casa 1', T + '234, casa 2'], [T + '234B', T + '234-B'], [T + '234 B', T + '234 - B'], [T + '234/B', T + '234B, apto 3'], ['Rua da Tia 234-B', T + '234 B Centro'],
  ['Trav. Palmeiras, 120', 'Travessa Palmeiras, 120'], ['Estr. Velha, 9', 'Estrada Velha, 9'], ['Av Gen Moura, 9', 'Avenida General Moura, 9'], ['Rua Vsc Moura, 9', 'Rua Visconde Moura, 9'],
  [T + '512XK', T + '512XK'], [T + '100', T + 'lj 3, 100'], [T + '100', T + 'n 100'], [T + '100', T + 'casa nº 2, 100'], [T + '100', T + '100ap12'], ['Rua da Tia (portao azul), 100', T + '100'], ['100, Rua da Tia', T + '100'], ['Condomínio Sol, Rua da Tia, 100', T + '100'],
  ['Rua 7, Q5 L10', 'Rua 7, Quadra 05 Lote 10'], ['Rua 7 de Setembro, 50', 'Rua Sete de Setembro, 50'], ['Rua 07, 45', 'Rua 7, 45'], ['Rua João XXIII, 40', 'Rua João 23, 40'], ['Rua D. Pedro II, 40', 'Rua Dom Pedro II, 40'], ['Quadra 5 Lote 10, Jardim Azul, Casa 1', 'Qd 5 Lt 10, Jardim Azul, Casa 2'],
];
const separam = [
  [T + '234', T + '234B'], [T + '234', T + '234-B'], [T + '234', T + '234 - B'], [T + '234', T + '234/B'], [T + '234-A', T + '234-B'], [T + '1.234B', T + '1.567B'], [T + '512XK', T + '512'],
  ['Rua João 23, 340', 'Rua João 23, 800'], ['Rua João Paulo 2, 10', 'Rua João Paulo 2, 20'], ['Condomínio Sol, Rua 1, 10', 'Condomínio Sol, Rua 1, 20'],
  ['Rua Dom Pedro I, 50', 'Rua Dom Pedro II, 50'], ['Rua Pio X, 50', 'Rua Pio XI, 50'], ['1ª Travessa Flores, 50', '2ª Travessa Flores, 50'], ['Trav. Palmeiras, 120', 'Av. Palmeiras, 120'],
  ['Rodovia BR-101, km 12', 'Rodovia BR-101, km 80'], ['Rodovia BR-101, 500', 'Rodovia BR-116, 500'], ['Rua das Flores, Qda 5 Lt 10', 'Rua das Flores, Qda 5 Lt 11'], ['Rua das Flores, Quadra: 5, Lote: 10', 'Rua das Flores, Quadra: 5, Lote: 11'], ['104 Sul Alameda 2 Lote 5', '106 Sul Alameda 2 Lote 5'], ['24 de Maio, 340', '13 de Maio, 340'],
  ['Rua 7', 'Rua 7'], [T + 'S/N', T + 'S/N'],
];
for (const [a, b] of juntam) { assert.ok(mesma(a, b), 'devia juntar: ' + a + ' | ' + b); assert.ok(mesma(b, a), 'devia juntar: ' + b + ' | ' + a); }
for (const [a, b] of separam) { assert.ok(!mesma(a, b), 'devia separar: ' + a + ' | ' + b); assert.ok(!mesma(b, a), 'devia separar: ' + b + ' | ' + a); }

// a tela continua com o endereço curto, como no PDF
const tela = x => f.reconstruirEntregasOriginaisV81([{ endereco: x, numeroParada: 1, numeroOriginalPdf: 1, codigos: ['BR260000000001A'], _indice: 0 }])[0].enderecoBase;
for (const [a, b] of [['Rua da Tia, 100, Apto. 9T, Campinas', 'Rua da Tia, 100'], ['Rua da Tia, 100, Ap12, Campinas', 'Rua da Tia, 100'], ['Rua da Tia Ap.14 Bloco A, 235, Campinas', 'Rua da Tia Ap.14 Bloco A, 235'], ['Rua da Tia, 234-B, Campinas', 'Rua da Tia, 234-B'], ['Rua da Tia, 512XK, Campinas', 'Rua da Tia, 512XK'], ['1ª Travessa Flores, 50, Campinas', '1ª Travessa Flores, 50']]) assert.equal(tela(a), b);

// código partido em dois pedaços, dois pacotes na mesma entrega
const it = (str, y) => ({ str, x: 480, y });
assert.deepEqual(f.extrairCodigosDoBlocoPdfV71([it('BR26000000', 700), it('0001A;', 688), it('BR26000000', 676), it('0002B;', 664)], 600).sort(), ['BR260000000001A', 'BR260000000002B']);
assert.deepEqual(f.extrairCodigosDoBlocoPdfV71([it('BR26000000000', 700), it('1A;', 688), it('BR26000000000', 676), it('2B;', 664)], 600).sort(), ['BR260000000001A', 'BR260000000002B']);

// código digitado não some na pausa entre leituras; histórico e resumo contam a entrega sem código
assert.ok(src.includes('(processandoLeituraAtual && digitado !== true)')); assert.ok(/id="inputManual"[^>]*processarCodigo\(this\.value, true\)/.test(ler('index.html'))); assert.ok(ler('android-teste/radian-teste/so-bipagem.js').includes('processarCodigo(achados[0], true)'));
const conta = (r, e) => new Function('mapaRotas', 'entregasOriginaisPorEndereco', corpo('paradaMultiplaRota') + 'return Object.keys(mapaRotas).filter(paradaMultiplaRota).length')(r, e);
assert.equal(conta({ a: ['x'], b: ['y'], c: ['z', 'w'] }, { a: [2, 3], b: [4], c: [5] }), 2); assert.equal((src.match(/filter\(paradaMultiplaRota\)\.length/g) || []).length, 2);
console.log('PASSOU: 2.0.29 — rua + número (letra conta, apartamento não), código partido, código digitado e contagem.');
