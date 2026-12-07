'use strict';
// Gera o catálogo de mapas regionais (catalogo.json) a partir de arquivos de região já prontos (.rgeo.gz, grafo, etc.).
// Uso: node scripts/gerar-manifesto-mapas.cjs <saida-catalogo.json> <urlBase> <id|nome|uf|versao|s,w,n,e|arquivo> [...]
// Os arquivos NÃO vão para o Git: são anexados como "assets" de um Release do GitHub (até 2 GiB cada, grátis) e o catálogo aponta para eles.
const fs = require('node:fs'), crypto = require('node:crypto'), path = require('node:path'), M = require('../js/maps/radian-maps.js');
const [saida, base, ...regs] = process.argv.slice(2); if (!saida || !base || !regs.length) { console.error('uso: <saida.json> <urlBase> id|nome|uf|versao|s,w,n,e|arquivo ...'); process.exit(1); }
const sha256 = async u => crypto.createHash('sha256').update(u).digest('hex');
(async () => { const regioes = []; for (const r of regs) { const [id, nome, uf, versao, bb, arquivo] = r.split('|'); const dados = fs.readFileSync(arquivo);
  regioes.push(await M.manifesto({ id, nome, uf, versao, bbox: bb.split(',').map(Number), arquivo: path.basename(arquivo), url: base.replace(/\/$/, '') + '/' + path.basename(arquivo), dados: new Uint8Array(dados.buffer, dados.byteOffset, dados.length), bloco: 1048576, sha256 })); console.log(id, (dados.length / 1048576).toFixed(1) + ' MB', regioes.at(-1).hashes.length + ' blocos'); }
  fs.writeFileSync(saida, JSON.stringify({ versao: new Date().toISOString().slice(0, 10), regioes })); })();
