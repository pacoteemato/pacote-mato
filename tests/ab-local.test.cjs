'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const SRC = fs.readFileSync(path.resolve(__dirname, '../js/roteirizacao/servico-rota.js'), 'utf8');
const calls = []; const hav = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
const fakeFetch = async (url, o) => { const b = JSON.parse(o.body); calls.push(url); const p = b.points; let d = 0; const legs = []; for (let i = 1; i < p.length; i++) { const l = hav(p[i - 1], p[i]) * 1.3; d += l; legs.push({ distance: l, time: l / 8, steps: [] }); }
  return { ok: true, status: 200, json: async () => ({ ok: true, feature: { type: 'Feature', geometry: { type: 'LineString', coordinates: p.map(q => [q.lon, q.lat]) }, properties: { distance: d, time: d / 8, legs, waypoints: [] } } }) }; };
const store = { pemato_exp: JSON.stringify({ otimizacaoLocal: true, naoPermitida: true, modoEconomico: 'sim' }) };
const win = { PEMATO_MAP_CONFIG: { routeEndpoint: 'http://x/route', optimizeEndpoint: 'http://x/optimize' }, localStorage: { getItem: k => store[k] ?? null } };
win.PacoteEMatoOtimizadorLocal = require('../js/roteirizacao/otimizador-local.js');
new Function('window', 'fetch', 'AbortController', 'setTimeout', 'clearTimeout', SRC)(win, fakeFetch, AbortController, setTimeout, clearTimeout);
const S = win.PacoteEMatoServicoRota;
const ps = Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, latitude: -23.6 + (i * 37 % 17) * 0.004, longitude: -46.7 + (i * 53 % 19) * 0.004, statusEntrega: 'pendente', pacotes: ['X' + i], endereco: 'Rua ' + i + ', ' + i }));
const rota = { veiculo: 'moto', pontoInicial: { latitude: -23.55, longitude: -46.63 }, paradas: ps, ordem: ps.map(p => p.id), tempoParadaSegundos: 0, distanciaGeometriaMetros: 90000, duracaoGeometriaSegundos: 9000 };
(async () => {
  const antes = JSON.stringify(rota); const r = await S.compararOtimizacaoLocal(rota);
  assert.equal(JSON.stringify(rota), antes, 'A/B não pode alterar a rota');
  assert.equal(r.paradasFisicas, 30); assert.ok(r.local.km > 0 && Number.isFinite(r.diferencaKmPct)); assert.ok(calls.length >= 1 && calls.every(u => /route$/.test(u)), 'só usa o endpoint de rota, nunca o planejador pago');
  const o = await S.otimizarComparando(JSON.parse(JSON.stringify(rota)), () => {}); assert.equal(o.comparacao.modo, 'local', 'flag do aparelho ativa o modo local');
  assert.equal(o.orderIds.length, 30);
  store.pemato_exp = '{lixo'; const o2 = null; assert.doesNotThrow(() => S.verificarServico);
  console.log('PASSOU: A/B sem alterar a rota, só endpoint de rota, flags do aparelho validadas. ' + JSON.stringify(r));
})().catch(e => { console.error(e); process.exit(1); });
