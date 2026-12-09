// Serviço ONLINE DE TESTE (local, custo R$ 0,00): imita o Worker de rotas (/optimize, /route, /health) usando a malha Radian no PC.
// Serve para provar o fluxo "online, sem baixar mapas" do app de ponta a ponta. NÃO é o Worker de produção e NÃO usa Geoapify nem créditos.
// Uso: node scripts/servidor-online-teste.cjs <malha.rgraph> [porta=8766]
'use strict';
const fs = require('fs'), http = require('http'), os = require('os'), path = require('path'), E = require('../js/engine/radian-engine.js');
const [, , malha, porta = '8766', pacoteEnd] = process.argv; if (!malha) { console.error('uso: node scripts/servidor-online-teste.cjs <malha.rgraph> [porta]'); process.exit(1); }
const b = fs.readFileSync(malha), M = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
// /geocode (opcional): usa um pacote de endereços .rgeo2 como substituto do geocodificador online, só para testar o fluxo do app.
let GEO = null, G = null; if (pacoteEnd) { const IC = require('../js/geocoder/indice-compacto.js'); G = require('../js/geocoder/radian-geocoder.js'); const bb = fs.readFileSync(pacoteEnd); GEO = IC.abrir(new Uint8Array(bb.buffer, bb.byteOffset, bb.byteLength), { lru: 64 }); }
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
const enviar = (res, st, o) => { res.writeHead(st, Object.assign({ 'Content-Type': 'application/json' }, CORS)); res.end(JSON.stringify(o)); };
const pt = p => ({ lat: +(p.lat ?? p.latitude), lon: +(p.lon ?? p.longitude) });
function trajeto(pts) { const coords = [], legs = []; let d = 0, t = 0;
  for (let i = 1; i < pts.length; i++) { const l = M.rota(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon); if (!l) return null; (i === 1 ? l.pontos : l.pontos.slice(1)).forEach(c => coords.push(c)); d += l.metros; t += l.tempoS; legs.push({ distance: l.metros, time: l.tempoS, steps: [] }); }
  return { ok: true, provider: 'radian-online-teste', feature: { type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: { distance: d, time: t, legs, waypoints: pts.map(q => ({ location: [q.lon, q.lat] })) } } }; }
http.createServer((req, res) => { if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  if (req.method === 'GET') return enviar(res, 200, { ok: true, configured: true, providerConfigured: true, provider: 'radian-online-teste' });
  let corpo = ''; req.on('data', c => corpo += c); req.on('end', () => { const t0 = Date.now(); let q; try { q = JSON.parse(corpo || '{}'); } catch (_) { return enviar(res, 400, { ok: false, error: 'json_invalido' }); }
    try {
      if (/\/route$/.test(req.url)) { const pts = (q.points || []).map(pt), r = trajeto(pts); console.log('route', pts.length, 'pontos', Date.now() - t0, 'ms', r ? 'ok' : 'sem caminho'); return r ? enviar(res, 200, r) : enviar(res, 422, { ok: false, error: 'route_error' }); }
      if (/geocode$/.test(req.url)) { if (!GEO) return enviar(res, 503, { ok: false, error: 'provider_not_configured' }); const r = G.geocodificar(GEO, String(q.address || '')); console.log('geocode', JSON.stringify(q.address), r.ok ? r.precisao : r.motivo);
        if (!r.ok) return enviar(res, 200, { ok: true, results: [] });
        const num = String((G.interpretarEndereco(String(q.address || '')).numero) || ''); return enviar(res, 200, { ok: true, results: [{ lat: r.lat, lon: r.lon, formatted: [r.rua + (num ? ', ' + num : ''), r.bairro, 'São Paulo', r.cep].filter(Boolean).join(' - '), street: r.rua, address_line1: r.rua + (num ? ' ' + num : ''), housenumber: num, suburb: r.bairro || '', city: 'São Paulo', state: 'São Paulo', postcode: r.cep || '', result_type: r.precisao === 'exata' ? 'building' : 'street', rank: { confidence: r.confianca, confidence_street_level: r.confianca, match_type: r.precisao === 'exata' ? 'full_match' : 'match_by_street' } }] }); }
      if (/\/optimize$/.test(req.url)) { const ini = pt(q.start), fim = q.end ? pt(q.end) : (q.returnToStart ? ini : null), stops = q.stops || [], P = [ini, ...stops.map(s => pt(s.location)), ...(fim ? [fim] : [])];
        if (!P.every(p => M.snap(p.lat, p.lon, 200))) return enviar(res, 422, { ok: false, error: 'optimizer_error', message: 'ponto fora da área da malha do servidor de teste' });
        const mx = M.matrizEsparsa(P, 12), o = E.otimizarComRestricoes(M, P, mx, { temFim: !!fim, limiteMs: 3000, ilsMs: stops.length <= 15 ? 200 : 1500, fixas: {}, prioritarias: [] });
        console.log('optimize', stops.length, 'paradas', Date.now() - t0, 'ms'); return enviar(res, 200, { ok: true, provider: 'radian-online-teste', orderIds: o.ordem.map(i => String(stops[i - 1].id)), issues: { unassignedJobs: [] }, distance: 0, drivingTime: o.custo, totalTime: o.custo }); }
      return enviar(res, 404, { ok: false, error: 'rota_desconhecida' });
    } catch (e) { console.error(e); enviar(res, 500, { ok: false, error: 'erro_interno', message: String(e.message || e) }); } }); }).listen(+porta, '0.0.0.0', () => {
  console.log('Serviço online de TESTE na porta', porta, '(malha', path.basename(malha) + ')');
  for (const l of Object.values(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)) console.log('  no celular use: http://' + i.address + ':' + porta);
  console.log('  Deixe aberto durante o teste.'); });
