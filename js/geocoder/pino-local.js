/* Pinos aprendidos NO APARELHO (sem servidor, sem custo): onde o entregador realmente parou para cada endereço.
 * - Cada parada boa (GPS bom, parado, na rua do endereço) vira uma amostra { lat, lon, rumo de chegada, precisão, hora }.
 * - O pino fica "provisório" com 1 amostra e "confirmado" quando 2+ amostras concordam (até 25 m da mediana). Amostras fora disso são ignoradas.
 * - O rumo de chegada diz em que PISTA ele estava (avenida de pista dupla): na próxima rota a parada vai para a via nesse sentido.
 * - Tudo fica no aparelho (localStorage). Dá para exportar/importar o arquivo e apagar tudo.
 * Chave do endereço = a mesma do ponto colaborativo (rua|número|CEP normalizados). */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RadianPinoLocal = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CFG = { raioConcordaM: 25, minConfirmar: 2, maxAmostras: 8, maxPinos: 5000 };
  const R = Math.PI / 180;
  const dist = (a, b) => { const dl = (b.lat - a.lat) * R, dn = (b.lon - a.lon) * R, h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(dn / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };
  const mediana = v => { const s = v.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  /* média de ângulos (rumo): soma de vetores; null se não houver rumo ou se os rumos discordam (vetor curto) */
  function rumoMedio(lista) { let x = 0, y = 0, n = 0; for (const r of lista) if (Number.isFinite(r)) { x += Math.sin(r * R); y += Math.cos(r * R); n++; } if (!n) return null; const L = Math.hypot(x, y) / n; if (L < 0.7) return null; return (Math.atan2(x, y) / R + 360) % 360; }

  /** Resumo de um endereço: centro das amostras que concordam, rumo e situação. */
  function resumir(amostras, opc) {
    const c = Object.assign({}, CFG, opc); if (!amostras || !amostras.length) return null;
    const ref = { lat: mediana(amostras.map(a => a.la)), lon: mediana(amostras.map(a => a.lo)) };
    const boas = amostras.filter(a => dist(ref, { lat: a.la, lon: a.lo }) <= c.raioConcordaM); if (!boas.length) return null;
    const lat = mediana(boas.map(a => a.la)), lon = mediana(boas.map(a => a.lo));
    return { lat, lon, rumo: rumoMedio(boas.map(a => a.r)), n: boas.length, total: amostras.length, status: boas.length >= c.minConfirmar ? 'confirmado' : 'provisorio', atualizadoEm: Math.max(...amostras.map(a => a.t || 0)) };
  }

  function criar(armazem, nomeChave, opc) {
    const NOME = nomeChave || 'radian_pinos_locais_v1', c = Object.assign({}, CFG, opc); let m = null;
    const carregar = () => { if (m) return m; try { m = JSON.parse(armazem.getItem(NOME) || 'null') || { v: 1, p: {} }; } catch (_) { m = { v: 1, p: {} }; } if (!m.p) m.p = {}; return m; };
    const salvar = () => { try { armazem.setItem(NOME, JSON.stringify(m)); } catch (_) {} };
    return {
      /** Guarda uma amostra. ev: { lat, lon, rumo?, accuracy?, at? }. Devolve o resumo atualizado. */
      registrar(chave, ev) {
        if (!chave || !ev || !Number.isFinite(ev.lat) || !Number.isFinite(ev.lon)) return null; const b = carregar();
        const a = { la: Math.round(ev.lat * 1e6) / 1e6, lo: Math.round(ev.lon * 1e6) / 1e6, r: Number.isFinite(ev.rumo) ? Math.round(ev.rumo) : null, p: Number.isFinite(ev.accuracy) ? Math.round(ev.accuracy) : null, t: Number.isFinite(ev.at) ? ev.at : Date.now() };
        const lista = (b.p[chave] = b.p[chave] || []); lista.push(a); if (lista.length > c.maxAmostras) lista.splice(0, lista.length - c.maxAmostras);
        const ks = Object.keys(b.p); if (ks.length > c.maxPinos) ks.sort((x, z) => Math.max(...b.p[x].map(q => q.t)) - Math.max(...b.p[z].map(q => q.t))).slice(0, ks.length - c.maxPinos).forEach(k => delete b.p[k]);
        salvar(); return resumir(lista, c);
      },
      obter(chave) { const l = carregar().p[chave]; return l ? resumir(l, c) : null; },
      contar() { let conf = 0, prov = 0; for (const l of Object.values(carregar().p)) { const r = resumir(l, c); if (!r) continue; if (r.status === 'confirmado') conf++; else prov++; } return { confirmados: conf, provisorios: prov }; },
      apagar(chave) { const b = carregar(); delete b.p[chave]; salvar(); },
      apagarTudo() { m = { v: 1, p: {} }; salvar(); },
      exportar() { return JSON.stringify({ tipo: 'radian-pinos', v: 1, em: Date.now(), p: carregar().p }); },
      /** Junta um arquivo exportado (não apaga nada; amostras repetidas não duplicam). Devolve quantos endereços entraram/mudaram. */
      importar(texto) {
        let j; try { j = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch (_) { throw new Error('arquivo_invalido'); }
        if (!j || j.tipo !== 'radian-pinos' || j.v !== 1 || typeof j.p !== 'object') throw new Error('arquivo_invalido');
        const b = carregar(); let n = 0;
        for (const [k, lista] of Object.entries(j.p)) { if (!Array.isArray(lista)) continue; const atual = (b.p[k] = b.p[k] || []), ja = new Set(atual.map(a => a.la + ',' + a.lo + ',' + a.t)); let mudou = false;
          for (const a of lista) if (a && Number.isFinite(a.la) && Number.isFinite(a.lo) && !ja.has(a.la + ',' + a.lo + ',' + a.t)) { atual.push({ la: a.la, lo: a.lo, r: Number.isFinite(a.r) ? a.r : null, p: Number.isFinite(a.p) ? a.p : null, t: Number.isFinite(a.t) ? a.t : 0 }); mudou = true; }
          atual.sort((x, z) => x.t - z.t); if (atual.length > c.maxAmostras) atual.splice(0, atual.length - c.maxAmostras); if (mudou) n++; }
        salvar(); return n;
      },
    };
  }
  return { CFG, resumir, rumoMedio, criar };
});
