/* Radian — controle central de consumo de créditos (lógica pura, testável, sem I/O).
 * Estado serializável mantido por UM Durable Object (serialização garantida pelo Cloudflare → sem condição de corrida).
 * Nada aqui é publicado: o Worker de produção NÃO usa este arquivo até você autorizar. */

// Custo em CRÉDITOS (regras publicadas pelo Geoapify; ver docs/android/ETAPA-4). Arredonda sempre para cima.
export const custos = {
  geocodificacao: () => 1,
  rota: ({ pontos, detalhes = true }) => Math.max(1, Math.ceil(pontos) - 1) * (detalhes ? 2 : 1),
  planejador: ({ locais }) => { const n = Math.ceil(locais); return n * Math.min(n, 10); }
};

export const PADROES = Object.freeze({
  cotaDiariaOficial: 3000,      // plano gratuito do Geoapify (créditos/dia)
  fracaoOperacional: 0.90,      // teto preventivo = 2.700; os 300 restantes são a RESERVA DE SEGURANÇA
  alertas: [0.70, 0.85, 0.95],  // % do teto operacional
  maxSimultaneasGlobal: 4,
  maxSimultaneasPorUsuario: 2,
  tetoUsuarioDiaFracao: 0.20,   // um único usuário/IP não pode gastar mais de 20% do teto operacional por dia
  maxReqPorUsuarioMinuto: 30,
  leaseMs: 60_000,              // reserva expira sozinha (Worker que morreu não trava a fila)
  janelaDuplicadaMs: 15_000,
  maxCreditosPorChamada: 1500,  // recusa pedidos absurdos (ex.: planejador com centenas de locais)
  maxErrosGuardados: 50
});

export const diaUTC = t => new Date(t).toISOString().slice(0, 10);
export const mesUTC = t => new Date(t).toISOString().slice(0, 7);
export const segundosAteMeiaNoiteUTC = t => { const d = new Date(t); const prox = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); return Math.ceil((prox - t) / 1000); };

export function estadoInicial(agora) {
  return { v: 1, dia: diaUTC(agora), mes: mesUTC(agora), usadoDia: 0, usadoMes: 0, porTipoDia: {}, porUsuario: {}, reservas: {}, recentes: {},
    alertasDia: [], bloqueadoAteDia: null, erros: [], contadorReserva: 0 };
}

function virarDia(est, agora) {
  const d = diaUTC(agora);
  if (est.dia !== d) { est.dia = d; est.usadoDia = 0; est.porTipoDia = {}; est.porUsuario = {}; est.alertasDia = []; est.bloqueadoAteDia = null; est.recentes = {}; }
  const m = mesUTC(agora); if (est.mes !== m) { est.mes = m; est.usadoMes = 0; }
}
function expirarReservas(est, agora) {
  for (const [id, r] of Object.entries(est.reservas)) if (r.exp <= agora) { devolver(est, r); delete est.reservas[id]; registrarErro(est, agora, 'reserva_expirada', { tipo: r.tipo, creditos: r.creditos }); }
  for (const [k, t] of Object.entries(est.recentes)) if (agora - t > 3600_000) delete est.recentes[k];
}
function devolver(est, r) { est.usadoDia = Math.max(0, est.usadoDia - r.creditos); est.usadoMes = Math.max(0, est.usadoMes - r.creditos); est.porTipoDia[r.tipo] = Math.max(0, (est.porTipoDia[r.tipo] || 0) - r.creditos); const u = est.porUsuario[r.uid]; if (u) u.usadoDia = Math.max(0, u.usadoDia - r.creditos); }
export function registrarErro(est, agora, codigo, detalhe) { est.erros.push({ t: agora, codigo, ...(detalhe ? { detalhe } : {}) }); if (est.erros.length > PADROES.maxErrosGuardados) est.erros.shift(); }

export function tetoOperacional(cfg) { return Math.floor(cfg.cotaDiariaOficial * cfg.fracaoOperacional); }

/** Tenta reservar créditos ANTES de chamar o provedor. */
export function reservar(est, pedido, agora, cfgParcial) {
  const cfg = { ...PADROES, ...(cfgParcial || {}) };
  virarDia(est, agora); expirarReservas(est, agora);
  const { uid, tipo, creditos, chave } = pedido, teto = tetoOperacional(cfg);
  const negar = (motivo, extra) => { registrarErro(est, agora, 'negado:' + motivo, { tipo, uid }); return { ok: false, motivo, retryAfterS: motivo === 'duplicada_em_andamento' ? 2 : motivo === 'simultaneas' ? 3 : motivo === 'rajada' ? 20 : segundosAteMeiaNoiteUTC(agora), usadoDia: est.usadoDia, teto, modoAlternativo: 'local', ...extra }; };
  if (!Number.isFinite(creditos) || creditos <= 0) return negar('pedido_invalido');
  if (creditos > cfg.maxCreditosPorChamada) return negar('pedido_grande_demais');
  if (est.bloqueadoAteDia === est.dia) return negar('provedor_esgotado');
  const reservas = Object.values(est.reservas);
  if (chave && reservas.some(r => r.chave === chave)) return negar('duplicada_em_andamento');
  if (reservas.length >= cfg.maxSimultaneasGlobal) return negar('simultaneas');
  const u = est.porUsuario[uid] || (est.porUsuario[uid] = { usadoDia: 0, janela: [] });
  if (reservas.filter(r => r.uid === uid).length >= cfg.maxSimultaneasPorUsuario) return negar('simultaneas_usuario');
  u.janela = u.janela.filter(t => agora - t < 60_000);
  if (u.janela.length >= cfg.maxReqPorUsuarioMinuto) return negar('rajada');
  if (u.usadoDia + creditos > Math.floor(teto * cfg.tetoUsuarioDiaFracao)) return negar('limite_usuario_dia');
  if (est.usadoDia + creditos > teto) return negar('limite_diario');
  const id = 'r' + (++est.contadorReserva);
  est.reservas[id] = { uid, tipo, creditos, chave: chave || null, exp: agora + cfg.leaseMs };
  est.usadoDia += creditos; est.usadoMes += creditos; est.porTipoDia[tipo] = (est.porTipoDia[tipo] || 0) + creditos; u.usadoDia += creditos; u.janela.push(agora);
  const novos = []; for (const a of cfg.alertas) if (est.usadoDia >= a * teto && !est.alertasDia.includes(a)) { est.alertasDia.push(a); novos.push(a); }
  return { ok: true, reservaId: id, usadoDia: est.usadoDia, teto, restante: teto - est.usadoDia, alertas: novos };
}

/** Chamada ao provedor terminou. status = HTTP do provedor (0 = falha de rede antes de chegar). */
export function concluir(est, reservaId, status, agora) {
  virarDia(est, agora); const r = est.reservas[reservaId]; if (!r) return { ok: false, motivo: 'reserva_inexistente' };
  delete est.reservas[reservaId];
  if (status === 429) { est.bloqueadoAteDia = est.dia; registrarErro(est, agora, 'provedor_429', { tipo: r.tipo }); return { ok: true, cobrado: r.creditos, bloqueioAteMeiaNoite: true }; }
  if (status === 0 || status >= 500) { devolver(est, r); registrarErro(est, agora, 'falha_provedor_' + status, { tipo: r.tipo }); return { ok: true, cobrado: 0 }; }
  if (status >= 400) registrarErro(est, agora, 'erro_cliente_' + status, { tipo: r.tipo }); // 4xx: mantém a cobrança (conservador)
  return { ok: true, cobrado: r.creditos };
}

export function resumo(est, agora, cfgParcial) {
  const cfg = { ...PADROES, ...(cfgParcial || {}) }; virarDia(est, agora); const teto = tetoOperacional(cfg);
  return { dia: est.dia, usadoDia: est.usadoDia, tetoOperacional: teto, cotaOficial: cfg.cotaDiariaOficial, percentual: +(100 * est.usadoDia / teto).toFixed(1), reservaSeguranca: cfg.cotaDiariaOficial - teto,
    usadoMes: est.usadoMes, porTipoDia: est.porTipoDia, alertasDisparados: est.alertasDia, bloqueadoProvedor: est.bloqueadoAteDia === est.dia, emAndamento: Object.keys(est.reservas).length,
    topUsuarios: Object.entries(est.porUsuario).map(([u, x]) => ({ u: u.slice(0, 12), usadoDia: x.usadoDia })).sort((a, b) => b.usadoDia - a.usadoDia).slice(0, 5), ultimosErros: est.erros.slice(-10) };
}
