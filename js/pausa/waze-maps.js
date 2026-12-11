/* Pausa temporária da navegação própria: mostra a próxima parada e abre o Waze ou o Google Maps.
 * A navegação do Radian volta quando estiver pronta (basta PAUSA_NAVEGACAO = false). */
(function (global) {
  'use strict';
  global.PEMATO_PAUSA_NAVEGACAO = true;
  global.PEMATO_PAUSA_OTIMIZACAO = true;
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
  global.PacoteEMatoPausa = { MSG_OTIMIZACAO, escolher, linkWaze, linkMaps, destino };
})(typeof window !== 'undefined' ? window : globalThis);
