'use strict';
// Parada múltipla no PDF: o mesmo endereço escrito diferente (apartamento antes do número, ponto de milhar, nome abreviado) junta; ruas diferentes não.
const assert = require('node:assert/strict');
const fs=require('fs');const src=fs.readFileSync(require('node:path').join(__dirname, '../js/app.js'), 'utf8').replace(/\r\n/g,'\n');
const pegar=n=>{const i=src.indexOf('    function '+n+'(');if(i<0)throw new Error('sem '+n);let j=src.indexOf('\n    }\n',i);return src.slice(i,j+7);};
const nomes=['decomporEnderecoFisicoPdfV71','limparTextoEnderecoPdfV71','normalizarTipoViaPdfV71','removerAcentosPdfV71','expandirTokenRuaPdfV71','extrairUnidadeEnderecoPdfV81'];
let code='';const vistos=new Set();const add=n=>{if(vistos.has(n))return;vistos.add(n);const c=pegar(n);code+=c+'\n';for(const m of c.matchAll(/\b([a-zA-Z]+(?:PdfV\d+|Endereco\w*))\(/g)){const f=m[1];if(src.includes('    function '+f+'(')&&!vistos.has(f))add(f);}};
nomes.forEach(add);
const consts=[...src.matchAll(/\n    const ([A-Z_][A-Z0-9_]*PDF\w*|[A-Z_]*V71\w*|[A-Z_]*V81\w*) = [^\n]*/g)].map(m=>m[0]).join('\n');
const f=new Function(consts+'\n'+code+'\nreturn decomporEnderecoFisicoPdfV71;')();
const k = t => { const r = f(t); return r && r.chaveBase; };
// casos reais da rota do dono (19/12): entregas 10 e 11, e 7 e outra
for (const v of ['Rua Ibitirama, apartamento 18, 2130', 'Rua Ibitirama 2130 Apartamento 18', 'Rua Ibitirama, 2.130', 'Rua Ibitirama, 2130 - Apto 18', 'Rua Ibitirama Apartamento 18, 2130']) assert.equal(k(v), k('Rua Ibitirama, 2130'), v);
for (const v of ['Rua Zacarias A. de Melo, 108', 'R. Zacarias A de Melo, 108']) assert.equal(k(v), k('Rua Zacarias Alves de Melo, 108'), v);
// não pode juntar o que é diferente
const dif = ['Rua Ibitirama, 2130', 'Rua Ibitirama, 2131', 'Rua Ibitirama, 213', 'Avenida Ibitirama, 2130', 'Rua Zacarias Alves de Melo, 108', 'Rua Zacarias Alves de Souza, 108', 'Rua 25 de Marco, 10', 'Rua 24 de Maio, 10'];
assert.equal(new Set(dif.map(k)).size, dif.length, 'endereços diferentes continuam separados');
console.log('PASSOU: parada múltipla junta apartamento antes do número, "2.130" e nome abreviado; ruas diferentes continuam separadas.');
