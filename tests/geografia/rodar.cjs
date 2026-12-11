'use strict';
// Evidência geográfica: roda o motor de rotas, o pacote offline, o buscador offline e o conferidor de endereços do app
// sobre recortes REAIS do OpenStreetMap de várias regiões (tests/geografia/dados). Não usa internet.
// NÃO testa o servidor online (Geoapify): chamá-lo gastaria os créditos de produção.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), vm = require('node:vm');
const raiz = path.resolve(__dirname, '../..');
const E = require(raiz + '/js/engine/radian-engine.js'), M = require(raiz + '/js/engine/manobras.js'), GC = require(raiz + '/js/geocoder/radian-geocoder.js');
const window = {}; vm.runInNewContext(fs.readFileSync(raiz + '/js/mapa/geocodificacao.js', 'utf8'), { window, console, setTimeout, clearTimeout });
const App = window.PacoteEMatoGeocodificacao;
const LOCAIS = require('./locais.json');
const NUMERO_ANTES = new Set(['US', 'CA', 'GB', 'FR', 'IN', 'KE', 'ZA', 'AU', 'NZ', 'IE']);
const dist = (a, b) => GC.dist(a, b);

// pares de nós em que se pode andar, calculados direto dos dados (conferência independente do motor)
function sentidosPermitidos(vias, pos) {
  const ok = new Set(), k = id => pos.get(id)[0].toFixed(6) + ',' + pos.get(id)[1].toFixed(6);
  for (const [, t, nos] of vias) {
    const o = String(t.oneway || '').toLowerCase();
    const s = (o === '-1' || o === 'reverse') ? -1 : (o === 'yes' || o === 'true' || o === '1') ? 1 : ((t.junction === 'roundabout' || t.highway === 'motorway' || t.highway === 'motorway_link') && o !== 'no') ? 1 : 0;
    for (let i = 1; i < nos.length; i++) { if (!pos.has(nos[i - 1]) || !pos.has(nos[i])) continue; const a = k(nos[i - 1]), b = k(nos[i]); if (s >= 0) ok.add(a + '>' + b); if (s <= 0) ok.add(b + '>' + a); }
  }
  return ok;
}

function avaliar(l) {
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'dados', l.id + '.json.gz'))));
  const pos = new Map(d.nos.map(([id, a, o]) => [id, [a, o]]));
  const osm = { elements: [...d.nos.map(([id, lat, lon]) => ({ type: 'node', id, lat, lon })), ...d.vias.map(([id, tags, nodes]) => ({ type: 'way', id, tags, nodes })), ...d.restr.map(([id, tags, m]) => ({ type: 'relation', id, tags: Object.assign({ type: 'restriction' }, tags), members: m.map(([type, ref, role]) => ({ type, ref, role })) }))] };
  const falhas = [];
  // pacote offline: monta, grava em bytes e reabre, como no aparelho
  const bytes = E.serializarGrafo(E.construirGrafo(osm)), motor = E.criarMotorDeGrafo(E.abrirGrafo(bytes)), direto = E.criarMotor(osm);
  const meio = l.meio || 0.006, pontos = [], vistos = new Set();
  for (const fy of [-0.6, 0, 0.6]) for (const fx of [-0.6, 0, 0.6]) { const s = motor.snap(l.lat + fy * meio, l.lon + fx * meio); if (s && !vistos.has(s.no)) { vistos.add(s.no); pontos.push({ lat: l.lat + fy * meio, lon: l.lon + fx * meio }); } }
  if (pontos.length < 2) falhas.push('menos de 2 pontos sobre ruas'); // área rural tem poucas ruas na grade de 9 pontos
  const mx = motor.matriz(pontos); let pares = 0, alcancados = 0;
  for (let i = 0; i < mx.n; i++) for (let j = 0; j < mx.n; j++) if (i !== j) { pares++; if (Number.isFinite(mx.tempo[i * mx.n + j])) alcancados++; }
  const permitidos = sentidosPermitidos(d.vias, pos); let rotas = 0, metros = 0, contramao = 0, manobras = 0, maior = null;
  const t0 = Date.now();
  for (let i = 0; i + 1 < pontos.length; i++) {
    const a = pontos[i], b = pontos[i + 1], r = motor.rota(a.lat, a.lon, b.lat, b.lon); if (!r) continue;
    rotas++; metros += r.metros; if (!maior || r.metros > maior.metros) maior = r;
    const r2 = direto.rota(a.lat, a.lon, b.lat, b.lon); if (!r2 || Math.abs(r2.metros - r.metros) > 1) falhas.push('pacote offline difere do motor direto');
    for (let k = 1; k < r.pontos.length; k++) { const x = r.pontos[k - 1], y = r.pontos[k]; if (!permitidos.has(x[1].toFixed(6) + ',' + x[0].toFixed(6) + '>' + y[1].toFixed(6) + ',' + y[0].toFixed(6))) contramao++; }
    const pa = r.pontos[0], pb = r.pontos[r.pontos.length - 1]; if (r.metros < dist({ lat: pa[1], lon: pa[0] }, { lat: pb[1], lon: pb[0] }) * 0.99) falhas.push('rota menor que a linha reta');
    manobras += M.gerar(r).length;
  }
  const msRota = rotas ? Math.round((Date.now() - t0) / rotas) : 0;
  if (!rotas) falhas.push('nenhuma rota calculada');
  if (contramao) falhas.push(contramao + ' trechos na contramão');

  // buscador offline com endereços reais do recorte
  const ends = d.end.map(([rua, num, lat, lon]) => ({ rua, texto: num, numero: /^\d{1,5}$/.test(num) ? +num : null, lat, lon }));
  const comNumero = ends.filter(e => e.numero != null), indice = comNumero.length ? GC.criarIndice(comNumero, l.loc) : null;
  const amostra = comNumero.filter((_, i) => i % Math.max(1, Math.floor(comNumero.length / 40)) === 0).slice(0, 40);
  let certos = 0, errados = 0, confirmar = 0;
  for (const e of amostra) {
    const linha = NUMERO_ANTES.has(l.pais) ? e.numero + ' ' + e.rua : e.rua + ', ' + e.numero, r = GC.geocodificar(indice, linha, { localidade: l.loc });
    if (!r.ok) confirmar++; else if (dist(r, e) <= 120) certos++; else errados++;
  }

  // conferidor do app (resposta do servidor simulada com nomes de rua reais do recorte)
  const nomes = [...new Set(d.vias.map(v => v[1].name).filter(Boolean))].slice(0, 120);
  const status = (pedida, devolvida) => App.avaliarResultados({ enderecoConsulta: pedida + ' 12', numero: '12', cidade: '' }, { results: [{ lat: l.lat, lon: l.lon, housenumber: '12', street: devolvida, result_type: 'building', rank: { confidence: 1 } }] }).status;
  const mesma = nomes.filter(n => status(n, n) === 'ok').length;
  let trocadas = 0, tentativas = 0; for (let i = 0; i + 7 < nomes.length; i += 3) { tentativas++; if (status(nomes[i], nomes[i + 7]) === 'ok') trocadas++; }

  const outroAlfabeto = nomes.filter(n => /[^\u0000-ɏḀ-ỿ -⁯]/.test(n)).length;
  const tags = d.vias.map(v => v[1]);
  return { ...l, falhas, vias: d.vias.length, kbPacote: Math.round(bytes.length / 1024), restricoes: motor.stats.restricoesAplicadas, pares, alcancados, rotas, metros, msRota, manobras, contramao,
    enderecos: d.end.length, semNumeroSimples: ends.length - comNumero.length, amostra: amostra.length, certos, errados, confirmar, nomes: nomes.length, mesma, trocadas, tentativas, outroAlfabeto,
    pedagios: tags.filter(t => t.toll === 'yes').length, mph: tags.filter(t => /mph/.test(t.maxspeed || '')).length,
    desenho: { vias: d.vias.map(v => v[2].map(id => pos.get(id)).filter(Boolean)), rota: maior ? maior.pontos : [] } };
}

function desenhar(r) {
  const m = r.meio || 0.006, T = 300, x = lon => ((lon - (r.lon - m)) / (2 * m) * T).toFixed(1), y = lat => (((r.lat + m) - lat) / (2 * m) * T).toFixed(1);
  return `<figure><svg width="${T}" height="${T}" viewBox="0 0 ${T} ${T}" style="background:#f4f4f1">${r.desenho.vias.map(v => `<polyline points="${v.map(p => x(p[1]) + ',' + y(p[0])).join(' ')}" fill="none" stroke="#9a9a94" stroke-width="1"/>`).join('')}<polyline points="${r.desenho.rota.map(p => x(p[0]) + ',' + y(p[1])).join(' ')}" fill="none" stroke="#0a8f3c" stroke-width="4"/></svg><figcaption>${r.nome}</figcaption></figure>`;
}

const resultados = [], ausentes = [];
for (const l of LOCAIS) {
  if (!fs.existsSync(path.join(__dirname, 'dados', l.id + '.json.gz'))) { ausentes.push(l.nome); continue; }
  try { resultados.push(avaliar(l)); } catch (e) { resultados.push({ ...l, falhas: ['erro: ' + e.message] }); }
}
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : 'sem dados';
const comFalha = resultados.filter(r => r.falhas.length);
const md = [`### Geografia: ${resultados.length - comFalha.length} de ${resultados.length} locais sem falha`, '',
  '| Região | Local | Ruas | Pares alcançáveis | Rotas | Contramão | Busca offline: certos / errados / pede confirmação | Mesma rua aceita | Rua trocada aceita |', '|---|---|---|---|---|---|---|---|---|',
  ...resultados.map(r => r.vias === undefined ? `| ${r.regiao} | ${r.nome} | ${r.falhas.join('; ')} |` : `| ${r.regiao} | ${r.nome} | ${r.vias} | ${pct(r.alcancados, r.pares)} | ${r.rotas} (${(r.metros / 1000).toFixed(1)} km) | ${r.contramao} | ${r.amostra ? `${r.certos} / ${r.errados} / ${r.confirmar} de ${r.amostra}` : 'sem endereços no mapa'} | ${pct(r.mesma, r.nomes)} | ${pct(r.trocadas, r.tentativas)} |`),
  '', 'Falhas: ' + (comFalha.length ? comFalha.map(r => r.nome + ' (' + [...new Set(r.falhas)].join('; ') + ')').join(' · ') : 'nenhuma'),
  ausentes.length ? '\nSem recorte (não testados): ' + ausentes.join(', ') : ''].join('\n');
console.log(md);
const saida = path.join(raiz, 'relatorios'); fs.mkdirSync(saida, { recursive: true });
fs.writeFileSync(path.join(saida, 'geografia.md'), md + '\n');
fs.writeFileSync(path.join(saida, 'geografia.json'), JSON.stringify(resultados.map(({ desenho, ...r }) => r), null, 1));
fs.writeFileSync(path.join(saida, 'mapas.html'), '<!doctype html><meta charset="utf-8"><style>body{font:13px sans-serif;display:flex;flex-wrap:wrap;gap:8px;width:1250px;margin:8px}figure{margin:0}figcaption{text-align:center}</style>' + resultados.filter(r => r.desenho).map(desenhar).join('') + '<p style="width:100%">Dados © contribuidores do OpenStreetMap (ODbL). Em verde, a maior rota calculada pelo Radian Engine em cada local.</p>');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
process.exit(comFalha.length || !resultados.length ? 1 : 0);
