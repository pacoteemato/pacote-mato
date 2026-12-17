/* Radian Bipagem: variante do APK só de bipagem. O layout é o do app original (topo, menu, abas, importar PDF, contadores,
 * câmera, histórico e configurações). Aqui só se esconde o que é rota/mapa, abre direto a bipagem e mantém a tela de entrada.
 * Só entra no APK com RADIAN_SO_BIPAGEM=1. */
(function (global) {
  'use strict';
  const doc = document, $ = id => doc.getElementById(id), LS = global.localStorage;
  const css = doc.createElement('style');
  css.textContent = `
    #moduloRoteirizacao,#moduloInicio,#areaPlanosRenovacao,#rt-fab,.bipagem-close-route,
    #sidebar [data-pemato-nav],.bipagem-tabs{display:none!important}
    #moduloBipagem #boxAviso,#activeRouteBipagemCard{display:none!important}
    #soLogo{display:block;width:84px;height:84px;margin:0 auto 6px;animation:so-gira3d 3.6s cubic-bezier(.2,.8,.2,1) infinite;filter:drop-shadow(0 12px 22px rgba(52,211,153,.55))}
    /* o mesmo movimento 3D da abertura do app (rotate3dBox), repetindo com uma pausa */
    @keyframes so-gira3d{0%{transform:perspective(600px) rotateY(-180deg) scale(.2);opacity:0}33%{transform:perspective(600px) rotateY(30deg) scale(1.15);opacity:1}50%{transform:perspective(600px) rotateY(-10deg) scale(.95)}66%,92%{transform:perspective(600px) rotateY(0) scale(1);opacity:1}100%{transform:perspective(600px) rotateY(180deg) scale(.2);opacity:0}}

    /* Câmera fixa: a tela não rola e o cartão do pacote tem altura reservada, então nada desce quando se bipa */
    body.so-cam{overflow:hidden!important;height:100dvh!important}
    body.so-cam .bipagem-area-head,body.so-cam .hero-banner{display:none!important}
    body.so-cam #soLogo{width:46px;height:46px;margin:0 auto 2px}
    body.so-cam #cardResult{display:block!important;visibility:hidden;height:150px;overflow:hidden;margin-bottom:8px!important;box-sizing:border-box}
    body.so-cam #cardResult.so-visto{visibility:visible}
    body.so-cam #elCameraViewport{height:var(--so-h,320px)!important;margin-bottom:8px!important;overflow:hidden;position:relative}
    body.so-cam #reader{height:100%!important;border:0!important}
    body.so-cam #reader video{width:100%!important;height:100%!important;object-fit:cover!important}
    body.so-cam #reader__scan_region{height:100%!important}
    #soParadas{position:fixed;inset:0;z-index:2147483000;display:none;flex-direction:column;background:#f4f8f5;color:#10241a;font:15px/1.4 system-ui,Roboto,sans-serif}
    #soParadas header{display:flex;align-items:center;gap:10px;padding:14px 16px;background:#fff;border-bottom:1px solid #dcebe2}
    #soParadas header strong{flex:1;font-size:1.05rem}#soParadas header small{display:block;color:#5c6f64;font-weight:600}
    #soParadas header button{border:0;background:#05803a;color:#fff;border-radius:10px;padding:9px 14px;font-weight:800}
    #soParadas .so-lista{flex:1;overflow-y:auto;padding:12px 14px 30px}
    .so-it{display:flex;align-items:center;gap:12px;background:#fff;border:1.5px solid #dcebe2;border-radius:14px;padding:12px 14px}
    .so-it.ok{border-color:#05803a;background:#eefaf2}
    .so-chk{flex:none;width:30px;height:30px;border-radius:50%;border:2px solid #b8cfc1;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900}
    .so-it.ok .so-chk{background:#05803a;border-color:#05803a}
    .so-tx{min-width:0;flex:1}.so-tx b{display:block;font-size:.95rem}.so-tx span{display:block;color:#3d5246;font-size:.85rem;overflow-wrap:anywhere}
    .so-tx em{display:block;font-style:normal;color:#6b7f73;font-size:.75rem;margin-top:2px}
    .so-junto{display:inline-block;margin-top:5px;background:#fff4d6;color:#8a5a00;border-radius:8px;padding:2px 8px;font-size:.72rem;font-weight:800}
    .so-seta{display:flex;flex-direction:column;align-items:center;color:#05803a;line-height:1;font-weight:900;padding:2px 0}
    .so-seta i{display:block;width:3px;height:10px;background:#05803a;border-radius:2px;font-style:normal}.so-seta span{font-size:1.1rem}
    .so-gap{height:10px}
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

  /* Menu lateral: Bipar pacotes, Histórico e Configurações saem das abas e vão para a barra lateral */
  function menuLateral() {
    const nav = doc.querySelector('#sidebar .sidebar-nav'), modelo = nav && nav.querySelector('[data-pemato-nav=bipagem]');
    if (!modelo) return;
    [['scanner', 'Bipar pacotes', 'Conferir e bipar pacotes', 'M5 5h14v14H5zM8 8h8v3H8zM8 14h3M14 14h2M8 17h8'],
     ['historico', 'Histórico', 'Pacotes já bipados', 'M4 10a8 8 0 1 1 1 8M4 5v5h5M12 7v5l3 2'],
     ['config', 'Configurações', 'Voz, som e preferências', 'M4 7h16M4 17h16M8 4v6M16 14v6']].forEach(([vista, nome, sub, d]) => {
      const b = modelo.cloneNode(true); b.removeAttribute('data-pemato-nav'); b.dataset.so = vista;
      b.querySelector('strong').textContent = nome; b.querySelector('small').textContent = sub; b.querySelector('path').setAttribute('d', d);
      b.onclick = () => {
        global.PacoteEMatoBipagemArea?.abrir?.(vista);
        if ($('sidebar').classList.contains('active')) global.toggleSidebar?.();
        nav.querySelectorAll('[data-so]').forEach(x => x.classList.toggle('active', x === b));
        setTimeout(ajustar, 150);
      };
      nav.appendChild(b);
    });
    nav.querySelector('[data-so=scanner]').classList.add('active');
  }

  /* Câmera fixa */
  const cam = () => doc.body.dataset.pematoModule === 'bipagem' && $('bipagemScannerView')?.offsetParent !== null && $('areaExecucao')?.style.display !== 'none';
  function ajustar() {
    const on = cam(); doc.body.classList.toggle('so-cam', on);
    if (!on) return;
    if (doc.activeElement === $('inputManual')) return; // teclado aberto não mexe na câmera
    global.scrollTo(0, 0);
    const v = $('elCameraViewport'), i = $('inputManual'); if (!v || !i) return;
    const h = Math.max(150, Math.floor(global.innerHeight - v.getBoundingClientRect().top - i.offsetHeight - 24));
    doc.body.style.setProperty('--so-h', h + 'px');
  }
  let ultimo = 0, falhas = 0, tempoVisto = -1, parados = 0;
  /* variáveis globais do app (algumas são let, então não ficam em window) */
  const _g = nome => { try { switch (nome) {
    case 'mapaRotas': return typeof mapaRotas === 'undefined' ? undefined : mapaRotas;
    case 'nomeExibicao': return typeof nomeExibicao === 'undefined' ? undefined : nomeExibicao;
    case 'entregaOriginalPorPacote': return typeof entregaOriginalPorPacote === 'undefined' ? undefined : entregaOriginalPorPacote;
    case 'stopCorrespondente': return typeof stopCorrespondente === 'undefined' ? undefined : stopCorrespondente;
    case 'pacotesBipados': return typeof pacotesBipados === 'undefined' ? undefined : pacotesBipados;
    case 'processandoTroca': return typeof processandoTroca === 'undefined' ? undefined : processandoTroca;
  } } catch (_) {} };
  function videoVivo() {
    const v = doc.querySelector('#reader video'); if (!v) return false;
    const trilhas = v.srcObject && v.srcObject.getTracks ? v.srcObject.getTracks() : [];
    if (!trilhas.length || trilhas.some(t => t.readyState !== 'live')) return false;
    if (v.paused) { v.play && v.play().catch(() => {}); return false; }
    if (v.currentTime === tempoVisto) { if (++parados >= 3) return false; } else { parados = 0; tempoVisto = v.currentTime; }
    return true;
  }
  async function vigia() {
    ajustar();
    const quer = cam() && !doc.hidden;
    if (!quer) { if (doc.querySelector('#reader video') && typeof global.finalizarCameraHardware === 'function') { try { await global.finalizarCameraHardware(); } catch (_) {} } return; }
    if (_g('processandoTroca') === true) return;
    if (videoVivo()) { falhas = 0; return; }
    if (Date.now() - ultimo < 4000 || falhas > 6) return;
    ultimo = Date.now(); falhas++; parados = 0; tempoVisto = -1;
    try { await global.iniciarScanner(); } catch (_) {}
  }
  function cameraFixa() {
    const c = $('cardResult');
    if (c) new MutationObserver(() => c.classList.toggle('so-visto', c.style.display !== 'none')).observe(c, { attributes: true, attributeFilter: ['style'] });
    if (c && c.style.display !== 'none' && c.dataset.so !== '1') c.classList.remove('so-visto');
    const voltou = () => { falhas = 0; ultimo = 0; parados = 0; setTimeout(vigia, doc.hidden ? 0 : 300); };
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) vigia(); else voltou(); });
    global.addEventListener('pageshow', voltou); global.addEventListener('focus', voltou); global.addEventListener('pemato:resume', voltou);
    global.addEventListener('resize', ajustar); global.addEventListener('orientationchange', () => setTimeout(ajustar, 300));
    setInterval(vigia, 1000); vigia();
  }

  /* Visualizar paradas: uma entrega por cartão, na ordem, com check; as do mesmo endereço ligadas por seta */
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function itensParadas() {
    const mapa = _g('mapaRotas') || {}, nomes = _g('nomeExibicao') || {}, ent = _g('entregaOriginalPorPacote') || {}, stop = _g('stopCorrespondente') || {};
    const bip = _g('pacotesBipados'), feito = c => !!bip && (bip.has ? bip.has(c) : bip.includes(c));
    const itens = [];
    Object.keys(mapa).forEach((chave, g) => (mapa[chave] || []).forEach((codigo, i) => {
      const n = Number(ent[codigo]) || Number(stop[codigo]) || g + 1;
      itens.push({ codigo, chave, g, i, n, endereco: nomes[chave] || chave, feito: feito(codigo) });
    }));
    itens.sort((a, b) => a.n - b.n || a.g - b.g || a.i - b.i);
    return itens;
  }
  function desenharParadas() {
    const itens = itensParadas(), el = $('soParadas'); if (!el) return;
    const ok = itens.filter(x => x.feito).length, porChave = {};
    itens.forEach(x => (porChave[x.chave] = porChave[x.chave] || []).push(x));
    el.querySelector('small').textContent = ok + ' de ' + itens.length + ' bipados';
    let h = '';
    itens.forEach((x, k) => {
      const ant = itens[k - 1], junto = ant && ant.chave === x.chave;
      h += junto ? '<div class="so-seta"><i></i><span>&#8595;</span></div>' : (k ? '<div class="so-gap"></div>' : '');
      const grupo = porChave[x.chave], outros = grupo.filter(y => y !== x).map(y => y.n);
      h += '<div class="so-it' + (x.feito ? ' ok' : '') + '"><div class="so-chk">' + (x.feito ? '&#10003;' : '') + '</div><div class="so-tx"><b>Entrega ' + x.n + '</b><span>' + esc(x.endereco) + '</span><em>' + esc(x.codigo) + '</em>' +
        (grupo.length > 1 ? '<span class="so-junto">Junto com entrega ' + outros.join(', ') + ' &#8596;</span>' : '') + '</div></div>';
    });
    el.querySelector('.so-lista').innerHTML = h || '<p style="text-align:center;color:#5c6f64;margin-top:40px">Nenhuma rota carregada no momento.</p>';
  }
  function modalParadas() {
    const el = doc.createElement('div'); el.id = 'soParadas';
    el.innerHTML = '<header><strong>Paradas da rota<small></small></strong><button type="button">Fechar</button></header><div class="so-lista"></div>';
    doc.body.appendChild(el);
    let t = 0; const fechar = () => { el.style.display = 'none'; clearInterval(t); };
    el.querySelector('button').onclick = fechar;
    doc.addEventListener('click', e => {
      if (!(e.target.closest && e.target.closest('button[onclick*="abrirModalRota"]'))) return;
      e.stopImmediatePropagation(); e.preventDefault();
      desenharParadas(); el.style.display = 'flex'; clearInterval(t); t = setInterval(desenharParadas, 800);
    }, true);
  }

  function montar() {
    if ($('soLogo')) return;
    const logo = doc.createElement('img'); logo.id = 'soLogo'; logo.src = 'assets/brand/radian-mark-green.png'; logo.alt = 'Radian';
    $('elMetricsBoard').before(logo);
    const pdf = $('btnUploadTxt'); if (pdf) pdf.textContent = 'Escolher PDF da rota';
    menuLateral(); cameraFixa(); modalParadas();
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
