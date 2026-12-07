/* Pacotes de localidade do Radian Geocoder: como cada país escreve tipo de via, títulos, ordem número/rua e código postal.
 * Para um país novo basta registrar um pacote aqui (ou carregá-lo do pacote regional) — o motor não conhece país nenhum. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianLocales = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  const pt = {
    id: 'pt-BR', tipoPosicao: 'prefixo', numeroAntes: false,
    tipos: { r: 'rua', rua: 'rua', av: 'avenida', avenida: 'avenida', al: 'alameda', alameda: 'alameda', tv: 'travessa', trav: 'travessa', travessa: 'travessa', pc: 'praca', pca: 'praca', praca: 'praca', est: 'estrada', estr: 'estrada', estrada: 'estrada', rod: 'rodovia', rodovia: 'rodovia', vl: 'viela', viela: 'viela', bc: 'beco', beco: 'beco', lg: 'largo', largo: 'largo', ld: 'ladeira', ladeira: 'ladeira', pq: 'parque', parque: 'parque' },
    titulos: { dr: 'doutor', dra: 'doutora', prof: 'professor', profa: 'professora', cel: 'coronel', gal: 'general', cap: 'capitao', ten: 'tenente', mal: 'marechal', eng: 'engenheiro', pe: 'padre', pres: 'presidente', sta: 'santa', sto: 'santo', sao: 'sao' },
    stop: ['de', 'da', 'do', 'das', 'dos', 'e'], postal: /\b(\d{5})-?(\d{3})\b/, postalNormaliza: m => m[1] + m[2]
  };
  const en = {
    id: 'en', tipoPosicao: 'sufixo', numeroAntes: true,
    tipos: { st: 'street', street: 'street', ave: 'avenue', av: 'avenue', avenue: 'avenue', rd: 'road', road: 'road', blvd: 'boulevard', boulevard: 'boulevard', ln: 'lane', lane: 'lane', dr: 'drive', drive: 'drive', ct: 'court', court: 'court', pl: 'place', place: 'place', hwy: 'highway', highway: 'highway', way: 'way', cres: 'crescent', crescent: 'crescent', sq: 'square', square: 'square', ter: 'terrace', terrace: 'terrace', pkwy: 'parkway', parkway: 'parkway' },
    titulos: { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest', mt: 'mount', ft: 'fort', st: 'saint' },
    stop: ['the', 'of'], postal: /\b(\d{5})(?:-(\d{4}))?\b|\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i, postalNormaliza: m => (m[1] || (m[3] + m[4])).toUpperCase()
  };
  const es = {
    id: 'es', tipoPosicao: 'prefixo', numeroAntes: false,
    tipos: { c: 'calle', calle: 'calle', cl: 'calle', av: 'avenida', avda: 'avenida', avenida: 'avenida', pza: 'plaza', plaza: 'plaza', ps: 'paseo', paseo: 'paseo', cra: 'carrera', carrera: 'carrera', cll: 'calle', ctra: 'carretera', carretera: 'carretera' },
    titulos: { dr: 'doctor', gral: 'general', pdte: 'presidente', sta: 'santa', sto: 'santo' }, stop: ['de', 'del', 'la', 'las', 'el', 'los', 'y'], postal: /\b(\d{4,5})\b/, postalNormaliza: m => m[1]
  };
  const registro = { 'pt-BR': pt, pt, en, 'en-US': en, 'en-GB': en, es };
  return Object.freeze({ obter: id => registro[id] || registro[String(id || '').split('-')[0]] || pt, registrar: l => { registro[l.id] = l; }, ids: () => Object.keys(registro) });
});
