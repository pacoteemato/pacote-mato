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
  // Idiomas das frases. pt-BR é o padrão e não muda; novos idiomas entram aqui.
  const IDIOMAS = {
    'pt-BR': { txt: TXT, siga: r => r ? 'Siga pela ' + r : 'Siga em frente', rot: (k, r) => (k ? 'Na rotatória, pegue a ' + k + 'ª saída' : 'Entre na rotatória') + (r ? ' para ' + r : ''), cont: 'Continue', em: ' na ', chegou: d => /^a /.test(d) ? 'Você chegou à ' + d.slice(2) : 'Você chegou a ' + d, destino: 'seu destino', lado: { right: ', à direita', left: ', à esquerda' } },
    en: { txt: { 'slight right': 'Bear right', 'slight left': 'Bear left', right: 'Turn right', left: 'Turn left', 'sharp right': 'Turn sharp right', 'sharp left': 'Turn sharp left', uturn: 'Make a U-turn' }, siga: r => r ? 'Head along ' + r : 'Head straight', rot: (k, r) => (k ? 'At the roundabout, take exit ' + k : 'Enter the roundabout') + (r ? ' onto ' + r : ''), cont: 'Continue', em: ' onto ', chegou: d => 'You have arrived at ' + d, destino: 'your destination', lado: { right: ', on the right', left: ', on the left' } },
    es: { txt: { 'slight right': 'Gire levemente a la derecha', 'slight left': 'Gire levemente a la izquierda', right: 'Gire a la derecha', left: 'Gire a la izquierda', 'sharp right': 'Gire cerrado a la derecha', 'sharp left': 'Gire cerrado a la izquierda', uturn: 'Dé la vuelta' }, siga: r => r ? 'Siga por ' + r : 'Siga recto', rot: (k, r) => (k ? 'En la rotonda, tome la ' + k + 'ª salida' : 'Entre en la rotonda') + (r ? ' hacia ' + r : ''), cont: 'Continúe', em: ' por ', chegou: d => 'Ha llegado a ' + d, destino: 'su destino', lado: { right: ', a la derecha', left: ', a la izquierda' } }
  };
  const idioma = id => IDIOMAS[id] || IDIOMAS[String(id || '').split('-')[0]] || IDIOMAS['pt-BR'];
  /* De que lado da rua fica o destino, olhando no sentido do último trecho: 'right' | 'left' | '' (em frente ou perto demais da linha para afirmar). */
  function ladoDoDestino(P, destino) {
    if (!destino || !Number.isFinite(destino.lat) || !Number.isFinite(destino.lon) || P.length < 2) return '';
    const a = P[P.length - 2], b = P[P.length - 1], k = Math.cos(b[1] * rad) * 111320, ky = 110540;
    const vx = (b[0] - a[0]) * k, vy = (b[1] - a[1]) * ky, dx = (destino.lon - b[0]) * k, dy = (destino.lat - b[1]) * ky, L = Math.hypot(vx, vy);
    if (L < 1) return ''; const lateral = (vx * dy - vy * dx) / L, frente = (vx * dx + vy * dy) / L; // lateral > 0 = à esquerda
    if (Math.abs(lateral) < 4 || Math.abs(lateral) < Math.abs(frente) * 0.5) return '';
    return lateral > 0 ? 'left' : 'right';
  }
  /* trecho: {pontos:[[lon,lat]...], segNomes, segMetros, segTempo}; opc.destino: texto do destino (ex.: "Parada 3"); opc.idioma: 'pt-BR' | 'en' | 'es'; opc.destinoPonto: {lat,lon} do endereço (para dizer o lado) */
  function gerar(trecho, opc) {
    const P = trecho.pontos, n = P.length - 1, o = opc || {}, I = idioma(o.idioma); if (n < 1) return [];
    const nome = i => trecho.segNomes[i] || '', rot = i => !!((trecho.segFlags && trecho.segFlags[i]) & 1);
    // pontos de corte: mudança de rua com curva perceptível OU curva forte (≥ 55°) mesmo na mesma rua; curvas suaves (<25°) não geram passo
    // rotatória (pacote com bandeiras): UM passo da entrada até a saída, sem cortes no meio
    const cortes = [0];
    for (let i = 1; i < n; i++) {
      if (rot(i) !== rot(i - 1)) { cortes.push(i); continue; } if (rot(i)) continue;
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
      if (rot(ini) && (k > 0 || ini === 0)) { // rotatória: conta as saídas que ficam para trás até a que a rota usa
        let passadas = 0; for (let i = ini; i < fim - 1; i++) if ((trecho.segSaidas && trecho.segSaidas[i]) > 0) passadas++;
        const saiu = fim < n, saida = saiu ? passadas + 1 : 0, depois = saiu ? nome(fim) : '';
        texto = I.rot(saida, depois); passos.push({ from_index: ini, to_index: fim, distance: dist, time: tempo, instruction: { text: texto, type: 'roundabout', modifier: '', roundabout_exit: saida || undefined, street_name: depois, streets: depois ? [depois] : [], transition_instruction: texto } });
        continue;
      }
      if (k > 0 && rot(ini - 1)) { tipo = 'new name'; modif = 'straight'; texto = I.cont + (rua ? I.em + rua : ''); } // logo depois da rotatória: só continua (a saída já foi dita)
      else if (k === 0) { tipo = 'depart'; texto = I.siga(rua); }
      else { const d = delta(rumo(P[ini - 1], P[ini]), rumo(P[ini], P[ini + 1])); modif = classe(d) || 'straight'; tipo = modif === 'straight' ? 'new name' : (modif === 'uturn' ? 'uturn' : 'turn'); texto = (I.txt[modif] || I.cont) + (rua ? I.em + rua : ''); }
      passos.push({ from_index: ini, to_index: fim, distance: dist, time: tempo, instruction: { text: texto, type: tipo, modifier: modif, street_name: rua, streets: rua ? [rua] : [], transition_instruction: texto } });
    }
    const ult = passos[passos.length - 1]; const chega = o.destino || I.destino;
    const lado = ladoDoDestino(P, o.destinoPonto), txtLado = lado && I.lado ? I.lado[lado] : '';
    passos.push({ from_index: n, to_index: n, distance: 0, time: 0, instruction: { text: I.chegou(chega) + txtLado, type: 'destination', modifier: lado, side: lado || undefined, street_name: ult ? ult.instruction.street_name : '', streets: [], transition_instruction: I.chegou(chega) + txtLado } });
    return passos;
  }
  return Object.freeze({ gerar, rumo, delta, ladoDoDestino });
});
