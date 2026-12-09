/* Radian — otimizador local de sequência (offline, sem custo de API).
 * Heurística: vizinho mais próximo + 2-opt + Or-opt (segmentos de 1 a 3), com ponto inicial
 * fixo e final opcional. Distância = haversine × fator de desvio (aproximação).
 * ATENÇÃO: é uma sequência PROVISÓRIA. Não considera sentido de via, conversões nem restrições;
 * a distância real vem do serviço de rotas quando disponível. Nunca apresentar como rota viária. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PacoteEMatoOtimizadorLocal = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';
  const FATOR_DESVIO = 1.3;

  function haversine(a, b) {
    const r = Math.PI / 180;
    const x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
    return 12742000 * Math.asin(Math.min(1, Math.sqrt(x)));
  }

  function matriz(pontos) {
    const n = pontos.length, m = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = haversine(pontos[i], pontos[j]) * FATOR_DESVIO; m[i * n + j] = d; m[j * n + i] = d; }
    return m;
  }

  /* Caminho: índice 0 = início (fixo). Se temFim, o último índice (n-1) é o fim fixo.
   * paradas = índices 1..k. Retorna ordem das paradas (índices em `paradas`, base 0). */
  function otimizar(inicio, paradas, opcoes) {
    const o = opcoes || {};
    const fim = o.fim || (o.retornarAoInicio ? inicio : null);
    const limiteMs = Number(o.limiteMs || 1500);
    const t0 = Date.now();
    const k = paradas.length;
    if (k === 0) return { ordem: [], distanciaAproximadaMetros: 0, provisoria: true, iteracoes: 0 };
    const pts = [inicio, ...paradas, ...(fim ? [fim] : [])];
    const n = pts.length, D = matriz(pts), idx = (a, b) => D[a * n + b];
    const temFim = !!fim, ultimo = temFim ? n - 1 : -1;

    // 1) vizinho mais próximo
    const livre = new Set(Array.from({ length: k }, (_, i) => i + 1));
    const rota = [0]; let atual = 0;
    while (livre.size) { let b = -1, bd = Infinity; for (const j of livre) { const d = idx(atual, j); if (d < bd || (d === bd && j < b)) { bd = d; b = j; } } livre.delete(b); rota.push(b); atual = b; }
    if (temFim) rota.push(ultimo);

    const custo = r => { let s = 0; for (let i = 1; i < r.length; i++) s += idx(r[i - 1], r[i]); return s; };
    let iteracoes = 0, melhorou = true;
    const estourou = () => (iteracoes & 63) === 0 && Date.now() - t0 > limiteMs;
    const lim = temFim ? rota.length - 1 : rota.length; // posições móveis: 1..lim-1

    while (melhorou && !o.somenteVizinhoProximo) {
      melhorou = false;
      // 2-opt
      for (let i = 1; i < lim - 1; i++) {
        for (let j = i + 1; j < lim; j++) {
          iteracoes++; if (estourou()) { melhorou = false; i = lim; break; }
          const a = rota[i - 1], b = rota[i], c = rota[j], d = j + 1 < rota.length ? rota[j + 1] : -1;
          const antes = idx(a, b) + (d >= 0 ? idx(c, d) : 0), depois = idx(a, c) + (d >= 0 ? idx(b, d) : 0);
          if (depois + 1e-9 < antes) { for (let l = i, r = j; l < r; l++, r--) { const t = rota[l]; rota[l] = rota[r]; rota[r] = t; } melhorou = true; }
        }
      }
      // Or-opt: move segmento de 1..3 paradas para outra posição
      for (let len = 1; len <= 3 && !(Date.now() - t0 > limiteMs); len++) {
        for (let i = 1; i + len - 1 < lim; i++) {
          iteracoes++;
          const p = rota[i - 1], s0 = rota[i], s1 = rota[i + len - 1], q = rota[i + len];
          const remocao = idx(p, s0) + (q !== undefined ? idx(s1, q) : 0) - (q !== undefined ? idx(p, q) : 0);
          let melhorGanho = 1e-9, melhorPos = -1, inverter = false;
          for (let j = 0; j < rota.length - 1; j++) {
            if (j >= i - 1 && j <= i + len - 1) continue; // dentro/adjacente ao próprio segmento
            const u = rota[j], v = rota[j + 1];
            const direto = idx(u, s0) + idx(s1, v) - idx(u, v), inv = idx(u, s1) + idx(s0, v) - idx(u, v);
            if (remocao - direto > melhorGanho) { melhorGanho = remocao - direto; melhorPos = j; inverter = false; }
            if (remocao - inv > melhorGanho) { melhorGanho = remocao - inv; melhorPos = j; inverter = true; }
          }
          if (melhorPos >= 0) {
            const seg = rota.splice(i, len); if (inverter) seg.reverse();
            const pos = melhorPos > i ? melhorPos - len + 1 : melhorPos + 1;
            rota.splice(pos, 0, ...seg); melhorou = true;
          }
        }
      }
      if (Date.now() - t0 > limiteMs) break;
    }
    const ordem = rota.filter(i => i >= 1 && i <= k).map(i => i - 1);
    return { ordem, distanciaAproximadaMetros: custo(rota), provisoria: true, iteracoes, tempoMs: Date.now() - t0 };
  }

  /* Conveniência: aceita paradas no formato do app ({id,latitude,longitude}) e devolve ids. */
  function otimizarRota(rota, opcoes) {
    const c = p => { const lat = Number(p?.lat ?? p?.latitude), lon = Number(p?.lon ?? p?.lng ?? p?.longitude); return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null; };
    const inicio = c(rota?.pontoInicial);
    if (!inicio) throw new Error('Defina um ponto de partida válido antes de otimizar.');
    const pend = (rota.paradas || []).filter(p => !['entregue', 'concluida', 'nao_entregue'].includes(p.statusEntrega));
    const sem = pend.filter(p => !c(p));
    if (sem.length) { const e = new Error(`${sem.length} parada(s) sem coordenadas válidas.`); e.code = 'PARADAS_SEM_COORDENADA'; throw e; }
    const fim = rota.pontoFinal && c(rota.pontoFinal) ? c(rota.pontoFinal) : (rota.retornarAoInicio ? inicio : null);
    const r = otimizar(inicio, pend.map(c), { ...(opcoes || {}), fim });
    return { ...r, orderIds: r.ordem.map(i => pend[i].id) };
  }

  return Object.freeze({ otimizar, otimizarRota, haversine, FATOR_DESVIO });
});
