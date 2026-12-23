// A parte Android não pode trocar a falarParada do site: a cópia antiga falava só o número, sem "Atenção"
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const le = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const kt = le('android-teste/app/src/main/java/com/pacoteemato/app/MainActivity.kt'), app = le('js/app.js'), so = le('android-teste/radian-teste/so-bipagem.js');
assert.ok(!/falarParada\s*=/.test(kt), 'MainActivity troca a falarParada');
const i = app.indexOf('function falarParada('); assert.ok(i > 0); const corpo = app.slice(i, i + 2600);
assert.match(corpo, /frase \+= '\. Atenção\.'/); assert.match(corpo, /window\.Android\.falar\(frase\)/);
console.log('PASSOU: no Android a parada múltipla fala "Atenção".');
const b = so.slice(so.indexOf('function buscaManual()'), so.indexOf('function fimDeRota()'));
assert.match(b, /'keydown'[^\n]*Enter[^\n]*fechar\(\)/); assert.match(b, /campo\.blur\(\)/);
console.log('PASSOU: Enter fecha o teclado e tira o espaço branco.');
