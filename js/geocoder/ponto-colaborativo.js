/* Chave compartilhada de um ponto de entrega: "rua normalizada|número|CEP". É a MESMA chave que o app e o Worker `radian-pontos` usam.
 * Só letras minúsculas sem acento, dígitos e espaços na rua. Sem nome de cliente, sem complemento, sem telefone. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RadianPontoColaborativo = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /** `normalizar` = RadianGeocoder.normalizarLogradouro. Devolve a chave ou null se faltar rua, número ou CEP (sem eles o ponto não é compartilhado). */
  function chavePonto(normalizar, rua, numero, cep) {
    const n = normalizar(String(rua || '')), nucleo = String((n && n.nucleo) || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    const num = Number(numero), c = String(cep || '').replace(/\D/g, '');
    if (nucleo.length < 2 || nucleo.length > 80 || !Number.isInteger(num) || num <= 0 || num > 999999 || c.length !== 8) return null;
    return nucleo + '|' + num + '|' + c;
  }
  return { chavePonto };
});
