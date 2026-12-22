/* Aprendizado de ponto de entrega pelo GPS (Radian). INERTE por padrão: só roda se `PEMATO_PONTOS_URL` apontar para o Worker `radian-pontos`.
 * 1) Detecta que o entregador PAROU (alguns segundos, parado, GPS bom). Não depende de ele marcar "entregue".
 * 2) Associa a parada a UMA entrega da rota perto do ponto e confere, com o motor, que o local está NA RUA do endereço (marcou em outra rua → descarta).
 * 3) Guarda numa fila local (sem nome, sem telefone) e envia em lote só os pontos novos ou diferentes do que a base compartilhada já tem.
 * 4) Baixa os pontos compartilhados (delta) e os oferece ao geocoder: `pontoCompartilhado(parada)`.
 * Nada aparece na tela. Quem decide a promoção (2+ aparelhos) é o Worker. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RadianAprendizadoPonto = factory(root); })(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const CFG = { raioParadaM: 25, minSegundos: 20, maxPrecisaoM: 30, maxVelocidadeMs: 1.5, raioAceitoM: 80, folgaAmbiguaM: 15, lote: 40, minLote: 5, esperaMaxMs: 15 * 60e3, igualM: 10, maxFila: 500, maxBase: 30000, maxPaginas: 5, minAparelhosUso: 2 };
  const R = Math.PI / 180;
  const dist = (a, b) => { const dl = (b.lat - a.lat) * R, dn = (b.lon - a.lon) * R, h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(dn / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };
  const mediana = v => { const s = v.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /** Detector de parada. `amostra({lat,lon,at(ms),accuracy,velocidade})` devolve {lat,lon,inicio,fim,n} UMA vez por parada, ou null. */
  function criarDetector(opc) {
    const c = Object.assign({}, CFG, opc); let pts = [], emitido = false, rumoChegada = null;
    return { amostra(a) {
      if (!a || !Number.isFinite(a.lat) || !Number.isFinite(a.lon) || !Number.isFinite(a.at)) return null;
      if ((a.accuracy || 0) > c.maxPrecisaoM) return null;                       // GPS ruim: não decide nada
      if (Number.isFinite(a.velocidade) && a.velocidade > c.maxVelocidadeMs) { pts = [a]; emitido = false; if (Number.isFinite(a.rumo) && a.rumo >= 0) rumoChegada = a.rumo; return null; } // andando: guarda o sentido em que vinha
      if (pts.length) { const ref = { lat: mediana(pts.map(p => p.lat)), lon: mediana(pts.map(p => p.lon)) }; if (dist(ref, a) > c.raioParadaM) { pts = [a]; emitido = false; return null; } }
      pts.push(a); if (pts.length > 200) pts.shift();
      if (!emitido && (a.at - pts[0].at) / 1000 >= c.minSegundos && pts.length >= 3) { emitido = true; return { lat: mediana(pts.map(p => p.lat)), lon: mediana(pts.map(p => p.lon)), inicio: pts[0].at, fim: a.at, n: pts.length, rumo: rumoChegada, accuracy: mediana(pts.map(p => p.accuracy || 0)) }; }
      return null;
    }, reiniciar() { pts = []; emitido = false; rumoChegada = null; } };
  }

  /** Chave rua|número|CEP de uma parada (a mesma do Worker) e a rua do endereço. null se faltar rua, número ou CEP. */
  function chaveDaParada(G, C, parada) {
    const e = G.interpretarEndereco(String(parada.enderecoConsulta || parada.enderecoOriginal || '')), cep = e.cep || String(parada.cep || '').replace(/\D/g, '');
    const chave = C.chavePonto(G.normalizarLogradouro, e.logradouro, e.numero, cep); return chave ? { chave, rua: e.logradouro } : null;
  }

  /** A parada pertence a UMA entrega da rota? Considera as paradas com coordenada a até `raioAceitoM`; se duas entregas DIFERENTES ficam quase à mesma distância, é ambíguo → null. */
  function associarParada(evento, paradas, chaveDe, opc) {
    const c = Object.assign({}, CFG, opc), lista = [];
    for (const p of paradas || []) { const la = Number(p.latitude), lo = Number(p.longitude); if (!Number.isFinite(la) || !Number.isFinite(lo)) continue; const d = dist(evento, { lat: la, lon: lo }); if (d <= c.raioAceitoM) lista.push({ p, d }); }
    if (!lista.length) return null; lista.sort((a, b) => a.d - b.d);
    const k0 = chaveDe(lista[0].p); if (!k0) return null;
    for (const o of lista.slice(1)) { const k = chaveDe(o.p); if (o.d - lista[0].d < c.folgaAmbiguaM && (!k || k.chave !== k0.chave)) return null; }
    return { parada: lista[0].p, chave: k0.chave, rua: k0.rua, distM: lista[0].d };
  }

  /** Base compartilhada local (pontos já promovidos). `armazem` = {getItem,setItem} (localStorage). */
  function criarBase(armazem, nomeChave) {
    const NOME = nomeChave || 'radian_pontos_base_v1'; let m = null;
    const carregar = () => { if (m) return m; try { m = JSON.parse(armazem.getItem(NOME) || 'null') || { desde: 0, p: {} }; } catch (_) { m = { desde: 0, p: {} }; } return m; };
    const salvar = () => { try { armazem.setItem(NOME, JSON.stringify(m)); } catch (_) {} };
    return {
      obter(k) { const r = carregar().p[k]; return r ? { lat: r[0], lon: r[1], n: r[2] } : null; },
      desde() { return carregar().desde; },
      total() { return Object.keys(carregar().p).length; },
      aplicar(resposta) { const b = carregar(); if (!resposta || resposta.v !== 1 || !Array.isArray(resposta.pontos)) return 0; let n = 0;
        for (const x of resposta.pontos) { if (typeof x.k === 'string' && Number.isFinite(x.la) && Number.isFinite(x.lo)) { b.p[x.k] = [x.la, x.lo, x.n | 0, x.t | 0]; n++; } }
        const ks = Object.keys(b.p); if (ks.length > CFG.maxBase) ks.sort((a, z) => b.p[a][3] - b.p[z][3]).slice(0, ks.length - CFG.maxBase).forEach(k => delete b.p[k]);
        if (Number.isFinite(resposta.ate) && resposta.ate > b.desde) b.desde = resposta.ate; salvar(); return n; },
    };
  }

  /** Fila local de pontos a enviar. Um por chave (o último vale). */
  function criarFila(armazem, nomeChave) {
    const NOME = nomeChave || 'radian_pontos_fila_v1'; let f = null;
    const carregar = () => { if (f) return f; try { f = JSON.parse(armazem.getItem(NOME) || 'null') || { it: {}, prox: 0 }; } catch (_) { f = { it: {}, prox: 0 }; } return f; };
    const salvar = () => { try { armazem.setItem(NOME, JSON.stringify(f)); } catch (_) {} };
    return {
      adicionar(k, lat, lon, agora) { const q = carregar(); q.it[k] = [lat, lon, agora]; const ks = Object.keys(q.it); if (ks.length > CFG.maxFila) ks.sort((a, z) => q.it[a][2] - q.it[z][2]).slice(0, ks.length - CFG.maxFila).forEach(x => delete q.it[x]); salvar(); },
      tamanho() { return Object.keys(carregar().it).length; },
      lote(agora, forcar) { const q = carregar(), ks = Object.keys(q.it); if (!ks.length || agora < q.prox) return []; const velho = Math.min(...ks.map(k => q.it[k][2]));
        if (!forcar && ks.length < CFG.minLote && agora - velho < CFG.esperaMaxMs) return []; return ks.sort((a, z) => q.it[a][2] - q.it[z][2]).slice(0, CFG.lote).map(k => ({ k, la: q.it[k][0], lo: q.it[k][1] })); },
      limpar() { const q = carregar(); q.it = {}; salvar(); },
      concluir(itens) { const q = carregar(); for (const i of itens) delete q.it[i.k]; salvar(); },
      adiar(ate) { const q = carregar(); q.prox = ate; salvar(); },
    };
  }

  function idAnonimo(armazem, aleatorio) { let id = null; try { id = armazem.getItem('radian_disp_anonimo'); } catch (_) {}
    if (!id || id.length < 16) { const b = new Uint8Array(16); const fonte = aleatorio || (root && root.crypto) || (typeof globalThis !== 'undefined' && globalThis.crypto); if (fonte && fonte.getRandomValues) fonte.getRandomValues(b); else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256); id = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); try { armazem.setItem('radian_disp_anonimo', id); } catch (_) {} } return id; }

  /** Liga tudo. `dep`: {url, G, C, armazem, fetchFn, avaliarRua(lat,lon,nome)→{qualidade}, agora(), permitido()→boolean (escolha do entregador; false = não guarda nem envia nada)}. Sem `url`, devolve um controlador que não faz nada. */
  function iniciar(dep) {
    const nada = { ativo: false, amostra() {}, pontoCompartilhado() { return null; }, async atualizarBase() { return 0; }, async enviar() { return { enviados: 0 }; } };
    if (!dep || !dep.G || !dep.C || !dep.armazem || (!dep.url && !dep.local)) return nada;
    const agora = dep.agora || Date.now, url = String(dep.url || '').replace(/\/$/, ''), fetchFn = url ? (dep.fetchFn || (root && root.fetch && root.fetch.bind(root))) : null, local = dep.local || null; // sem url: só aprende no aparelho
    const base = criarBase(dep.armazem), fila = criarFila(dep.armazem), det = criarDetector(dep.detector), id = idAnonimo(dep.armazem);
    const chaveDe = p => chaveDaParada(dep.G, dep.C, p), permitido = () => { try { return typeof dep.permitido === 'function' ? dep.permitido() !== false : true; } catch (_) { return true; } }; let ocupado = false;
    async function tratar(ev, paradas) {
      const a = associarParada(ev, paradas, chaveDe); if (!a) return 'sem_parada';
      if (dep.exigirRua !== false) { if (typeof dep.avaliarRua !== 'function') return 'sem_motor'; let r = null; try { r = await dep.avaliarRua(ev.lat, ev.lon, a.rua); } catch (_) {} if (!r || r.qualidade !== 'alta') return 'rua_nao_confere'; }
      if (local) { try { local.registrar(a.chave, { lat: ev.lat, lon: ev.lon, rumo: ev.rumo, accuracy: ev.accuracy, at: ev.fim }); } catch (_) {} } // pino aprendido no próprio aparelho
      if (!url) return 'guardado_local';
      const ja = base.obter(a.chave); if (ja && dist({ lat: ja.lat, lon: ja.lon }, ev) <= CFG.igualM) return 'ja_conhecido';
      fila.adicionar(a.chave, Math.round(ev.lat * 1e6) / 1e6, Math.round(ev.lon * 1e6) / 1e6, agora()); return 'guardado';
    }
    return {
      ativo: true, base, fila, permitido, local,
      /** Pino aprendido NESTE aparelho para a parada (null se não houver). */
      pinoLocal(parada) { if (!local) return null; const k = chaveDe(parada); return k ? local.obter(k.chave) : null; },
      amostra(pos, paradas) { if (!permitido()) { det.reiniciar(); return null; } const ev = det.amostra(pos); if (ev) return tratar(ev, paradas).catch(() => 'erro'); return null; },
      pontoCompartilhado(parada) { const k = chaveDe(parada); if (!k) return null; const b = base.obter(k.chave); return b && b.n >= CFG.minAparelhosUso ? { lat: b.lat, lon: b.lon, n: b.n } : null; },
      async atualizarBase() { if (!fetchFn) return 0; let total = 0; for (let i = 0; i < CFG.maxPaginas; i++) { let r; try { r = await (await fetchFn(url + '/pontos/delta?desde=' + base.desde() + '&limite=1000')).json(); } catch (_) { break; } total += base.aplicar(r); if (!r || r.completo !== false) break; } return total; },
      async enviar(forcar) { if (!permitido()) { fila.limpar(); return { enviados: 0, desligado: true }; } if (!fetchFn || ocupado) return { enviados: 0 }; const t = agora(), itens = fila.lote(t, forcar); if (!itens.length) return { enviados: 0 }; ocupado = true;
        try { const r = await fetchFn(url + '/pontos/confirmar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: 1, d: id, itens }) });
          if (r.status === 200) { fila.concluir(itens); return { enviados: itens.length }; } if (r.status === 400) { fila.concluir(itens); return { enviados: 0, descartados: itens.length }; } fila.adiar(t + (r.status === 429 ? 6 * 3600e3 : 30 * 60e3)); return { enviados: 0, status: r.status };
        } catch (_) { fila.adiar(t + 30 * 60e3); return { enviados: 0, erro: true }; } finally { ocupado = false; } },
    };
  }
  return { CFG, dist, criarDetector, chaveDaParada, associarParada, criarBase, criarFila, idAnonimo, iniciar };
});
