'use strict';
const assert = require('node:assert/strict'), D = require('../js/core/diagnostico.js');
const d = D.criar({ versao: '0.9-radian-teste', plataforma: 'Android 15', aparelho: 'Pixel 7', ramGB: 2, nucleos: 2, perfil: 'leve' });
d.registrarOtimizacao({ pontos: 200, geocodificacaoMs: 120, matrizMs: 3900, otimMs: 4300, totalMs: 8300, metros: 225600, tempoS: 29400, perfil: 'leve', exato: true, restricoes: { acrescimoPct: 12.34, endereco: 'Rua Secreta 10' }, endereco: 'Rua Secreta 10', lat: -23.5 });
for (let i = 0; i < 50; i++) { d.registrarGeocodificacao({ ms: 0.4 + i / 100, nivel: i % 7 ? 'alta' : 'baixa', ok: true, endereco: 'Av. Paulista 1000' }); d.registrarGps(5 + i % 40); }
d.registrarMemoria({ jsMB: 30, nativoMB: 180 }); d.registrarMemoria({ jsMB: 32, nativoMB: 190 }); d.evento('semGps'); d.evento('inexistente');
const r = d.relatorio(), j = JSON.stringify(r);
for (const proibido of ['Secreta', 'Paulista', '-23.5', '@', 'token', 'senha']) assert.ok(!j.includes(proibido), 'vazou: ' + proibido);
assert.equal(r.otimizacoes[0].paradas, 200); assert.equal(r.geocodificacao.consultas, 50); assert.equal(r.geocodificacao.porNivel.alta + r.geocodificacao.porNivel.baixa, 50); assert.ok(r.gps.precisaoMedianaM > 0 && r.gps.acima30mPct > 0);
assert.equal(r.memoria.nativoMB.max, 190); assert.equal(r.eventos.semGps, 1); assert.ok(d.texto().includes('200 paradas'));
console.log('PASSOU: diagnóstico (agregação e relatório sem dados pessoais).');
{ const v = D.criar({}).relatorio(); assert.equal(v.geocodificacao.p50Ms, null); assert.equal(v.gps.precisaoMedianaM, null); console.log('PASSOU: relatório vazio usa null (não 0).'); }

// testes guiados: só nomes fixos e números/enums seguros; texto livre é descartado; persistem via restaurarTestes
{ const assert = require('node:assert'), D = require('../js/core/diagnostico.js'), d = D.criar({ versao: 't' });
  d.registrarTeste('geocoder', { modo: 'nativo', ms: 12.345, consulta: 'Rua Fulano 123', ok: true, 'chave ruim': 1 }); d.registrarTeste('inventado', { a: 1 });
  const t = d.relatorio().testes; assert.strictEqual(t.length, 1); assert.strictEqual(t[0].ms, 12.35); assert.ok(!('consulta' in t[0]) && !JSON.stringify(t).includes('Fulano'));
  const d2 = D.criar({}); d2.restaurarTestes(t); assert.strictEqual(d2.relatorio().testes.length, 1); console.log('PASSOU: testes guiados anonimizados e restauráveis.'); }
