# Teste de ponta a ponta: pacotes de um estado inteiro (Sergipe)

Medido no GitHub Actions (Node, runner gratuito de 7 GB), execução 49530752863, 15/12/2026. **Não é medida em celular.** Nada foi publicado. Custo R$ 0.
Dados: extrato público do Nordeste (espelho openstreetmap.fr; o site da Geofabrik recusou conexão a partir do GitHub), recorte retangular de Sergipe (pega um pedaço de BA e AL na borda). © contribuidores do OpenStreetMap (ODbL).

## Geração (tempo e memória)
| Etapa | Tempo | Memória pico |
|---|---|---|
| Baixar o extrato do Nordeste (447 MB) | **11 min** (o resto todo leva ~1 min) | - |
| Recortar as ruas de Sergipe | 17 s | 1,7 GB |
| Pacote da malha (`.rgraph`) | 10 s | 2,0 GB |
| Mapa visual (`.rtiles`) | 4 s | 1,4 GB |
| Endereços do OSM (`.rgeo2`) | 10 s | 0,5 GB |

## Pacotes gerados
| Pacote | Tamanho | Conteúdo |
|---|---|---|
| `se.rgraph` | **68 MB** (28 MB compactado) | 1,27 milhão de nós, 2,6 milhões de arestas |
| `se.rtiles` | **20 MB** | 29.661 tiles (z12–z15) |
| `se.rgeo2` | **0,1 MB** | só 6.850 endereços únicos com número, 1.346 ruas |

## Motor sobre o estado inteiro
- Abrir o pacote: **0,25 s**; memória após abrir 247 MB (pico 289 MB).
- Rota longa Aracaju → Itabaiana: **56,9 km / 72 min em 0,04 s** (estado conectado, sem erro).
- Otimizar na capital (perfil equilibrado): **100 paradas em 1,24 s** e **300 paradas em 4,08 s**, 0 trechos sem caminho.

## Endereços: o ponto fraco (resultado importante)
O OpenStreetMap tem **só 7.068 endereços** em Sergipe inteiro (2.642 em pontos + 4.426 em edificações) contra **2,86 milhões de edificações**: cerca de **0,25%** dos prédios têm endereço com número. Para geocodificar número de casa em Sergipe, o OSM sozinho **não serve**. Vale o IBGE (CNEFE), cuja licença de distribuição ainda não está confirmada, ou o aprendizado pelo GPS (pontos compartilhados).

Teste de "número ausente" sobre esses poucos endereços (amostra 2.000, só ruas com 6+ pontos, não representativa do estado): mediana 9 m, 61,5% até 25 m, mas 16% sem ponto utilizável e cauda longa (p90 729 m).

## O que isso diz sobre o Brasil inteiro (sem enfeitar)
- **Ruas e mapa visual escalam bem:** o estado inteiro gera em segundos e cabe no celular (88 MB no total para Sergipe, um dos menores estados).
- **Memória é o limite:** 2 GB para Sergipe. Estados grandes e densos (SP, MG, BA, RJ...) têm muito mais nós no retângulo; por extrapolação ficariam acima dos 7 GB do runner, então precisarão ser **divididos por região** (ou usar um leitor em duas passadas). Isso é estimativa, não foi medido.
- **O download domina o tempo:** 11 min para o Nordeste; o Brasil inteiro (2,1 GB) deve ser baixado uma vez e reaproveitado, ou baixar por macrorregião.
- **Endereços** variam muito por cidade; cobrir o país com número de casa depende da licença do CNEFE.
- Falta medir: um estado grande, a qualidade visual do mapa, e o tamanho dos pacotes para o Brasil todo.
