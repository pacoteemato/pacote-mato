// Garantias da versão da loja 2.0.28 (backup, contas, assinatura, Voltar, localização, entrada). Dados inventados.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const so = ler('android-teste/radian-teste/so-bipagem.js'), app = ler('js/app.js');
const pega = (s, ini) => { const i = s.indexOf(ini); assert(i >= 0, 'não achei ' + ini); let n = 0, j = s.indexOf('{', i); for (; j < s.length; j++) { if (s[j] === '{') n++; else if (s[j] === '}' && !--n) break; } return s.slice(i, j + 1); };

(async () => {
  // ---- backup: nunca apaga a cópia boa
  const monta = o => {
    const ls = new Map(Object.entries(o.ls || {})), puts = [], juntou = [];
    const c = { LS: { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) }, sessao: () => 's', contaId: () => 'ANA', aviso() {}, desenharBackup() {}, $: () => null,
      compactar: async t => t, descompactar: async t => t, b64: t => t, deB64: t => t, CompressionStream: 1, console, JSON, Number, String, Error,
      api: async (r, x) => { if (x === undefined || !x) { if (o.semInternet) throw new Error('rede'); return o.nuvem || { existe: false }; } puts.push(x); return { em: 999 }; } };
    let local = o.local;
    c.global = { importarHistoricoRadian: async d => { juntou.push(d); local = { historico: [...local.historico, ...d.historico], guardadas: [] }; return { rotas: d.historico.length }; }, exportarHistoricoRadian: async () => local };
    vm.createContext(c); vm.runInContext('let fazendoBackup=false;' + pega(so, 'async function fazerBackup(') + ';this.f=fazerBackup;', c);
    return { roda: s => c.f(s), puts, juntou, ls };
  };
  const vazio = { historico: [], guardadas: [] }, nuvem = { existe: true, em: 5, dados: JSON.stringify({ historico: ['r1', 'r2'] }) };
  let t = monta({ local: vazio, nuvem }); await t.roda(true); assert.equal(t.juntou.length, 1); assert.equal(t.puts.length, 1); assert(JSON.stringify(t.puts[0]).includes('r1'), 'celular novo deve manter as rotas da nuvem');
  t = monta({ local: vazio }); await t.roda(true); assert.equal(t.puts.length, 0, 'não envia vazio');
  t = monta({ local: { historico: ['x'], guardadas: [] }, nuvem, semInternet: true }); await t.roda(true); assert.equal(t.puts.length, 0, 'sem ver a nuvem, não grava');
  t = monta({ local: { historico: ['x'], guardadas: [], incompleto: true } }); await t.roda(true); assert.equal(t.puts.length, 0, 'leitura incompleta não vira backup');
  t = monta({ local: { historico: ['x'], guardadas: [] }, ls: { so_backup_off: '1' } }); await t.roda(true); assert.equal(t.puts.length, 0); await t.roda(false); assert.equal(t.puts.length, 1); assert(!t.ls.has('so_backup_off'));
  console.log('ok backup');

  // ---- acesso: folga de 48 h só para quem paga
  const acesso = (a) => vm.runInNewContext(pega(so, 'const acessoValido') .includes('{') ? '(' + pega(so, 'const acessoValido').replace(/^const acessoValido\s*=\s*/, '') + ')()' : '', { lerAcesso: () => a, Date, sessao: () => 's', LS: { getItem: () => JSON.stringify(a) }, JSON });
  const h = 3600000, ag = Date.now();
  if (/const acessoValido/.test(so)) {
    assert.equal(acesso({ ativo: true, pago: true, expiraEm: ag - 24 * h, em: ag }), true); assert.equal(acesso({ ativo: true, pago: true, expiraEm: ag - 49 * h, em: ag }), false);
    assert.equal(acesso({ ativo: true, expiraEm: ag - h, em: ag }), false); assert.equal(acesso({ ativo: false, pago: true, expiraEm: ag + h, em: ag }), false);
  } else assert(/a\.pago \? 48 \* 3600000 : 0/.test(so));
  assert(/codigoPlay\) === 7/.test(so) && so.includes('soJaAssinei'));
  console.log('ok assinatura');

  // ---- contas separadas, Voltar, entrada
  assert(app.includes('async function trocarContaRadian') && so.includes('global.trocarContaRadian(dono, eu)') && so.includes('apagarRotasDaContaRadian(contaId())'));
  const kt = ler('android-teste/app/src/main/java/com/pacoteemato/app/MainActivity.kt'); assert(kt.includes('window.radianVoltar') && kt.includes('fun fecharRadian()') && so.includes('global.radianVoltar = function'));
  assert(so.includes('Depois, R$ 9,99 por mês, só se você assinar.') && so.includes('Ajuda pelo WhatsApp'));
  // ---- a loja não pede localização e só usa HTTPS
  const m = ler('android-teste/app/src/release/AndroidManifest.xml'); for (const p of ['COARSE', 'FINE']) assert(new RegExp('ACCESS_' + p + '_LOCATION" tools:node="remove"').test(m)); assert(m.includes('usesCleartextTraffic="false"'));
  assert(ler('politica-privacidade.html').includes('não pede nem usa a sua localização'));
  console.log('ok contas, voltar, entrada, localização');
})().catch(e => { console.error('FALHOU', e.message); process.exit(1); });
