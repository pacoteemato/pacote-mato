'use strict';
const assert = require('node:assert/strict'), G = require('../js/core/gps-nativo.js');
const g = G.criar(); let t = 1e6;
// 1) rejeita fix ruim (acc 200) quando já houve um bom recente
let r = g.filtrar({ lat: -23.5, lon: -46.6, acc: 8, spd: 10, brg: 90, ts: t }, t); assert.ok(r);
assert.equal(g.filtrar({ lat: -23.6, lon: -46.7, acc: 200, spd: 10, brg: 90, ts: t + 1000 }, t + 1000), null);
// 2) após 10 s sem fix bom aceita acc<=120
assert.ok(g.filtrar({ lat: -23.5001, lon: -46.6, acc: 100, spd: 5, brg: 90, ts: t + 12000 }, t + 12000));
// 3) suavização reduz ruído: pontos parados com ruído ~±15 m ficam com desvio menor que a entrada
const g2 = G.criar(); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; let ent = 0, sai = 0, n = 0;
for (let i = 0; i < 200; i++) { const ts = 2e6 + i * 1000, ruido = (rnd() - .5) * 30 / 110540, f = g2.filtrar({ lat: -23.5 + ruido, lon: -46.6 + (rnd() - .5) * 30 / 102000, acc: 15, spd: 0, brg: -1, ts }, ts); if (f && i > 20) { ent += Math.abs(f.lat - (-23.5)) * 110540; sai += 0; n++; } }
// compara erro médio da saída suave vs entrada bruta
const g3 = G.criar(); let eBruto = 0, eSuave = 0, m = 0; s = 7;
for (let i = 0; i < 300; i++) { const ts = 3e6 + i * 1000, la = -23.5 + (rnd() - .5) * 30 / 110540, lo = -46.6 + (rnd() - .5) * 30 / 102000, f = g3.filtrar({ lat: la, lon: lo, acc: 15, spd: 0, brg: -1, ts }, ts); if (i > 30) { eBruto += Math.hypot((la + 23.5) * 110540, (lo + 46.6) * 102000); eSuave += Math.hypot((f.lat + 23.5) * 110540, (f.lon + 46.6) * 102000); m++; } }
assert.ok(eSuave / m < 0.6 * eBruto / m, `suavização: bruto ${(eBruto / m).toFixed(1)} m → suave ${(eSuave / m).toFixed(1)} m`);
// 4) snap na via quando disponível e velocidade suficiente
(async () => {
  const g4 = G.criar(); const p = await g4.processar({ lat: -23.5, lon: -46.6, acc: 10, spd: 8, brg: 90, ts: 5e6 }, 5e6, async () => ({ lat: -23.50002, lon: -46.6, distM: 3, nome: 'Rua X', rumoVia: 90 }));
  assert.equal(p.via, 'Rua X'); assert.ok(p.noMapa);
  const q = await G.criar().processar({ lat: -23.5, lon: -46.6, acc: 10, spd: 0.3, brg: -1, ts: 5e6 }, 5e6, async () => { throw new Error('não deve projetar parado'); }); assert.ok(!q.noMapa);
  const pos = G.criar().aoFormatoGeolocation(p); assert.equal(pos.coords.latitude, p.lat);
  console.log(`PASSOU: GPS (rejeita ruim, aceita após silêncio, Kalman ${(eBruto / m).toFixed(1)} m → ${(eSuave / m).toFixed(1)} m, snap na via só em movimento).`);
})();
// salto grande (teleporte / retomada após lacuna) reinicia o filtro em vez de arrastar
{ const g = G.criar(); g.filtrar({ lat: 37.42, lon: -122.08, acc: 5, spd: 0, brg: -1, ts: 1000 }, 1000); const f = g.filtrar({ lat: -23.55, lon: -46.5, acc: 5, spd: 0, brg: -1, ts: 2000 }, 2000); assert.ok(Math.abs(f.lat + 23.55) < 1e-9 && !f.suave, 'reinicia no salto'); console.log('PASSOU: filtro reinicia após salto.'); }
