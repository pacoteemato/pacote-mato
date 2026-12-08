'use strict';
// Gera pacotes-teste/catalogo.json com URLs RELATIVAS (funciona com qualquer IP) para todos os pacotes (.rgeo2, .rgraph, .rtiles) da pasta.
// Uso: node scripts/preparar-catalogo-teste.cjs <pasta>. Só para teste na sua rede; nada é enviado para fora.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), M = require('../js/maps/radian-maps.js');
const dir = path.resolve(process.argv[2] || '.'), BBOX = [-24.0, -46.9, -23.3, -46.3];
const NOMES = { rgeo2: 'SP endereços (teste)', rtiles: 'SP mapa visual offline (teste)', rgraph: 'SP malha viária (teste)' };
(async () => { const regioes = [];
  for (const arq of fs.readdirSync(dir).sort()) { const ext = Object.keys(NOMES).find(e => arq.endsWith('.' + e)); if (!ext) continue;
    const d = fs.readFileSync(path.join(dir, arq)), id = arq.replace(/\.[^.]+(\.gz)?$/, '').replace(/[^a-z0-9-]/gi, '-').toLowerCase() + '-' + ext.replace('.', '');
    regioes.push(await M.manifesto({ id, nome: NOMES[ext], uf: 'SP', versao: '1', bbox: BBOX, arquivo: arq, url: './' + arq, dados: new Uint8Array(d.buffer, d.byteOffset, d.length), bloco: 1048576, sha256: async u => crypto.createHash('sha256').update(u).digest('hex') })); console.log('  + ' + arq + ' (' + (d.length / 1048576).toFixed(1) + ' MB)'); }
  if (!regioes.length) { console.error('Nenhum pacote encontrado em ' + dir); process.exit(1); }
  fs.writeFileSync(path.join(dir, 'catalogo.json'), JSON.stringify({ versao: new Date().toISOString().slice(0, 10), regioes })); console.log('catalogo.json gerado com ' + regioes.length + ' pacote(s).'); })();
