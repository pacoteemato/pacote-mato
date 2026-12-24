// Escolha de voz (lista curta, nome de acordo com o som) e avisos no estilo do app em vez da caixinha do Android
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const js = fs.readFileSync(path.join(__dirname, '../android-teste/radian-teste/so-bipagem.js'), 'utf8');
const pega = (ini, fim) => { const i = js.indexOf(ini), f = js.indexOf(fim, i); assert.ok(i > 0 && f > i, ini); return js.slice(i, f); };
const { opcoesDeVoz } = new Function(pega('  const NOMES_VOZ', '  function escolhaDeVoz(') + '; return { opcoesDeVoz };')();
const uma = opcoesDeVoz([{ n: 'x', r: 'Feminina 1', a: true, p: true }]);
assert.deepEqual(uma.map(o => o.nome), ['Helena']);
const cinco = opcoesDeVoz(['Feminina 1', 'Feminina 2', 'Masculina 1', 'Masculina 2', 'Feminina 3'].map((r, i) => ({ n: 'v' + i, r, p: i === 2 })));
assert.equal(cinco.length, 4); assert.ok(!/Portugal/.test(JSON.stringify(cinco))); assert.deepEqual([cinco[0].n, cinco[0].grupo, cinco.filter(o => o.principal).length], ['v2', 'Principal', 1]); assert.equal(uma.filter(o => o.principal).length, 1); assert.ok(!/Baixar mais vozes/.test(js)); assert.equal(new Set(cinco.map(o => o.nome)).size, 4); assert.equal(opcoesDeVoz([]).length, 0);
console.log('PASSOU: uma linha por voz de verdade, no máximo 2 de mulher e 2 de homem.');
assert.ok(!/\bconfirm\(/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')), 'não usar a caixinha do Android');
const exc = pega('  async function excluirConta()', '  async function apagarBackup()');
assert.equal((exc.match(/if \(!await perguntar\(/g) || []).length, 2); assert.ok(exc.lastIndexOf('await perguntar(') < exc.indexOf("api('/conta/excluir'"));
console.log('PASSOU: excluir a conta pede duas confirmações antes de falar com o servidor.');
// O nome antigo não pode aparecer em nenhum texto do app Android
const pasta = path.join(__dirname, '../android-teste/app/src/main'), ruins = [];
(function anda(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const c = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'assets') anda(c); } else if (/\.(kt|xml)$/.test(e.name) && /Pacote\s+(É|Ã‰|E|e)\s+Mato/.test(fs.readFileSync(c, 'utf8'))) ruins.push(e.name); } })(pasta);
assert.deepEqual(ruins, []); console.log('PASSOU: nenhum texto do app Android usa o nome antigo.');
// Vozes do Google: afs e pte são de mulher, ptd é de homem
const google = opcoesDeVoz([{ n: 'afs', r: 'Feminina 1', a: true, p: true }, { n: 'ptd', r: 'Masculina 1' }, { n: 'pte', r: 'Feminina 2' }]);
assert.deepEqual(google.map(o => [o.n, o.nome, o.grupo]), [['afs', 'Helena', 'Principal'], ['ptd', 'Ricardo', 'Masculina'], ['pte', 'Clarice', 'Feminina']]);
const muitas = opcoesDeVoz([...Array(6)].flatMap((_, i) => [{ n: 'f' + i, r: 'Feminina ' + i, p: !i }, { n: 'm' + i, r: 'Masculina ' + i, a: i === 5 }, { n: 'o' + i, r: 'Voz ' + i }]));
assert.equal(muitas.length, 4); assert.ok(muitas.some(o => o.n === 'm5' && o.a)); console.log('PASSOU: nome combina com o som e a voz em uso nunca some da lista.');
// Só vozes do Brasil na lista
const kt = fs.readFileSync(path.join(__dirname, '../android-teste/app/src/main/java/com/pacoteemato/app/MainActivity.kt'), 'utf8');
assert.match(kt, /vozDoBrasil\(it\) && !it\.isNetworkConnectionRequired/); assert.ok(!/\(Portugal\)/.test(kt)); console.log('PASSOU: a lista só tem vozes brasileiras.');
assert.match(kt, /contains\("-pte-"\)[^\n]*"Feminina "/); assert.ok(!/contains\("-pte-"\)[^\n]*"Masculina "/.test(kt));
