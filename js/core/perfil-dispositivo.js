/* Radian — perfil adaptativo de desempenho (Leve / Equilibrado / Alta performance).
 * Escolhe automaticamente pelo que o aparelho informa (RAM, núcleos, rede, economia de dados/movimento) e permite escolha manual.
 * NENHUM perfil altera a precisão da roteirização, a leitura de pacotes ou a segurança da navegação: só mexe em gráficos, cache e frequência.
 * A RAM vem de navigator.deviceMemory (arredondada pelo navegador: 0.25…8) ou de `info.ramMB` quando o shell Android informar o valor real. */
(function (raiz, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else raiz.RadianPerfil = fab(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PERFIS = Object.freeze({
    leve: { id: 'leve', mapa: { simplificado: true, animacoes: false, sombras: false, inclinacao3D: false, fpsAlvo: 30, maxPinosDesenhados: 150, agruparPinos: true, tileCacheMB: 24 },
      dados: { ruasEmCache: 24, loteProcessamento: 40, ordenarEmWorker: true, ajudantesMotor: 0, limiteOtimizacaoMs: 2000, ilsMs: 1500, historicoEmPagina: 30 }, gps: { parado: 15000, andando: 3000, navegando: 1000, telaApagada: 10000 } },
    equilibrado: { id: 'equilibrado', mapa: { simplificado: false, animacoes: true, sombras: false, inclinacao3D: false, fpsAlvo: 30, maxPinosDesenhados: 400, agruparPinos: true, tileCacheMB: 64 },
      dados: { ruasEmCache: 64, loteProcessamento: 120, ordenarEmWorker: true, ajudantesMotor: 0, limiteOtimizacaoMs: 3000, ilsMs: 3000, historicoEmPagina: 60 }, gps: { parado: 10000, andando: 2000, navegando: 1000, telaApagada: 8000 } },
    alto: { id: 'alto', mapa: { simplificado: false, animacoes: true, sombras: true, inclinacao3D: true, fpsAlvo: 60, maxPinosDesenhados: 1000, agruparPinos: false, tileCacheMB: 160 },
      dados: { ruasEmCache: 160, loteProcessamento: 300, ordenarEmWorker: true, ajudantesMotor: 3, limiteOtimizacaoMs: 4000, ilsMs: 6000, historicoEmPagina: 120 }, gps: { parado: 8000, andando: 1500, navegando: 1000, telaApagada: 6000 } }
  });
  const ORDEM = ['leve', 'equilibrado', 'alto'];
  /** info: { ramMB?, deviceMemoryGB?, nucleos?, reduzirMovimento?, economiaDados?, redeEfetiva?, pouquissimaMemoria? } */
  function detectar(info) {
    const i = info || {}, ram = i.ramMB != null ? i.ramMB : (i.deviceMemoryGB != null ? i.deviceMemoryGB * 1024 : null), nuc = i.nucleos || null; let nivel = 'equilibrado', motivo = [];
    if (ram != null) { if (ram <= 3072) { nivel = 'leve'; motivo.push('RAM ≤ 3 GB'); } else if (ram >= 6144) { nivel = nuc != null && nuc < 8 ? 'equilibrado' : 'alto'; motivo.push(nivel === 'alto' ? 'RAM ≥ 6 GB e ≥ 8 núcleos' : 'RAM ≥ 6 GB mas poucos núcleos'); } else motivo.push('RAM intermediária'); } else motivo.push('RAM desconhecida → equilibrado');
    if (nuc != null && nuc <= 4 && nivel === 'equilibrado' && (ram == null || ram < 6144)) { nivel = 'leve'; motivo.push('≤ 4 núcleos'); }
    if (i.reduzirMovimento || i.economiaDados) { nivel = 'leve'; motivo.push('economia/movimento reduzido pedido pelo sistema'); }
    if (i.pouquissimaMemoria) { nivel = 'leve'; motivo.push('pouca memória livre'); }
    return { nivel, motivo };
  }
  /** Gerenciador: escolha manual vence a automática; pressão de memória rebaixa um nível (e só volta quando o usuário/app reavaliar). */
  function criar(info, armazem) {
    const mem = armazem || { get: () => null, set: () => {} }; let manual = mem.get('radian_perfil'), rebaixos = 0, auto = detectar(info);
    const nivelEfetivo = () => { const base = manual && PERFIS[manual] ? manual : auto.nivel; return ORDEM[Math.max(0, ORDEM.indexOf(base) - (manual ? 0 : rebaixos))]; };
    return {
      atual: () => PERFIS[nivelEfetivo()], automatico: () => auto, manual: () => manual || null,
      escolher: id => { if (id === 'auto' || !id) { manual = null; mem.set('radian_perfil', ''); } else if (PERFIS[id]) { manual = id; mem.set('radian_perfil', id); } else throw new Error('perfil_invalido'); rebaixos = 0; },
      /** chamado em onTrimMemory/onLowMemory do Android ou no evento de memória do navegador */
      pressaoDeMemoria: () => { if (!manual && nivelEfetivo() !== 'leve') rebaixos++; return PERFIS[nivelEfetivo()]; },
      reavaliar: novaInfo => { auto = detectar(novaInfo || info); rebaixos = 0; return auto; },
      /** Intervalo do GPS (ms) conforme a situação — o menor consumo possível sem perder a navegação */
      intervaloGps: ({ navegando, emMovimento, telaApagada }) => { const g = PERFIS[nivelEfetivo()].gps; return navegando ? g.navegando : telaApagada ? g.telaApagada : emMovimento ? g.andando : g.parado; }
    };
  }
  return { PERFIS, detectar, criar };
});
