/* Radian Engine (prova de conceito) — roteamento e otimização 100% locais sobre dados do OpenStreetMap.
 * - Grafo viário direcionado, perfil moto (mão única, acesso, velocidades por classe de via).
 * - Dijkstra baseado em ARESTAS: respeita restrições de conversão (no_ e only_) e proíbe retorno em U.
 * - Matriz de tempos/distâncias reais entre paradas (assimétrica).
 * - Sequenciamento: vizinho mais próximo + Or-opt + 2-opt dirigido sobre a matriz viária.
 * NÃO FAZ (ainda): vias como via (via=way) em restrições, semáforos/pedágios, trânsito, curva a curva,
 * snap na aresta (usa o nó mais próximo), prioridades/paradas obrigatórias, escala metropolitana (sem CH).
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
  function velocidadeMs(t) {
    let v = VEL_KMH[t.highway]; const m = parseFloat(String(t.maxspeed || '').replace(',', '.'));
    if (Number.isFinite(m) && m > 0 && m < v) v = m;
    return v / 3.6;
  }

  function criarMotor(osm) {
    const el = osm.elements || [], pos = new Map(), vias = [], restr = [];
    for (const e of el) { if (e.type === 'node') pos.set(e.id, e); else if (e.type === 'way' && e.tags && acessoMoto(e.tags)) vias.push(e); else if (e.type === 'relation' && e.tags && e.tags.type === 'restriction') restr.push(e); }
    const idNo = new Map(), lat = [], lon = [];
    const no = id => { let i = idNo.get(id); if (i === undefined) { const p = pos.get(id); i = lat.length; idNo.set(id, i); lat.push(p.lat); lon.push(p.lon); } return i; };
    const eDe = [], ePara = [], eLen = [], eTempo = [], eVia = [], eNome = [], nomes = [''], nomeIdx = new Map([['', 0]]);
    const porViaFim = new Map(), porViaIni = new Map(); // wayId|nóOSM -> arestas
    const guardar = (m, k, e) => { const a = m.get(k); if (a) a.push(e); else m.set(k, [e]); };
    for (const w of vias) {
      const s = sentido(w.tags), v = velocidadeMs(w.tags), nm = w.tags.name || w.tags.ref || '';
      let ni = nomeIdx.get(nm); if (ni === undefined) { ni = nomes.length; nomes.push(nm); nomeIdx.set(nm, ni); }
      for (let k = 1; k < w.nodes.length; k++) {
        const a = w.nodes[k - 1], b = w.nodes[k]; if (!pos.has(a) || !pos.has(b) || a === b) continue;
        const ia = no(a), ib = no(b), L = haversine(lat[ia], lon[ia], lat[ib], lon[ib]);
        const add = (x, y, ox, oy) => { const id = eDe.length; eDe.push(x); ePara.push(y); eLen.push(L); eTempo.push(L / v); eVia.push(w.id); eNome.push(ni); guardar(porViaFim, w.id + '|' + oy, id); guardar(porViaIni, w.id + '|' + ox, id); };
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
    // índice espacial (grade)
    const CEL = 0.002, grade = new Map(), kc = (la, lo) => Math.floor(la / CEL) + ',' + Math.floor(lo / CEL);
    for (let i = 0; i < nN; i++) { if (!forte[i] || iniOut[i + 1] === iniOut[i]) continue; const k = kc(lat[i], lon[i]); const a = grade.get(k); if (a) a.push(i); else grade.set(k, [i]); }
    function snap(la, lo, raioM) {
      const lim = raioM || 150; let melhor = -1, bd = Infinity;
      const cy = Math.floor(la / CEL), cx = Math.floor(lo / CEL), anel = Math.ceil(lim / 200) + 1;
      for (let dy = -anel; dy <= anel; dy++) for (let dx = -anel; dx <= anel; dx++) { const a = grade.get((cy + dy) + ',' + (cx + dx)); if (!a) continue; for (const i of a) { const d = haversine(la, lo, lat[i], lon[i]); if (d < bd) { bd = d; melhor = i; } } }
      return bd <= lim ? { no: melhor, distanciaM: bd } : null;
    }

    // heap binário (chave, valor), remoção preguiçosa
    class Heap { constructor() { this.k = []; this.v = []; } get n() { return this.k.length; }
      push(key, val) { const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val); while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
      pop() { const k = this.k, v = this.v, rk = k[0], rv = v[0], lk = k.pop(), lv = v.pop(), n = k.length; if (n) { let i = 0; while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; } return [rk, rv]; } }

    const T = new Float64Array(nE), M = new Float64Array(nE), P = new Int32Array(nE);
    // Dijkstra por arestas a partir de um nó. alvos: Map(nó -> true). Para quando todos forem alcançados.
    function varrer(origem, alvos, maxS) {
      T.fill(Infinity); const h = new Heap(); let falta = alvos ? alvos.size : -1; const achados = new Map();
      for (let q = iniOut[origem]; q < iniOut[origem + 1]; q++) { const e = out[q]; T[e] = eTempo[e]; M[e] = eLen[e]; P[e] = -1; h.push(T[e], e); }
      while (h.n) {
        const [t, e] = h.pop(); if (t > T[e]) continue; if (maxS && t > maxS) break;
        const v = ePara[e];
        if (alvos && alvos.has(v) && !achados.has(v)) { achados.set(v, e); if (--falta === 0) break; }
        else if (!alvos && !achados.has(v)) achados.set(v, e);
        const rev = eDe[e];
        for (let q = iniOut[v]; q < iniOut[v + 1]; q++) {
          const f = out[q]; if (!permitida(e, f)) continue;
          if (ePara[f] === rev && iniOut[v + 1] - iniOut[v] > 1) continue; // sem retorno em U (exceto beco sem saída)
          const nt = t + eTempo[f]; if (nt < T[f]) { T[f] = nt; M[f] = M[e] + eLen[f]; P[f] = e; h.push(nt, f); }
        }
      }
      return achados;
    }
    function caminho(eFinal) { const ns = []; let e = eFinal; const arestas = []; while (e !== -1) { arestas.push(e); e = P[e]; } arestas.reverse(); arestas.forEach((x, i) => { if (i === 0) ns.push(eDe[x]); ns.push(ePara[x]); }); return { nos: ns, arestas }; }

    function rota(la1, lo1, la2, lo2) {
      const a = snap(la1, lo1), b = snap(la2, lo2); if (!a || !b) return null;
      if (a.no === b.no) return { tempoS: 0, metros: 0, pontos: [[lon[a.no], lat[a.no]]], ruas: [] };
      const ach = varrer(a.no, new Map([[b.no, true]])); const ef = ach.get(b.no); if (ef === undefined) return null;
      const c = caminho(ef), ruas = []; c.arestas.forEach(x => { const n = nomes[eNome[x]]; if (n && ruas[ruas.length - 1] !== n) ruas.push(n); });
      return { tempoS: T[ef], metros: M[ef], pontos: c.nos.map(i => [lon[i], lat[i]]), ruas };
    }
    // Matriz de tempo/distância reais entre pontos (assimétrica). inalcançável = Infinity.
    function matriz(pontos) {
      const n = pontos.length, tempo = new Float64Array(n * n).fill(Infinity), metros = new Float64Array(n * n).fill(Infinity), nos = [];
      for (const p of pontos) { const s = snap(p.lat, p.lon); nos.push(s ? s.no : -1); }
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
    return { stats: { nosNaComponentePrincipal: forte.reduce((x, y) => x + y, 0), nos: nN, arestas: nE, restricoesAplicadas: nRestr, viasRoteaveis: vias.length }, snap, rota, matriz, nomes };
  }

  /* Sequenciamento sobre matriz (custos assimétricos). índice 0 = início; 1..k paradas; k+1 = fim (opcional). */
  function otimizarMatriz(C, n, temFim, opc) {
    const o = opc || {}, t0 = Date.now(), lim = o.limiteMs || 3000, k = n - 1 - (temFim ? 1 : 0), c = (a, b) => C[a * n + b];
    const livre = new Set(); for (let i = 1; i <= k; i++) livre.add(i);
    const r = [0]; let at = 0; while (livre.size) { let b = -1, bd = Infinity; for (const j of livre) { const d = c(at, j); if (d < bd || (d === bd && j < b)) { bd = d; b = j; } } livre.delete(b); r.push(b); at = b; }
    if (temFim) r.push(n - 1);
    const custo = () => { let s = 0; for (let i = 1; i < r.length; i++) s += c(r[i - 1], r[i]); return s; };
    if (o.somenteVizinho) return { ordem: r.filter(i => i >= 1 && i <= k), custo: custo(), ms: Date.now() - t0 };
    const L = temFim ? r.length - 1 : r.length; let melhorou = true, passes = 0;
    while (melhorou && Date.now() - t0 < lim) {
      melhorou = false; passes++;
      // Or-opt (sem inverter): segmentos de 1..3
      for (let len = 1; len <= 3; len++) for (let i = 1; i + len - 1 < L; i++) {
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
        const a = r[i - 1], ri = r[i], rj = r[j], d = j + 1 < r.length ? r[j + 1] : -1;
        const antes = c(a, ri) + (fw[j] - fw[i]) + (d >= 0 ? c(rj, d) : 0), depois = c(a, rj) + (bw[j] - bw[i]) + (d >= 0 ? c(ri, d) : 0);
        if (depois + 1e-9 < antes) { for (let l = i, q = j; l < q; l++, q--) { const t = r[l]; r[l] = r[q]; r[q] = t; } refaz(); melhorou = true; }
      }
    }
    return { ordem: r.filter(i => i >= 1 && i <= k), custo: custo(), ms: Date.now() - t0, passes };
  }
  function custoSequencia(C, n, ordemComInicio) { let s = 0; for (let i = 1; i < ordemComInicio.length; i++) s += C[ordemComInicio[i - 1] * n + ordemComInicio[i]]; return s; }

  return Object.freeze({ criarMotor, otimizarMatriz, custoSequencia, haversine });
});
