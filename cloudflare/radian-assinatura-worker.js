/* Radian: confere a assinatura do Google Play e libera o acesso por conta Google (UID do Firebase).
 *
 * NÃO está publicado. Roda no plano gratuito do Cloudflare Workers e usa só APIs gratuitas do Google
 * (Identity Toolkit, Play Developer API, Firestore). O app nunca decide sozinho: ele envia o purchaseToken
 * e este servidor consulta o Google Play, confirma (acknowledge) e grava o resultado em `contas_google/{uid}`.
 *
 * Variáveis (wrangler secret / vars):
 *   GOOGLE_CLIENT_ID      ID do cliente OAuth "Web" (o mesmo default_web_client_id do app): só aceita tokens feitos para ele
 *   SESSAO_SEGREDO        texto longo e aleatório (SEGREDO) que assina a sessão do app
 *   FIREBASE_PROJECT_ID   id do projeto Firebase (só onde o Firestore guarda as assinaturas)
 *   SA_EMAIL              e-mail da conta de serviço (acesso à Play Developer API e ao Firestore)
 *   SA_PRIVATE_KEY        chave privada da conta de serviço (PEM) — SEGREDO
 *   INTEGRIDADE_OBRIGATORIA  "1" na loja: o teste grátis só vale em aparelho/app genuínos (Play Integrity)
 *   PACOTE (opcional)     padrão com.pacoteemato.app
 *   PRODUTO (opcional)    padrão pacote_emato_premium
 *   ORIGEM_PERMITIDA      padrão https://appassets.androidplatform.net (o WebView do app)
 *
 * Teste grátis de 10 dias: uma vez por conta Google E uma vez por aparelho (limpar dados do app, reinstalar ou criar outra
 * conta Google no mesmo aparelho NÃO dá outro teste: o servidor lembra). Só concede o teste se o aparelho for identificado
 * e, com INTEGRIDADE_OBRIGATORIA=1, se o Play Integrity confirmar app original em aparelho genuíno.
 * A conta é a conta Google (campo "sub"), sem mexer no login por WhatsApp do site nem no Firebase Auth.
 * Rotas:
 *   POST /sessao                 {idToken do Google} -> confere com o Google e devolve a sessão do app (60 dias)
 * As duas rotas abaixo usam "Authorization: Bearer <sessão>":
 *   POST /assinatura/verificar  {purchaseToken}  -> confere compra nova, confirma e libera
 *   GET  /assinatura/estado                       -> estado atual; renova consultando o Play quando perto de vencer
 */
const PACOTE_PADRAO = 'com.pacoteemato.app';
const PRODUTO_PADRAO = 'pacote_emato_premium';
const ORIGEM_PADRAO = 'https://appassets.androidplatform.net';
const ESTADOS_COM_ACESSO = new Set(['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED']);
const RENOVAR_ANTES_MS = 36 * 3600 * 1000;
const SESSAO_MS = 60 * 86400000;
const TESTE_DIAS = 10; // teste grátis: uma única vez por conta Google

let cacheToken = { chave: '', valor: '', expira: 0 };

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const textoB64url = t => b64url(new TextEncoder().encode(t));

async function sha256Hex(texto) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function tokenDeServico(env, escopo, f) {
  const chave = env.SA_EMAIL + '|' + escopo;
  if (cacheToken.chave === chave && cacheToken.expira > Date.now() + 60000) return cacheToken.valor;
  const agora = Math.floor(Date.now() / 1000);
  const cab = textoB64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const corpo = textoB64url(JSON.stringify({ iss: env.SA_EMAIL, scope: escopo, aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600 }));
  const pem = String(env.SA_PRIVATE_KEY || '').replace(/\\n/g, '\n').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const chavePriv = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chavePriv, new TextEncoder().encode(cab + '.' + corpo));
  const r = await f('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + cab + '.' + corpo + '.' + b64url(assinatura)
  });
  if (!r.ok) throw new Error('token_servico_falhou');
  const j = await r.json();
  cacheToken = { chave, valor: j.access_token, expira: Date.now() + (Number(j.expires_in) || 3000) * 1000 };
  return j.access_token;
}

async function hmac(env, texto) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(env.SESSAO_SEGREDO || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto)));
}

async function criarSessao(env, sub) {
  const corpo = 'v1.' + sub + '.' + (Date.now() + SESSAO_MS);
  return corpo + '.' + await hmac(env, corpo);
}

/** Quem é o usuário: só vale uma sessão assinada por este servidor e ainda dentro do prazo. */
async function contaDaSessao(req, env) {
  const auth = req.headers.get('Authorization') || '';
  const t = auth.startsWith('Bearer ') ? auth.slice(7).trim().split('.') : [];
  if (t.length !== 4 || t[0] !== 'v1' || !/^\d{5,40}$/.test(t[1]) || !(Number(t[2]) > Date.now())) return null;
  const esperado = await hmac(env, t.slice(0, 3).join('.'));
  return esperado === t[3] ? t[1] : null;
}

/** O Google confere o token de login (assinatura, validade) e dizemos se foi feito para o nosso app. */
async function validarTokenGoogle(env, idToken, f) {
  if (typeof idToken !== 'string' || idToken.length < 50 || idToken.length > 5000) return null;
  const r = await f('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken));
  if (!r.ok) return null;
  const j = await r.json();
  const verificado = j.email_verified === true || j.email_verified === 'true';
  const bom = verificado && j.aud === env.GOOGLE_CLIENT_ID && Number(j.exp) * 1000 > Date.now() && /^\d{5,40}$/.test(String(j.sub || '')) &&
    ['accounts.google.com', 'https://accounts.google.com'].includes(j.iss);
  return bom ? { sub: String(j.sub), email: String(j.email || '') } : null;
}

/** Play Integrity: o app veio da Play, não foi modificado e roda em aparelho genuíno (não emulador/adulterado). */
export function integridadeBoa(p, { pacote, nonce, agora = Date.now() }) {
  const t = p && p.tokenPayloadExternal; if (!t) return false;
  const req = t.requestDetails || {}, app = t.appIntegrity || {}, dev = t.deviceIntegrity || {};
  return req.requestPackageName === pacote && req.nonce === nonce && Math.abs(agora - Number(req.timestampMillis)) < 5 * 60000 &&
    app.appRecognitionVerdict === 'PLAY_RECOGNIZED' && (dev.deviceRecognitionVerdict || []).includes('MEETS_DEVICE_INTEGRITY');
}
async function integridadeConfere(env, integ, f) {
  if (!integ || typeof integ.token !== 'string' || typeof integ.nonce !== 'string' || integ.nonce.length < 16) return false;
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/playintegrity', f);
  const pacote = env.PACOTE || PACOTE_PADRAO;
  const r = await f(`https://playintegrity.googleapis.com/v1/${pacote}:decodeIntegrityToken`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ integrity_token: integ.token }) });
  return r.ok ? integridadeBoa(await r.json(), { pacote, nonce: integ.nonce }) : false;
}

/** Interpreta a resposta do Play (subscriptionsv2). Função pura, fácil de testar. */
export function avaliarCompra(resp, { produto = PRODUTO_PADRAO, uidHash = null, agora = Date.now() } = {}) {
  const itens = Array.isArray(resp && resp.lineItems) ? resp.lineItems : [];
  const item = itens.find(i => i.productId === produto);
  if (!item) return { ok: false, motivo: 'produto_diferente' };
  const conta = resp.externalAccountIdentifiers && resp.externalAccountIdentifiers.obfuscatedExternalAccountId;
  if (uidHash && conta !== uidHash) return { ok: false, motivo: 'conta_diferente' };
  const expiraEm = Date.parse(item.expiryTime || '') || 0;
  const estado = String(resp.subscriptionState || '');
  const cc = resp.canceledStateContext || {}, quem = cc.userInitiatedCancellation ? 'usuario' : cc.systemInitiatedCancellation ? 'sistema' : cc.developerInitiatedCancellation ? 'desenvolvedor' : '';
  const pesquisa = (cc.userInitiatedCancellation && cc.userInitiatedCancellation.cancelSurveyResult && cc.userInitiatedCancellation.cancelSurveyResult.reason) || (cc.systemInitiatedCancellation && cc.systemInitiatedCancellation.reason) || '';
  return { ok: true, estado, expiraEm, ativo: ESTADOS_COM_ACESSO.has(estado) && expiraEm > agora, precisaConfirmar: resp.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING', canceladoPor: quem, motivoCancel: String(pesquisa) };
}

/** Texto em português para o motivo de cancelamento que o Google informa (a pessoa responde uma pesquisa ao cancelar). */
export function motivoEmPortugues(quem, motivo) {
  if (!quem) return '';
  const m = {
    CANCEL_SURVEY_REASON_NOT_ENOUGH_USAGE: 'Usa pouco o app', CANCEL_SURVEY_REASON_TECHNICAL_ISSUES: 'Problemas técnicos',
    CANCEL_SURVEY_REASON_COST_RELATED: 'Achou caro', CANCEL_SURVEY_REASON_FOUND_BETTER_APP: 'Encontrou app melhor', CANCEL_SURVEY_REASON_OTHERS: 'Outro motivo',
    REASON_PAYMENT_DECLINED: 'Pagamento recusado (cartão)', REASON_OTHER: 'Cancelado pelo Google'
  };
  const base = quem === 'usuario' ? 'Cancelou' : quem === 'sistema' ? 'Cancelado pelo sistema' : 'Cancelado por você';
  return base + (m[motivo] ? ': ' + m[motivo] : (motivo ? '' : ' (não informou o motivo)'));
}

const caminhoDoc = (env, col, id) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${col}/${encodeURIComponent(id)}`;

const txt = (c, k) => (c[k] && c[k].stringValue) || '';
const num = (c, k) => Number(c[k] && c[k].integerValue) || 0;
function camposExtras(c) {
  return { email: txt(c, 'email'), criadoEm: num(c, 'criadoEm'), ultimaEntradaEm: num(c, 'ultimaEntradaEm'), atualizadoEm: num(c, 'atualizadoEm'), canceladoPor: txt(c, 'canceladoPor'), motivoCancel: txt(c, 'motivoCancel'),
    bipagem_ok: num(c, 'bipagem_ok'), bipagem_erro: num(c, 'bipagem_erro'), pdf_ok: num(c, 'pdf_ok'), pdf_erro: num(c, 'pdf_erro'), camera_erro: num(c, 'camera_erro'), ultimoErro: txt(c, 'ultimoErro'), ultimaAtividade: num(c, 'ultimaAtividade') };
}
async function listarDocs(env, col, tamanho, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
  const r = await f(caminhoDoc(env, col, '').replace(/\/$/, '') + '?pageSize=' + tamanho, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) throw new Error('firestore_lista_falhou');
  const j = await r.json();
  return (j.documents || []).map(d => { const c = d.fields || {}; return { id: decodeURIComponent(String(d.name).split('/').pop()), ativo: !!(c.ativo && c.ativo.booleanValue), expiraEm: num(c, 'expiraEm'), estado: txt(c, 'estado'), testeAteEm: num(c, 'testeAteEm'), purchaseToken: txt(c, 'purchaseToken'), uid: txt(c, 'uid'), ...camposExtras(c), tipo: txt(c, 'tipo'), motivo: txt(c, 'motivo'), em: num(c, 'em') }; });
}
/** Soma contadores sem risco de perder contagem quando duas pessoas bipam ao mesmo tempo. */
async function somarContadores(env, col, id, soma, texto, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
  const nome = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${col}/${encodeURIComponent(id)}`;
  const campos = { ultimaAtividade: { integerValue: String(Date.now()) } }, mascara = ['ultimaAtividade'];
  if (texto) { campos.ultimoErro = { stringValue: texto }; mascara.push('ultimoErro'); }
  const r = await f(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ update: { name: nome, fields: campos }, updateMask: { fieldPaths: mascara }, updateTransforms: Object.entries(soma).map(([k, n]) => ({ fieldPath: k, increment: { integerValue: String(n) } })) }] }) });
  if (!r.ok) throw new Error('firestore_soma_falhou');
}
async function lerDoc(env, col, id, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
  const r = await f(caminhoDoc(env, col, id), { headers: { Authorization: 'Bearer ' + t } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('firestore_leitura_falhou');
  const j = await r.json(), c = j.fields || {};
  return { ativo: c.ativo && c.ativo.booleanValue === true, expiraEm: Number(c.expiraEm && c.expiraEm.integerValue) || 0, estado: (c.estado && c.estado.stringValue) || '', testeAteEm: Number(c.testeAteEm && c.testeAteEm.integerValue) || 0, purchaseToken: (c.purchaseToken && c.purchaseToken.stringValue) || '', uid: (c.uid && c.uid.stringValue) || '', ...camposExtras(c) };
}

async function gravarDoc(env, col, id, campos, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
  const fields = {};
  for (const [k, v] of Object.entries(campos)) fields[k] = typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(Math.trunc(v)) } : { stringValue: String(v) };
  const mascara = Object.keys(campos).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  const r = await f(caminhoDoc(env, col, id) + '?' + mascara, { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error('firestore_gravacao_falhou');
}

async function consultarPlay(env, purchaseToken, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/androidpublisher', f);
  const pacote = env.PACOTE || PACOTE_PADRAO;
  const r = await f(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pacote}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) return null;
  return r.json();
}

async function confirmarCompra(env, purchaseToken, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/androidpublisher', f);
  const pacote = env.PACOTE || PACOTE_PADRAO, produto = env.PRODUTO || PRODUTO_PADRAO;
  const r = await f(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pacote}/purchases/subscriptions/${produto}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}' });
  return r.ok;
}

const json = (corpo, status, cors) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', ...cors } });

/** O que o app precisa saber: tem acesso (assinatura paga OU teste grátis dentro do prazo) e até quando. */
function resumo(doc, pagoBruto, expiraEm, estado) {
  const pago = !!pagoBruto;
  const testeAteEm = (doc && doc.testeAteEm) || 0, agora = Date.now();
  const teste = !pago && testeAteEm > agora;
  return { acesso: pago || teste, ativo: pago, pago, teste, testeAteEm, expiraEm, validoAte: pago ? expiraEm : (teste ? testeAteEm : 0), estado, testeJaUsado: testeAteEm > 0 };
}

/** Monta o painel: contagens e lista de pessoas. Função pura, fácil de testar. */
export function montarPainel(contas, usos, avisos, agora) {
  const uso = Object.fromEntries(usos.map(u => [u.id, u]));
  const total = { contas: contas.length, pagando: 0, cancelaramComAcesso: 0, assinaturaVencida: 0, noTeste: 0, testeAcabou: 0, semTeste: 0, ativos7dias: 0, bipagens: 0, bipagensErro: 0, pdfErro: 0 };
  const pessoas = contas.map(c => {
    const u = uso[c.id] || {}, vivo = c.expiraEm > agora && (c.ativo || c.estado === 'SUBSCRIPTION_STATE_CANCELED');
    let situacao;
    if (c.purchaseToken && vivo && c.estado === 'SUBSCRIPTION_STATE_CANCELED') { situacao = 'Cancelou (tem acesso até vencer)'; total.cancelaramComAcesso++; }
    else if (c.purchaseToken && vivo) { situacao = c.estado === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' ? 'Pagando (pagamento com problema)' : 'Pagando'; total.pagando++; }
    else if (c.purchaseToken) { situacao = 'Assinatura vencida'; total.assinaturaVencida++; }
    else if (c.testeAteEm > agora) { situacao = 'No teste grátis'; total.noTeste++; }
    else if (c.testeAteEm > 1) { situacao = 'Teste acabou'; total.testeAcabou++; }
    else { situacao = 'Sem teste (aparelho já usado)'; total.semTeste++; }
    if (u.ultimaAtividade > agora - 7 * 86400000) total.ativos7dias++;
    total.bipagens += u.bipagem_ok || 0; total.bipagensErro += u.bipagem_erro || 0; total.pdfErro += u.pdf_erro || 0;
    return { email: c.email, situacao, validoAte: c.purchaseToken ? c.expiraEm : c.testeAteEm > 1 ? c.testeAteEm : 0, criadoEm: c.criadoEm, ultimaAtividade: u.ultimaAtividade || 0, bipagens: u.bipagem_ok || 0, bipagensErro: u.bipagem_erro || 0, pdf: u.pdf_ok || 0, pdfErro: u.pdf_erro || 0, cameraErro: u.camera_erro || 0, ultimoErro: u.ultimoErro || '', cancelamento: motivoEmPortugues(c.canceladoPor, c.motivoCancel) };
  }).sort((a, b) => (b.ultimaAtividade || b.criadoEm) - (a.ultimaAtividade || a.criadoEm));
  return { total, pessoas, avisos: avisos.map(a => ({ tipo: a.tipo, email: a.email, motivo: a.motivo, em: a.em })).sort((a, b) => b.em - a.em), geradoEm: agora };
}

/** A cada poucas horas o servidor pergunta ao Google Play como estão as assinaturas (renovou, cancelou, venceu) e avisa o administrador. */
export async function conferirAssinaturas(env, f = fetch, max = 20) {
  const produto = env.PRODUTO || PRODUTO_PADRAO;
  const contas = (await listarDocs(env, 'contas_google', 300, f)).filter(c => c.purchaseToken).sort((a, b) => a.atualizadoEm - b.atualizadoEm).slice(0, max);
  let n = 0;
  for (const c of contas) {
    const play = await consultarPlay(env, c.purchaseToken, f);
    const a = play && avaliarCompra(play, { produto, uidHash: await sha256Hex(c.id) });
    if (a && a.ok) { await aplicarPlay(env, c.id, c, a, f, c.purchaseToken); n++; }
  }
  return n;
}

const EVENTOS_OK = new Set(['bipagem_ok', 'bipagem_erro', 'pdf_ok', 'pdf_erro', 'camera_erro']);
const ehAdmin = async (env, uid, f) => { const d = await lerDoc(env, 'contas_google', uid, f); return !!(d && env.ADMIN_EMAIL && d.email.toLowerCase() === String(env.ADMIN_EMAIL).toLowerCase()); };

/** Avisos para o administrador (assinou, cancelou, venceu). Mais novos primeiro, pelo nome do documento. */
async function avisar(env, tipo, email, motivo, f) {
  const id = String(9999999999999 - Date.now()).padStart(13, '0') + '-' + (await sha256Hex(tipo + email)).slice(0, 6);
  await gravarDoc(env, 'avisos', id, { tipo, email, motivo: motivo || '', em: Date.now() }, f);
}

/** Atualiza a conta com o que o Google Play disse e avisa o administrador quando algo mudou (assinou, cancelou, venceu). */
async function aplicarPlay(env, uid, doc, a, f, purchaseToken) {
  const campos = { uid, ativo: a.ativo, expiraEm: a.expiraEm, estado: a.estado, purchaseToken, atualizadoEm: Date.now(), canceladoPor: a.canceladoPor || '', motivoCancel: a.motivoCancel || '' };
  await gravarDoc(env, 'contas_google', uid, campos, f);
  const antes = (doc && doc.estado) || '', agora = a.estado;
  if (antes !== agora) {
    const email = (doc && doc.email) || uid;
    try {
      if (agora === 'SUBSCRIPTION_STATE_ACTIVE' && !/ACTIVE|GRACE/.test(antes)) await avisar(env, 'assinou', email, '', f);
      else if (agora === 'SUBSCRIPTION_STATE_CANCELED') await avisar(env, 'cancelou', email, motivoEmPortugues(a.canceladoPor, a.motivoCancel), f);
      else if (/EXPIRED|ON_HOLD|PAUSED/.test(agora)) await avisar(env, 'venceu', email, motivoEmPortugues(a.canceladoPor, a.motivoCancel), f);
    } catch (_) { /* o aviso nunca atrapalha o acesso da pessoa */ }
  }
}

export async function tratar(req, env, f = fetch) {
  const permitida = env.ORIGEM_PERMITIDA || ORIGEM_PADRAO, origem = req.headers.get('Origin');
  const cors = origem === permitida ? { 'Access-Control-Allow-Origin': origem, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin' } : {};
  if (req.method === 'OPTIONS') return new Response(null, { status: origem === permitida ? 204 : 403, headers: cors });
  if (origem && origem !== permitida) return json({ erro: 'origem_nao_permitida' }, 403, cors);
  const url = new URL(req.url);
  const produto = env.PRODUTO || PRODUTO_PADRAO;
  try {
    if (req.method === 'POST' && url.pathname === '/sessao') {
      const { idToken, dispositivo, integridade } = await req.json().catch(() => ({}));
      const g = await validarTokenGoogle(env, idToken, f);
      if (!g) return json({ erro: 'login_google_invalido' }, 401, cors);
      const existente = await lerDoc(env, 'contas_google', g.sub, f);
      const campos = { uid: g.sub, email: g.email, ultimaEntradaEm: Date.now() };
      if (!existente) {
        campos.criadoEm = Date.now();
        // Conta nova só ganha o teste se o aparelho for identificado, genuíno e nunca tiver usado o teste. testeAteEm=1 -> teste já usado/negado.
        let pode = typeof dispositivo === 'string' && /^[0-9a-f]{64}$/.test(dispositivo);
        if (pode && env.INTEGRIDADE_OBRIGATORIA === '1') pode = await integridadeConfere(env, integridade, f);
        if (pode) pode = !(await lerDoc(env, 'dispositivos', dispositivo, f));
        campos.testeAteEm = pode ? Date.now() + TESTE_DIAS * 86400000 : 1;
        if (pode) await gravarDoc(env, 'dispositivos', dispositivo, { uid: g.sub, criadoEm: Date.now() }, f);
      }
      await gravarDoc(env, 'contas_google', g.sub, campos, f);
      return json({ sessao: await criarSessao(env, g.sub), email: g.email }, 200, cors);
    }
    const uid = await contaDaSessao(req, env);
    if (!uid) return json({ erro: 'nao_autenticado' }, 401, cors);
    const uidHash = await sha256Hex(uid);

    if (req.method === 'POST' && url.pathname === '/assinatura/verificar') {
      const { purchaseToken } = await req.json().catch(() => ({}));
      if (typeof purchaseToken !== 'string' || purchaseToken.length < 20 || purchaseToken.length > 2000) return json({ erro: 'token_invalido' }, 400, cors);
      const hashCompra = await sha256Hex(purchaseToken);
      const dono = await lerDoc(env, 'compras_play', hashCompra, f);
      if (dono && dono.uid && dono.uid !== uid) return json({ erro: 'compra_de_outra_conta' }, 409, cors);
      const play = await consultarPlay(env, purchaseToken, f);
      if (!play) return json({ erro: 'play_nao_confirmou' }, 502, cors);
      const a = avaliarCompra(play, { produto, uidHash });
      if (!a.ok) return json({ erro: a.motivo }, 403, cors);
      if (a.precisaConfirmar && a.ativo) await confirmarCompra(env, purchaseToken, f);
      await gravarDoc(env, 'compras_play', hashCompra, { uid }, f);
      await aplicarPlay(env, uid, await lerDoc(env, 'contas_google', uid, f), a, f, purchaseToken);
      const atual = await lerDoc(env, 'contas_google', uid, f);
      return json(resumo(atual, a.ativo, a.expiraEm, a.estado), 200, cors);
    }

    if (req.method === 'GET' && url.pathname === '/assinatura/estado') {
      let doc = await lerDoc(env, 'contas_google', uid, f);
      if (!doc) return json(resumo(null, false, 0, 'SEM_ASSINATURA'), 200, cors);
      const admin = !!(env.ADMIN_EMAIL && doc.email.toLowerCase() === String(env.ADMIN_EMAIL).toLowerCase());
      if (doc.purchaseToken && doc.expiraEm - Date.now() < RENOVAR_ANTES_MS) { // renovação, cancelamento ou vencimento
        const play = await consultarPlay(env, doc.purchaseToken, f);
        const a = play && avaliarCompra(play, { produto, uidHash });
        if (a && a.ok) {
          const anterior = doc; doc = { ...doc, ativo: a.ativo, expiraEm: a.expiraEm, estado: a.estado };
          await aplicarPlay(env, uid, anterior, a, f, doc.purchaseToken);
        }
      }
      return json({ ...resumo(doc, doc.ativo && doc.expiraEm > Date.now(), doc.expiraEm, doc.estado), admin }, 200, cors);
    }

    /** O app manda só contagens (quantas bipagens deram certo ou erro) e um código curto de erro. Nunca códigos de pacote, endereços ou PDFs. */
    if (req.method === 'POST' && url.pathname === '/eventos') {
      const { contagens, erro } = await req.json().catch(() => ({}));
      const soma = {};
      for (const [k, n] of Object.entries(contagens && typeof contagens === 'object' ? contagens : {})) if (EVENTOS_OK.has(k) && Number.isInteger(n) && n > 0 && n <= 500) soma[k] = n;
      if (!Object.keys(soma).length) return json({ ok: true }, 200, cors);
      const texto = typeof erro === 'string' ? erro.replace(/[^\w .:-]/g, '').slice(0, 60) : '';
      await somarContadores(env, 'uso', uid, soma, texto, f);
      return json({ ok: true }, 200, cors);
    }

    /** Painel do administrador: só abre para o e-mail configurado em ADMIN_EMAIL. */
    if (req.method === 'GET' && url.pathname === '/admin/resumo') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const [contas, usos, avisos] = await Promise.all([listarDocs(env, 'contas_google', 300, f), listarDocs(env, 'uso', 300, f), listarDocs(env, 'avisos', 40, f)]);
      return json(montarPainel(contas, usos, avisos, Date.now()), 200, cors);
    }
    return json({ erro: 'nao_encontrado' }, 404, cors);
  } catch (e) {
    return json({ erro: 'falha_interna' }, 500, cors); // nunca devolve detalhes nem segredos
  }
}

export default { fetch: (req, env) => tratar(req, env), scheduled: (_ev, env, ctx) => ctx.waitUntil(conferirAssinaturas(env)) };
