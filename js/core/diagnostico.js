/* Diagnóstico do APK experimental: coleta tempos, memória e precisão de GPS e monta um relatório técnico ANONIMIZADO.
 * O relatório só contém números e rótulos fixos: nunca endereços, coordenadas, códigos de pacote, nomes, e-mails ou credenciais. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.RadianDiagnostico = api; })(typeof globalThis !== 'undefined' ? globalThis : null, function () {
  'use strict';
  const num = (x, casas = 1) => { if (x == null || x === '') return null; const v = Number(x); return Number.isFinite(v) ? +v.toFixed(casas) : null; };
  const enumOu = (v, lista, padrao) => (lista.includes(v) ? v : padrao);
  const pct = (a, q) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
  const NIVEIS = ['alta', 'media', 'baixa', 'ambigua', 'nenhuma'], PERFIS = ['leve', 'equilibrado', 'alto'];
  function criar(info) {
    const i = info || {}, testes = [], otim = [], geo = [], gps = [], mem = [], eventos = { semGps: 0, semInternet: 0, recuperacoes: 0, recalculos: 0 };
    const lim = (a, max) => { if (a.length > max) a.splice(0, a.length - max); };
    return {
      registrarOtimizacao(r) { otim.push({ paradas: num(r.pontos, 0), geocodificacaoMs: num(r.geocodificacaoMs, 0), matrizMs: num(r.matrizMs, 0), otimizacaoMs: num(r.otimMs, 0), totalMs: num(r.totalMs, 0), km: num(r.metros / 1000), minutos: num(r.tempoS / 60), perfil: enumOu(r.perfil, PERFIS, null), exato: r.exato === true, restricoes: r.restricoes ? { acrescimoPct: num(r.restricoes.acrescimoPct) } : null }); lim(otim, 50); },
      registrarGeocodificacao(r) { geo.push({ ms: num(r.ms, 2), nivel: enumOu(r.nivel, NIVEIS, 'nenhuma'), ok: r.ok === true }); lim(geo, 2000); },
      /* Testes guiados (bateria automática): só nomes fixos e números/enums; nunca texto livre. */
      registrarTeste(nome, d) { const NOMES = ['sequenciador', 'geocoder', 'sessao', 'importacao', 'otimizacao']; if (!NOMES.includes(nome) || !d || typeof d !== 'object') return; const o = { teste: nome, em: new Date().toISOString().slice(0, 16) + 'Z' }; for (const [k, v] of Object.entries(d)) { if (!/^[a-zA-Z0-9]{1,30}$/.test(k)) continue; if (typeof v === 'number') { const n = num(v, 2); if (n != null) o[k] = n; } else if (typeof v === 'string' && /^[a-zA-Z0-9_.-]{1,20}$/.test(v)) o[k] = v; else if (typeof v === 'boolean') o[k] = v; } testes.push(o); lim(testes, 200); return o; },
      testesSalvos() { return testes.slice(); },
      restaurarTestes(arr) { if (!Array.isArray(arr)) return; for (const t of arr) if (t && typeof t === 'object' && t.teste) { const { teste, em, ...resto } = t; const o = this.registrarTeste(teste, resto); if (o && typeof em === 'string' && /^[0-9TZ:-]{10,20}$/.test(em)) o.em = em; } },
      registrarGps(accuracyM) { const a = num(accuracyM); if (a != null && a >= 0) { gps.push(a); lim(gps, 2000); } },
      registrarMemoria(m) { mem.push({ t: Date.now(), jsMB: num(m.jsMB), nativoMB: num(m.nativoMB) }); lim(mem, 240); },
      evento(nome) { if (nome in eventos) eventos[nome]++; },
      relatorio() {
        const tg = geo.map(x => x.ms), niveis = {}; NIVEIS.forEach(n => { niveis[n] = geo.filter(x => x.nivel === n).length; });
        const m0 = mem[0], m1 = mem[mem.length - 1], horas = m1 && m0 ? (m1.t - m0.t) / 3600000 : 0, nat = mem.map(x => x.nativoMB).filter(x => x != null), js = mem.map(x => x.jsMB).filter(x => x != null);
        return {
          esquema: 'radian-diagnostico-1', gerado: new Date().toISOString().slice(0, 16) + 'Z', aviso: 'Sem endereços, coordenadas, códigos de pacote, nomes ou credenciais.',
          app: { versao: String(i.versao || '').slice(0, 40), plataforma: String(i.plataforma || '').slice(0, 40), aparelho: String(i.aparelho || '').slice(0, 60) },
          hardware: { ramGB: num(i.ramGB), nucleos: num(i.nucleos, 0), perfil: enumOu(i.perfil, PERFIS, null) },
          otimizacoes: otim.slice(), geocodificacao: { consultas: geo.length, p50Ms: num(pct(tg, 0.5), 2), p90Ms: num(pct(tg, 0.9), 2), porNivel: niveis },
          gps: { amostras: gps.length, precisaoMedianaM: num(pct(gps, 0.5)), precisaoP90M: num(pct(gps, 0.9)), pior: gps.length ? num(Math.max(...gps)) : null, acima30mPct: gps.length ? num(100 * gps.filter(x => x > 30).length / gps.length) : null },
          memoria: { amostras: mem.length, nativoMB: { min: nat.length ? Math.min(...nat) : null, max: nat.length ? Math.max(...nat) : null, ultimo: nat.length ? nat[nat.length - 1] : null }, jsMB: { min: js.length ? Math.min(...js) : null, max: js.length ? Math.max(...js) : null, ultimo: js.length ? js[js.length - 1] : null }, crescimentoNativoMBporHora: horas >= 0.25 && nat.length > 1 ? num((nat[nat.length - 1] - nat[0]) / horas) : null },
          testes: testes.slice(),
          eventos: Object.assign({}, eventos)
        };
      },
      texto() { const r = this.relatorio(), o = r.otimizacoes[r.otimizacoes.length - 1]; return [`Radian ${r.app.versao} · perfil ${r.hardware.perfil || '?'} · ${r.hardware.ramGB ?? '?'} GB`, o ? `Última otimização: ${o.paradas} paradas · matriz ${o.matrizMs} ms · otimização ${o.otimizacaoMs} ms · total ${o.totalMs} ms · ${o.km} km · ${o.minutos} min` : 'Nenhuma otimização ainda', `Geocodificação: ${r.geocodificacao.consultas} consultas · p50 ${r.geocodificacao.p50Ms ?? '—'} ms`, `GPS: ${r.gps.amostras} amostras · mediana ${r.gps.precisaoMedianaM ?? '—'} m · p90 ${r.gps.precisaoP90M ?? '—'} m`, `Memória nativa: ${r.memoria.nativoMB.ultimo ?? '—'} MB (máx ${r.memoria.nativoMB.max ?? '—'}) · heap JS ${r.memoria.jsMB.ultimo ?? '—'} MB`].join('\n'); }
    };
  }
  return Object.freeze({ criar });
});
