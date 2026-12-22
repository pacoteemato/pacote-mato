// Escolha de voz (poucas vozes ganham variações) e avisos no estilo do app em vez da caixinha do Android
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const js = fs.readFileSync(path.join(__dirname, '../android-teste/radian-teste/so-bipagem.js'), 'utf8');
const pega = (ini, fim) => { const i = js.indexOf(ini), f = js.indexOf(fim, i); assert.ok(i > 0 && f > i, ini); return js.slice(i, f); };
const { opcoesDeVoz } = new Function(pega('  const NOMES_VOZ', '  function escolhaDeVoz(') + '; return { opcoesDeVoz };')();
const uma = opcoesDeVoz([{ n: 'x', r: 'Feminina 1', a: true }]);
assert.deepEqual(uma.map(o => [o.nome, o.tom]), [['Helena', 1], ['Clarice', 0.8], ['Lívia', 1.2]]);
const cinco = opcoesDeVoz(['Feminina 1', 'Feminina 2', 'Masculina 1', 'Masculina 2', 'Feminina 1 (Portugal)'].map((r, i) => ({ n: 'v' + i, r, net: i === 4 })));
assert.equal(cinco.length, 5); assert.match(cinco[4].sub, /Portugal.*Precisa de internet/); assert.equal(new Set(cinco.map(o => o.nome)).size, 5); assert.equal(opcoesDeVoz([]).length, 0);
console.log('PASSOU: celular com poucas vozes mostra pelo menos 3 opções; com muitas, uma linha por voz.');
assert.ok(!/\bconfirm\(/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')), 'não usar a caixinha do Android');
const exc = pega('  async function excluirConta()', '  async function apagarBackup()');
assert.equal((exc.match(/if \(!await perguntar\(/g) || []).length, 2); assert.ok(exc.lastIndexOf('await perguntar(') < exc.indexOf("api('/conta/excluir'"));
console.log('PASSOU: excluir a conta pede duas confirmações antes de falar com o servidor.');
