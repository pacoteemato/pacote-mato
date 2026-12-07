'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto'), M = require('../js/maps/radian-maps.js');
const sha256 = async u => crypto.createHash('sha256').update(u).digest('hex');
const gera = (n, sem) => { const b = new Uint8Array(n); let s = sem; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; b[i] = s & 255; } return b; };
function ambiente() {
  const arquivos = new Map(), mem = new Map(); let pedidos = [], falhasRestantes = 0, corromper = null;
  const rede = { buscar: async (url, { inicio, fim }) => { await new Promise(r => setTimeout(r, 2)); if (falhasRestantes > 0) { falhasRestantes--; throw new Error('sem rede'); } pedidos.push([url, inicio, fim]); const a = arquivos.get(url); if (!a) throw new Error('404');
    if (inicio === undefined) return a; const d = a.slice(inicio, fim + 1); if (corromper === inicio) { corromper = null; d[0] ^= 1; } return d; } };
  const armazem = { get: async k => mem.get(k), put: async (k, v) => { mem.set(k, v instanceof Uint8Array ? v.slice() : JSON.parse(JSON.stringify(v))); }, del: async k => { mem.delete(k); }, lista: async p => [...mem.keys()].filter(k => k.startsWith(p)) };
  return { arquivos, mem, rede, armazem, pedidos: () => pedidos, zerar: () => (pedidos = []), falhar: n => (falhasRestantes = n), corromperBloco: i => (corromper = i) };
}
(async () => {
  const BLOCO = 1000, v1 = gera(10500, 7); const A = ambiente(); A.arquivos.set('https://x/sp.bin', v1);
  const man = (dados, versao) => M.manifesto({ id: 'br-sp', nome: 'São Paulo', uf: 'SP', versao, bbox: [-25.4, -53.2, -19.7, -44.1], arquivo: 'sp.bin', url: 'https://x/sp.bin', dados, bloco: BLOCO, sha256 });
  let r1 = await man(v1, '2026-12-01'); assert.equal(r1.hashes.length, 11);
  const eventos = []; const ger = M.criar({ rede: A.rede, armazem: A.armazem, sha256, aoMudar: (id, e) => eventos.push(e) });
  // tamanho antes de baixar
  let p = await ger.plano(r1); assert.equal(p.bytesABaixar, 10500); assert.ok(/KB|MB/.test(p.texto));
  // pausar e retomar: pausa após 4 blocos
  ger.baixar(r1).catch(() => {}); await new Promise(r => setTimeout(r, 7)); ger.pausar('br-sp');
  await new Promise(r => setTimeout(r, 30)); let e = await ger.estado('br-sp'); const feitos = e.ok.filter(Boolean).length; assert.ok(feitos < 11, 'pausou antes de terminar (' + feitos + ')');
  A.zerar(); const ret = await ger.baixar(r1); assert.ok(ret.ok); assert.equal(A.pedidos().length, 11 - feitos, 'retomada baixa só o que faltava');
  assert.deepEqual(Buffer.from(await ger.abrir('br-sp')), Buffer.from(v1), 'arquivo remontado idêntico (offline, sem rede)');
  // sem internet depois de instalado
  A.falhar(999); assert.equal((await ger.abrir('br-sp')).length, 10500); A.falhar(0);
  // atualização incremental: muda 1 bloco (e cresce) → baixa só ele(s)
  const v2 = Uint8Array.from(v1); for (let i = 3000; i < 3100; i++) v2[i] ^= 0xff; const v2g = new Uint8Array(11200); v2g.set(v2); v2g.set(gera(700, 99), 10500); A.arquivos.set('https://x/sp.bin', v2g);
  const r2 = await man(v2g, '2026-12-08'); const at = await ger.atualizacoes({ regioes: [r2] }); assert.equal(at.length, 1);
  assert.equal(at[0].blocos.length, 3, 'bloco 3 alterado + último bloco ampliado + novo bloco'); assert.ok(at[0].bytesABaixar < 11200 * 0.35, 'incremental baixa ' + at[0].bytesABaixar + ' de 11200');
  A.zerar(); await ger.baixar(r2); assert.equal(A.pedidos().length, 3); assert.deepEqual(Buffer.from(await ger.abrir('br-sp')), Buffer.from(v2g));
  // integridade: bloco corrompido na rede é detectado e rebaixado
  const B = ambiente(); B.arquivos.set('https://x/sp.bin', v1); const g2 = M.criar({ rede: B.rede, armazem: B.armazem, sha256 }); B.corromperBloco(2000); const rr = await g2.baixar(r1); assert.ok(rr.ok); assert.deepEqual(Buffer.from(await g2.abrir('br-sp')), Buffer.from(v1));
  // falha de rede persistente → erro limpo, retoma depois
  const C = ambiente(); C.arquivos.set('https://x/sp.bin', v1); const g3 = M.criar({ rede: C.rede, armazem: C.armazem, sha256 }); C.falhar(50); const f = await g3.baixar(r1); assert.equal(f.erro, 'rede'); await assert.rejects(g3.abrir('br-sp'), /incompleta/); C.falhar(0); assert.ok((await g3.baixar(r1)).ok);
  // duplo download simultâneo recusado; região do ponto; espaço; exclusão libera tudo
  assert.equal(await ger.regiaoDoPonto(-23.56, -46.69), 'br-sp'); assert.equal(await ger.regiaoDoPonto(-30, -51), null); assert.equal(await ger.espacoUsado(), 11200);
  await ger.excluir('br-sp'); assert.equal((await A.armazem.lista('')).length, 0, 'nada sobra após excluir'); assert.equal(await ger.espacoUsado(), 0);
  console.log('PASSOU: radian-maps (tamanho prévio, pausa/retomada, offline, atualização incremental 3/12 blocos, integridade, falha de rede, exclusão).');
})().catch(e => { console.error(e); process.exit(1); });
