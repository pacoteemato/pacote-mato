/* Radian Bipagem: variante do APK só de bipagem. O layout é o do app original (topo, menu, abas, importar PDF, contadores,
 * câmera, histórico e configurações). Aqui só se esconde o que é rota/mapa, abre direto a bipagem e mantém a tela de entrada.
 * Só entra no APK com RADIAN_SO_BIPAGEM=1. */
(function (global) {
  'use strict';
  const doc = document, $ = id => doc.getElementById(id), LS = global.localStorage;
  const css = doc.createElement('style');
  css.textContent = `
    #moduloRoteirizacao,#moduloInicio,#areaPlanosRenovacao,#rt-fab,.bipagem-close-route,
    #sidebar [data-pemato-nav]:not([data-pemato-nav=bipagem]){display:none!important}
    #moduloBipagem #boxAviso,#activeRouteBipagemCard{display:none!important}
    #soPlanilha{display:block;width:100%;margin-top:10px;padding:14px;border-radius:12px;border:1.5px solid var(--primary,#05803a);background:transparent;color:var(--primary,#05803a);font:800 .95rem system-ui,Roboto,sans-serif}
    #soLogo{display:block;width:84px;height:84px;margin:0 auto 6px;animation:so-gira3d 3.6s cubic-bezier(.2,.8,.2,1) infinite;filter:drop-shadow(0 12px 22px rgba(52,211,153,.55))}
    /* o mesmo movimento 3D da abertura do app (rotate3dBox), repetindo com uma pausa */
    @keyframes so-gira3d{0%{transform:perspective(600px) rotateY(-180deg) scale(.2);opacity:0}33%{transform:perspective(600px) rotateY(30deg) scale(1.15);opacity:1}50%{transform:perspective(600px) rotateY(-10deg) scale(.95)}66%,92%{transform:perspective(600px) rotateY(0) scale(1);opacity:1}100%{transform:perspective(600px) rotateY(180deg) scale(.2);opacity:0}}
    #soEntrar{position:fixed;inset:0;z-index:2147483001;display:none;flex-direction:column;padding:28px 24px;background:#fff;color:#10241a;font:16px/1.45 system-ui,Roboto,sans-serif}
    #soEntrar *{box-sizing:border-box}#soEntrar button{margin:0;text-transform:none;cursor:pointer;font-family:inherit}
    .so-marca{font-weight:900;letter-spacing:.24em;color:#05803a}.so-sub{margin:0 0 20px;color:#5c6f64}
    .so-botao{display:block;width:100%;padding:17px;border:0;border-radius:14px;background:#05803a;color:#fff;font-weight:800;font-size:1rem;box-shadow:0 6px 16px rgba(5,128,58,.22)}
    .so-botao.so-fraco{background:#fff;color:#05803a;border:1.5px solid #bfe0cd;box-shadow:none;margin-top:12px!important}`;
  doc.head.appendChild(css);

  /* o app abre em "Minha rota" (mapa): nesta variante, qualquer ida para lá volta para a Bipagem */
  function soBipagem() {
    if (doc.body.dataset.pematoModule !== 'bipagem') global.PacoteEMatoAppShell?.abrirModulo?.('bipagem');
  }
  /* Importar planilha: leitor de planilha e ponte para a bipagem do próprio app. */
  async function importarPlanilha(file) {
    const botao = $('soPlanilha'); botao.textContent = 'Lendo a planilha...';
    try {
      const res = await global.PacoteEMatoImportacaoXLSX.lerArquivo(file);
      const Store = global.PacoteEMatoRotaStore, nome = file.name.replace(/\.(xlsx|xls|csv)$/i, '');
      await Store.salvarRota(Store.criarRota({ nome, origem: 'xlsx', status: 'planejamento', paradas: res.paradas, ordem: res.paradas.map(p => p.id), arquivoOrigem: file.name, perfilImportacao: res.perfil || 'generico' }), { ativa: true });
      const r = await global.PacoteEMatoBipagemBridge.prepararRotaAtivaParaBipagem();
      if (!r.ok) throw new Error(r.reason === 'pacotes_duplicados' ? 'A planilha tem o mesmo código de pacote em endereços diferentes.' : 'Essa planilha não tem a coluna com o código dos pacotes.');
      const semCodigo = res.paradas.filter(p => !p.pacotes.length).length;
      global.notificar && global.notificar(semCodigo ? `Planilha carregada. ${semCodigo} linha(s) sem código de pacote ficaram de fora.` : 'Planilha carregada.');
    } catch (e) { console.error('so-bipagem', e); global.notificar && global.notificar((e && e.message) || 'Não consegui ler essa planilha.'); }
    finally { botao.textContent = 'Importar planilha'; }
  }

  function montar() {
    if ($('soLogo')) return;
    const logo = doc.createElement('img'); logo.id = 'soLogo'; logo.src = 'assets/brand/radian-mark-green.png'; logo.alt = 'Radian';
    $('elMetricsBoard').before(logo);
    const botao = doc.createElement('button'); botao.type = 'button'; botao.id = 'soPlanilha'; botao.textContent = 'Importar planilha';
    const arquivo = doc.createElement('input'); arquivo.type = 'file'; arquivo.accept = '.xlsx,.xls,.csv'; arquivo.hidden = true; arquivo.id = 'soArquivo';
    $('elSecaoUpload').append(botao, arquivo);
    botao.onclick = () => { arquivo.value = ''; arquivo.click(); };
    arquivo.onchange = () => { if (arquivo.files[0]) importarPlanilha(arquivo.files[0]); };
    doc.addEventListener('click', e => { if (e.target.closest && e.target.closest('.sidebar-signout')) LS.removeItem('rt_local'); }, true);
    new MutationObserver(soBipagem).observe(doc.body, { attributes: true, attributeFilter: ['data-pemato-module'] });
    soBipagem(); setTimeout(soBipagem, 1500);
    telaDeEntrada();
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
