// Importação de planilha e parada com mais de um pacote (bipagem): mesmo endereço escrito de formas diferentes tem de juntar.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const janela = { addEventListener() {}, console, TextDecoder, TextEncoder };
janela.window = janela; janela.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.createContext(janela);
for (const f of ['js/importacao/xlsx.js', 'js/bipagem/rota-ativa-bridge.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), janela, { filename: f });
const X = janela.PacoteEMatoImportacaoXLSX, chave = janela.PacoteEMatoBipagemBridge.chaveFisicaBipagem;

const arquivo = (nome, bytes) => ({ name: nome, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
const grupos = paradas => new Set(paradas.map(chave)).size;

(async () => {
  const iguais = [
    'Rua das Flores, 10', 'R. das Flores, 10', 'R das Flores, 10', 'RUA DAS FLORES, 10, apto 2', 'r.das flores, 010 - fundos',
    'Rua das Flores, nº 10', 'Rua das Flores 10', 'Rua Flores, 10, casa B'
  ];
  for (const e of iguais) assert.strictEqual(chave({ id: e, logradouro: e }), chave({ id: 'x', logradouro: iguais[0] }), e);
  assert.strictEqual(chave({ logradouro: 'Av. Dr. Sto Amaro, 5' }), chave({ logradouro: 'Avenida Doutor Santo Amaro, 5' }));
  const diferentes = ['Rua das Flores, 10', 'Rua das Flores, 100', 'Avenida das Flores, 10', 'Rua das Rosas, 10', 'Rua 10, 10', 'Rua 12, 10', 'Rua 24 de Maio, 10', 'Rua 25 de Marco, 10'];
  assert.strictEqual(grupos(diferentes.map((e, i) => ({ id: i, logradouro: e }))), diferentes.length);
  assert.strictEqual(grupos([{ id: 1, logradouro: 'Rua A, s/n' }, { id: 2, logradouro: 'Rua A, s/n' }]), 2, 'sem número não junta');
  assert.strictEqual(grupos([{ id: 1, logradouro: 'Rua A', numero: 'SN' }, { id: 2, logradouro: 'Rua A', numero: 'SN' }]), 2);
  assert.strictEqual(grupos([{ id: 1, logradouro: 'Rua A, 1', cidade: 'Santos' }, { id: 2, logradouro: 'Rua A, 1', cidade: 'Osasco' }]), 2);

  // CSV do Excel em português: separado por ";" e com vírgula dentro do endereço, em Windows-1252
  const csv = 'Pacote;Endereço;Cidade\r\nBR2600000000011;Rua São João, 10;São Paulo\r\nBR2600000000022;R. São João, 10, apto 3;São Paulo\r\nBR2600000000033;Avenida Brasil, 250;São Paulo\r\n';
  for (const bytes of [Buffer.from(csv, 'latin1'), Buffer.from(csv, 'utf8')]) {
    const r = await X.lerArquivo(arquivo('rota.csv', bytes));
    assert.strictEqual(r.paradas.length, 3);
    assert.strictEqual(r.paradas[0].logradouro, 'Rua São João, 10');
    assert.strictEqual(grupos(r.paradas), 2);
  }
  // CSV separado por vírgula com endereço entre aspas continua funcionando
  const virgula = await X.lerArquivo(arquivo('v.csv', Buffer.from('Pacote,Endereco\nBR2600000000011,"Rua A, 1"\n')));
  assert.strictEqual(virgula.paradas[0].logradouro, 'Rua A, 1');

  // célula e linha vazias fechadas em si mesmas no XLSX não podem engolir a célula seguinte
  const linhas = X._teste.parseWorksheet('<row r="1"/><row r="2"><c r="A2" t="inlineStr"><is><t>um</t></is></c><c r="B2" s="1"/><c r="C2" t="inlineStr"><is><t>tres</t></is></c></row>', []);
  assert.deepStrictEqual(Array.from(linhas.find(l => l.length), v => v || ''), ['um', '', 'tres']);
  console.log('agrupamento e importação de planilha: ok');
})().catch(e => { console.error(e); process.exit(1); });
