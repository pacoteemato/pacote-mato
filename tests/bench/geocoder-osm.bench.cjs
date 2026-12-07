'use strict';
// Avalia o Radian Geocoder com endereços REAIS do OSM (nós addr:*), sem rede. Uso: node tests/bench/geocoder-osm.bench.cjs <enderecos.json>
const fs = require('node:fs'), G = require('../../js/geocoder/radian-geocoder.js');
const { enderecos, estatisticas } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); console.log('Extração:', estatisticas);
let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const validos = enderecos.filter(e => Number.isFinite(e.numero) && e.rua);
const teste = [], treino = []; validos.forEach(e => (rnd() < 0.2 ? teste : treino).push(e));
let t = process.hrtime.bigint(); const idx = G.criarIndice(treino); const msIdx = Number(process.hrtime.bigint() - t) / 1e6;
const abrev = r => r.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. ').replace(/^Alameda /, 'Al. ').replace(/^Travessa /, 'Tv. ').replace(/Doutor /, 'Dr. ').replace(/Professor /, 'Prof. ');
const semAcento = r => r.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const typo = r => r.length > 8 ? r.slice(0, 5) + r.slice(6) : r;
function avaliar(nome, consulta, lista) { const res = { exata: 0, interpolada: 0, recusou: 0, ambiguo: 0, erro50m: 0, erro200m: 0, soma: 0 }; const t0 = process.hrtime.bigint();
  for (const e of lista) { const r = G.geocodificar(idx, consulta(e)); if (r.ok) { res[r.precisao]++; const d = G.dist(r, e); res.soma += d; if (d > 50) res.erro50m++; if (d > 200) res.erro200m++; } else if (r.motivo === 'ambiguo') res.ambiguo++; else res.recusou++; }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6, n = lista.length, ok = res.exata + res.interpolada;
  return { cenario: nome, consultas: n, resolvidas: (100 * ok / n).toFixed(1) + '%', exatas: res.exata, interpoladas: res.interpolada, recusadas: res.recusou + res.ambiguo, erro_medio_m: ok ? +(res.soma / ok).toFixed(0) : null, '>50m': res.erro50m, '>200m': res.erro200m, ms_por_consulta: +(ms / n).toFixed(3) }; }
// Cenário A: endereços que EXISTEM na base, escritos de outras formas (testa normalização)
const naBase = treino.filter((_, i) => i % 5 === 0);
const linhas = [avaliar('A1 base, texto original', e => `${e.rua}, ${e.numero}`, naBase), avaliar('A2 abreviado/minúsculo', e => abrev(e.rua).toLowerCase() + ' ' + e.numero, naBase), avaliar('A3 sem acento, MAIÚSCULO', e => semAcento(e.rua) + ' N ' + e.numero + ' - SAO PAULO', naBase), avaliar('A4 erro de digitação', e => typo(e.rua) + ', ' + e.numero, naBase),
  // Cenário B: endereços FORA da base (não existem no índice): mede se inventa coordenada ou recusa/interpola
  avaliar('B1 fora da base (20% retidos)', e => `${e.rua}, ${e.numero}`, teste)];
console.log(`Índice: ${treino.length} endereços, ${idx.ruas.size} logradouros, construído em ${msIdx.toFixed(0)} ms. Retidos para teste: ${teste.length}.`); console.table(linhas);
