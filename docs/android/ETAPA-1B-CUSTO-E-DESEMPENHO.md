# Radian — custo zero e lentidão da roteirização (Etapa 1B)

Data: 2026-12-07 · Branch `android/migracao-nativa`. Nenhum serviço foi contratado, nenhum faturamento habilitado, nenhuma chamada real à API foi feita nesta etapa.

## 1. Causa real da lentidão (medida no código real, rede simulada)

`otimizarComparando` (js/roteirizacao/servico-rota.js) não faz uma otimização: faz **até ~10 cálculos de percurso completo + 2 a 3 planejamentos Geoapify** para comparar alternativas. Cada percurso é pedido em blocos de **12 pontos, um bloco por vez** (laço sequencial), cada um com retry de até 3 tentativas e timeout de 45 s.

Medição com `tests/bench/custo-otimizacao.cjs` (executa o servico-rota.js real; **contagens de requisições e créditos são exatas; o tempo é estimativa** com premissa de 700 ms por requisição de rota e 3 s + 40 ms/local por planejamento — substituir por medição em campo):

| Paradas | Requisições | Créditos Geoapify* | Tempo estimado ANTES | Tempo estimado DEPOIS (blocos em paralelo) |
|---|---|---|---|---|
| 10 | 9 | 360 | 11 s | 12 s |
| 20 | 14 | 660 | 28 s | 18 s |
| 50 | 42 | 1.820 | 52 s | 28 s |
| 100 | 32 | 2.620 | 47 s | 29 s |
| 200 | 59 | 5.220 | 81 s | 46 s |
| 300 | 86 | 7.820 | 114 s | 85 s |

*Créditos calculados com a regra publicada: Route Planner = n·min(n,10) por chamada; Routing = 1 crédito por trecho entre waypoints + 1 por trecho adicional com `details` (o Worker envia `details=instruction_details`). Fontes: [pricing-details](https://www.geoapify.com/pricing-details/), [pricing](https://geoapify.com/pricing). A regra do `details` e o cálculo exato por rota **não foram confirmados em uma cobrança real**.

**Consequência financeira (o achado mais importante):** o plano gratuito do Geoapify tem **3.000 créditos/dia e 5 req/s**, somando todos os usuários. Uma única otimização de 100 paradas consome ≈2.600 créditos; de 50 paradas, ≈1.800. Ou seja, com a arquitetura atual o gratuito comporta **cerca de 1 a 2 otimizações grandes por dia**, e além disso as chamadas passam a falhar (ou cobrar, se a conta estiver em plano pago — não verifiquei qual plano a conta usa; só você vê isso no painel do Geoapify).

Não medido ainda: geocodificação, renderização do mapa/pinos, tempo real de resposta do Worker/Geoapify, memória e bateria em aparelho. Isso exige instrumentação em campo.

## 2. Melhorias implementadas (seguras, gratuitas, testadas)

1. **Blocos do percurso em paralelo (limite 3) + teto global de 4 requisições simultâneas ao Worker.** Mesmo número de requisições e **resultado idêntico** (mesmos km nos benchmarks), menos espera. Ativo por padrão. Configurável: `routingBlockConcurrency`, `routingMaxConcurrent`.
2. **Modo econômico** (`modoEconomico:true`, desligado): 1 planejamento + 1 conferência em vez de até 10 percursos. Créditos (100 paradas): 2.620 → 1.410.
3. **Otimização local** (`otimizacaoLocal:true`, desligada): `js/roteirizacao/otimizador-local.js` — vizinho mais próximo + 2-opt + Or-opt, sem rede. A sequência é feita no aparelho; a rede viária é consultada **uma vez** só para traçar/medir o percurso final. Créditos (100 paradas): 2.620 → ~200 (≈13× menos); 50 paradas: 1.820 → ~100.
4. Testes: `tests/otimizador-local.test.cjs` (permutação válida, determinismo, ponto inicial/final, máximo de 2,63% acima do ótimo exato em instâncias de 7 paradas), incluído no CI. Os 8 testes existentes continuam passando.

Os modos 2 e 3 estão **desligados** porque mudam a forma de escolher a sequência e você pediu que o algoritmo atual só seja substituído depois de comprovado. Ligar = definir a flag em `PEMATO_MAP_CONFIG`.

### Benchmark do otimizador local (tests/bench/otimizador-local.bench.cjs; CPU i5-6300U; coordenadas sintéticas da Grande SP)

| Paradas | Tempo | Meta | Km local* | Km vizinho próximo | Km ordem importada |
|---|---|---|---|---|---|
| 20 | 3 ms | ≤1 s ✔ | 74,9 | 91,6 | 252,6 |
| 50 | 9 ms | ≤2 s ✔ | 145,9 | 172,3 | 559,6 |
| 100 | 13 ms | ≤3 s ✔ | 180,6 | 216,9 | 1.170,7 |
| 200 | 8 ms | ≤5 s ✔ | 256,2 | 297,2 | 2.338,7 |
| 300 | 31 ms | ≤10 s ✔ | 318,4 | 373,0 | 3.910,5 |

*Estimativa haversine×1,3, **não distância viária real**. **Limitação importante:** não comparei com a qualidade do Route Planner real do Geoapify (sem chamar a API e sem endereços reais, não há como medir). Também não considera sentido de via, conversões nem restrições; por isso é sempre marcado `provisoria:true` e a distância/tempo finais continuam vindo do serviço de rotas. Falta o benchmark comparativo em campo (mesmos endereços, ambos os métodos) antes de torná-lo padrão.

## 3. Limites gratuitos verificados (fontes oficiais)

| Serviço | Limite gratuito | Observação | Fonte |
|---|---|---|---|
| Geoapify | 3.000 créditos/dia, 5 req/s | uso comercial: atribuição exigida (confirmar nos termos atuais) | [pricing](https://geoapify.com/pricing) |
| Firebase Spark (Firestore) | 50 mil leituras, 20 mil gravações, 20 mil exclusões por dia | Spark não cobra; o excedente é bloqueado. Auth por e-mail/Google sem limite de usuários (SMS é diferente) | [planos](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) |
| Cloudflare Workers Free | 100 mil requisições/dia, 10 ms de CPU por chamada | excedeu → erro 1027, sem cobrança | [limites](https://developers.cloudflare.com/workers/platform/limits) |
| OpenFreeMap | sem limites declarados, uso comercial permitido | mantido por doações, **sem SLA**; termos podem mudar | [openfreemap.org](https://openfreemap.org), [ToS](https://openfreemap.org/tos/) |
| GitHub Actions | gratuito em repositório público com runners padrão | o repositório é público | [docs](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| GitHub Releases | não consegui confirmar o limite de tamanho do APK nesta consulta | verificar antes da Etapa 7 | — |

**Plano do Firebase:** não consegui ver no console se o projeto está em Spark ou Blaze (só você vê). **Se estiver em Blaze, há cobrança possível**; recomendo conferir em Console > Uso e faturamento e manter Spark.

## 4. Riscos financeiros e proteções

- **Geoapify** é o único gargalo de custo/limite do desenho atual (seção 1). Mitigação já disponível: flags 2 e 3. Mitigação definitiva: roteamento/otimização no aparelho ou em infraestrutura gratuita (ver §5).
- **Proteção rígida contra cobrança:** só existe se o faturamento estiver desabilitado. Alertas de orçamento não bloqueiam. Mantenha o Geoapify no plano Free sem cartão e o Firebase no Spark.
- **NÃO implementado ainda (honestidade):** contadores globais/por usuário com alertas 70/85/95%, bloqueio preventivo antes da franquia, e cache de rotas no Worker. O contador global **precisa viver no Worker** (um contador só no app não enxerga os outros usuários) e exige alterar e publicar o Worker, o que você não autorizou. O desenho: contador diário em Cloudflare KV/Durable Object (gratuito dentro dos limites; a conferir), recusa com mensagem amigável a 95%, e o app cai para a sequência local.
- **Firebase:** auditoria de listeners duplicados, leituras e gravações **ainda não realizada** (exige revisão de app.js, 7,4 mil linhas).

## 5. Motores avaliados (apenas análise; nada instalado)

Sem benchmark local próprio, estas são avaliações técnicas gerais, **a validar** antes de decidir:

- **Mapa:** manter MapLibre (Native no Android). Mapsforge/VTM são alternativas maduras mas sem estilo vetorial compatível com o atual; sem vantagem comprovada.
- **Roteamento no aparelho:** GraphHopper Core (Java, roda em Android, grafos regionais em arquivo) e Valhalla (C++/NDK, tiles regionais) são os candidatos viáveis; OSRM exige servidor. O tamanho do grafo de SP e o consumo de RAM precisam ser medidos num aparelho intermediário.
- **Otimização:** heurística local (já implementada) é suficiente para a sequência; VROOM/OR-Tools só compensam com servidor ou NDK.
- **Servidor próprio:** descartado (R$ 0). Qualquer motor roda no celular ou não roda.

## 6. Próximos passos propostos

1. Você decide se liga `otimizacaoLocal` em teste (recomendo testar em uma rota real sua e comparar km/tempo com o modo atual).
2. Instrumentar tempos reais no app (geocodificação, Worker, render) e coletar numa rota real.
3. Com autorização para alterar o Worker: contador de consumo + limite 95%.
4. Protótipo de roteamento offline (GraphHopper) para São Paulo, medindo APK/RAM/bateria em aparelho físico.
5. Etapa 2 (base Android) após as decisões pendentes da Etapa 1.
