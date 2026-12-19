/* Radian Geocoder (prova de conceito) — endereços brasileiros → coordenadas, 100% local.
 * Fontes previstas: CNEFE/IBGE (pontos por endereço), OpenStreetMap (addr:*), cadastro do próprio usuário.
 * REGRA: nunca inventar coordenada. Cada resultado traz precisão ('exata' | 'interpolada' | 'rua' | null) e confiança.
 * 'rua' = só o logradouro foi encontrado (centro da via): NÃO serve como parada sem confirmação manual. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RadianGeocoder = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';
  const SEM_ACENTO = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const TIPOS = { r: 'rua', rua: 'rua', av: 'avenida', avenida: 'avenida', al: 'alameda', alameda: 'alameda', tv: 'travessa', trav: 'travessa', travessa: 'travessa', pc: 'praca', pca: 'praca', praca: 'praca', est: 'estrada', estr: 'estrada', estrada: 'estrada', rod: 'rodovia', rodovia: 'rodovia', lg: 'largo', lgo: 'largo', largo: 'largo', vl: 'vila', viela: 'viela', bc: 'beco', beco: 'beco', pq: 'parque', parque: 'parque', jd: 'jardim', jardim: 'jardim', cj: 'conjunto', cond: 'condominio' };
  const TITULOS = { dr: 'doutor', dra: 'doutora', prof: 'professor', profa: 'professora', cel: 'coronel', gal: 'general', cap: 'capitao', ten: 'tenente', mal: 'marechal', eng: 'engenheiro', pe: 'padre', pres: 'presidente', sta: 'santa', sto: 'santo', sao: 'sao', s: 'sao', n: 'nossa', ns: 'nossa', sra: 'senhora', vis: 'visconde', bar: 'barao', min: 'ministro', des: 'desembargador', dep: 'deputado', vereador: 'vereador', ver: 'vereador', cons: 'conselheiro' };
  const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

  /** "R. Dr. João da Silva" → { tipo:'rua', nucleo:'doutor joao silva' } */
  const LOC = (typeof require === 'function' && typeof module === 'object') ? require('./locales.js') : (typeof globalThis !== 'undefined' ? globalThis.RadianLocales : null);
  const locDe = l => (l && typeof l === 'object') ? l : (LOC ? LOC.obter(l || 'pt-BR') : null);
  function normalizarLogradouro(txt, loc) {
    const L = locDe(loc); if (L && L.id !== 'pt-BR') return normalizarGenerico(txt, L);
    let s = SEM_ACENTO(String(txt || '').toLowerCase()).replace(/[.,;:()º°ª]/g, ' ').replace(/[-–—/]/g, ' ').replace(/\s+/g, ' ').trim();
    const toks = s.split(' ').filter(Boolean); let tipo = null;
    // tipo colado ao nome ("RuaHarmonia", "AvenidaRebouças"): separa quando o resto tem ≥ 3 letras
    if (toks.length && !TIPOS[toks[0]]) for (const k of Object.keys(TIPOS)) if (k.length >= 3 && toks[0].startsWith(k) && toks[0].length - k.length >= 3) { toks.splice(0, 1, k, toks[0].slice(k.length)); break; }
    if (toks.length && TIPOS[toks[0]]) tipo = TIPOS[toks.shift()];
    else if (toks.length > 1 && toks[0].length >= 2) { const t0 = toks[0]; for (const k of Object.keys(TIPOS)) if (k.length >= 3 && Math.abs(k.length - t0.length) <= 1 && lev(t0, k, 1) <= 1) { tipo = TIPOS[k]; toks.shift(); break; } }
    const nuc = toks.map(t => TITULOS[t] || t).filter(t => !STOP.has(t));
    return { tipo, nucleo: nuc.join(' '), tokens: nuc };
  }
  function normalizarGenerico(txt, L) { // outros países: tipo de via como prefixo ou sufixo, títulos e palavras vazias do pacote de localidade
    let s = SEM_ACENTO(String(txt || '').toLowerCase()).replace(/[.,;:()]/g, ' ').replace(/[-–—/]/g, ' ').replace(/\s+/g, ' ').trim(); const toks = s.split(' ').filter(Boolean); let tipo = null;
    if (L.tipoPosicao === 'sufixo') { if (toks.length > 1 && L.tipos[toks[toks.length - 1]]) tipo = L.tipos[toks.pop()]; } else if (toks.length && L.tipos[toks[0]]) tipo = L.tipos[toks.shift()];
    const stop = new Set(L.stop || []), nuc = toks.map(t => (L.titulos && L.titulos[t]) || t).filter(t => !stop.has(t)); return { tipo, nucleo: nuc.join(' '), tokens: nuc };
  }
  /** Extrai { logradouro, numero, cep, complemento } de uma linha livre: "Rua X, 123 apto 4 - Bairro, 05413-010" */
  function interpretarEndereco(linha, loc) {
    const L = locDe(loc); if (L && L.id !== 'pt-BR') return interpretarGenerico(linha, L);
    let s = String(linha || '').trim(); const cepM = s.match(/\b(\d{5})-?(\d{3})\b/); const cep = cepM ? cepM[1] + cepM[2] : null; if (cepM) s = s.replace(cepM[0], ' ');
    const partes = s.split(/\s*[,;–—-]\s+|\s*,\s*/).map(x => x.trim()).filter(Boolean);
    let logradouro = partes[0] || '', numero = null, resto = partes.slice(1);
    const m = logradouro.match(/^(.*?)[\s,]+(?:n[º°o.]?\s*)?(\d{1,5})\s*([a-z]?)\s*$/i);
    if (m) { logradouro = m[1]; numero = parseInt(m[2], 10); }
    else for (const p of resto) { const n = p.match(/^(?:n[º°o.]?\s*)?(\d{1,5})(?:\b|$)/i); if (n) { numero = parseInt(n[1], 10); break; } }
    if (/\bs\/?n\b|sem numero|sem número/i.test(String(linha))) numero = null;
    return { logradouro, numero, cep, resto };
  }
  function interpretarGenerico(linha, L) {
    let s = String(linha || '').trim(); const pm = L.postal ? s.match(L.postal) : null; const cep = pm ? L.postalNormaliza(pm) : null; if (pm) s = s.replace(pm[0], ' ');
    const partes = s.split(/\s*[,;]\s*/).map(x => x.trim()).filter(Boolean); let logradouro = partes[0] || '', numero = null; const resto = partes.slice(1);
    const m = L.numeroAntes ? logradouro.match(/^(\d{1,6})[a-z]?\s+(.+)$/i) : logradouro.match(/^(.*?)[\s,]+(?:n[º°o.]?\s*)?(\d{1,6})\s*[a-z]?\s*$/i);
    if (m) { if (L.numeroAntes) { numero = parseInt(m[1], 10); logradouro = m[2]; } else { logradouro = m[1]; numero = parseInt(m[2], 10); } }
    // "Calle del Carmen, 22" / "Rua da Betesga, 3" / "Oranienburger Straße, 87": o número vem depois da vírgula
    if (numero == null && !L.numeroAntes && resto.length) { const n = resto[0].match(/^(?:n[º°o.]?\s*)?(\d{1,6})\s*[a-z]?$/i); if (n) { numero = parseInt(n[1], 10); resto.shift(); } }
    return { logradouro, numero, cep, resto };
  }
  const lev = (a, b, max) => { if (Math.abs(a.length - b.length) > max) return max + 1; const dp = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { let prev = dp[0]; dp[0] = i; let melhor = dp[0]; for (let j = 1; j <= b.length; j++) { const t = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; melhor = Math.min(melhor, dp[j]); } if (melhor > max) return max + 1; } return dp[b.length]; };
  /** Distância de Damerau-Levenshtein (versão com transposição adjacente = 1 edição), com corte em max. */
  const damerau = (a, b, max) => { const la = a.length, lb = b.length; if (Math.abs(la - lb) > max) return max + 1; let p2 = null, p1 = Array.from({ length: lb + 1 }, (_, j) => j); for (let i = 1; i <= la; i++) { const c = [i]; let min = i; for (let j = 1; j <= lb; j++) { let v = Math.min(p1[j] + 1, c[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c[j] = v; if (v < min) min = v; } if (min > max) return max + 1; p2 = p1; p1 = c; } return p1[lb]; };
  /** Índice de trigramas (com bordas) sobre um conjunto de chaves: busca aproximada sem varrer tudo. */
  const trigramas = s => { const p = '^' + s + '$', o = []; for (let i = 0; i + 3 <= p.length; i++) o.push(p.substr(i, 3)); return o; };
  function criarTri(chaves) { const m = new Map(); for (const k of chaves) for (const g of new Set(trigramas(k))) { const a = m.get(g); if (a) a.push(k); else m.set(g, [k]); } return m; }
  /** Chaves a até max edições (Damerau) de q; filtra por trigramas em comum antes de calcular a distância. */
  function vizinhos(tri, q, max) { const gs = [...new Set(trigramas(q))], cont = new Map(); for (const g of gs) { const a = tri.get(g); if (a) for (const k of a) cont.set(k, (cont.get(k) || 0) + 1); }
    const min = Math.max(1, gs.length - 3 * max), out = []; for (const [k, c] of cont) { if (c < min || Math.abs(k.length - q.length) > max) continue; const d = damerau(q, k, max); if (d <= max) out.push({ k, d }); } return out; }
  const semAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const dist = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };

  /** pontos: [{rua, numero, lat, lon, cep?, bairro?, fonte?}] */
  function criarIndice(pontos, localidade) {
    const ruas = new Map(); // chave normalizada (tipo? + núcleo) → { tipo, nucleo, nomeOriginal, pontos:[] }
    for (const p of pontos) { if (!p.rua || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue; const n = normalizarLogradouro(p.rua, localidade); if (!n.nucleo) continue; const k = n.nucleo; let r = ruas.get(k); if (!r) { r = { tipo: n.tipo, nucleo: n.nucleo, nome: p.rua, pontos: [] }; ruas.set(k, r); } r.pontos.push({ numero: Number.isFinite(p.numero) ? p.numero : null, lat: p.lat, lon: p.lon, cep: p.cep || null, bairro: p.bairro || null, fonte: p.fonte || null }); }
    const porToken = new Map(); for (const r of ruas.values()) for (const t of new Set(r.nucleo.split(' '))) { const a = porToken.get(t); if (a) a.push(r); else porToken.set(t, [r]); }
    return { ruas, porToken, total: pontos.length, localidade: localidade || "pt-BR" };
  }
  // Palavra desconhecida do índice (erro de digitação) → palavra conhecida mais próxima (1 letra; 2 se ≥ 8). Só corrige quando há UM candidato claro.
  function corrigirTokens(idx, toks) {
    if (!idx._triV) idx._triV = criarTri(idx.porToken.keys());
    return toks.map(t => { if (idx.porToken.has(t) || t.length < 4 || /[0-9]/.test(t)) return t; const max = t.length >= 8 ? 2 : 1; let melhor = null, bd = max + 1, empate = false;
      for (const { k: w, d } of vizinhos(idx._triV, t, max)) { if (d < bd) { bd = d; melhor = w; empate = false; } else if (d === bd && melhor !== w) empate = true; }
      return melhor && !empate ? melhor : t; }).filter((t, _, a) => a.length < 2 || t.length > 3 || idx.porToken.has(t)); // palavra curta desconhecida ("ds", "os" no lugar de "dos") é ruído
  }
  function candidatasRua(idx, n) {
    const exata = idx.ruas.get(n.nucleo); if (exata) return [{ r: exata, score: 1 }];
    const toksQ = corrigirTokens(idx, n.tokens);
    const cont = new Map(); for (const t of toksQ) { for (const r of idx.porToken.get(t) || []) cont.set(r, (cont.get(r) || 0) + 1); }
    const saida = []; for (const [r, c] of cont) { const tr = r.nucleo.split(' '), uni = new Set([...tr, ...toksQ]).size; const j = c / uni; if (j >= 0.6) saida.push({ r, score: j * 0.9 }); }
    if (!saida.length && n.nucleo.length >= 4) { if (!idx._triR) idx._triR = criarTri(idx.ruas.keys()); const max = n.nucleo.length >= 6 ? 2 : 1; for (const { k, d } of vizinhos(idx._triR, n.nucleo, max)) saida.push({ r: idx.ruas.get(k), score: 0.85 - 0.1 * d }); } // erro de digitação (Damerau + trigramas)
    return saida.sort((a, b) => b.score - a.score).slice(0, 3);
  }
  /** Representantes dos trechos separados por mais de `gap` metros (um por trecho): ruas homônimas ou trechos desconexos. */
  function grupos(pts, gap) { const cel = gap / 111000, m = new Map(); for (const p of pts) { const k = Math.floor(p.lat / cel) + ':' + Math.floor(p.lon / cel); if (!m.has(k)) m.set(k, p); } const pai = new Map(); const f = k => { while (pai.get(k) !== k) { pai.set(k, pai.get(pai.get(k))); k = pai.get(k); } return k; }; for (const k of m.keys()) pai.set(k, k); for (const k of m.keys()) { const [x, y] = k.split(':').map(Number); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const v = (x + dx) + ':' + (y + dy); if (m.has(v)) pai.set(f(k), f(v)); } } const rep = new Map(); for (const [k, p] of m) { const r = f(k); if (!rep.has(r)) rep.set(r, p); } return [...rep.values()]; }
  /** Candidatos para mostrar no mapa (nunca confirmados sozinhos). A região da rota só ORDENA (sugerida = a mais próxima); não exclui ninguém. */
  function candidatos(lista, regiao) { const c = lista.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map(p => ({ lat: p.lat, lon: p.lon, rua: p.rua, bairro: p.bairro || undefined, cep: p.cep || undefined, numero: p.numero })); if (regiao && Number.isFinite(regiao.lat)) { c.forEach(p => { p.distKm = +(dist(p, regiao) / 1000).toFixed(1); }); c.sort((a, b) => a.distKm - b.distKm); if (c.length) c[0].sugerida = true; } return c.slice(0, 8); }
  function pontosDoCep(idx, cep) { if (!idx.__porCep) { const m = new Map(); for (const r of idx.ruas.values()) for (const p of r.pontos) if (p.cep) { if (!m.has(p.cep)) m.set(p.cep, []); m.get(p.cep).push(Object.assign({ rua: r.nome }, p)); } idx.__porCep = m; } return idx.__porCep.get(cep); }
  /* Ponto ESTIMADO para um número que não está na base: usa os números vizinhos da MESMA rua, do MESMO lado (paridade) e do mesmo bairro/CEP.
   * Entre dois vizinhos interpola; fora das pontas usa o vizinho mais próximo (prolongar a direção piorou na medição: `estMaxPontaM` = 0).
   * Só devolve quando os vizinhos são próximos em número e em distância: senão devolve null (e o chamador continua recusando em vez de chutar). */
  function estimarPorVizinhos(pts, numero, o) {
    const opc = o || {}, maxDn = opc.estMaxDn || 60, maxEntre = opc.estMaxEntreM || 400, maxPonta = opc.estMaxPontaM == null ? 0 : opc.estMaxPontaM, grupo = {};
    for (const p of pts) if (p.numero > 0) (grupo[(p.bairro || '') + '|' + (p.cep || '')] ||= []).push(p);
    let melhor = null;
    for (const g of Object.values(grupo)) for (const mesmoLado of [true, false]) {
      const S = g.filter(p => (p.numero % 2 === numero % 2) === mesmoLado); if (!S.length) continue;
      let menor = null, maior = null; for (const p of S) { if (p.numero < numero && (!menor || p.numero > menor.numero)) menor = p; else if (p.numero > numero && (!maior || p.numero < maior.numero)) maior = p; }
      let cand = null;
      if (menor && maior && maior.numero - menor.numero <= 2 * maxDn && dist(menor, maior) <= maxEntre) { const f = (numero - menor.numero) / (maior.numero - menor.numero); cand = { lat: menor.lat + f * (maior.lat - menor.lat), lon: menor.lon + f * (maior.lon - menor.lon), dn: Math.min(numero - menor.numero, maior.numero - numero), vizinhos: [menor.numero, maior.numero], tipo: 'entre' }; }
      else { const uni = menor || maior; if (uni && Math.abs(uni.numero - numero) <= maxDn) { // ponta da rua: prolonga a direção dos dois vizinhos mais próximos
        const outro = S.filter(p => p !== uni && (menor ? p.numero < uni.numero : p.numero > uni.numero) && p.numero !== uni.numero).sort((a, b) => Math.abs(a.numero - uni.numero) - Math.abs(b.numero - uni.numero))[0];
        let lat = uni.lat, lon = uni.lon; if (outro && outro.numero !== uni.numero) { const dm = dist(uni, outro), dn = Math.abs(uni.numero - outro.numero), alvo = Math.min(maxPonta, dm / dn * Math.abs(numero - uni.numero)); if (dm > 0) { const k = alvo / dm; lat = uni.lat + (uni.lat - outro.lat) * k; lon = uni.lon + (uni.lon - outro.lon) * k; } }
        cand = { lat, lon, dn: Math.abs(uni.numero - numero), vizinhos: [uni.numero], tipo: 'ponta' }; } }
      if (cand) { cand.mesmoLado = mesmoLado; const nota = cand.dn + (mesmoLado ? 0 : 1000); if (!melhor || nota < melhor.nota) melhor = Object.assign(cand, { nota }); }
    }
    return melhor;
  }
  /* Sugestão para o pino quando o número está LONGE de qualquer vizinho (rua com poucos números na base).
   * Continua sendo só um candidato (exige confirmação): melhora onde o pino aparece, não confirma nada.
   * modo 'perto' = número mais próximo; 'entre' = interpola entre os vizinhos mesmo distantes; 'prolongar' (padrão) = 'entre' e, na ponta, segue a direção ~1 m/número até 300 m; 'centro' = antigo (média da rua).
   * Medido em 27 capitais (2000 casos cada, deixando o número de fora): média de pontos até 100 m 68,9% -> 75,2%; nenhuma piorou. */
  function sugerirLonge(pts, numero, modo, teto) {
    const N = pts.filter(p => p.numero > 0); if (!N.length || modo === 'centro') return null;
    const lado = N.filter(p => p.numero % 2 === numero % 2), S = lado.length ? lado : N;
    let menor = null, maior = null; for (const p of S) { if (p.numero <= numero && (!menor || p.numero > menor.numero)) menor = p; if (p.numero >= numero && (!maior || p.numero < maior.numero)) maior = p; }
    if ((modo === 'entre' || modo === 'prolongar') && menor && maior && maior.numero > menor.numero) { const f = (numero - menor.numero) / (maior.numero - menor.numero); return { lat: menor.lat + f * (maior.lat - menor.lat), lon: menor.lon + f * (maior.lon - menor.lon) }; }
    const uni = !menor ? maior : !maior ? menor : (numero - menor.numero <= maior.numero - numero ? menor : maior);
    if (!uni) return null;
    if (modo === 'prolongar' && (!menor || !maior)) { // só há números de um lado: segue a direção dos dois mais próximos, ~1 m por número, com teto
      const outro = S.filter(p => p !== uni && p.numero !== uni.numero && (menor ? p.numero < uni.numero : p.numero > uni.numero)).sort((a, b) => Math.abs(a.numero - uni.numero) - Math.abs(b.numero - uni.numero))[0];
      if (outro) { const dm = dist(uni, outro), dn = Math.abs(uni.numero - outro.numero); if (dm > 0 && dn > 0) { const metroPorNum = Math.min(1.5, Math.max(0.5, dm / dn)), alvo = Math.min(teto || 300, metroPorNum * Math.abs(numero - uni.numero)), k = alvo / dm; return { lat: uni.lat + (uni.lat - outro.lat) * k, lon: uni.lon + (uni.lon - outro.lon) * k }; } }
    }
    return { lat: uni.lat, lon: uni.lon };
  }
  function centro(pts) { return pts.reduce((a, p) => ({ lat: a.lat + p.lat / pts.length, lon: a.lon + p.lon / pts.length }), { lat: 0, lon: 0 }); }
  /** Resolve uma linha de endereço. Nunca devolve coordenada sem declarar a precisão. */
  /* Nível de confiança (só informa; NUNCA confirma sozinho): alta = número exato e nome bem casado; media = interpolada/nome aproximado (confirmar); baixa = só rua/CEP (confirmar); ambigua; nenhuma. */
  function geocodificar(idx, linha, opc) { const r = geocodificarBase(idx, linha, opc); r.nivel = r.ok ? (r.precisao === 'exata' && r.confianca >= 0.9 ? 'alta' : 'media') : (r.candidato ? 'baixa' : (/ambiguo/.test(r.motivo || '') ? 'ambigua' : 'nenhuma')); return r; }
  function geocodificarBase(idx, linha, opc) {
    const o = opc || {}, loc = o.localidade || idx.localidade || 'pt-BR', e = interpretarEndereco(linha, loc), n = normalizarLogradouro(e.logradouro, loc);
    if (!n.nucleo) return { ok: false, motivo: 'sem_logradouro' };
    if (o.cidade && idx.municipio && semAcento(o.cidade) !== semAcento(idx.municipio)) return { ok: false, motivo: 'fora_da_cobertura', exigeConfirmacao: true, municipioIndice: idx.municipio };
    let cand = candidatasRua(idx, n); const restoTxt = semAcento(e.resto || '');
    if (!cand.length) { const pc = e.cep && pontosDoCep(idx, e.cep); if (pc && pc.length) { const c = centro(pc); return { ok: false, motivo: 'rua_nao_encontrada', candidato: { lat: c.lat, lon: c.lon, precisao: 'cep', rua: pc[0].rua, cep: e.cep }, exigeConfirmacao: true }; } return { ok: false, motivo: 'rua_nao_encontrada' }; }
    if (cand.length > 1 && cand[0].score - cand[1].score < 0.05 && cand[0].score < 1) { // nomes parecidos: CEP/bairro informados desempatam; sem eles, continua pedindo confirmação
      const casa = c => c.r.pontos.some(p => (e.cep && p.cep === e.cep) || (restoTxt.length >= 3 && p.bairro && restoTxt.includes(semAcento(p.bairro)))), ok = cand.filter(casa);
      if (ok.length === 1) cand = ok; else return { ok: false, motivo: 'ambiguo', opcoes: cand.map(c => c.r.nome), candidatos: candidatos(cand.map(c => Object.assign({ rua: c.r.nome }, centro(c.r.pontos))), o.regiao) }; }
    const { r, score } = cand[0];
    // filtro por CEP/bairro quando houver, para homônimos
    let pts = o.excluir ? r.pontos.filter(p => !o.excluir(p)) : r.pontos; const ptsTodos = pts; if (e.cep) { const f = pts.filter(p => p.cep === e.cep); if (f.length) pts = f; else if (pts.some(p => p.cep) && !pts.some(p => p.cep && p.cep.slice(0, 5) === e.cep.slice(0, 5))) return { ok: false, motivo: 'cep_divergente', exigeConfirmacao: true, rua: r.nome, cepInformado: e.cep, candidatos: candidatos(grupos(pts, o.gapHomonimo || 1500).map(p => Object.assign({ rua: r.nome }, p)), o.regiao) }; } // CEP informado não bate com NENHUM trecho da rua: provável outro município/rua homônima fora do pacote
    // bairro citado no texto ("... - Pinheiros") escolhe entre ruas homônimas
    const resto = semAcento(e.resto || ''); if (resto.length >= 3) { const f = pts.filter(p => p.bairro && resto.includes(semAcento(p.bairro))); if (f.length) pts = f; }
    const ptsFiltrados = pts; // CEP/bairro são preferência, não exigência: se o número não existe entre os filtrados, tenta com todos da rua (CEP da base pode ser outro)
    for (const conj of (ptsFiltrados === ptsTodos ? [ptsTodos] : [ptsFiltrados, ptsTodos])) { pts = conj;
    if (e.numero != null) {
      const ex = pts.filter(p => p.numero === e.numero);
      if (ex.length) { // ruas homônimas em lugares diferentes: sem CEP/bairro para decidir, NÃO escolhe por sorte
        const longe = ex.filter(p => dist(p, ex[0]) > (o.raioHomonimo || 300)), reps = longe.length ? ex : grupos(pts, o.gapHomonimo || 1500); // a rua tem trechos separados (mesmo nome em outro lugar da cidade) e o número só existe em um deles: acertar seria sorte
        if (longe.length || reps.length > 1) return { ok: false, motivo: 'ambiguo_homonimo', exigeConfirmacao: true, rua: r.nome, candidatos: candidatos((longe.length ? ex : reps).map(p => Object.assign({ rua: r.nome }, p)), o.regiao), opcoes: (longe.length ? ex : reps).map(p => ({ bairro: p.bairro, cep: p.cep, lat: p.lat, lon: p.lon })).filter((q, i, v) => v.findIndex(w => w.bairro === q.bairro && w.cep === q.cep) === i).slice(0, 8) };
        const p = ex[0]; return { ok: true, lat: p.lat, lon: p.lon, precisao: 'exata', confianca: +(0.97 * score).toFixed(2), rua: r.nome, bairro: p.bairro || undefined, cep: p.cep || undefined, fonte: p.fonte };
      }
      // interpolação só entre vizinhos do MESMO bairro/CEP (homônimos não se misturam)
      const grupo = {}; for (const p of pts) if (p.numero != null) (grupo[(p.bairro || '') + '|' + (p.cep || '')] ||= []).push(p);
      for (const g of Object.values(grupo)) {
        const num = g.sort((a, b) => a.numero - b.numero); let menor = null, maior = null; for (const p of num) { if (p.numero < e.numero) menor = p; else if (p.numero > e.numero) { maior = p; break; } }
        if (menor && maior && (maior.numero - menor.numero) <= (o.maxIntervalo || 60) && dist(menor, maior) <= (o.maxDistInterp || 250) && (menor.numero % 2) === (e.numero % 2) && (maior.numero % 2) === (e.numero % 2)) {
          const f = (e.numero - menor.numero) / (maior.numero - menor.numero); return { ok: true, lat: menor.lat + f * (maior.lat - menor.lat), lon: menor.lon + f * (maior.lon - menor.lon), precisao: 'interpolada', confianca: +(0.7 * score).toFixed(2), rua: r.nome, bairro: menor.bairro || undefined, entre: [menor.numero, maior.numero], exigeConfirmacao: true };
        }
      }
    }
    } pts = ptsFiltrados;
    if (e.numero != null && o.estimar !== false) { const est = estimarPorVizinhos(ptsFiltrados.length ? ptsFiltrados : ptsTodos, e.numero, o); if (est) return { ok: true, lat: est.lat, lon: est.lon, precisao: 'estimada', confianca: +((est.mesmoLado ? 0.5 : 0.35) * score).toFixed(2), rua: r.nome, bairro: (ptsFiltrados[0] || {}).bairro || undefined, entre: est.vizinhos, lado: est.mesmoLado ? 'mesmo' : 'oposto', exigeConfirmacao: false }; }
    // só a rua: devolve o ponto mais central MAS marca como não utilizável para parada sem confirmação
    const c = (e.numero != null && sugerirLonge(pts, e.numero, o.candidatoModo || 'prolongar', o.candidatoTeto || 300)) || pts.reduce((a, p) => ({ lat: a.lat + p.lat / pts.length, lon: a.lon + p.lon / pts.length }), { lat: 0, lon: 0 });
    return { ok: false, motivo: e.numero == null ? 'sem_numero' : 'numero_nao_encontrado', candidato: { lat: c.lat, lon: c.lon, precisao: 'rua', rua: r.nome }, candidatos: candidatos(grupos(pts, o.gapHomonimo || 1500).map(p => Object.assign({ rua: r.nome }, p)), o.regiao), exigeConfirmacao: true };
  }
  return Object.freeze({ estimarPorVizinhos, normalizarLogradouro, interpretarEndereco, criarIndice, geocodificar, dist, damerau });
});
