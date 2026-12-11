/* Formatos regionais do Radian: unidade de distância, data/hora no fuso do aparelho e idioma.
 * Base para a expansão internacional. AINDA NÃO está ligado às telas (elas continuam em pt-BR e km). */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianRegiao = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  const EM_MILHAS = new Set(['US', 'GB', 'LR', 'MM']); // países que usam milhas nas estradas
  const unidadeDoPais = pais => EM_MILHAS.has(String(pais || '').toUpperCase()) ? 'mi' : 'km';
  function formatarDistancia(metros, opc) {
    const o = opc || {}, locale = o.locale || 'pt-BR', unidade = o.unidade || unidadeDoPais(o.pais), n = (v, casas) => new Intl.NumberFormat(locale, { maximumFractionDigits: casas }).format(v);
    if (!Number.isFinite(metros) || metros < 0) return '';
    if (unidade === 'mi') { const milhas = metros / 1609.344; return milhas < 0.1 ? n(Math.round(metros / 0.3048 / 10) * 10, 0) + ' ft' : n(milhas, 1) + ' mi'; }
    return metros < 1000 ? n(Math.round(metros / 10) * 10, 0) + ' m' : n(metros / 1000, 1) + ' km';
  }
  /* timeZone vazio = fuso do aparelho. Guardar sempre o instante (ms desde 1970) e só formatar na tela. */
  function formatarDataHora(ms, opc) { const o = opc || {}; return new Intl.DateTimeFormat(o.locale || 'pt-BR', Object.assign({ dateStyle: 'short', timeStyle: 'short' }, o.timeZone ? { timeZone: o.timeZone } : {})).format(ms); }
  return Object.freeze({ unidadeDoPais, formatarDistancia, formatarDataHora });
});
