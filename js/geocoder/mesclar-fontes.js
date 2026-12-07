/* Mescla fontes de endereço (ex.: CNEFE/IBGE + OpenStreetMap) sem duplicar nem inventar:
 *  - mesma rua+número nas duas fontes: mantém a de MAIOR prioridade (padrão: censo/oficial) e só registra a divergência;
 *  - divergência > conflitoMax (padrão 150 m): a fonte de menor prioridade é DESCARTADA (não sabemos qual está certa → fica a oficial);
 *  - rua+número só na fonte secundária: entra, marcado com `fonte` (o geocoder pode exigir confirmação por fonte);
 *  - repetidos dentro da mesma fonte (≤ dupMax m) viram um ponto.
 * Licenças: o resultado herda as obrigações de TODAS as fontes (OSM = ODbL: atribuição + compartilhamento igual do banco derivado). */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianMesclar = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  const R = Math.PI / 180, dist = (a, b) => { const x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
  /* norm: (rua)→chave normalizada. principal/secundaria: [{rua, numero, lat, lon, cep?, bairro?}] */
  function mesclar(principal, secundaria, norm, opc) {
    const o = Object.assign({ conflitoMax: 150, dupMax: 20 }, opc || {}), est = { principal: 0, secundariaNovos: 0, duplicadosIgnorados: 0, divergentesMantidoPrincipal: 0, conflitosDescartados: 0, repetidosNaFonte: 0, divergenciaM: [] };
    const mapa = new Map(), saida = [];
    const add = (p, fonte) => { const k = norm(p.rua) + '|' + p.numero, l = mapa.get(k); const q = Object.assign({}, p, { fonte: p.fonte || fonte }); if (!l) { mapa.set(k, [q]); saida.push(q); return q; } l.push(q); saida.push(q); return q; };
    for (const p of principal) { if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue; const k = norm(p.rua) + '|' + p.numero, l = mapa.get(k); if (l && l.some(q => dist(q, p) <= o.dupMax)) { est.repetidosNaFonte++; continue; } add(p, 'principal'); est.principal++; }
    for (const p of secundaria) { if (!p.rua || !(p.numero > 0) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue; const k = norm(p.rua) + '|' + p.numero, l = mapa.get(k);
      if (l && !l.some(x => x.fonte === 'principal')) { est.repetidosNaFonte++; continue; } // já entrou da própria fonte secundária
      if (l) { const d = Math.min(...l.map(x => dist(x, p))); est.divergenciaM.push(d); if (d <= o.dupMax) est.duplicadosIgnorados++; else if (d <= o.conflitoMax) est.divergentesMantidoPrincipal++; else est.conflitosDescartados++; continue; }
      add(p, 'secundaria'); est.secundariaNovos++; }
    est.divergenciaM.sort((a, b) => a - b); return { pontos: saida, estatisticas: est };
  }
  return Object.freeze({ mesclar, dist });
});
