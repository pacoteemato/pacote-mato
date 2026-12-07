'use strict';
// NDJSON (de extrair-pbf.cjs) → pacote binário da malha viária (.rgraph + .rgraph.gz) para o Radian Engine abrir sem reprocessar o OSM.
// Uso: node --max-old-space-size=8192 scripts/construir-pacote-malha.cjs <entrada.ndjson> <saida.rgraph>
const fs = require('node:fs'), zlib = require('node:zlib'), E = require('../js/engine/radian-engine.js');
const [arq, saida] = process.argv.slice(2); if (!arq || !saida) { console.error('uso: <ndjson> <saida.rgraph>'); process.exit(1); }
let t = Date.now(); const elements = []; for (const l of fs.readFileSync(arq, 'utf8').split('\n')) if (l) elements.push(JSON.parse(l));
const g = E.construirGrafo({ elements }), bin = E.serializarGrafo(g); fs.writeFileSync(saida, bin); fs.writeFileSync(saida + '.gz', zlib.gzipSync(bin, { level: 9 }));
console.log(`${arq}: ${g.lat.length} nós, ${g.eDe.length} arestas → ${(bin.length / 1048576).toFixed(1)} MB (gz ${(fs.statSync(saida + '.gz').size / 1048576).toFixed(1)} MB) em ${((Date.now() - t) / 1000).toFixed(0)} s`);
