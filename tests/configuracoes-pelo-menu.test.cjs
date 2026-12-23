// Voz, backup e opinião precisam ficar na tela que o menu lateral abre (#bipagemConfigView); #moduloConfiguracoes não abre nesta versão
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const js = fs.readFileSync(path.join(__dirname, '../android-teste/radian-teste/so-bipagem.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
assert.ok(html.includes('id="bipagemConfigView"')); assert.match(js, /\$\('bipagemConfigView'\)/);
assert.ok(!/voice_mudo/.test(js), 'cartão preso à tela que não abre');
for (const f of ['cartaoBackup', 'cartaoSugestao', 'escolhaDeVoz']) { const i = js.indexOf('  function ' + f + '('); assert.ok(i > 0, f); assert.ok(js.slice(i, i + 260).includes('areaConfig()'), f); }
console.log('PASSOU: voz, backup e opinião ficam em Configurações, na tela que o menu abre.');
