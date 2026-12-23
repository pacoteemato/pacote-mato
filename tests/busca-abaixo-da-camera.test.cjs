'use strict';
// O campo do código fica ABAIXO da câmera (pedido do dono) e a versão da loja não pode tirá-lo de lá.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const ler = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const html = ler('index.html'), js = ler('android-teste/radian-teste/so-bipagem.js');
const cam = html.indexOf('id="elCameraViewport"'), campo = html.indexOf('id="inputManual"');
assert.ok(cam > 0 && campo > cam);
assert.ok(!/so-busca-topo|insertBefore\(campo/.test(js));
assert.ok(/scrollIntoView/.test(js.slice(js.indexOf('function buscaManual()'), js.indexOf('function fimDeRota()'))));
console.log('PASSOU: campo do código abaixo da câmera, subindo quando o teclado abre.');
