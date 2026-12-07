'use strict';
// Protocolo do Web Worker do Radian Engine rodado em Node (simula self/importScripts): abrir → calcular com restrições → inserir → projetar.
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('fs'), path = require('path'), E = require('../js/engine/radian-engine.js');
const N = 10, id = (i, j) => 1 + i * N + j, el = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) el.push({ type: 'node', id: id(i, j), lat: -23.5 + i * 0.0012, lon: -46.7 + j * 0.0012 });
let w = 1; for (let i = 0; i < N; i++) el.push({ type: 'way', id: w++, nodes: Array.from({ length: N }, (_, j) => id(i, j)), tags: { highway: 'residential', name: 'Rua ' + i } });
for (let j = 0; j < N; j++) el.push({ type: 'way', id: w++, nodes: Array.from({ length: N }, (_, i) => id(i, j)), tags: { highway: 'tertiary', name: 'Av ' + j } });
const bytes = E.serializarGrafo(E.construirGrafo({ elements: el })), msgs = [], dir = path.join(__dirname, '../js/engine');
const ctx = vm.createContext({ console, Float64Array, Uint8Array, Math, Date, Number, Object, Array, Map, Set, Error, String, JSON, Infinity, Uint32Array, Int32Array, Float32Array, Uint16Array, Int16Array, DataView, ArrayBuffer, Symbol, isFinite, isNaN, parseInt, parseFloat, Boolean, Promise, TextDecoder, TextEncoder });
ctx.self = ctx; ctx.window = ctx; ctx.globalThis = ctx; ctx.postMessage = m => msgs.push(m);
ctx.importScripts = (...fs_) => { for (const f of fs_) { const alvo = [dir, path.join(dir, '../mapa')].map(d => path.join(d, f)).find(fs.existsSync); vm.runInContext(fs.readFileSync(alvo, 'utf8'), ctx, { filename: f }); } };
vm.runInContext(fs.readFileSync(path.join(dir, 'engine-worker.js'), 'utf8').replace("'use strict';", ''), ctx, { filename: 'engine-worker.js' });
const enviar = m => { msgs.length = 0; ctx.self.onmessage({ data: m }); return msgs.filter(x => x.ok !== undefined).pop(); };
let r = enviar({ id: 1, tipo: 'abrir', bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }); assert.ok(r && r.ok, 'abrir: ' + JSON.stringify(r));
const P = (i, j) => ({ lat: -23.5 + i * 0.0012 + 0.0001, lon: -46.7 + j * 0.0012 + 0.0001 }), pts = [P(0, 0), P(7, 8), P(2, 1), P(5, 5), P(8, 2), P(3, 7), P(9, 9), P(1, 4)];
r = enviar({ id: 2, tipo: 'calcular', pts, temFim: false, limiteMs: 300, ilsMs: 100, fixas: { 3: 2 }, prioritarias: [6, 7] }); assert.ok(r.ok && r.cobre, 'calcular: ' + JSON.stringify(r).slice(0, 120));
assert.equal(r.ordem[1], 3, 'parada 3 fixa na posição 2'); const livres = r.ordem.filter(i => i !== 3); assert.deepEqual(new Set(livres.slice(0, 2)), new Set([6, 7]), 'prioritárias vêm primeiro'); assert.equal(r.legs.length, 7);
r = enviar({ id: 3, tipo: 'inserir', pts: pts.slice(0, 5), ordem: [1, 2, 3, 4], novo: P(6, 6) }); assert.ok(r.ok && r.r && r.r.posicao >= 0, 'inserir');
r = enviar({ id: 4, tipo: 'projetar', lat: pts[1].lat, lon: pts[1].lon, raio: 50, rumo: -1 }); assert.ok(r.ok, 'projetar');
r = enviar({ id: 5, tipo: 'tracar', pts: [pts[0], pts[3], pts[1]] }); assert.ok(r.ok && r.cobre && r.legs.length === 2 && r.legs[0].passos.length > 0, 'tracar (recálculo da navegação) devolve trechos com manobras');
console.log('PASSOU: protocolo do Web Worker (abrir, calcular com fixas/prioritárias, inserir, projetar, tracar).');
{ // inserção respeita limites de posição (fixas/prioridades)
  const r2 = enviar({ id: 6, tipo: 'inserir', pts: pts.slice(0, 6), ordem: [1, 2, 3, 4, 5], novo: P(4, 4), minPos: 3, maxPos: 4 });
  assert.ok(r2.ok && r2.r && r2.r.posicao >= 3 && r2.r.posicao <= 4, 'posição dentro dos limites: ' + JSON.stringify(r2.r));
  console.log('PASSOU: inserção com limites de posição.');
}
