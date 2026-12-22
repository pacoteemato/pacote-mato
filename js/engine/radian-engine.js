/* Radian Engine (prova de conceito) — roteamento e otimização 100% locais sobre dados do OpenStreetMap.
 * - Grafo viário direcionado, perfil moto (mão única, acesso, velocidades por classe de via).
 * - Dijkstra baseado em ARESTAS: respeita restrições de conversão (no_ e only_) e proíbe retorno em U.
 * - Matriz de tempos/distâncias reais entre paradas (assimétrica).
 * - Sequenciamento: vizinho mais próximo + Or-opt + 2-opt dirigido sobre a matriz viária.
 * NÃO FAZ (ainda): vias como via (via=way) em restrições, semáforos/pedágios, trânsito, curva a curva,
 * prioridades/paradas obrigatórias, escala metropolitana (sem CH). (Paradas já ficam na RUA mais próxima: snapParada.)
 * Dados: © OpenStreetMap contributors (ODbL). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RadianEngine = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';
  const VEL_KMH = { motorway: 70, motorway_link: 50, trunk: 50, trunk_link: 40, primary: 40, primary_link: 30, secondary: 35, secondary_link: 30, tertiary: 30, tertiary_link: 25, unclassified: 25, residential: 20, living_street: 10, service: 10 };
  const NEG = v => v === 'no' || v === 'private';

  function haversine(la1, lo1, la2, lo2) {
    const r = Math.PI / 180, x = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2;
    return 12742000 * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function acessoMoto(t) {
    if (!VEL_KMH[t.highway] || t.area === 'yes') return false;
    if (t.motorcycle !== undefined) return !NEG(t.motorcycle);
    if (t.motor_vehicle !== undefined) return !NEG(t.motor_vehicle);
    if (t.access !== undefined) return !NEG(t.access);
    return true;
  }
  function sentido(t) { // 1 = só ida, -1 = só volta, 0 = ambos
    const o = String(t.oneway || '').toLowerCase();
    if (o === '-1' || o === 'reverse') return -1;
    if (o === 'yes' || o === 'true' || o === '1') return 1;
    if (t.junction === 'roundabout' || t.highway === 'motorway' || t.highway === 'motorway_link') return o === 'no' ? 0 : 1;
    return 0;
  }
  /* Bandeiras da via (1 byte por aresta): 1 = rotatória, 2 = ponte/viaduto, 4 = túnel. Só para as frases da navegação; não mudam o custo. */
  const ROT = 1, PONTE = 2, TUNEL = 4;
  function bandeiras(t) {
    let f = 0; const j = String(t.junction || '').toLowerCase(), b = String(t.bridge || '').toLowerCase(), u = String(t.tunnel || '').toLowerCase();
    if (j === 'roundabout' || j === 'circular') f |= ROT; if (b && b !== 'no') f |= PONTE; if (u && u !== 'no' && u !== 'building_passage') f |= TUNEL; return f;
  }
  function velocidadeMs(t) {
    let v = VEL_KMH[t.highway]; const m = parseFloat(String(t.maxspeed || '').replace(',', '.'));
    const kmh = /mph/i.test(String(t.maxspeed)) ? m * 1.609344 : m; // EUA e Reino Unido anotam em milhas por hora
    if (Number.isFinite(kmh) && kmh > 0 && kmh < v) v = kmh;
    return v / 3.6;
  }

  /* Fase 1 (no PC): OSM → grafo em TypedArrays compactos. Serializável (serializarGrafo) para o aparelho abrir SEM reprocessar o OSM. */
  function construirGrafo(osm) {
    const el = osm.elements || [], pos = new Map(), vias = [], restr = [];
    for (const e of el) { if (e.type === 'node') pos.set(e.id, e); else if (e.type === 'way' && e.tags && acessoMoto(e.tags)) vias.push(e); else if (e.type === 'relation' && e.tags && e.tags.type === 'restriction') restr.push(e); }
    const idNo = new Map(), lat = [], lon = [];
    const no = id => { let i = idNo.get(id); if (i === undefined) { const p = pos.get(id); i = lat.length; idNo.set(id, i); lat.push(p.lat); lon.push(p.lon); } return i; };
    const eDe = [], ePara = [], eLen = [], eTempo = [], eVia = [], eNome = [], eFlag = [], nomes = [''], nomeIdx = new Map([['', 0]]);
    const porViaFim = new Map(), porViaIni = new Map(); // wayId|nóOSM -> arestas
    const guardar = (m, k, e) => { const a = m.get(k); if (a) a.push(e); else m.set(k, [e]); };
    for (const w of vias) {
      const s = sentido(w.tags), v = velocidadeMs(w.tags), nm = w.tags.name || w.tags.ref || '', fl = bandeiras(w.tags);
      let ni = nomeIdx.get(nm); if (ni === undefined) { ni = nomes.length; nomes.push(nm); nomeIdx.set(nm, ni); }
      for (let k = 1; k < w.nodes.length; k++) {
        const a = w.nodes[k - 1], b = w.nodes[k]; if (!pos.has(a) || !pos.has(b) || a === b) continue;
        const ia = no(a), ib = no(b), L = haversine(lat[ia], lon[ia], lat[ib], lon[ib]);
        const add = (x, y, ox, oy) => { const id = eDe.length; eDe.push(x); ePara.push(y); eLen.push(L); eTempo.push(L / v); eVia.push(w.id); eNome.push(ni); eFlag.push(fl); guardar(porViaFim, w.id + '|' + oy, id); guardar(porViaIni, w.id + '|' + ox, id); };
        if (s >= 0) add(ia, ib, a, b);
        if (s <= 0) add(ib, ia, b, a);
      }
    }
    const nN = lat.length, nE = eDe.length;
    // adjacência CSR
    const iniOut = new Int32Array(nN + 1); for (let e = 0; e < nE; e++) iniOut[eDe[e] + 1]++;
    for (let i = 0; i < nN; i++) iniOut[i + 1] += iniOut[i];
    const out = new Int32Array(nE), cur = iniOut.slice(0, nN); for (let e = 0; e < nE; e++) out[cur[eDe[e]]++] = e;
    // restrições de conversão (via = nó)
    const proibido = new Set(), soPermite = new Map(); let nRestr = 0;
    for (const r of restr) {
      const t = r.tags.restriction || ''; if (!/^(no|only)_/.test(t)) continue;
      if (/motorcycle/.test(r.tags.except || '')) continue;
      const from = r.members.find(m => m.role === 'from' && m.type === 'way'), to = r.members.find(m => m.role === 'to' && m.type === 'way'), via = r.members.find(m => m.role === 'via' && m.type === 'node');
      if (!from || !to || !via || !idNo.has(via.ref)) continue;
      const ins = porViaFim.get(from.ref + '|' + via.ref) || [], outs = porViaIni.get(to.ref + '|' + via.ref) || [];
      if (!ins.length || !outs.length) continue; nRestr++;
      for (const a of ins) { if (t.startsWith('no_')) outs.forEach(b => proibido.add(a * nE + b)); else { const s = soPermite.get(a) || new Set(); outs.forEach(b => s.add(b)); soPermite.set(a, s); } }
    }
    const permitida = (a, b) => { if (proibido.has(a * nE + b)) return false; const s = soPermite.get(a); return !s || s.has(b); };
    // Maior componente fortemente conexa (Kosaraju iterativo): só nós dela servem de ponto de parada,
    // evitando ilhas/becos de mão única sem saída que tornariam paradas inalcançáveis.
    const forte = new Uint8Array(nN);
    { const ordem = [], vis = new Uint8Array(nN), pilha = [], idx = new Int32Array(nN);
      for (let r = 0; r < nN; r++) { if (vis[r]) continue; vis[r] = 1; pilha.push(r); idx[r] = iniOut[r];
        while (pilha.length) { const u = pilha[pilha.length - 1]; if (idx[u] < iniOut[u + 1]) { const v = ePara[out[idx[u]++]]; if (!vis[v]) { vis[v] = 1; idx[v] = iniOut[v]; pilha.push(v); } } else { ordem.push(u); pilha.pop(); } } }
      const iniIn = new Int32Array(nN + 1); for (let e = 0; e < nE; e++) iniIn[ePara[e] + 1]++; for (let i = 0; i < nN; i++) iniIn[i + 1] += iniIn[i];
      const inn = new Int32Array(nE), c2 = iniIn.slice(0, nN); for (let e = 0; e < nE; e++) inn[c2[ePara[e]]++] = eDe[e];
      const comp = new Int32Array(nN).fill(-1); let melhorC = -1, melhorT = 0, nc = 0;
      for (let k = ordem.length - 1; k >= 0; k--) { const r = ordem[k]; if (comp[r] >= 0) continue; let tam = 0; const st = [r]; comp[r] = nc;
        while (st.length) { const u = st.pop(); tam++; for (let q = iniIn[u]; q < iniIn[u + 1]; q++) { const v = inn[q]; if (comp[v] < 0) { comp[v] = nc; st.push(v); } } }
        if (tam > melhorT) { melhorT = tam; melhorC = nc; } nc++; }
      for (let i = 0; i < nN; i++) if (comp[i] === melhorC) forte[i] = 1; }
    // índice espacial (grade) pré-calculado: células ordenadas + intervalos
    const CEL = 0.002, cel = new Map();
    for (let i = 0; i < nN; i++) { if (!forte[i] || iniOut[i + 1] === iniOut[i]) continue; const k = Math.floor(lat[i] / CEL) * 1000003 + Math.floor(lon[i] / CEL); const a = cel.get(k); if (a) a.push(i); else cel.set(k, [i]); }
    const chaves = Float64Array.from([...cel.keys()].sort((a, b) => a - b)), inicios = new Int32Array(chaves.length + 1), itens = new Int32Array([...cel.values()].reduce((t, a) => t + a.length, 0));
    { let p = 0; chaves.forEach((k, q) => { inicios[q] = p; for (const v of cel.get(k)) itens[p++] = v; }); inicios[chaves.length] = p; }
    const proibidoPares = [], permitidosPares = []; for (const k of proibido) proibidoPares.push(Math.floor(k / nE), k % nE); for (const [a, set] of soPermite) for (const b of set) permitidosPares.push(a, b);
    return { v: 1, lat: Int32Array.from(lat, v => Math.round(v * 1e7)), lon: Int32Array.from(lon, v => Math.round(v * 1e7)), eDe: Int32Array.from(eDe), ePara: Int32Array.from(ePara), eLen: Float32Array.from(eLen), eTempo: Float32Array.from(eTempo), eNome: Int32Array.from(eNome), eFlag: Uint8Array.from(eFlag), nomes,
      forte, proibidoPares: Int32Array.from(proibidoPares), permitidosPares: Int32Array.from(permitidosPares), grade: { chaves, inicios, itens }, nRestr, nVias: vias.length };
  }

  /* Fase 2 (no aparelho): grafo compacto → motor de rotas. Só calcula adjacência CSR e tabelas de restrição. */
  function criarMotorDeGrafo(g) {
    const nN = g.lat.length, nE = g.eDe.length, eDe = g.eDe, ePara = g.ePara, eLen = g.eLen, eTempo = g.eTempo, eNome = g.eNome, eFlag = g.eFlag || new Uint8Array(g.eDe.length), nomes = g.nomes, forte = g.forte, nRestr = g.nRestr;
    const lat = Float64Array.from(g.lat, v => v / 1e7), lon = Float64Array.from(g.lon, v => v / 1e7);
    const iniOut = new Int32Array(nN + 1); for (let e = 0; e < nE; e++) iniOut[eDe[e] + 1]++;
    for (let i = 0; i < nN; i++) iniOut[i + 1] += iniOut[i];
    const out = new Int32Array(nE), cur = iniOut.slice(0, nN); for (let e = 0; e < nE; e++) out[cur[eDe[e]]++] = e;
    const proibido = new Set(), soPermite = new Map(); for (let q = 0; q < g.proibidoPares.length; q += 2) proibido.add(g.proibidoPares[q] * nE + g.proibidoPares[q + 1]);
    for (let q = 0; q < g.permitidosPares.length; q += 2) { const a = g.permitidosPares[q]; let st = soPermite.get(a); if (!st) soPermite.set(a, (st = new Set())); st.add(g.permitidosPares[q + 1]); }
    const temRestr = new Uint8Array(nE); // só consulta os Sets nas arestas que têm restrição de conversão (a imensa maioria não tem)
    for (let q = 0; q < g.proibidoPares.length; q += 2) temRestr[g.proibidoPares[q]] = 1; soPermite.forEach((_, a) => { temRestr[a] = 1; });
    const permitida = (a, b) => { if (!temRestr[a]) return true; if (proibido.has(a * nE + b)) return false; const s = soPermite.get(a); return !s || s.has(b); };
    const CEL = 0.002, { chaves, inicios, itens } = g.grade;
    const achaCelula = k => { let a = 0, b = chaves.length - 1; while (a <= b) { const m = (a + b) >> 1; if (chaves[m] === k) return m; if (chaves[m] < k) a = m + 1; else b = m - 1; } return -1; };
    function snap(la, lo, raioM) {
      const lim = raioM || 150; let melhor = -1, bd = Infinity;
      const cy = Math.floor(la / CEL), cx = Math.floor(lo / CEL), anel = Math.ceil(lim / 200) + 1;
      for (let dy = -anel; dy <= anel; dy++) for (let dx = -anel; dx <= anel; dx++) { const q = achaCelula((cy + dy) * 1000003 + (cx + dx)); if (q < 0) continue; for (let p = inicios[q]; p < inicios[q + 1]; p++) { const i = itens[p], d = haversine(la, lo, lat[i], lon[i]); if (d < bd) { bd = d; melhor = i; } } }
      return bd <= lim ? { no: melhor, distanciaM: bd } : null;
    }

    /* Parada na RUA mais próxima (segmento), não no nó mais próximo: em avenida de pista dupla o nó mais próximo pode ser da outra pista
     * (trechos longos sem nós). A parada fica na ponta mais próxima do trecho escolhido (as duas pontas são da mesma pista).
     * Só usa nós da componente principal; se nada servir, cai no snap antigo. */
    let usarSnapAresta = true, maiorTrecho = -1; // trechos longos começam longe do ponto: a busca precisa alcançar o nó de início deles
    const alcanceTrecho = () => { if (maiorTrecho < 0) { let m = 0; for (let e = 0; e < nE; e++) if (eLen[e] > m) m = eLen[e]; maiorTrecho = Math.min(1500, m); } return maiorTrecho; };
    function snapParada(la, lo, raioM, rumo) {
      if (!usarSnapAresta) return snap(la, lo, raioM); const comRumo = Number.isFinite(rumo) && rumo >= 0;
      const lim = raioM || 150, cy = Math.floor(la / CEL), cx = Math.floor(lo / CEL), anel = Math.ceil((lim + alcanceTrecho()) / 200) + 1, kx = 111320 * Math.cos(la * Math.PI / 180), ky = 110540; let melhor = null;
      for (let dy = -anel; dy <= anel; dy++) for (let dx = -anel; dx <= anel; dx++) { const qc = achaCelula((cy + dy) * 1000003 + (cx + dx)); if (qc < 0) continue;
        for (let p = inicios[qc]; p < inicios[qc + 1]; p++) { const i = itens[p]; const di = haversine(la, lo, lat[i], lon[i]); if (di > lim + maiorTrecho) continue; for (let q = iniOut[i]; q < iniOut[i + 1]; q++) { const e = out[q], j = ePara[e]; if (di - eLen[e] > lim) continue;
          const ax = (lon[i] - lo) * kx, ay = (lat[i] - la) * ky, bx = (lon[j] - lo) * kx, by = (lat[j] - la) * ky, vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy; let t = L2 > 0 ? -(ax * vx + ay * vy) / L2 : 0; t = Math.max(0, Math.min(1, t));
          const d = Math.hypot(ax + t * vx, ay + t * vy); if (d > lim) continue;
          // rumo aprendido (sentido em que o entregador chega): prefere a via nesse sentido; contramão só se não houver outra perto
          let custo = d; if (comRumo) { const brg = (Math.atan2(vx, vy) * 180 / Math.PI + 360) % 360, dif = Math.abs(((brg - rumo + 540) % 360) - 180); if (dif > 70) custo += 1000; }
          if (!melhor || custo < melhor.c - 0.01) melhor = { d, e, t, c: custo }; } } }
      if (!melhor) return snap(la, lo, raioM);
      // ponta mais próxima do trecho escolhido: as duas pontas são da MESMA via (mesma pista), e a parada nunca fica longe do ponto
      const e = melhor.e, i = eDe[e], j = ePara[e]; let no = melhor.t < 0.5 ? i : j; if (!forte[no]) no = forte[i] ? i : (forte[j] ? j : -1);
      if (no < 0) return snap(la, lo, raioM);
      return { no, distanciaM: haversine(la, lo, lat[no], lon[no]), aresta: e, distRuaM: melhor.d };
    }

    // heap binário (chave, valor), remoção preguiçosa
    // Projeta um ponto de GPS sobre a via mais próxima (segmento, não só nó). rumo (graus, opcional) desempata pelo sentido de marcha.
    function projetar(la, lo, raioM, rumo) {
      const R = raioM || 30, lim = R + 200, cy = Math.floor(la / CEL), cx = Math.floor(lo / CEL), anel = Math.ceil(lim / 200) + 1, kx = 111320 * Math.cos(la * Math.PI / 180), ky = 110540; let melhor = null;
      for (let dy = -anel; dy <= anel; dy++) for (let dx = -anel; dx <= anel; dx++) { const qc = achaCelula((cy + dy) * 1000003 + (cx + dx)); if (qc < 0) continue;
        for (let p = inicios[qc]; p < inicios[qc + 1]; p++) { const i = itens[p]; for (let q = iniOut[i]; q < iniOut[i + 1]; q++) { const e = out[q], j = ePara[e];
          const ax = (lon[i] - lo) * kx, ay = (lat[i] - la) * ky, bx = (lon[j] - lo) * kx, by = (lat[j] - la) * ky, vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy; let t = L2 > 0 ? -(ax * vx + ay * vy) / L2 : 0; t = Math.max(0, Math.min(1, t));
          const px = ax + t * vx, py = ay + t * vy, d = Math.hypot(px, py); if (d > R) continue; const brg = (Math.atan2(vx, vy) * 180 / Math.PI + 360) % 360; let pen = 0;
          if (rumo >= 0) { const dif = Math.abs(((brg - rumo + 540) % 360) - 180); pen = dif > 70 ? 1e6 : dif * 0.15; }
          const custo = d + pen; if (!melhor || custo < melhor.custo) melhor = { custo, lat: la + py / ky, lon: lo + px / kx, distM: d, rumoVia: brg, nome: nomes[eNome[e]] || '', aresta: e }; } } }
      return melhor && melhor.custo < 1e5 ? melhor : null;
    }
    /* Precisão do ponto: em qual rua o ponto realmente cai e o quanto dá para confiar. Não aceita em silêncio um ponto duvidoso.
     * opc.nome (rua do endereço, se conhecida) escolhe a rua de mesmo nome mesmo que outra, paralela, esteja mais perto.
     * Retorna { qualidade:'alta'|'media'|'baixa', motivo, rua, distM, lat, lon, aresta, alternativa } (lat/lon = ponto projetado na rua escolhida). */
    const TIPOS_VIA = new Set(['rua', 'r', 'avenida', 'av', 'travessa', 'tv', 'alameda', 'al', 'estrada', 'est', 'rodovia', 'rod', 'praca', 'pca', 'largo', 'beco', 'viela', 'street', 'st', 'avenue', 'ave', 'road', 'rd', 'calle', 'avenida', 'de', 'da', 'do', 'das', 'dos', 'del', 'la', 'el', 'the']);
    const fichaRua = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(t => t && !TIPOS_VIA.has(t));
    const mesmaRua = (a, b) => { const A = fichaRua(a), B = fichaRua(b); if (!A.length || !B.length) return false; const [p, g] = A.length <= B.length ? [A, B] : [B, A]; return p.every(t => g.includes(t)); };
    function avaliarPonto(la, lo, opc) {
      opc = opc || {}; const R = opc.raioM || 80, lim = R + 200, cy = Math.floor(la / CEL), cx = Math.floor(lo / CEL), anel = Math.ceil(lim / 200) + 1, kx = 111320 * Math.cos(la * Math.PI / 180), ky = 110540, porRua = new Map();
      for (let dy = -anel; dy <= anel; dy++) for (let dx = -anel; dx <= anel; dx++) { const qc = achaCelula((cy + dy) * 1000003 + (cx + dx)); if (qc < 0) continue;
        for (let p = inicios[qc]; p < inicios[qc + 1]; p++) { const i = itens[p]; for (let q = iniOut[i]; q < iniOut[i + 1]; q++) { const e = out[q], j = ePara[e];
          const ax = (lon[i] - lo) * kx, ay = (lat[i] - la) * ky, bx = (lon[j] - lo) * kx, by = (lat[j] - la) * ky, vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy; let t = L2 > 0 ? -(ax * vx + ay * vy) / L2 : 0; t = Math.max(0, Math.min(1, t));
          const px = ax + t * vx, py = ay + t * vy, d = Math.hypot(px, py); if (d > R) continue; const nome = nomes[eNome[e]] || '', chave = fichaRua(nome).join(' ') || ('#' + eNome[e]);
          const a = porRua.get(chave); if (!a || d < a.distM) porRua.set(chave, { distM: d, lat: la + py / ky, lon: lo + px / kx, aresta: e, rua: nome }); } } }
      const lista = [...porRua.values()].sort((x, y) => x.distM - y.distM);
      if (!lista.length) return { qualidade: 'baixa', motivo: 'nenhuma rua mapeada perto do ponto (' + R + ' m)', rua: '', distM: null, lat: la, lon: lo, aresta: -1, alternativa: null };
      let esc = lista[0], motivoNome = '';
      if (opc.nome) { const igual = lista.find(x => mesmaRua(x.rua, opc.nome)); if (igual) { esc = igual; if (igual !== lista[0]) motivoNome = 'rua do endereço escolhida (outra rua estava ' + Math.round(igual.distM - lista[0].distM) + ' m mais perto)'; } else motivoNome = 'NOME_NAO_ENCONTRADO'; }
      const outra = lista.find(x => x !== esc), folga = outra ? outra.distM - esc.distM : Infinity; let qualidade, motivo;
      if (motivoNome === 'NOME_NAO_ENCONTRADO') { qualidade = 'baixa'; motivo = 'a rua "' + opc.nome + '" não existe no mapa perto do ponto; a mais próxima é "' + esc.rua + '" a ' + Math.round(esc.distM) + ' m'; }
      else if (esc.distM > 60) { qualidade = 'baixa'; motivo = 'o ponto está a ' + Math.round(esc.distM) + ' m da rua mais próxima'; }
      else if (opc.nome && !motivoNome) { qualidade = esc.distM <= 40 ? 'alta' : 'media'; motivo = esc.distM <= 40 ? 'rua do endereço confirmada' : 'rua confirmada, mas o ponto está a ' + Math.round(esc.distM) + ' m dela'; }
      else if (opc.nome) { qualidade = esc.distM <= 40 ? 'media' : 'baixa'; motivo = motivoNome; }
      else if (folga < 15 && esc.distM > 8) { qualidade = 'media'; motivo = 'duas ruas quase à mesma distância ("' + esc.rua + '" e "' + outra.rua + '"): confirme a rua'; }
      else if (esc.distM > 35) { qualidade = 'media'; motivo = 'o ponto está a ' + Math.round(esc.distM) + ' m da rua'; }
      else { qualidade = 'alta'; motivo = 'ponto sobre a rua'; }
      return { qualidade, motivo, rua: esc.rua, distM: esc.distM, lat: esc.lat, lon: esc.lon, aresta: esc.aresta, alternativa: outra ? { rua: outra.rua, distM: outra.distM } : null };
    }
    // heap binário em arrays tipados (sem alocação por operação); remoção preguiçosa
    class Heap { constructor() { this.cap = 1024; this.k = new Float64Array(this.cap); this.v = new Int32Array(this.cap); this.n = 0; this.rk = 0; this.rv = 0; }
      push(key, val) { if (this.n === this.cap) { this.cap *= 2; const nk = new Float64Array(this.cap), nv = new Int32Array(this.cap); nk.set(this.k); nv.set(this.v); this.k = nk; this.v = nv; } const k = this.k, v = this.v; let i = this.n++; while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
      pop() { const k = this.k, v = this.v; this.rk = k[0]; this.rv = v[0]; const n = --this.n; if (n) { const lk = k[n], lv = v[n]; let i = 0; while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; } } }
    const heapUnico = new Heap();

    const T = new Float64Array(nE).fill(Infinity), M = new Float64Array(nE), P = new Int32Array(nE);
    let tocados = 0, tocadosL = new Int32Array(1 << 16); const tocar = e => { if (tocados === tocadosL.length) { const n2 = new Int32Array(tocados * 2); n2.set(tocadosL); tocadosL = n2; } tocadosL[tocados++] = e; };
    // Dijkstra por arestas a partir de um nó. alvos: Map(nó -> true). Para quando todos forem alcançados.
    function varrer(origem, alvos, maxS) {
      for (let q = 0; q < tocados; q++) T[tocadosL[q]] = Infinity; tocados = 0; const h = heapUnico; h.n = 0; let falta = alvos ? alvos.size : -1; const achados = new Map();
      for (let q = iniOut[origem]; q < iniOut[origem + 1]; q++) { const e = out[q]; T[e] = eTempo[e]; M[e] = eLen[e]; P[e] = -1; tocar(e); h.push(T[e], e); }
      while (h.n) {
        h.pop(); const t = h.rk, e = h.rv; if (t > T[e]) continue; if (maxS && t > maxS) break;
        const v = ePara[e];
        if (alvos && alvos.has(v) && !achados.has(v)) { achados.set(v, e); if (--falta === 0) break; }
        else if (!alvos && !achados.has(v)) achados.set(v, e);
        const rev = eDe[e];
        for (let q = iniOut[v]; q < iniOut[v + 1]; q++) {
          const f = out[q]; if (!permitida(e, f)) continue;
          if (ePara[f] === rev && iniOut[v + 1] - iniOut[v] > 1) continue; // sem retorno em U (exceto beco sem saída)
          const nt = t + eTempo[f]; if (nt < T[f]) { if (T[f] === Infinity) tocar(f); T[f] = nt; M[f] = M[e] + eLen[f]; P[f] = e; h.push(nt, f); }
        }
      }
      return achados;
    }
    /* A* de UM destino (traçado das ruas): heurística = distância em linha reta ÷ velocidade máxima do grafo (consistente → resultado idêntico ao Dijkstra, explorando bem menos). */
    let vmax = 0; const velMax = () => { if (!vmax) { for (let e = 0; e < nE; e++) if (eTempo[e] > 0) { const v = eLen[e] / eTempo[e]; if (v > vmax) vmax = v; } vmax = vmax || 40; } return vmax; };
    function varrerA(origem, alvo) {
      for (let q = 0; q < tocados; q++) T[tocadosL[q]] = Infinity; tocados = 0; const h = heapUnico; h.n = 0; const vm = velMax() * 1.001, la0 = lat[alvo], lo0 = lon[alvo], kx = Math.cos(la0 * Math.PI / 180) * 111000, ky = 110000;
      const H = v => { const dx = (lon[v] - lo0) * kx, dy = (lat[v] - la0) * ky; return Math.sqrt(dx * dx + dy * dy) / vm; };
      for (let q = iniOut[origem]; q < iniOut[origem + 1]; q++) { const e = out[q]; T[e] = eTempo[e]; M[e] = eLen[e]; P[e] = -1; tocar(e); h.push(T[e] + H(ePara[e]), e); }
      while (h.n) {
        h.pop(); const k = h.rk, e = h.rv, v = ePara[e]; if (k > T[e] + H(v) + 1e-9) continue; if (v === alvo) return e;
        const rev = eDe[e];
        for (let q = iniOut[v]; q < iniOut[v + 1]; q++) {
          const f = out[q]; if (!permitida(e, f)) continue; if (ePara[f] === rev && iniOut[v + 1] - iniOut[v] > 1) continue;
          const nt = T[e] + eTempo[f]; if (nt < T[f]) { if (T[f] === Infinity) tocar(f); T[f] = nt; M[f] = M[e] + eLen[f]; P[f] = e; h.push(nt + H(ePara[f]), f); }
        }
      }
      return undefined;
    }
    function caminho(eFinal) { const ns = []; let e = eFinal; const arestas = []; while (e !== -1) { arestas.push(e); e = P[e]; } arestas.reverse(); arestas.forEach((x, i) => { if (i === 0) ns.push(eDe[x]); ns.push(ePara[x]); }); return { nos: ns, arestas }; }

    function rota(la1, lo1, la2, lo2, rumo1, rumo2) {
      const a = snapParada(la1, lo1, undefined, rumo1), b = snapParada(la2, lo2, undefined, rumo2); if (!a || !b) return null;
      if (a.no === b.no) return { tempoS: 0, metros: 0, pontos: [[lon[a.no], lat[a.no]]], ruas: [] };
      const ef = varrerA(a.no, b.no); if (ef === undefined) return null;
      const c = caminho(ef), ruas = []; c.arestas.forEach(x => { const n = nomes[eNome[x]]; if (n && ruas[ruas.length - 1] !== n) ruas.push(n); });
      // saídas da rotatória: no fim de cada trecho de rotatória, quantas vias (fora da rotatória) dá para pegar ali
      const segSaidas = c.arestas.map(x => { if (!(eFlag[x] & ROT)) return 0; const v = ePara[x]; let k = 0; for (let q = iniOut[v]; q < iniOut[v + 1]; q++) { const f = out[q]; if (!(eFlag[f] & ROT) && ePara[f] !== eDe[x]) k++; } return k; });
      return { tempoS: T[ef], metros: M[ef], pontos: c.nos.map(i => [lon[i], lat[i]]), ruas, segNomes: c.arestas.map(x => nomes[eNome[x]] || ''), segMetros: c.arestas.map(x => eLen[x]), segTempo: c.arestas.map(x => eTempo[x]), segFlags: c.arestas.map(x => eFlag[x]), segSaidas };
    }
    // Matriz de tempo/distância reais entre pontos (assimétrica). inalcançável = Infinity.
    function matriz(pontos) {
      const n = pontos.length, tempo = new Float64Array(n * n).fill(Infinity), metros = new Float64Array(n * n).fill(Infinity), nos = [];
      for (const p of pontos) { const s = snapParada(p.lat, p.lon, undefined, p.rumo); nos.push(s ? s.no : -1); }
      const porNo = new Map(); nos.forEach((v, i) => { if (v >= 0) { const a = porNo.get(v); if (a) a.push(i); else porNo.set(v, [i]); } });
      for (let i = 0; i < n; i++) {
        if (nos[i] < 0) continue; tempo[i * n + i] = 0; metros[i * n + i] = 0;
        const alvos = new Map(); porNo.forEach((_, v) => { if (v !== nos[i]) alvos.set(v, true); });
        const ach = varrer(nos[i], alvos);
        ach.forEach((e, v) => { for (const j of porNo.get(v) || []) { tempo[i * n + j] = T[e]; metros[i * n + j] = M[e]; } });
        for (const j of porNo.get(nos[i]) || []) if (j !== i) { tempo[i * n + j] = 0; metros[i * n + j] = 0; }
      }
      return { n, tempo, metros, nos };
    }
    // Matriz ESPARSA: cada parada só mede as k vizinhas mais próximas (e para cedo). O resto fica "desconhecido".
    function matrizEsparsa(pontos, k, maxS, linhas) { // linhas (opcional): só calcula essas origens (usado para dividir entre Workers)
      const n = pontos.length, tempo = new Float64Array(n * n).fill(Infinity), metros = new Float64Array(n * n).fill(Infinity), conhecido = new Uint8Array(n * n), nos = pontos.map(p => { const sn = snapParada(p.lat, p.lon, undefined, p.rumo); return sn ? sn.no : -1; });
      const L = linhas || Array.from({ length: n }, (_, i) => i);
      for (const i of L) {
        if (nos[i] < 0) continue; tempo[i * n + i] = 0; metros[i * n + i] = 0; conhecido[i * n + i] = 1;
        const cand = []; for (let j = 0; j < n; j++) if (j !== i && nos[j] >= 0) cand.push([haversine(pontos[i].lat, pontos[i].lon, pontos[j].lat, pontos[j].lon), j]);
        cand.sort((a, b) => a[0] - b[0]); const alvos = new Map(), porNo = new Map();
        for (const [, j] of cand.slice(0, k || 12)) { if (nos[j] === nos[i]) { tempo[i * n + j] = 0; metros[i * n + j] = 0; conhecido[i * n + j] = 1; continue; } alvos.set(nos[j], true); const a = porNo.get(nos[j]); if (a) a.push(j); else porNo.set(nos[j], [j]); }
        if (alvos.size) { const ach = varrer(nos[i], alvos, maxS); ach.forEach((e, v) => { for (const j of porNo.get(v) || []) { tempo[i * n + j] = T[e]; metros[i * n + j] = M[e]; conhecido[i * n + j] = 1; } }); for (const [, js] of porNo) for (const j of js) conhecido[i * n + j] = 1; }
      }
      return { n, tempo, metros, conhecido, nos };
    }
    // Calcula exatamente apenas os pares pedidos [[i,j],...] (agrupados por origem).
    function completarPares(mx, pares, maxS) {
      const n = mx.n, porOrigem = new Map(); for (const [i, j] of pares) { const a = porOrigem.get(i); if (a) a.push(j); else porOrigem.set(i, [j]); }
      for (const [i, js] of porOrigem) { const alvos = new Map(), porNo = new Map(); for (const j of js) { if (mx.nos[j] === mx.nos[i]) { mx.tempo[i * n + j] = 0; mx.metros[i * n + j] = 0; mx.conhecido[i * n + j] = 1; continue; } alvos.set(mx.nos[j], true); const a = porNo.get(mx.nos[j]); if (a) a.push(j); else porNo.set(mx.nos[j], [j]); }
        if (!alvos.size) continue; const ach = varrer(mx.nos[i], alvos, maxS); ach.forEach((e, v) => { for (const j of porNo.get(v) || []) { mx.tempo[i * n + j] = T[e]; mx.metros[i * n + j] = M[e]; mx.conhecido[i * n + j] = 1; } }); for (const [, js2] of porNo) for (const j of js2) mx.conhecido[i * n + j] = 1; }
    }
    // Arestas (uma por par de nós) dentro da caixa, para desenho de mapa offline. cls: 0 local, 1 coletora, 2 rápida (pela velocidade média da aresta)
    function viasNaCaixa(w, s, e, n, minCls, max) {
      const R = [], vistos = new Set(); for (let i = 0; i < nE; i++) { const a = eDe[i], b = ePara[i]; if (!forte[a] && !forte[b]) continue; const la = lat[a], lo = lon[a], lb = lat[b], ob = lon[b]; if ((lo < w && ob < w) || (lo > e && ob > e) || (la < s && lb < s) || (la > n && lb > n)) continue;
        const v = eLen[i] / Math.max(eTempo[i], 0.1), cls = v >= 15 ? 2 : v >= 8.5 ? 1 : 0; if (cls < minCls) continue; const k = a < b ? a * nN + b : b * nN + a; if (vistos.has(k)) continue; vistos.add(k); R.push({ a: [lo, la], b: [ob, lb], cls }); if (R.length >= (max || 80000)) break; }
      return R;
    }
    return { configurar(o) { if (o && typeof o.snapAresta === 'boolean') usarSnapAresta = o.snapAresta; }, snapParada, viasNaCaixa, projetar, avaliarPonto, stats: { nosNaComponentePrincipal: forte.reduce((x, y) => x + y, 0), nos: nN, arestas: nE, restricoesAplicadas: nRestr, viasRoteaveis: g.nVias }, snap, rota, matriz, matrizEsparsa, completarPares, nomes };
  }
  const BANDEIRAS = Object.freeze({ ROT, PONTE, TUNEL });
  function criarMotor(osm) { return criarMotorDeGrafo(construirGrafo(osm)); }

  /* Formato binário do pacote de malha viária (.rgraph): u32 tamanho do cabeçalho JSON | cabeçalho (nomes, contagens) | colunas na ordem fixa. */
  const COLS = [['lat', Int32Array], ['lon', Int32Array], ['eDe', Int32Array], ['ePara', Int32Array], ['eLen', Float32Array], ['eTempo', Float32Array], ['eNome', Int32Array], ['forte', Uint8Array], ['proibidoPares', Int32Array], ['permitidosPares', Int32Array], ['gChaves', Float64Array], ['gInicios', Int32Array], ['gItens', Int32Array], ['eFlag', Uint8Array]];
  function serializarGrafo(g) {
    const arr = { ...g, gChaves: g.grade.chaves, gInicios: g.grade.inicios, gItens: g.grade.itens, eFlag: g.eFlag || new Uint8Array(g.eDe.length) };
    let cab = JSON.stringify({ v: 1, nomes: g.nomes, nRestr: g.nRestr, nVias: g.nVias, n: COLS.map(([k]) => arr[k].length) }); const enc = new TextEncoder(); let cb = enc.encode(cab); const pad = (4 + cb.length) % 8 ? 8 - (4 + cb.length) % 8 : 0; cb = enc.encode(cab + ' '.repeat(pad));
    const total = 4 + cb.length + COLS.reduce((t, [k]) => t + arr[k].byteLength + ((8 - arr[k].byteLength % 8) % 8), 0), out = new Uint8Array(total); new DataView(out.buffer).setUint32(0, cb.length, true); out.set(cb, 4); let p = 4 + cb.length;
    for (const [k] of COLS) { out.set(new Uint8Array(arr[k].buffer, arr[k].byteOffset, arr[k].byteLength), p); p += arr[k].byteLength + ((8 - arr[k].byteLength % 8) % 8); } return out;
  }
  function abrirGrafo(bytes) {
    let u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); if (u8.byteOffset % 8) u8 = Uint8Array.from(u8);
    const hl = new DataView(u8.buffer, u8.byteOffset).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl))); let p = u8.byteOffset + 4 + hl; const r = {};
    COLS.forEach(([k, T], q) => { if (q >= cab.n.length) { r[k] = null; return; } const n = cab.n[q]; r[k] = new T(u8.buffer, p, n); p += n * T.BYTES_PER_ELEMENT; p += (8 - (n * T.BYTES_PER_ELEMENT) % 8) % 8; });
    return { v: 1, lat: r.lat, lon: r.lon, eDe: r.eDe, ePara: r.ePara, eLen: r.eLen, eTempo: r.eTempo, eNome: r.eNome, eFlag: r.eFlag || new Uint8Array(r.eDe.length), nomes: cab.nomes, forte: r.forte, proibidoPares: r.proibidoPares, permitidosPares: r.permitidosPares, grade: { chaves: r.gChaves, inicios: r.gInicios, itens: r.gItens }, nRestr: cab.nRestr, nVias: cab.nVias };
  }

  /* Sequenciamento sobre matriz (custos assimétricos). índice 0 = início; 1..k paradas; k+1 = fim (opcional). */
  function otimizarMatriz(C, n, temFim, opc) {
    const o = opc || {}, t0 = Date.now(), lim = o.limiteMs || 3000, k = n - 1 - (temFim ? 1 : 0), c = (a, b) => C[a * n + b];
    const livre = new Set(); for (let i = 1; i <= k; i++) livre.add(i);
    let r = [0]; let at = 0; if (o.inicial && o.inicial.length === k) { r = [0, ...o.inicial]; livre.clear(); }
    while (livre.size) { let b = -1, bd = Infinity; for (const j of livre) { const d = c(at, j); if (d < bd || (d === bd && j < b)) { bd = d; b = j; } } livre.delete(b); r.push(b); at = b; }
    if (temFim) r.push(n - 1);
    const custo = () => { let s = 0; for (let i = 1; i < r.length; i++) s += c(r[i - 1], r[i]); return s; };
    if (o.somenteVizinho) return { ordem: r.filter(i => i >= 1 && i <= k), custo: custo(), ms: Date.now() - t0 };
    const L = temFim ? r.length - 1 : r.length; let passes = 0;
    const orMax0 = o.orMax || 10; let orMax = orMax0; const buscaLocal = (tLim, lo = 1, hi = L - 1) => { const janela = lo > 1 || hi < L - 1; let melhorou = true; /* janela [lo,hi]: no ILS só reotimiza ao redor da perturbação (O(janela·n) em vez de O(n²)) */ while (melhorou && Date.now() - t0 < tLim) {
      melhorou = false; passes++;
      // Or-opt (sem inverter): segmentos de 1..3
      for (let len = 1; len <= orMax; len++) for (let i = lo; i <= hi && i + len - 1 < L; i++) {
        const p = r[i - 1], s0 = r[i], s1 = r[i + len - 1], q = r[i + len];
        const rem = c(p, s0) + (q !== undefined ? c(s1, q) - c(p, q) : 0); let mg = 1e-9, mp = -1;
        for (let j = 0; j < r.length - 1; j++) { if (j >= i - 1 && j <= i + len - 1) continue; const u = r[j], v = r[j + 1]; const g = rem - (c(u, s0) + c(s1, v) - c(u, v)); if (g > mg) { mg = g; mp = j; } }
        if (mp >= 0) { const seg = r.splice(i, len); r.splice(mp > i ? mp - len + 1 : mp + 1, 0, ...seg); melhorou = true; }
      }
      // 2-opt dirigido com somas de prefixo (reverter i..j custa o trecho no sentido contrário)
      const fw = new Float64Array(r.length), bw = new Float64Array(r.length);
      const refaz = () => { for (let x = 1; x < r.length; x++) { fw[x] = fw[x - 1] + c(r[x - 1], r[x]); bw[x] = bw[x - 1] + c(r[x], r[x - 1]); } };
      refaz();
      for (let i = 1; i < L - 1; i++) for (let j = i + 1; j < L; j++) {
        if (janela && !(i >= lo && i <= hi) && !(j >= lo && j <= hi)) { if (j < lo) j = lo - 1; else break; continue; }
        const a = r[i - 1], ri = r[i], rj = r[j], d = j + 1 < r.length ? r[j + 1] : -1;
        const antes = c(a, ri) + (fw[j] - fw[i]) + (d >= 0 ? c(rj, d) : 0), depois = c(a, rj) + (bw[j] - bw[i]) + (d >= 0 ? c(ri, d) : 0);
        if (depois + 1e-9 < antes) { for (let l = i, q = j; l < q; l++, q--) { const t = r[l]; r[l] = r[q]; r[q] = t; } refaz(); melhorou = true; }
      }
    } };
    buscaLocal(lim);
    // Busca local iterada (ILS): perturba com double-bridge numa janela curta (preserva sentido, serve p/ custos assimétricos) e só aceita se melhorar.
    let iter = 0, ganhos = 0;
    /* ILS multiestratégia dentro do MESMO orçamento. Fase 1: 3 reinícios independentes (sementes diferentes) a partir da solução inicial — a variação entre sementes
     * é de ~1% (dp), e o melhor de vários reinícios curtos iguala o melhor de sementes longas; fase 2: busca global; fase 3: refino local. Cada fase parte da melhor
     * solução até então e só a substitui se o custo cair → nunca pior que a solução anterior. */
    if (o.ilsMs > 0 && k >= 8) { const inicio = r.slice(); let melhor = inicio, melhorC = custo();
      const fases = o.semJanela ? [{ w: 1, janela: false, or: orMax0, seed: 12345 }] : [{ w: 0.15, janela: true, or: orMax0, seed: 12345, reinicio: true }, { w: 0.15, janela: true, or: 3, seed: 22345, reinicio: true }, { w: 0.15, janela: true, or: orMax0, seed: 32345, reinicio: true }, { w: 0.2, janela: false, or: 3, seed: 777 }, { w: 0.35, janela: true, or: orMax0, seed: 99991 }];
      const rodar = (base, fase) => { let sd = (fase.seed + (o.semente || 0) * 7919) & 0x7fffffff; orMax = fase.or; r.length = 0; for (const x of base) r.push(x); let bestL = base.slice(), bestC = custo(); const fimFase = Date.now() + o.ilsMs * fase.w;
        const rn = m => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) % m;
        while (Date.now() < fimFase) { iter++; const W = Math.min(k, 40), a = 1 + rn(Math.max(1, L - 1 - W)), i1 = a + 1 + rn(Math.max(1, W / 3 | 0)), i2 = i1 + 1 + rn(Math.max(1, W / 3 | 0)), i3 = Math.min(L, i2 + 1 + rn(Math.max(1, W / 3 | 0)));
          if (!(a < i1 && i1 < i2 && i2 < i3 && i3 <= L)) continue; const novo = r.slice(0, i1).concat(r.slice(i2, i3), r.slice(i1, i2), r.slice(i3)); r.length = 0; for (const x of novo) r.push(x);
          if (fase.janela) buscaLocal(Infinity, Math.max(1, a - 3), Math.min(L - 1, i3 + 3)); else buscaLocal(Infinity); const cc = custo(); if (cc + 1e-9 < bestC) { bestC = cc; bestL = r.slice(); ganhos++; } else { r.length = 0; for (const x of bestL) r.push(x); } }
        return { ordem: bestL, custo: bestC }; };
      for (const fase of fases) { const res = rodar(fase.reinicio ? inicio : melhor, fase); if (res.custo + 1e-9 < melhorC) { melhor = res.ordem; melhorC = res.custo; } }
      r.length = 0; for (const x of melhor) r.push(x); }
    return { ordem: r.filter(i => i >= 1 && i <= k), custo: custo(), ms: Date.now() - t0, passes, iter, ganhos };
  }
  /* Otimização com matriz esparsa: custos desconhecidos são ESTIMADOS (haversine calibrado pelos pares conhecidos), a solução é
   * otimizada, e só os arcos realmente usados (e ainda desconhecidos) são calculados de verdade. Repete até todos os arcos
   * da solução serem exatos (máx. 6 rodadas). Resultado final: custo EXATO da sequência na malha. */
  /* Quantas vizinhas cada parada mede na matriz (as demais distâncias são estimadas e conferidas depois). Medido:
   * - 3 recortes (SP, Recife, Curitiba), 300 paradas: 12 vizinhas → 292/213/263 min; 40 → 266/184/247 min; todas → 263/182/247 min.
   * - São Paulo inteira, 300 paradas em 11 km: 12 → 707 min (cálculo 10 s no PC); 40 → 664 min (16 s); todas → 192 s só a matriz (lento demais).
   * Até 60 paradas mede todas; acima, 40. */
  const MATRIZ_COMPLETA_ATE = 60, VIZINHAS = 40;
  function vizinhasMatriz(nPontos) { return nPontos - 1 <= MATRIZ_COMPLETA_ATE ? nPontos : VIZINHAS; }
  const PROIBIDO = 1e7; // segundos: ~115 dias, maior que qualquer rota real
  function otimizarEsparso(motor, pontos, mx, opc) {
    const n = mx.n, o = opc || {}; const t0 = Date.now(); const razoes = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && mx.conhecido[i * n + j]) { const h = haversine(pontos[i].lat, pontos[i].lon, pontos[j].lat, pontos[j].lon); if (h > 50 && Number.isFinite(mx.tempo[i * n + j])) razoes.push(mx.tempo[i * n + j] / h); }
    razoes.sort((a, b) => a - b); const fator = (razoes.length ? razoes[razoes.length >> 1] : 0.15) * 1.25; // 1,25 = margem: estimativa pessimista evita escolher arcos "bons demais para ser verdade"
    const custo = () => { const C = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = mx.tempo[i * n + j]; C[i * n + j] = mx.conhecido[i * n + j] ? (Number.isFinite(t) ? t : PROIBIDO) : haversine(pontos[i].lat, pontos[i].lon, pontos[j].lat, pontos[j].lon) * fator; } return C; }; // trecho sem caminho (mão única, retorno proibido) vira custo enorme, nunca Infinity: Infinity quebra a busca local e a rota saía com um trecho impossível
    /* Parada sem saída (fim de rua de mão única, área isolada): nenhuma das vizinhas conhecidas é alcançável a partir dela. Calcula a linha inteira (uma só varredura)
     * para o otimizador saber que ela só cabe no FIM da rota; antes, a rota saía com um trecho impossível no meio. */
    for (let i = 1; i < n; i++) { let conh = 0, fin = 0; for (let j = 0; j < n; j++) if (j !== i && mx.conhecido[i * n + j]) { conh++; if (Number.isFinite(mx.tempo[i * n + j])) fin++; }
      if (conh > 0 && fin === 0) { const pares = []; for (let j = 0; j < n; j++) if (j !== i && !mx.conhecido[i * n + j]) pares.push([i, j]); if (pares.length) motor.completarPares(mx, pares, o.maxS); } }
    /* Orçamento de busca proporcional ao tamanho: a medição (tests/otimizacao/curva.cjs) mostrou que com 100 paradas 1,5 s de busca extra já dá a mesma rota que 6 s
     * (0,0% de diferença em 3 cidades). 15 ms por parada, no mínimo 500 ms; nunca passa do que o perfil do aparelho permite. */
    const ilsTotal = Math.min(o.ilsMs || 0, Math.max(500, 15 * (n - 1)));
    let ord, rodadas = 0, calculados = 0, completa = true; for (let q = 0; q < n * n && completa; q++) if (!mx.conhecido[q]) completa = false;
    const impossivel = seq => { for (let q = 1; q < seq.length; q++) if (mx.conhecido[seq[q - 1] * n + seq[q]] && !Number.isFinite(mx.tempo[seq[q - 1] * n + seq[q]])) return true; return false; };
    for (; rodadas < 6 || (rodadas < 9 && ord && impossivel([0, ...ord.ordem, ...(o.temFim ? [n - 1] : [])])); rodadas++) { // passa de 6 rodadas só se a sequência ainda tem um trecho sem caminho
      const C = custo(); ord = otimizarMatriz(C, n, !!o.temFim, { limiteMs: (rodadas === 0 ? (o.limiteMs || 3000) : Math.min(o.limiteMs || 3000, 800)), somenteVizinho: !!o.somenteVizinho, orMax: o.orMax, semJanela: o.semJanela, semente: o.semente, ilsMs: Math.round(ilsTotal * (rodadas === 0 ? (completa ? 1 : 0.6) : 0.4 / 3)), /* matriz completa: uma rodada só, leva o orçamento inteiro */ /* ILS: 60% do orçamento na 1ª rodada, 40% repartido nas seguintes */ inicial: ord ? ord.ordem : null }); const seq = [0, ...ord.ordem, ...(o.temFim ? [n - 1] : [])]; const faltam = [];
      for (let q = 1; q < seq.length; q++) if (!mx.conhecido[seq[q - 1] * n + seq[q]]) faltam.push([seq[q - 1], seq[q]]);
      if (!faltam.length && !impossivel(seq)) break; if (faltam.length) motor.completarPares(mx, faltam, o.maxS); calculados += faltam.length;
    }
    const C = custo(), seq = [0, ...ord.ordem, ...(o.temFim ? [n - 1] : [])]; let exato = true; for (let q = 1; q < seq.length; q++) if (!mx.conhecido[seq[q - 1] * n + seq[q]]) exato = false;
    return { C, ordem: ord.ordem, custo: custoSequencia(C, n, seq), exato, rodadas: rodadas + 1, arcosCompletados: calculados, fatorEstimativa: fator, ms: Date.now() - t0 };
  }
  /* Inserção de UMA entrega nova numa rota já em andamento, sem reordenar o resto.
   * pts: [{lat,lon}] com pts[0] = posição atual; ordem: índices (de pts) na ordem atual das paradas restantes; novo: {lat,lon}; fim: ponto final fixo (opcional).
   * Escolhe as K posições mais baratas por estimativa (haversine) e decide pelas rotas EXATAS na malha. Devolve {posicao, ordemNova, custoExtraS, avaliadas}. */
  function inserirParada(motor, pts, ordem, novo, opc) {
    const o = Object.assign({ k: 10, minPos: 0, maxPos: Infinity }, opc || {}), seq = [0, ...ordem].map(i => pts[i]); if (o.fim) seq.push(o.fim);
    if (!Number.isFinite(o.minPos)) o.minPos = 0; if (!Number.isFinite(o.maxPos)) o.maxPos = Infinity; if (!Number.isFinite(o.k)) o.k = 10;
    const est = []; for (let i = 0; i + 1 < seq.length; i++) { const a = seq[i], b = seq[i + 1]; est.push({ i, d: haversine(a.lat, a.lon, novo.lat, novo.lon) + haversine(novo.lat, novo.lon, b.lat, b.lon) - haversine(a.lat, a.lon, b.lat, b.lon) }); }
    est.push({ i: seq.length - 1, d: haversine(seq[seq.length - 1].lat, seq[seq.length - 1].lon, novo.lat, novo.lon) }); // no fim (só se não há ponto final fixo)
    const cand = est.filter(e => !(o.fim && e.i === seq.length - 1)).filter(e => e.i >= o.minPos && e.i <= o.maxPos).sort((a, b) => a.d - b.d).slice(0, o.k); /* minPos/maxPos: respeita posições fixas e prioridades já definidas */ let melhor = null, avaliadas = 0;
    const t = (a, b) => { const r = motor.rota(a.lat, a.lon, b.lat, b.lon); return r ? r.tempoS : Infinity; };
    for (const c of cand) { const a = seq[c.i], b = seq[c.i + 1]; const ida = t(a, novo), volta = b ? t(novo, b) : 0, direto = b ? t(a, b) : 0; avaliadas++; const extra = ida + volta - direto; if (!melhor || extra < melhor.extra) melhor = { i: c.i, extra }; }
    if (!melhor || !Number.isFinite(melhor.extra)) return null; // sem caminho viável: o chamador decide (nunca insere às cegas)
    return { posicao: melhor.i, custoExtraS: melhor.extra, avaliadas };
  }
  /* Restrições do entregador sobre uma ordem já otimizada. Índices = índices de pts (1..n-1; 0 = posição atual, n-1 = fim fixo se temFim).
   * fixas: { indice: posição 1-based entre as paradas pendentes } — a entrega fica exatamente nessa posição.
   * prioritarias: [indices] — vêm antes de todas as demais paradas livres (entre si, na melhor ordem). Entregas concluídas não entram: o chamador passa só as pendentes. */
  function aplicarRestricoes(C, n, ordem, temFim, fixas, prioritarias) {
    const k = ordem.length, fx = Object.entries(fixas || {}).map(([i, p]) => [+i, +p]).filter(([i]) => ordem.includes(i)).sort((a, b) => a[1] - b[1]);
    const pos = fx.map(x => x[1]); if (new Set(pos).size !== pos.length || pos.some(p => !(p >= 1 && p <= k))) throw new Error('posições fixas inválidas');
    const prio = new Set(prioritarias || []), eFixa = new Set(fx.map(x => x[0])), c = (a, b) => C[a * n + b], BIG = 1e7, fimNo = temFim ? n - 1 : -1;
    let livres = ordem.filter(i => !eFixa.has(i)); livres = [...livres.filter(i => prio.has(i)), ...livres.filter(i => !prio.has(i))]; // prioritárias antes (ordem relativa preservada)
    const slot = new Array(k).fill(null); for (const [i, p] of fx) slot[p - 1] = i; let q = 0; for (let s = 0; s < k; s++) if (slot[s] === null) slot[s] = livres[q++];
    const livreSlot = s => !eFixa.has(slot[s]);
    const segmentos = () => { const seg = []; let ini = -1; for (let s = 0; s <= k; s++) { if (s < k && livreSlot(s)) { if (ini < 0) ini = s; } else if (ini >= 0) { seg.push([ini, s - 1]); ini = -1; } } return seg; };
    const otimizarSegmentos = () => { for (const [a, b] of segmentos()) { const m = b - a + 1; if (m < 2) continue; const prev = a === 0 ? 0 : slot[a - 1], next = b === k - 1 ? fimNo : slot[b + 1], itens = slot.slice(a, b + 1);
      const nos = [prev, ...itens, ...(next >= 0 ? [next] : [])], N = nos.length, S = new Float64Array(N * N); for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) S[x * N + y] = x === y ? 0 : c(nos[x], nos[y]) + (y >= 1 && y <= m && prio.has(nos[y]) && x >= 1 && !prio.has(nos[x]) ? BIG : 0);
      const o = otimizarMatriz(S, N, next >= 0, { limiteMs: 300, ilsMs: 150 }), nova = o.ordem.map(x => nos[x]); // custo atual × novo: só troca se melhorar
      const custoSeg = seq => { let t = c(prev, seq[0]); for (let i = 1; i < seq.length; i++) t += c(seq[i - 1], seq[i]); if (next >= 0) t += c(seq[seq.length - 1], next); return t; };
      const pen = seq => { let p = 0; for (let i = 1; i < seq.length; i++) if (prio.has(seq[i]) && !prio.has(seq[i - 1])) p++; return p; };
      if (pen(nova) <= pen(itens) && custoSeg(nova) < custoSeg(itens) - 1e-9) for (let i = 0; i < m; i++) slot[a + i] = nova[i]; } };
    const custoTotal = () => { let t = c(0, slot[0]); for (let s = 1; s < k; s++) t += c(slot[s - 1], slot[s]); if (temFim) t += c(slot[k - 1], fimNo); return t; };
    otimizarSegmentos();
    // trocas entre posições livres da MESMA classe (prioritária/comum) mantêm as restrições; aceita só se reduz o custo total
    for (let rod = 0; rod < 4; rod++) { let melhorou = false, base = custoTotal();
      for (let s1 = 0; s1 < k; s1++) { if (!livreSlot(s1)) continue; for (let s2 = s1 + 1; s2 < k; s2++) { if (!livreSlot(s2) || prio.has(slot[s1]) !== prio.has(slot[s2])) continue;
        [slot[s1], slot[s2]] = [slot[s2], slot[s1]]; const t = custoTotal(); if (t < base - 1e-9) { base = t; melhorou = true; } else [slot[s1], slot[s2]] = [slot[s2], slot[s1]]; } }
      otimizarSegmentos(); if (!melhorou) break; }
    return { ordem: slot.slice(), custo: custoTotal() };
  }
  /* Engine completo com restrições: otimiza tudo e depois aplica fixas/prioritárias (ver aplicarRestricoes). */
  /* Garantias: a ordem é uma permutação exata das paradas (nenhuma perdida/duplicada), fixas nas posições pedidas e prioritárias antes das demais livres. Lança erro se violar. */
  function verificarOrdem(ordem, k, fixas, prioritarias) {
    if (!Array.isArray(ordem) && !(ordem && ordem.length >= 0)) throw new Error('ordem inválida');
    if (ordem.length !== k || new Set(ordem).size !== k || ordem.some(i => !(i >= 1 && i <= k))) throw new Error('ordem inválida: parada perdida ou duplicada');
    const fx = fixas || {}; for (const [i, p] of Object.entries(fx)) if (ordem[p - 1] !== +i) throw new Error('posição fixa violada');
    const prio = new Set(prioritarias || []); if (prio.size) { const livres = ordem.filter(i => !(i in fx)); let viu = false; for (const i of livres) { if (!prio.has(i)) viu = true; else if (viu) throw new Error('prioridade violada'); } }
    return true;
  }
  function otimizarComRestricoes(motor, pontos, mx, opc) {
    const o = opc || {}, r = otimizarEsparso(motor, pontos, mx, o), kk = mx.n - 1 - (o.temFim ? 1 : 0); verificarOrdem(r.ordem, kk);
    if (!(o.fixas && Object.keys(o.fixas).length) && !(o.prioritarias && o.prioritarias.length)) return r;
    const a = aplicarRestricoes(r.C, mx.n, r.ordem, !!o.temFim, o.fixas, o.prioritarias), seq = [0, ...a.ordem, ...(o.temFim ? [mx.n - 1] : [])]; let exato = true;
    for (let q = 1; q < seq.length; q++) if (!mx.conhecido[seq[q - 1] * mx.n + seq[q]]) { exato = false; motor.completarPares(mx, [[seq[q - 1], seq[q]]], o.maxS); }
    if (!exato) { exato = true; for (let q = 1; q < seq.length; q++) if (!mx.conhecido[seq[q - 1] * mx.n + seq[q]]) exato = false; }
    verificarOrdem(a.ordem, kk, o.fixas, o.prioritarias); const acrescimoPct = r.custo > 0 ? +(100 * (a.custo / r.custo - 1)).toFixed(1) : 0; // quanto as restrições custaram em relação à melhor rota sem elas (estimativa na mesma matriz)
    return Object.assign({}, r, { ordem: a.ordem, custo: a.custo, exato, restrito: true, custoSemRestricoes: r.custo, acrescimoPct });
  }
  function custoSequencia(C, n, ordemComInicio) { let s = 0; for (let i = 1; i < ordemComInicio.length; i++) s += C[ordemComInicio[i - 1] * n + ordemComInicio[i]]; return s; }

  return Object.freeze({ BANDEIRAS, vizinhasMatriz, criarMotor, construirGrafo, criarMotorDeGrafo, serializarGrafo, abrirGrafo, otimizarMatriz, otimizarEsparso, otimizarComRestricoes, aplicarRestricoes, verificarOrdem, inserirParada, custoSequencia, haversine });
});
