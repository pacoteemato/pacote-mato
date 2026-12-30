/* A janela de confirmação precisa ficar na frente de tudo; o PDF aberto, na frente do painel. (Já aconteceu de a confirmação abrir escondida atrás do painel do administrador.) */
const fs = require('fs'), path = require('path'), assert = require('assert');
const s = fs.readFileSync(path.join(__dirname, '../android-teste/radian-teste/so-bipagem.js'), 'utf8');
const z = id => { const m = new RegExp('#' + id + '\\{[^}]*z-index:(\\d+)').exec(s); assert.ok(m, 'sem z-index: ' + id); return Number(m[1]); };
for (const id of ['soPainel', 'soVerPdf', 'soSheet', 'soPolit', 'soBoas', 'soEntrar', 'soFim']) assert.ok(z('soConf') > z(id), 'a confirmação fica atrás de ' + id);
assert.ok(z('soVerPdf') > z('soPainel'), 'o PDF fica atrás do painel');
assert.ok(z('soConf') <= 2147483647);
console.log('janelas na frente ok');
