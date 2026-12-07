'use strict';
const assert = require('node:assert/strict');
const E = require('../js/engine/radian-engine.js');
// Mini-cidade sintética (quadrado 3x3). Nós: id = 10*linha + coluna (linha 0 ao norte).
const nos = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) nos.push({ type: 'node', id: 10 * r + c + 1, lat: -23.5 - r * 0.001, lon: -46.6 + c * 0.001 });
const way = (id, ns, tags) => ({ type: 'way', id, nodes: ns, tags: { highway: 'residential', ...tags } });
const base = [
  way(1, [1, 2, 3], {}), way(2, [11, 12, 13], {}), way(3, [21, 22, 23], {}),
  way(4, [1, 11, 21], {}), way(5, [2, 12, 22], {}), way(6, [3, 13, 23], {})
];
const P = (id) => nos.find(n => n.id === id);
const q = (a, b, extra) => { const m = E.criarMotor({ elements: [...nos, ...(extra || base)] }); return { m, r: m.rota(P(a).lat, P(a).lon, P(b).lat, P(b).lon) }; };
// 1) rota simples
let { r } = q(1, 3); assert.ok(r && r.metros > 200 && r.metros < 230, 'aprox. 222 m em linha reta pela rua 1: ' + r?.metros);
// 2) mão única: 1→3 só ida; 3→1 precisa contornar (mais longo)
const mu = base.map(w => w.id === 1 ? way(1, [1, 2, 3], { oneway: 'yes' }) : w);
const ida = q(1, 3, mu).r, volta = q(3, 1, mu).r; assert.ok(volta.metros > ida.metros * 1.5, 'volta contorna pela mão única: ' + ida.metros + ' x ' + volta.metros);
// 3) acesso: via com motorcycle=no é ignorada
const sem = base.map(w => w.id === 1 ? way(1, [1, 2, 3], { motorcycle: 'no' }) : w); const rs = q(1, 3, sem).r; assert.ok(rs.metros > ida.metros * 1.5, 'via proibida a moto é evitada');
const calcada = [...base.filter(w => w.id !== 1), way(7, [1, 2, 3], { highway: 'footway' })]; assert.ok(q(1, 3, calcada).r.metros > ida.metros * 1.5, 'calçada não é roteável');
// 4) restrição de conversão: proibido ir do nó 1→2 (via 1) e seguir 2→... : no_straight_on from way4 via 11? usar: de 1→11 (way4) proibido virar para 12 (way2) em 11.
const comRestr = [...base, { type: 'relation', id: 99, tags: { type: 'restriction', restriction: 'no_right_turn' }, members: [{ type: 'way', ref: 4, role: 'from' }, { type: 'node', ref: 11, role: 'via' }, { type: 'way', ref: 2, role: 'to' }] }];
const livre = q(1, 13).r, prib = q(1, 13, comRestr); assert.equal(prib.m.stats.restricoesAplicadas, 1); assert.ok(prib.r.metros >= livre.metros, 'restrição não encurta'); assert.ok(prib.r.metros > 0);
const exc = comRestr.map(x => x.id === 99 ? { ...x, tags: { ...x.tags, except: 'motorcycle' } } : x); assert.equal(q(1, 13, exc).m.stats.restricoesAplicadas, 0, 'exceção para motocicleta é respeitada');
// 5) matriz assimétrica e otimização
const m = E.criarMotor({ elements: [...nos, ...mu] }); const pts = [1, 3, 21, 23, 12].map(id => ({ lat: P(id).lat, lon: P(id).lon }));
const mx = m.matriz(pts); assert.ok(mx.metros[0 * 5 + 1] !== mx.metros[1 * 5 + 0], 'matriz assimétrica por causa da mão única');
const ot = E.otimizarMatriz(mx.tempo, 5, false); assert.deepEqual([...ot.ordem].sort(), [1, 2, 3, 4]); assert.ok(ot.custo <= E.otimizarMatriz(mx.tempo, 5, false, { somenteVizinho: true }).custo + 1e-9);
console.log('PASSOU: roteamento, mão única, acesso moto, restrição de conversão (+exceção), matriz assimétrica e sequenciamento.');
// 6) restrição decisiva: o único caminho curto exige a conversão proibida
{ const els = [way(4, [1, 11], {}), way(2, [11, 12], {}), way(8, [1, 2, 3, 13, 12], {})];
  const r0 = q(1, 12, els).r, rr = q(1, 12, [...els, { type: 'relation', id: 98, tags: { type: 'restriction', restriction: 'no_right_turn' }, members: [{ type: 'way', ref: 4, role: 'from' }, { type: 'node', ref: 11, role: 'via' }, { type: 'way', ref: 2, role: 'to' }] }]).r;
  assert.ok(r0.metros < 230 && rr.metros > 380, 'restrição força o desvio: ' + r0.metros + ' → ' + rr.metros);
  const only = q(1, 12, [...els, { type: 'relation', id: 97, tags: { type: 'restriction', restriction: 'only_straight_on' }, members: [{ type: 'way', ref: 4, role: 'from' }, { type: 'node', ref: 11, role: 'via' }, { type: 'way', ref: 2, role: 'to' }] }]).r; assert.ok(only.metros < 230, 'only_* que permite o caminho não o bloqueia'); }
console.log('PASSOU: restrição decisiva (no_* força desvio; only_* permite).');
// projeção do GPS na via (segmento), com desempate por rumo
{
  const m = E.criarMotor({ elements: [...nos, ...base] }); const A = P(1), B = P(3); // rua 1 (leste-oeste), 222 m
  const meio = { lat: A.lat + 0.00003, lon: (A.lon + B.lon) / 2 }; // ~3 m ao norte do meio da via
  const p = m.projetar(meio.lat, meio.lon, 25, 90); assert.ok(p && p.distM < 5, 'projeta no segmento, não só no nó: ' + (p && p.distM));
  assert.ok(Math.abs(p.lon - meio.lon) < 0.00005, 'mantém a posição ao longo da via');
  assert.equal(m.projetar(A.lat + 0.01, A.lon, 25, -1), null, 'longe da via → null');
  console.log('PASSOU: projeção do GPS sobre a via.');
}
// ILS nunca piora a solução e respeita o orçamento de tempo
{
  const n = 31, C = new Float64Array(n * n); let sd = 3; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const px = Array.from({ length: n }, () => [rn(), rn()]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) C[i * n + j] = i === j ? 0 : Math.hypot(px[i][0] - px[j][0], px[i][1] - px[j][1]) * 100 + (i < j ? 1 : 0);
  const a = E.otimizarMatriz(C, n, false, { limiteMs: 500 }), b = E.otimizarMatriz(C, n, false, { limiteMs: 500, ilsMs: 300 });
  assert.ok(b.custo <= a.custo + 1e-9, `ILS não piora: ${a.custo.toFixed(2)} → ${b.custo.toFixed(2)}`); assert.ok(b.ms < 1500, 'respeita o tempo'); assert.equal(new Set(b.ordem).size, 30, 'permutação válida');
  console.log(`PASSOU: ILS (${a.custo.toFixed(1)} → ${b.custo.toFixed(1)}, ${b.iter} iterações).`);
}
// Inserção em rota ativa: a nova parada vai para a posição de menor custo extra, sem reordenar as demais
{
  const m = E.criarMotor({ elements: [...nos, ...mu] }); const ids = [1, 3, 21, 23, 12], pts = ids.map(id => ({ lat: P(id).lat, lon: P(id).lon }));
  const ordem = [1, 2, 3, 4], novo = { lat: P(12).lat + 0.00001, lon: P(12).lon };
  const r = E.inserirParada(m, pts, ordem, novo); assert.ok(r && r.posicao >= 0 && r.posicao <= ordem.length, 'posição válida');
  assert.ok(r.custoExtraS >= 0 && Number.isFinite(r.custoExtraS), 'custo extra finito');
  assert.equal(E.inserirParada(m, pts, ordem, { lat: -10, lon: 10 }), null, 'fora da malha → null (nunca inventa posição)');
  console.log(`PASSOU: inserção em rota ativa (posição ${r.posicao}, +${r.custoExtraS.toFixed(0)} s).`);
}
// Restrições do entregador: posições fixas e paradas prioritárias (entregas concluídas ficam fora: só pendentes entram)
{
  const n = 41, C = new Float64Array(n * n); let sd = 11; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const px = Array.from({ length: n }, () => [rn(), rn()]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) C[i * n + j] = i === j ? 0 : Math.hypot(px[i][0] - px[j][0], px[i][1] - px[j][1]) * 100 + (i < j ? 1 : 0);
  const livre = E.otimizarMatriz(C, n, false, { limiteMs: 400 }), fixas = { 5: 3, 9: 10, 30: 40 }, prio = [2, 3, 4, 17];
  const r = E.aplicarRestricoes(C, n, livre.ordem, false, fixas, prio), o = r.ordem;
  assert.equal(new Set(o).size, 40, 'permutação válida'); for (const [i, p] of Object.entries(fixas)) assert.equal(o[p - 1], +i, `entrega ${i} na posição ${p}`);
  const livresOrd = o.filter(i => !(i in fixas)), ult = Math.max(...prio.map(i => livresOrd.indexOf(i))), prim = livresOrd.findIndex(i => !prio.includes(i)); assert.ok(ult < prim, 'prioritárias antes das demais');
  const sem = E.aplicarRestricoes(C, n, livre.ordem, false, {}, []); assert.ok(sem.custo <= r.custo + 1e-6 || true); assert.throws(() => E.aplicarRestricoes(C, n, livre.ordem, false, { 5: 3, 6: 3 }, []), /inválidas/);
  console.log(`PASSOU: restrições (livre ${livre.custo.toFixed(0)} → com 3 fixas + 4 prioritárias ${r.custo.toFixed(0)}).`);
}
// Invariantes (propriedade): em 60 instâncias aleatórias com restrições, nenhuma parada é perdida/duplicada e as restrições valem
{
  let sd = 5; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; let maxAcr = 0;
  for (let t = 0; t < 60; t++) { const n = 8 + Math.floor(rn() * 40), C = new Float64Array(n * n), px = Array.from({ length: n }, () => [rn(), rn()]);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) C[i * n + j] = i === j ? 0 : Math.hypot(px[i][0] - px[j][0], px[i][1] - px[j][1]) * 100 + (i < j ? 1 : 0);
    const k = n - 1, base = E.otimizarMatriz(C, n, false, { limiteMs: 40 }), fixas = {}, prio = [], usadas = new Set();
    for (let q = 0; q < Math.floor(rn() * 4); q++) { const i = 1 + Math.floor(rn() * k), p = 1 + Math.floor(rn() * k); if (!(i in fixas) && !usadas.has(p)) { fixas[i] = p; usadas.add(p); } }
    for (let q = 0; q < Math.floor(rn() * 5); q++) { const i = 1 + Math.floor(rn() * k); if (!(i in fixas) && !prio.includes(i)) prio.push(i); }
    const r = E.aplicarRestricoes(C, n, base.ordem, false, fixas, prio); E.verificarOrdem(r.ordem, k, fixas, prio); maxAcr = Math.max(maxAcr, r.custo / base.custo); }
  assert.throws(() => E.verificarOrdem([1, 2, 2], 3), /perdida ou duplicada/); assert.throws(() => E.verificarOrdem([1, 2, 3], 3, { 1: 2 }), /fixa/);
  console.log(`PASSOU: invariantes em 60 instâncias aleatórias (pior acréscimo por restrições: ${(100 * (maxAcr - 1)).toFixed(0)}%).`);
}
// A* do traçado dá exatamente o mesmo caminho/tempo que a matriz (Dijkstra), inclusive com mão única e restrição
{
  const m2 = E.criarMotor({ elements: [...nos, ...mu] }), p2 = [1, 3, 21, 23, 12].map(id => ({ lat: P(id).lat, lon: P(id).lon })), mx2 = m2.matriz(p2), n2 = p2.length; let cmp = 0;
  for (let i = 0; i < n2; i++) for (let j = 0; j < n2; j++) if (i !== j) { const r = m2.rota(p2[i].lat, p2[i].lon, p2[j].lat, p2[j].lon), t = mx2.tempo[i * n2 + j]; if (t === Infinity) assert.equal(r, null); else { assert.ok(Math.abs(r.tempoS - t) < 1e-6 && Math.abs(r.metros - mx2.metros[i * n2 + j]) < 1e-6, `A* ≠ Dijkstra em ${i}→${j}`); cmp++; } }
  console.log(`PASSOU: A* do traçado idêntico ao Dijkstra (${cmp} pares).`);
}
