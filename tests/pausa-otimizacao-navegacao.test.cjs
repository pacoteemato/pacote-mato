'use strict';
// Pausa temporária: otimização bloqueada antes de qualquer chamada ao servidor; navegação própria troca por Waze/Maps.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const raiz = path.resolve(__dirname, '..'), ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const chamadas = []; const win = { open: () => {}, fetch: async u => { chamadas.push(String(u)); return { status: 200 }; }, Response, location: { href: 'https://pacoteemato.github.io/pacote-mato/' } }; vm.runInNewContext(ler('js/pausa/waze-maps.js'), { window: win, document: {}, URL, Response, JSON });
const P = win.PacoteEMatoPausa;
const B = 'https://holy-frog-272c.joaovitor250p.workers.dev';
for (const c of ['/geocode', '/geocode/search?x=1', '/optimize', '/route']) assert.equal(P.ehGeo(B + c), true, c);
for (const c of ['/criar-pix', '/finalizar-pix', '/admin/login', '/health', '/vincular-conta-antiga']) assert.equal(P.ehGeo(B + c), false, c);
assert.equal(P.ehGeo('https://tiles.openfreemap.org/styles/bright'), false);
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
const html = ler('index.html'); assert.ok(html.indexOf('js/pausa/waze-maps.js') < html.indexOf('<script src="js/mapa/config.js'), 'a barreira carrega antes de qualquer script do mapa');
(async () => {
  const r = await win.fetch(B + '/geocode?text=x'); assert.equal(r.status, 503); assert.equal((await r.json()).erro, 'manutencao');
  await win.fetch(B + '/optimize', { method: 'POST' }); await win.fetch(B + '/route');
  assert.deepEqual(chamadas, [], 'nada de geocode/optimize/route chegou à rede');
  await win.fetch(B + '/criar-pix'); assert.deepEqual(chamadas, [B + '/criar-pix'], 'Pix continua passando');
  console.log('pausa OK');
})();

// Aviso ao abrir o app: bipagem funcionando, roteirização em manutenção, com botão que abre a bipagem.
assert.equal(win.PEMATO_PAUSA_AVISO_INICIAL, true);
assert.match(P.TEXTO_AVISO.titulo, /Bipagem funcionando/); assert.match(P.TEXTO_AVISO.corpo, /bipagem est[aá] funcionando/); assert.match(P.TEXTO_AVISO.corpo, /roteiriza[cç][aã]o.*manuten[cç][aã]o/); assert.match(P.TEXTO_AVISO.botao, /Abrir bipagem/);
assert.ok(ler('js/pausa/waze-maps.js').includes('[data-pemato-nav="bipagem"]'), 'o botão aciona a entrada de bipagem do menu');
console.log('aviso inicial OK');
