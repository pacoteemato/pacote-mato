# Pontos de entrega compartilhados (estrutura pronta, NADA publicado)

**Objetivo:** quando vários entregadores confirmam a mesma porta, o ponto fica certo para todos. Custo R$ 0 (Cloudflare Workers + D1, plano grátis).

## O que existe na branch
- `cloudflare/pontos/schema.sql` — 3 tabelas: `pontos` (promovidos), `confirmacoes` (1 linha por endereço e aparelho), `limite_diario`.
- `cloudflare/pontos/worker.mjs` — `POST /pontos/confirmar` (recebe até 40 pontos) e `GET /pontos/delta?desde=` (devolve só os já promovidos, em cache de 5 min).
- `cloudflare/pontos/wrangler.exemplo.toml` — exemplo; **não aplicado**, sem ids reais.
- `js/geocoder/ponto-colaborativo.js` — a chave `rua normalizada|número|CEP` (igual no app e no Worker).
- `tests/pontos-colaborativos.test.cjs` — roda o SQL de verdade em memória (sem Cloudflare, sem rede).

## Regras
- Um ponto só é compartilhado quando **2 ou mais aparelhos diferentes** concordam a até 25 m. Um aparelho sozinho, ou repetindo, não conta.
- Quem marcou em outra rua (longe) não forma grupo e não muda nada. O ponto final é a mediana do grupo que concorda.
- Sem número ou sem CEP no endereço, o ponto não é compartilhado.
- Limite de 200 pontos por aparelho por dia; corpo de até 16 KB; só aceita coordenadas dentro do Brasil e chaves no formato esperado.
- Privacidade: não guarda IP, nome, telefone, e-mail nem o endereço completo. O aparelho é um sorteio anônimo guardado só como hash com sal secreto.

## Gasto do plano grátis (D1: 100.000 gravações e 5 milhões de leituras por dia)
Por envio: 1 gravação por ponto + 1 do limite diário + 1 se o ponto for promovido ou mudar. Repetir um ponto que não mudou não grava em `pontos`. O app deve mandar só pontos novos ou diferentes, em lote.

## O que ainda NÃO está feito
1. **Lado do app:** detectar a parada pelo GPS (parada de alguns segundos, na rua do endereço) e enviar o lote. Ainda não existe.
2. **Receber no app:** baixar o `delta` e aplicar por cima do geocoder (não implementado).
3. **Publicar:** criar o banco D1, colocar o segredo `SAL_DISPOSITIVO` e fazer o deploy. Só com a sua autorização e feito por você (precisa da sua conta).
4. **Abuso:** quem gerar muitos "aparelhos" falsos consegue forjar a concordância. A defesa por IP não foi montada para não guardar IP; fica como risco aberto, a tratar antes de publicar.
5. **LGPD:** texto da política de privacidade ainda precisa citar esse envio.
6. Nada disso foi testado no Cloudflare real nem em celular.
