'use strict';
// Mede, com o código REAL de js/roteirizacao/servico-rota.js, quantas requisições e quantos créditos
// Geoapify uma otimização consome. A rede é simulada (fetch falso) com latência configurável;
// contagens e créditos são exatos para o caminho de código, a latência é uma PREMISSA (veja LAT_*).
const fs = require('node:fs'), path = require('node:path');
const SRC = fs.readFileSync(path.resolve(__dirname, '../../js/roteirizacao/servico-rota.js'), 'utf8');
const ESCALA = 0.01;                       // tempo simulado = real * ESCALA (para o teste ser rápido)
const LAT_ROTA_MS = Number(process.env.LAT_ROTA_MS || 700);   // premissa: ida e volta app→Worker→Geoapify (rota)
const LAT_PLAN_BASE_MS = Number(process.env.LAT_PLAN_MS || 3000); // premissa: Route Planner (base)
const hav = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
function paradas(n, seed = 7) { let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // área aproximada da Grande São Paulo central (coordenadas sintéticas, sem dados pessoais)
  return Array.from({ length: n }, (_, i) => ({ id: 'p' + i, latitude: -23.62 + rnd() * 0.16, longitude: -46.72 + rnd() * 0.18, statusEntrega: 'pendente', pacotes: ['SYN' + i], endereco: 'Rua Sintética ' + i + ', ' + (i + 1) })); }
async function rodar(n) {
  const stats = { reqRota: 0, reqPlan: 0, creditosRota: 0, creditosPlan: 0, pontos: 0 };
  const sleep = ms => new Promise(r => setTimeout(r, ms * ESCALA));
  const fakeFetch = async (url, opt) => {
    const body = JSON.parse(opt.body);
    if (/optimize/.test(url)) {
      const locs = body.stops.length + 1 + (body.end ? 1 : 0); stats.reqPlan++; stats.creditosPlan += locs * Math.min(locs, 10);
      await sleep(LAT_PLAN_BASE_MS + locs * 40);
      let cur = body.start; const rest = body.stops.map(s => ({ id: s.id, ...s.location })); const ord = [];
      while (rest.length) { let b = 0; rest.forEach((p, i) => { if (hav({ lat: cur.lat, lon: cur.lon }, { lat: p.lat, lon: p.lon }) < hav({ lat: cur.lat, lon: cur.lon }, { lat: rest[b].lat, lon: rest[b].lon })) b = i; }); cur = rest[b]; ord.push(rest.splice(b, 1)[0].id); }
      return { ok: true, status: 200, json: async () => ({ ok: true, orderIds: ord, issues: {} }) };
    }
    const pts = body.points; stats.reqRota++; stats.pontos += pts.length; stats.creditosRota += (pts.length - 1) * 2; // 1/trecho + 1/trecho por details=instruction_details
    await sleep(LAT_ROTA_MS);
    let d = 0; const legs = []; for (let i = 1; i < pts.length; i++) { const l = hav(pts[i - 1], pts[i]) * 1.3; d += l; legs.push({ distance: l, time: l / 8, steps: [] }); }
    return { ok: true, status: 200, json: async () => ({ ok: true, feature: { type: 'Feature', geometry: { type: 'LineString', coordinates: pts.map(p => [p.lon, p.lat]) }, properties: { distance: d, time: d / 8, legs, waypoints: [] } } }) };
  };
  const win = { PEMATO_MAP_CONFIG: { optimizeEndpoint: 'http://x/optimize', routeEndpoint: 'http://x/route', modoEconomico: process.env.ECO === '1', otimizacaoLocal: process.env.LOCAL === '1' } };
  if (process.env.LOCAL === '1') win.PacoteEMatoOtimizadorLocal = require('../../js/roteirizacao/otimizador-local.js');
  new Function('window', 'fetch', 'AbortController', 'setTimeout', 'clearTimeout', SRC)(win, fakeFetch, AbortController, setTimeout, clearTimeout);
  const S = win.PacoteEMatoServicoRota;
  const ps = paradas(n); const rota = { id: 'r', veiculo: 'moto', pontoInicial: { latitude: -23.55, longitude: -46.63 }, paradas: ps, ordem: ps.map(p => p.id), tempoParadaSegundos: 120, retornarAoInicio: false };
  const t0 = Date.now(); const r = await S.otimizarComparando(rota, () => {}); const real = Date.now() - t0;
  return { n, ...stats, reqTotal: stats.reqRota + stats.reqPlan, creditos: stats.creditosRota + stats.creditosPlan, tempoSimuladoS: +(real / ESCALA / 1000).toFixed(1), km: +(r.distance / 1000).toFixed(1) };
}
(async () => { const tamanhos = (process.argv[2] || '10,20,50,100,150,200,300').split(',').map(Number); const linhas = [];
  for (const n of tamanhos) { try { linhas.push(await rodar(n)); } catch (e) { linhas.push({ n, erro: e.message.slice(0, 80) }); } }
  console.log(`Premissas: rota ${LAT_ROTA_MS} ms/requisição, planner ${LAT_PLAN_BASE_MS} ms + 40 ms/local. Contagens/créditos exatos; tempo é estimativa.`);
  console.table(linhas); })();
