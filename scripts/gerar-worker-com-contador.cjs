'use strict';
// Gera (NÃO publica) uma cópia do Worker holy-frog V79 em que TODA chamada ao Geoapify passa pelo contador de consumo.
// O Worker tem um único ponto de saída para o Geoapify: routingProviderFetch() (3 chamadores: geocode, routeplanner, routing).
// Saída: cloudflare/consumo/WORKER-HOLY-FROG-V79-COM-CONTADOR.txt  → revisar, testar com `wrangler dev` e só então implantar (com sua autorização).
const fs = require('node:fs'), path = require('node:path'), raiz = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');
let w = rd('cloudflare/WORKER-HOLY-FROG-V79-AVISOS-MANUTENCAO-COMPLETO.txt');
const consumo = rd('cloudflare/consumo/consumo.js').replace(/^export /gm, ''), doc = rd('cloudflare/consumo/consumo-do.js').replace(/^import .*\n/gm, '').replace(/^export class/m, 'export class');
const orig = `async function routingProviderFetch(url, options, timeoutMs = 15000) {
  const guard = routingTimeoutSignal(timeoutMs);
  try {
    return await fetch(url, { ...options, signal: guard.signal });
  } finally {
    guard.clear();
  }
}`;
if (!w.includes(orig)) throw new Error('routingProviderFetch mudou: revisar');
const novo = `// ===== CONTADOR DE CONSUMO (Radian) — único ponto de saída para o Geoapify =====
let __CONTADOR_REQ = null; // definido no início de fetch(); usado só para identificar o IP (não afeta créditos)
function __custoGeoapify(url, options) {
  const u = new URL(url), p = u.pathname;
  if (p.includes('/geocode/')) return { tipo: 'geocodificacao', creditos: custos.geocodificacao() };
  if (p.endsWith('/routing')) return { tipo: 'rota', creditos: custos.rota({ pontos: (u.searchParams.get('waypoints') || '').split('|').length, detalhes: u.searchParams.get('details') === 'instruction_details' }) };
  if (p.endsWith('/routeplanner')) { let n = 1; try { const b = JSON.parse(options.body); n = Math.max(1, (b.jobs || []).length + 2 * (b.shipments || []).length); } catch (_) {} return { tipo: 'planejador', creditos: custos.planejador({ locais: n }) }; }
  return { tipo: 'desconhecido', creditos: 5 }; // qualquer endpoint Geoapify não mapeado é contado (conservador)
}
function __hashTexto(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h >>> 0); }
async function routingProviderFetch(url, options, timeoutMs = 15000, __env) {
  const env = __env || globalThis.__ENV_CONTADOR;
  const chamar = () => { const guard = routingTimeoutSignal(timeoutMs); return fetch(url, { ...options, signal: guard.signal }).finally(() => guard.clear()); };
  const host = new URL(url).hostname; if (!/(^|\.)geoapify\.com$/.test(host)) return chamar(); // só o Geoapify é contado
  if (!env || !env.CONSUMO) return new Response(JSON.stringify({ ok: false, error: 'limite_consumo', motivo: 'contador_nao_configurado', modo: 'local' }), { status: 429, headers: { 'Content-Type': 'application/json' } }); // FALHA FECHADA
  const c = __custoGeoapify(url, options || {}), ip = (__CONTADOR_REQ && __CONTADOR_REQ.headers.get('CF-Connecting-IP')) || 'sem-ip';
  const chave = __hashTexto(url.replace(/apiKey=[^&]+/, '') + (options && options.body ? options.body : ''));
  const r = await comGuarda(env, { uid: 'ip:' + ip, tipo: c.tipo, creditos: c.creditos, chave }, chamar);
  if (r.negado) { if (env.CONSUMO_MODO === 'observar') { console.warn('contador (modo observar) teria negado:', JSON.stringify(r.corpo429)); return chamar(); } return new Response(JSON.stringify(r.corpo429), { status: 429, headers: { 'Content-Type': 'application/json' } }); }
  return r.resposta;
}`;
w = w.replace(orig, novo);
const entrada = 'export default {\n  async fetch(request, env) {\n';
if (!w.includes(entrada)) throw new Error('entrada do Worker mudou');
w = w.replace(entrada, entrada + '    globalThis.__ENV_CONTADOR = env; __CONTADOR_REQ = request;\n');
const guarda = rd('cloudflare/consumo/guarda.js').replace(/^export /gm, '');
const saida = w + `\n\n// ===== Módulos do contador (gerados por scripts/gerar-worker-com-contador.cjs) =====\n` + consumo + '\n' + guarda + '\n' + doc;
fs.writeFileSync(path.join(raiz, 'cloudflare/consumo/WORKER-HOLY-FROG-V79-COM-CONTADOR.txt'), saida);
console.log('gerado:', saida.length, 'bytes; chamadores de routingProviderFetch:', (saida.match(/routingProviderFetch\(/g) || []).length - 1);
