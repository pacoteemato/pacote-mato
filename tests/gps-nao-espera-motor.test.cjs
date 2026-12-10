'use strict';
// Motor que não responde não pode segurar as posições do GPS; e só um ajuste à via fica pendente por vez.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const G = require('../js/core/gps-nativo.js');
(async () => {
  const pipe = G.criar({ prazoSnapMs: 50 }); let chamadas = 0;
  const travado = () => { chamadas++; return new Promise(() => {}); };
  const fix = i => ({ lat: -23.55 + i * 1e-4, lon: -46.5, acc: 5, spd: 8, brg: 0, ts: 1000 + i * 1000 });
  const t = Date.now(); const a = await pipe.processar(fix(0), 1000, travado), b = await pipe.processar(fix(1), 2000, travado), c = await pipe.processar(fix(2), 3000, travado);
  assert.ok(a && b && c, 'as três posições são entregues'); assert.ok(Date.now() - t < 1000); assert.equal(chamadas, 1, 'não acumula pedidos no motor');
  const ok = G.criar(); const p = await ok.processar(fix(0), 1000, async () => ({ lat: 1, lon: 2, nome: 'Rua X', rumoVia: 0 })); assert.equal(p.via, 'Rua X'); assert.equal(p.noMapa, true);
  const nav = fs.readFileSync(path.resolve(__dirname, '../js/navegacao/navegacao.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(nav.includes('if(recalculando||!rota')); assert.ok(nav.includes('finally{recalculando=false;'));
  console.log('gps-nao-espera-motor OK');
})().catch(e => { console.error(e); process.exit(1); });
