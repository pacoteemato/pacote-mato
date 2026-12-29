'use strict';
// Leitor por células: o código BR partido em qualquer lugar, colunas em qualquer ordem, vários códigos, página cortada, outra transportadora.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8').replace(/\r\n/g, '\n');
const nomes = [...src.matchAll(/\n    function ([A-Za-z0-9_]+)\(/g)].map(m => m[1]), mapa = new Map();
const corpo = n => { const i = src.indexOf('\n    function ' + n + '(') + 1; return src.slice(i, src.indexOf('\n    }\n', i) + 7); };
const juntar = n => { if (mapa.has(n)) return; const c = corpo(n); mapa.set(n, c); for (const m of c.matchAll(/\b([A-Za-z0-9_]+)\b/g)) if (nomes.includes(m[1])) juntar(m[1]); };
const uso = ['extrairRegistrosPorCelulasPdf', 'normalizarRegistrosPdfV73', 'reconstruirEntregasOriginaisV81', 'reunirCodigosPartidosPdf', 'normalizarCodigoPacoteBr', 'decomporEnderecoFisicoPdfV71']; uso.forEach(juntar);
const consts = [...src.matchAll(/\n    const ([A-Z_][A-Z0-9_]*PDF\w*) = [^\n]*/g)].map(m => m[0]).join('\n');
const f = new Function('let codigosOutroFormatoPdf = new Set();' + consts + '\n' + [...mapa.values()].join('\n') + '\nreturn { ' + uso.join(',') + ', usar: s => { codigosOutroFormatoPdf = s; } };')();

// desenha uma tabela: cada célula é uma lista de linhas, centralizada na altura da entrega (como Spoke/Circuit)
const PASSO = 11, ALT = 8.5;
function tabela(linhas, { cols, y = 760, cab = true }) {
  const it = [], por = (t, x, yy) => it.push({ str: t, x, x2: x + t.length * 4.2, y: yy, alt: ALT });
  if (cab) { Object.entries(cols).forEach(([k, x]) => por({ n: '#', e: 'Address', h: 'Time', c: 'Notes' }[k], x, y)); y -= 30; }
  for (const l of linhas) {
    const alto = Math.max(...Object.keys(cols).map(k => (l[k] || []).length)) * PASSO + 14;
    for (const [k, x] of Object.entries(cols)) (l[k] || []).forEach((t, i, a) => por(t, x, y - alto / 2 + (a.length - 1) * PASSO / 2 - i * PASSO));
    y -= alto;
  }
  return it;
}
const partir = (t, n) => t.match(new RegExp('.{1,' + n + '}', 'g'));
const ler = paginas => { f.usar(new Set()); const r = f.extrairRegistrosPorCelulasPdf(paginas.map(itens => ({ itens, width: 600 }))); assert.ok(r, 'montou a tabela'); f.usar(r.outros);
  return f.reconstruirEntregasOriginaisV81(f.normalizarRegistrosPdfV73(r.registros).map((x, i) => ({ ...x, _indice: i }))); };
const cod = i => 'BR26' + String(1000000000 + i * 7654321).slice(0, 10) + 'ABCDEFGHJK0123456789'[i % 20];
const rota = (n, larg, extra = {}) => Array.from({ length: n }, (_, i) => ({ n: [String(i + 1)], e: ['Rua das Palmeiras, ' + (100 + i * 3) + ', São Paulo'], h: ['10:' + String(i).padStart(2, '0')], c: partir(cod(i) + ';', larg), ...extra }));
const NORMAL = { n: 20, e: 60, h: 400, c: 480 };

for (let larg = 5; larg <= 16; larg++) { // o código quebra depois de 5, 6, 7 … 16 letras
  const r = ler([tabela(rota(12, larg), { cols: NORMAL })]);
  assert.deepEqual(r.map(x => x.codigos), Array.from({ length: 12 }, (_, i) => [cod(i)]), 'quebra em ' + larg);
  assert.deepEqual(r.map(x => x.numeroImovel), Array.from({ length: 12 }, (_, i) => String(100 + i * 3)));
}
for (const cols of [{ c: 20, e: 120, h: 480, n: 560 }, { n: 20, c: 60, e: 160 }, { e: 20, c: 480 }, { e: 20, h: 380, c: 480 }]) {
  const r = ler([tabela(rota(12, 11), { cols })]);
  assert.deepEqual(r.map(x => [x.numeroImovel, x.codigos[0]]), Array.from({ length: 12 }, (_, i) => [String(100 + i * 3), cod(i)]), Object.keys(cols).join());
}
{ // vários códigos na mesma entrega, colados e quebrados no meio
  const l = rota(8, 11); l[3].c = partir([30, 31, 32, 33].map(cod).join(';') + ';', 11); l[4].c = partir(cod(40) + ';' + cod(41) + ';', 16);
  const r = ler([tabela(l, { cols: NORMAL })]); assert.deepEqual(r[3].codigos, [30, 31, 32, 33].map(cod)); assert.deepEqual(r[4].codigos, [40, 41].map(cod)); assert.equal(r.length, 8);
}
{ // entrega cortada: o resto do código cai na outra página, embaixo do cabeçalho repetido
  const a = rota(6, 11), b = rota(12, 11).slice(6); const resto = a[5].c.pop();
  const r = ler([tabela(a, { cols: NORMAL }), tabela([{ c: [resto] }, ...b], { cols: NORMAL })]);
  assert.equal(r.length, 12); assert.deepEqual(r[5].codigos, [cod(5)]);
}
{ // duas rotas juntadas no mesmo PDF: a numeração recomeça
  const outra = rota(5, 11).map((l, i) => ({ ...l, e: ['Avenida Central, ' + (900 + i)], c: partir(cod(60 + i) + ';', 11) }));
  assert.equal(ler([tabela(rota(5, 11), { cols: NORMAL }), tabela(outra, { cols: NORMAL })]).length, 10);
}
{ // código estragado não derruba a rota; código repetido fica só na primeira
  const l = rota(8, 16); l[2].c = ['BR26000']; l[6].c = l[1].c;
  const r = ler([tabela(l, { cols: NORMAL })]); assert.equal(r.length, 8); assert.deepEqual(r.filter(x => x.semCodigoLegivel).map(x => x.numeroOriginalPdf), [3, 7]);
}
for (const outro of [i => '4' + (3012345678 + i * 97), i => 'TBA' + (123456789012 + i * 31), i => 'AA' + (100000000 + i * 77) + 'BR']) { // outras transportadoras
  const r = ler([tabela(rota(10, 16).map((l, i) => ({ ...l, c: [outro(i)] })), { cols: NORMAL })]);
  assert.deepEqual(r.map(x => x.codigos[0]), Array.from({ length: 10 }, (_, i) => outro(i))); assert.equal(f.normalizarCodigoPacoteBr(outro(3)), outro(3), 'a câmera reconhece');
}
f.usar(new Set()); assert.equal(f.normalizarCodigoPacoteBr('43012345678'), '', 'fora do PDF aberto, código solto não vale');
{ // telefone, CEP e hora não viram código
  const r = ler([tabela(rota(8, 16).map((l, i) => ({ ...l, c: ['119876543' + (10 + i)] })), { cols: NORMAL })]); assert.ok(r.every(x => !x.codigos.length));
}
const num = t => { const d = f.decomporEnderecoFisicoPdfV71(t); return d && d.numero; };
assert.equal(num('Rua Azul / segunda a sexta das 10:00 / 19:00 sabado 9:00 / 18:00 - domingo e feriados fechado, 124, Studio e barbearia, São Paulo'), '124');
assert.equal(num('Rua Sete de Setembro, 45'), '45'); assert.equal(num('Rua Quinta da Boa Vista, 80, São Paulo'), '80');
console.log('PASSOU: leitor por células lê código partido em qualquer lugar, qualquer ordem de colunas, vários códigos, página cortada e outras transportadoras.');
