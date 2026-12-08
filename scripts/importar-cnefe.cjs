'use strict';
// Converte o CSV do CNEFE/IBGE (Censo 2022, um município) no formato compacto .rgeo2 do Radian Geocoder (+ .gz para distribuição).
// Uso: node scripts/importar-cnefe.cjs <municipio.csv> <saida.rgeo.gz>
// Só entram endereços com número (>0) e coordenada válida; nada é inventado. Fonte: IBGE — CNEFE, Censo Demográfico 2022.
// Dado de endereço sem pessoa identificável (apenas logradouro/número/coordenada do endereço) — ver docs sobre LGPD.
// Formato: ver js/geocoder/indice-compacto.js
const fs = require('node:fs'), zlib = require('node:zlib'), readline = require('node:readline');
const [arq, saida, municipioNome] = process.argv.slice(2); // 3º argumento opcional: nome do município (ex.: "São Paulo"); habilita o aviso fora_da_cobertura if (!arq || !saida) { console.error('uso: <csv> <saida.rgeo.gz>'); process.exit(1); }
const ruas = new Map(), bairros = new Map(), R = [], NUM = [], LA = [], LO = [], CEP = [], BA = [];
const id = (m, k) => { let v = m.get(k); if (v === undefined) { v = m.size; m.set(k, v); } return v; };
(async () => {
  const rl = readline.createInterface({ input: fs.createReadStream(arq, { encoding: 'utf8', highWaterMark: 1 << 20 }), crlfDelay: Infinity }); let cab = null, lidas = 0, aceitas = 0, semNum = 0, semCoord = 0; const t0 = Date.now();
  for await (const l of rl) {
    if (!cab) { cab = Object.fromEntries(l.replace(/^\uFEFF/, '').split(';').map((c, i) => [c, i])); continue; } lidas++;
    const c = l.split(';'), num = parseInt(c[cab.NUM_ENDERECO], 10), la = parseFloat(c[cab.LATITUDE]), lo = parseFloat(c[cab.LONGITUDE]);
    if (!(num > 0)) { semNum++; continue; } if (!Number.isFinite(la) || !Number.isFinite(lo) || la > 6 || la < -34 || lo > -34 || lo < -74) { semCoord++; continue; }
    const nome = [c[cab.NOM_TIPO_SEGLOGR], c[cab.NOM_TITULO_SEGLOGR], c[cab.NOM_SEGLOGR]].filter(Boolean).join(' ').trim(); if (!nome) continue;
    R.push(id(ruas, nome)); NUM.push(num); LA.push(Math.round(la * 1e6)); LO.push(Math.round(lo * 1e6)); CEP.push(parseInt(c[cab.CEP], 10) || 0); BA.push(id(bairros, c[cab.DSC_LOCALIDADE] || '')); aceitas++;
  }
  const G = require('../js/geocoder/radian-geocoder.js'), IC = require('../js/geocoder/indice-compacto.js'), n = R.length, nomes = [...ruas.keys()];
  const grupoDe = new Int32Array(nomes.length), grupos = [], porNucleo = new Map(); // logradouros com o mesmo núcleo normalizado (ex.: homônimos de bairros diferentes) ficam no mesmo grupo
  nomes.forEach((nome, k) => { const nm = G.normalizarLogradouro(nome); if (!nm.nucleo) { grupoDe[k] = -1; return; } let g = porNucleo.get(nm.nucleo); if (g === undefined) { g = grupos.length; porNucleo.set(nm.nucleo, g); grupos.push({ nome, nucleo: nm.nucleo, tipo: nm.tipo, pontos: [] }); } grupoDe[k] = g; });
  const ord = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => (grupoDe[R[a]] - grupoDe[R[b]]) || (BA[a] - BA[b]) || (NUM[a] - NUM[b]));
  let aprov = 0; for (const k of ord) { const g = grupoDe[R[k]]; if (g < 0) continue; grupos[g].pontos.push({ b: BA[k], num: NUM[k], la: LA[k], lo: LO[k], cep: CEP[k] }); aprov++; }
  const bin = IC.serializar(grupos, [...bairros.keys()], 'IBGE — CNEFE, Censo Demográfico 2022', municipioNome); fs.writeFileSync(saida, zlib.gzipSync(bin, { level: 9 }));
  fs.writeFileSync(saida.replace(/.gz$/, ''), bin); // versão descompactada (é a que o aparelho usa, sem gunzip na abertura)
  console.log(`lidas ${lidas}, aceitas ${aceitas}, no índice ${aprov}, grupos de ruas ${grupos.length}, bruto ${(bin.length/1048576).toFixed(1)} MB, sem número ${semNum}, sem coordenada ${semCoord}, ruas ${ruas.size}, bairros ${bairros.size}, gz ${(fs.statSync(saida).size / 1048576).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})();
