'use strict';
// Abre no emulador o MESMO app da loja (compactado pelo R8) e confere: não cai, a página carrega e toda função
// @JavascriptInterface do Kotlin continua visível para a tela. NÃO testa login Google, compra nem câmera.
const { execFileSync } = require('node:child_process'), fs = require('node:fs');
const P = 'com.pacoteemato.app', apk = process.argv[2], espera = ms => new Promise(r => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 180000 }), sh = c => adb('shell', c);
let falhas = 0; const confere = (n, ok, x = '') => { if (!ok) falhas++; console.log((ok ? 'PASSOU ' : 'FALHOU ') + n + (x ? ' - ' + x : '')); };
async function pagina(expr) {
  const ws = new WebSocket((await (await fetch('http://127.0.0.1:9222/json')).json()).find(x => x.type === 'page').webSocketDebuggerUrl);
  return new Promise((ok, er) => { const t = setTimeout(() => er(new Error('página não respondeu')), 30000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id === 1) { clearTimeout(t); ws.close(); ok(d.result.result.value); } }; ws.onerror = () => er(new Error('sem conexão')); });
}
const fonte = fs.readdirSync('android-teste/app/src/main/java/com/pacoteemato/app').filter(n => n.endsWith('.kt')).map(n => fs.readFileSync('android-teste/app/src/main/java/com/pacoteemato/app/' + n, 'utf8')).join('\n');
const funcoes = [...new Set([...fonte.matchAll(/@JavascriptInterface\s+(?:@\w+(?:\([^)]*\))?\s+)*fun\s+(\w+)/g)].map(m => m[1]))];
(async () => {
  fs.mkdirSync('relatorios', { recursive: true }); adb('install', '-r', apk); sh('logcat -c'); sh('am start -n ' + P + '/com.pacoteemato.app.MainActivity');
  let pronta = false; for (let i = 0; i < 40 && !pronta; i++) { await espera(3000); try { adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + sh('pidof ' + P).trim()); pronta = await pagina('document.readyState') === 'complete'; } catch (_) {} }
  confere('App da loja abre e a página carrega', pronta); await espera(8000);
  if (pronta) {
    const falta = JSON.parse(await pagina('JSON.stringify(' + JSON.stringify(funcoes) + '.filter(n => !Object.keys(window).some(k => { try { return /^[A-Z]/.test(k) && window[k] && typeof window[k][n] === "function"; } catch (_) { return false; } })))'));
    confere('Funções do Android visíveis para a tela (' + (funcoes.length - falta.length) + ' de ' + funcoes.length + ')', !falta.length && funcoes.length > 10, falta.join(', '));
    confere('Tela de entrada montada', await pagina('!!document.getElementById("soEntrar")'));
    confere('Leitor de PDF carrega', await pagina('typeof pdfjsLib === "object" && typeof processarCodigo === "function"'));
  }
  fs.writeFileSync('relatorios/loja.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
  const log = adb('logcat', '-d'); fs.writeFileSync('relatorios/logcat.txt', log);
  confere('Nenhuma queda', !/FATAL EXCEPTION[\s\S]{0,300}com\.pacoteemato\.app/.test(log) && !!sh('pidof ' + P + ' || true').trim());
  confere('Nenhuma classe apagada por engano', !/com\.pacoteemato[\s\S]{0,200}(ClassNotFoundException|NoSuchMethodError|NoClassDefFoundError)/.test(log));
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
