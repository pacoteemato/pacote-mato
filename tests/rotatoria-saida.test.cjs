'use strict';
// Rotatória: a navegação do motor próprio fala UMA instrução ("Na rotatória, pegue a 2ª saída para Rua Norte") em vez de várias curvas seguidas.
const assert = require('node:assert/strict'); const E = require('../js/engine/radian-engine.js'), M = require('../js/engine/manobras.js');
const r = 0.0003, n = (id, lat, lon) => ({ type: 'node', id, lat, lon }), via = (id, nodes, tags) => ({ type: 'way', id, nodes, tags: Object.assign({ highway: 'secondary' }, tags) });
const osm = { elements: [
  n(1, -r, 0), n(2, 0, r), n(3, r, 0), n(4, 0, -r),                      // rotatória (anti-horária, como no Brasil): S → L → N → O → S
  n(11, -4 * r, 0), n(12, 0, 4 * r), n(13, 4 * r, 0), n(14, 0, -4 * r),  // braços
  via(100, [1, 2, 3, 4, 1], { junction: 'roundabout' }),
  via(101, [11, 1], { name: 'Rua Sul' }), via(102, [2, 12], { name: 'Rua Leste' }), via(103, [3, 13], { name: 'Rua Norte' }), via(104, [4, 14], { name: 'Rua Oeste' }) ] };
const g = E.abrirGrafo(E.serializarGrafo(E.construirGrafo(osm))), motor = E.criarMotorDeGrafo(g); // passa pelo formato do pacote (.rgraph)
const passos = (la, lo) => M.gerar(motor.rota(-4 * r, 0, la, lo)).map(p => p.instruction);
let p = passos(4 * r, 0); let rt = p.filter(i => i.type === 'roundabout');
assert.equal(rt.length, 1, 'uma instrução só para a rotatória: ' + p.map(i => i.text).join(' | '));
assert.equal(rt[0].roundabout_exit, 2); assert.equal(rt[0].text, 'Na rotatória, pegue a 2ª saída para Rua Norte');
assert.ok(!p.some(i => i.type === 'turn'), 'sem "vire" dentro da rotatória');
p = passos(0, 4 * r); assert.equal(p.find(i => i.type === 'roundabout').roundabout_exit, 1, '1ª saída para a Rua Leste');
p = passos(0, -4 * r); assert.equal(p.find(i => i.type === 'roundabout').roundabout_exit, 3, '3ª saída para a Rua Oeste');
assert.equal(M.gerar(motor.rota(-4 * r, 0, 4 * r, 0), { idioma: 'en' }).find(x => x.instruction.type === 'roundabout').instruction.text, 'At the roundabout, take exit 2 onto Rua Norte');
// pacote antigo (sem bandeiras): continua como antes, sem "roundabout"
const velho = { ...g, eFlag: new Uint8Array(g.eDe.length) }; const m2 = E.criarMotorDeGrafo(velho);
assert.ok(!M.gerar(m2.rota(-4 * r, 0, 4 * r, 0)).some(x => x.instruction.type === 'roundabout'));
console.log('PASSOU: rotatória vira uma instrução com o número da saída (pt/en); pacote antigo segue igual.');
{ // a frase que o app fala para essa instrução
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), nav = fs.readFileSync(path.join(__dirname, '../js/navegacao/navegacao.js'), 'utf8');
  const a = nav.indexOf('  function tipoGeoapifyNormalizado(inst)'), b = nav.indexOf('  function indiceGlobalInstrucao(inst, campo)', a), ctx = {}; ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(nav.slice(a, b).replace(/^  /gm, '') + '\nthis.F=fraseManobra;this.M=tipoVisualManobra;', ctx);
  const inst = M.gerar(motor.rota(-4 * r, 0, 4 * r, 0)).find(x => x.instruction.type === 'roundabout').instruction;
  assert.equal(ctx.F(inst, { comRua: true, pontuar: true }), 'Na rotatória, pegue a 2ª saída para Rua Norte.'); assert.equal(ctx.M(inst), 'rotatoria_saida');
  console.log('PASSOU: o app fala e desenha a saída da rotatória.');
}
