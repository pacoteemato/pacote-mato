// Painel do administrador, avisos, contadores de uso e contagem de dias. Google e Firestore SIMULADOS.
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash } from 'node:crypto';
import { tratar, avaliarCompra, motivoEmPortugues, montarPainel, conferirAssinaturas, limparPdfs } from '../cloudflare/radian-assinatura-worker.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { GOOGLE_CLIENT_ID: 'cli', SESSAO_SEGREDO: 'segredo-de-teste-bem-longo', FIREBASE_PROJECT_ID: 'proj', SA_EMAIL: 'sa@x.iam', SA_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }), ADMIN_EMAIL: 'dono@exemplo.com' };
const ORIGEM = 'https://appassets.androidplatform.net', DIA = 86400000;
const sha = t => createHash('sha256').update(t).digest('hex');
const campo = v => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) };

function nuvem({ play = null } = {}) {
  const docs = {}, commits = [];
  const R = (c, o) => ({ ok: c < 400, status: c, json: async () => o });
  const f = async (url, op = {}) => {
    url = String(url);
    if (url.startsWith('https://oauth2.googleapis.com/token') && !url.includes('tokeninfo')) return R(200, { access_token: 'AT', expires_in: 3600 });
    if (url.includes('tokeninfo')) { const t = new URL(url).searchParams.get('id_token'); const [, uid, email] = t.split('|'); return R(200, { aud: env.GOOGLE_CLIENT_ID, exp: String(Date.now() / 1000 + 3000), sub: uid, iss: 'https://accounts.google.com', email, email_verified: 'true' }); }
    if (url.endsWith('/documents:commit')) { commits.push(JSON.parse(op.body)); return R(200, {}); }
    if (url.includes('/documents/')) {
      const [col, resto] = url.split('/documents/')[1].split('?')[0].split('/');
      if (resto === undefined || resto === '') { // listagem da coleção
        const ds = Object.entries(docs).filter(([k]) => k.startsWith(col + '/')).map(([k, v]) => ({ name: 'projects/p/databases/(default)/documents/' + k, fields: v }));
        return R(200, { documents: ds });
      }
      const id = col + '/' + decodeURIComponent(resto);
      if (op.method === 'PATCH') { docs[id] = { ...(docs[id] || {}), ...JSON.parse(op.body).fields }; return R(200, {}); }
      if (op.method === 'DELETE') { delete docs[id]; return R(200, {}); }
      return docs[id] ? R(200, { fields: docs[id] }) : R(404, {});
    }
    if (url.includes('subscriptionsv2')) return play ? R(200, play) : R(404, {});
    if (url.includes(':acknowledge')) return R(200, {});
    throw new Error('chamada inesperada ' + url);
  };
  return { f, docs, commits };
}
const entrar = async (n, uid, email, disp) => (await (await tratar(new Request('https://w/sessao', { method: 'POST', headers: { Origin: ORIGEM }, body: JSON.stringify({ idToken: ('GOOGLE|' + uid + '|' + email + '|').padEnd(80, 'x'), dispositivo: disp }) }), env, n.f)).json()).sessao;
const chamar = (n, caminho, sessao, { metodo = 'GET', corpo } = {}) => tratar(new Request('https://w' + caminho, { method: metodo, headers: { Authorization: 'Bearer ' + sessao, Origin: ORIGEM }, body: corpo ? JSON.stringify(corpo) : undefined }), env, n.f);
const playAtivo = (uid, dias, extra = {}) => ({ subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', externalAccountIdentifiers: { obfuscatedExternalAccountId: sha(uid) }, lineItems: [{ productId: 'pacote_emato_premium', expiryTime: new Date(Date.now() + dias * DIA).toISOString() }], ...extra });

// 1) NÃO soma dias: pagar no meio do teste vale só o que o Google informa (um mês), nunca teste + mês
{ const UID = '555555555555', n = nuvem({ play: playAtivo(UID, 30) });
  const s = await entrar(n, UID, 'p@x.com', 'a'.repeat(64));
  const t = await (await chamar(n, '/assinatura/estado', s)).json(); assert.equal(t.teste, true);
  const v = await (await chamar(n, '/assinatura/verificar', s, { metodo: 'POST', corpo: { purchaseToken: 'T'.repeat(40) } })).json();
  assert.equal(v.pago, true); assert.ok(Math.abs(v.validoAte - (Date.now() + 30 * DIA)) < 60000, 'vale 30 dias, não 40');
  const v2 = await (await chamar(n, '/assinatura/verificar', s, { metodo: 'POST', corpo: { purchaseToken: 'T'.repeat(40) } })).json(); // pedir 2 vezes não duplica
  assert.ok(Math.abs(v2.validoAte - (Date.now() + 30 * DIA)) < 60000, 'repetir a confirmação não soma dias'); }

// 2) motivo do cancelamento
{ const a = avaliarCompra({ ...playAtivo('1', 5), subscriptionState: 'SUBSCRIPTION_STATE_CANCELED', canceledStateContext: { userInitiatedCancellation: { cancelSurveyResult: { reason: 'CANCEL_SURVEY_REASON_COST_RELATED' } } } }, { uidHash: sha('1') });
  assert.equal(a.canceladoPor, 'usuario'); assert.equal(motivoEmPortugues(a.canceladoPor, a.motivoCancel), 'Cancelou: Achou caro');
  assert.equal(motivoEmPortugues('sistema', 'REASON_PAYMENT_DECLINED'), 'Cancelado pelo sistema: Pagamento recusado (cartão)'); }

// 3) contadores: só tipos conhecidos, texto limpo, sem dados de pacote
{ const UID = '666666666666', n = nuvem(); const s = await entrar(n, UID, 'u@x.com', 'b'.repeat(64));
  await chamar(n, '/eventos', s, { metodo: 'POST', corpo: { contagens: { bipagem_ok: 5, bipagem_erro: 2, inventado: 9, pdf_erro: -1 }, erro: 'PDF sem texto <script>BR123456' } });
  assert.equal(n.commits.length, 1); const w = n.commits[0].writes[0];
  assert.deepEqual(w.updateTransforms.map(t => t.fieldPath).filter(k => !k.startsWith('d_')).sort(), ['bipagem_erro', 'bipagem_ok']);
  assert.ok(!/[<>]/.test(w.update.fields.ultimoErro.stringValue), 'texto de erro sem símbolos');
  const r = await chamar(n, '/eventos', 'v1.invalida', { metodo: 'POST', corpo: { contagens: { bipagem_ok: 1 } } }); assert.equal(r.status, 401); }

// 4) painel: só o administrador abre; contagens certas
{ const n = nuvem({ play: playAtivo('777777777777', 20) });
  const admin = await entrar(n, '999999999999', 'dono@exemplo.com', 'c'.repeat(64));
  const pagante = await entrar(n, '777777777777', 'pagou@x.com', 'd'.repeat(64));
  await chamar(n, '/assinatura/verificar', pagante, { metodo: 'POST', corpo: { purchaseToken: 'P'.repeat(40) } });
  const teste = await entrar(n, '888888888888', 'teste@x.com', 'e'.repeat(64));
  const negado = await chamar(n, '/admin/resumo', teste); assert.equal(negado.status, 403, 'quem não é o dono não vê o painel');
  assert.equal((await (await chamar(n, '/assinatura/estado', teste)).json()).admin, false);
  assert.equal((await (await chamar(n, '/assinatura/estado', admin)).json()).admin, true);
  const ok = await chamar(n, '/admin/resumo', admin); assert.equal(ok.status, 200); const p = await ok.json();
  assert.equal(p.total.contas, 3); assert.equal(p.total.pagando, 1); assert.equal(p.total.noTeste, 2);
  assert.ok(p.avisos.some(a => a.tipo === 'assinou' && a.email === 'pagou@x.com'), 'aviso de nova assinatura'); }

// 5) conferência periódica: pessoa cancelou -> vira aviso com o motivo
{ const UID = '121212121212', n = nuvem({ play: playAtivo(UID, 20) });
  const s = await entrar(n, UID, 'sai@x.com', 'f'.repeat(64)); await chamar(n, '/assinatura/verificar', s, { metodo: 'POST', corpo: { purchaseToken: 'Q'.repeat(40) } });
  const cancelado = { ...playAtivo(UID, 20), subscriptionState: 'SUBSCRIPTION_STATE_CANCELED', canceledStateContext: { userInitiatedCancellation: { cancelSurveyResult: { reason: 'CANCEL_SURVEY_REASON_NOT_ENOUGH_USAGE' } } } };
  const antigo = n.f; const f2 = async (u, o) => String(u).includes('subscriptionsv2') ? { ok: true, status: 200, json: async () => cancelado } : antigo(u, o);
  assert.equal(await conferirAssinaturas(env, f2), 1);
  const aviso = Object.values(n.docs).filter(d => d.tipo && d.tipo.stringValue === 'cancelou');
  assert.equal(aviso.length, 1); assert.equal(aviso[0].motivo.stringValue, 'Cancelou: Usa pouco o app');
  await conferirAssinaturas(env, f2); assert.equal(Object.values(n.docs).filter(d => d.tipo && d.tipo.stringValue === 'cancelou').length, 1, 'não repete o mesmo aviso'); }

// 6) painel puro
{ const agora = Date.now(); const p = montarPainel([
    { id: 'a', email: 'a@x', purchaseToken: 't', ativo: true, estado: 'SUBSCRIPTION_STATE_ACTIVE', expiraEm: agora + DIA, testeAteEm: 1 },
    { id: 'b', email: 'b@x', purchaseToken: '', testeAteEm: agora + DIA, expiraEm: 0 },
    { id: 'c', email: 'c@x', purchaseToken: '', testeAteEm: agora - DIA, expiraEm: 0 },
    { id: 'd', email: 'd@x', purchaseToken: '', testeAteEm: 1, expiraEm: 0 },
    { id: 'e', email: 'e@x', purchaseToken: 't', ativo: false, estado: 'SUBSCRIPTION_STATE_EXPIRED', expiraEm: agora - DIA, testeAteEm: 1 }], [{ id: 'a', bipagem_ok: 40, ultimaAtividade: agora }], [], agora);
  assert.deepEqual([p.total.pagando, p.total.noTeste, p.total.testeAcabou, p.total.semTeste, p.total.assinaturaVencida, p.total.bipagens, p.total.ativos7dias], [1, 1, 1, 1, 1, 40, 1]); }


// 7) acesso grátis (cortesia) dado pelo administrador
{ const n = nuvem(); const admin = await entrar(n, '900000000001', 'dono@exemplo.com', 'a1'.repeat(32));
  const amigo = await entrar(n, '900000000002', 'Amigo@Gmail.com', 'b2'.repeat(32));
  const outro = await entrar(n, '900000000003', 'outro@x.com', 'c3'.repeat(32));
  const dar = (s, corpo) => chamar(n, '/admin/conceder', s, { metodo: 'POST', corpo });
  assert.equal((await dar(outro, { email: 'amigo@gmail.com', dias: 30 })).status, 403, 'só o dono dá acesso');
  assert.equal((await dar(admin, { email: 'nao-e-email', dias: 30 })).status, 400);
  assert.equal((await dar(admin, { email: 'amigo@gmail.com', dias: -5 })).status, 400);
  assert.equal((await dar(admin, { email: 'amigo@gmail.com', dias: 30 })).status, 200);
  let e = await (await chamar(n, '/assinatura/estado', amigo)).json();
  assert.equal(e.acesso, true); assert.equal(e.cortesia, true); assert.equal(e.teste, false); assert.ok(Math.abs(e.validoAte - (Date.now() + 30 * DIA)) < 60000);
  assert.equal((await (await chamar(n, '/assinatura/estado', outro)).json()).cortesia, false, 'outros não ganham');
  assert.equal((await dar(admin, { email: 'amigo@gmail.com', dias: 0 })).status, 200);
  e = await (await chamar(n, '/assinatura/estado', amigo)).json(); assert.ok(e.validoAte > Date.now() + 3000 * DIA, 'sem limite');
  const p = await (await chamar(n, '/admin/resumo', admin)).json(); assert.equal(p.total.cortesias, 1); assert.ok(p.pessoas.some(x => x.email === 'Amigo@Gmail.com' && /liberado/.test(x.situacao)));
  await dar(admin, { email: 'amigo@gmail.com', remover: true });
  e = await (await chamar(n, '/assinatura/estado', amigo)).json(); assert.equal(e.cortesia, false, 'removido'); assert.equal(e.teste, true, 'volta ao teste que tinha'); }


// 8) bloquear e cancelar
{ const UID = '777000000001', n = nuvem({ play: playAtivo(UID, 20) });
  const admin = await entrar(n, '900000000009', 'dono@exemplo.com', 'd4'.repeat(32));
  const pag = await entrar(n, UID, 'pagante@x.com', 'e5'.repeat(32)); await chamar(n, '/assinatura/verificar', pag, { metodo: 'POST', corpo: { purchaseToken: 'Z'.repeat(40) } });
  assert.equal((await (await chamar(n, '/assinatura/estado', pag)).json()).acesso, true);
  assert.equal((await chamar(n, '/admin/bloquear', pag, { metodo: 'POST', corpo: { email: 'pagante@x.com' } })).status, 403, 'não-dono não bloqueia');
  assert.equal((await chamar(n, '/admin/bloquear', admin, { metodo: 'POST', corpo: { email: 'dono@exemplo.com' } })).status, 400, 'dono não se bloqueia');
  assert.equal((await chamar(n, '/admin/bloquear', admin, { metodo: 'POST', corpo: { email: 'Pagante@x.com' } })).status, 200);
  let e = await (await chamar(n, '/assinatura/estado', pag)).json(); assert.equal(e.acesso, false); assert.equal(e.bloqueado, true, 'bloqueado perde acesso mesmo pagando');
  const p = await (await chamar(n, '/admin/resumo', admin)).json(); assert.equal(p.total.bloqueados, 1); assert.ok(p.pessoas.some(x => x.email === 'pagante@x.com' && x.situacao === 'Bloqueado'));
  await chamar(n, '/admin/bloquear', admin, { metodo: 'POST', corpo: { email: 'pagante@x.com', desbloquear: true } });
  e = await (await chamar(n, '/assinatura/estado', pag)).json(); assert.equal(e.acesso, true, 'desbloqueado volta');
  // cancelar no Play
  const base = n.f; let chamouCancel = false;
  const f2 = async (u, o) => { if (String(u).includes(':cancel')) { chamouCancel = true; return { ok: true, status: 200, json: async () => ({}) }; } return base(u, o); };
  const r = await tratar(new Request('https://w/admin/cancelar', { method: 'POST', headers: { Authorization: 'Bearer ' + admin, Origin: ORIGEM }, body: JSON.stringify({ email: 'pagante@x.com' }) }), env, f2);
  assert.equal(r.status, 200); assert.ok(chamouCancel, 'pediu o cancelamento ao Google Play');
  const r2 = await tratar(new Request('https://w/admin/cancelar', { method: 'POST', headers: { Authorization: 'Bearer ' + admin, Origin: ORIGEM }, body: JSON.stringify({ email: 'sem@x.com' }) }), env, f2); assert.equal(r2.status, 404); }

console.log('painel e contagem de dias OK');

// 9) aviso do administrador para todos
{ const n = nuvem(); const admin = await entrar(n, '900000000021', 'dono@exemplo.com', 'f1'.repeat(32));
  const user = await entrar(n, '900000000022', 'user@x.com', 'f2'.repeat(32));
  const pub = (s, corpo) => chamar(n, '/admin/aviso-app', s, { metodo: 'POST', corpo });
  assert.equal((await chamar(n, '/assinatura/estado', user).then(r => r.json())).aviso, null, 'sem aviso no começo');
  assert.equal((await pub(user, { titulo: 'x', texto: 'teste' })).status, 403, 'só o dono publica');
  assert.equal((await pub(admin, { titulo: 'x', texto: 'a' })).status, 400, 'texto curto');
  assert.equal((await pub(admin, { titulo: 'Novidade', texto: 'Atualize o app para ter voz nova.' })).status, 200);
  const e = await (await chamar(n, '/assinatura/estado', user)).json(); assert.equal(e.aviso.titulo, 'Novidade'); assert.match(e.aviso.texto, /voz nova/);
  assert.equal((await (await chamar(n, '/admin/resumo', admin)).json()).avisoApp.titulo, 'Novidade');
  assert.equal((await pub(admin, { desligar: true })).status, 200);
  assert.equal((await (await chamar(n, '/assinatura/estado', user)).json()).aviso, null, 'desligado'); }
console.log('aviso do app ok');

// 10) segunda conta no mesmo aparelho: teste negado (mensagem diferente de "teste terminou")
{ const n = nuvem(); const disp = 'ab'.repeat(32);
  const a = await entrar(n, '900000000031', 'a@x.com', disp), b = await entrar(n, '900000000032', 'b@x.com', disp);
  const ea = await (await chamar(n, '/assinatura/estado', a)).json(), eb = await (await chamar(n, '/assinatura/estado', b)).json();
  assert.equal(ea.teste, true); assert.equal(ea.testeNegado, false);
  assert.equal(eb.acesso, false); assert.equal(eb.testeNegado, true, 'aparelho já usou o teste'); }
console.log('teste negado ok');

// 11) dias liberados SOMAM (30 + 15 = 45) e sem limite não encolhe
{ const n = nuvem(); const admin = await entrar(n, '900000000041', 'dono@exemplo.com', 'c1'.repeat(32));
  const amigo = await entrar(n, '900000000042', 'amigo2@x.com', 'c2'.repeat(32));
  const dar = corpo => chamar(n, '/admin/conceder', admin, { metodo: 'POST', corpo });
  await dar({ email: 'amigo2@x.com', dias: 30 }); await dar({ email: 'amigo2@x.com', dias: 15 });
  let e = await (await chamar(n, '/assinatura/estado', amigo)).json(); assert.ok(Math.abs(e.validoAte - (Date.now() + 45 * DIA)) < 60000, '30+15=45');
  await dar({ email: 'amigo2@x.com', dias: 0 }); await dar({ email: 'amigo2@x.com', dias: 10 });
  e = await (await chamar(n, '/assinatura/estado', amigo)).json(); assert.ok(e.validoAte > Date.now() + 3000 * DIA, 'sem limite continua');
  await dar({ email: 'amigo2@x.com', remover: true }); await dar({ email: 'amigo2@x.com', dias: 7 });
  e = await (await chamar(n, '/assinatura/estado', amigo)).json(); assert.ok(Math.abs(e.validoAte - (Date.now() + 7 * DIA)) < 60000, 'depois de remover recomeça'); }
console.log('dias somam ok');

// 12) sugestões dos clientes chegam ao painel do administrador
{ const n = nuvem(); const admin = await entrar(n, '900000000051', 'dono@exemplo.com', 'd1'.repeat(32));
  const cli = await entrar(n, '900000000052', 'joao@x.com', 'd2'.repeat(32));
  assert.equal((await chamar(n, '/feedback', cli, { metodo: 'POST', corpo: { texto: 'a' } })).status, 400, 'curto demais');
  assert.equal((await chamar(n, '/feedback', cli, { metodo: 'POST', corpo: { texto: 'Queria modo escuro no app.' } })).status, 200);
  const p = await (await chamar(n, '/admin/resumo', admin)).json();
  assert.equal(p.sugestoes.length, 1); assert.equal(p.sugestoes[0].email, 'joao@x.com'); assert.match(p.sugestoes[0].texto, /modo escuro/);
  assert.equal((await chamar(n, '/admin/resumo', cli)).status, 403, 'cliente não lê as sugestões dos outros'); }
console.log('sugestoes ok');

// 13) histórico por dia de cada cliente no painel
{ const n = nuvem(); const admin = await entrar(n, '900000000061', 'dono@exemplo.com', 'e1'.repeat(32));
  const cli = await entrar(n, '900000000062', 'maria@x.com', 'e2'.repeat(32));
  const r = await chamar(n, '/eventos', cli, { metodo: 'POST', corpo: { contagens: { bipagem_ok: 7, pdf_ok: 1 } } }); assert.equal(r.status, 200);
  const c = n.commits.at(-1).writes[0]; const caminhos = c.updateTransforms.map(t => t.fieldPath);
  assert.ok(caminhos.some(k => /^d_\d{8}_bipagem_ok$/.test(k)), 'contador do dia gravado'); assert.ok(caminhos.includes('bipagem_ok'), 'total mantido');
  // o painel monta o histórico a partir dos campos d_AAAAMMDD_*
  const contas = [{ id: 'u1', email: 'maria@x.com', criadoEm: 1, testeAteEm: Date.now() + DIA, expiraEm: 0, ativo: false, estado: '' }];
  const p = montarPainel(contas, [{ id: 'u1', bipagem_ok: 7, dias: { '20261218': { bipagem_ok: 7, pdf_ok: 1 } } }], [], Date.now());
  assert.equal(p.pessoas[0].dias['20261218'].bipagem_ok, 7); }
console.log('historico por dia ok');

// 14) backup na nuvem: cada cliente só enxerga o próprio
{ const n = nuvem(); const a = await entrar(n, '900000000061', 'a@x.com', 'e1'.repeat(32)), b = await entrar(n, '900000000062', 'b@x.com', 'e2'.repeat(32));
  assert.equal((await (await chamar(n, '/backup', a)).json()).existe, false, 'começa sem backup');
  assert.equal((await chamar(n, '/backup', a, { metodo: 'PUT', corpo: { dados: 'abc' } })).status, 400, 'pequeno/inválido');
  assert.equal((await chamar(n, '/backup', a, { metodo: 'PUT', corpo: { dados: '<script>' + 'A'.repeat(30) } })).status, 400, 'caracteres inválidos');
  assert.equal((await chamar(n, '/backup', a, { metodo: 'PUT', corpo: { dados: 'A'.repeat(900001) } })).status, 400, 'grande demais');
  assert.equal((await chamar(n, '/backup', a, { metodo: 'PUT', corpo: { dados: 'QUJDREVGR0hJSktMTU5PUA==' } })).status, 200);
  const ra = await (await chamar(n, '/backup', a)).json(); assert.equal(ra.existe, true); assert.equal(ra.dados, 'QUJDREVGR0hJSktMTU5PUA==');
  assert.equal((await (await chamar(n, '/backup', b)).json()).existe, false, 'outro cliente não vê o backup alheio');
  assert.equal((await chamar(n, '/backup', b, { metodo: 'DELETE' })).status, 200);
  assert.equal((await (await chamar(n, '/backup', a)).json()).existe, true, 'apagar o seu não apaga o do outro');
  assert.equal((await chamar(n, '/backup', a, { metodo: 'DELETE' })).status, 200);
  assert.equal((await (await chamar(n, '/backup', a)).json()).existe, false, 'apagado'); }
console.log('backup por cliente ok');

// 15) excluir a conta pelo app: apaga os dados da pessoa, mantém o aparelho marcado (sem a conta) e não mexe em outra conta
{ const n = nuvem(); const admin = await entrar(n, '900000000071', 'dono@exemplo.com', 'f1'.repeat(32));
  const a = await entrar(n, '900000000072', 'saindo@x.com', 'f2'.repeat(32)), b = await entrar(n, '900000000073', 'fica@x.com', 'f3'.repeat(32));
  await chamar(n, '/backup', a, { metodo: 'PUT', corpo: { dados: 'QUJDREVGR0hJSktMTU5PUA==' } }); await chamar(n, '/backup', b, { metodo: 'PUT', corpo: { dados: 'QUJDREVGR0hJSktMTU5PUA==' } });
  await chamar(n, '/eventos', a, { metodo: 'POST', corpo: { contagens: { bipagem_ok: 3 } } });
  await chamar(n, '/feedback', a, { metodo: 'POST', corpo: { texto: 'Gostei muito do app.' } }); await chamar(n, '/feedback', b, { metodo: 'POST', corpo: { texto: 'Queria mais vozes.' } });
  await chamar(n, '/admin/conceder', admin, { metodo: 'POST', corpo: { email: 'saindo@x.com', dias: 30 } });
  assert.equal((await chamar(n, '/conta/excluir', a, { metodo: 'POST', corpo: {} })).status, 400, 'precisa confirmar');
  assert.equal((await chamar(n, '/conta/excluir', a, { metodo: 'POST', corpo: { confirmar: 'EXCLUIR' } })).status, 200);
  const ids = Object.keys(n.docs);
  assert.ok(!ids.includes('contas_google/900000000072') && !ids.includes('uso/900000000072') && !ids.includes('backups/900000000072'), 'conta, uso e backup apagados');
  assert.ok(!Object.values(n.docs).some(d => d.email && d.email.stringValue === 'saindo@x.com'), 'nenhum documento com o e-mail sobrou');
  const disp = Object.entries(n.docs).find(([k]) => k === 'dispositivos/' + 'f2'.repeat(32));
  assert.ok(disp && disp[1].uid.stringValue === '', 'aparelho continua marcado como "já usou o teste", sem a conta');
  assert.ok(ids.includes('contas_google/900000000073') && ids.includes('backups/900000000073'), 'a outra conta não foi mexida');
  assert.ok(Object.values(n.docs).some(d => d.email && d.email.stringValue === 'fica@x.com' && d.motivo), 'sugestão da outra conta continua');
  const volta = await entrar(n, '900000000072', 'saindo@x.com', 'f2'.repeat(32)); const e = await (await chamar(n, '/assinatura/estado', volta)).json();
  assert.equal(e.teste, false, 'entrar de novo no mesmo aparelho não ganha outro teste grátis'); }
console.log('excluir conta ok');

// 16) telefone do cliente e dias livres (dar qualquer quantidade, tirar alguns)
{ const n = nuvem(); const admin = await entrar(n, '900000000081', 'dono@exemplo.com', 'a7'.repeat(32));
  const a = await entrar(n, '900000000082', 'tel@x.com', 'a8'.repeat(32)), b = await entrar(n, '900000000083', 'outro@x.com', 'a9'.repeat(32));
  const tel = (s, telefone) => chamar(n, '/conta/telefone', s, { metodo: 'POST', corpo: { telefone } }), estado = async s => (await chamar(n, '/assinatura/estado', s)).json();
  assert.equal((await estado(a)).telefone, '', 'começa sem telefone');
  for (const ruim of ['123', '(10) 98888-7777', '11 88888-77', '11111111111', 'abc', null, '+1 202 555 0100']) assert.equal((await tel(a, ruim)).status, 400, String(ruim));
  assert.equal((await tel(a, '+55 (11) 98888-7777')).status, 200); assert.equal((await estado(a)).telefone, '11988887777'); assert.equal((await estado(b)).telefone, '', 'cada um só vê o seu');
  assert.equal((await tel(b, '(21) 3222-4455')).status, 200, 'fixo também vale');
  assert.equal((await tel('sessao.errada', '11988887777')).status, 401);
  assert.equal((await (await chamar(n, '/admin/resumo', admin)).json()).pessoas.find(p => p.email === 'tel@x.com').telefone, '11988887777', 'o dono vê no painel');
  assert.equal((await tel(b, '')).status, 200); assert.equal((await estado(b)).telefone, '', 'dá para apagar');
  const dar = corpo => chamar(n, '/admin/conceder', admin, { metodo: 'POST', corpo: { email: 'tel@x.com', ...corpo } }), dias = async () => Math.round(((await estado(a)).validoAte - Date.now()) / DIA);
  assert.equal((await dar({ tirar: 3 })).status, 409, 'só tem o teste: não há dias dados para tirar');
  assert.equal((await dar({ dias: 47 })).status, 200); assert.equal(await dias(), 47, 'qualquer quantidade');
  assert.equal((await dar({ tirar: 12 })).status, 200); assert.equal(await dias(), 35);
  for (const ruim of [0, -2, 1.5, '4', 9999]) assert.equal((await dar({ tirar: ruim })).status, 400);
  assert.equal((await chamar(n, '/admin/conceder', a, { metodo: 'POST', corpo: { email: 'tel@x.com', tirar: 1 } })).status, 403, 'só o dono');
  assert.equal((await dar({ tirar: 100 })).status, 200); assert.equal((await estado(a)).cortesia, false, 'tirar mais do que tem encerra');
  await dar({ dias: 0 }); assert.equal((await dar({ tirar: 5 })).status, 409, 'sem limite não desconta');
  assert.equal((await chamar(n, '/conta/excluir', a, { metodo: 'POST', corpo: { confirmar: 'EXCLUIR' } })).status, 200);
  assert.ok(!JSON.stringify([...(n.docs?.entries?.() || Object.entries(n.docs || {}))]).includes('11988887777'), 'o telefone some com a conta'); }
console.log('telefone e dias livres ok');

// 17) PDF com erro que o cliente manda para o suporte: pedaços, limites, só o dono abre, apaga sozinho em 30 dias
{ const n = nuvem(); const admin = await entrar(n, '900000000091', 'dono@exemplo.com', 'b1'.repeat(32));
  const a = await entrar(n, '900000000092', 'pdf@x.com', 'b2'.repeat(32)), b = await entrar(n, '900000000093', 'vizinho@x.com', 'b3'.repeat(32));
  const mandar = (s, corpo) => chamar(n, '/pdf-erro', s, { metodo: 'POST', corpo: { nome: 'rota <b>1</b>.pdf', erro: 'PDF sem endereço', versao: '2.0.32', partes: 1, parte: 0, dados: 'JVBERi0x', ...corpo } });
  const lista = async () => (await (await chamar(n, '/admin/resumo', admin)).json()).pdfsEnviados;
  for (const ruim of [{ dados: '' }, { dados: 'não é base64' }, { dados: 'A'.repeat(900001) }, { partes: 7 }, { partes: 0 }, { parte: 1 }, { parte: -1 }, { partes: 1.5 }]) assert.equal((await mandar(a, ruim)).status, 400, JSON.stringify(ruim).slice(0, 60));
  assert.equal((await mandar('sessao.errada', {})).status, 401);
  const j = await (await mandar(a, { partes: 2, dados: 'AAAA' })).json(); assert.ok(j.id);
  assert.equal((await lista()).length, 0, 'pela metade não aparece');
  assert.equal((await mandar(b, { partes: 2, parte: 1, id: j.id, dados: 'BBBB' })).status, 409, 'outra pessoa não completa o envio');
  assert.equal((await mandar(a, { partes: 2, parte: 1, id: j.id, dados: 'BBBB' })).status, 200);
  assert.equal((await mandar(a, { partes: 2, parte: 1, id: j.id, dados: 'CCCC' })).status, 409, 'não regrava pedaço');
  const [p] = await lista(); assert.equal(p.email, 'pdf@x.com'); assert.equal(p.erro, 'PDF sem endereço'); assert.ok(!/[<>]/.test(p.nome)); assert.equal(p.partes, 2); assert.equal(p.tam, 6); assert.ok(!('uid' in p));
  const abrir = (s, id, parte) => chamar(n, '/admin/pdf?id=' + id + '&parte=' + parte, s);
  assert.equal((await (await abrir(admin, p.id, 0)).json()).dados + (await (await abrir(admin, p.id, 1)).json()).dados, 'AAAABBBB');
  assert.equal((await abrir(a, p.id, 0)).status, 403, 'nem quem enviou abre: só o dono'); assert.equal((await abrir(b, p.id, 0)).status, 403);
  for (const ruim of ['../contas_google/1', 'x', '']) assert.equal((await abrir(admin, encodeURIComponent(ruim), 0)).status, 400);
  assert.equal((await chamar(n, '/admin/pdf/apagar', a, { metodo: 'POST', corpo: { id: p.id } })).status, 403);
  assert.equal((await chamar(n, '/admin/pdf/apagar', admin, { metodo: 'POST', corpo: { id: p.id } })).status, 200);
  const restam = () => Object.keys(n.docs).filter(k => k.startsWith('pdfs_')); assert.equal(restam().length, 0, 'apaga a ficha e todos os pedaços'); assert.equal((await abrir(admin, p.id, 0)).status, 404);
  for (let i = 0; i < 5; i++) assert.equal((await mandar(a, {})).status, 200); assert.equal((await mandar(a, {})).status, 429, 'no máximo 5 por dia'); assert.equal((await mandar(b, {})).status, 200, 'o limite é por pessoa');
  assert.equal(await limparPdfs(env, n.f), 0, 'novo não é apagado'); assert.equal(await limparPdfs(env, n.f, Date.now() + 29 * DIA), 0);
  assert.equal(await limparPdfs(env, n.f, Date.now() + 31 * DIA), 5); assert.equal(await limparPdfs(env, n.f, Date.now() + 31 * DIA), 1); assert.equal(restam().length, 0, 'depois de 30 dias some tudo');
  await mandar(b, { partes: 3 }); assert.equal(await limparPdfs(env, n.f, Date.now() + 2 * DIA), 1, 'envio pela metade some em 1 dia'); assert.equal(restam().length, 0);
  await mandar(a, {}); await mandar(b, {}); assert.equal((await chamar(n, '/conta/excluir', a, { metodo: 'POST', corpo: { confirmar: 'EXCLUIR' } })).status, 200);
  assert.equal(restam().length, 2, 'excluir a conta apaga os PDFs dela e não mexe nos dos outros'); assert.equal((await lista())[0].email, 'vizinho@x.com'); }
console.log('pdf para o suporte ok');

// 18) mais de 300 contas: o Firestore entrega em páginas e o painel precisa ver todas
{ const n = nuvem(); const admin = await entrar(n, '900000000095', 'dono@exemplo.com', 'c1'.repeat(32));
  for (let i = 0; i < 700; i++) n.docs['contas_google/1' + String(i).padStart(11, '0')] = { uid: campo('1' + String(i).padStart(11, '0')), email: campo('p' + i + '@x.com') };
  const base = n.f; let pedidos = 0;
  n.f = async (url, op) => { const r = await base(url, op), u = String(url); if (!u.includes('/documents/') || !u.includes('pageSize=')) return r; const q = new URL(u).searchParams, t = (await r.json()).documents, i = Number(q.get('pageToken') || 0), m = Math.min(300, Number(q.get('pageSize'))); if (u.includes('/contas_google')) pedidos++; return { ok: true, status: 200, json: async () => ({ documents: t.slice(i, i + m), ...(i + m < t.length ? { nextPageToken: String(i + m) } : {}) }) }; };
  const j = await (await chamar(n, '/admin/resumo', admin)).json(); assert.equal(j.pessoas.length, 701, 'ninguém some do painel'); assert.equal(j.total.contas, 701); assert.equal(pedidos, 3); }
console.log('mais de 300 contas ok');
