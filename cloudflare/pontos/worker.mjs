// Worker "radian-pontos": recebe pontos de entrega confirmados e entrega os promovidos. Plano grátis do Cloudflare (Workers + D1).
// Privacidade: não guarda IP, nome, telefone nem endereço completo; só a chave (rua|número|CEP) e a coordenada; o aparelho vira um hash.
// Escrita por envio: 1 (confirmação) por item + 1 (limite diário) por pedido + 1 se o ponto for promovido. Limite grátis do D1: 100.000/dia.

const RE_CHAVE = /^[a-z0-9 ]{2,80}\|\d{1,6}\|\d{8}$/;
const BRASIL = { latMin: -34, latMax: 6, lonMin: -74, lonMax: -28 };
const MAX_CORPO = 16 * 1024, MAX_APARELHOS_POR_CHAVE = 12;

export const num = (v, padrao) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : padrao; };
export function distM(a, b) { const R = 6371000, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r; const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const mediana = v => { const s = v.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Valida um item {k, la, lo}; devolve {k, lat, lon} ou null. Coordenada arredondada a 6 casas (~0,1 m). */
export function validarItem(it) {
  if (!it || typeof it.k !== 'string' || !RE_CHAVE.test(it.k)) return null;
  const lat = Number(it.la), lon = Number(it.lo);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < BRASIL.latMin || lat > BRASIL.latMax || lon < BRASIL.lonMin || lon > BRASIL.lonMax) return null;
  return { k: it.k, lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 };
}

/** Decide o ponto compartilhado: maior grupo de APARELHOS DIFERENTES a até `raioM` entre si. Precisa de `minAparelhos`. Devolve {lat, lon, n} ou null. */
export function decidirPonto(confirmacoes, raioM, minAparelhos) {
  let melhor = null;
  for (const c of confirmacoes) { const grupo = confirmacoes.filter(o => distM(c, o) <= raioM); if (!melhor || grupo.length > melhor.length) melhor = grupo; }
  if (!melhor || new Set(melhor.map(g => g.disp)).size < minAparelhos) return null;
  return { lat: Math.round(mediana(melhor.map(g => g.lat)) * 1e6) / 1e6, lon: Math.round(mediana(melhor.map(g => g.lon)) * 1e6) / 1e6, n: new Set(melhor.map(g => g.disp)).size };
}

async function hashDispositivo(id, sal) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(sal || '') + '|' + id)); return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join(''); }
const permitido = (origem, env) => { const l = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean); return !!origem && l.includes(origem); };
function resp(obj, status, origem, env, cache) { const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache || 'no-store', Vary: 'Origin' }; if (permitido(origem, env)) { h['Access-Control-Allow-Origin'] = origem; h['Access-Control-Allow-Headers'] = 'Content-Type'; h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'; } return new Response(JSON.stringify(obj), { status, headers: h }); }

/** POST /pontos/confirmar  corpo: {v:1, d:"<id anônimo do aparelho, 16–64 caracteres>", itens:[{k,la,lo}]} */
export async function confirmar(req, env, agora, ip) {
  const txt = await req.text(); if (txt.length > MAX_CORPO) return { status: 413, corpo: { erro: 'corpo_grande' } };
  let c; try { c = JSON.parse(txt); } catch (_) { return { status: 400, corpo: { erro: 'json' } }; }
  if (!c || c.v !== 1 || typeof c.d !== 'string' || c.d.length < 16 || c.d.length > 64 || !Array.isArray(c.itens)) return { status: 400, corpo: { erro: 'formato' } };
  const maxItens = num(env.MAX_ITENS, 40), itens = c.itens.slice(0, maxItens).map(validarItem).filter(Boolean);
  if (!itens.length) return { status: 400, corpo: { erro: 'sem_itens_validos' } };
  const disp = await hashDispositivo(c.d, env.SAL_DISPOSITIVO), dia = Math.floor(agora / 86400), limite = num(env.LIMITE_DIARIO, 200);
  const usado = (await env.DB.prepare('SELECT qtd FROM limite_diario WHERE dia = ? AND disp = ?').bind(dia, disp).first()) || { qtd: 0 };
  const cabem = Math.max(0, limite - usado.qtd); if (!cabem) return { status: 429, corpo: { erro: 'limite_diario' } };
  // contra aparelhos falsos: por rede (hash de 1 dia, sem guardar o IP) há um teto de pontos e de aparelhos diferentes por dia
  const hip = ip ? await hashDispositivo(ip + '|' + dia, env.SAL_DISPOSITIVO) : null;
  if (hip) {
    const u = (await env.DB.prepare('SELECT qtd FROM ip_dia WHERE dia = ? AND ip = ?').bind(dia, hip).first()) || { qtd: 0 };
    const ja = await env.DB.prepare('SELECT 1 AS x FROM ip_disp WHERE dia = ? AND ip = ? AND disp = ?').bind(dia, hip, disp).first();
    const ap = ja ? 0 : ((await env.DB.prepare('SELECT COUNT(*) AS c FROM ip_disp WHERE dia = ? AND ip = ?').bind(dia, hip).first()) || { c: 0 }).c;
    if (u.qtd >= num(env.LIMITE_DIARIO_REDE, 1500) || (!ja && ap >= num(env.MAX_APARELHOS_REDE, 25))) return { status: 429, corpo: { erro: 'limite_rede' } };
  }
  const aceitos = itens.slice(0, cabem), raio = num(env.RAIO_CONCORDANCIA_M, 25), minAp = num(env.MIN_APARELHOS, 2); let promovidos = 0;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO limite_diario (dia, disp, qtd) VALUES (?, ?, ?) ON CONFLICT(dia, disp) DO UPDATE SET qtd = qtd + excluded.qtd').bind(dia, disp, aceitos.length),
    ...(hip ? [env.DB.prepare('INSERT INTO ip_dia (dia, ip, qtd) VALUES (?, ?, ?) ON CONFLICT(dia, ip) DO UPDATE SET qtd = qtd + excluded.qtd').bind(dia, hip, aceitos.length), env.DB.prepare('INSERT OR IGNORE INTO ip_disp (dia, ip, disp) VALUES (?, ?, ?)').bind(dia, hip, disp)] : []),
    ...(usado.qtd === 0 ? [env.DB.prepare('DELETE FROM ip_dia WHERE dia < ?').bind(dia - 1), env.DB.prepare('DELETE FROM ip_disp WHERE dia < ?').bind(dia - 1), env.DB.prepare('DELETE FROM limite_diario WHERE dia < ?').bind(dia - 1)] : []), // limpeza do dia anterior, uma vez por aparelho por dia
    ...aceitos.map(i => env.DB.prepare('INSERT INTO confirmacoes (chave, disp, lat, lon, ts) VALUES (?, ?, ?, ?, ?) ON CONFLICT(chave, disp) DO UPDATE SET lat = excluded.lat, lon = excluded.lon, ts = excluded.ts').bind(i.k, disp, i.lat, i.lon, agora)),
  ]);
  for (const i of aceitos) {
    const { results } = await env.DB.prepare('SELECT disp, lat, lon FROM confirmacoes WHERE chave = ? ORDER BY ts DESC LIMIT ?').bind(i.k, MAX_APARELHOS_POR_CHAVE).all();
    const d = decidirPonto(results, raio, minAp); if (!d) continue;
    const atual = await env.DB.prepare('SELECT lat, lon, n FROM pontos WHERE chave = ?').bind(i.k).first();
    if (atual && atual.n === d.n && distM(atual, d) < 1) continue; // nada mudou: não gasta escrita
    await env.DB.prepare('INSERT INTO pontos (chave, lat, lon, n, atualizado) VALUES (?, ?, ?, ?, ?) ON CONFLICT(chave) DO UPDATE SET lat = excluded.lat, lon = excluded.lon, n = excluded.n, atualizado = excluded.atualizado').bind(i.k, d.lat, d.lon, d.n, agora).run(); promovidos++;
  }
  return { status: 200, corpo: { aceitos: aceitos.length, descartados: c.itens.length - aceitos.length, promovidos } };
}

/** GET /pontos/delta?desde=<segundos>&limite=<até 5000>: só pontos já promovidos (≥ MIN_APARELHOS aparelhos), mais novos que `desde`. */
export async function delta(url, env) {
  const desde = Math.max(0, Math.floor(Number(url.searchParams.get('desde')) || 0)), lim = Math.min(5000, Math.max(1, Math.floor(Number(url.searchParams.get('limite')) || 1000)));
  const { results } = await env.DB.prepare('SELECT chave AS k, lat AS la, lon AS lo, n, atualizado AS t FROM pontos WHERE atualizado > ? ORDER BY atualizado LIMIT ?').bind(desde, lim).all();
  return { status: 200, corpo: { v: 1, pontos: results, ate: results.length ? results[results.length - 1].t : desde, completo: results.length < lim } };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origem = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return resp({}, permitido(origem, env) ? 204 : 403, origem, env);
    if (origem && !permitido(origem, env)) return resp({ erro: 'origem' }, 403, origem, env);
    try {
      if (req.method === 'POST' && url.pathname === '/pontos/confirmar') { const r = await confirmar(req, env, Math.floor(Date.now() / 1000), req.headers.get('CF-Connecting-IP')); return resp(r.corpo, r.status, origem, env); }
      if (req.method === 'GET' && url.pathname === '/pontos/delta') { const r = await delta(url, env); return resp(r.corpo, r.status, origem, env, 'public, max-age=300'); }
      return resp({ erro: 'nao_encontrado' }, 404, origem, env);
    } catch (e) { return resp({ erro: 'interno' }, 500, origem, env); } // não devolve detalhes do erro
  },
};
