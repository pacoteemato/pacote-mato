/* Liga o aprendizado de ponto. INERTE: só funciona se `window.PEMATO_PONTOS_URL` (endereço do Worker radian-pontos) estiver preenchido.
 * Hoje está vazio de propósito: o Worker ainda não foi publicado. Nada é enviado nem baixado enquanto estiver vazio. */
(function (g) {
  'use strict';
  try {
    const A = g.RadianAprendizadoPonto, url = String(g.PEMATO_PONTOS_URL || ''); if (!A || !g.RadianGeocoder || !g.RadianPontoColaborativo || !g.localStorage) return;
    const local = g.RadianPinoLocal ? g.RadianPinoLocal.criar(g.localStorage) : null; if (!url && !local) return;
    const c = A.iniciar({ url, local, G: g.RadianGeocoder, C: g.RadianPontoColaborativo, armazem: g.localStorage, permitido: () => { try { return !(g.PacoteEMatoConfiguracoes && g.PacoteEMatoConfiguracoes.obter().compartilharPontos === false); } catch (_) { return true; } }, avaliarRua: (la, lo, nome) => (typeof g.RadianPontoAvaliar === 'function' ? g.RadianPontoAvaliar(la, lo, nome) : null) });
    A.controlador = c; if (!c.ativo) return;
    g.addEventListener('pemato:config:update', () => { if (!c.permitido()) c.fila.limpar(); }); // desligou: o que estava na fila é apagado
    const tenta = () => { if (g.navigator && g.navigator.onLine === false) return; c.enviar(false).catch(() => {}); };
    if (!url) return; // só aprendizado no aparelho
    setTimeout(() => c.atualizarBase().catch(() => {}), 15000); setInterval(() => c.atualizarBase().catch(() => {}), 6 * 3600e3); setInterval(tenta, 10 * 60e3); g.addEventListener('online', tenta);
  } catch (_) { /* nunca atrapalha o app */ }
})(typeof window !== 'undefined' ? window : globalThis);
