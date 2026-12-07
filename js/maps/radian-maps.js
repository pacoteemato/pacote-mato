/* Radian Maps — gerenciador de mapas regionais offline (lógica pura; sem rede/disco próprios).
 * O app injeta: `rede.buscar(url, {inicio, fim})` → Uint8Array (HTTP Range) e `armazem` (get/put/del/lista) — no PWA: fetch + OPFS/IndexedDB;
 * no Android: HTTP + arquivos internos. Assim a mesma lógica é testada aqui e reaproveitada no APK.
 * Funções: catálogo por estado/região, tamanho ANTES de baixar, progresso, pausar/retomar (por blocos de tamanho fixo),
 * verificação de integridade por bloco (sha-256), atualização INCREMENTAL (só blocos que mudaram), exclusão, uso offline.
 * Manifesto da região (gerado por scripts/gerar-manifesto-mapas.cjs):
 *   { id, nome, uf, versao, bbox:[s,w,n,e], arquivo, url, bytes, bloco, hashes:[sha256 hex por bloco], licenca }
 * Dados de mapa © contribuidores do OpenStreetMap (ODbL) — atribuição obrigatória na tela de mapas. */
(function (raiz, fab) { if (typeof module === 'object' && module.exports) module.exports = fab(); else raiz.RadianMaps = fab(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const fmtBytes = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  /** Catálogo: { versao, regioes:[manifesto...] }. Filtra por UF e calcula o que falta baixar. */
  function criar({ rede, armazem, sha256, catalogoUrl, aoMudar }) {
    const ativos = new Map(); // id → { pausar:boolean }
    const emitir = (id, e) => { try { aoMudar && aoMudar(id, e); } catch (_) {} };
    const chaveEstado = id => 'estado:' + id, chaveBloco = (id, i) => 'bloco:' + id + ':' + i;

    async function catalogo() { const bytes = await rede.buscar(catalogoUrl, {}); return JSON.parse(new TextDecoder().decode(bytes)); }
    async function estado(id) { return (await armazem.get(chaveEstado(id))) || null; }
    async function instalados() { const ids = await armazem.lista('estado:'); const r = []; for (const k of ids) { const e = await armazem.get(k); if (e) r.push(e); } return r; }

    /** Quanto será baixado (bytes) para instalar/atualizar `regiao`: só blocos ausentes ou com hash diferente. */
    async function plano(regiao) {
      const e = await estado(regiao.id), n = regiao.hashes.length; let baixar = 0, blocos = [];
      for (let i = 0; i < n; i++) { const tem = e && e.hashes && e.hashes[i] === regiao.hashes[i] && e.ok && e.ok[i]; if (!tem) { blocos.push(i); baixar += tamanhoBloco(regiao, i); } }
      return { blocos, bytesABaixar: baixar, bytesTotal: regiao.bytes, texto: fmtBytes(baixar) + ' a baixar (de ' + fmtBytes(regiao.bytes) + ')', atualizacao: !!e, versaoInstalada: e && e.versao };
    }
    function tamanhoBloco(r, i) { return i < r.hashes.length - 1 ? r.bloco : r.bytes - r.bloco * (r.hashes.length - 1); }

    /** Baixa/atualiza. Retoma de onde parou; pode ser pausada com pausar(id). Cada bloco é verificado antes de ser gravado. */
    async function baixar(regiao, opc) {
      const o = opc || {}; if (ativos.has(regiao.id)) throw new Error('download_ja_em_andamento'); const ctl = { pausar: false }; ativos.set(regiao.id, ctl);
      let e = (await estado(regiao.id)) || { id: regiao.id, nome: regiao.nome, ok: [], hashes: [] };
      // versão nova: invalida só os blocos cujo hash mudou (atualização incremental)
      const novoOk = [], n = regiao.hashes.length; for (let i = 0; i < n; i++) novoOk[i] = !!(e.ok[i] && e.hashes[i] === regiao.hashes[i]);
      e = { ...e, ok: novoOk, hashes: regiao.hashes.slice(), versaoAlvo: regiao.versao, bytes: regiao.bytes, bloco: regiao.bloco, arquivo: regiao.arquivo, bbox: regiao.bbox, url: regiao.url, completo: false };
      await armazem.put(chaveEstado(regiao.id), e);
      const faltam = []; for (let i = 0; i < n; i++) if (!e.ok[i]) faltam.push(i); let feitos = n - faltam.length, baixados = 0; const total = plano_bytes(regiao, faltam);
      try {
        for (const i of faltam) {
          if (ctl.pausar) { emitir(regiao.id, { tipo: 'pausado', progresso: feitos / n }); return { pausado: true, progresso: feitos / n }; }
          let ok = false, tent = 0;
          while (!ok) {
            const ini = i * regiao.bloco, fim = ini + tamanhoBloco(regiao, i) - 1; let dados;
            try { dados = await rede.buscar(regiao.url, { inicio: ini, fim }); } catch (err) { if (++tent >= (o.tentativas || 3)) { emitir(regiao.id, { tipo: 'erro', erro: String(err.message || err) }); return { erro: 'rede', progresso: feitos / n }; } continue; }
            if ((await sha256(dados)) !== regiao.hashes[i]) { if (++tent >= (o.tentativas || 3)) { emitir(regiao.id, { tipo: 'erro', erro: 'integridade' }); return { erro: 'integridade', bloco: i, progresso: feitos / n }; } continue; }
            await armazem.put(chaveBloco(regiao.id, i), dados); e.ok[i] = true; ok = true;
          }
          await armazem.put(chaveEstado(regiao.id), e); feitos++; baixados += tamanhoBloco(regiao, i);
          emitir(regiao.id, { tipo: 'progresso', progresso: feitos / n, bytesBaixados: baixados, bytesTotalDownload: total });
        }
        e.completo = true; e.versao = regiao.versao; e.versaoAlvo = null; e.instaladoEm = Date.now(); await armazem.put(chaveEstado(regiao.id), e);
        // blocos além do novo tamanho (região diminuiu) são removidos
        for (const k of await armazem.lista('bloco:' + regiao.id + ':')) { const idx = +k.split(':').pop(); if (idx >= n) await armazem.del(k); }
        emitir(regiao.id, { tipo: 'concluido', versao: regiao.versao }); return { ok: true, bytesBaixados: baixados };
      } finally { ativos.delete(regiao.id); }
    }
    const plano_bytes = (r, idx) => idx.reduce((s, i) => s + tamanhoBloco(r, i), 0);
    function pausar(id) { const c = ativos.get(id); if (c) c.pausar = true; return !!c; }

    async function excluir(id) { for (const k of await armazem.lista('bloco:' + id + ':')) await armazem.del(k); await armazem.del(chaveEstado(id)); emitir(id, { tipo: 'excluido' }); }
    /** Lê o arquivo da região remontado dos blocos (uso offline). Falha se estiver incompleto. */
    async function abrir(id) {
      const e = await estado(id); if (!e || !e.completo) throw new Error('regiao_incompleta'); const partes = [];
      for (let i = 0; i < e.hashes.length; i++) { const b = await armazem.get(chaveBloco(id, i)); if (!b) throw new Error('bloco_ausente_' + i); partes.push(b); }
      const saida = new Uint8Array(e.bytes); let p = 0; for (const b of partes) { saida.set(b, p); p += b.length; } return saida;
    }
    /** Novas versões disponíveis no catálogo para o que está instalado + quanto custa atualizar. */
    async function atualizacoes(cat) { const r = []; for (const e of await instalados()) { const reg = cat.regioes.find(x => x.id === e.id); if (reg && e.completo && reg.versao !== e.versao) r.push({ regiao: reg, ...(await plano(reg)) }); } return r; }
    /** Região que cobre um ponto (para escolher o mapa certo para as paradas importadas). */
    async function regiaoDoPonto(lat, lon) { for (const e of await instalados()) if (e.completo && e.bbox && lat >= e.bbox[0] && lat <= e.bbox[2] && lon >= e.bbox[1] && lon <= e.bbox[3]) return e.id; return null; }
    async function espacoUsado() { return (await instalados()).filter(e => e.completo).reduce((s, e) => s + e.bytes, 0); }
    return { catalogo, plano, baixar, pausar, excluir, abrir, instalados, estado, atualizacoes, regiaoDoPonto, espacoUsado };
  }
  /** Constrói o manifesto de uma região a partir dos bytes (usado pelo script de geração). */
  async function manifesto({ id, nome, uf, versao, bbox, arquivo, url, dados, bloco, sha256, licenca }) {
    const b = bloco || 1048576, hashes = []; for (let i = 0; i < dados.length; i += b) hashes.push(await sha256(dados.subarray(i, Math.min(i + b, dados.length))));
    return { id, nome, uf, versao, bbox, arquivo, url, bytes: dados.length, bloco: b, hashes, licenca: licenca || 'ODbL — © contribuidores do OpenStreetMap' };
  }
  return { criar, manifesto, fmtBytes };
});
