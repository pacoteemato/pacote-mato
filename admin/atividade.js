// Radian — Painel do Dono: atividade por pessoa (quando entrou, quando saiu e o que pagou).
// A parte de cálculo não mexe na tela e é testada em tests/admin-atividade.test.cjs.
(function (global) {
  'use strict';
  const DIA = 86400000;
  const so = v => String(v ?? '').replace(/\D/g, '');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function hora(v) {
    if (v && typeof v.toMillis === 'function') return v.toMillis();
    if (v && v.seconds) return Number(v.seconds) * 1000;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
    const d = Date.parse(v || '');
    return Number.isFinite(d) ? d : 0;
  }
  const lista = v => (Array.isArray(v) ? v : []).map(hora).filter(n => n > 0).sort((a, b) => a - b);
  const mesmoNumero = (a, b) => { a = so(a); b = so(b); return !!a && !!b && a.slice(-11) === b.slice(-11); };
  const idDe = u => String(u?.whatsapp || u?.id || '');

  // Cada entrada vira uma sessão; a saída é a primeira saída registrada depois dela e antes da próxima entrada.
  function sessoes(u) {
    let entradas = lista(u?.entradasRecentes);
    let saidas = lista(u?.saidasRecentes);
    if (!entradas.length && hora(u?.ultimoLoginEm)) entradas = [hora(u.ultimoLoginEm)];
    if (!saidas.length && hora(u?.ultimaSaidaEm)) saidas = [hora(u.ultimaSaidaEm)];
    const atividade = hora(u?.ultimoAcessoAppEm);
    return entradas.map((entrou, i) => {
      const proxima = entradas[i + 1] || Infinity;
      const saiu = saidas.find(s => s >= entrou && s < proxima) || 0;
      const ultima = i === entradas.length - 1;
      const fim = saiu || (ultima && atividade >= entrou ? atividade : 0);
      return { entrou, saiu, ultimaAtividade: saiu ? 0 : (ultima ? atividade : 0), duracaoMs: fim ? fim - entrou : 0 };
    }).reverse();
  }
  function pagamentosDe(u, todos) {
    return (todos || []).filter(p => mesmoNumero(p.whatsapp, u?.whatsapp || u?.id)).sort((a, b) => hora(b.timestamp || b.data) - hora(a.timestamp || a.data));
  }
  const totalPago = ps => ps.reduce((s, p) => s + Number(p.valor ?? p.amount ?? 0), 0);
  function resumo(u, pagamentos) {
    const s = sessoes(u), p = pagamentosDe(u, pagamentos);
    return { id: idDe(u), email: String(u?.email || ''), sessoes: s, pagamentos: p, totalPago: totalPago(p), ultimaEntrada: s[0]?.entrou || 0, ultimaSaida: s.find(x => x.saiu)?.saiu || 0, ultimaAtividade: hora(u?.ultimoAcessoAppEm) };
  }

  const fmt = n => n ? new Date(n).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
  const dinheiro = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  function duracao(ms) {
    if (!ms || ms < 60000) return ms ? 'menos de 1 min' : '—';
    const m = Math.round(ms / 60000), h = Math.floor(m / 60);
    return h ? `${h} h ${m % 60} min` : `${m} min`;
  }
  function cartao(r) {
    const linhas = r.sessoes.map(s => `<tr><td>${fmt(s.entrou)}</td><td>${s.saiu ? fmt(s.saiu) : (s.ultimaAtividade ? `sem saída · ativo até ${fmt(s.ultimaAtividade)}` : 'sem saída registrada')}</td><td>${duracao(s.duracaoMs)}</td></tr>`).join('');
    const pagas = r.pagamentos.map(p => `<tr><td>${esc(p.data || fmt(hora(p.timestamp)))}</td><td>${esc(p.plano || '')}</td><td class="num">${dinheiro(p.valor ?? p.amount)}</td></tr>`).join('');
    return `<details class="atv"><summary><div class="atv-quem"><strong>${esc(r.id || r.email || 'Conta')}</strong><small>${esc(r.email)}</small></div>
      <div class="atv-res"><span>Entrou <b>${fmt(r.ultimaEntrada)}</b></span><span>Saiu <b>${fmt(r.ultimaSaida)}</b></span><span>Pagou <b>${dinheiro(r.totalPago)}</b></span></div></summary>
      <div class="atv-corpo"><h4>Entradas e saídas</h4>${linhas ? `<table><thead><tr><th>Entrou</th><th>Saiu</th><th>Tempo</th></tr></thead><tbody>${linhas}</tbody></table>` : '<p class="muted">Nenhuma entrada registrada ainda. O registro começa quando a pessoa usar a versão nova do app.</p>'}
      <h4>Pagamentos <small>${r.pagamentos.length} · total ${dinheiro(r.totalPago)}</small></h4>${pagas ? `<table><thead><tr><th>Data</th><th>Plano</th><th class="num">Valor</th></tr></thead><tbody>${pagas}</tbody></table>` : '<p class="muted">Nenhum pagamento registrado para esta pessoa.</p>'}</div></details>`;
  }
  function renderizar(dados, busca) {
    const raiz = document.getElementById('atividadeLista');
    if (!raiz) return;
    const q = String(busca ?? document.getElementById('atividadeBusca')?.value ?? '').toLowerCase().trim();
    const rs = (dados?.usuarios || []).map(u => resumo(u, dados.pagamentos)).filter(r => !q || `${r.id} ${r.email}`.toLowerCase().includes(q))
      .sort((a, b) => Math.max(b.ultimaEntrada, b.ultimaAtividade) - Math.max(a.ultimaEntrada, a.ultimaAtividade));
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const agora = Date.now(), mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('atvHoje', rs.filter(r => r.ultimaEntrada >= hoje.getTime()).length);
    set('atvOnline', rs.filter(r => r.ultimaAtividade >= agora - 15 * 60000 && !(r.ultimaSaida > r.ultimaEntrada)).length);
    set('atvMes', dinheiro(rs.reduce((s, r) => s + totalPago(r.pagamentos.filter(p => hora(p.timestamp || p.data) >= mes.getTime())), 0)));
    raiz.innerHTML = rs.map(cartao).join('') || '<p class="muted">Nenhuma pessoa encontrada.</p>';
  }
  global.PemAdminAtividade = { sessoes, pagamentosDe, totalPago, resumo, renderizar, duracao, _hora: hora };
  if (typeof module !== 'undefined') module.exports = global.PemAdminAtividade;
})(typeof window !== 'undefined' ? window : globalThis);
