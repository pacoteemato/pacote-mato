'use strict';
// Copia somente o necessário do app web para www/ (conteúdo que vai DENTRO do APK).
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '..');
const destino = path.join(raiz, 'www');
const incluir = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'licencas.html', 'politica-privacidade.html', 'termos-de-uso.html', 'css', 'js'];
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });
for (const item of incluir) {
  const origem = path.join(raiz, item);
  if (!fs.existsSync(origem)) throw new Error('Arquivo ausente: ' + item);
  fs.cpSync(origem, path.join(destino, item), { recursive: true });
}
console.log('www/ pronto com:', incluir.join(', '));
