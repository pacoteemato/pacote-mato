/* Pausa temporária da navegação própria: mostra a próxima parada e abre o Waze ou o Google Maps.
 * A navegação do Radian volta quando estiver pronta (basta PAUSA_NAVEGACAO = false). */
(function (global) {
  'use strict';
  global.PEMATO_PAUSA_NAVEGACAO = true;
  global.PEMATO_PAUSA_OTIMIZACAO = true;
  global.PEMATO_PAUSA_MAPA = true;
  global.PEMATO_PAUSA_AVISO_INICIAL = true; // ao abrir o app: avisa que a bipagem funciona e a roteirização está em manutenção
  // Barreira única: nenhuma chamada de endereço, otimização ou rota (Geoapify) sai do site enquanto estiver em pausa.
  // Pix, login e demais serviços do mesmo servidor passam normalmente.
  const CAMINHOS_GEO = ['/geocode', '/optimize', '/route'];
  function ehGeo(url) {
    try { const u = new URL(String(url && url.url ? url.url : url), global.location ? global.location.href : undefined); return /(^|\.)holy-frog-272c\.joaovitor250p\.workers\.dev$/.test(u.hostname) && CAMINHOS_GEO.some(c => u.pathname === c || u.pathname.startsWith(c + '/')); } catch (_) { return false; }
  }
  if (typeof global.fetch === 'function') {
    const original = global.fetch.bind(global);
    global.fetch = function (entrada, opcoes) {
      if (global.PEMATO_PAUSA_MAPA && ehGeo(entrada)) return Promise.resolve(new Response(JSON.stringify({ ok: false, erro: 'manutencao', mensagem: 'Mapa em manutenção.' }), { status: 503, headers: { 'Content-Type': 'application/json' } }));
      return original(entrada, opcoes);
    };
  }
  if (typeof document !== 'undefined' && document.head) {
    const st = document.createElement('style');
    st.textContent = '#mapaRoteirizacao,#mapaNavegacao{position:relative}#mapaRoteirizacao::after,#mapaNavegacao::after{content:"Mapa em manutenção. Voltamos em breve. Suas paradas continuam salvas.";position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;background:#fff;color:#222;font-weight:700;font-size:1.05rem}';
    document.head.appendChild(st);
  }
  const MSG_OTIMIZACAO = 'A otimização de rota está em manutenção por enquanto. Suas paradas continuam salvas e você pode seguir na ordem atual.';
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : null; };

  function destino(p) {
    const lat = num(p?.latitude), lon = num(p?.longitude);
    const texto = [p?.enderecoOriginal || p?.enderecoFonte || [p?.logradouro, p?.numero].filter(Boolean).join(', '), p?.bairro, p?.cidade].filter(Boolean).join(', ');
    return { lat, lon, texto };
  }
  function linkWaze(d) {
    if (d.lat != null && d.lon != null) return `https://waze.com/ul?ll=${d.lat},${d.lon}&navigate=yes`;
    return d.texto ? `https://waze.com/ul?q=${encodeURIComponent(d.texto)}&navigate=yes` : '';
  }
  function linkMaps(d) {
    const q = d.lat != null && d.lon != null ? `${d.lat},${d.lon}` : d.texto;
    return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}&travelmode=driving` : '';
  }
  function abrirLink(url) {
    if (!url) return;
    if (global.Android) global.location.href = url; // no app Android o link abre o Waze/Maps instalado
    else global.open(url, '_blank', 'noopener');
  }
  function fechar() { document.getElementById('pematoPausaNav')?.remove(); }

  function escolher(parada, rota) {
    fechar();
    const d = destino(parada), paradas = rota?.paradas || [];
    const el = document.createElement('div');
    el.id = 'pematoPausaNav';
    el.setAttribute('role', 'dialog');
    el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;font-family:inherit';
    const caixa = document.createElement('div');
    caixa.style.cssText = 'background:#fff;color:#111;width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:20px;box-sizing:border-box';
    const t = document.createElement('h3'); t.style.cssText = 'margin:0 0 6px;font-size:1.1rem'; t.textContent = 'Próxima parada';
    const e = document.createElement('p'); e.style.cssText = 'margin:0 0 14px;line-height:1.35'; e.textContent = d.texto || 'Parada sem endereço';
    const aviso = document.createElement('p'); aviso.style.cssText = 'margin:0 0 14px;font-size:.85rem;color:#555';
    aviso.textContent = 'A navegação do app está em pausa por enquanto. Escolha em qual aplicativo seguir; volte aqui para marcar a entrega.';
    const mk = (rotulo, url, cor) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = rotulo; b.disabled = !url; b.style.cssText = `display:block;width:100%;margin:8px 0;padding:14px;border:0;border-radius:12px;font-size:1rem;font-weight:700;color:#fff;background:${cor};opacity:${url ? 1 : .5}`; b.addEventListener('click', () => { abrirLink(url); fechar(); }); return b; };
    const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Fechar'; x.style.cssText = 'display:block;width:100%;margin-top:6px;padding:12px;border:0;background:transparent;font-size:1rem;color:#444';
    x.addEventListener('click', fechar);
    caixa.append(t, e, aviso, mk('Abrir no Waze', linkWaze(d), '#05a5d1'), mk('Abrir no Google Maps', linkMaps(d), '#1a73e8'), x);
    el.appendChild(caixa); el.addEventListener('click', ev => { if (ev.target === el) fechar(); });
    document.body.appendChild(el);
  }
  const TEXTO_AVISO = { titulo: 'Bipagem funcionando', corpo: 'A bipagem está funcionando normalmente. A roteirização (otimizar rota e mapa) está em manutenção por enquanto. Suas paradas continuam salvas.', botao: 'Abrir bipagem', fechar: 'Entendi' };
  function fecharAviso() { document.getElementById('pematoAvisoInicial')?.remove(); }
  function abrirAvisoInicial() {
    if (!global.PEMATO_PAUSA_AVISO_INICIAL || typeof document === 'undefined' || !document.body || document.getElementById('pematoAvisoInicial')) return;
    try { if (global.sessionStorage && global.sessionStorage.getItem('pematoAvisoInicial')) return; global.sessionStorage && global.sessionStorage.setItem('pematoAvisoInicial', '1'); } catch (_) {}
    const el = document.createElement('div'); el.id = 'pematoAvisoInicial'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,sans-serif';
    const caixa = document.createElement('div'); caixa.style.cssText = 'background:#fff;color:#111;border-radius:16px;max-width:380px;width:100%;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.4)';
    const t = document.createElement('h2'); t.textContent = TEXTO_AVISO.titulo; t.style.cssText = 'margin:0 0 8px;font-size:1.15rem';
    const p = document.createElement('p'); p.textContent = TEXTO_AVISO.corpo; p.style.cssText = 'margin:0 0 16px;font-size:.92rem;color:#444;line-height:1.4';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = TEXTO_AVISO.botao; b.style.cssText = 'display:block;width:100%;padding:14px;border:0;border-radius:12px;background:#16a34a;color:#fff;font-weight:700;font-size:1rem';
    b.addEventListener('click', () => { fecharAviso(); const nav = document.querySelector('[data-pemato-nav="bipagem"]'); if (nav) nav.click(); });
    const x = document.createElement('button'); x.type = 'button'; x.textContent = TEXTO_AVISO.fechar; x.style.cssText = 'display:block;width:100%;margin-top:6px;padding:12px;border:0;background:transparent;font-size:.9rem;color:#555'; x.addEventListener('click', fecharAviso);
    caixa.append(t, p, b, x); el.appendChild(caixa); document.body.appendChild(el);
  }
  if (typeof document !== 'undefined' && typeof setTimeout === 'function') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(abrirAvisoInicial, 600)); else setTimeout(abrirAvisoInicial, 600); }
  global.PacoteEMatoPausa = { TEXTO_AVISO, abrirAvisoInicial, ehGeo, MSG_OTIMIZACAO, escolher, linkWaze, linkMaps, destino };
})(typeof window !== 'undefined' ? window : globalThis);
