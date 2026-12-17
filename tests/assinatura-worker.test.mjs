// Teste do servidor de assinatura com o Google SIMULADO (nenhuma chamada real, nenhum segredo real).
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash } from 'node:crypto';
import { tratar, avaliarCompra } from '../cloudflare/radian-assinatura-worker.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { GOOGLE_CLIENT_ID: 'cli.apps.googleusercontent.com', SESSAO_SEGREDO: 'segredo-de-teste-bem-longo', FIREBASE_PROJECT_ID: 'proj', SA_EMAIL: 'sa@x.iam', SA_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const ORIGEM = 'https://appassets.androidplatform.net';
const sha = t => createHash('sha256').update(t).digest('hex');
const TOKEN = 'T'.repeat(40), DIA = 86400000;
let SESSAO = '';
const UID = '111111111111';

function nuvem({ uid = '111111111111', play = null, compraDe = null, doc = null } = {}) {
  const chamadas = [], docs = {};
  if (doc) docs['contas_google/' + uid] = doc;
  if (compraDe) docs['compras_play/' + sha(TOKEN)] = { uid: { stringValue: compraDe } };
  const f = async (url, op = {}) => {
    url = String(url); chamadas.push((op.method || 'GET') + ' ' + url.replace(/\?.*/, ''));
    const R = (c, o) => ({ ok: c < 400, status: c, json: async () => o });
    if (url.startsWith('https://oauth2.googleapis.com/token') && !url.includes('tokeninfo')) return R(200, { access_token: 'AT', expires_in: 3600 });
    if (url.includes('tokeninfo')) { const t = new URL(url).searchParams.get('id_token'); return t.startsWith('GOOGLE-BOM') ? R(200, { aud: t.includes('OUTRO') ? 'outro-app' : env.GOOGLE_CLIENT_ID, exp: String(Date.now() / 1000 + 3000), sub: uid, iss: 'https://accounts.google.com', email: 'a@b.com' }) : R(400, {}); }
    if (url.includes('/documents/')) {
      const id = decodeURIComponent(url.split('/documents/')[1].split('?')[0]);
      if (op.method === 'PATCH') { docs[id] = { ...(docs[id] || {}), ...JSON.parse(op.body).fields }; return R(200, {}); }
      return docs[id] ? R(200, { fields: docs[id] }) : R(404, {});
    }
    if (url.includes('subscriptionsv2')) return play ? R(200, play) : R(404, {});
    if (url.includes(':acknowledge')) return R(200, {});
    throw new Error('chamada inesperada ' + url);
  };
  return { f, chamadas, docs };
}
const pedido = (caminho, { metodo = 'GET', token = SESSAO, corpo, origem = ORIGEM } = {}) =>
  new Request('https://w.example' + caminho, { method: metodo, headers: { Authorization: 'Bearer ' + token, Origin: origem, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
const playOk = (uid, extra = {}) => ({ subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', lineItems: [{ productId: 'pacote_emato_premium', expiryTime: new Date(Date.now() + 30 * DIA).toISOString() }], externalAccountIdentifiers: { obfuscatedExternalAccountId: sha(uid) }, ...extra });

// 0) login Google -> sessão
{ const n = nuvem(); const r0 = await tratar(new Request('https://w.example/sessao', { method: 'POST', headers: { Origin: ORIGEM, 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: 'GOOGLE-BOM'.padEnd(60, 'x') }) }), env, n.f);
  const j0 = await r0.json(); assert.equal(r0.status, 200); assert.ok(j0.sessao.startsWith('v1.' + UID + '.')); SESSAO = j0.sessao; assert.equal(n.docs['contas_google/' + UID].email.stringValue, 'a@b.com');
  const r1 = await tratar(new Request('https://w.example/sessao', { method: 'POST', headers: { Origin: ORIGEM }, body: JSON.stringify({ idToken: 'GOOGLE-BOM-OUTRO'.padEnd(60, 'x') }) }), env, n.f); assert.equal(r1.status, 401, 'token feito para outro app');
  const r2 = await tratar(new Request('https://w.example/sessao', { method: 'POST', headers: { Origin: ORIGEM }, body: JSON.stringify({ idToken: 'RUIM'.padEnd(60, 'x') }) }), env, n.f); assert.equal(r2.status, 401);
  const adulterada = SESSAO.slice(0, -3) + 'AAA'; const r3 = await tratar(pedido('/assinatura/estado', { token: adulterada }), env, n.f); assert.equal(r3.status, 401, 'sessão adulterada'); }
// 0b) conta nova ganha 10 dias; novo login NÃO reinicia o teste; acesso durante o teste
{ const n = nuvem(); const pedidoSessao = () => new Request('https://w.example/sessao', { method: 'POST', headers: { Origin: ORIGEM }, body: JSON.stringify({ idToken: 'GOOGLE-BOM'.padEnd(60, 'x') }) });
  await tratar(pedidoSessao(), env, n.f); const t1 = Number(n.docs['contas_google/' + UID].testeAteEm.integerValue);
  assert.ok(Math.abs(t1 - (Date.now() + 10 * DIA)) < 60000, 'teste de 10 dias');
  n.docs['contas_google/' + UID].testeAteEm = { integerValue: String(Date.now() + 2 * DIA) }; // passaram 8 dias
  await tratar(pedidoSessao(), env, n.f); assert.ok(Number(n.docs['contas_google/' + UID].testeAteEm.integerValue) < Date.now() + 3 * DIA, 'novo login não reinicia o teste');
  const e = await (await tratar(pedido('/assinatura/estado'), env, n.f)).json(); assert.equal(e.acesso, true); assert.equal(e.teste, true); assert.equal(e.pago, false);
  n.docs['contas_google/' + UID].testeAteEm = { integerValue: String(Date.now() - 1000) }; // teste acabou
  const e2 = await (await tratar(pedido('/assinatura/estado'), env, n.f)).json(); assert.equal(e2.acesso, false); assert.equal(e2.testeJaUsado, true); }
// 1) sem login válido
{ const n = nuvem(); const r = await tratar(pedido('/assinatura/estado', { token: 'RUIM' }), env, n.f); assert.equal(r.status, 401); }
// 2) origem estranha é recusada
{ const n = nuvem(); const r = await tratar(pedido('/assinatura/estado', { origem: 'https://site-malicioso.com' }), env, n.f); assert.equal(r.status, 403); }
// 3) compra válida: confirma no Play, grava e libera
{ const n = nuvem({ play: playOk('111111111111') }); const r = await tratar(pedido('/assinatura/verificar', { metodo: 'POST', corpo: { purchaseToken: TOKEN } }), env, n.f);
  const j = await r.json(); assert.equal(r.status, 200); assert.equal(j.ativo, true);
  assert.ok(n.chamadas.some(c => c.includes(':acknowledge')), 'deve confirmar (acknowledge) a compra');
  assert.equal(n.docs['contas_google/111111111111'].ativo.booleanValue, true);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGEM); }
// 4) compra feita por outra conta (obfuscatedAccountId diferente) é recusada
{ const n = nuvem({ play: playOk('999999999999') }); const r = await tratar(pedido('/assinatura/verificar', { metodo: 'POST', corpo: { purchaseToken: TOKEN } }), env, n.f);
  assert.equal(r.status, 403); assert.ok(!n.docs['contas_google/111111111111']); }
// 5) o mesmo token já usado por outro usuário é recusado
{ const n = nuvem({ play: playOk('111111111111'), compraDe: '222222222222' }); const r = await tratar(pedido('/assinatura/verificar', { metodo: 'POST', corpo: { purchaseToken: TOKEN } }), env, n.f); assert.equal(r.status, 409); }
// 6) assinatura vencida não libera
{ const n = nuvem({ play: playOk('111111111111', { subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED', lineItems: [{ productId: 'pacote_emato_premium', expiryTime: new Date(Date.now() - DIA).toISOString() }] }) });
  const r = await tratar(pedido('/assinatura/verificar', { metodo: 'POST', corpo: { purchaseToken: TOKEN } }), env, n.f); assert.equal((await r.json()).ativo, false); }
// 7) produto errado é recusado
{ const n = nuvem({ play: playOk('111111111111', { lineItems: [{ productId: 'outro', expiryTime: new Date(Date.now() + DIA).toISOString() }] }) });
  const r = await tratar(pedido('/assinatura/verificar', { metodo: 'POST', corpo: { purchaseToken: TOKEN } }), env, n.f); assert.equal(r.status, 403); }
// 8) estado sem assinatura
{ const n = nuvem(); const r = await tratar(pedido('/assinatura/estado'), env, n.f); assert.equal((await r.json()).ativo, false); }
// 9) estado perto de vencer consulta o Play de novo (renovação)
{ const doc = { uid: { stringValue: '111111111111' }, ativo: { booleanValue: true }, expiraEm: { integerValue: String(Date.now() + 3600000) }, estado: { stringValue: 'SUBSCRIPTION_STATE_ACTIVE' }, purchaseToken: { stringValue: TOKEN } };
  const n = nuvem({ doc, play: playOk('111111111111', { acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' }) });
  const r = await tratar(pedido('/assinatura/estado'), env, n.f); const j = await r.json();
  assert.equal(j.ativo, true); assert.ok(j.expiraEm > Date.now() + 20 * DIA, 'deve trazer a nova validade'); }
// 10) estado vencido e cancelado: bloqueia
{ const doc = { uid: { stringValue: '111111111111' }, ativo: { booleanValue: true }, expiraEm: { integerValue: String(Date.now() - 1000) }, estado: { stringValue: 'x' }, purchaseToken: { stringValue: TOKEN } };
  const n = nuvem({ doc, play: playOk('111111111111', { subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED', lineItems: [{ productId: 'pacote_emato_premium', expiryTime: new Date(Date.now() - 1000).toISOString() }] }) });
  const r = await tratar(pedido('/assinatura/estado'), env, n.f); assert.equal((await r.json()).ativo, false); }
// 11) cancelada mas ainda dentro do prazo pago: continua com acesso até vencer
assert.equal(avaliarCompra(playOk('u', { subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' })).ativo, true);
// 12) em espera (pagamento falhou) não libera
assert.equal(avaliarCompra(playOk('u', { subscriptionState: 'SUBSCRIPTION_STATE_ON_HOLD' })).ativo, false);
console.log('assinatura-worker: 20 verificações ok (Google simulado)');
