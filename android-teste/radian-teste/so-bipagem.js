/* Radian Bipagem: variante do APK só de bipagem. Telas: entrar, início, conferir rota, erro, pacotes, histórico, configurações;
 * a câmera é a nativa (ScannerActivity). Sem rota, mapa, otimização nem Pix. Só entra no APK com RADIAN_SO_BIPAGEM=1. */
(function (global) {
  'use strict';
  const doc = document, $ = id => doc.getElementById(id), LS = global.localStorage;
  const css = doc.createElement('style');
  css.textContent = `
    body>*:not(#soApp):not(#soEntrar):not(#telaBloqueio):not(#toastNotificacao):not(#pdfLoadingScreen):not(script):not(style){display:none!important}
    #areaPlanosRenovacao{display:none!important}
    #pdfLoadingScreen{z-index:200000!important}
    #soApp,#soEntrar{position:fixed;inset:0;overflow:auto;background:#0c0f0e;color:#eef2f0;font:16px/1.45 system-ui,Roboto,sans-serif}
    #soApp{z-index:100}#soEntrar{z-index:2147483001;display:none;flex-direction:column;padding:28px 24px;box-sizing:border-box}
    #soApp *,#soEntrar *{box-sizing:border-box;font-family:system-ui,Roboto,sans-serif;letter-spacing:normal}
    #soApp button,#soEntrar button{margin:0;box-shadow:none;text-transform:none;cursor:pointer}
    .so-marca{font-weight:800;letter-spacing:.32em!important;color:#eef2f0}
    .so-topo{display:flex;align-items:center;gap:16px;padding:16px 20px}
    .so-ico{border:0;background:none;color:#eef2f0;font-size:1.6rem;padding:0 4px}
    .so-pagina{display:none;max-width:520px;margin:0 auto;padding:8px 20px 32px}
    #soApp h1,#soEntrar h1{margin:18px 0 8px;font-size:1.85rem;line-height:1.2;font-weight:700;color:#eef2f0!important;background:none!important;-webkit-text-fill-color:#eef2f0}
    #soApp h2{margin:8px 0 16px;font-size:1.25rem;color:#eef2f0!important;background:none!important;-webkit-text-fill-color:#eef2f0;word-break:break-word}
    .so-sub{margin:0 0 24px;color:#93a09a}
    .so-botao{display:block;width:100%;padding:17px;border:0;border-radius:12px;background:#34d17a;color:#062512;font-weight:700;font-size:1rem}
    .so-botao.so-fraco{background:transparent;color:#eef2f0;border:1px solid #2b332f;margin-top:12px!important}
    .so-importar{display:block;width:100%;margin:26px 0 0!important;padding:30px 20px;border:0;border-radius:16px;background:#34d17a;color:#062512;text-align:left}
    .so-importar b{display:block;font-size:1.3rem}.so-importar span{font-size:.92rem}
    .so-cartao{display:block;width:100%;margin-top:18px!important;padding:18px;border:1px solid #222a26;border-radius:14px;background:#141917;color:#eef2f0;text-align:left}
    .so-cartao small{display:block;color:#93a09a}.so-cartao b{display:block;margin:4px 0;word-break:break-word}
    .so-barra{height:6px;border-radius:3px;background:#26302b;margin-top:10px}.so-barra i{display:block;height:6px;border-radius:3px;background:#34d17a;width:0}
    .so-numero{font-size:5rem;line-height:1;font-weight:800;color:#34d17a;margin-top:22px}
    .so-linha{display:flex;gap:14px;align-items:center;padding:14px 0;border-bottom:1px solid #222a26}
    .so-linha b{min-width:52px;font-size:1.15rem;color:#34d17a}.so-linha span{flex:1;min-width:0;word-break:break-word}.so-linha small{color:#93a09a;display:block}
    #soApp input[type=text]{width:100%;padding:15px;margin-top:6px;border:1px solid #2b332f;border-radius:12px;background:#141917;color:#eef2f0;font-size:1rem}
    #soAviso{display:none;margin-top:14px;padding:14px;border-radius:12px;background:#141917;border:1px solid #2b332f;white-space:pre-line}
    #soMenu{position:fixed;inset:0;z-index:5;display:none;background:rgba(0,0,0,.6)}
    #soMenu nav{width:78%;max-width:300px;height:100%;background:#141917;padding:24px 8px}
    #soMenu nav .so-marca{display:block;padding:0 14px 18px}
    #soMenu nav button{display:block;width:100%;padding:16px 14px;border:0;background:none;color:#eef2f0;text-align:left;font-size:1rem}
    #soApp #bipagemHistoryView *,#soApp #bipagemConfigView *{color:#eef2f0}
    #soApp #bipagemHistoryView article,#soApp #bipagemHistoryView div,#soApp #bipagemConfigView label,#soApp #bipagemConfigView div{background:transparent;border-color:#222a26}`;
  doc.head.appendChild(css);

  const nativo = () => !!(global.Android && global.Android.scannerNativoDisponivel && global.Android.scannerNativoDisponivel());
  const total = () => (global.todosPacotes && global.todosPacotes.size) || 0;
  const lidos = () => (global.pacotesBipados && global.pacotesBipados.size) || 0;
  const txt = id => (($(id) && $(id).textContent) || '').trim();
  const ligado = k => LS.getItem(k) !== '0';
  const rotaNome = () => LS.getItem('so_rota_nome') || 'Rota';
  let pagina = 'soInicio', pdfPendente = false, nomePdf = '', ultimo = null;

  /* ---------- câmera ---------- */
  function estadoCamera() {
    if (nativo() && global.Android.scannerEstado) global.Android.scannerEstado(lidos(), total(), ligado('pemato_bipagem_som'), ligado('pemato_bipagem_voz'));
  }
  function lerCodigo(codigo) {
    if (typeof global.processarCodigo !== 'function') return;
    global.processarCodigo(codigo);
    const card = $('cardResult'); if (!card || card.style.display === 'none') return;
    const erro = card.classList.contains('error-state'), multipla = !erro && $('boxAviso') && $('boxAviso').style.display !== 'none';
    const titulo = txt('resStop'), detalhe = [txt('resEndereco'), txt('resPacote')].filter(Boolean).join('\n');
    ultimo = { titulo, detalhe: (multipla ? 'ATENÇÃO: mais de um pacote nesta parada\n' : '') + detalhe, tipo: erro ? 'erro' : multipla ? 'duplo' : 'ok' };
    const a = $('soAviso'); a.style.display = 'block'; a.textContent = `${ultimo.titulo}\n${ultimo.detalhe}`;
    if (nativo()) { if (global.Android.scannerResultado) global.Android.scannerResultado(erro ? 'erro' : 'ok'); if (global.Android.scannerMostrar) global.Android.scannerMostrar(ultimo.titulo, ultimo.detalhe, ultimo.tipo); }
    setTimeout(() => { estadoCamera(); desenhar(); }, 60);
  }
  function daCamera(j) {
    let m; try { m = JSON.parse(j); } catch (e) { return; }
    if (m.texto) return lerCodigo(m.texto);
    if (m.cmd === 'pronto') estadoCamera();
    if (m.cmd === 'lista') { global.Android.fecharScannerNativo(); mostrar('soPacotes'); }
    if (m.cmd === 'som' || m.cmd === 'voz') { const k = 'pemato_bipagem_' + m.cmd; LS.setItem(k, ligado(k) ? '0' : '1'); estadoCamera(); }
  }
  function abrirCamera() {
    if (!total()) return;
    if (!nativo()) { mostrar('soPacotes'); return; }
    global.RadianLeituraNativa = daCamera;
    global.Android.abrirScannerNativo(false);
  }
  /* o app original chama iniciarScanner() depois de ler um PDF (e ao restaurar a rota): só leva à conferência, nunca abre a câmera sozinho */
  global.RadianScannerNativo = { disponivel: () => true, abrir: () => { if (pdfPendente) { pdfPendente = false; LS.setItem('so_rota_nome', nomePdf); setTimeout(conferir, 650); } }, resultado: t => global.Android && global.Android.scannerResultado(t), fechar: () => global.Android && global.Android.fecharScannerNativo() };

  /* ---------- telas ---------- */
  function paradas() {
    return Object.keys(global.mapaRotas || {}).map((k, i) => ({ n: i + 1, nome: (global.nomeExibicao && global.nomeExibicao[k]) || k, pacotes: global.mapaRotas[k] || [] }));
  }
  function desenhar() {
    const t = total(), l = lidos();
    $('soRotaCartao').style.display = t ? 'block' : 'none';
    $('soRotaNome').textContent = rotaNome(); $('soRotaConta').textContent = `${l} de ${t} pacotes bipados`;
    $('soRotaBarra').style.width = t ? `${Math.round(l / t * 100)}%` : '0';
    if (pagina !== 'soPacotes') return;
    const lista = $('soLista'); lista.textContent = '';
    for (const p of paradas()) {
      const feitos = p.pacotes.filter(c => global.pacotesBipados && global.pacotesBipados.has(c)).length;
      const linha = doc.createElement('div'); linha.className = 'so-linha';
      const n = doc.createElement('b'); n.textContent = 'P' + p.n;
      const meio = doc.createElement('span'); meio.textContent = p.nome; const s = doc.createElement('small'); s.textContent = `${feitos} de ${p.pacotes.length} bipado(s)${p.pacotes.length > 1 ? ' · mais de um pacote' : ''}`; meio.appendChild(s);
      const ok = doc.createElement('em'); ok.textContent = feitos === p.pacotes.length ? '✓' : ''; ok.style.cssText = 'color:#34d17a;font-style:normal;font-size:1.3rem';
      linha.append(n, meio, ok); lista.appendChild(linha);
    }
  }
  function mostrar(id) {
    pagina = id; $('soMenu').style.display = 'none';
    for (const p of doc.querySelectorAll('#soApp .so-pagina')) p.style.display = p.id === id ? 'block' : 'none';
    $('soApp').scrollTop = 0; desenhar();
    if (id === 'soHistorico') global.PacoteEMatoBipagemArea?.renderHistorico();
    if (id === 'soAjustes') { const s = $('bipagemSoundToggle'), v = $('bipagemVoiceToggle'); if (s) s.checked = ligado('pemato_bipagem_som'); if (v) v.checked = ligado('pemato_bipagem_voz'); }
  }
  function conferir() {
    const p = paradas(), multiplas = p.filter(x => x.pacotes.length > 1).length;
    $('soConfNome').textContent = rotaNome(); $('soConfPacotes').textContent = total();
    $('soConfParadas').textContent = `pacotes em ${p.length} parada(s)` + (multiplas ? ` · ${multiplas} com mais de um pacote` : '');
    mostrar('soConferir');
  }
  function falha(msg) { $('soErroTexto').textContent = msg; mostrar('soErro'); }

  async function importarPlanilha(file) {
    $('soImportarSub').textContent = 'Lendo o arquivo...';
    try {
      const res = await global.PacoteEMatoImportacaoXLSX.lerArquivo(file);
      if (!res.paradas || !res.paradas.length) throw new Error('Não encontrei entregas nessa planilha.');
      const Store = global.PacoteEMatoRotaStore, nome = file.name.replace(/\.(xlsx|xls|csv)$/i, '');
      await Store.salvarRota(Store.criarRota({ nome, origem: 'xlsx', status: 'planejamento', paradas: res.paradas, ordem: res.paradas.map(p => p.id), arquivoOrigem: file.name, perfilImportacao: res.perfil || 'generico' }), { ativa: true });
      const r = await global.PacoteEMatoBipagemBridge.prepararRotaAtivaParaBipagem({ iniciarScanner: false });
      if (!r.ok) throw new Error(r.reason === 'pacotes_duplicados' ? 'A planilha tem o mesmo código de pacote em endereços diferentes.' : 'Essa planilha não tem a coluna com o código dos pacotes.');
      LS.setItem('so_rota_nome', file.name); $('soAviso').style.display = 'none'; conferir();
    } catch (e) { console.error('so-bipagem', e); falha((e && e.message) || 'Não consegui ler essa planilha.'); }
    finally { $('soImportarSub').textContent = 'Planilha (Excel, CSV) ou PDF da rota'; }
  }
  /* PDF que falhou, ou sem código de pacote, cai na mesma tela de erro (com ajuda no WhatsApp) */
  function vigiarPdf() {
    const t = setInterval(() => {
      const tela = $('pdfLoadingScreen'); if (!pdfPendente) { clearInterval(t); return; }
      if (tela.classList.contains('error')) { clearInterval(t); pdfPendente = false; global.voltarUploadAposErroPdf && global.voltarUploadAposErroPdf(); falha('Não consegui ler esse PDF. Confira se é o PDF da rota, com o código dos pacotes.'); }
      else if (!tela.classList.contains('active')) { clearInterval(t); setTimeout(() => { if (pdfPendente) { pdfPendente = false; falha('Esse PDF não tem o código dos pacotes, então não dá para bipar.'); } }, 1500); }
    }, 400);
  }
  function importar(file) {
    if (/\.pdf$/i.test(file.name)) { // leitor de PDF original do app (com a tela de andamento e de erro dele)
      pdfPendente = true; nomePdf = file.name; $('soAviso').style.display = 'none';
      const dt = new DataTransfer(); dt.items.add(file); const i = $('pdfInput'); i.files = dt.files; i.dispatchEvent(new Event('change'));
      vigiarPdf();
    } else importarPlanilha(file);
  }

  function montar() {
    if ($('soApp')) return;
    const voltar = '<button type="button" class="so-botao so-fraco" data-so="soInicio">Voltar ao início</button>';
    const app = doc.createElement('div'); app.id = 'soApp';
    app.innerHTML = `<div class="so-topo"><button type="button" class="so-ico" id="soAbreMenu" aria-label="Menu">☰</button><span class="so-marca">RADIAN</span></div>
      <main class="so-pagina" id="soInicio">
        <h1>Bipagem rápida,<br>seu corre mais rápido.</h1>
        <button type="button" class="so-importar" id="soImportar"><b>Importar rota</b><span id="soImportarSub">Planilha (Excel, CSV) ou PDF da rota</span></button>
        <input type="file" id="soArquivo" hidden accept=".xlsx,.xls,.csv,.pdf">
        <button type="button" class="so-cartao" id="soRotaCartao" style="display:none"><small>Rota carregada · toque para bipar</small><b id="soRotaNome"></b><small id="soRotaConta"></small><div class="so-barra"><i id="soRotaBarra"></i></div></button>
      </main>
      <main class="so-pagina" id="soConferir"><p class="so-sub">É essa a sua rota?</p><h2 id="soConfNome"></h2><div class="so-numero" id="soConfPacotes"></div><p class="so-sub" id="soConfParadas"></p>
        <button type="button" class="so-botao" id="soConfirmar">Confirmar e abrir a câmera</button><button type="button" class="so-botao so-fraco" data-so="soOutro">Escolher outro arquivo</button></main>
      <main class="so-pagina" id="soErro"><h1>Esse arquivo não deu certo</h1><p class="so-sub" id="soErroTexto"></p>
        <button type="button" class="so-botao" data-so="soOutro">Escolher outro arquivo</button><button type="button" class="so-botao so-fraco" id="soAjuda">Pedir ajuda no WhatsApp</button>${voltar}</main>
      <main class="so-pagina" id="soPacotes"><h2>Pacotes da rota</h2><input type="text" id="soCodigo" placeholder="Digitar código do pacote" autocapitalize="characters"><div id="soAviso" role="status"></div><div id="soLista"></div><div style="height:16px"></div><button type="button" class="so-botao" id="soCamera">Abrir a câmera</button>${voltar}</main>
      <main class="so-pagina" id="soHistorico">${voltar}</main>
      <main class="so-pagina" id="soAjustes">${voltar}</main>
      <div id="soMenu"><nav><span class="so-marca">RADIAN</span><button type="button" data-so="soInicio">Início</button><button type="button" data-so="soPacotes">Pacotes da rota</button><button type="button" data-so="soHistorico">Histórico</button><button type="button" data-so="soAjustes">Configurações</button><button type="button" data-so="soWhats">Ajuda no WhatsApp</button></nav></div>`;
    doc.body.appendChild(app);
    for (const [de, para] of [['bipagemHistoryView', 'soHistorico'], ['bipagemConfigView', 'soAjustes']]) { const el = $(de); if (el) { el.style.display = ''; $(para).prepend(el); } }
    const ajuda = () => global.abrirSuporteWhatsApp && global.abrirSuporteWhatsApp();
    app.addEventListener('click', e => {
      if (e.target.id === 'soMenu') { $('soMenu').style.display = 'none'; return; }
      const b = e.target.closest('[data-so]'); if (!b) return;
      if (b.dataset.so === 'soOutro') { mostrar('soInicio'); $('soArquivo').click(); } else if (b.dataset.so === 'soWhats') { $('soMenu').style.display = 'none'; ajuda(); } else mostrar(b.dataset.so);
    });
    $('soAbreMenu').onclick = () => { $('soMenu').style.display = 'block'; };
    $('soImportar').onclick = () => $('soArquivo').click();
    $('soArquivo').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importar(f); };
    $('soRotaCartao').onclick = abrirCamera; $('soCamera').onclick = abrirCamera; $('soConfirmar').onclick = () => { mostrar('soInicio'); abrirCamera(); };
    $('soAjuda').onclick = ajuda;
    $('soCodigo').onkeydown = e => { if (e.key === 'Enter' && e.target.value.trim()) { lerCodigo(e.target.value.trim()); e.target.value = ''; } };
    mostrar('soInicio'); telaDeEntrada();
    global.PacoteEMatoBipagemBridge?.prepararRotaAtivaParaBipagem({ iniciarScanner: false }).then(desenhar).catch(() => {});
  }

  /* Tela de entrada: só o nome e os botões. O login de WhatsApp e senha é o mesmo de sempre (#telaBloqueio). */
  function telaDeEntrada() {
    const e = doc.createElement('div'); e.id = 'soEntrar';
    e.innerHTML = `<div style="flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center"><div class="so-marca" style="font-size:2.4rem">RADIAN</div><p class="so-sub" style="margin-top:14px">Bipagem rápida, seu corre mais rápido.</p></div>
      <button type="button" class="so-botao" id="soGoogle">Continuar com Google</button><button type="button" class="so-botao so-fraco" id="soSenha">Entrar com WhatsApp e senha</button><button type="button" class="so-botao so-fraco" id="soTeste">Entrar sem conta (modo teste)</button>`;
    doc.body.appendChild(e);
    let comSenha = false;
    $('soGoogle').onclick = () => global.notificar && global.notificar('O login com Google funciona na versão oficial do app.');
    $('soSenha').onclick = () => { comSenha = true; e.style.display = 'none'; };
    $('soTeste').onclick = () => { LS.setItem('rt_local', '1'); ver(); };
    const ver = () => {
      const tela = $('telaBloqueio');
      if (LS.getItem('rt_local') === '1') { if (tela) tela.style.setProperty('display', 'none', 'important'); e.style.display = 'none'; return; }
      e.style.display = !comSenha && tela && getComputedStyle(tela).display !== 'none' ? 'flex' : 'none';
    };
    ver(); setInterval(ver, 700);
  }
  if (doc.readyState === 'complete') montar(); else global.addEventListener('load', montar, { once: true });
})(window);
