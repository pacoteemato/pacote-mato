'use strict';
// Guia nativo ativo: a voz do app não fala as manobras; o botão de mudo é repassado ao serviço Android.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ler = p => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
const nav = ler('js/navegacao/navegacao.js');
assert.ok(nav.includes('const vozApp=global.RadianNavNativo?.ativo?.()?null:modulo;'));
assert.equal(nav.split('vozApp?.falarInstrucaoNavegacao?.(').length - 1, 3, 'as 3 fases passam pela guarda');
assert.equal(nav.split('modulo?.falarInstrucaoNavegacao?.(').length - 1, 0, 'nenhuma manobra fala sem a guarda');
assert.ok(nav.includes('voz:vozAtiva===true'));
assert.ok(ler('android-teste/radian-teste/radian-android-teste.js').includes('Android.navNativoVoz(d.voz !== false)'));
assert.ok(ler('android-teste/app/src/main/java/com/pacoteemato/app/NavegacaoService.kt').includes('ttsPronto && vozLigada'));
assert.ok(ler('android-teste/app/src/main/java/com/pacoteemato/app/MainActivity.kt').includes('fun navNativoVoz('));
assert.ok(nav.includes("!/^route:/.test("), 'avisos da rota continuam na voz do app');
assert.ok(nav.includes('const alvo=proxima();'), 'guia nativo recebe só a próxima parada');
assert.ok(ler('android-teste/radian-teste/radian-android-teste.js').includes("getItem('rt_nav_nativo') !== '0'"), 'ligada por padrão');
console.log('voz-nativa-sem-duplicar OK');
