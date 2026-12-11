'use strict';
// APK de teste: chamada ao servidor de produção é recusada na própria página; as outras passam intactas.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const feitos = [];
const window = { fetch: async u => { feitos.push(String((u && u.url) || u)); return 'ok'; } };
const ctx = { window, performance, console, XMLHttpRequest: function () {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../android-teste/radian-teste/lazy-libs.js'), 'utf8'), ctx);
(async () => {
  const base = 'https://holy-frog-272c.joaovitor250p.workers.dev';
  for (const u of [base + '/route', base + '/optimize', base, { url: base + '/geocode' }, new URL(base + '/x')]) await assert.rejects(() => window.fetch(u), /bloqueada/);
  assert.equal(feitos.length, 0, 'nada saiu para produção');
  for (const u of ['http://192.168.0.10:8766/route', 'https://tiles.openfreemap.org/styles/bright', 'radian-teste/mod/engine-worker.js']) assert.equal(await window.fetch(u), 'ok');
  assert.equal(feitos.length, 3);
  console.log('isolamento-producao OK');
})().catch(e => { console.error(e); process.exit(1); });
