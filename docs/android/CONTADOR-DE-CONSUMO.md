# Contador de consumo (Cloudflare Durable Object) — preparado, NÃO publicado

Arquivos: `cloudflare/consumo/consumo.js`, `consumo-do.js`, `guarda.js`, `wrangler-consumo.exemplo.toml`.
Testes: `tests/consumo-worker.test.mjs`. O Worker em produção e o `wrangler.toml` atual **não foram alterados**.

## O que faz
- Conta créditos reais do Geoapify (fórmulas do custo por tipo de chamada) por dia e por mês, de forma atômica
  dentro de um Durable Object com SQLite (plano gratuito) — sem condição de corrida e sem depender de memória.
- Reserva antes da chamada, confirma/estorna depois (`reservar` → `concluir`); reserva preventiva de segurança.
- Alertas em 70/85/95 %, bloqueio preventivo antes do limite, controle por usuário, de duplicidade e de rajada.
- Registro de erros; ao atingir o limite responde 429 com `modo: 'local'` e o app cai para o Radian Engine local.
- **Falha fechada**: se o contador não responde, a chamada paga não é feita.

## Limites honestos
- Identidade (`uid`) enviada pelo cliente pode ser forjada: para controle por usuário confiável é preciso verificar o
  ID token do Firebase no Worker (não implementado aqui).
- Durable Objects no plano gratuito têm cotas diárias (requisições, linhas lidas/escritas); o contador usa poucas
  operações por chamada, mas a cota deve ser conferida no painel antes de ativar.
- Não é possível, daqui, confirmar que o faturamento está desativado no Geoapify/Cloudflare/Firebase: **somente você
  consegue verificar nos painéis** (Cloudflare: Workers & Pages → Plans = Free; Firebase: plano Spark; Geoapify: plano Free sem cartão).

## Para ativar (requer sua autorização — mexe no Worker em produção)
1. Copiar `wrangler-consumo.exemplo.toml` para o `wrangler.toml` (binding `CONSUMO` + migração do DO).
2. Envolver as chamadas pagas do Worker com `comGuarda(...)`.
3. Testar em `wrangler dev` e só então `wrangler deploy`.

## Testes (todos passam: `node tests/consumo-worker.test.mjs`)
Teto 2.700 + reserva 300 · alertas 70/85/95 uma vez cada · limite por usuário e rajada · duplicadas (10 idênticas simultâneas → 1 chamada paga) ·
300 requisições concorrentes (gasto nunca acima do teto) · reinicialização do DO (estado persistido, reserva órfã expira, virada de dia/mês) ·
indisponibilidade (exceção, HTTP 500, resposta não-JSON → falha fechada, nenhuma chamada paga) · erro do provedor devolve os créditos.
Limite honesto: simulamos a serialização do Durable Object; o comportamento real só se confirma com `wrangler dev` (gratuito) antes de qualquer deploy.

## Onde conferir que NÃO há cobrança automática (os nomes dos menus podem mudar; só você consegue ver estas telas)
| Serviço | Onde entrar | O que deve aparecer |
|---|---|---|
| **Firebase** | console.firebase.google.com → projeto `pacote-e-mato` → engrenagem ao lado de "Visão geral" → *Uso e faturamento* → *Detalhes e configurações* | Plano **Spark (sem custo)**. Se aparecer "Blaze", não faça nada sem me avisar. |
| **Google Cloud (do mesmo projeto)** | console.cloud.google.com → menu ☰ → *Faturamento* | "Este projeto não tem conta de faturamento" (ou nenhuma conta vinculada). Em *Orçamentos e alertas* nada é necessário no Spark. |
| **Cloudflare** | dash.cloudflare.com → *Workers & Pages* → *Plans* (ou *Billing* → *Subscriptions*) | Plano **Workers Free**; nenhuma assinatura paga; nenhum cartão obrigatório. Em *Billing → Payment methods* o ideal é vazio. |
| **Geoapify** | myprojects.geoapify.com → *Billing* / *Subscription* (e a página do projeto) | Plano **Free**, sem cartão; o painel mostra créditos usados no dia (limite 3.000/dia). Sem "pay-as-you-go" ativado. |
| **GitHub** | github.com → foto → *Settings* → *Billing and plans*; e na organização/repositório *Settings → Billing* | Plano **Free**; Actions dentro das 2.000 min/mês (repo público é ilimitado); *Spending limit* **$0** e *Budgets* sem "permitir cobrança adicional". |
| **Mercado Pago** | (é recebimento, não gasto de infraestrutura) | Apenas confira que não há tarifa mensal; tarifas por venda são do negócio. |
