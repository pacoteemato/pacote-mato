# Radian Engine — prova de conceito (roteamento e otimização locais)

Branch `android/migracao-nativa`. **Não publicado, não ativado para nenhum usuário.** Custo: R$ 0 (nenhum serviço contratado; nenhuma chamada à API Geoapify; uma única consulta pública pequena ao Overpass para obter o recorte do OSM).

## 1. O que foi construído

`js/engine/radian-engine.js` (módulo único, sem dependências, roda em navegador/WebView/Node; porta direta para Kotlin):
- Grafo viário direcionado a partir de dados do OpenStreetMap, **perfil moto**: mão única (`oneway`, rotatórias, rodovias), acesso (`motorcycle`/`motor_vehicle`/`access`), classes de via e `maxspeed`.
- **Dijkstra por arestas**: respeita **restrições de conversão** (`no_*` e `only_*`, com exceção `except=motorcycle`) e proíbe retorno em U (exceto beco sem saída).
- **Matriz de tempo e distância reais**, assimétrica (A→B ≠ B→A).
- Rota com geometria e **nomes das ruas** (base para o curva a curva).
- Maior componente fortemente conexa: só nós dela viram ponto de parada (evita paradas inalcançáveis em becos/ilhas).
- Sequenciamento sobre a matriz viária: vizinho mais próximo + Or-opt + 2-opt dirigido (com somas de prefixo, O(1) por avaliação).
- Testes: `tests/radian-engine.test.cjs` (mão única, acesso, calçada, restrição que força desvio, `only_*`, exceção moto, matriz assimétrica) — incluído no CI. Os 8 testes anteriores + `otimizador-local` + `ab-local` continuam passando.
- `scripts/baixar-osm-recorte.cjs`: baixa um recorte pequeno do OSM (limite 20 km²). Dados ficam fora do Git (`dados-osm/`).

## 2. Dados usados

Recorte Pinheiros/Vila Madalena, São Paulo (≈2,8 MB de JSON do Overpass, 3.524 vias, 221 relações de restrição): 11.461 nós, 17.560 arestas direcionadas, 184 restrições de conversão aplicadas. Construção do grafo: ~130 ms, ~10 MB de heap. Paradas dos testes: **pontos sintéticos aleatórios** da malha (sem dados pessoais). Fonte e licença: © contribuidores do OpenStreetMap, ODbL (atribuição obrigatória no app).

Sanidade do modelo: em 296 pares aleatórios, a razão distância-pela-rua / linha reta teve mediana **1,52** (p10 1,24; p90 2,11) e velocidade média mediana 29,7 km/h. **A aproximação "haversine × 1,3" usada pelo otimizador local anterior subestima a distância real neste bairro** (morros, mãos únicas, conversões proibidas).

## 3. Resultados (mesmos dados e restrições; `tests/bench/engine-poc.bench.cjs`, i5-6300U, Node 24)

Tempo de viagem total da sequência, avaliado **na malha viária real** (sem tempo de parada):

| Paradas | Matriz (ms) | Otimização (ms) | B: otimizador local (haversine) | C: Radian Engine | Ganho C vs B | Vizinho próximo viário | Ordem importada |
|---|---|---|---|---|---|---|---|
| 20 | 112 | 1 | 50 min | 44 min | 11,5% | 47 | 99 |
| 50 | 367 | 20 | 93 | 82 | 11,6% | 90 | 258 |
| 80 | 488 | 5 | 153 | 126 | 17,7% | 150 | 419 |
| 100 | 414 | 17 | 171 | 142 | 17,2% | 157 | 559 |
| 150 | 586 | 3 | 237 | 167 | 29,6% | 191 | 752 |
| 200 | 855 | 7 | 286 | 211 | 26,5% | 239 | 1021 |
| 300 | 1258 | 11 | 370 | 240 | 35,0% | 271 | 1546 |
| 500 | 2445 | 42 | 548 | 323 | 41,1% | 355 | 2587 |

Distância (km), B → C: 20 paradas 21,8→18,7; 100: 72,6→62,1; 300: 155,6→100,7; 500: 227,2→135,1. Pares inalcançáveis: 0 em todos os casos. Memória: heap total ≤ 40 MB.

**Leitura honesta dos resultados**
- **Meta de tempo atingida localmente:** 100 paradas = ~0,43 s (matriz + otimização), 500 paradas = ~2,5 s — **neste recorte pequeno**, sem rede, sem custo.
- C otimiza exatamente a métrica com que é avaliado; a comparação mostra que usar a **malha viária real** na decisão vale muito (11–41% de tempo a menos que ordenar por linha reta), mas **não prova** que seja melhor que o Geoapify: o modelo (velocidades por classe de via, sem trânsito/semáforos) é uma simplificação e **não foi validado contra tempos reais** nem contra o planejador do Geoapify (A) ou OSRM/Valhalla (D) — não medidos (A exigiria chamadas à API de produção, que você vetou; D exigiria instalar e preparar dados). **Não declaro o Engine superior; declaro viável e promissor.**
- Densidade irreal: 500 paradas em ~8 km² é muito mais denso que uma rota real; distâncias reais maiores aumentam o custo de cada Dijkstra.
- **Escala não provada:** a Grande SP tem dezenas de vezes mais arestas. A abordagem atual (um Dijkstra por parada, sem Contraction Hierarchies) cresce com o tamanho do grafo; para a metrópole serão necessários: grafo por região baixada, CH (ou ALT) e matriz esparsa com k vizinhos + corte por tempo. Isso é a próxima fase e precisa ser medido em aparelho físico.
- Não medidos: bateria; RAM e tempo em Android; consumo de armazenamento do grafo regional (estimativa só após converter para formato binário).

## 4. Motores existentes avaliados (pesquisa; nada instalado)

| Motor | Licença (verificada nas fontes abaixo) | Roda no celular? | Observação |
|---|---|---|---|
| [Valhalla](https://github.com/valhalla/valhalla) + [valhalla-mobile](https://github.com/Rallista/valhalla-mobile) | MIT | **Sim** (C++/NDK, tiles regionais no aparelho; roteamento e map-matching offline) | Candidato mais forte para navegação curva a curva offline; custo: binário nativo e preparo de tiles (`valhalla_build_tiles` a partir de extrato `.pbf`). Tamanho dos tiles do Brasil/SP **não verificado**. |
| [GraphHopper](https://github.com/graphhopper/graphhopper) | Apache 2.0 | Possível, mas **suporte oficial Android descontinuado** (pesquisa: fórum do projeto); problemas com scoped storage | Não recomendado como base nova. |
| [BRouter](https://github.com/abrensch/brouter) | **Conflitante nas fontes (MIT vs GPLv3)** — conferir o LICENSE do repositório antes de qualquer uso | Sim (Android, segmentos .rd5 por região) | Foco em bicicleta/perfis; tamanhos por região a verificar. |
| OSRM, VROOM, OR-Tools, jsprit | **Não verifiquei licenças nesta rodada** (de memória: BSD/Apache, mas não confirmado) | OSRM/VROOM: servidor; OR-Tools: NDK pesado; jsprit: Java | Exigem servidor ou NDK; sem ganho comprovado sobre a heurística atual. |
| MapLibre Native | não reverificado | Sim | Render de mapa, não roteamento. Mantido como plano. |
| Mapsforge/VTM | não avaliado a fundo | Sim | Sem vantagem comprovada. |

Recomendação provisória: **manter o Radian Engine (Kotlin/JS) para matriz e sequenciamento** e **avaliar Valhalla-mobile para geometria e instruções curva a curva** após medir tamanho de tiles e RAM de SP num aparelho intermediário. Decidir só com números.

## 5. Arquitetura por escala (honesta)

| Função | Onde roda | Custo por requisição | Observação |
|---|---|---|---|
| Sequenciamento, matriz, rota, recálculo | Celular (Engine) | R$ 0 | Depende do grafo da região já baixado |
| Distribuição do grafo regional | GitHub Releases/Pages (arquivo estático) | R$ 0 dentro dos limites do GitHub | Tamanho do arquivo de SP não medido; tráfego de 1.000 usuários baixando N MB precisa ser conferido nos termos |
| Mapa (tiles) | OpenFreeMap (sem SLA) ou PMTiles próprio em arquivo estático | R$ 0 | OpenFreeMap depende de doações; ter plano B |
| Geocodificação | Geoapify (3.000 créditos/dia, global) + coordenadas do arquivo importado + cache local | limitada | **Principal gargalo restante.** Offline exige base de endereços (OSM no Brasil tem cobertura irregular de número de casa) — qualidade ainda não avaliada |
| Auth/dados | Firebase Spark | R$ 0 até 50 mil leituras/20 mil gravações por dia | Em 1.000 usuários, sincronização precisa ser econômica |
| Pagamentos | Mercado Pago | taxa por transação | Fora do escopo de custo de infraestrutura |

- **10 usuários:** tudo cabe nas franquias com folga se o roteamento for local.
- **100 usuários:** roteamento local OK; geocodificação (3.000 créditos/dia) passa a ser o limite — exige reaproveitar coordenadas, cache e correção manual.
- **1.000 usuários:** **não é possível garantir R$ 0 sem trabalho adicional**: geocodificação e limites do Firebase/GitHub precisam ser medidos; o controle de consumo central (abaixo) vira obrigatório.

## 6. Controle central de consumo — **ainda não implementado**

Um contador global só pode existir no servidor (Worker), e alterá-lo/publicá-lo exige sua autorização expressa. Proposta pronta para implementar após o OK: contador diário (Cloudflare KV/Durable Objects, a confirmar se cabe no plano gratuito) por rota e por usuário; alertas a 70/85/95%; recusa preventiva a 95% (margem de segurança) com fallback automático para o Engine local; cache por endereço normalizado. Não fiz novos testes na sua API de produção.

## 7. Próximos passos

1. Você valida o modelo: eu comparo o Engine com uma rota real sua (tempo/distância que o app já mostrou) — sem gastar créditos além do que já foi calculado.
2. Escala: formato binário do grafo + CH/ALT + matriz esparsa; medir em celular físico (Motorola/Xiaomi).
3. Curva a curva: gerar manobras a partir da geometria + nomes de ruas (já disponíveis) e/ou Valhalla-mobile.
4. Recálculo parcial (concluir/adicionar/remover) usando a matriz em cache.
5. Geocodificação: reaproveitar coordenadas importadas, CEP, correção no mapa; medir qualidade OSM no Brasil.
6. Autorizar o contador de consumo no Worker.
7. Integrar o Engine à casca Android (Kotlin) quando a Etapa 2 for aprovada.
