'use strict';
// NDJSON (de extrair-pbf.cjs) → pacote binário da malha viária (.rgraph + .rgraph.gz) para o Radian Engine abrir sem reprocessar o OSM.
// Uso: node --max-old-space-size=8192 scripts/construir-pacote-malha.cjs <entrada.ndjson> <saida.rgraph>
const fs = require('node:fs'), zlib = require('node:zlib'), E = require('../js/engine/radian-engine.js');
const [arq, saida] = process.argv.slice(2); if (!arq || !saida) { console.error('uso: <ndjson> <saida.rgraph>'); process.exit(1); }
let t = Date.now(); const elements = [];
// lê o NDJSON em blocos (um estado grande passa de 1 GB e estoura o limite de texto do Node se for lido de uma vez)
{ const fd = fs.openSync(arq, 'r'), bloco = Buffer.allocUnsafe(64 << 20); let sobra = Buffer.alloc(0), n;
  while ((n = fs.readSync(fd, bloco, 0, bloco.length, null)) > 0) { let dados = Buffer.concat([sobra, bloco.subarray(0, n)]), ini = 0, i; while ((i = dados.indexOf(10, ini)) >= 0) { if (i > ini) elements.push(JSON.parse(dados.toString('utf8', ini, i))); ini = i + 1; } sobra = Buffer.from(dados.subarray(ini)); }
  if (sobra.length) { const l = sobra.toString('utf8').trim(); if (l) elements.push(JSON.parse(l)); } fs.closeSync(fd); }
const g = E.construirGrafo({ elements }), bin = E.serializarGrafo(g); fs.writeFileSync(saida, bin); fs.writeFileSync(saida + '.gz', zlib.gzipSync(bin, { level: 9 }));
console.log(`${arq}: ${g.lat.length} nós, ${g.eDe.length} arestas → ${(bin.length / 1048576).toFixed(1)} MB (gz ${(fs.statSync(saida + '.gz').size / 1048576).toFixed(1)} MB) em ${((Date.now() - t) / 1000).toFixed(0)} s`);
