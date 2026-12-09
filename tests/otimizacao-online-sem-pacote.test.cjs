'use strict';
// Prova: o mapa offline é OPCIONAL. Sem pacote, a otimização usa o serviço online (aqui simulado); com pacote que não cobre, também;
// sem internet e sem pacote, falha com mensagem clara e NUNCA devolve rota em linha reta.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const SRC = fs.readFileSync(path.resolve(__dirname, '../js/roteirizacao/servico-rota.js'), 'utf8');
const hav = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
let online = true; const chamadas = [];
const fakeFetch = async (url, o) => { chamadas.push(url); if (!online) throw new TypeError('Failed to fetch'); const b = JSON.parse(o.body);
  if (/optimize$/.test(url)) return { ok: true, status: 200, json: async () => ({ ok: true, orderIds: b.stops.map(s => s.id).reverse(), issues: {}, distance: 1000, drivingTime: 100, totalTime: 100 }) };
  const p = b.points; let d = 0; const legs = []; const coords = [[p[0].lon, p[0].lat]];
  for (let i = 1; i < p.length; i++) { const l = hav(p[i - 1], p[i]) * 1.3; d += l; legs.push({ distance: l, time: l / 8, steps: [] }); coords.push([p[i - 1].lon, p[i].lat], [p[i].lon, p[i].lat]); } // geometria "em L" (não é reta)
  return { ok: true, status: 200, json: async () => ({ ok: true, feature: { type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: { distance: d, time: d / 8, legs, waypoints: p.map(q => ({ location: [q.lon, q.lat] })) } } }) }; };
function criar(extra) { const win = Object.assign({ PEMATO_MAP_CONFIG: { routeEndpoint: 'http://x/route', optimizeEndpoint: 'http://x/optimize' }, localStorage: { getItem: () => null }, navigator: { onLine: true } }, extra || {});
  new Function('window', 'fetch', 'AbortController', 'setTimeout', 'clearTimeout', SRC)(win, fakeFetch, AbortController, setTimeout, clearTimeout); return win; }
const ps = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, latitude: -23.59 + (i * 7 % 5) * 0.004, longitude: -46.58 + (i * 3 % 4) * 0.004, statusEntrega: 'pendente', pacotes: ['X' + i], endereco: 'Rua ' + i }));
const rota = () => JSON.parse(JSON.stringify({ veiculo: 'moto', pontoInicial: { lat: -23.56, lon: -46.6 }, paradas: ps, ordem: ps.map(p => p.id), tempoParadaSegundos: 0 }));
(async () => {
  // 1) sem pacote algum
  let w = criar(); let o = await w.PacoteEMatoServicoRota.otimizarComparando(rota(), () => {});
  assert.equal(o.orderIds.length, 12); assert.notEqual(o.provider, 'radian-engine-local'); assert.ok(chamadas.some(u => /optimize$/.test(u)) && chamadas.some(u => /route$/.test(u)), 'usa o serviço online');
  // 2) pacote aberto, mas não cobre os pontos -> cai no serviço online
  chamadas.length = 0; w = criar({ RadianMotorLocal: { pronto: () => true, calcular: async () => ({ cobre: false }), cobre: () => false } }); o = await w.PacoteEMatoServicoRota.otimizarComparando(rota(), () => {});
  assert.equal(o.orderIds.length, 12); assert.notEqual(o.provider, 'radian-engine-local'); assert.ok(chamadas.length > 0);
  // 3) sem internet e sem pacote: erro claro, sem rota inventada
  online = false; w = criar({ navigator: { onLine: false } }); let erro = null; try { await w.PacoteEMatoServicoRota.otimizarComparando(rota(), () => {}); } catch (e) { erro = e; }
  assert.ok(erro, 'deve falhar'); assert.match(erro.message, /sem internet|Worker|conectar/i, erro.message);
  // 4) pacote aberto que não cobre + sem internet: pede conferir a cidade/região
  w = criar({ navigator: { onLine: false }, RadianMotorLocal: { pronto: () => true, calcular: async () => ({ cobre: false }), cobre: () => false } }); erro = null; try { await w.PacoteEMatoServicoRota.otimizarComparando(rota(), () => {}); } catch (e) { erro = e; }
  assert.ok(erro); console.log('PASSOU: online sem pacote, pacote que não cobre cai no online, sem internet+sem pacote falha com aviso (sem linha reta).', '|', erro.message);
})().catch(e => { console.error(e); process.exit(1); });
