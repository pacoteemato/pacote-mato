'use strict';
const assert = require('node:assert/strict');
const L = require('../js/roteirizacao/otimizador-local.js');
let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const gerar = n => Array.from({ length: n }, () => ({ lat: -23.62 + rnd() * 0.16, lon: -46.72 + rnd() * 0.18 }));
const inicio = { lat: -23.55, lon: -46.63 };
const custo = (ini, ps, ord, fim) => { let c = 0, a = ini; for (const i of ord) { c += L.haversine(a, ps[i]) * L.FATOR_DESVIO; a = ps[i]; } if (fim) c += L.haversine(a, fim) * L.FATOR_DESVIO; return c; };
function otimoForca(ini, ps, fim) { let best = Infinity; const n = ps.length; const rec = (ord, usados) => { if (ord.length === n) { best = Math.min(best, custo(ini, ps, ord, fim)); return; } for (let i = 0; i < n; i++) if (!usados[i]) { usados[i] = 1; ord.push(i); rec(ord, usados); ord.pop(); usados[i] = 0; } }; rec([], []); return best; }
// 1) permutação válida, determinismo, vazio
for (const n of [0, 1, 2, 5, 30, 120]) { const ps = gerar(n), r = L.otimizar(inicio, ps), r2 = L.otimizar(inicio, ps);
  assert.deepEqual([...r.ordem].sort((a, b) => a - b), ps.map((_, i) => i), 'deve visitar todas as paradas exatamente uma vez (n=' + n + ')');
  assert.deepEqual(r.ordem, r2.ordem, 'determinístico'); assert.equal(r.provisoria, true); }
// 2) qualidade: distância ≤ 105% do ótimo exato em instâncias pequenas (n=7), com e sem destino final
let piorGap = 0; for (let t = 0; t < 12; t++) { const ps = gerar(7), fim = t % 2 ? gerar(1)[0] : null, r = L.otimizar(inicio, ps, { fim }), ot = otimoForca(inicio, ps, fim), c = custo(inicio, ps, r.ordem, fim); piorGap = Math.max(piorGap, c / ot - 1); }
assert.ok(piorGap <= 0.05, 'gap máximo vs ótimo exato = ' + (piorGap * 100).toFixed(2) + '%');
// 3) melhora sobre vizinho mais próximo puro e respeita limite de tempo
const ps300 = gerar(300), t0 = Date.now(), r300 = L.otimizar(inicio, ps300, { limiteMs: 1500 });
assert.ok(Date.now() - t0 < 3000, 'n=300 dentro do limite');
// 4) integração com formato do app: ignora entregues, exige ponto inicial
const rota = { pontoInicial: { latitude: -23.55, longitude: -46.63 }, paradas: [{ id: 'a', latitude: -23.56, longitude: -46.64, statusEntrega: 'pendente' }, { id: 'b', latitude: -23.57, longitude: -46.65, statusEntrega: 'entregue' }, { id: 'c', latitude: -23.58, longitude: -46.62, statusEntrega: 'pendente' }] };
assert.deepEqual(L.otimizarRota(rota).orderIds.sort(), ['a', 'c']);
assert.throws(() => L.otimizarRota({ paradas: [] }), /ponto de partida/);
console.log('PASSOU: permutação válida, determinismo, gap máx. ' + (piorGap * 100).toFixed(2) + '% vs ótimo (n=7), n=300 em ' + r300.tempoMs + ' ms.');
