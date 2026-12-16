/* Radian Bipagem: variante do APK com DUAS telas: "início" (importar) e "câmera" (leitor nativo, só com Voltar).
 * Sem rota, mapa, otimização nem Pix. Só entra no APK quando o build usa RADIAN_SO_BIPAGEM=1; o site e o app completo não mudam. */
(function (global) {
  'use strict';
  const doc = document, $ = id => doc.getElementById(id);
  const css = doc.createElement('style');
  css.textContent = `
    body>*:not(#soApp):not(#telaBloqueio):not(#toastNotificacao):not(#rt-entrar-local):not(script):not(style):not([class*="fluxo"]):not([id*="Fluxo"]){display:none!important}
    #areaPlanosRenovacao{display:none!important}
    #soApp{position:fixed;inset:0;z-index:100;overflow:auto;background:#fff;color:#16181a;font:16px/1.45 system-ui,Roboto,sans-serif}
    #soApp header{display:flex;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid #e7e9ec}
    #soApp header img{width:28px;height:28px;border-radius:6px}
    #soApp header b{font-size:1rem;letter-spacing:.08em}
    #soApp .so-pagina{max-width:520px;margin:0 auto;padding:24px 20px 120px}
    #soApp h1{font-family:system-ui,Roboto,sans-serif!important;letter-spacing:0!important;font-size:1.5rem;font-weight:700;margin:0 0 4px;color:#16181a}
    #soApp .so-sub{margin:0 0 24px;color:#5f666d}
    #soApp .so-linha{margin:0!important;border-radius:0!important;box-shadow:none!important;display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;padding:18px 0;border:0;border-bottom:1px solid #e7e9ec;background:none;color:#16181a;text-align:left;font:inherit;font-weight:600}
    #soApp .so-linha small{display:block;font-weight:400;color:#5f666d}
    #soApp .so-linha i{font-style:normal;color:#9aa1a8;font-size:1.3rem}
    #soApp .so-rodape{position:fixed;left:0;right:0;bottom:0;padding:12px 20px 16px;background:#fff;border-top:1px solid #e7e9ec}
    #soApp .so-principal{display:block;width:100%;max-width:480px;margin:0 auto;padding:16px;border:0;border-radius:10px;background:#12703c;color:#fff;font:600 1rem system-ui,Roboto,sans-serif}
    #soApp input[type=text]{width:100%;box-sizing:border-box;padding:14px;margin-top:20px;border:1px solid #cfd4d9;border-radius:10px;font:inherit;background:#fff;color:#16181a}
    #soResultado{display:none;margin-top:12px;padding:16px;border:1px solid #e7e9ec;border-radius:10px}
    #soResultado b{display:block;font-size:2.2rem;line-height:1.1;color:#12703c}
    #soResultado.erro b{color:#b42318;font-size:1.4rem}
    #soErro{display:none;margin:12px 0 0;color:#b42318;font-weight:600}
    #soApp .so-voltar{border:0;background:none;color:#12703c;font:600 1rem system-ui,Roboto,sans-serif;padding:4px 0}
    #soApp .so-outra{display:none}
    #soApp .so-outra *{color:#16181a}`;
  doc.head.appendChild(css);

  const nativo = () => !!(global.Android && global.Android.scannerNativoDisponivel && global.Android.scannerNativoDisponivel());
  const carregados = () => (global.todosPacotes && global.todosPacotes.size) || 0;
  const txt = id => (($(id) && $(id).textContent) || '').trim();

  /* Lê o que o app acabou de decidir sobre o código (o cartão original fica escondido) e mostra na câmera e no início. */
  function lerCodigo(codigo) {
    if (typeof global.processarCodigo !== 'function') return;
    global.processarCodigo(codigo);
    const card = $('cardResult'); if (!card || card.style.display === 'none') return;
    const erro = card.classList.contains('error-state');
    const titulo = txt('resStop'), detalhe = [txt('resEndereco'), txt('resPacote')].filter(Boolean).join('\n');
    const faltam = carregados() - ((global.pacotesBipados && global.pacotesBipados.size) || 0);
    const rodape = detalhe + (faltam >= 0 ? `\nFaltam ${faltam} de ${carregados()}` : '');
    const caixa = $('soResultado'); caixa.style.display = 'block'; caixa.classList.toggle('erro', erro);
    caixa.querySelector('b').textContent = titulo; caixa.querySelector('span').textContent = rodape; caixa.querySelector('span').style.whiteSpace = 'pre-line';
    if (nativo()) { if (global.Android.scannerResultado) global.Android.scannerResultado(erro ? 'erro' : 'ok'); if (global.Android.scannerMostrar) global.Android.scannerMostrar(titulo, rodape, erro ? 'erro' : 'ok'); }
  }
  function abrirCamera() {
    if (!carregados()) return;
    if (!nativo()) { global.notificar && global.notificar('A câmera abre só no aplicativo instalado. Digite o código.'); return; }
    global.RadianLeituraNativa = j => { try { lerCodigo(JSON.parse(j).texto); } catch (e) { console.warn(e); } };
    global.Android.abrirScannerNativo(false);
  }
  /* o app original chama iniciarScanner() depois de ler um PDF: usa a mesma câmera */
  global.RadianScannerNativo = { disponivel: nativo, abrir: () => abrirCamera(), resultado: t => global.Android.scannerResultado(t), fechar: () => global.Android.fecharScannerNativo() };

  const erroTela = t => { const e = $('soErro'); e.textContent = t || ''; e.style.display = t ? 'block' : 'none'; };
  function atualizar() { const tem = carregados() > 0; $('soRodape').style.display = tem && pagina === 'soInicio' ? 'block' : 'none'; $('soManual').style.display = tem ? 'block' : 'none'; }
  let pagina = 'soInicio';
  function mostrar(id) { pagina = id; for (const p of doc.querySelectorAll('#soApp .so-pagina')) p.style.display = p.id === id ? 'block' : 'none'; atualizar(); }

  async function carregarRota() {
    const r = await global.PacoteEMatoBipagemBridge.prepararRotaAtivaParaBipagem({ iniciarScanner: false });
    if (!r.ok && r.reason !== 'sem_rota') erroTela(r.reason === 'sem_pacotes' ? 'Essa planilha não tem a coluna com o código dos pacotes.' : 'A planilha tem o mesmo código de pacote em endereços diferentes.');
    atualizar(); return r.ok;
  }
  async function importar(file) {
    erroTela(''); $('soPlanilhaInfo').textContent = 'Lendo...';
    try {
      const res = await global.PacoteEMatoImportacaoXLSX.lerArquivo(file);
      if (!res.paradas || !res.paradas.length) throw new Error('Não encontrei entregas nessa planilha.');
      const Store = global.PacoteEMatoRotaStore;
      await Store.salvarRota(Store.criarRota({ nome: file.name.replace(/\.(xlsx|xls|csv)$/i, ''), origem: 'xlsx', status: 'planejamento', paradas: res.paradas, ordem: res.paradas.map(p => p.id), arquivoOrigem: file.name, perfilImportacao: res.perfil || 'generico' }), { ativa: true });
      $('soResultado').style.display = 'none';
      if (await carregarRota()) abrirCamera();
    } catch (e) { console.error('so-bipagem', e); erroTela((e && e.message) || 'Não consegui ler essa planilha.'); }
    finally { $('soPlanilhaInfo').textContent = 'Excel ou CSV'; }
  }

  function montar() {
    if ($('soApp')) return;
    const app = doc.createElement('div'); app.id = 'soApp';
    app.innerHTML = `<header><img src="icon-192.png" alt=""><b>RADIAN</b></header>
      <main class="so-pagina" id="soInicio">
        <h1>Conferência de pacotes</h1><p class="so-sub">Importe a rota para começar a bipar.</p>
        <button type="button" class="so-linha" id="soImportar"><span>Importar planilha<small id="soPlanilhaInfo">Excel ou CSV</small></span><i>›</i></button>
        <button type="button" class="so-linha" id="soPdf"><span>Importar PDF<small>Folha da rota</small></span><i>›</i></button>
        <button type="button" class="so-linha" data-so="soHistorico"><span>Histórico</span><i>›</i></button>
        <button type="button" class="so-linha" data-so="soAjustes"><span>Configurações</span><i>›</i></button>
        <input type="file" id="soArquivo" hidden accept=".xlsx,.xls,.csv">
        <div id="soErro" role="alert"></div>
        <div id="soManual" style="display:none"><input type="text" id="soCodigo" placeholder="Digitar código do pacote" autocapitalize="characters"></div>
        <div id="soResultado" role="status"><b></b><span></span></div>
      </main>
      <main class="so-pagina so-outra" id="soHistorico"><button type="button" class="so-voltar" data-so="soInicio">‹ Voltar</button></main>
      <main class="so-pagina so-outra" id="soAjustes"><button type="button" class="so-voltar" data-so="soInicio">‹ Voltar</button></main>
      <div class="so-rodape" id="soRodape" style="display:none"><button type="button" class="so-principal" id="soCamera">Abrir câmera</button></div>`;
    doc.body.appendChild(app);
    /* histórico e ajustes são os mesmos do app, só mudam de lugar */
    for (const [de, para] of [['bipagemHistoryView', 'soHistorico'], ['bipagemConfigView', 'soAjustes']]) { const el = $(de); if (el) { el.style.display = ''; $(para).appendChild(el); } }
    app.addEventListener('click', e => { const b = e.target.closest('[data-so]'); if (!b) return; mostrar(b.dataset.so); if (b.dataset.so === 'soHistorico') global.PacoteEMatoBipagemArea?.renderHistorico(); });
    $('soImportar').onclick = () => $('soArquivo').click();
    $('soPdf').onclick = () => $('pdfInput') && $('pdfInput').click();
    $('soArquivo').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importar(f); };
    $('soCamera').onclick = abrirCamera;
    $('soCodigo').onkeydown = e => { if (e.key === 'Enter' && e.target.value.trim()) { lerCodigo(e.target.value.trim()); e.target.value = ''; } };
    $('pdfInput') && $('pdfInput').addEventListener('change', () => { let n = 0; const t = setInterval(() => { atualizar(); if (carregados() || ++n > 120) clearInterval(t); }, 500); });
    mostrar('soInicio');
    /* atalho de teste: a tela de login continua por cima até entrar */
    const tela = $('telaBloqueio'), liberar = () => { const st = doc.createElement('style'); st.textContent = '#telaBloqueio{display:none!important}'; doc.head.appendChild(st); };
    if (localStorage.getItem('rt_local') === '1') liberar();
    else if (tela) { const x = doc.createElement('button'); x.id = 'rt-entrar-local'; x.type = 'button'; x.textContent = 'Entrar sem conta (modo teste)'; x.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483002;padding:14px;border-radius:10px;border:1px solid #12703c;background:#fff;color:#12703c;font:600 15px system-ui';
      x.onclick = () => { localStorage.setItem('rt_local', '1'); liberar(); x.remove(); carregarRota(); }; doc.body.appendChild(x); }
    carregarRota().catch(() => {});
  }
  if (doc.readyState === 'complete') montar(); else global.addEventListener('load', montar, { once: true });
})(window);
