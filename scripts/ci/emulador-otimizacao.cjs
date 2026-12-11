'use strict';
// Mede a otimização offline DENTRO do app de teste (WebView) num emulador Android da nuvem: baixa o pacote de malha de SP do servidor
// local do runner (10.0.2.2), abre e roda 100/300/500 paradas em cada perfil. É emulador x86 com 4 núcleos, NÃO um celular: serve para
// ver a diferença entre Node puro e o WebView, não para prometer tempo no aparelho do entregador.
const { execFileSync, spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const P = 'com.pacoteemato.app.radianteste', pasta = process.argv[2];
const apk = path.join(pasta, fs.readdirSync(pasta).find(n => n.endsWith('.apk')));
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 180000 }), sh = c => adb('shell', c), espera = ms => new Promise(r => setTimeout(r, ms));
async function pagina(expr, prazoMs = 60000) {
  const alvos = await (await fetch('http://127.0.0.1:9222/json')).json(), ws = new WebSocket(alvos.find(x => x.type === 'page').webSocketDebuggerUrl);
  return await new Promise((ok, er) => { const t = setTimeout(() => er(new Error('página não respondeu')), prazoMs);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id === 1) { clearTimeout(t); ws.close(); ok(d.result.result ? d.result.result.value : JSON.stringify(d.result)); } }; ws.onerror = () => er(new Error('sem conexão com a página')); });
}
const tela = nome => { try { fs.writeFileSync('relatorios/' + nome + '.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 })); } catch (_) {} };
const log = () => pagina(`document.getElementById('rt-log') ? document.getElementById('rt-log').textContent : ''`);
async function esperaLog(re, ms) { const fim = Date.now() + ms; while (Date.now() < fim) { const t = await log(); const m = re.exec(t); if (m) return m; await espera(2000); } return null; }
const clicaTexto = (sel, txt) => pagina(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find(x => x.textContent.trim() === ${JSON.stringify(txt)}); if (!b) return false; b.click(); return true; })()`);

(async () => {
  fs.mkdirSync('relatorios', { recursive: true }); const linhas = []; let erro = null;
  try {
    sh('settings put global hide_error_dialogs 1'); sh('settings put secure immersive_mode_confirmations confirmed'); adb('install', apk);
    for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) try { sh('pm grant ' + P + ' android.permission.' + p); } catch (_) {}
    sh('settings put secure location_mode 3'); adb('logcat', '-c'); const gravador = spawn('adb', ['logcat'], { stdio: ['ignore', fs.openSync('relatorios/logcat-ao-vivo.txt', 'w'), 'ignore'] }); gravador.unref();
    let ok = false; for (let i = 0; i < 60 && !ok; i++) { if (i % 10 === 0) { try { sh('am start -n ' + P + '/com.pacoteemato.app.MainActivity'); } catch (_) {} } await espera(3000); try { const pid = sh('pidof ' + P).trim(); adb('forward', 'tcp:9222', 'localabstract:webview_devtools_remote_' + pid); ok = (await pagina('document.readyState')) === 'complete'; } catch (_) {} }
    if (!ok) throw new Error('app não abriu'); await espera(5000);
    await pagina(`document.getElementById('rt-fab').click(); true`); await espera(1500); tela('o1-painel');
    await pagina(`document.getElementById('rt-lista').click(); true`); await espera(4000);
    for (const reg of ['SP malha viária (teste)']) {
      const quando = Date.now(); await pagina(`(() => { const d = [...document.querySelectorAll('.rt-reg')].find(x => x.textContent.includes(${JSON.stringify(reg)})); const b = d && [...d.querySelectorAll('button')].find(x => /Baixar|Atualizar/.test(x.textContent)); if (b) b.click(); return !!b; })()`);
      const m = await esperaLog(/ci-malha-rgraph: .* em ([\d.]+) s/, 240000); if (!m) throw new Error('download da malha não terminou'); console.log('malha baixada em', m[1], 's (', Date.now() - quando, 'ms )');
      await pagina(`(() => { const d = [...document.querySelectorAll('.rt-reg')].find(x => x.textContent.includes(${JSON.stringify(reg)})); const b = d && [...d.querySelectorAll('button')].find(x => x.textContent.trim() === 'Usar'); if (b) b.click(); return !!b; })()`);
      await esperaLog(/malha|aberto|pronto|grafo|nós/i, 120000); await espera(8000);
    }
    tela('o2-malha-aberta');
    for (const perfil of ['leve', 'equilibrado', 'alto']) {
      await pagina(`(() => { const s = document.getElementById('rt-perfil'); s.value = ${JSON.stringify(perfil)}; s.dispatchEvent(new Event('change')); return s.value; })()`); await espera(1000);
      for (const n of [100, 300, 500]) {
        await pagina(`document.getElementById('rt-log').textContent = ''; true`); await clicaTexto('#rt-bench button', n + ' paradas');
        const m = await esperaLog(new RegExp(n + ' paradas: matriz (\\d+) ms \\+ otimização (\\d+) ms \\+ traçado = ([\\d.]+) s \\(total com mensagens ([\\d.]+) s\\)'), 300000);
        const l = { perfil, paradas: n, ok: !!m, matriz_ms: m ? +m[1] : null, otimizacao_ms: m ? +m[2] : null, motor_s: m ? +m[3] : null, total_com_mensagens_s: m ? +m[4] : null, linha: (await log()).split('\n')[0] };
        linhas.push(l); console.log(JSON.stringify(l)); if (!m) { tela('o3-sem-resposta-' + perfil + '-' + n); }
      }
    }
    const mem = await pagina(`document.getElementById('rt-mem') ? document.getElementById('rt-mem').textContent : ''`); console.log('memória JS:', mem);
    try { console.log(sh('dumpsys meminfo ' + P).split('\n').filter(x => /TOTAL|Native Heap|Java Heap/.test(x)).join('\n')); } catch (_) {}
  } catch (e) { erro = String(e && e.message || e); console.log('ERRO:', erro); tela('o9-erro'); }
  const md = ['### Otimização dentro do app (emulador x86 da nuvem, WebView; NÃO é celular)', '', erro ? '**Interrompido:** ' + erro + '\n' : '', '| Perfil | Paradas | Matriz | Otimização | Motor total | Total com mensagens |', '|---|---|---|---|---|---|'];
  for (const l of linhas) md.push(`| ${l.perfil} | ${l.paradas} | ${l.ok ? l.matriz_ms + ' ms' : '-'} | ${l.ok ? l.otimizacao_ms + ' ms' : 'sem resposta'} | ${l.ok ? l.motor_s + ' s' : '-'} | ${l.ok ? l.total_com_mensagens_s + ' s' : '-'} |`);
  fs.writeFileSync('relatorios/emulador-otimizacao.md', md.join('\n') + '\n'); fs.writeFileSync('relatorios/emulador-otimizacao.json', JSON.stringify({ erro, linhas }, null, 1));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n');
  process.exit(0);
})();
