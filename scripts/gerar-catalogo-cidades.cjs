'use strict';
// Catálogo das cidades para o app baixar ("Baixar a minha cidade"): 3 arquivos por cidade (ruas .rgraph, mapa .rtiles, endereços .rgeo2).
// Uso: node scripts/gerar-catalogo-cidades.cjs <pasta-com-os-arquivos> <scripts/ci/cidades.txt>   → grava <pasta>/catalogo.json (URLs relativas).
// Dados © contribuidores do OpenStreetMap (ODbL). Só dados do OSM: a base do IBGE NÃO entra (licença não confirmada).
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), M = require('../js/maps/radian-maps.js');
const [dir, lista] = process.argv.slice(2); if (!dir || !lista) { console.error('uso: <pasta> <cidades.txt>'); process.exit(1); }
const UF = { poa: 'RS', floripa: 'SC', curitiba: 'PR', vitoria: 'ES', sp: 'SP', rj: 'RJ', bh: 'MG', salvador: 'BA', fortaleza: 'CE', saoluis: 'MA', maceio: 'AL', natal: 'RN', joaopessoa: 'PB', teresina: 'PI', aracaju: 'SE', recife: 'PE', manaus: 'AM', belem: 'PA', portovelho: 'RO', macapa: 'AP', riobranco: 'AC', boavista: 'RR', palmas: 'TO', brasilia: 'DF', goiania: 'GO', campogrande: 'MS', cuiaba: 'MT' };
const TIPO = { rgraph: 'ruas e rotas', rtiles: 'mapa', rgeo2: 'endereços' };
const sha256 = async u => crypto.createHash('sha256').update(u).digest('hex'), versao = new Date().toISOString().slice(0, 10);
(async () => { const regioes = [];
  for (const linha of fs.readFileSync(lista, 'utf8').split(/\r?\n/)) { const [, id, nome, bb, , , ufLinha] = linha.split('|'); if (!id) continue; const [s, w, n, e] = bb.trim().split(/\s+/).map(Number);
    for (const ext of Object.keys(TIPO)) { const arq = id + '.' + ext, f = path.join(dir, arq); if (!fs.existsSync(f)) { console.log('  falta ' + arq); continue; } const d = fs.readFileSync(f);
      const m = await M.manifesto({ id: id + '-' + ext, nome: nome + ' — ' + TIPO[ext], uf: UF[id] || ufLinha || '', versao, bbox: [s, w, n, e], arquivo: arq, url: './' + arq, dados: new Uint8Array(d.buffer, d.byteOffset, d.length), bloco: 1048576, sha256 });
      m.cidade = id; m.cidadeNome = nome; m.tipo = ext; regioes.push(m); } }
  fs.writeFileSync(path.join(dir, 'catalogo.json'), JSON.stringify({ versao, atribuicao: '© contribuidores do OpenStreetMap (ODbL)', regioes }));
  console.log('catalogo.json: ' + regioes.length + ' arquivos de ' + new Set(regioes.map(r => r.cidade)).size + ' cidades'); })();
