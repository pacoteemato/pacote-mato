// Site (worker holy-frog): pagar o Pix UMA vez libera os dias UMA vez, mesmo com várias confirmações ao mesmo tempo
// (o site pergunta a cada 2 s e as perguntas se sobrepõem). Mostra também o defeito da versão antiga (V79): 30 viravam 60.
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const aqui = path.dirname(fileURLToPath(import.meta.url)), DIA = 86400000;
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }); const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const env = { FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'x@p.iam.gserviceaccount.com', FIREBASE_PRIVATE_KEY: pem, MP_ACCESS_TOKEN: 'TEST', ALLOWED_ORIGINS: 'https://pacoteemato.github.io' };
async function carregar(arquivo) { const tmp = path.join(os.tmpdir(), 'hf-' + path.basename(arquivo).replace(/\W/g, '') + '-' + Date.now() + '.mjs'); fs.copyFileSync(path.join(aqui, '..', arquivo), tmp); return (await import('file://' + tmp.replace(/\\/g, '/'))).default; }
// Firestore e Mercado Pago de mentira (com atraso, para as confirmações se cruzarem)
function nuvem(valor) {
  const docs = {}, espera = ms => new Promise(r => setTimeout(r, ms));
  const dec = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, v.integerValue != null ? Number(v.integerValue) : v.doubleValue != null ? v.doubleValue : v.booleanValue != null ? v.booleanValue : v.stringValue]));
  globalThis.fetch = async (url, op = {}) => { url = String(url); const R = (st, b) => new Response(JSON.stringify(b), { status: st, headers: { 'Content-Type': 'application/json' } });
    if (url.includes('oauth2.googleapis.com/token')) return R(200, { access_token: 't', expires_in: 3600 });
    if (url.includes('api.mercadopago.com/v1/payments/')) { await espera(300); return R(200, { id: 555, status: 'approved', transaction_amount: valor, external_reference: 'pacote-emato-11999990000' }); }
    if (url.includes('/documents/')) { const [col, resto] = url.split('/documents/')[1].split('?')[0].split('/'); const id = col + '/' + decodeURIComponent(resto || '');
      await espera(120);
      if (op.method === 'PATCH') { if (url.includes('currentDocument.exists=false') && docs[id]) return R(400, { error: { status: 'FAILED_PRECONDITION', message: 'exists' } });
        docs[id] = { ...(docs[id] || {}), ...JSON.parse(op.body).fields }; return R(200, { fields: docs[id] }); }
      if (op.method === 'DELETE') { delete docs[id]; return R(200, {}); }
      return docs[id] ? R(200, { name: id, fields: docs[id] }) : R(404, { error: { status: 'NOT_FOUND' } }); }
    throw new Error('chamada inesperada ' + url); };
  return { docs, dec };
}
const enc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }]));
async function cenario(arquivo, valor, vezes, passo = 170) {
  const W = await carregar(arquivo), n = nuvem(valor);
  n.docs['usuarios/11999990000'] = enc({ whatsapp: '11999990000', ativo: false, expiraEm: 0, bloqueado: false });
  const pedido = () => W.fetch(new Request('https://w/finalizar-pix', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://pacoteemato.github.io' }, body: JSON.stringify({ paymentId: '555', whatsapp: '11999990000', cupomIndicador: '' }) }), env, {});
  const t0 = Date.now(), rs = await Promise.all(Array.from({ length: vezes }, (_, i) => new Promise(r => setTimeout(r, i * passo)).then(pedido)));
  for (const r of rs) assert.equal(r.status, 200);
  const u = n.dec(n.docs['usuarios/11999990000']); return Math.round((u.expiraEm - t0) / DIA);
}
// o defeito antigo depende do instante exato: tenta alguns intervalos até ele aparecer (computador ocupado muda o tempo)
let antigo = 30; for (const passo of [170, 200, 140, 230, 110, 260]) { antigo = await cenario('cloudflare/WORKER-HOLY-FROG-V79-AVISOS-MANUTENCAO-COMPLETO.txt', 9.99, 3, passo); if (antigo > 30) break; }
const novo = await cenario('cloudflare/WORKER-HOLY-FROG-V80-PIX-UMA-VEZ.js', 9.99, 3);
console.log('mensal pago 1 vez, 3 confirmações juntas → antigo:', antigo, 'dias · novo:', novo, 'dias');
assert.ok(antigo > 30, 'a versão antiga reproduz o defeito');
assert.equal(novo, 30, 'mensal = 30 dias, uma vez só');
assert.equal(await cenario('cloudflare/WORKER-HOLY-FROG-V80-PIX-UMA-VEZ.js', 4.99, 4), 7, 'semanal = 7');
assert.equal(await cenario('cloudflare/WORKER-HOLY-FROG-V80-PIX-UMA-VEZ.js', 24.99, 4), 90, 'trimestral = 90');
assert.equal(await cenario('cloudflare/WORKER-HOLY-FROG-V80-PIX-UMA-VEZ.js', 9.99, 1), 30, 'uma confirmação só continua 30');
console.log('pix uma vez ok');
