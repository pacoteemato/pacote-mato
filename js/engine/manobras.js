/* Manobras curva a curva a partir de um trecho do Radian Engine (rota() com segNomes/segMetros/segTempo).
 * Saída no mesmo formato dos passos do Geoapify que a navegação do app já consome:
 * {from_index,to_index,distance,time,instruction:{text,type,modifier,street_name,...}} (índices relativos à geometria do trecho). */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianManobras = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  const rad = Math.PI / 180;
  // rumo (0–360) entre dois pontos [lon,lat]
  function rumo(a, b) { const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad), x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad); return (Math.atan2(y, x) / rad + 360) % 360; }
  const delta = (r1, r2) => ((r2 - r1 + 540) % 360) - 180; // −180..180 (positivo = direita)
  function classe(d) { const a = Math.abs(d); if (a < 25) return null; if (a < 55) return d > 0 ? 'slight right' : 'slight left'; if (a < 135) return d > 0 ? 'right' : 'left'; if (a < 170) return d > 0 ? 'sharp right' : 'sharp left'; return 'uturn'; }
  const TXT = { 'slight right': 'Siga ligeiramente à direita', 'slight left': 'Siga ligeiramente à esquerda', right: 'Vire à direita', left: 'Vire à esquerda', 'sharp right': 'Faça a curva fechada à direita', 'sharp left': 'Faça a curva fechada à esquerda', uturn: 'Faça o retorno' };
  /* trecho: {pontos:[[lon,lat]...], segNomes, segMetros, segTempo}; opc.destino: texto do destino (ex.: "Parada 3") */
  function gerar(trecho, opc) {
    const P = trecho.pontos, n = P.length - 1, o = opc || {}; if (n < 1) return [];
    const nome = i => trecho.segNomes[i] || '';
    // pontos de corte: mudança de rua com curva perceptível OU curva forte (≥ 55°) mesmo na mesma rua; curvas suaves (<25°) não geram passo
    const cortes = [0];
    for (let i = 1; i < n; i++) {
      const d = delta(rumo(P[i - 1], P[i]), rumo(P[i], P[i + 1])), c = classe(d);
      const muda = nome(i) !== nome(i - 1);
      if (c && (muda || Math.abs(d) >= 55)) cortes.push(i);
      else if (muda && nome(i) && nome(i - 1)) cortes.push(i); // troca de rua sem curva: "continue na Rua X"
    }
    cortes.push(n);
    const passos = [];
    for (let k = 0; k < cortes.length - 1; k++) {
      const ini = cortes[k], fim = cortes[k + 1]; let dist = 0, tempo = 0; for (let i = ini; i < fim; i++) { dist += trecho.segMetros[i]; tempo += trecho.segTempo[i]; }
      let tipo, modif = '', texto; const rua = nome(ini);
      if (k === 0) { tipo = 'depart'; texto = rua ? 'Siga pela ' + rua : 'Siga em frente'; }
      else { const d = delta(rumo(P[ini - 1], P[ini]), rumo(P[ini], P[ini + 1])); modif = classe(d) || 'straight'; tipo = modif === 'straight' ? 'new name' : (modif === 'uturn' ? 'uturn' : 'turn'); texto = (TXT[modif] || 'Continue') + (rua ? ' na ' + rua : ''); }
      passos.push({ from_index: ini, to_index: fim, distance: dist, time: tempo, instruction: { text: texto, type: tipo, modifier: modif, street_name: rua, streets: rua ? [rua] : [], transition_instruction: texto } });
    }
    const ult = passos[passos.length - 1]; const chega = o.destino || 'seu destino';
    passos.push({ from_index: n, to_index: n, distance: 0, time: 0, instruction: { text: 'Você chegou a ' + chega, type: 'destination', modifier: '', street_name: ult ? ult.instruction.street_name : '', streets: [], transition_instruction: 'Você chegou a ' + chega } });
    return passos;
  }
  return Object.freeze({ gerar, rumo, delta });
});
