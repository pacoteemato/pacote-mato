// Mede cada etapa da importação de planilha (10/100/500 entregas) com o código REAL do app, no Node.
// Etapas: gerar/ler xlsx · interpretar linhas · (sem coordenadas) geocodificar local · (com coordenadas) checagem rápida via Worker · otimizar.
// Uso: node tests/bench/importacao-etapas.bench.cjs [malha.rgraph] [geo.rgeo2]   (os pacotes são opcionais)
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), raiz = path.join(__dirname, '..', '..');
const XLSX = require(path.join(raiz, 'android-teste/vendor-cache/xlsx.full.min.js'));
const [, , malha, geoPkg] = process.argv, LATENCIA = +(process.env.LATENCIA_WORKER_MS || 0), STATUS = +(process.env.STATUS_WORKER || 200);
const ctx = { console, setTimeout, clearTimeout, AbortController, Date, Promise, TextDecoder, TextEncoder, Uint8Array, DecompressionStream: global.DecompressionStream, Blob, Response, performance, XLSX, fetch: null, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
ctx.window = ctx; ctx.PEMATO_MAP_CONFIG = { geocodingEndpoint: 'https://worker.exemplo.workers.dev/geocode', geocodingRequestTimeoutMs: 12000 };
let chamadas = 0; ctx.fetch = async (u, o) => { chamadas++; if (LATENCIA) await new Promise(r => setTimeout(r, LATENCIA)); const q = JSON.parse(o.body).address; const h = [...q].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return { ok: STATUS === 200, status: STATUS, json: async () => ({ ok: true, results: [{ lat: -23.59 + (h % 1000) / 1e5, lon: -46.58 + (h % 777) / 1e5, formatted: q, confidence: 1, rank: { confidence: 1, confidence_street_level: 1 }, result_type: 'building' }] }) }; };
vm.createContext(ctx);
for (const f of ['js/importacao/xlsx.js', 'js/mapa/geocodificacao.js']) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx, { filename: f });
const IMP = ctx.PacoteEMatoImportacaoXLSX, GEO = ctx.PacoteEMatoGeocodificacao;
const base = [['Rua General Bagnuolo, 559, Apartamento 44', 'Quinta da Paineira', -23.5921764, -46.580513], ['R Rio Laranjais, 255', 'Vila Prudente', -23.5948334, -46.5824356], ['Rua Manuel do Couto Reis, 93', 'Jardim Ibitirama', -23.596468, -46.5783005], ['Avenida Doutor Francisco Mesquita, 550, Apto 14 bloco A', 'Jardim Ibitirama', -23.6019039, -46.5728989], ['Praça Brejetuba, 232', 'Quinta da Paineira', -23.5879478, -46.586525], ['Rua Inhamuns, 266, casa', 'Vila Prudente', -23.5820942, -46.5705643]];
function planilha(n, comCoord) { const L = [['AT ID', 'Sequence', 'Stop', 'SPX TN', 'Destination Address', 'Bairro', 'City', 'Zipcode/Postal code', ...(comCoord ? ['Latitude', 'Longitude'] : [])]];
  for (let i = 0; i < n; i++) { const b = base[i % base.length], j = (i / base.length) | 0; L.push(['AT1', '-', '-', 'BR' + String(1e12 + i), b[0].replace(/,\s*(\d+)/, (m, x) => ', ' + (+x + j)), b[1], 'São Paulo', '03152-130', ...(comCoord ? [b[2] + j * 1e-4, b[3] + j * 1e-4] : [])]); }
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(L), 'Sheet1'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); }
const ms = (t) => +(performance.now() - t).toFixed(0);
(async () => { const linhas = [];
  for (const n of [10, 100, 500]) for (const comCoord of [true, false]) {
    const buf = planilha(n, comCoord), file = { name: 'rota.xlsx', size: buf.length, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
    let t = performance.now(); const insp = await IMP.inspecionarArquivo(file); const tLer = ms(t);
    t = performance.now(); const r = await IMP.lerArquivo(file, { inspecao: insp }); const tConv = ms(t);
    chamadas = 0; let tVal = 0, resumo = null;
    if (comCoord) { r.paradas.forEach(p => { if (p.latitude != null) p.fonteCoordenada = p.fonteCoordenada || 'xlsx'; });
      t = performance.now(); const ids = GEO.selecionarCoordenadasParaValidacaoRapida(r.paradas, { maximo: 14 }); resumo = await GEO.validarCoordenadasImportadas(r.paradas, { limiteMetros: 120, somenteXlsx: true, ids, concorrencia: 4, gapMs: 210 }); tVal = ms(t); }
    linhas.push({ paradas: r.paradas.length, coordenadasNaPlanilha: comCoord, leituraXlsxMs: tLer, conversaoMs: tConv, checagemWorkerMs: tVal, chamadasWorker: chamadas, fonte: r.paradas[0] && r.paradas[0].fonteCoordenada }); }
  console.table(linhas); })();
