/* Radian Engine em Web Worker: a malha viária, o cálculo de matriz, a otimização e o traçado ficam FORA da thread da interface.
 * Mensagens (todas com id): {tipo:'abrir', bytes, limiteMs} · {tipo:'calcular', pts, temFim, limiteMs} · {tipo:'cobre', pts} · {tipo:'fechar'}
 * Respostas: {id, ok:true, ...} | {id, ok:false, erro}. Progresso: {id, progresso:'texto'}. */
'use strict';
importScripts('radian-engine.js', 'manobras.js', 'mvt-vias.js');
let motor = null;
const E = self.RadianEngine;

function cobre(pts) { return pts.every(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && motor.snap(p.lat, p.lon, 200)); }

self.onmessage = (ev) => {
  const m = ev.data, id = m.id;
  const ok = (extra, transf) => self.postMessage(Object.assign({ id, ok: true }, extra), transf || []);
  try {
    if (m.tipo === 'abrir') {
      motor = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(m.bytes)));
      ok({ stats: motor.stats });
    } else if (m.tipo === 'fechar') {
      motor = null; ok({});
    } else if (!motor) {
      throw new Error('malha não aberta');
    } else if (m.tipo === 'cobre') {
      ok({ cobre: cobre(m.pts) });
    } else if (m.tipo === 'tracar') { // traça na ordem dada (recálculo de navegação)
      if (!cobre(m.pts)) { ok({ cobre: false }); return; }
      const legs = []; for (let i = 1; i < m.pts.length; i++) { const a = m.pts[i - 1], b = m.pts[i], leg = motor.rota(a.lat, a.lon, b.lat, b.lon); if (!leg) throw new Error('trecho sem caminho'); leg.passos = self.RadianManobras.gerar(leg, { destino: i === m.pts.length - 1 ? 'seu destino' : 'a parada ' + i }); legs.push(leg); }
      ok({ cobre: true, legs });
    } else if (m.tipo === 'inserir') {
      ok({ r: E.inserirParada(motor, m.pts, m.ordem, m.novo, { fim: m.fim, k: m.k, minPos: m.minPos, maxPos: m.maxPos }) });
    } else if (m.tipo === 'projetar') {
      ok({ r: motor.projetar(m.lat, m.lon, m.raio, m.rumo) });
    } else if (m.tipo === 'avaliar') { // precisão de cada ponto (rua, ambiguidade, nome do endereço)
      ok({ r: m.pts.map(p => motor.avaliarPonto(p.lat, p.lon, { nome: p.nome, raioM: m.raio })) });
    } else if (m.tipo === 'tile') { // tile vetorial offline z/x/y
      const V = self.RadianMvtVias, b = V.tileBox(m.z, m.x, m.y), mg = (b.e - b.w) * 0.05, minCls = m.z >= 14 ? 0 : m.z >= 12 ? 1 : 2;
      const u8 = V.codificar(motor.viasNaCaixa(b.w - mg, b.s - mg, b.e + mg, b.n + mg, minCls, 60000), m.z, m.x, m.y); ok({ bytes: u8.buffer }, [u8.buffer]);
    } else if (m.tipo === 'amostrar') { // pontos aleatórios que ficam sobre a malha (benchmark)
      let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, bb = m.bbox, cLa = (bb[0] + bb[2]) / 2, cLo = (bb[1] + bb[3]) / 2, pts = [];
      for (let t = 0; t < 5000 * (m.n + 1) && pts.length < m.n + 1; t++) { const la = cLa + (rnd() - .5) * .07, lo = cLo + (rnd() - .5) * .08; if (motor.snap(la, lo, 40)) pts.push({ lat: la, lon: lo }); }
      ok({ pts });
    } else if (m.tipo === 'linhas') { // ajudante: calcula só as origens pedidas da matriz esparsa e devolve a matriz parcial
      const mx = motor.matrizEsparsa(m.pts, E.vizinhasMatriz(m.pts.length), undefined, m.linhas);
      ok({ tempo: mx.tempo, metros: mx.metros, conhecido: mx.conhecido, nos: mx.nos }, [mx.tempo.buffer, mx.metros.buffer, mx.conhecido.buffer]);
    } else if (m.tipo === 'calcular') {
      if (!cobre(m.pts)) { ok({ cobre: false }); return; }
      const t0 = Date.now();
      self.postMessage({ id, progresso: 'matriz' });
      const mx = m.mx ? { n: m.pts.length, tempo: m.mx.tempo, metros: m.mx.metros, conhecido: m.mx.conhecido, nos: m.mx.nos } : motor.matrizEsparsa(m.pts, E.vizinhasMatriz(m.pts.length));
      const tMat = Date.now() - t0;
      self.postMessage({ id, progresso: 'otimizando' });
      const r = E.otimizarComRestricoes(motor, m.pts, mx, { temFim: !!m.temFim, limiteMs: m.limiteMs, ilsMs: m.ilsMs || 0, fixas: m.fixas, prioritarias: m.prioritarias });
      self.postMessage({ id, progresso: 'tracando' });
      // Percurso: sequência 0, ordem..., (fim)
      const seq = [0, ...r.ordem, ...(m.temFim ? [m.pts.length - 1] : [])];
      const legs = [];
      for (let i = 1; i < seq.length; i++) {
        const a = m.pts[seq[i - 1]], b = m.pts[seq[i]], leg = motor.rota(a.lat, a.lon, b.lat, b.lon, a.rumo, b.rumo);
        if (!leg) throw new Error('trecho sem caminho');
        leg.passos = self.RadianManobras.gerar(leg, { destino: i === seq.length - 1 ? 'seu destino' : 'a parada ' + i, destinoPonto: b });
        legs.push(leg);
      }
      // Precisão de cada parada (rua certa? rua paralela? ponto longe da rua?). Só devolve as que merecem confirmação do entregador.
      const precisao = []; m.pts.forEach((p, i) => { const a = motor.avaliarPonto(p.lat, p.lon, { nome: p.nome }); if (a.qualidade !== 'alta') precisao.push({ indice: i, qualidade: a.qualidade, motivo: a.motivo, rua: a.rua, distM: a.distM == null ? null : Math.round(a.distM) }); });
      ok({ cobre: true, precisao, ordem: r.ordem, custo: r.custo, exato: r.exato, restricoes: r.restrito ? { acrescimoPct: r.acrescimoPct, custoSemRestricoesS: Math.round(r.custoSemRestricoes), custoS: Math.round(r.custo) } : null, legs, ms: { matriz: tMat, otimizacao: r.ms, total: Date.now() - t0 } });
    } else throw new Error('mensagem desconhecida: ' + m.tipo);
  } catch (e) { self.postMessage({ id, ok: false, erro: String(e && e.message || e) }); }
};
