'use strict';
// Destino final: ponto final obrigatório do MESMO motor; não é entrega; prevalece sobre "retornar ao início"; em rota em andamento só conta o que falta.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const SRC = fs.readFileSync(path.resolve(__dirname, '../js/roteirizacao/servico-rota.js'), 'utf8');
const hav = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
const reqs = [];
const fakeFetch = async (url, o) => { const b = JSON.parse(o.body); reqs.push({ url, b });
  if (/optimize$/.test(url)) return { ok: true, status: 200, json: async () => ({ ok: true, orderIds: b.stops.map(s => s.id), issues: {}, distance: 1, drivingTime: 1, totalTime: 1 }) };
  const p = b.points; let d = 0; const legs = []; for (let i = 1; i < p.length; i++) { const l = hav(p[i - 1], p[i]) * 1.3; d += l; legs.push({ distance: l, time: l / 8, steps: [] }); }
  return { ok: true, status: 200, json: async () => ({ ok: true, feature: { type: 'Feature', geometry: { type: 'LineString', coordinates: p.map(q => [q.lon, q.lat]) }, properties: { distance: d, time: d / 8, legs, waypoints: p.map(q => ({ location: [q.lon, q.lat] })) } } }) }; };
const criar = extra => { const win = Object.assign({ PEMATO_MAP_CONFIG: { routeEndpoint: 'http://x/route', optimizeEndpoint: 'http://x/optimize' }, localStorage: { getItem: () => null }, navigator: { onLine: true } }, extra || {}); new Function('window', 'fetch', 'AbortController', 'setTimeout', 'clearTimeout', SRC)(win, fakeFetch, AbortController, setTimeout, clearTimeout); return win; };
const casa = { tipo: 'casa', descricao: 'Minha casa', lat: -23.62, lon: -46.55 };
const mk = (extra, finalizadas = []) => { const ps = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, latitude: -23.59 + (i * 7 % 5) * 0.004, longitude: -46.58 + (i * 3 % 4) * 0.004, statusEntrega: finalizadas.includes(i) ? 'entregue' : 'pendente', pacotes: ['X' + i], endereco: 'Rua ' + i }));
  return Object.assign({ veiculo: 'moto', pontoInicial: { lat: -23.56, lon: -46.6 }, paradas: ps, ordem: ps.map(p => p.id), tempoParadaSegundos: 0 }, extra); };
const mesmo = (a, b) => Math.abs(a.lat - b.lat) < 1e-9 && Math.abs(a.lon - b.lon) < 1e-9;
(async () => {
  // A) online: destino vai como "end", não como parada; retornar-ao-início é ignorado quando há destino
  let w = criar(); let o = await w.PacoteEMatoServicoRota.otimizarComparando(mk({ pontoFinal: casa, retornarAoInicio: true }), () => {});
  const opt = reqs.find(r => /optimize$/.test(r.url)).b; assert.ok(opt.end && mesmo(opt.end, casa), 'end = destino'); assert.equal(opt.returnToStart, false, 'destino prevalece sobre retorno'); assert.equal(opt.stops.length, 6, 'destino NÃO é uma parada');
  assert.equal(o.orderIds.length, 6, 'ordem só com entregas'); assert.ok(!o.orderIds.includes('casa'));
  const rt = reqs.filter(r => /route$/.test(r.url)).pop().b.points; assert.ok(mesmo(rt[rt.length - 1], casa), 'o trajeto TERMINA no destino'); assert.ok(o.distance > 0 && o.drivingTime > 0);
  const semDestino = reqs.length; reqs.length = 0;
  // B) sem destino: comportamento atual (retornar ao início continua valendo; sem nada, sem fim)
  o = await w.PacoteEMatoServicoRota.otimizarComparando(mk({ retornarAoInicio: true }), () => {}); let b = reqs.find(r => /optimize$/.test(r.url)).b; assert.equal(b.end, null); assert.equal(b.returnToStart, true);
  reqs.length = 0; o = await w.PacoteEMatoServicoRota.otimizarComparando(mk({}), () => {}); b = reqs.find(r => /optimize$/.test(r.url)).b; assert.equal(b.end, null); assert.equal(b.returnToStart, false);
  // C) motor offline: fim obrigatório (temFim) = destino; destino é o último ponto da matriz
  let capt = null; const legsFake = n => Array.from({ length: n }, () => ({ pontos: [[-46.6, -23.56], [-46.55, -23.62]], metros: 100, tempoS: 10, passos: [] }));
  const motor = { pronto: () => true, cobre: () => true, calcular: async (pts, temFim) => { capt = { pts, temFim }; return { cobre: true, ordem: pts.slice(1, temFim ? -1 : undefined).map((_, i) => i + 1), legs: legsFake(pts.length - 1), restricoes: null }; } };
  w = criar({ RadianMotorLocal: motor }); o = await w.PacoteEMatoServicoRota.otimizarComparando(mk({ pontoFinal: casa, retornarAoInicio: true }), () => {});
  assert.equal(capt.temFim, true); assert.ok(mesmo(capt.pts[capt.pts.length - 1], casa), 'destino é o ponto final obrigatório'); assert.equal(capt.pts.length, 1 + 6 + 1); assert.equal(o.orderIds.length, 6); assert.equal(o.provider, 'radian-engine-local');
  // D) rota em andamento: só as entregas pendentes entram; concluídas preservadas na ordem
  reqs.length = 0; w = criar(); const andamento = mk({ pontoFinal: casa }, [0, 1]); o = await w.PacoteEMatoServicoRota.otimizarComparando(andamento, () => {});
  const optD = reqs.find(r => /optimize$/.test(r.url)).b; assert.equal(optD.stops.length, 4, 'só as 4 pendentes'); assert.ok(!optD.stops.some(s => ['p0', 'p1'].includes(s.id)));
  const ord = w.PacoteEMatoServicoRota.ordenarParadas(JSON.parse(JSON.stringify(andamento)), o.orderIds).map(p => p.id); assert.deepEqual(ord.slice(0, 2), ['p0', 'p1'], 'concluídas continuam na frente'); assert.equal(ord.length, 6, 'sem repetir paradas'); assert.equal(new Set(ord).size, 6);
  // mesmo quando o serviço devolve as concluídas dentro da ordem
  const ord2 = w.PacoteEMatoServicoRota.ordenarParadas(JSON.parse(JSON.stringify(andamento)), ['p0', 'p1', ...o.orderIds]).map(p => p.id); assert.equal(ord2.length, 6); assert.equal(new Set(ord2).size, 6);
  // E) trocar de destino muda só o fim
  reqs.length = 0; const outro = { tipo: 'mapa', descricao: 'Base', lat: -23.5, lon: -46.7 }; await w.PacoteEMatoServicoRota.otimizarComparando(mk({ pontoFinal: outro }), () => {}); assert.ok(mesmo(reqs.find(r => /optimize$/.test(r.url)).b.end, outro));
  console.log('PASSOU: destino final (end obrigatório, não é parada, prevalece sobre retorno, trajeto termina nele, motor offline com temFim, só pendentes em rota andando, troca de destino, sem destino = igual a antes).');
})().catch(e => { console.error(e); process.exit(1); });
