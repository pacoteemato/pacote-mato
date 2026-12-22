(function iniciarBridgeBipagem(global) {
  'use strict';

  let wrapperInstalado = false;
  let rotaBridgeId = null;

  function $(id) { return document.getElementById(id); }

  function notificar(msg) {
    if (typeof global.notificar === 'function') global.notificar(msg);
    else console.log(msg);
  }

  function pacotesDaRota(rota) {
    return (rota?.paradas || []).flatMap(p => Array.isArray(p.pacotes) ? p.pacotes : []);
  }

  function validarPacotesUnicos(rota) {
    const owner = new Map();
    const duplicados = [];
    (rota?.paradas || []).forEach(p => {
      const chave = chaveFisicaBipagem(p); // o mesmo código repetido no mesmo endereço não é erro
      (p.pacotes || []).forEach(codigo => {
        const c = String(codigo || '').trim();
        if (!c) return;
        if (owner.has(c) && owner.get(c) !== chave) duplicados.push(c);
        else owner.set(c, chave);
      });
    });
    return [...new Set(duplicados)];
  }

  // Formas de escrever a mesma coisa: "R. Dr. Sto Amaro" e "Rua Doutor Santo Amaro" são a mesma rua.
  const PALAVRAS = {
    r:'rua', av:'avenida', avn:'avenida', avda:'avenida', tv:'travessa', trav:'travessa', al:'alameda', pc:'praca', pca:'praca',
    rod:'rodovia', est:'estrada', estr:'estrada', lg:'largo', vl:'vila', dr:'doutor', dra:'doutora', prof:'professor', profa:'professora',
    eng:'engenheiro', cel:'coronel', cap:'capitao', ten:'tenente', sgt:'sargento', gen:'general', mal:'marechal', pres:'presidente',
    gov:'governador', sen:'senador', dep:'deputado', ver:'vereador', des:'desembargador', pe:'padre', sto:'santo', sta:'santa',
    cons:'conselheiro', com:'comendador', jd:'jardim'
  };
  const semAcento = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function chaveFisicaBipagem(p) {
    let endereco = semAcento(p?.logradouro || p?.enderecoFonte || p?.enderecoOriginal).replace(/\bn\s*[º°]\.?|\b(no|num|numero)\b\.?(?=\s*\d)|\bn\.(?=\s*\d)|[º°]/g, ' ');
    endereco = endereco.replace(/\b(\d{1,3})\.(\d{3})\b/g, '$1$2'); // "2.130" = 2130 (ponto de milhar)
    // complemento (apartamento, bloco, casa, sala...) sai ANTES de achar o número: "Rua X 2130 Apartamento 18" é o 2130, não o 18
    endereco = endereco.replace(/(^|[\s,;\-])(ap|apt|apto|apartamento|bl|bloco|cs|casa|sl|sala|lj|loja|torre|andar|cobertura|kitnet)\b\.?\s*(n\s*)?[a-z]?\d*[a-z]?\b(\s+[a-z](?=\s*(?:[,;\-]|$)))?/g, '$1 ').replace(/\b(fundos|frente|sobreloja|terreo)\b/g, ' ');
    const aposVirgula = endereco.match(/,\s*(\d+[a-z]?)\b/);
    const bruto = semAcento(p?.numero).replace(/[^a-z0-9]/g, '') || (aposVirgula || [])[1] || (endereco.match(/\s(\d+[a-z]?)\s*(?:$|[,\-])/) || [])[1] || '';
    const numero = bruto.replace(/^0+(?=\d)/, '');
    if (!/\d/.test(numero)) return `parada_${String(p?.id || '')}`; // sem número (S/N) nunca junta
    // o nome da rua é o que vem antes do número do imóvel (e não de um número que faz parte do nome, como "Rua 10, 10")
    let corte = endereco.search(new RegExp(`,\\s*0*${numero}\\b`));
    if (corte < 0) { const todos = [...endereco.matchAll(new RegExp(`\\b0*${numero}\\b`, 'g'))]; corte = todos.length ? todos[todos.length - 1].index : endereco.length; }
    const rua = endereco.slice(0, corte)
      .replace(/\b(ap|apto|apartamento|casa|bloco|sala|loja|suite|fundos|frente)\b.*$/, '')
      .replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
      .filter(t => t && !['da','de','do','das','dos','e'].includes(t))
      .map(t => PALAVRAS[t] || t);
    // nome abreviado no meio ("Joaquim A. de Souza" = "Joaquim Alves de Souza"): no meio do nome vale só a inicial; a 1ª e a última palavra ficam inteiras
    const TIPO = /^(rua|avenida|travessa|alameda|praca|rodovia|estrada|largo|vila|viela|beco|via|jardim)$/;
    const ini = TIPO.test(rua[0] || '') ? 1 : 0, nomeRua = rua.slice(ini);
    const ruaChave = [...rua.slice(0, ini), ...nomeRua.map((t, i) => (i > 0 && i < nomeRua.length - 1 && /^[a-z]/.test(t)) ? t[0] : t)].join(' ');
    const cidade = semAcento(p?.cidade).replace(/[^a-z0-9]+/g, '');
    return ruaChave ? `${ruaChave}_${numero}${cidade ? '_' + cidade : ''}` : `parada_${String(p?.id || '')}`;
  }

  function nomeFisicoBipagem(p) {
    const logradouro = String(p?.logradouro || p?.enderecoFonte || p?.enderecoOriginal || '').trim();
    const numero = String(p?.numero || (logradouro.match(/\b\d+[A-Za-z]?\b/) || [''])[0] || '').trim();
    if (!numero) return logradouro || 'Endereço não informado';
    const pos = logradouro.toLowerCase().indexOf(numero.toLowerCase());
    const rua = pos >= 0 ? logradouro.slice(0, pos).replace(/[\s,;-]+$/,'').trim() : logradouro;
    return [rua, numero].filter(Boolean).join(', ');
  }

  function atualizarCard(rota, mensagem) {
    const card = $('activeRouteBipagemCard');
    if (!card) return;
    if (!rota) {
      card.style.display = 'none';
      delete card.dataset.emUso;
      return;
    }
    card.style.display = 'block';
    if ($('activeRouteBipagemName')) $('activeRouteBipagemName').textContent = rota.nome || 'Rota ativa';
    const pacotes = pacotesDaRota(rota).length;
    const paradasFisicas = new Set((rota.paradas || []).map(chaveFisicaBipagem)).size;
    if ($('activeRouteBipagemMeta')) {
      $('activeRouteBipagemMeta').textContent = mensagem || `${paradasFisicas} paradas físicas · ${pacotes} pacotes · ${rota.rotaOtimizada ? 'otimizada' : 'não otimizada'}`;
    }
  }

  async function prepararRotaAtivaParaBipagem(opcoes) {
    const rota = await global.PacoteEMatoRotaStore?.obterRotaAtiva?.();
    if (!rota || rota.status === 'concluida') {
      atualizarCard(null);
      return { ok: false, reason: 'sem_rota' };
    }

    const pacotes = pacotesDaRota(rota);
    if (!pacotes.length) {
      atualizarCard(rota, 'Esta rota não possui códigos de pacote. Você pode continuar usando a importação PDF da Bipagem.');
      return { ok: false, reason: 'sem_pacotes', rota };
    }

    const duplicados = validarPacotesUnicos(rota);
    if (duplicados.length) {
      atualizarCard(rota, `Existem ${duplicados.length} código(s) repetidos em paradas diferentes. Corrija a rota antes da bipagem.`);
      return { ok: false, reason: 'pacotes_duplicados', rota, duplicados };
    }

    const mapa = {};
    const nomes = {};
    const stops = {};
    const todos = new Set();
    const entregasPorGrupo = {};
    const entregaPorPacote = {};
    const bipados = new Set();
    const byOrder = new Map();
    (rota.ordem || []).forEach((id, i) => byOrder.set(id, i + 1));

    // número da entrega = posição da linha na ordem da rota (igual à "Entrega N" do PDF), só entre as linhas com pacote
    const numeroEntrega = new Map();
    rota.paradas.map((p, index) => ({ p, index })).filter(x => (x.p.pacotes || []).length)
      .sort((a, b) => Number(byOrder.get(a.p.id) || a.index + 1) - Number(byOrder.get(b.p.id) || b.index + 1))
      .forEach((x, i) => numeroEntrega.set(x.p.id, i + 1));
    const grupos = new Map();
    rota.paradas.forEach((p, index) => {
      const lista = Array.isArray(p.pacotes) ? p.pacotes.slice() : [];
      if (!lista.length) return;
      const keyBase = chaveFisicaBipagem(p);
      if (!grupos.has(keyBase)) grupos.set(keyBase, { paradas: [], pacotes: [], itens: [], nome: nomeFisicoBipagem(p), ordem: Infinity });
      const grupo = grupos.get(keyBase);
      grupo.paradas.push(p);
      grupo.pacotes.push(...lista);
      lista.forEach(codigo => grupo.itens.push({ codigo: String(codigo), n: numeroEntrega.get(p.id) }));
      grupo.ordem = Math.min(grupo.ordem, Number(byOrder.get(p.id) || p.ordemOtimizada || p.ordemOriginal || index + 1));
      (p.pacotesBipados || []).forEach(codigo => { if (lista.includes(codigo)) bipados.add(codigo); });
    });
    [...grupos.entries()].sort((a,b)=>a[1].ordem-b[1].ordem).forEach(([keyBase, grupo], idx) => {
      const key = `rotaativa_${keyBase.replace(/[^A-Za-z0-9_-]/g,'_')}`;
      const lista = [...new Set(grupo.pacotes.map(String).filter(Boolean))];
      mapa[key] = lista; nomes[key] = grupo.nome;
      lista.forEach(codigo => { todos.add(codigo); stops[codigo] = idx + 1; });
      entregasPorGrupo[key] = [...new Set(grupo.itens.map(i => i.n))];
      grupo.itens.forEach(i => { entregaPorPacote[i.codigo] = i.n; });
    });

    // o app mostra e fala "Entrega N" a partir destes dois mapas (os mesmos que o PDF preenche)
    try {
      if (typeof entregaOriginalPorPacote === 'object') { Object.keys(entregaOriginalPorPacote).forEach(k => delete entregaOriginalPorPacote[k]); Object.assign(entregaOriginalPorPacote, entregaPorPacote); }
      if (typeof entregasOriginaisPorEndereco === 'object') { Object.keys(entregasOriginaisPorEndereco).forEach(k => delete entregasOriginaisPorEndereco[k]); Object.assign(entregasOriginaisPorEndereco, entregasPorGrupo); }
    } catch (_) {}
    global.mapaRotas = mapa;
    global.nomeExibicao = nomes;
    global.stopCorrespondente = stops;
    global.todosPacotes = todos;
    global.pacotesBipados = bipados;
    global.chaveStorageAtual = `rotaativa_v2_${rota.id}`;
    global.rotaInicioEm = Number(rota.iniciadoEm || Date.now());
    global.resumoFinalJaExibido = false;
    rotaBridgeId = rota.id;

    try { localStorage.setItem(global.chaveStorageAtual, JSON.stringify([...bipados])); } catch (_) {}
    if (typeof global.salvarEstadoCompletoRota === 'function') {
      try { global.salvarEstadoCompletoRota(rota.nome || 'Rota ativa'); } catch (_) {}
    }

    $('areaExecucao') && ($('areaExecucao').style.display = 'block');
    if (typeof global.entrarModoRotaAtiva === 'function') global.entrarModoRotaAtiva();
    if (typeof global.atualizarStats === 'function') global.atualizarStats();
    if (opcoes?.iniciarScanner !== false && typeof global.iniciarScanner === 'function') global.iniciarScanner();

    // Rota já carregada na bipagem: o card deixa de oferecer "Usar rota ativa"
    // e passa a indicar que a conferência está em andamento.
    atualizarCard(rota, `Em uso nesta bipagem · ${Object.keys(mapa).length} paradas físicas · ${todos.size} pacotes`);
    const cardUso = $('activeRouteBipagemCard');
    if (cardUso) cardUso.dataset.emUso = 'true';
    return { ok: true, rota };
  }

  async function sincronizarBipagemNoStore(codigoNovo) {
    if (!rotaBridgeId || !codigoNovo) return;
    const rota = await global.PacoteEMatoRotaStore.obterRota(rotaBridgeId);
    if (!rota) return;
    let mudou = false;
    rota.paradas.forEach(p => {
      if (!(p.pacotes || []).includes(codigoNovo)) return;
      if (!Array.isArray(p.pacotesBipados)) p.pacotesBipados = [];
      if (!p.pacotesBipados.includes(codigoNovo)) {
        p.pacotesBipados.push(codigoNovo);
        mudou = true;
      }
      p.quantidadeBipada = p.pacotesBipados.length;
      if (p.pacotes.length && p.quantidadeBipada >= p.pacotes.length) {
        p.statusEntrega = 'concluida';
        p.entregueEm = p.entregueEm || Date.now();
      } else if (p.quantidadeBipada > 0 && p.statusEntrega !== 'nao_entregue') {
        p.statusEntrega = 'parcial';
      }
    });
    if (mudou) {
      const todosConcluidos = rota.paradas.filter(p => p.pacotes?.length).every(p => ['entregue', 'concluida'].includes(p.statusEntrega));
      if (todosConcluidos) {
        rota.status = 'concluida';
        rota.concluidoEm = Date.now();
      }
      await global.PacoteEMatoRotaStore.salvarRota(rota, { ativa: true });
      global.PacoteEMatoHistorico?.renderizar?.();
      global.PacoteEMatoAppShell?.atualizarInicio?.();
    }
  }

  function instalarWrapper() {
    if (wrapperInstalado) return;
    const original = global.processarCodigo;
    if (typeof original !== 'function') return;
    wrapperInstalado = true;
    global.processarCodigo = function(...args) {
      const antes = new Set(global.pacotesBipados || []);
      const retorno = original.apply(this, args);
      setTimeout(() => {
        let novo = null;
        for (const c of global.pacotesBipados || []) {
          if (!antes.has(c)) { novo = c; break; }
        }
        if (novo) sincronizarBipagemNoStore(novo);
      }, 0);
      return retorno;
    };
    global.processarCodigo.__pematoRotaAtivaBridge = true;
    global.processarCodigo.__pematoOriginal = original;
  }

  function bind() {
    $('activeRouteBipagemUseBtn')?.addEventListener('click', () => prepararRotaAtivaParaBipagem({ iniciarScanner: true }));
    instalarWrapper();
  }

  async function atualizar() {
    const rota = await global.PacoteEMatoRotaStore?.obterRotaAtiva?.();
    atualizarCard(rota);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();

  global.addEventListener('pemato:rota:salva', atualizar);

  global.PacoteEMatoBipagemBridge = Object.freeze({
    chaveFisicaBipagem,
    prepararRotaAtivaParaBipagem,
    atualizar,
    sincronizarBipagemNoStore
  });
})(window);
