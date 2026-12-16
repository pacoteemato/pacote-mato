/* Radian Bipagem: variante do APK só de bipagem. A bipagem (câmera, contadores, resultado, histórico e configurações) é a
 * tela original do app (#moduloBipagem). Aqui só ficam: entrar, importar PDF, conferir a rota, erro e o menu lateral.
 * Só entra no APK com RADIAN_SO_BIPAGEM=1. */
(function (global) {
  'use strict';
  const doc = document, $ = id => doc.getElementById(id), LS = global.localStorage;
  const css = doc.createElement('style');
  css.textContent = `
    body>*:not(#soApp):not(#soEntrar):not(#moduloBipagem):not(#telaBloqueio):not(#toastNotificacao):not(#pdfLoadingScreen):not(script):not(style){display:none!important}
    body{display:block!important;background:#f4f8f5!important;padding:0!important}
    #areaPlanosRenovacao{display:none!important}
    #pdfLoadingScreen{z-index:200000!important}
    #moduloBipagem{display:none!important;margin:0 auto!important;padding-top:4px!important}
    body[data-so=camera] #moduloBipagem,body[data-so=historico] #moduloBipagem,body[data-so=config] #moduloBipagem{display:block!important}
    #moduloBipagem>.bipagem-area-head,#moduloBipagem>.bipagem-tabs,#moduloBipagem .toolbar-rota-ativa,#moduloBipagem .hero-banner,#elSecaoUpload,#cardRetomarRota,#resumoRotaHome,#btnVerParadasModal{display:none!important}
    #soApp{font:16px/1.45 system-ui,Roboto,sans-serif;color:#10241a;max-width:520px;margin:0 auto}
    #soApp *,#soEntrar *{box-sizing:border-box;letter-spacing:normal}
    #soApp button,#soEntrar button{margin:0;text-transform:none;cursor:pointer;font-family:inherit}
    .so-topo{display:flex;align-items:center;gap:14px;padding:14px 18px}
    .so-ico{border:0;background:none;color:#05803a;font-size:1.7rem;padding:0 4px}
    .so-marca{font-weight:900;letter-spacing:.24em!important;color:#05803a}
    .so-pagina{display:none;padding:4px 18px 28px}
    .so-pagina h1,#soEntrar h1{margin:10px 0 6px;font-size:1.7rem;line-height:1.2;color:#10241a!important;background:none!important;-webkit-text-fill-color:#10241a}
    .so-sub{margin:0 0 20px;color:#5c6f64}
    .so-botao{display:block;width:100%;padding:17px;border:0;border-radius:14px;background:#05803a;color:#fff;font-weight:800;font-size:1rem;box-shadow:0 6px 16px rgba(5,128,58,.22)}
    .so-botao.so-fraco{background:#fff;color:#05803a;border:1.5px solid #bfe0cd;box-shadow:none;margin-top:12px!important}
    .so-pdf{display:block;width:100%;padding:38px 20px;border:2px dashed #05803a;border-radius:20px;background:#fff;color:#05803a;text-align:center}
    .so-pdf i{display:inline-block;font-style:normal;font-weight:900;font-size:.95rem;background:#05803a;color:#fff;border-radius:10px;padding:16px 12px;margin-bottom:14px}
    .so-pdf b{display:block;font-size:1.25rem}.so-pdf span{display:block;color:#5c6f64;font-size:.9rem;margin-top:4px}
    .so-cartao{display:block;width:100%;margin-top:16px!important;padding:18px;border:1px solid #d9e9df;border-radius:18px;background:#fff;color:#10241a;text-align:left;box-shadow:0 4px 14px rgba(16,36,26,.06)}
    .so-cartao small{display:block;color:#5c6f64}.so-cartao b{display:block;margin:3px 0 0;word-break:break-word}
    .so-grade{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0 20px}
    .so-grade div{background:#fff;border:1px solid #d9e9df;border-radius:16px;padding:16px 8px;text-align:center}
    .so-grade strong{display:block;font-size:2.4rem;line-height:1.1;color:#05803a}.so-grade span{color:#5c6f64;font-size:.85rem}
    .so-grade .so-larga{grid-column:1/-1;padding:22px}
    #soMenu{position:fixed;inset:0;z-index:12000;display:none;background:rgba(10,30,18,.45)}
    #soMenu nav{width:78%;max-width:300px;height:100%;background:#fff;padding:26px 10px}
    #soMenu .so-marca{display:block;padding:0 14px 16px}
    #soMenu button{display:block;width:100%;padding:16px 14px;border:0;border-bottom:1px solid #edf4ef;background:none;color:#10241a;text-align:left;font-size:1rem;font-weight:700}
    #moduloBipagem #boxAviso{display:none!important}
    #activeRouteBipagemCard{display:none!important}
    /* a câmera ocupa o que sobrar da tela, sem vão branco embaixo do campo de digitar */
    body[data-so=camera]{display:flex!important;flex-direction:column;min-height:100vh;min-height:100dvh}
    body[data-so=camera] #soApp{width:100%}
    body[data-so=camera] #moduloBipagem,body[data-so=camera] #bipagemScannerView,body[data-so=camera] #areaExecucao{display:flex!important;flex-direction:column;flex:1 0 auto;width:100%}
    body[data-so=camera] #moduloBipagem{padding-bottom:8px!important;margin-bottom:0!important}
    body[data-so=camera] #elCameraViewport{flex:1 0 260px;display:flex;flex-direction:column;justify-content:center;aspect-ratio:auto!important;max-height:none!important;margin-bottom:8px!important}
    #elCameraViewport #reader{width:100%}
    #inputManual{margin-bottom:0!important}
    #soLogo{display:block;width:84px;height:84px;margin:0 auto 6px;animation:so-gira3d 3.6s cubic-bezier(.2,.8,.2,1) infinite;filter:drop-shadow(0 12px 22px rgba(52,211,153,.55))}
    /* o mesmo movimento 3D da abertura do app (rotate3dBox), repetindo com uma pausa */
    @keyframes so-gira3d{0%{transform:perspective(600px) rotateY(-180deg) scale(.2);opacity:0}33%{transform:perspective(600px) rotateY(30deg) scale(1.15);opacity:1}50%{transform:perspective(600px) rotateY(-10deg) scale(.95)}66%,92%{transform:perspective(600px) rotateY(0) scale(1);opacity:1}100%{transform:perspective(600px) rotateY(180deg) scale(.2);opacity:0}}
    #soEntrar{position:fixed;inset:0;z-index:2147483001;display:none;flex-direction:column;padding:28px 24px;background:#fff;font-family:system-ui,Roboto,sans-serif}`;
  doc.head.appendChild(css);

  const total = () => (global.todosPacotes && global.todosPacotes.size) || 0;
  const lidos = () => (global.pacotesBipados && global.pacotesBipados.size) || 0;
  const paradas = () => Object.values(global.mapaRotas || {});
  const rotaNome = () => LS.getItem('so_rota_nome') || 'Rota';
  let pendente = false;

  /* A câmera é a original do app; ela só liga quando a tela de bipagem está aberta (nunca atrás da conferência). */
  const ligarOriginal = global.iniciarScanner;
  global.iniciarScanner = async function () { if (doc.body.dataset.so === 'camera') return ligarOriginal.apply(this, arguments); };

  function ir(estado) {
    const antes = doc.body.dataset.so;
    doc.body.dataset.so = estado; $('soMenu').style.display = 'none';
    for (const p of doc.querySelectorAll('#soApp .so-pagina')) p.style.display = p.dataset.pagina === estado ? 'block' : 'none';
    if (antes === 'camera' && estado !== 'camera') global.finalizarCameraHardware && global.finalizarCameraHardware();
    if (estado === 'inicio') {
      $('soContinuar').style.display = total() ? 'block' : 'none';
      $('soContNome').textContent = rotaNome(); $('soContConta').textContent = `${lidos()} de ${total()} pacotes bipados · ${paradas().length} paradas`;
    }
    if (estado === 'camera' || estado === 'historico' || estado === 'config') global.PacoteEMatoBipagemArea?.abrir(estado === 'camera' ? 'scanner' : estado);
    global.scrollTo(0, 0);
  }
  function bipar() { if (!total()) return ir('inicio'); ir('camera'); $('areaExecucao').style.display = 'block'; global.atualizarStats && global.atualizarStats(); global.iniciarScanner(); }
  function conferir() {
    $('soConfNome').textContent = rotaNome(); $('soConfPacotes').textContent = total();
    ir('conferir');
  }
  function falha(msg) { $('soErroTexto').textContent = msg; ir('erro'); }

  /* acompanha a leitura de PDF original (ela tem a própria tela de andamento) */
  function vigiarPdf(nome) {
    pendente = true; ir('inicio');
    const t = setInterval(() => {
      const tela = $('pdfLoadingScreen');
      if (tela.classList.contains('error')) { clearInterval(t); pendente = false; global.voltarUploadAposErroPdf && global.voltarUploadAposErroPdf(); falha('Não consegui ler esse PDF. Confira se é o PDF da sua rota, com o código dos pacotes.'); }
      else if (!tela.classList.contains('active')) {
        clearInterval(t);
        setTimeout(() => { pendente = false; if (!total()) return falha('Esse PDF não tem o código dos pacotes, então não dá para bipar.'); LS.setItem('so_rota_nome', nome.replace(/\.pdf$/i, '')); conferir(); }, 400);
      }
    }, 300);
  }

  /* Importar planilha: o mesmo leitor de planilha e a mesma ponte para a bipagem que o app já usa. */
  async function importarPlanilha(file) {
    const botao = $('soPlanilha'); botao.textContent = 'Lendo a planilha...';
    try {
      const res = await global.PacoteEMatoImportacaoXLSX.lerArquivo(file);
      if (!res.paradas || !res.paradas.length) throw new Error('Não encontrei entregas nessa planilha.');
      const Store = global.PacoteEMatoRotaStore, nome = file.name.replace(/\.(xlsx|xls|csv)$/i, '');
      await Store.salvarRota(Store.criarRota({ nome, origem: 'xlsx', status: 'planejamento', paradas: res.paradas, ordem: res.paradas.map(p => p.id), arquivoOrigem: file.name, perfilImportacao: res.perfil || 'generico' }), { ativa: true });
      const r = await global.PacoteEMatoBipagemBridge.prepararRotaAtivaParaBipagem({ iniciarScanner: false });
      if (!r.ok) throw new Error(r.reason === 'pacotes_duplicados' ? 'A planilha tem o mesmo código de pacote em endereços diferentes.' : 'Essa planilha não tem a coluna com o código dos pacotes.');
      LS.setItem('so_rota_nome', nome); conferir();
    } catch (e) { console.error('so-bipagem', e); falha((e && e.message) || 'Não consegui ler essa planilha.'); }
    finally { botao.textContent = 'Importar planilha'; }
  }

  function montar() {
    if ($('soApp')) return;
    const app = doc.createElement('div'); app.id = 'soApp';
    app.innerHTML = `<div class="so-topo"><button type="button" class="so-ico" id="soAbreMenu" aria-label="Menu">☰</button><span class="so-marca">RADIAN</span></div>
      <main class="so-pagina" data-pagina="inicio"><h1>Importar rota</h1><p class="so-sub">Bipagem rápida, seu corre mais rápido.</p>
        <button type="button" class="so-pdf" id="soPdf"><i>PDF</i><b>Escolher PDF da rota</b><span>Toque e selecione o arquivo</span></button>
        <button type="button" class="so-botao so-fraco" id="soPlanilha">Importar planilha</button>
        <button type="button" class="so-cartao" id="soContinuar" style="display:none"><small>Rota em andamento · toque para continuar</small><b id="soContNome"></b><small id="soContConta"></small></button></main>
      <main class="so-pagina" data-pagina="conferir"><h1>Confira sua rota</h1><p class="so-sub">É essa mesmo?</p>
        <div class="so-cartao" style="margin-top:0!important"><small>Arquivo</small><b id="soConfNome"></b></div>
        <div class="so-grade"><div class="so-larga"><strong id="soConfPacotes"></strong><span>pacotes</span></div></div>
        <button type="button" class="so-botao" id="soConfirmar">Confirmar e bipar</button><button type="button" class="so-botao so-fraco" data-ir="inicio">Trocar o arquivo</button></main>
      <main class="so-pagina" data-pagina="erro"><h1>Esse arquivo não deu certo</h1><p class="so-sub" id="soErroTexto"></p>
        <button type="button" class="so-botao" data-ir="inicio">Escolher outro arquivo</button><button type="button" class="so-botao so-fraco" data-ajuda>Pedir ajuda no WhatsApp</button><button type="button" class="so-botao so-fraco" data-ir="inicio">Voltar</button></main>
      <div id="soMenu"><nav><span class="so-marca">RADIAN</span><button type="button" data-ir="inicio">Importar rota</button><button type="button" data-ir="historico">Histórico</button><button type="button" data-ir="config">Configurações</button><button type="button" data-ajuda>Ajuda no WhatsApp</button><button type="button" id="soSair" style="color:#c0392b">Sair da conta</button></nav></div>`;
    doc.body.insertBefore(app, doc.body.firstChild);
    const escolher = () => { const i = $('pdfInput'); i.value = ''; i.click(); };
    $('pdfInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) vigiarPdf(f.name); });
    $('routingXlsxInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) importarPlanilha(f); });
    const logo = doc.createElement('img'); logo.id = 'soLogo'; logo.src = 'assets/brand/radian-mark-green.png'; logo.alt = 'Radian';
    $('elMetricsBoard').before(logo);
    app.addEventListener('click', e => {
      if (e.target.id === 'soMenu') { $('soMenu').style.display = 'none'; return; }
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'soAbreMenu') $('soMenu').style.display = 'block';
      else if (b.id === 'soPdf') escolher();
      else if (b.id === 'soPlanilha') { const i = $('routingXlsxInput'); i.value = ''; i.click(); }
      else if (b.id === 'soContinuar' || b.id === 'soConfirmar') bipar();
      else if (b.hasAttribute('data-ajuda')) { $('soMenu').style.display = 'none'; global.abrirSuporteWhatsApp && global.abrirSuporteWhatsApp(); }
      else if (b.id === 'soSair') { if (!global.confirm('Sair da conta?')) return; ir('inicio'); LS.removeItem('rt_local'); global.sairDoApp && global.sairDoApp(); }
      else if (b.dataset.ir) ir(b.dataset.ir);
    });
    ir('inicio'); telaDeEntrada();
    const restaurar = global.PacoteEMatoBipagemBridge?.prepararRotaAtivaParaBipagem({ iniciarScanner: false });
    restaurar && restaurar.catch(() => {}).then(() => { if (!pendente && doc.body.dataset.so === 'inicio') ir('inicio'); });
  }

  /* Tela de entrada: nome e Google, sem login por número. */
  function telaDeEntrada() {
    const e = doc.createElement('div'); e.id = 'soEntrar';
    e.innerHTML = `<div style="flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center"><div class="so-marca" style="font-size:2.4rem">RADIAN</div><p class="so-sub" style="margin-top:14px">Bipagem rápida, seu corre mais rápido.</p></div>
      <button type="button" class="so-botao" id="soGoogle">Continuar com Google</button><button type="button" class="so-botao so-fraco" id="soTeste">Entrar sem conta (modo teste)</button>`;
    doc.body.appendChild(e);
    $('soGoogle').onclick = () => global.notificar && global.notificar('O login com Google funciona na versão oficial do app.');
    $('soTeste').onclick = () => { LS.setItem('rt_local', '1'); ver(); };
    const ver = () => {
      const tela = $('telaBloqueio');
      if (LS.getItem('rt_local') === '1') { if (tela) tela.style.setProperty('display', 'none', 'important'); e.style.display = 'none'; return; }
      e.style.display = tela && getComputedStyle(tela).display !== 'none' ? 'flex' : 'none';
    };
    ver(); setInterval(ver, 700);
  }
  if (doc.readyState === 'complete') montar(); else global.addEventListener('load', montar, { once: true });
})(window);
