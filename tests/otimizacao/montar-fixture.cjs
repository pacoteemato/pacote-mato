'use strict';
// Gera o recorte de ruas (.rgraph.gz) a partir de um JSON do Overpass baixado por scripts/baixar-osm-recorte.cjs.
// Uso: node tests/otimizacao/montar-fixture.cjs <entrada.json> <id>   Dados © contribuidores do OpenStreetMap (ODbL).
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), E = require('../../js/engine/radian-engine.js');
const [arq, id] = process.argv.slice(2), osm = JSON.parse(fs.readFileSync(arq, 'utf8'));
const g = E.construirGrafo(osm), bytes = E.serializarGrafo(g);
fs.mkdirSync(path.join(__dirname, 'dados'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dados', id + '.rgraph.gz'), zlib.gzipSync(Buffer.from(bytes), { level: 9 }));
console.log(id, 'nós', g.lat.length, 'arestas', g.eDe.length, 'rgraph', Math.round(bytes.length / 1024), 'kB');
