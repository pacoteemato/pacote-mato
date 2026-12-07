import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { execFileSync } from 'node:child_process';
execFileSync('node', ['scripts/gerar-worker-com-contador.cjs'], { stdio: 'pipe' });
const src = fs.readFileSync('cloudflare/consumo/WORKER-HOLY-FROG-V79-COM-CONTADOR.txt', 'utf8') + '\nexport { routingProviderFetch as __t };\n';
const f = path.join(os.tmpdir(), 'worker-contador-' + Date.now() + '.mjs'); fs.writeFileSync(f, src);
let chamadasGeoapify = 0; const fetchOrig = globalThis.fetch; globalThis.fetch = async (u) => { if (/geoapify\.com/.test(String(u))) chamadasGeoapify++; return new Response('{"ok":true}', { status: 200 }); };
const M = await import(pathToFileURL(f).href); const { __t: pf, ConsumoDO } = M; assert.equal(typeof ConsumoDO, 'function');
const G = 'https://api.geoapify.com/v1/geocode/search?text=x&apiKey=SEGREDO', R = n => 'https://api.geoapify.com/v1/routing?waypoints=' + Array(n).fill('1,2').join('|') + '&details=instruction_details&apiKey=SEGREDO';
// 1) sem binding do contador → falha fechada, ZERO chamadas ao Geoapify
globalThis.__ENV_CONTADOR = {}; let r = await pf(G, {}); assert.equal(r.status, 429); assert.equal(chamadasGeoapify, 0);
// 2) com contador
const mem = new Map(); const ctx = { storage: { get: async k => mem.get(k), put: async (k, v) => mem.set(k, JSON.parse(JSON.stringify(v))) }, blockConcurrencyWhile: async fn => fn() }; const doo = new ConsumoDO(ctx, { GEOAPIFY_COTA_DIARIA: '3000' }); await new Promise(r => setTimeout(r, 5));
const env = { CONSUMO: { idFromName: () => 'g', get: () => ({ fetch: (u, i) => doo.fetch(new Request(u, i)) }) } }; globalThis.__ENV_CONTADOR = env;
r = await pf(G, {}); assert.equal(r.status, 200); assert.equal(chamadasGeoapify, 1);
const resumo = async () => (await (await env.CONSUMO.get().fetch('https://consumo/resumo', { method: 'POST', body: '{}' })).json());
assert.equal((await resumo()).usadoDia, 1, 'geocodificação = 1 crédito'); r = await pf(R(12), {}); assert.equal(r.status, 200); assert.equal((await resumo()).usadoDia, 1 + 22, 'rota de 12 pontos com detalhes = 22 créditos');
// 3) esgota: nunca passa do teto e as chamadas excedentes NÃO chegam ao Geoapify
let negadas = 0, i = 0; for (; i < 400; i++) { const antes = chamadasGeoapify; const x = await pf(R(40) + '&n=' + i, {}); if (x.status === 429) { negadas++; assert.equal(chamadasGeoapify, antes, 'negada não chama o provedor'); } }
const s = await resumo(); assert.ok(s.usadoDia <= 2700 && negadas > 0, 'gasto ' + s.usadoDia + ', negadas ' + negadas);
// 4) hosts que não são Geoapify não são contados
const antesU = s.usadoDia; await pf('https://example.com/x', {}); assert.equal((await resumo()).usadoDia, antesU);
// 5) modo observar: conta mas não bloqueia (para rollout seguro)
globalThis.__ENV_CONTADOR = { ...env, CONSUMO_MODO: 'observar' }; const antesO = chamadasGeoapify; r = await pf(R(40) + '&obs=1', {}); assert.equal(r.status, 200); assert.equal(chamadasGeoapify, antesO + 1);
globalThis.fetch = fetchOrig; fs.unlinkSync(f);
console.log(`PASSOU: Worker V79 com contador — falha fechada sem binding, custos corretos (1 / 22), teto ${s.usadoDia}/2700 com ${negadas} negadas sem tocar o Geoapify, host não-Geoapify ignorado, modo observar.`);
