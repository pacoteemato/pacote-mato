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
  fs.mkdirSync('relatorios', { recursive: true }); adb('install', '-r', apk); sh('setprop log.tag.RADIAN_VOZ DEBUG'); sh('settings put secure immersive_mode_confirmations confirmed'); /* sem o aviso de tela cheia do Android por cima, que engole o Voltar */ sh('settings put global hide_error_dialogs 1'); /* sem o aviso "Pixel Launcher isn't responding" por cima, que também engole o Voltar */ sh('logcat -c'); sh('am start -n ' + P + '/com.pacoteemato.app.MainActivity');
  let pronta = false; for (let i = 0; i < 40 && !pronta; i++) { await espera(3000); try { adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + sh('pidof ' + P).trim()); pronta = await pagina('document.readyState') === 'complete'; } catch (_) {} }
  confere('App da loja abre e a página carrega', pronta); await espera(8000);
  if (pronta) {
    const falta = JSON.parse(await pagina('JSON.stringify(' + JSON.stringify(funcoes) + '.filter(n => !Object.keys(window).some(k => { try { return /^[A-Z]/.test(k) && window[k] && typeof window[k][n] === "function"; } catch (_) { return false; } })))'));
    confere('Funções do Android visíveis para a tela (' + (funcoes.length - falta.length) + ' de ' + funcoes.length + ')', !falta.length && funcoes.length > 10, falta.join(', '));
    confere('Tela de entrada montada', await pagina('!!document.getElementById("soEntrar")'));
    confere('Leitor de PDF carrega', await pagina('typeof pdfjsLib === "object" && typeof processarCodigo === "function"'));
  }
  if (pronta) { // bipa de verdade no app da loja (rota inventada) e confere a frase que sai do Android
    const bipe = async c => { await pagina('processarCodigo(' + JSON.stringify(c) + '); 1'); await espera(9000); const l = adb('logcat', '-d', '-s', 'RADIAN_VOZ:D').split('\n').filter(x => /frase \[/.test(x)).pop() || ''; const id = (/(pacote_emato_\d+)/.exec(l) || [])[1]; const p = id ? adb('logcat', '-d', '-s', 'RADIAN_VOZ:D').split('\n').filter(x => x.includes(id)).map(x => x.replace(/^.*RADIAN_VOZ: /, '')) : []; console.log('  ' + (p.join(' | ') || 'nada falado')); return { frase: (/frase \[(.*?)\]/.exec(l) || [])[1] || '', p }; };
    console.log('vozes:', await pagina('Android.listarVozesRadian()'), '| versão:', await pagina('Android.versaoDoApp()'));
    await pagina(`(() => { const A = 'BR111111111111A', B = 'BR222222222222B', C = 'BR333333333333C'; mapaRotas = { 'rua inventada|10': [A, B], 'rua exemplo|20': [C] }; entregasOriginaisPorEndereco = { 'rua inventada|10': [7, 8], 'rua exemplo|20': [9] }; entregaOriginalPorPacote = { [A]: 7, [B]: 8, [C]: 9 }; stopCorrespondente = { [A]: 1, [B]: 1, [C]: 2 }; nomeExibicao = { 'rua inventada|10': 'Rua Inventada, 10', 'rua exemplo|20': 'Rua Exemplo, 20' }; todosPacotes = new Set([A, B, C, 'BR444444444444D']); pacotesBipados = new Set(); return 1; })()`);
    const m = await bipe('BR111111111111A'), n = await bipe('BR222222222222B'), s = await bipe('BR333333333333C');
    confere('Parada múltipla fala "Atenção" no app da loja', m.frase === '7. Atenção.' && n.frase === '8. Atenção.', m.frase + ' / ' + n.frase);
    confere('Parada simples fala só o número', s.frase === '9', s.frase);
    const vozes = await pagina('Android.listarVozesRadian()'); confere('Nenhuma voz de Portugal', !/Portugal|pt-pt/i.test(vozes));
    const lista = await pagina('[...document.querySelectorAll("#soVozes .so-vz")].map(b => b.querySelector("b").textContent + " = " + b.querySelector("small").textContent).join(" ; ")');
    confere('Lista de vozes na tela: curta e com nome certo', lista === 'Helena = Voz feminina ; Ricardo = Voz masculina ; Clarice = Voz feminina' || lista === 'Helena = Voz feminina ; Clarice = Voz feminina ; Ricardo = Voz masculina', lista);
  }
  const perm = sh('dumpsys package ' + P); confere('A loja não pede localização', !/ACCESS_(FINE|COARSE)_LOCATION/.test(perm));
  if (pronta) { // botão Voltar do Android: fecha a janela aberta e o app continua na tela
    await pagina('document.getElementById("soEntPolit").click(); 1'); await espera(2500); const abriu = await pagina('!!document.getElementById("soPolit") && document.querySelector("#soPolit article").innerText.length > 1000');
    sh('input keyevent 4'); await espera(2500); const fechou = await pagina('!document.getElementById("soPolit")'), naFrente = /com\.pacoteemato\.app/.test(sh('dumpsys activity activities | grep -E "ResumedActivity" || true'));
    confere('Botão Voltar fecha a janela e não o app', abriu && fechou && naFrente, [abriu, fechou, naFrente].join('/'));
    confere('Preço na primeira tela', await pagina('document.getElementById("soSub").innerText.includes("9,99")'));
  }
  fs.writeFileSync('relatorios/loja.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
  const log = adb('logcat', '-d'); fs.writeFileSync('relatorios/logcat.txt', log);
  confere('Nenhuma queda', !/FATAL EXCEPTION[\s\S]{0,300}com\.pacoteemato\.app/.test(log) && !!sh('pidof ' + P + ' || true').trim());
  confere('Nenhuma classe apagada por engano', !/com\.pacoteemato[\s\S]{0,200}(ClassNotFoundException|NoSuchMethodError|NoClassDefFoundError)/.test(log));
  if (pronta) { sh('input keyevent 4'); await espera(3000); confere('Voltar na tela de entrada sai do app', !/com\.pacoteemato\.app/.test(sh('dumpsys activity activities | grep -E "ResumedActivity" || true'))); }
  // O Android recria a tela no meio da abertura (tema, idioma, tamanho da letra): a página tem que carregar mesmo assim, nunca ficar branca
  const ruins = []; let recriou = 0;
  for (const ms of [0, 300, 700, 1200, 2000, 3500]) {
    sh('am force-stop ' + P); sh('cmd uimode night no'); await espera(1500); sh('logcat -c');
    sh('am start -n ' + P + '/com.pacoteemato.app.MainActivity; sleep ' + ms / 1000 + '; cmd uimode night yes');
    let ok = false; for (let i = 0; i < 12 && !ok; i++) { await espera(2500); try { adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + sh('pidof ' + P).trim()); ok = await pagina('!!document.getElementById("soEntrar")') === true; } catch (_) {} }
    if (/relaunch/i.test(adb('logcat', '-d'))) recriou++; if (!ok) ruins.push(ms + ' ms');
  }
  sh('cmd uimode night no');
  confere('Tela recriada durante a abertura não fica branca (recriou em ' + recriou + ' de 6)', !ruins.length && recriou > 0, ruins.join(', '));
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
