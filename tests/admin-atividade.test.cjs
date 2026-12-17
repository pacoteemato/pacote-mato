// Painel do dono: entradas, saídas e pagamentos separados por pessoa.
const assert = require('node:assert');
const A = require('../admin/atividade.js');
const t = (h, m = 0, dia = 10) => new Date(2026, 11, dia, h, m).getTime();
const u = { whatsapp: '11999990000', entradasRecentes: [t(8), t(14), t(19)], saidasRecentes: [t(12), t(15, 30)], ultimoAcessoAppEm: t(19, 40) };
const s = A.sessoes(u);
assert.deepStrictEqual(s.map(x => [x.entrou, x.saiu]), [[t(19), 0], [t(14), t(15, 30)], [t(8), t(12)]]); // mais recente primeiro
assert.strictEqual(s[0].ultimaAtividade, t(19, 40));            // sem saída: mostra até quando esteve ativo
assert.strictEqual(s[0].duracaoMs, 40 * 60000);
assert.strictEqual(s[2].duracaoMs, 4 * 3600000);
assert.strictEqual(A.sessoes({ ultimoLoginEm: t(9), ultimaSaidaEm: t(10) })[0].saiu, t(10)); // contas antigas: usa os campos que já existiam
assert.deepStrictEqual(A.sessoes({}), []);
const pagamentos = [
  { whatsapp: '11999990000', plano: 'Mensal', valor: 29.9, timestamp: t(9, 0, 1) },
  { whatsapp: '5511999990000', plano: 'Semanal', valor: 9.9, timestamp: t(9, 0, 8) },   // mesmo número com 55 na frente
  { whatsapp: '11888887777', plano: 'Mensal', valor: 29.9, timestamp: t(9, 0, 2) }
];
const meus = A.pagamentosDe(u, pagamentos);
assert.strictEqual(meus.length, 2);
assert.strictEqual(meus[0].plano, 'Semanal');                    // mais recente primeiro
assert.ok(Math.abs(A.totalPago(meus) - 39.8) < 1e-9);
assert.strictEqual(A.resumo(u, pagamentos).ultimaSaida, t(15, 30));
assert.strictEqual(A.pagamentosDe({ whatsapp: '' }, pagamentos).length, 0);  // sem número não puxa pagamento de ninguém
assert.strictEqual(A.duracao(0), '—'); assert.strictEqual(A.duracao(90 * 60000), '1 h 30 min');
console.log('painel do dono, atividade por pessoa: ok');
