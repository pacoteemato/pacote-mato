// Escolha de voz (poucas vozes ganham variações) e avisos no estilo do app em vez da caixinha do Android
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const js = fs.readFileSync(path.join(__dirname, '../android-teste/radian-teste/so-bipagem.js'), 'utf8');
const pega = (ini, fim) => { const i = js.indexOf(ini), f = js.indexOf(fim, i); assert.ok(i > 0 && f > i, ini); return js.slice(i, f); };
const { opcoesDeVoz } = new Function(pega('  const NOMES_VOZ', '  function escolhaDeVoz(') + '; return { opcoesDeVoz };')();
const uma = opcoesDeVoz([{ n: 'x', r: 'Feminina 1', a: true, p: true }]);
assert.deepEqual(uma.map(o => [o.nome, o.tom]), [['Helena', 1], ['Clarice', 0.8], ['Lívia', 1.2]]);
const cinco = opcoesDeVoz(['Feminina 1', 'Feminina 2', 'Masculina 1', 'Masculina 2', 'Feminina 3'].map((r, i) => ({ n: 'v' + i, r, p: i === 2 })));
assert.equal(cinco.length, 5); assert.ok(!/Portugal/.test(JSON.stringify(cinco))); assert.deepEqual([cinco[0].n, cinco[0].grupo, cinco.filter(o => o.principal).length], ['v2', 'Principal', 1]); assert.equal(uma.filter(o => o.principal).length, 1); assert.ok(!/Baixar mais vozes/.test(js)); assert.equal(new Set(cinco.map(o => o.nome)).size, 5); assert.equal(opcoesDeVoz([]).length, 0);
console.log('PASSOU: celular com poucas vozes mostra pelo menos 3 opções; com muitas, uma linha por voz.');
assert.ok(!/\bconfirm\(/.test(js.replace(/\/\*[\s\S]*?\*\//g, '')), 'não usar a caixinha do Android');
const exc = pega('  async function excluirConta()', '  async function apagarBackup()');
assert.equal((exc.match(/if \(!await perguntar\(/g) || []).length, 2); assert.ok(exc.lastIndexOf('await perguntar(') < exc.indexOf("api('/conta/excluir'"));
console.log('PASSOU: excluir a conta pede duas confirmações antes de falar com o servidor.');
// O nome antigo não pode aparecer em nenhum texto do app Android
const pasta = path.join(__dirname, '../android-teste/app/src/main'), ruins = [];
(function anda(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const c = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'assets') anda(c); } else if (/\.(kt|xml)$/.test(e.name) && /Pacote\s+(É|Ã‰|E|e)\s+Mato/.test(fs.readFileSync(c, 'utf8'))) ruins.push(e.name); } })(pasta);
assert.deepEqual(ruins, []); console.log('PASSOU: nenhum texto do app Android usa o nome antigo.');
// Só vozes do Brasil na lista
const kt = fs.readFileSync(path.join(__dirname, '../android-teste/app/src/main/java/com/pacoteemato/app/MainActivity.kt'), 'utf8');
assert.match(kt, /vozDoBrasil\(it\) && !it\.isNetworkConnectionRequired/); assert.ok(!/\(Portugal\)/.test(kt)); console.log('PASSOU: a lista só tem vozes brasileiras.');
