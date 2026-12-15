# Pontos de entrega compartilhados

**Situação (15/12/2026):** o banco D1 `radian-pontos` e o Worker `https://radian-pontos.joaovitor250p.workers.dev` estão **publicados** na conta Cloudflare do dono (plano grátis), por autorização dele. O segredo `SAL_DISPOSITIVO` foi gerado ao acaso e guardado só no Cloudflare. Testado ao vivo: delta 200, origem estranha 403, corpo inválido 400, rota inexistente 404, envio válido 200 (linha de teste apagada depois; banco vazio). O app da **branch** aponta para ele (`PEMATO_PONTOS_URL` em `index.html`); o **site de produção (main) e a Play não foram alterados**.
Para desfazer: `npx wrangler delete` na pasta `cloudflare/pontos` e esvaziar `PEMATO_PONTOS_URL`.

(O texto abaixo foi escrito antes da publicação.)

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

## Lado do app (feito, DESLIGADO)
- `js/geocoder/aprendizado-ponto.js`: detecta a parada pelo GPS (parado ≥ 20 s, a até 25 m, velocidade < 1,5 m/s, GPS melhor que 30 m), liga a parada a UMA entrega da rota (a até 80 m; duas entregas diferentes coladas = ambíguo, descarta), **confere com o motor que o local está na rua do endereço** (senão descarta), guarda numa fila local e envia em lote (mínimo 5 pontos ou 15 min), só pontos novos ou diferentes do que a base já tem.
- Não depende de marcar "entregue". Sem rua conferida pelo motor, **não aprende** (por isso só o app nativo aprende; o site só recebe).
- Recebe os pontos compartilhados (`/pontos/delta`) e o geocoder usa o ponto compartilhado (2+ aparelhos) antes de qualquer estimativa.
- Fica **inerte**: `PEMATO_PONTOS_URL` está vazio, então nada é enviado nem baixado. Só liga depois que o Worker for publicado e o endereço dele for colocado ali.
- Para o Worker, o que sai do aparelho é só `{v, d, itens:[{k,la,lo}]}`: chave rua|número|CEP, coordenada e o id anônimo. O teste confere que o endereço completo não sai.
- Teste: dois "celulares" falam com o Worker real (SQL em memória). Um bug foi achado e corrigido nesse teste: o gerador do id anônimo devolvia sempre o mesmo id quando faltava `crypto`.

## O que ainda NÃO está feito
1. **Publicar** o D1 e o Worker e preencher `PEMATO_PONTOS_URL`: só com a sua autorização e feito por você (conta Cloudflare).
2. **Abuso (parcialmente resolvido):** por rede há um teto de 25 aparelhos diferentes e 1.500 pontos por dia (429 depois disso). A rede vira um código de 1 dia (IP + dia + segredo), apagado no dia seguinte; o IP não é guardado. Isso barra criar centenas de "aparelhos" num mesmo lugar, mas **não** barra quem usa muitas redes (celular com troca de IP, VPN). Fica o risco residual; a regra de 2+ aparelhos concordando e o teto diário por aparelho (200) continuam valendo.
3. **Política de privacidade:** o texto foi escrito em `politica-privacidade.html` (seção 4), na branch, **sem publicar**. Precisa da sua revisão (ou de um advogado) antes de ir ao ar. O entregador **pode desligar** o envio em Configurações ("Ajudar a melhorar os pontos de entrega", ligado por padrão): desligado, nada é detectado nem enviado e a fila é apagada. Ele continua recebendo os pontos dos outros. Padrão ligado é decisão sua: se preferir exigir consentimento antes, é só mudar para desligado por padrão.
4. **Nada foi testado em celular nem no Cloudflare real.** A parada por GPS foi testada só com dados simulados; o limite de 20 s / 25 m pode precisar de ajuste na rua de verdade (trânsito parado perto do endereço pode contar como entrega: a regra de 2+ aparelhos reduz, não elimina).
5. O site (PWA) não aprende porque não tem o motor para conferir a rua.
