'use strict';
// Compara a parada "no nó mais próximo" (antigo) com "na rua mais próxima" (novo) sobre endereços reais de um pacote.
// Uso: node tests/bench/snap-aresta.cjs <pacote.rgraph> <pacote.rgeo2> [amostra]
const fs = require('node:fs'), zlib = require('node:zlib'), path = require('node:path'), raiz = path.resolve(__dirname, '../..');
const E = require(raiz + '/js/engine/radian-engine.js'), I = require(raiz + '/js/geocoder/indice-compacto.js');
const [ag, ar, nArg] = process.argv.slice(2); const N = +(nArg || 3000);
const buf = fs.readFileSync(ag), motor = E.criarMotorDeGrafo(E.abrirGrafo(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)));
let b = fs.readFileSync(ar); if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b); const idx = I.abrir(b, { lru: 400 });
const pts = []; for (const r of idx.ruas.values()) for (const p of r.pontos) if (p.numero > 0) pts.push({ lat: p.lat, lon: p.lon, rua: r.nome });
let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const amostra = []; while (amostra.length < Math.min(N, pts.length)) amostra.push(pts[Math.floor(rnd() * pts.length)]);
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(rua|avenida|av|travessa|alameda|estrada|rodovia|praca)\s+/, '').trim();
// "Rua certa": o nó escolhido é ponta de alguma via com o MESMO nome da rua do endereço?
const g = E.abrirGrafo(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)), nomesNo = new Map();
for (let e = 0; e < g.eDe.length; e++) { const nm = norm(g.nomes[g.eNome[e]]); if (!nm) continue; for (const v of [g.eDe[e], g.ePara[e]]) { let a = nomesNo.get(v); if (!a) nomesNo.set(v, (a = new Set())); a.add(nm); } }
let dif = 0, certaA = 0, certaN = 0, contadas = 0;
for (const p of amostra) {
  motor.configurar({ snapAresta: false }); const a = motor.snapParada(p.lat, p.lon); motor.configurar({ snapAresta: true }); const n = motor.snapParada(p.lat, p.lon);
  if (!a || !n) continue; if (a.no !== n.no) dif++; const alvo = norm(p.rua); if (!alvo) continue;
  const temRua = no => [...(nomesNo.get(no) || [])].some(x => x === alvo || x.includes(alvo) || alvo.includes(x));
  // só conta endereços cuja rua existe com esse nome perto (senão não dá para julgar)
  const ok = temRua(a.no) || temRua(n.no); if (!ok) continue; contadas++; if (temRua(a.no)) certaA++; if (temRua(n.no)) certaN++;
}
// Medida direta: distância do endereço até o nó escolhido (quanto menor, mais a parada fica "na frente" do endereço)
const d = { antes: [], depois: [] };
for (const p of amostra) { motor.configurar({ snapAresta: false }); const a = motor.snapParada(p.lat, p.lon, 150); motor.configurar({ snapAresta: true }); const n = motor.snapParada(p.lat, p.lon, 150); if (a && n) { d.antes.push(a.distanciaM); d.depois.push(n.distRuaM != null ? n.distRuaM : n.distanciaM); } }
const q = (v, x) => v.slice().sort((m, n) => m - n)[Math.floor(x * (v.length - 1))];
// Otimização de 100 paradas (endereços reais) nos dois modos: km total e trechos sem caminho
const res = { amostra: amostra.length, nosDiferentes: dif, ruaCerta: { julgadas: contadas, antigo: +(certaA / contadas * 100).toFixed(1), novo: +(certaN / contadas * 100).toFixed(1) } };
for (const modo of [false, true]) { motor.configurar({ snapAresta: modo }); const st = amostra.slice(0, 101); const mx = motor.matrizEsparsa(st, 12); const o = E.otimizarComRestricoes(motor, st, mx, { temFim: false, limiteMs: 2000, ilsMs: 2000 });
  const seq = [0, ...o.ordem]; let km = 0, falhas = 0; for (let i = 1; i < seq.length; i++) { const l = motor.rota(st[seq[i - 1]].lat, st[seq[i - 1]].lon, st[seq[i]].lat, st[seq[i]].lon); if (!l) falhas++; else km += l.metros / 1000; }
  res[modo ? 'novo' : 'antigo'] = { km100: +km.toFixed(1), semCaminho: falhas }; }
console.log(JSON.stringify(res));
