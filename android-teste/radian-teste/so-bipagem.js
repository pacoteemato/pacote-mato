/* Radian Bipagem: variante do APK que mostra SÓ a bipagem (sem rota, mapa, otimização nem Pix). Só entra no APK quando o build
 * é feito com RADIAN_SO_BIPAGEM=1; o site e o app completo não mudam. A roteirização volta numa versão futura. */
(function (global) {
  'use strict';
  const doc = document, $ = id => doc.getElementById(id);
  const css = doc.createElement('style');
  css.textContent = `
    #moduloBipagem{display:block!important;max-width:560px;margin:0 auto;padding:16px 16px 40px!important}
    #moduloInicio,#moduloRoteirizacao,#moduloConfiguracoes,[id^="modulo"]:not(#moduloBipagem),
    .sidebar-nav,[data-pemato-nav],.bipagem-close-route,#modalPix,#modalIndicacao,#cardRetomarRota,#resumoRotaHome,
    #activeRouteBipagemCard,#toolbarRotaAtiva,#rt-fab,#elTopNav,.hero-banner,#areaPlanosRenovacao{display:none!important}
    #soHome{border-radius:22px;padding:22px 18px;margin:0 0 16px;background:linear-gradient(160deg,#0f3d22,#168b45);color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.25);text-align:center}
    #soHome img{width:56px;height:56px}
    #soHome h2{margin:8px 0 4px;font-size:1.35rem;color:#fff!important}
    #soHome p{margin:0 0 16px;font-size:.9rem;color:#fff!important;opacity:.92}
    #soHome button{width:100%;border:0;border-radius:14px;padding:16px;font-size:1.05rem;font-weight:800;cursor:pointer}
    #soImportar{background:#fff;color:#0f3d22}
    #soBipar{background:#ffd84d;color:#1b1b1b;margin-top:10px}
    #soResumo{display:none;margin:14px 0 0;padding:12px;border-radius:12px;background:rgba(255,255,255,.14);font-weight:700}
    #soErro{display:none;margin:14px 0 0;padding:12px;border-radius:12px;background:#fff1f0;color:#9b1c1c;font-weight:700}`;
  doc.head.appendChild(css);

  function montar() {
    const host = $('bipagemScannerView'); if (!host || $('soHome')) return;
    const caixa = doc.createElement('section'); caixa.id = 'soHome';
    caixa.innerHTML = `<img src="icon-192.png" alt=""><h2>Bipagem de pacotes</h2><p>Importe a planilha e bipe: o app mostra o número da parada.</p>
      <button type="button" id="soImportar">Importar planilha</button>
      <input type="file" id="soArquivo" hidden accept=".xlsx,.xls,.csv">
      <div id="soResumo" role="status"></div><div id="soErro" role="alert"></div>
      <button type="button" id="soBipar" style="display:none">Começar a bipar</button>`;
    host.prepend(caixa);
    $('soImportar').onclick = () => $('soArquivo').click();
    $('soArquivo').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importar(f); };
    $('soBipar').onclick = () => global.iniciarScanner && global.iniciarScanner();
    restaurar();
  }

  const texto = (id, t) => { const el = $(id); el.textContent = t || ''; el.style.display = t ? 'block' : 'none'; };
  async function carregarNaBipagem(nome) {
    const r = await global.PacoteEMatoBipagemBridge.prepararRotaAtivaParaBipagem({ iniciarScanner: false });
    if (!r.ok) {
      $('soBipar').style.display = 'none'; texto('soResumo', '');
      if (r.reason !== 'sem_rota') texto('soErro', r.reason === 'sem_pacotes' ? 'Essa planilha não tem a coluna com o código dos pacotes.' : 'A planilha tem códigos de pacote repetidos em endereços diferentes.');
      return;
    }
    const paradas = Object.keys(global.mapaRotas || {}).length, pacotes = (global.todosPacotes || new Set()).size;
    texto('soErro', ''); texto('soResumo', `${nome || r.rota.nome}: ${paradas} paradas · ${pacotes} pacotes`);
    $('soBipar').style.display = 'block';
  }
  async function importar(file) {
    texto('soErro', ''); texto('soResumo', 'Lendo a planilha...');
    try {
      const res = await global.PacoteEMatoImportacaoXLSX.lerArquivo(file);
      if (!res.paradas || !res.paradas.length) throw new Error('Não encontrei paradas nessa planilha.');
      const Store = global.PacoteEMatoRotaStore, nome = file.name.replace(/\.(xlsx|xls|csv)$/i, '');
      const rota = Store.criarRota({ nome, origem: 'xlsx', status: 'planejamento', paradas: res.paradas, ordem: res.paradas.map(p => p.id), arquivoOrigem: file.name, perfilImportacao: res.perfil || 'generico' });
      await Store.salvarRota(rota, { ativa: true });
      await carregarNaBipagem(nome);
    } catch (e) { console.error('so-bipagem', e); texto('soResumo', ''); texto('soErro', (e && e.message) || 'Não consegui ler essa planilha.'); }
  }
  async function restaurar() { try { const r = await global.PacoteEMatoRotaStore.obterRotaAtiva(); if (r && r.status !== 'concluida') await carregarNaBipagem(); } catch (_) {} }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', montar, { once: true }); else montar();
})(window);
