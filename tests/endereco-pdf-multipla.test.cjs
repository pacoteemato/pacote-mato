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
// formas parecidas com as de uma rota real (endereços inventados)
for (const v of ['Rua das Palmeiras, apartamento 18, 1520', 'Rua das Palmeiras 1520 Apartamento 18', 'Rua das Palmeiras, 1.520', 'Rua das Palmeiras, 1520 - Apto 18', 'Rua das Palmeiras Apartamento 18, 1520']) assert.equal(k(v), k('Rua das Palmeiras, 1520'), v);
for (const v of ['Rua Joaquim A. de Souza, 77', 'R. Joaquim A de Souza, 77']) assert.equal(k(v), k('Rua Joaquim Alves de Souza, 77'), v);
// não pode juntar o que é diferente
const dif = ['Rua das Palmeiras, 1520', 'Rua das Palmeiras, 1521', 'Rua das Palmeiras, 152', 'Avenida das Palmeiras, 1520', 'Rua Joaquim Alves de Souza, 77', 'Rua Joaquim Alves de Lima, 77', 'Rua 25 de Marco, 10', 'Rua 24 de Maio, 10'];
assert.equal(new Set(dif.map(k)).size, dif.length, 'endereços diferentes continuam separados');
console.log('PASSOU: parada múltipla junta apartamento antes do número, "1.520" e nome abreviado; ruas diferentes continuam separadas.');
