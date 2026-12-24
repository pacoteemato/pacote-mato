'use strict';
// Parada múltipla no PDF: o mesmo endereço escrito diferente (apartamento antes do número, ponto de milhar, nome abreviado) junta; ruas diferentes não.
const assert = require('node:assert/strict');
const fs=require('fs');const src=fs.readFileSync(require('node:path').join(__dirname, '../js/app.js'), 'utf8').replace(/\r\n/g,'\n');
const pegar=n=>{const i=src.indexOf('    function '+n+'(');if(i<0)throw new Error('sem '+n);let j=src.indexOf('\n    }\n',i);return src.slice(i,j+7);};
const nomes=['decomporEnderecoFisicoPdfV71','limparTextoEnderecoPdfV71','normalizarTipoViaPdfV71','removerAcentosPdfV71','expandirTokenRuaPdfV71','extrairUnidadeEnderecoPdfV81','decomporQuadraPdf'];
let code='';const vistos=new Set();const add=n=>{if(vistos.has(n))return;vistos.add(n);const c=pegar(n);code+=c+'\n';for(const m of c.matchAll(/\b([a-zA-Z]+(?:PdfV\d+|Endereco\w*))\(/g)){const f=m[1];if(src.includes('    function '+f+'(')&&!vistos.has(f))add(f);}};
nomes.forEach(add);
const consts=[...src.matchAll(/\n    const ([A-Z_][A-Z0-9_]*PDF\w*|[A-Z_]*V71\w*|[A-Z_]*V81\w*) = [^\n]*/g)].map(m=>m[0]).join('\n');
const f=new Function(consts+'\n'+code+'\nreturn decomporEnderecoFisicoPdfV71;')();
const k = t => { const r = f(t); return r && r.chaveBase; };
// formas parecidas com as de uma rota real (endereços inventados)
for (const v of ['Rua das Palmeiras, apartamento 18, 1520', 'Rua das Palmeiras 1520 Apartamento 18', 'Rua das Palmeiras, 1.520', 'Rua das Palmeiras, 1520 - Apto 18', 'Rua das Palmeiras Apartamento 18, 1520']) assert.equal(k(v), k('Rua das Palmeiras, 1520'), v);
// não pode juntar o que é diferente
const dif = ['Rua das Palmeiras, 1520', 'Rua das Palmeiras, 1521', 'Rua das Palmeiras, 152', 'Avenida das Palmeiras, 1520', 'Rua Joaquim Alves de Souza, 77', 'Rua Joaquim Alves de Lima, 77', 'Rua 25 de Marco, 10', 'Rua 24 de Maio, 10'];
assert.equal(new Set(dif.map(k)).size, dif.length, 'endereços diferentes continuam separados');
console.log('PASSOU: parada múltipla junta apartamento antes do número, "1.520" e nome abreviado; ruas diferentes continuam separadas.');
{ // segunda passada: mesmo número + rua quase igual (letra trocada, título faltando, nome do meio faltando) = mesma parada
  const extra = ['ruasParecidasPdf', 'palavrasIguaisPdf', 'somPdf', 'damerauPdf', 'unificarChavesSemelhantesPdf'].map(pegar).join('\n'), tit = '';
  const U = new Function(consts + '\n' + code + tit + '\n' + extra + '\nreturn unificarChavesSemelhantesPdf;')();
  const grupos = lista => { const regs = lista.map((e, i) => ({ endKey: k(e) || ('x' + i), enderecoExibicao: e })); U(regs); return new Set(regs.map(r => r.endKey)).size; };
  const juntam = [
    ['Rua das Palmeiras Apt 18 B, 1520', 'Rua das Palmeiras, 1520, Condominio Vila Nova'], // letra solta depois do apartamento
    ['Rua Maria Lima Ap.14 Bloco A, 235, Condominio Sol', 'Rua Maria Lima, 235'],
    ['Rua Casa do Ator, 100', 'Rua Casa do Ator, 100, Casa 2'],
    ['R Joaquim A de Souza, 77, Ap 22 bloco carlos 2', 'Rua Joaquim Alves de Souza, 77, Apartamento 11 bloco Sc1'],
    ['Rua das Flores, 540', 'Rua das Flores, 540, 101A'],
    ['Rua Joaquim Alves de Souza, 77', 'Rua Joaquim A. de Souza, 77'],    // nome abreviado
    ['R. Joaquim A de Souza, 77', 'Rua Joaquim Alves de Souza, 77'],
    ['Rua Doutor Joaquim Souza, 77', 'Rua Joaquim Souza, 77'],            // título faltando
    ['Rua Dr. Joaquim Souza, 77', 'R. Joaquim Souza, 77'],
    ['Rua Joaquim Pedro Souza, 77', 'Rua Joaquim Souza, 77'],             // nome do meio faltando
    ['Rua Itapemirim, 450', 'Rua Itapimirim, 450'],                       // letra trocada
    ['Rua Maria Antonieta, 12', 'Rua Maria Antonietta, 12'],
    ['Avenida Sapopemba, 9000', 'Av Sapopemba, 9.000'],
    ['Rua Professora Ana Maria, 30, casa 2', 'Rua Ana Maria, 30'],
    ['Rua Joaquim Souza, 0077', 'Rua Joaquim Souza, 77'],                // zero na frente
    ['Rua Joaquim Souza, 77 Cond. Flores Bl 2', 'Rua Joaquim Souza, 77'], // condomínio abreviado depois do número
    ['R Joaquim Souza n° 77', 'RUA JOAQUIM SOUZA, Nº 77'],
    ['Rua Joaquim Souza, 77, Apartamento 101, Torre 2', 'Rua Joaquim Souza - 77'],
    ['Rua Joaquim Sousa, 77', 'Rua Joaquim Souza, 77'],
    ['Rua Doutor Joaquim Pedro Souza, 77', 'R. Joaquim Sousa, 0077 Cond. Flores Bl 2'], // 3 diferenças juntas
  ];
  for (const par of juntam) assert.equal(grupos(par), 1, 'devia juntar: ' + par.join(' | '));
  const separam = [
    ['Rua Casa do Ator, 100', 'Rua do Ator, 100'],
    ['Rua das Flores, 173', 'Rua das Flores, 173A'],
    ['Rua Joaquim Pedro Souza, 77', 'Rua Joaquim Paulo Souza, 77'],       // nome do meio diferente
    ['Rua Fernando Souza, 9', 'Rua Fernanda Souza, 9'],
    ['Rua Mario Souza, 9', 'Rua Maria Souza, 9'],
    ['Rua Santa Rita, 9', 'Rua Santa Rosa, 9'],
    ['Rua Joaquim Souza, 77', 'Rua Joaquim Souza, 78'],                   // número diferente
    ['Rua Itapemirim, 450', 'Avenida Itapemirim, 450'],                   // tipo diferente
    ['Rua 10, 5', 'Rua 12, 5'],                                           // rua com número no nome
    ['Rua Silva, 20', 'Rua Joaquim Silva, 20'],                           // nome curto demais para afirmar
    ['Rua Ana, 8', 'Rua Ani, 8'],                                         // nome curto: 1 letra muda tudo
    ['Rua Joaquim Souza, 77', 'Rua Pedro Souza, 77'],                     // primeiro nome diferente
    ['Rua das Flores, 10', 'Rua das Rosas, 10'],
    ['Rua Joaquim Souza, 77', 'Rua Joaquim Silva, 77'],                  // sobrenome diferente
    ['Rua Maria Souza, 5', 'Rua Marta Souza, 5'],                         // Maria x Marta
  ];
  for (const par of separam) assert.equal(grupos(par), 2, 'não devia juntar: ' + par.join(' | '));
  // abreviação que serve para duas ruas diferentes: não pode ligar uma à outra
  assert.ok(grupos(['Rua Joaquim Alves Souza, 77', 'Rua Joaquim Antunes Souza, 77', 'Rua Joaquim A. Souza, 77']) >= 2, 'inicial ambígua não une ruas diferentes');
  console.log('PASSOU: segunda passada junta ruas quase iguais com o mesmo número e mantém separadas as diferentes.');
}

// os DOIS caminhos de leitura do PDF precisam chamar a segunda passada (o principal ficou sem ela na 1ª versão da 2.0.21)
assert.equal((src.match(/\n      unificarChavesSemelhantesPdf\(/g) || []).length, 2, 'os dois caminhos do PDF usam a segunda passada');
assert.ok(src.indexOf('unificarChavesSemelhantesPdf(paraUnir)') < src.indexOf('const gruposOrdenados = '), 'une antes de montar as paradas');
{ // endereços fora do padrão de São Paulo: rua com número no nome, loteamento, Brasília, cidade colada no número
  const iguais = [['Rua das Flores, 100 Campinas', 'Rua das Flores, 100'], ['Rua das Flores 100 Campinas', 'Rua das Flores, 100, Campinas'], ['Rua das Flores, 100 B', 'Rua das Flores, 100B'], ['Rua 7, S/N, Quadra 4, Lote 9', 'Rua 7, Qd. 04 Lt. 09'], ['QNM 12 Conjunto A Casa 5', 'QNM 12 Conj. A, Casa 05, Ceilandia'], ['SQN 305 Bloco B Apto 201', 'SQN 305 Bl B Ap 104'], ['R. T 37, 120', 'Rua T-37, 120']];
  for (const [a, b] of iguais) { assert.ok(k(a), 'sem chave: ' + a); assert.equal(k(a), k(b), a + ' = ' + b); }
  const outros = ['Rua 7, 45', 'Rua 7, 310', 'Rua 7, Quadra 4, Lote 9', 'Rua 7, Quadra 4, Lote 15', 'Rua T 37, 120', 'Rua T 37, 121', 'Rua Projetada 3, 10', 'Rua Projetada 3, 12', 'QNM 12 Conjunto A Casa 5', 'QNM 12 Conjunto B Casa 5', 'SQN 305 Bloco B Apto 201', 'SQN 305 Bloco C Apto 201', 'Rua Central, 15 de Novembro, 40', 'Rua A 12', 'Rua A 14'];
  outros.forEach(e => assert.ok(k(e), 'sem chave: ' + e)); assert.equal(new Set(outros.map(k)).size, outros.length, 'não podem virar a mesma parada');
  for (const e of ['Rua 7', 'Rua 7, Jardim Azul, 01234-000', 'Rua dos 18 Bravos, Campinas']) assert.equal(k(e), '', 'sem número seguro fica isolado: ' + e);
  console.log('PASSOU: rua com número no nome, quadra/lote, Brasília e cidade colada no número.');
}
