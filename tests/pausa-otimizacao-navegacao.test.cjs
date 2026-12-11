'use strict';
// Pausa temporária: otimização bloqueada antes de qualquer chamada ao servidor; navegação própria troca por Waze/Maps.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const raiz = path.resolve(__dirname, '..'), ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const win = { open: () => {} }; vm.runInNewContext(ler('js/pausa/waze-maps.js'), { window: win, document: {} });
const P = win.PacoteEMatoPausa;
assert.equal(win.PEMATO_PAUSA_OTIMIZACAO, true); assert.equal(win.PEMATO_PAUSA_NAVEGACAO, true);
const comGps = { latitude: -23.55, longitude: -46.63, enderecoOriginal: 'Rua A, 10' }, semGps = { logradouro: 'Rua B', numero: '5', cidade: 'Santos' };
assert.equal(P.linkWaze(P.destino(comGps)), 'https://waze.com/ul?ll=-23.55,-46.63&navigate=yes');
assert.equal(P.linkMaps(P.destino(comGps)), 'https://www.google.com/maps/dir/?api=1&destination=-23.55%2C-46.63&travelmode=driving');
assert.equal(P.linkWaze(P.destino(semGps)), 'https://waze.com/ul?q=Rua%20B%2C%205%2C%20Santos&navigate=yes');
assert.equal(P.linkWaze(P.destino({})), ''); // sem coordenada nem endereço: botão desativado
const rot = ler('js/roteirizacao/roteirizacao.js'), ini = rot.indexOf('async function otimizarRota('), guarda = rot.indexOf('PEMATO_PAUSA_OTIMIZACAO', ini), primeiraChamada = rot.indexOf('await ', ini);
assert.ok(guarda > ini && guarda < primeiraChamada, 'o bloqueio vem antes de qualquer await/chamada');
const nav = rot.indexOf('async function abrirNavegacao('); assert.ok(rot.indexOf('PEMATO_PAUSA_NAVEGACAO', nav) - nav < 120, 'abrirNavegacao desvia logo no início');
assert.ok(ler('js/ui/app-shell.js').includes("nome === 'navegacao' && global.PEMATO_PAUSA_NAVEGACAO"), 'reabrir o app não restaura a navegação própria');
const html = ler('index.html'); assert.ok(html.indexOf('js/pausa/waze-maps.js') < html.indexOf('js/roteirizacao/roteirizacao.js'));
console.log('pausa OK');
