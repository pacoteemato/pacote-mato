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
  const dias = {}; for (const k of Object.keys(c)) { const m = /^d_(\d{8})_(bipagem_ok|bipagem_erro|pdf_ok|pdf_erro|camera_erro)$/.exec(k); if (m) (dias[m[1]] = dias[m[1]] || {})[m[2]] = num(c, k); }
  return { dias, email: txt(c, 'email'), telefone: txt(c, 'telefone'), criadoEm: num(c, 'criadoEm'), ultimaEntradaEm: num(c, 'ultimaEntradaEm'), atualizadoEm: num(c, 'atualizadoEm'), canceladoPor: txt(c, 'canceladoPor'), motivoCancel: txt(c, 'motivoCancel'),
    bipagem_ok: num(c, 'bipagem_ok'), bipagem_erro: num(c, 'bipagem_erro'), pdf_ok: num(c, 'pdf_ok'), pdf_erro: num(c, 'pdf_erro'), camera_erro: num(c, 'camera_erro'), ultimoErro: txt(c, 'ultimoErro'), ultimaAtividade: num(c, 'ultimaAtividade'), ateEm: num(c, 'ateEm') };
}
/** Lê uma coleção inteira: o Firestore entrega no máximo 300 por página, então busca as páginas seguintes até o limite. */
async function paginas(env, col, limite, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f), tudo = []; let token = '';
  do {
    const r = await f(caminhoDoc(env, col, '').replace(/\/$/, '') + '?pageSize=' + Math.min(300, limite - tudo.length) + (token ? '&pageToken=' + encodeURIComponent(token) : ''), { headers: { Authorization: 'Bearer ' + t } });
    if (!r.ok) throw new Error('firestore_lista_falhou');
    const j = await r.json(); tudo.push(...(j.documents || [])); token = j.nextPageToken || '';
  } while (token && tudo.length < limite);
  return tudo;
}
const TODAS = 3000; // contas lidas de uma vez (10 páginas)
async function listarDocs(env, col, tamanho, f) {
  return (await paginas(env, col, tamanho, f)).map(d => { const c = d.fields || {}; return { id: decodeURIComponent(String(d.name).split('/').pop()), ativo: !!(c.ativo && c.ativo.booleanValue), expiraEm: num(c, 'expiraEm'), estado: txt(c, 'estado'), testeAteEm: num(c, 'testeAteEm'), purchaseToken: txt(c, 'purchaseToken'), uid: txt(c, 'uid'), ...camposExtras(c), tipo: txt(c, 'tipo'), motivo: txt(c, 'motivo'), em: num(c, 'em') }; });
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
function resumo(doc, pagoBruto, expiraEm, estado, cortesiaAteEm = 0, bloqueado = false) {
  if (bloqueado) return { acesso: false, ativo: false, pago: false, teste: false, cortesia: false, bloqueado: true, testeAteEm: 0, expiraEm: 0, validoAte: 0, estado: 'BLOQUEADO', testeJaUsado: true };
  const pago = !!pagoBruto;
  const testeAteEm = (doc && doc.testeAteEm) || 0, agora = Date.now();
  const cortesia = cortesiaAteEm > agora;
  const teste = !pago && !cortesia && testeAteEm > agora;
  const validoAte = Math.max(pago ? expiraEm : 0, cortesia ? cortesiaAteEm : 0, teste ? testeAteEm : 0);
  return { acesso: pago || teste || cortesia, ativo: pago, pago, teste, cortesia, testeAteEm, expiraEm, validoAte, estado, testeJaUsado: testeAteEm > 0, testeNegado: testeAteEm === 1 };
}

/** Monta o painel: contagens e lista de pessoas. Função pura, fácil de testar. */
export function montarPainel(contas, usos, avisos, agora, cortesias = [], bloqueios = []) {
  const barrados = new Set(bloqueios.filter(b => b.ateEm > agora).map(b => String(b.email).toLowerCase()));
  const livres = new Map(cortesias.filter(c => c.ateEm > agora).map(c => [String(c.email).toLowerCase(), c.ateEm]));
  const uso = Object.fromEntries(usos.map(u => [u.id, u]));
  const total = { contas: contas.length, cortesias: livres.size, bloqueados: barrados.size, pagando: 0, cancelaramComAcesso: 0, assinaturaVencida: 0, noTeste: 0, testeAcabou: 0, semTeste: 0, ativos7dias: 0, bipagens: 0, bipagensErro: 0, pdfErro: 0 };
  const pessoas = contas.map(c => {
    const u = uso[c.id] || {}, bloqueado = barrados.has(String(c.email).toLowerCase()), vivo = c.expiraEm > agora && (c.ativo || c.estado === 'SUBSCRIPTION_STATE_CANCELED');
    let situacao;
    if (bloqueado) { situacao = 'Bloqueado'; }
    else     if (c.purchaseToken && vivo && c.estado === 'SUBSCRIPTION_STATE_CANCELED') { situacao = 'Cancelou (tem acesso até vencer)'; total.cancelaramComAcesso++; }
    else if (c.purchaseToken && vivo) { situacao = c.estado === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' ? 'Pagando (pagamento com problema)' : 'Pagando'; total.pagando++; }
    else if (c.purchaseToken) { situacao = 'Assinatura vencida'; total.assinaturaVencida++; }
    else if (livres.has(String(c.email).toLowerCase())) { situacao = livres.get(String(c.email).toLowerCase()) >= SEM_LIMITE ? 'Acesso liberado por você (sem limite)' : 'Acesso liberado por você'; }
    else if (c.testeAteEm > agora) { situacao = 'No teste grátis'; total.noTeste++; }
    else if (c.testeAteEm > 1) { situacao = 'Teste acabou'; total.testeAcabou++; }
    else { situacao = 'Sem teste (aparelho já usado)'; total.semTeste++; }
    if (u.ultimaAtividade > agora - 7 * 86400000) total.ativos7dias++;
    total.bipagens += u.bipagem_ok || 0; total.bipagensErro += u.bipagem_erro || 0; total.pdfErro += u.pdf_erro || 0;
    const lib = livres.get(String(c.email).toLowerCase());
    return { email: c.email, telefone: c.telefone || '', situacao, validoAte: lib && !(c.purchaseToken && vivo) ? lib : c.purchaseToken ? c.expiraEm : c.testeAteEm > 1 ? c.testeAteEm : 0, criadoEm: c.criadoEm, ultimaAtividade: u.ultimaAtividade || 0, dias: u.dias || {}, bipagens: u.bipagem_ok || 0, bipagensErro: u.bipagem_erro || 0, pdf: u.pdf_ok || 0, pdfErro: u.pdf_erro || 0, cameraErro: u.camera_erro || 0, ultimoErro: u.ultimoErro || '', cancelamento: motivoEmPortugues(c.canceladoPor, c.motivoCancel) };
  }).sort((a, b) => (b.ultimaAtividade || b.criadoEm) - (a.ultimaAtividade || a.criadoEm));
  return { total, pessoas, cortesias: cortesias.filter(c => c.ateEm > agora).map(c => ({ email: c.email, ateEm: c.ateEm })), bloqueados: [...barrados], avisos: avisos.map(a => ({ tipo: a.tipo, email: a.email, motivo: a.motivo, em: a.em })).sort((a, b) => b.em - a.em), geradoEm: agora };
}

/** A cada poucas horas o servidor pergunta ao Google Play como estão as assinaturas (renovou, cancelou, venceu) e avisa o administrador. */
export async function conferirAssinaturas(env, f = fetch, max = 20) {
  const produto = env.PRODUTO || PRODUTO_PADRAO;
  const contas = (await listarDocs(env, 'contas_google', TODAS, f)).filter(c => c.purchaseToken).sort((a, b) => a.atualizadoEm - b.atualizadoEm).slice(0, max);
  let n = 0;
  for (const c of contas) {
    const play = await consultarPlay(env, c.purchaseToken, f);
    const a = play && avaliarCompra(play, { produto, uidHash: await sha256Hex(c.id) });
    if (a && a.ok) { await aplicarPlay(env, c.id, c, a, f, c.purchaseToken); n++; }
  }
  return n;
}

/** Telefone brasileiro com DDD, só números: "(11) 98888-7777" vira "11988887777". Devolve null quando não é um telefone de verdade. */
export function limparTelefone(v) {
  let n = String(v == null ? '' : v).replace(/\D/g, '').replace(/^0+/, '');
  if (n.length >= 12 && n.startsWith('55')) n = n.slice(2);
  const ddd = /^(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])/.test(n);
  return ddd && (/^\d\d9\d{8}$/.test(n) || /^\d\d[2-5]\d{7}$/.test(n)) && !/^\d\d(\d)\1+$/.test(n) ? n : null;
}

const SEM_LIMITE = 4102444800000; // 01/01/2100
const emailOk = e => typeof e === 'string' && e.length <= 120 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());
/** Acesso grátis dado pelo administrador a um e-mail (amigos, clientes). Vale mesmo antes da pessoa entrar pela primeira vez. */
async function cortesiaDe(env, email, f) {
  if (!email) return 0;
  const d = await lerDoc(env, 'concessoes', await sha256Hex(email.trim().toLowerCase()), f);
  return (d && d.ateEm) || 0;
}

const bloqueadoDe = async (env, email, f) => { if (!email) return false; const d = await lerDoc(env, 'bloqueios', await sha256Hex(email.trim().toLowerCase()), f); return !!(d && d.ateEm > Date.now()); };
/** Cancela a renovação da assinatura no Google Play (a pessoa mantém o acesso até o fim do período já pago). */
async function cancelarNoPlay(env, purchaseToken, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/androidpublisher', f);
  const pacote = env.PACOTE || PACOTE_PADRAO, produto = env.PRODUTO || PRODUTO_PADRAO;
  const r = await f(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pacote}/purchases/subscriptions/${produto}/tokens/${encodeURIComponent(purchaseToken)}:cancel`, { method: 'POST', headers: { Authorization: 'Bearer ' + t } });
  return r.ok;
}

/** Aviso do administrador para todos os usuários (um só, no documento avisos_app/atual). Guarda: tipo=título, motivo=texto, em=número do aviso. */
async function avisoAtual(env, f) {
  try { const d = (await listarDocs(env, 'avisos_app', 5, f)).find(x => x.id === 'atual'); return d && d.ativo && d.motivo ? { id: String(d.em), titulo: d.tipo || '', texto: d.motivo } : null; } catch (_) { return null; }
}
/* PDFs que o próprio cliente decidiu mandar para o suporte porque deram erro. Ficam trancados (só o administrador abre) e se apagam sozinhos em 30 dias.
 * pdfs_enviados/{id} = ficha; pdfs_partes/{id}-{n} = pedaços do arquivo (o Firestore aceita até 1 MB por documento). */
const PDF_DIAS = 30, PDF_PARTE_MAX = 900000, PDF_PARTES_MAX = 6, PDF_POR_DIA = 5, PDF_TOTAL_MAX = 150;
const PDF_ID = /^\d{13}-[0-9a-f]{12}$/;
async function brutosDe(env, col, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
  const r = await f(caminhoDoc(env, col, '').replace(/\/$/, '') + '?pageSize=300', { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) throw new Error('firestore_lista_falhou');
  return ((await r.json()).documents || []).map(d => { const c = d.fields || {}; return { id: decodeURIComponent(String(d.name).split('/').pop()), uid: txt(c, 'uid'), email: txt(c, 'email'), nome: txt(c, 'nome'), erro: txt(c, 'erro'), versao: txt(c, 'versao'), partes: num(c, 'partes'), recebidas: num(c, 'recebidas'), tam: num(c, 'tam'), em: num(c, 'em') }; });
}
async function apagarDoc(env, col, id, f) {
  const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
  const r = await f(caminhoDoc(env, col, id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok && r.status !== 404) throw new Error('firestore_exclusao_falhou');
}
/** Apaga primeiro os pedaços e só depois a ficha: se falhar no meio, a ficha continua lá e a próxima limpeza termina. */
async function apagarPdf(env, id, partes, f) {
  for (let i = 0; i < Math.max(1, Math.min(partes || PDF_PARTES_MAX, PDF_PARTES_MAX)); i++) await apagarDoc(env, 'pdfs_partes', id + '-' + i, f);
  await apagarDoc(env, 'pdfs_enviados', id, f);
}
/** Roda a cada poucas horas: apaga o que passou de 30 dias e o envio que ficou pela metade há mais de 1 dia. */
export async function limparPdfs(env, f = fetch, agora = Date.now()) {
  let n = 0;
  const velhos = (await brutosDe(env, 'pdfs_enviados', f)).filter(p => p.em < agora - PDF_DIAS * 86400000 || (p.recebidas < p.partes && p.em < agora - 86400000)).sort((a, b) => a.em - b.em).slice(0, 5); // poucos por vez: o plano grátis limita as chamadas
  for (const p of velhos) { await apagarPdf(env, p.id, p.partes, f); n++; }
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
  const cors = origem === permitida ? { 'Access-Control-Allow-Origin': origem, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', Vary: 'Origin' } : {};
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
      return json(resumo(atual, a.ativo, a.expiraEm, a.estado, await cortesiaDe(env, atual && atual.email, f), await bloqueadoDe(env, atual && atual.email, f)), 200, cors);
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
      return json({ ...resumo(doc, doc.ativo && doc.expiraEm > Date.now(), doc.expiraEm, doc.estado, await cortesiaDe(env, doc.email, f), await bloqueadoDe(env, doc.email, f)), admin, telefone: doc.telefone || '', aviso: await avisoAtual(env, f) }, 200, cors);
    }

    /** Telefone que o próprio cliente escolhe informar: { telefone } (vazio apaga). Fica no documento da conta e some junto com ela. */
    if (req.method === 'POST' && url.pathname === '/conta/telefone') {
      const { telefone } = await req.json().catch(() => ({}));
      const tel = telefone === '' ? '' : limparTelefone(telefone);
      if (tel === null) return json({ erro: 'telefone_invalido' }, 400, cors);
      if (!(await lerDoc(env, 'contas_google', uid, f))) return json({ erro: 'nao_autenticado' }, 401, cors);
      await gravarDoc(env, 'contas_google', uid, { telefone: tel }, f);
      return json({ ok: true, telefone: tel }, 200, cors);
    }

    /** O app manda só contagens (quantas bipagens deram certo ou erro) e um código curto de erro. Nunca códigos de pacote, endereços ou PDFs. */
    if (req.method === 'POST' && url.pathname === '/eventos') {
      const { contagens, erro } = await req.json().catch(() => ({}));
      const soma = {};
      for (const [k, n] of Object.entries(contagens && typeof contagens === 'object' ? contagens : {})) if (EVENTOS_OK.has(k) && Number.isInteger(n) && n > 0 && n <= 500) soma[k] = n;
      if (!Object.keys(soma).length) return json({ ok: true }, 200, cors);
      const texto = typeof erro === 'string' ? erro.replace(/[^\p{L}\w .:-]/gu, '').slice(0, 60) : '';
      const dia = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10).replace(/-/g, ''); // dia no horário de Brasília
      const somaComDia = { ...soma }; for (const [k, n] of Object.entries(soma)) somaComDia['d_' + dia + '_' + k] = n;
      await somarContadores(env, 'uso', uid, somaComDia, texto, f);
      return json({ ok: true }, 200, cors);
    }

    /** Backup do histórico do próprio cliente (1 documento por conta, até ~900 KB compactado). */
    if (url.pathname === '/backup') {
      if (req.method === 'PUT') {
        const { dados } = await req.json().catch(() => ({}));
        if (typeof dados !== 'string' || dados.length < 10 || dados.length > 900000 || !/^[A-Za-z0-9+/=]+$/.test(dados)) return json({ erro: 'backup_invalido' }, 400, cors);
        const em = Date.now();
        await gravarDoc(env, 'backups', uid, { dados, em, tam: dados.length }, f);
        return json({ ok: true, em }, 200, cors);
      }
      if (req.method === 'GET') {
        const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
        const r = await f(caminhoDoc(env, 'backups', uid), { headers: { Authorization: 'Bearer ' + t } });
        if (r.status === 404) return json({ existe: false }, 200, cors);
        if (!r.ok) return json({ erro: 'falha' }, 502, cors);
        const c = (await r.json()).fields || {};
        return json({ existe: true, dados: (c.dados && c.dados.stringValue) || '', em: Number(c.em && c.em.integerValue) || 0 }, 200, cors);
      }
      if (req.method === 'DELETE') {
        const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
        const r = await f(caminhoDoc(env, 'backups', uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } });
        if (!r.ok && r.status !== 404) return json({ erro: 'falha' }, 502, cors);
        return json({ ok: true }, 200, cors);
      }
    }

    /** O cliente tocou em "Enviar este PDF para o suporte": { nome, erro, versao, partes, parte, dados, id? }. O arquivo vem em pedaços base64; o primeiro devolve o id. */
    if (req.method === 'POST' && url.pathname === '/pdf-erro') {
      const c = await req.json().catch(() => ({})), agora = Date.now();
      const { dados, parte, partes } = c;
      if (typeof dados !== 'string' || dados.length < 4 || dados.length > PDF_PARTE_MAX || !/^[A-Za-z0-9+/=]+$/.test(dados) || !Number.isInteger(partes) || partes < 1 || partes > PDF_PARTES_MAX || !Number.isInteger(parte) || parte < 0 || parte >= partes) return json({ erro: 'pdf_invalido' }, 400, cors);
      const todos = await brutosDe(env, 'pdfs_enviados', f);
      if (parte > 0) {
        const p = todos.find(x => x.id === c.id && x.uid === uid);
        if (!p || p.partes !== partes || p.recebidas !== parte) return json({ erro: 'pdf_invalido' }, 409, cors);
        await gravarDoc(env, 'pdfs_partes', p.id + '-' + parte, { uid, dados, em: agora }, f);
        await gravarDoc(env, 'pdfs_enviados', p.id, { recebidas: parte + 1, tam: p.tam + Math.floor(dados.length * 3 / 4) }, f);
        return json({ ok: true, id: p.id }, 200, cors);
      }
      if (todos.filter(x => x.uid === uid && x.em > agora - 86400000).length >= PDF_POR_DIA) return json({ erro: 'muitos_hoje' }, 429, cors);
      if (todos.length >= PDF_TOTAL_MAX) return json({ erro: 'cheio' }, 503, cors);
      const doc = await lerDoc(env, 'contas_google', uid, f);
      if (!doc) return json({ erro: 'nao_autenticado' }, 401, cors);
      const limpo = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
      const id = String(9999999999999 - agora).padStart(13, '0') + '-' + (await sha256Hex(uid + ':' + crypto.randomUUID())).slice(0, 12);
      await gravarDoc(env, 'pdfs_enviados', id, { uid, email: doc.email, nome: limpo(c.nome, 100) || 'rota.pdf', erro: limpo(c.erro, 300), versao: limpo(c.versao, 20), partes, recebidas: 0, tam: 0, em: agora }, f);
      await gravarDoc(env, 'pdfs_partes', id + '-0', { uid, dados, em: agora }, f);
      await gravarDoc(env, 'pdfs_enviados', id, { recebidas: 1, tam: Math.floor(dados.length * 3 / 4) }, f);
      return json({ ok: true, id }, 200, cors);
    }

    /** Excluir a conta (pedido pelo próprio cliente no app). Segue a página "Excluir conta e dados":
     * apaga conta, contadores de uso, backup, PDFs enviados ao suporte, sugestões, avisos e benefícios ligados ao e-mail; o registro do aparelho que já usou o teste fica, sem a conta;
     * o registro mínimo da compra na Google Play fica (lei fiscal). Bloqueio por abuso, se houver, continua. Não cancela a assinatura na Play. */
    if (req.method === 'POST' && url.pathname === '/conta/excluir') {
      const { confirmar } = await req.json().catch(() => ({}));
      if (confirmar !== 'EXCLUIR') return json({ erro: 'confirmacao_faltando' }, 400, cors);
      const doc = await lerDoc(env, 'contas_google', uid, f), email = String((doc && doc.email) || '').trim().toLowerCase();
      const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
      const apagar = async (col, id) => { const r = await f(caminhoDoc(env, col, id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } }); if (!r.ok && r.status !== 404) throw new Error('firestore_exclusao_falhou'); };
      const brutos = async col => { return (await paginas(env, col, TODAS, f)).map(d => ({ id: decodeURIComponent(String(d.name).split('/').pop()), c: d.fields || {} })); };
      for (const col of ['contas_google', 'uso', 'backups']) await apagar(col, uid);
      for (const p of await brutosDe(env, 'pdfs_enviados', f)) if (p.uid === uid) await apagarPdf(env, p.id, p.partes, f);
      if (email) { for (const col of ['sugestoes', 'avisos']) for (const d of await brutos(col)) if (txt(d.c, 'email').toLowerCase() === email) await apagar(col, d.id); await apagar('concessoes', await sha256Hex(email)); }
      for (const d of await brutos('dispositivos')) if (txt(d.c, 'uid') === uid) await gravarDoc(env, 'dispositivos', d.id, { uid: '', excluidoEm: Date.now() }, f); // aparelho continua marcado como "já usou o teste", sem a conta
      return json({ ok: true }, 200, cors);
    }

    /** Sugestão ou opinião do cliente: { texto }. Guardada para o administrador ler no painel (com o e-mail de quem enviou). */
    if (req.method === 'POST' && url.pathname === '/feedback') {
      const { texto } = await req.json().catch(() => ({}));
      const x = String(texto || '').trim();
      if (x.length < 3 || x.length > 800) return json({ erro: 'texto_invalido' }, 400, cors);
      const doc = await lerDoc(env, 'contas_google', uid, f);
      if (!doc) return json({ erro: 'nao_autenticado' }, 401, cors);
      const id = String(9999999999999 - Date.now()).padStart(13, '0') + '-' + (await sha256Hex(uid)).slice(0, 6);
      await gravarDoc(env, 'sugestoes', id, { tipo: 'sugestao', email: doc.email, motivo: x, em: Date.now() }, f);
      return json({ ok: true }, 200, cors);
    }

    /** Painel do administrador: só abre para o e-mail configurado em ADMIN_EMAIL. */
    if (req.method === 'GET' && url.pathname === '/admin/resumo') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const [contas, usos, avisos, cortesias, bloqueios] = await Promise.all([listarDocs(env, 'contas_google', TODAS, f), listarDocs(env, 'uso', TODAS, f), listarDocs(env, 'avisos', 40, f), listarDocs(env, 'concessoes', 900, f), listarDocs(env, 'bloqueios', 900, f)]);
      const sugestoes = (await listarDocs(env, 'sugestoes', 40, f).catch(() => [])).map(x => ({ email: x.email, texto: x.motivo, em: x.em })).sort((a, b) => b.em - a.em);
      const pdfsEnviados = (await brutosDe(env, 'pdfs_enviados', f).catch(() => [])).filter(p => p.partes && p.recebidas === p.partes && p.em > Date.now() - PDF_DIAS * 86400000).sort((a, b) => b.em - a.em).map(({ id, email, nome, erro, versao, partes, tam, em }) => ({ id, email, nome, erro, versao, partes, tam, em }));
      return json({ ...montarPainel(contas, usos, avisos, Date.now(), cortesias, bloqueios), avisoApp: await avisoAtual(env, f), sugestoes, pdfsEnviados }, 200, cors);
    }

    /** Um pedaço do PDF que o cliente mandou: /admin/pdf?id=…&parte=0. */
    if (req.method === 'GET' && url.pathname === '/admin/pdf') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const id = url.searchParams.get('id') || '', parte = Number(url.searchParams.get('parte') || 0);
      if (!PDF_ID.test(id) || !Number.isInteger(parte) || parte < 0 || parte >= PDF_PARTES_MAX) return json({ erro: 'pdf_invalido' }, 400, cors);
      const t = await tokenDeServico(env, 'https://www.googleapis.com/auth/datastore', f);
      const r = await f(caminhoDoc(env, 'pdfs_partes', id + '-' + parte), { headers: { Authorization: 'Bearer ' + t } });
      if (r.status === 404) return json({ erro: 'pdf_apagado' }, 404, cors);
      if (!r.ok) return json({ erro: 'falha' }, 502, cors);
      return json({ dados: txt((await r.json()).fields || {}, 'dados') }, 200, cors);
    }
    if (req.method === 'POST' && url.pathname === '/admin/pdf/apagar') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const { id } = await req.json().catch(() => ({}));
      if (!PDF_ID.test(String(id || ''))) return json({ erro: 'pdf_invalido' }, 400, cors);
      await apagarPdf(env, id, 0, f);
      return json({ ok: true }, 200, cors);
    }

    /** Bloquear (ou desbloquear) uma pessoa: { email, desbloquear? }. Bloqueada perde o acesso mesmo se estiver pagando. */
    if (req.method === 'POST' && url.pathname === '/admin/bloquear') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const { email, desbloquear } = await req.json().catch(() => ({}));
      if (!emailOk(email)) return json({ erro: 'email_invalido' }, 400, cors);
      const mail = email.trim().toLowerCase();
      if (mail === String(env.ADMIN_EMAIL).toLowerCase()) return json({ erro: 'nao_pode_bloquear_voce' }, 400, cors);
      await gravarDoc(env, 'bloqueios', await sha256Hex(mail), { email: mail, ateEm: desbloquear ? 1 : SEM_LIMITE, criadoEm: Date.now() }, f);
      try { await avisar(env, desbloquear ? 'desbloqueado' : 'bloqueado', mail, '', f); } catch (_) {}
      return json({ ok: true, email: mail, bloqueado: !desbloquear }, 200, cors);
    }

    /** Cancelar a assinatura de alguém no Google Play: { email }. Pára a cobrança; a pessoa mantém o acesso até o fim do mês já pago. */
    if (req.method === 'POST' && url.pathname === '/admin/cancelar') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const { email } = await req.json().catch(() => ({}));
      if (!emailOk(email)) return json({ erro: 'email_invalido' }, 400, cors);
      const mail = email.trim().toLowerCase();
      const conta = (await listarDocs(env, 'contas_google', TODAS, f)).find(c => String(c.email).toLowerCase() === mail && c.purchaseToken);
      if (!conta) return json({ erro: 'sem_assinatura' }, 404, cors);
      if (!(await cancelarNoPlay(env, conta.purchaseToken, f))) return json({ erro: 'play_recusou_cancelamento' }, 502, cors);
      const play = await consultarPlay(env, conta.purchaseToken, f);
      const a = play && avaliarCompra(play, { produto, uidHash: await sha256Hex(conta.id) });
      if (a && a.ok) await aplicarPlay(env, conta.id, conta, a, f, conta.purchaseToken);
      return json({ ok: true, email: mail, estado: a && a.estado }, 200, cors);
    }

    /** Dar acesso grátis: { email, dias } (qualquer quantidade até 3650; dias = 0 significa sem limite). Para tirar alguns dias: { email, tirar: 5 }. Para tirar tudo: { email, remover: true }. */
    if (req.method === 'POST' && url.pathname === '/admin/conceder') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const { email, dias, remover, tirar } = await req.json().catch(() => ({}));
      if (!emailOk(email)) return json({ erro: 'email_invalido' }, 400, cors);
      const mail = email.trim().toLowerCase();
      let ateEm = 1;
      if (!remover && tirar !== undefined) {
        if (!Number.isInteger(tirar) || tirar < 1 || tirar > 3650) return json({ erro: 'dias_invalidos' }, 400, cors);
        const antes = await cortesiaDe(env, mail, f), agora = Date.now();
        if (antes <= agora) return json({ erro: 'sem_dias' }, 409, cors);        // teste grátis e assinatura paga não mudam por aqui
        if (antes >= SEM_LIMITE) return json({ erro: 'sem_limite' }, 409, cors); // não dá para descontar de "sem limite": remova e dê os dias de novo
        ateEm = antes - tirar * 86400000; if (ateEm <= agora) ateEm = 1;
      } else if (!remover) {
        if (!Number.isInteger(dias) || dias < 0 || dias > 3650) return json({ erro: 'dias_invalidos' }, 400, cors);
        /* Dias SOMAM ao que a pessoa ainda tem: 30 dias + 15 dias = 45 dias contados de hoje. Quem já é sem limite continua sem limite. */
        const antes = await cortesiaDe(env, mail, f), agora = Date.now();
        ateEm = dias === 0 || antes >= SEM_LIMITE ? SEM_LIMITE : Math.max(antes, agora) + dias * 86400000;
      }
      await gravarDoc(env, 'concessoes', await sha256Hex(mail), { email: mail, ateEm, criadoEm: Date.now() }, f);
      try { await avisar(env, remover || ateEm === 1 ? 'cortesia_removida' : 'cortesia', mail, remover ? '' : tirar !== undefined ? 'Tirou ' + tirar + (tirar === 1 ? ' dia' : ' dias') : (dias === 0 ? 'Sem limite' : dias + ' dias'), f); } catch (_) {}
      return json({ ok: true, email: mail, ateEm }, 200, cors);
    }
    /** Aviso para todos os usuários: { titulo, texto } publica; { desligar: true } tira do ar. Cada pessoa vê uma vez. */
    if (req.method === 'POST' && url.pathname === '/admin/aviso-app') {
      if (!(await ehAdmin(env, uid, f))) return json({ erro: 'sem_permissao' }, 403, cors);
      const { titulo, texto, desligar } = await req.json().catch(() => ({}));
      if (desligar) { await gravarDoc(env, 'avisos_app', 'atual', { ativo: false, tipo: '', motivo: '', em: Date.now() }, f); return json({ ok: true, ativo: false }, 200, cors); }
      const t = String(titulo || '').trim().slice(0, 60), x = String(texto || '').trim();
      if (x.length < 3 || x.length > 600) return json({ erro: 'texto_invalido' }, 400, cors);
      await gravarDoc(env, 'avisos_app', 'atual', { ativo: true, tipo: t, motivo: x, em: Date.now() }, f);
      return json({ ok: true, ativo: true }, 200, cors);
    }
    return json({ erro: 'nao_encontrado' }, 404, cors);
  } catch (e) {
    return json({ erro: 'falha_interna' }, 500, cors); // nunca devolve detalhes nem segredos
  }
}

export default { fetch: (req, env) => tratar(req, env), scheduled: (_ev, env, ctx) => ctx.waitUntil(limparPdfs(env).catch(() => 0).then(() => conferirAssinaturas(env))) };
