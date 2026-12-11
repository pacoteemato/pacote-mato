'use strict';
// Teste no emulador da nuvem: instala o APK, abre SEM internet, atualiza por cima sem perder dados e confere o
// guia nativo com a tela bloqueada (GPS simulado numa rota inventada). Não toca em nenhum serviço de produção.
const { execFileSync, spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const P = 'com.pacoteemato.app.radianteste', pasta = process.argv[2];
const apk = path.join(pasta, fs.readdirSync(pasta).find(n => n.endsWith('.apk')));
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 180000 });
const sh = c => adb('shell', c);
const espera = ms => new Promise(r => setTimeout(r, ms));
const resultados = []; const confere = (nome, ok, extra = '') => { resultados.push([nome, ok, extra]); console.log((ok ? 'PASSOU ' : 'FALHOU ') + nome + (extra ? ' - ' + extra : '')); };
const tela = nome => { try { fs.writeFileSync('relatorios/' + nome + '.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 })); } catch (_) {} };

async function pagina(expr) {
  const alvos = await (await fetch('http://127.0.0.1:9222/json')).json();
  const ws = new WebSocket(alvos.find(x => x.type === 'page').webSocketDebuggerUrl);
  return await new Promise((ok, er) => {
    const prazo = setTimeout(() => er(new Error('página não respondeu')), 60000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id === 1) { clearTimeout(prazo); ws.close(); ok(d.result.result.value); } };
    ws.onerror = () => er(new Error('sem conexão com a página'));
  });
}
async function abrir() {
  sh('am force-stop ' + P); await espera(1500);
  sh('am start -n ' + P + '/com.pacoteemato.app.MainActivity');
  for (let i = 0; i < 60; i++) {
    await espera(3000);
    try { const pid = sh('pidof ' + P).trim(); adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + pid); if (await pagina('document.readyState') === 'complete') { await espera(4000); return true; } } catch (_) {}
  }
  return false;
}

(async () => {
  fs.mkdirSync('relatorios', { recursive: true });
  sh('svc wifi disable'); sh('svc data disable');
  // A máquina gráfica do emulador da nuvem cai quando o mapa 3D é desenhado. Só aqui o desenho 3D fica desligado;
  // o mapa é conferido à parte, no Chromium (job "Telas"). O APK não muda.
  sh('echo "webview --disable-gpu --disable-webgl" > /data/local/tmp/webview-command-line');
  // avisos do próprio Android do emulador não podem cobrir as telas salvas
  sh('settings put secure immersive_mode_confirmations confirmed'); sh('settings put global hide_error_dialogs 1');
  adb('install', apk);
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) try { sh('pm grant ' + P + ' android.permission.' + p); } catch (_) {}
  sh('settings put secure location_mode 3');
  adb('logcat', '-c');
  // grava o log enquanto roda: se o emulador cair, o que aconteceu até ali fica salvo
  const gravador = spawn('adb', ['logcat'], { stdio: ['ignore', fs.openSync('relatorios/logcat-ao-vivo.txt', 'w'), 'ignore'] }); gravador.unref();

  confere('App abre sem internet', await abrir()); tela('1-aberto');
  confere('Interface carregada', await pagina('document.body.innerText.length > 40'));

  // atualização por cima não pode apagar dados
  await pagina(`new Promise((ok, er) => { localStorage.setItem('ci_marca', 'viva'); const r = indexedDB.open('ci-marca', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put('viva', 'k'); t.oncomplete = () => ok(1); t.onerror = er; }; })`);
  await espera(3000); adb('install', '-r', apk);
  confere('Reabre depois de atualizar', await abrir());
  const marca = await pagina(`new Promise(ok => { const r = indexedDB.open('ci-marca', 1); r.onsuccess = () => { try { const g = r.result.transaction('kv').objectStore('kv').get('k'); g.onsuccess = () => ok(localStorage.getItem('ci_marca') + '/' + g.result); } catch (e) { ok('sem dados'); } }; r.onerror = () => ok('erro'); })`);
  confere('Dados preservados na atualização', marca === 'viva/viva', String(marca));

  // guia nativo: rota inventada de ~600 m para o norte, com uma manobra e uma parada no fim
  const lat0 = -23.55, lon0 = -46.50, passo = 0.00009; // ~10 m
  const pts = []; for (let i = 0; i <= 60; i++) pts.push(lat0 + i * passo, lon0);
  const rota = { pts, manobras: [{ idx: 30, frase: 'vire à direita na Rua de Teste' }], paradas: [{ id: 'p1', lat: lat0 + 60 * passo, lon: lon0 }], voz: true };
  const gps = (la, lo) => adb('emu', 'geo', 'fix', lo.toFixed(7), la.toFixed(7));
  gps(lat0, lon0);
  confere('Serviço de GPS iniciado', await pagina(`Android.iniciarGpsNativo('Radian - teste na nuvem', 1000)`) === true);
  await pagina(`(Android.navNativoVoz(true), 1)`);
  await espera(4000);
  confere('Rota entregue ao guia nativo', await pagina(`Android.navNativoIniciar(${JSON.stringify(JSON.stringify(rota))})`) === true);
  sh('input keyevent 223'); await espera(3000);
  for (let i = 0; i <= 40; i++) { gps(lat0 + i * passo, lon0); await espera(1000); }
  for (let i = 1; i <= 20; i++) { gps(lat0 + 40 * passo, lon0 + i * 0.0002); await espera(1000); } // sai para o leste
  await espera(5000);
  const log = adb('logcat', '-d', '-s', 'RadianGuia'); fs.writeFileSync('relatorios/guia-nativo.log', log);
  confere('Manobra falada com a tela bloqueada', log.includes('Rua de Teste'));
  confere('Saída de rota avisada com a tela bloqueada', log.includes('saiu da rota'));
  sh('input keyevent 224'); sh('wm dismiss-keyguard'); await espera(5000); tela('2-depois-de-desbloquear');

  const tudo = adb('logcat', '-d'); fs.writeFileSync('relatorios/logcat.txt', tudo.slice(-4e6));
  confere('Nenhuma queda do aplicativo', !(/FATAL EXCEPTION[\s\S]{0,200}radianteste/.test(tudo)));
  sh('am force-stop ' + P);

  const falhas = resultados.filter(r => !r[1]).length;
  const md = ['### Emulador Android: ' + (resultados.length - falhas) + ' passaram, ' + falhas + ' falharam', '', '| Verificação | Resultado |', '|---|---|', ...resultados.map(r => `| ${r[0]} | ${r[1] ? 'passou' : '**FALHOU**'} ${r[2]} |`)].join('\n');
  fs.writeFileSync('relatorios/emulador.md', md + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); tela('erro');
  const md = ['### Emulador Android: teste interrompido', '', 'Erro: ' + e.message, '', ...resultados.map(r => `- ${r[0]}: ${r[1] ? 'passou' : 'FALHOU'}`)].join('\n') + '\n'; fs.writeFileSync('relatorios/emulador.md', md); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  try { fs.writeFileSync('relatorios/logcat.txt', adb('logcat', '-d').slice(-4e6)); } catch (_) {} process.exit(1); });
