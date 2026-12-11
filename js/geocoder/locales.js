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
    stop: ['the', 'of'], postal: /\b(\d{5})(?:-(\d{4}))?\b|\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b|\b([A-Z]\d[A-Z])\s?(\d[A-Z]\d)\b/i, postalNormaliza: m => (m[1] || (m[3] ? m[3] + m[4] : m[5] + m[6])).toUpperCase() // EUA, Reino Unido, Canadá
  };
  const es = {
    id: 'es', tipoPosicao: 'prefixo', numeroAntes: false,
    tipos: { c: 'calle', calle: 'calle', cl: 'calle', av: 'avenida', avda: 'avenida', avenida: 'avenida', pza: 'plaza', plaza: 'plaza', ps: 'paseo', paseo: 'paseo', cra: 'carrera', carrera: 'carrera', cll: 'calle', ctra: 'carretera', carretera: 'carretera' },
    titulos: { dr: 'doctor', gral: 'general', pdte: 'presidente', sta: 'santa', sto: 'santo' }, stop: ['de', 'del', 'la', 'las', 'el', 'los', 'y'], postal: /\b(\d{4,5})\b/, postalNormaliza: m => m[1]
  };
  const fr = {
    id: 'fr', tipoPosicao: 'prefixo', numeroAntes: true,
    tipos: { r: 'rue', rue: 'rue', av: 'avenue', ave: 'avenue', avenue: 'avenue', bd: 'boulevard', bld: 'boulevard', boulevard: 'boulevard', pl: 'place', place: 'place', all: 'allee', allee: 'allee', imp: 'impasse', impasse: 'impasse', ch: 'chemin', chemin: 'chemin', qu: 'quai', quai: 'quai', rte: 'route', route: 'route' },
    titulos: { st: 'saint', ste: 'sainte', dr: 'docteur', gal: 'general', pdt: 'president', mal: 'marechal' }, stop: ['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd'], postal: /\b(\d{5})\b/, postalNormaliza: m => m[1]
  };
  const it = {
    id: 'it', tipoPosicao: 'prefixo', numeroAntes: false,
    tipos: { v: 'via', via: 'via', vle: 'viale', viale: 'viale', p: 'piazza', pza: 'piazza', piazza: 'piazza', c: 'corso', cso: 'corso', corso: 'corso', vic: 'vicolo', vicolo: 'vicolo', l: 'largo', largo: 'largo', str: 'strada', strada: 'strada' },
    titulos: { s: 'san', sn: 'san', sta: 'santa', dr: 'dottor', gen: 'generale' }, stop: ['di', 'del', 'della', 'dei', 'delle', 'degli', 'dello', 'e'], postal: /\b(\d{5})\b/, postalNormaliza: m => m[1]
  };
  // Portugal escreve o código postal como 1100-053; o resto segue o português
  const ptPT = Object.assign({}, pt, { id: 'pt-PT', postal: /\b(\d{4})-(\d{3})\b/ });
  // Alemanha: o tipo de via vem colado ao nome ("Hauptstraße"), então não é separado
  const de = { id: 'de', tipoPosicao: 'prefixo', numeroAntes: false, tipos: {}, titulos: { dr: 'doktor' }, stop: ['der', 'die', 'das', 'am', 'an'], postal: /\b(\d{5})\b/, postalNormaliza: m => m[1] };
  const registro = { 'pt-PT': ptPT, de, 'de-DE': de, 'pt-BR': pt, pt, en, 'en-US': en, 'en-GB': en, es, fr, 'fr-FR': fr, it, 'it-IT': it };
  return Object.freeze({ obter: id => registro[id] || registro[String(id || '').split('-')[0]] || pt, registrar: l => { registro[l.id] = l; }, ids: () => Object.keys(registro) });
});
