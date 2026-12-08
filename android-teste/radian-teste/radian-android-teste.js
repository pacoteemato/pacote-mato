/* Radian Teste — painel de diagnóstico e integração dos módulos locais (Engine, Geocoder, Maps, Perfis) DENTRO do app.
 * Só existe na variante "Radian Teste". Botão flutuante "R" abre o painel. Tudo roda no aparelho; só o download de pacotes usa rede (opcional). */
(function () {
  'use strict';
  const BASE = 'radian-teste/mod/'; const MODS = ['locales.js', 'gps-nativo.js', 'mvt-vias.js', 'rtiles.js', 'radian-engine.js', 'radian-geocoder.js', 'indice-compacto.js', 'radian-maps.js', 'perfil-dispositivo.js', 'diagnostico.js'];
  /* Diagnóstico (só números; relatório anonimizado): ver js/core/diagnostico.js */
  let DIAG = null; const diag = () => DIAG || (DIAG = RadianDiagnostico.criar({ versao: '0.9.5-radian-teste', plataforma: window.Android && Android.aparelhoInfo ? String(Android.aparelhoInfo()).split(' / ')[1] : 'web', aparelho: window.Android && Android.aparelhoInfo ? String(Android.aparelhoInfo()).split(' / ')[0] : 'web', ramGB: navigator.deviceMemory, nucleos: navigator.hardwareConcurrency, perfil: ESTADO.perfil && ESTADO.perfil.atual().id }));
  let geoMsAcum = 0;
  const ESTADO = { perfil: null, maps: null, geo: null, motor: null, regiaoGeo: null, regiaoMalha: null };
  const $ = (t, a, h) => { const e = document.createElement(t); if (a) Object.assign(e, a); if (h != null) e.innerHTML = h; return e; };
  const sha256 = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-256', u))].map(b => b.toString(16).padStart(2, '0')).join('');
  const fmt = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';
  // armazém em IndexedDB (blocos de mapa ficam fora do localStorage e não duplicam em memória)
  const bd = () => new Promise((ok, er) => { const r = indexedDB.open('radian-mapas', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => er(r.error); });
  const tx = async (modo, f) => { const d = await bd(); return new Promise((ok, er) => { const t = d.transaction('kv', modo), s = t.objectStore('kv'), r = f(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => er(t.error); }); };
  const armazem = { get: k => tx('readonly', s => s.get(k)), put: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)), lista: p => tx('readonly', s => s.getAllKeys()).then(ks => ks.filter(k => k.startsWith(p))) };
  const rede = { buscar: async (url, { inicio, fim }) => { const h = inicio === undefined ? {} : { Range: `bytes=${inicio}-${fim}` }; const r = await fetch(url, { headers: h, cache: 'no-store' }); if (!r.ok && r.status !== 206) throw new Error('HTTP ' + r.status); return new Uint8Array(await r.arrayBuffer()); } };
  const carregar = src => new Promise((ok, er) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => er(new Error('falhou ' + src)); document.head.appendChild(s); });
  async function iniciar() {
    for (const m of MODS) await carregar(BASE + m);
    const info = { deviceMemoryGB: navigator.deviceMemory, nucleos: navigator.hardwareConcurrency, reduzirMovimento: matchMedia('(prefers-reduced-motion: reduce)').matches, economiaDados: !!(navigator.connection && navigator.connection.saveData) };
    ESTADO.info = info; ESTADO.perfil = RadianPerfil.criar(info, { get: k => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) });
    ESTADO.maps = RadianMaps.criar({ rede, armazem, sha256, aoMudar: (id, e) => atualizarRegiao(id, e) });
    ligarMapaOffline(); ligarGpsNativo(); window.RadianTeste = ESTADO; ESTADO.usar = usar; ESTADO.registrarGlobais = registrarGlobais;
    ESTADO.autoAbrir = async () => { for (const e of (await ESTADO.maps.instalados()).sort((x, y) => (/rtiles$/.test(y.arquivo) ? 1 : 0) - (/rtiles$/.test(x.arquivo) ? 1 : 0))) if (e.completo && !((/rgeo2$/.test(e.arquivo) && (ESTADO.geo || ESTADO.geoNativo)) || (/rgraph$/.test(e.arquivo) && ESTADO.motor) || (/rtiles$/.test(e.arquivo) && ESTADO.tiles))) { try { await usar(e); } catch (err) { escreve('falha ao abrir ' + e.id + ': ' + err.message); } } };
  }
  function entrarLocal() { localStorage.setItem('rt_local', '1'); const st = document.getElementById('rt-gate') || document.head.appendChild($('style', { id: 'rt-gate' }, '#telaBloqueio{display:none!important}')); try { window.usuarioAtualZap = 'teste-radian'; aplicarAcessoAtivo('teste-radian', { teste: true }); } catch (e) { console.warn('entrarLocal', e); } }
  let painel, log;
  const escreve = (m) => { if (log) { log.textContent = m + '\n' + log.textContent.slice(0, 3000); } console.log('[RadianTeste]', m); };
  function atualizarRegiao(id, e) { const el = document.getElementById('rt-prog-' + id); if (el && e.progresso != null) el.textContent = (e.progresso * 100).toFixed(0) + '% ' + (e.tipo || ''); if (e.tipo === 'concluido' || e.tipo === 'excluido') listar(); }
  async function listar() {
    const caixa = document.getElementById('rt-regioes'); if (!caixa) return; const url = document.getElementById('rt-cat').value.trim(); localStorage.setItem('rt_catalogo', url); caixa.innerHTML = '';
    try { ESTADO.maps.__url = url; const cat = await (async () => JSON.parse(new TextDecoder().decode(await rede.buscar(url, {}))))(); cat.regioes.forEach(r => (r.url = new URL(r.url, url).href)); ESTADO.catalogo = cat;
      for (const r of cat.regioes) { const est = await ESTADO.maps.estado(r.id), p = await ESTADO.maps.plano(r), inst = est && est.completo; const d = $('div', { className: 'rt-reg' }, `<b>${r.nome}</b> <small>v${r.versao}</small><br><small>${inst ? 'instalado (' + fmt(r.bytes) + ')' : p.texto}</small> <span id="rt-prog-${r.id}"></span><br>`);
        const b1 = $('button', { textContent: inst ? 'Atualizar' : 'Baixar' }), b2 = $('button', { textContent: 'Pausar' }), b3 = $('button', { textContent: 'Excluir' }), b4 = $('button', { textContent: 'Usar' });
        b1.onclick = async () => { escreve('baixando ' + r.id + '…'); const t = performance.now(); const res = await ESTADO.maps.baixar(r); escreve(r.id + ': ' + JSON.stringify(res) + ' em ' + ((performance.now() - t) / 1000).toFixed(1) + ' s'); listar(); };
        b2.onclick = () => ESTADO.maps.pausar(r.id); b3.onclick = async () => { await ESTADO.maps.excluir(r.id); listar(); }; b4.onclick = () => usar(r); d.append(b1, b2, b3, b4); caixa.appendChild(d); }
    } catch (e) { caixa.textContent = 'Sem catálogo (' + e.message + '). Offline: pacotes já instalados continuam disponíveis.'; const ins = await ESTADO.maps.instalados(); for (const e2 of ins) if (e2.completo) { const b = $('button', { textContent: 'Usar ' + e2.nome }); b.onclick = () => usar(e2); caixa.appendChild(b); } }
  }
  /* Geocoder nativo (experimental, DESLIGADO por padrão; painel "R"): o pacote .rgeo2 é entregue ao Kotlin UMA vez por versão e fica mapeado em memória; o JS só mantém o índice se o nativo falhar ou estiver desligado. */
  const geoNatLigado = () => localStorage.getItem('rt_geo_nativo') === '1' && window.Android && Android.geoNativoDisponivel && Android.geoNativoDisponivel();
  async function abrirGeoNativo(r) { const A = window.Android, sig = `${r.id}|${r.versao}|${r.bytes}`, t0 = performance.now(); try {
      if (!A.geoNativoPronto(r.id, sig)) { const bytes = await ESTADO.maps.abrir(r.id), B = 524288; for (let o = 0; o < bytes.length; o += B) { const parte = bytes.subarray(o, Math.min(o + B, bytes.length)); let s = ''; for (let i = 0; i < parte.length; i += 8192) s += String.fromCharCode.apply(null, parte.subarray(i, i + 8192)); if (!A.geoNativoGravar(r.id, o, btoa(s))) throw new Error('gravar'); } if (!A.geoNativoFechar(r.id, sig, bytes.length)) throw new Error('fechar'); }
      ESTADO.geo = null; ESTADO.geoNativo = true; ESTADO.regiaoGeo = r.id; escreve('geocoder NATIVO aberto: ' + A.geoNativoInfo() + ', ' + (performance.now() - t0).toFixed(0) + ' ms'); return true;
    } catch (e) { escreve('geocoder nativo indisponível, usando JavaScript: ' + e.message); return false; } }
  async function usar(r) {
    if (/rgeo2$/.test(r.arquivo || '') && geoNatLigado() && await abrirGeoNativo(r)) return;
    const t0 = performance.now(); const bytes = await ESTADO.maps.abrir(r.id); const arq = r.arquivo || ''; const t1 = performance.now();
    if (/rtiles$/.test(arq)) { ESTADO.tiles = RadianRTiles.abrir(bytes); ESTADO.regiaoMapa = r.id; localStorage.setItem('rt_tem_pacote_mapa', '1'); ESTADO.malhaPronta(); escreve(`mapa visual aberto: ${ESTADO.tiles.total} tiles, ${(performance.now() - t0).toFixed(0)} ms`); }
    else if (/rgeo2$/.test(arq)) { ESTADO.geoNativo = false; ESTADO.geo =RadianIndiceCompacto.abrir(bytes, { lru: ESTADO.perfil.atual().dados.ruasEmCache }); ESTADO.regiaoGeo = r.id; escreve(`geocoder aberto: ${ESTADO.geo.total} endereços, ${(performance.now() - t0).toFixed(0)} ms (leitura ${(t1 - t0).toFixed(0)} ms)`); }
    else if (/rgraph$/.test(arq)) { const nAj = Math.max(0, Math.min(ESTADO.perfil.atual().dados.ajudantesMotor || 0, (ESTADO.info.nucleos || 2) - 1)); ESTADO.ajudantes.forEach(a => a.fechar()); ESTADO.ajudantes = []; const copias = Array.from({ length: nAj }, () => bytes.slice()); const st = await motorW.abrir(bytes); for (const cp of copias) { const a = criarPonte(); await a.abrir(cp); ESTADO.ajudantes.push(a); } ESTADO.motor = true; ESTADO.regiaoMalha = r.id; ESTADO.bbox = r.bbox; escreve(`malha aberta (em segundo plano): ${JSON.stringify(st)}, ${(performance.now() - t0).toFixed(0)} ms`); }
    if (ESTADO.motor) ESTADO.malhaPronta(); registrarGlobais(); mem(); amostraMem(); setInterval(amostraMem, 30000);
  }
  // Ponte para o Radian Engine em Web Worker (a malha fica fora da thread da interface)
  const criarPonte = () => { let w = null, n = 0; const esp = new Map();
    const iniciarW = () => { w = new Worker(BASE + 'engine-worker.js'); w.onmessage = ev => { const m = ev.data, e = esp.get(m.id); if (!e) return; if (m.progresso) { e.prog && e.prog(m.progresso); return; } esp.delete(m.id); m.ok ? e.ok(m) : e.er(new Error(m.erro)); }; w.onerror = ev => { esp.forEach(e => e.er(new Error('worker: ' + ev.message))); esp.clear(); w = null; }; };
    const pedir = (msg, transf, prog) => { if (!w) iniciarW(); return new Promise((ok, er) => { const id = ++n; esp.set(id, { ok, er, prog }); w.postMessage(Object.assign({ id }, msg), transf || []); }); };
    return { fechar: () => { if (w) { w.terminate(); w = null; } }, abrir: async bytes => { const buf = bytes.buffer.byteLength === bytes.byteLength ? bytes.buffer : bytes.slice().buffer; return (await pedir({ tipo: 'abrir', bytes: buf }, [buf])).stats; }, pedir };
  };
  const motorW = criarPonte(); ESTADO.ajudantes = []; ESTADO.motorW = motorW;
  // Mapa visual 100% offline: tiles vetoriais gerados no aparelho a partir da malha viária aberta (protocolo radian://z/x/y)
  let malhaPronta; const aguardaMalha = new Promise(r => (malhaPronta = r)); ESTADO.malhaPronta = malhaPronta;
  function ligarMapaOffline() {
    const ml = window.maplibregl; if (ml && ml.addProtocol && !ESTADO.protocolo) { ESTADO.protocolo = true;
      ml.addProtocol('radian', async (params) => { const [z, x, y] = params.url.replace('radian://', '').split('/').map(Number); await aguardaMalha; if (ESTADO.tiles) { const t = ESTADO.tiles.tile(z, x, y); return { data: t ? t.slice().buffer : new ArrayBuffer(0) }; } const r = await motorW.pedir({ tipo: 'tile', z, x, y }); return { data: r.bytes }; }); }
    const cfg = window.PEMATO_MAP_CONFIG; if (cfg && !ESTADO.cfgOffline) { ESTADO.cfgOffline = true; const original = cfg.mapStyleUrl;
      const usar = () => localStorage.getItem('rt_mapa_offline') === '1' || (localStorage.getItem('rt_mapa_offline') !== '0' && !navigator.onLine);
      Object.defineProperty(cfg, 'mapStyleUrl', { configurable: true, get: () => (usar() ? (ESTADO.tiles || localStorage.getItem('rt_tem_pacote_mapa') === '1' ? RadianMvtVias.estiloPacote(new URL('radian-teste/fontes/', document.baseURI).href + '{fontstack}/{range}.pbf') : RadianMvtVias.estilo()) : original) }); }
  }
  ESTADO.ligarMapaOffline = ligarMapaOffline;
  // GPS nativo em segundo plano: substitui navigator.geolocation.watchPosition por fixes do serviço em primeiro plano (tela bloqueada / outro app)
  function ligarGpsNativo() {
    if (!window.Android || !Android.iniciarGpsNativo || ESTADO.gpsLigado) return; ESTADO.gpsLigado = true;
    const geo = navigator.geolocation, orig = geo.watchPosition.bind(geo), origClear = geo.clearWatch.bind(geo), pipe = RadianGps.criar(), ws = new Map(); let seq = 1000, nativo = false;
    const proj = (la, lo, r, b) => motorW.pedir({ tipo: 'projetar', lat: la, lon: lo, raio: r, rumo: b }).then(x => x.r);
    window.RadianGpsNativo = async fix => { const f = await pipe.processar(fix, Date.now(), ESTADO.motor ? proj : null); if (!f) return; ESTADO.ultimoGps = f; diag().registrarGps(f.acc); const pos = pipe.aoFormatoGeolocation(f); ws.forEach(cb => { try { cb.ok(pos); } catch (e) { console.warn('gps cb', e); } }); };
    geo.watchPosition = (ok, er, op) => { const id = ++seq; ws.set(id, { ok, er }); if (!nativo) { pipe.reset(); nativo = !!Android.iniciarGpsNativo('Radian — navegando', 1000); } if (!nativo) { ws.delete(id); return orig(ok, er, op); } return id; };
    geo.clearWatch = id => { if (ws.delete(id)) { if (!ws.size && nativo) { Android.pararGpsNativo(); nativo = false; } } else origClear(id); };
  }
  ESTADO.ligarGpsNativo = ligarGpsNativo; ESTADO.diag = () => diag();
  // Scanner nativo (CameraX + ZXing): app.js procura window.RadianScannerNativo ao iniciar a leitura
  window.RadianScannerNativo = { disponivel: () => !!(window.Android && Android.scannerNativoDisponivel && Android.scannerNativoDisponivel()), abrir: cb => { window.RadianLeituraNativa = j => { try { cb(JSON.parse(j).texto); } catch (e) { console.warn(e); } }; Android.abrirScannerNativo(false); }, resultado: t => Android.scannerResultado(t), fechar: () => Android.fecharScannerNativo() };
  // Pontes para o app principal (servico-rota.js / geocodificacao.js procuram estes objetos globais).
  function registrarGlobais() {
    const E = ESTADO;
    window.RadianGeocoderLocal = { somenteLocal: true, pronto: () => !!E.geo || !!E.geoNativo, geocodificar: (q, o) => { const t = performance.now(); let r; if (E.geoNativo) { let s = null; try { s = Android.geoNativoGeocodificar(q, JSON.stringify(o || {})); } catch (_) {} r = s ? JSON.parse(s) : { ok: false, motivo: 'erro_geocoder_nativo', nivel: 'nenhuma' }; } else r = RadianGeocoder.geocodificar(E.geo, q, o); const ms = performance.now() - t; geoMsAcum += ms; diag().registrarGeocodificacao({ ms, nivel: r.nivel, ok: r.ok }); return r; } };
    window.RadianMotorLocal = {
      pronto: () => !!E.motor && !!E.bbox,
      // assíncrono: matriz + otimização + traçado no Worker; devolve {cobre,ordem,legs,...}
      tracar: pts => { diag().evento('recalculos'); return motorW.pedir({ tipo: 'tracar', pts }); },
      inserir: (pts, ordem, novo, fim, lim) => motorW.pedir({ tipo: 'inserir', pts, ordem, novo, fim, minPos: lim && lim.minPos, maxPos: lim && lim.maxPos }).then(x => x.r),
      calcular: async (pts, temFim, prog, restr) => { const ws = [motorW, ...ESTADO.ajudantes], k = ws.length, n = pts.length; let mx = null, transf = [];
        if (k > 1 && n >= 40) { prog && prog('matriz'); const partes = Array.from({ length: k }, () => []); for (let i = 0; i < n; i++) partes[i % k].push(i);
          const rs = await Promise.all(ws.map((w, j) => w.pedir({ tipo: 'linhas', pts, linhas: partes[j] }))); const tempo = new Float64Array(n * n).fill(Infinity), metros = new Float64Array(n * n).fill(Infinity), conhecido = new Uint8Array(n * n);
          rs.forEach((r, j) => { for (const i of partes[j]) { const o = i * n; tempo.set(r.tempo.subarray(o, o + n), o); metros.set(r.metros.subarray(o, o + n), o); conhecido.set(r.conhecido.subarray(o, o + n), o); } }); mx = { tempo, metros, conhecido, nos: rs[0].nos }; transf = [tempo.buffer, metros.buffer, conhecido.buffer]; }
        const tIni = performance.now(); return motorW.pedir({ tipo: 'calcular', pts, temFim, limiteMs: ESTADO.perfil.atual().dados.limiteOtimizacaoMs, ilsMs: ESTADO.perfil.atual().dados.ilsMs, mx, fixas: restr && restr.fixas, prioritarias: restr && restr.prioritarias }, transf, prog).then(r => { try { if (r && r.cobre) { diag().registrarOtimizacao({ pontos: pts.length - 1, geocodificacaoMs: geoMsAcum, matrizMs: r.ms.matriz, otimMs: r.ms.otimizacao, totalMs: performance.now() - tIni, metros: r.legs.reduce((x, l) => x + l.metros, 0), tempoS: r.legs.reduce((x, l) => x + l.tempoS, 0), perfil: ESTADO.perfil.atual().id, exato: r.exato, restricoes: r.restricoes }); geoMsAcum = 0; } } catch (e) { console.warn('diag', e); } return r; }); }
    };
  }
  function amostraMem() { const m = performance.memory; let nat = null; try { nat = window.Android && Android.memoriaNativaMB ? Android.memoriaNativaMB() : null; } catch (_) {} diag().registrarMemoria({ jsMB: m ? m.usedJSHeapSize / 1048576 : null, nativoMB: nat != null && nat >= 0 ? nat : null }); }
  function mem() { const m = performance.memory; const el = document.getElementById('rt-mem'); if (!el) return; el.textContent = m ? `heap JS ${fmt(m.usedJSHeapSize)} / limite ${fmt(m.jsHeapSizeLimit)}` : 'memória JS indisponível'; }
  function buscar() { if (!ESTADO.geo && !ESTADO.geoNativo) return escreve('abra primeiro um pacote de endereços'); const q = document.getElementById('rt-end').value; const t = performance.now(); const r = ESTADO.geoNativo ? JSON.parse(Android.geoNativoGeocodificar(q, '{}') || '{"ok":false,"motivo":"erro_geocoder_nativo"}') : RadianGeocoder.geocodificar(ESTADO.geo, q); const ms = (performance.now() - t).toFixed(2);
    escreve(`"${q}" → ${r.ok ? r.precisao + ' conf ' + r.confianca + ' (' + r.lat.toFixed(5) + ', ' + r.lon.toFixed(5) + ')' + (r.exigeConfirmacao ? ' [confirmar]' : '') : 'RECUSADO: ' + r.motivo + (r.opcoes ? ' ' + JSON.stringify(r.opcoes.slice(0, 3)) : '') + (r.candidato ? ' (só a rua)' : '')} em ${ms} ms`); mem(); }
  async function bench(n) { if (!ESTADO.motor || !ESTADO.bbox) return escreve('abra primeiro um pacote de malha');
    escreve(`otimizando ${n} paradas (em segundo plano)…`); const am = await motorW.pedir({ tipo: 'amostrar', bbox: ESTADO.bbox, n }); const t = performance.now(); let frames = 0, maior = 0, ult = performance.now(); const tick = () => { const a = performance.now(); maior = Math.max(maior, a - ult); ult = a; frames++; id = requestAnimationFrame(tick); }; let id = requestAnimationFrame(tick);
    const o = await motorW.pedir({ tipo: 'calcular', pts: am.pts, temFim: false, limiteMs: ESTADO.perfil.atual().limiteOtimizacaoMs || ESTADO.perfil.atual().dados.limiteOtimizacaoMs }); cancelAnimationFrame(id);
    try { diag().registrarOtimizacao({ pontos: n, geocodificacaoMs: 0, matrizMs: o.ms.matriz, otimMs: o.ms.otimizacao, totalMs: o.ms.total, metros: o.legs.reduce((x, l) => x + l.metros, 0), tempoS: o.legs.reduce((x, l) => x + l.tempoS, 0), perfil: ESTADO.perfil.atual().id, exato: o.exato }); } catch (_) {}
    escreve(`${n} paradas: matriz ${o.ms.matriz} ms + otimização ${o.ms.otimizacao} ms + traçado = ${(o.ms.total / 1000).toFixed(1)} s (total com mensagens ${((performance.now() - t) / 1000).toFixed(1)} s) | rota ${(o.custo / 60).toFixed(0)} min | exato=${o.exato} | interface: ${frames} quadros, pior pausa ${maior.toFixed(0)} ms | perfil ${ESTADO.perfil.atual().id}`); mem(); }
  function abrirPainel() {
    if (painel) { painel.style.display = 'block'; return; }
    painel = $('div', { id: 'rt-painel' }); const p = ESTADO.perfil, auto = p.automatico();
    painel.style.cssText = 'position:fixed;inset:0;z-index:2147483001;background:#fff;color:#111;overflow:auto;padding:12px;font:14px system-ui';
    painel.innerHTML = `<style>#rt-painel button{margin:3px;padding:8px 10px;border-radius:8px;border:1px solid #168B61;background:#e9f6f0}#rt-painel input,#rt-painel select{padding:7px;width:100%;box-sizing:border-box;margin:3px 0}.rt-reg{border:1px solid #ccc;border-radius:8px;padding:8px;margin:6px 0}#rt-log{white-space:pre-wrap;font:12px monospace;background:#f3f3f3;padding:6px;max-height:34vh;overflow:auto}</style>
<h3 style="margin:0">Radian Teste <button id="rt-x" style="float:right">Fechar</button></h3>
<p><small>RAM informada: ${ESTADO.info.deviceMemoryGB ?? '?'} GB · núcleos ${ESTADO.info.nucleos ?? '?'} · online: <b id="rt-on">${navigator.onLine}</b><br>Perfil automático: <b>${auto.nivel}</b> (${auto.motivo.join('; ')}) · <span id="rt-mem"></span></small></p>
<label>Perfil <select id="rt-perfil"><option value="auto">Automático</option><option value="leve">Leve</option><option value="equilibrado">Equilibrado</option><option value="alto">Alta performance</option></select></label>
<p><label><input type="checkbox" id="rt-mapaoff"> Usar mapa offline (desenhado no aparelho, sem internet; recarrega o app)</label></p><p><button id="rt-local">Entrar sem conta (modo teste isolado)</button><br><small>Este APK bloqueia Firebase, Worker, Geoapify e Mercado Pago: nenhum dado real é lido/gravado e nenhum crédito é gasto.</small></p><h4>1. Mapas regionais</h4><input id="rt-cat" placeholder="URL do catálogo (ex.: http://192.168.0.10:8765/catalogo.json)"><button id="rt-lista">Ver regiões</button><div id="rt-regioes"></div>
<h4>2. Endereço (offline)</h4><input id="rt-end" placeholder="Rua Teodoro Sampaio 1000 - Pinheiros"><button id="rt-busca">Pesquisar</button>
<h4>3. Otimizar entregas (offline)</h4><div id="rt-bench"></div><h4>4. Diagnóstico</h4><pre id="rt-diag" style="white-space:pre-wrap;font-size:12px;background:#f4f4f4;padding:8px;border-radius:8px"></pre><button id="rt-diag-atualiza">Atualizar</button><button id="rt-diag-copia">Copiar relatório</button><button id="rt-diag-envia">Compartilhar relatório</button><br><small>O relatório contém só números (tempos, memória, precisão do GPS, perfil): sem endereços, coordenadas, códigos de pacote, nomes ou credenciais.</small><p><label><input type="checkbox" id="rt-navn"> Navegação nativa em Kotlin (experimental): voz, desvio e chegada com a tela bloqueada. Desmarcado = navegação em JavaScript, como antes.</label></p><p><label><input type="checkbox" id="rt-geon"> Geocoder nativo em Kotlin (experimental): índice de endereços mapeado em memória. Vale na próxima abertura do pacote. Desmarcado = geocoder em JavaScript, como antes.</label></p><p><button id="rt-seqb">Testar sequenciador: JavaScript × Kotlin</button><br><small>Diagnóstico: roda a mesma matriz sintética nos dois (200 paradas, 3 sementes, 2 s cada) e mostra custo e iterações. A tela fica parada uns 15 s. Não altera as rotas do app.</small></p><h4>5. Créditos e licenças</h4><p style="font-size:12px">Mapas, ruas e endereços: © OpenStreetMap contributors (licença ODbL). Mapa: MapLibre GL (BSD-3). Fontes: Noto Sans (OFL). Leitura de códigos: ZXing e CameraX (Apache-2.0). Bases do IBGE (CNEFE) e da Prefeitura (GeoSampa) <b>não</b> acompanham este aplicativo.</p><h4>Registro</h4><div id="rt-log"></div>`;
    document.body.appendChild(painel); log = document.getElementById('rt-log'); document.getElementById('rt-x').onclick = () => (painel.style.display = 'none');
    const sel = document.getElementById('rt-perfil'); sel.value = p.manual() || 'auto'; sel.onchange = () => { p.escolher(sel.value); escreve('perfil: ' + p.atual().id); };
    document.getElementById('rt-cat').value = localStorage.getItem('rt_catalogo') || 'http://10.0.2.2:8765/catalogo.json'; document.getElementById('rt-lista').onclick = listar; document.getElementById('rt-local').onclick = () => { entrarLocal(); painel.style.display = 'none'; }; document.getElementById('rt-busca').onclick = buscar; const nv = document.getElementById('rt-navn'); nv.checked = localStorage.getItem('rt_nav_nativo') === '1'; nv.onchange = () => { localStorage.setItem('rt_nav_nativo', nv.checked ? '1' : '0'); if (!nv.checked) NAVN.parar(); }; const gn = document.getElementById('rt-seqb').onclick = async () => { const bt = document.getElementById('rt-seqb'); if (!(window.Android && Android.sequenciadorBenchmark)) { escreve('sequenciador nativo indisponível'); return; } bt.disabled = true; escreve('medindo sequenciador… (aguarde)'); await new Promise(r => setTimeout(r, 60));
      try { const n = 202, ILS = 2000; let sd = 4242; const rnd = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, P = Array.from({ length: n }, () => [-23.7 + rnd() * 0.3, -46.8 + rnd() * 0.3]), C = new Float64Array(n * n);
        for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) C[a * n + b] = RadianEngine.haversine(P[a][0], P[a][1], P[b][0], P[b][1]) * (1.2 + 0.4 * rnd());
        const js = [0, 1, 2].map(k => { const r = RadianEngine.otimizarMatriz(C, n, true, { limiteMs: ILS, ilsMs: ILS, semente: k }); return { custo: r.custo, iter: r.iter }; });
        const u8 = new Uint8Array(C.buffer); let bin = ''; for (let k = 0; k < u8.length; k += 32768) bin += String.fromCharCode.apply(null, u8.subarray(k, k + 32768));
        const kt = JSON.parse(Android.sequenciadorBenchmark(btoa(bin), n, ILS, 3)); const med = (v, f) => (v.reduce((t, x) => t + x[f], 0) / v.length);
        escreve('sequenciador n=' + n + ' ILS ' + ILS + ' ms: JS custo médio ' + med(js, 'custo').toFixed(0) + ' (' + med(js, 'iter').toFixed(0) + ' it) × Kotlin ' + med(kt.r, 'custo').toFixed(0) + ' (' + med(kt.r, 'iter').toFixed(0) + ' it); busca local Kotlin ' + kt.buscaMs + ' ms'); } catch (e) { escreve('falha no teste do sequenciador: ' + e); } bt.disabled = false; };
    document.getElementById('rt-geon'); gn.checked = localStorage.getItem('rt_geo_nativo') === '1'; gn.onchange = () => { localStorage.setItem('rt_geo_nativo', gn.checked ? '1' : '0'); if (!gn.checked && ESTADO.geoNativo) { ESTADO.geoNativo = false; try { Android.geoNativoDesligar(); } catch (_) {} escreve('geocoder nativo desligado: reabra o pacote de endereços para usar o JavaScript'); } }; const mo = document.getElementById('rt-mapaoff'); mo.checked = localStorage.getItem('rt_mapa_offline') === '1'; mo.onchange = () => { localStorage.setItem('rt_mapa_offline', mo.checked ? '1' : '0'); location.reload(); };
    for (const n of [20, 50, 100, 200, 300, 500]) { const b = $('button', { textContent: n + ' paradas' }); b.onclick = () => bench(n); document.getElementById('rt-bench').appendChild(b); }
    const mostraDiag = () => { amostraMem(); document.getElementById('rt-diag').textContent = diag().texto(); }; document.getElementById('rt-diag-atualiza').onclick = mostraDiag; mostraDiag();
    document.getElementById('rt-diag-copia').onclick = async () => { const t = JSON.stringify(diag().relatorio(), null, 1); try { await navigator.clipboard.writeText(t); escreve('relatório copiado'); } catch (e) { escreve('não foi possível copiar; use Compartilhar'); } };
    document.getElementById('rt-diag-envia').onclick = () => { const t = JSON.stringify(diag().relatorio(), null, 1); if (window.Android && Android.compartilharTexto) Android.compartilharTexto('Relatório técnico Radian', t); else escreve('compartilhar indisponível fora do APK'); };
    addEventListener('online', () => (document.getElementById('rt-on').textContent = 'true')); addEventListener('offline', () => { document.getElementById('rt-on').textContent = 'false'; diag().evento('semInternet'); }); mem(); listar();
  }
  function botaoEntrarSemConta() { // a tela de login cobre o botão R (z-index 1.000.000): o atalho precisa estar NA tela de login
    const b = document.getElementById('telaBloqueio'); if (!b || document.getElementById('rt-entrar-local')) return;
    const x = $('button', { id: 'rt-entrar-local', type: 'button', textContent: 'Entrar sem conta (modo teste)' }); x.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483002;padding:16px;border-radius:14px;border:2px solid #168B61;background:#fff;color:#0d5c40;font:700 17px system-ui';
    x.onclick = () => { entrarLocal(); x.remove(); }; document.body.appendChild(x);
    const t = setInterval(() => { const g = document.getElementById('telaBloqueio'); if (!g || getComputedStyle(g).display === 'none') { x.remove(); clearInterval(t); } }, 700); }
  /* Navegação nativa (experimental, DESLIGADA por padrão; liga no painel "R"): o serviço Kotlin fala as manobras, detecta desvio e chegada com a tela bloqueada. Desligada, tudo segue como antes (JavaScript). */
  const NAVN = (() => { let sig = '', ligado = false; const on = () => localStorage.getItem('rt_nav_nativo') === '1' && window.Android && Android.navNativoIniciar && Android.gpsNativoAtivo && Android.gpsNativoAtivo();
    const drenar = () => { try { return JSON.parse(Android.navNativoEventos()); } catch (e) { return []; } };
    window.RadianNavNativoEvento = e => { try { if (e.tipo === 'desvio') diag().evento('desvioNativo'); console.log('[navNativo]', JSON.stringify(e)); } catch (_) {} };
    document.addEventListener('visibilitychange', () => { if (ligado && !document.hidden) drenar().forEach(window.RadianNavNativoEvento); }); // voltou do segundo plano: lê o que o serviço registrou
    return { ativo: () => ligado,
      sincronizar(dados) { if (!on()) { if (ligado) this.parar(); return; } const d = dados(), s = d.pts.length + ':' + d.pts[0] + ':' + d.pts[d.pts.length - 1] + ':' + d.manobras.length + ':' + d.paradas.map(p => p.id).join(',');
        if (s === sig && ligado) return; if (d.pts.length < 4) return; ligado = !!Android.navNativoIniciar(JSON.stringify(d)); sig = ligado ? s : ''; },
      parar() { if (ligado) { try { Android.navNativoParar(); } catch (_) {} } ligado = false; sig = ''; } }; })();
  window.RadianNavNativo = NAVN;
  if (localStorage.getItem('rt_local') === '1') document.head.appendChild($('style', { id: 'rt-gate' }, '#telaBloqueio{display:none!important}')); // já entrou sem conta antes: nunca mostra a tela de login (sem clarão)
  iniciar().then(() => { botaoEntrarSemConta(); ESTADO.autoAbrir(); if (localStorage.getItem('rt_local') === '1') setTimeout(entrarLocal, 100); const f = $('button', { id: 'rt-fab', textContent: 'R' }); f.style.cssText = 'position:fixed;right:10px;bottom:90px;z-index:2147483000;width:46px;height:46px;border-radius:50%;border:0;background:#168B61;color:#fff;font:700 20px system-ui;opacity:.9'; f.onclick = abrirPainel; document.body.appendChild(f); }).catch(e => console.error('RadianTeste', e));
})();
