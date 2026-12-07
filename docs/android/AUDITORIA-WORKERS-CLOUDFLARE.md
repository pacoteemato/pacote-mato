# Auditoria dos Workers e do consumo do Geoapify

## Como verifiquei (somente leitura)
- **Wrangler CLI:** instalado numa pasta temporária; `wrangler whoami` → **"não autenticado"**. Não fiz `wrangler login` (exige você autorizar no navegador) e não usei nenhum token. Logo **não consegui listar os Workers pela conta**.
- **Sondagem pública do `/health`** (somente GET, não consome crédito):
| Worker | Resposta | Conclusão |
|---|---|---|
| `holy-frog-272c.joaovitor250p.workers.dev` | 200, `service: pacote-emato-holy-frog-routing`, `providerConfigured: true` | **ATIVO e com a chave do Geoapify configurada** — é o único usado pelo app (6 referências no código) |
| `pacote-emato-rotas…workers.dev` | 404, idêntico a um nome que não existe | **Não está respondendo** (nunca implantado, apagado ou com workers.dev desativado). Só aparece no histórico antigo e no `wrangler.toml` |
| `pacote-emato-admin-gateway…workers.dev` | 404 idêntico | Não responde |
| `pacote-emato-billing-test…workers.dev` | 200, "Google Play Billing / TESTE", D1 com erro de consulta | Ativo, **não usa Geoapify** (é de cobrança de teste) |
Limite da sondagem: um Worker com workers.dev desativado (acessível só por rota de domínio próprio) também daria 404. **Só o painel confirma.**

## Quem consome Geoapify
Só o `holy-frog` (V79). Dentro dele há **um único ponto de saída**, `routingProviderFetch()`, usado por 3 chamadores (geocode/search, routeplanner, routing; o 2º `routing` "balanced" de fallback também passa por ele). O app web e o APK **nunca chamam o Geoapify direto** (nenhum `api.geoapify.com` em `js/`).
O arquivo `cloudflare/geocodificacao-worker.js` (`pacote-emato-rotas`) é uma cópia antiga com as mesmas 3 chamadas; se algum dia for implantado, deve ser regenerado com o mesmo guarda ou continuará desprotegido.

## Como nenhum caminho ignora o contador (preparado, NÃO implantado)
`scripts/gerar-worker-com-contador.cjs` gera `cloudflare/consumo/WORKER-HOLY-FROG-V79-COM-CONTADOR.txt`: troca `routingProviderFetch` por uma versão que **todo** acesso a `*.geoapify.com` reserva créditos no Durable Object antes de chamar (endpoint desconhecido = 5 créditos, conservador), **falha fechada** se o binding não existir, devolve 429 `{modo:'local'}` ao exceder, e tem `CONSUMO_MODO=observar` para um primeiro período só medindo. `tests/worker-com-contador.test.mjs` prova: sem binding → 0 chamadas; geocode = 1 crédito, rota de 12 pontos = 22; teto 2.700 respeitado e negadas **não chegam ao Geoapify**; outros hosts não contam.
Limites honestos: (1) o `uid` é o IP (`CF-Connecting-IP`), não o usuário autenticado; (2) um teste real só com `wrangler dev`; (3) a chave `GEOAPIFY_API_KEY` pode existir noutros lugares fora do Worker — **gere uma chave nova só para o Worker e revogue a antiga** no painel do Geoapify ao ativar; (4) é um arquivo gerado de 89 KB: o Worker ao vivo precisa ser comparado com o V79 do repositório antes (o ao vivo pode ter sido editado no painel).

## Onde você confere (3 minutos, sem custo)
1. **Cloudflare** → dash.cloudflare.com → *Workers & Pages* → lista de Workers. Anote os nomes (esperado: `holy-frog-272c`, `pacote-emato-billing-test`, talvez outros). Em cada um: *Settings → Variables and Secrets* (existe `GEOAPIFY_API_KEY`?) e *Metrics* (requisições/dia).
2. **Cloudflare** → *Billing → Subscriptions* = Workers **Free**; sem cartão em *Payment methods*.
3. **Geoapify** → myprojects.geoapify.com → seu projeto → *API Keys*: quantas chaves existem e *Statistics* (créditos por dia). Se o consumo diário for maior que o que o `holy-frog` explicaria, há outro uso da chave.
Se preferir que eu liste tudo, rode `npx wrangler login` no seu terminal (abre o navegador; você autoriza) e me avise: aí uso só comandos de leitura (`wrangler whoami`, `deployments list`) — sem apagar nem alterar nada.
