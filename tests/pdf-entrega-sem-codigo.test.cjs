'use strict';
// Entrega do PDF com código ilegível: não some calada, não empresta o endereço para a vizinha, e endereço desconhecido não trava a rota.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8').replace(/\r\n/g, '\n');
const nomes = [...src.matchAll(/\n    function ([A-Za-z0-9_]+)\(/g)].map(m => m[1]), mapa = new Map();
const corpo = n => { const i = src.indexOf('\n    function ' + n + '(') + 1; return src.slice(i, src.indexOf('\n    }\n', i) + 7); };
const juntar = n => { if (mapa.has(n)) return; const c = corpo(n); mapa.set(n, c); for (const m of c.matchAll(/\b([A-Za-z0-9_]+)\b/g)) if (nomes.includes(m[1])) juntar(m[1]); };
const uso = ['extrairRegistrosPdfV71', 'extrairRegistrosPdfV73PorCodigo', 'mesclarRegistrosPaginaPdfV73', 'normalizarRegistrosPdfV73', 'reconstruirEntregasOriginaisV81']; uso.forEach(juntar);
const consts = [...src.matchAll(/\n    const ([A-Z_][A-Z0-9_]*PDF\w*) = [^\n]*/g)].map(m => m[0]).join('\n');
const f = new Function(consts + '\n' + [...mapa.values()].join('\n') + '\nreturn {' + uso.join(',') + '};')();
const pagina = linhas => { const it = [{ str: '#', x: 20, y: 800 }, { str: 'Address', x: 60, y: 800 }, { str: 'Notes', x: 480, y: 800 }];
  linhas.forEach(([n, e, c], i) => { const y = 770 - i * 30; it.push({ str: String(n), x: 20, y }, { str: e, x: 60, y }, { str: '10:' + (10 + i), x: 400, y }); if (c) it.push({ str: c, x: 480, y }); }); return it; };
const ler = linhas => { const it = pagina(linhas), r = f.normalizarRegistrosPdfV73(f.mesclarRegistrosPaginaPdfV73(f.extrairRegistrosPdfV73PorCodigo(it, 1, 600), f.extrairRegistrosPdfV71(it, 1, 600), []));
  return f.reconstruirEntregasOriginaisV81(r.map((x, i) => ({ ...x, _indice: i }))).map(e => ({ n: e.numeroOriginalPdf, rua: e.endereco, k: e.chaveFisica, q: e.codigos.length, sem: e.semCodigoLegivel })); };
const ok = n => 'BR26000000000' + n + 'A';

let r = ler([[1, 'Rua Azul, 10', ok(1)], [2, 'Rua Verde, 20', 'BR260000000002'], [3, 'Rua Preta, 30', 'ETIQUETA'], [4, 'Rua Branca, 40', ok(4)]]);
assert.deepEqual(r.map(x => [x.n, x.rua.split(',')[0], x.q, x.sem]), [[1, 'Rua Azul', 1, false], [2, 'Rua Verde', 0, true], [3, 'Rua Preta', 0, true], [4, 'Rua Branca', 1, false]]);
r = ler([[1, 'Rua Azul, 10', ok(1)], [2, 'Rua Verde, 20', ok(2)], [3, 'Rua Verde, 20', ok(3)]]);
assert.deepEqual(r.map(x => [x.n, x.q, x.sem]), [[1, 1, false], [2, 1, false], [3, 1, false]]); assert.equal(r[1].k, r[2].k, 'mesma parada continua junta');
r = ler([[1, 'Rua Azul, 10', ok(1)], [2, 'Setor Leste Chacara 31 Portao Verde', ok(2)], [3, 'Setor Leste Chacara 31 Portao Verde', ok(3)], [4, 'QNM 12 Conjunto A Casa 5', ok(4)]]);
assert.equal(r.length, 4, 'endereço fora do padrão não trava a rota'); assert.ok(/Chacara 31/.test(r[1].rua), 'mostra o texto do PDF: ' + r[1].rua); assert.equal(r[1].k, r[2].k); assert.notEqual(r[2].k, r[3].k);
console.log('PASSOU: entrega sem código legível aparece no aviso, a vizinha fica com o próprio endereço e endereço desconhecido não trava a rota.');
