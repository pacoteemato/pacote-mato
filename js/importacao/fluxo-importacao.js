(function iniciarFluxoImportacao(global) {
  'use strict';

  const $ = id => document.getElementById(id);

  function garantir() {
    if ($('routeImportFlow')) return;
    const wrap = document.createElement('div');
    wrap.id = 'routeImportFlow';
    wrap.className = 'route-import-flow route-import-flow--light';
    wrap.innerHTML = `
      <div class="route-import-flow-shell route-import-flow-shell--light">
        <section id="routeImportFlowLoading" class="route-import-loading" role="status" aria-live="polite">
          <div class="route-import-loading-card">
            <div class="route-import-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 16.5h7M9 9.5h3"/></svg>
            </div>
            <div class="route-import-kicker">Importando planilha</div>
            <h2 id="routeImportFlowTitle">Preparando sua rota</h2>
            <p id="routeImportFlowFile" class="route-import-file"></p>
            <ol class="route-import-steps" id="routeImportFlowSteps">
              <li data-passo="1"><i></i><span>Lendo o arquivo</span></li>
              <li data-passo="2"><i></i><span>Reconhecendo endereços e pacotes</span></li>
              <li data-passo="3"><i></i><span>Montando as paradas no mapa</span></li>
            </ol>
            <p id="routeImportFlowStage" class="route-import-stage">Lendo o arquivo e identificando as paradas.</p>
          </div>
        </section>
        <section id="routeImportFlowError" class="route-import-error" role="alert">
          <div class="route-import-error-card">
            <div class="route-import-icon route-import-icon--erro" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M12 4 2.5 20h19zM12 10v5M12 17.6v.1"/></svg>
            </div>
            <div class="route-import-kicker route-import-kicker--erro">Não foi possível importar</div>
            <h2>A planilha não foi carregada</h2>
            <p id="routeImportFlowErrorFile" class="route-import-file"></p>
            <p id="routeImportFlowErrorText" class="route-import-error-text"></p>
            <div class="route-import-tips">
              <strong>Confira na planilha</strong>
              <ul>
                <li>O arquivo é <b>.xlsx</b>, <b>.xls</b> ou <b>.csv</b>.</li>
                <li>A <b>primeira linha</b> tem os títulos das colunas (Endereço, Bairro, Pacote…).</li>
                <li>Existe uma coluna com o <b>endereço</b> de cada entrega.</li>
              </ul>
            </div>
            <div class="route-import-error-actions">
              <button id="routeImportErrorRetry" class="pemato-primary" type="button">Escolher outra planilha</button>
              <button id="routeImportErrorClose" class="pemato-secondary" type="button">Voltar</button>
            </div>
          </div>
        </section>
      </div>`;
    document.body.appendChild(wrap);
    $('routeImportErrorRetry')?.addEventListener('click', () => global.dispatchEvent(new CustomEvent('pemato:import:tentar-outro')));
    $('routeImportErrorClose')?.addEventListener('click', fechar);
  }

  function tela(nome) {
    const loading = $('routeImportFlowLoading');
    const error = $('routeImportFlowError');
    if (loading) loading.style.display = nome === 'loading' ? 'grid' : 'none';
    if (error) error.style.display = nome === 'error' ? 'grid' : 'none';
  }

  function iniciar(nomeArquivo, mensagem) {
    garantir();
    $('routeImportFlow')?.classList.add('is-open');
    tela('loading');
    if ($('routeImportFlowFile')) $('routeImportFlowFile').textContent = nomeArquivo || '';
    atualizarEtapa(mensagem || 'Lendo o arquivo e identificando as paradas.');
  }

  // Qual dos 3 passos está ativo, a partir do texto da etapa informado pela importação.
  function marcarPasso(msg) {
    const t = String(msg || '').toLowerCase();
    let ativo = 1;
    if (/reconhec|convert|endere|pacote/.test(t)) ativo = 2;
    if (/finaliz|mapa|prepar/.test(t)) ativo = 3;
    document.querySelectorAll('#routeImportFlowSteps li').forEach(li => {
      const n = Number(li.dataset.passo);
      li.classList.toggle('is-done', n < ativo);
      li.classList.toggle('is-active', n === ativo);
    });
  }

  function atualizarEtapa(msg, titulo) {
    garantir();
    marcarPasso(msg);
    if (titulo && $('routeImportFlowTitle')) $('routeImportFlowTitle').textContent = titulo;
    if ($('routeImportFlowStage')) $('routeImportFlowStage').textContent = String(msg || 'Processando...');
  }

  function mostrarConferencia() {
    // Compatibilidade com versões anteriores: a conferência pesada foi removida.
    fechar();
    global.dispatchEvent(new CustomEvent('pemato:import:confirmar'));
  }

  function mostrarErro(msg, nomeArquivo) {
    garantir();
    $('routeImportFlow')?.classList.add('is-open');
    tela('error');
    if ($('routeImportFlowErrorText')) $('routeImportFlowErrorText').textContent = String(msg || 'Falha desconhecida.');
    if (nomeArquivo && $('routeImportFlowErrorFile')) $('routeImportFlowErrorFile').textContent = nomeArquivo;
  }

  function fechar() {
    garantir();
    $('routeImportFlow')?.classList.remove('is-open');
  }

  global.PacoteEMatoFluxoImportacao = Object.freeze({
    iniciar,
    atualizarEtapa,
    mostrarConferencia,
    mostrarErro,
    fechar,
    atualizar: () => {}
  });
})(window);
