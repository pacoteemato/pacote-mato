# Pacotes de 5 regiões metropolitanas (execução 49541768563, 15/12/2026)

> **Atenção (16/12/2026):** a precisão de endereço abaixo foi medida com endereços da própria base do OSM e ficou muito otimista. Ver [RELATORIO-CNEFE-CAPITAIS.md](RELATORIO-CNEFE-CAPITAIS.md).

Medido no GitHub Actions (Node, runner de 16 GB), 5 tarefas em paralelo. **Não é medida em celular.** Nada foi publicado. Custo R$ 0. Dados © contribuidores do OpenStreetMap (ODbL). Pacotes só de OSM (sem CNEFE).

## Pacotes gerados
| Região | Recorte | Ruas (.rgraph) | Mapa visual (.rtiles) | Endereços OSM (.rgeo2) | Nós da malha |
|---|---|---|---|---|---|
| São Paulo | 77×61 km | **74,7 MB** (35 MB gz) | 34,3 MB | 1,5 MB (156 mil) | 1,50 milhão |
| Rio de Janeiro | 42×77 km | 28,2 MB (13 MB gz) | 14,5 MB | 0,3 MB (21 mil) | 0,56 milhão |
| Belo Horizonte | 39×31 km | 13,4 MB (6 MB gz) | 8,0 MB | 0,2 MB (11 mil) | 0,26 milhão |
| Recife | 33×31 km | 14,5 MB (6 MB gz) | 6,7 MB | 0,7 MB (82 mil) | 0,28 milhão |
| Curitiba | 39×39 km | 14,1 MB (6 MB gz) | 8,5 MB | 2,5 MB (307 mil) | 0,27 milhão |

## Geração (tempo e memória)
| Região | Baixar | Recortar | Malha | Mapa | Memória pico (malha) |
|---|---|---|---|---|---|
| São Paulo | 74 s | 37 s | 11 s | 6 s | 2,0 GB |
| Rio | 26 min | 26 s | 4 s | 2 s | 1,0 GB |
| Belo Horizonte | 24 min | 41 s | 3 s | 1 s | 0,6 GB |
| Recife | 12 min | 14 s | 2 s | 2 s | 0,7 GB |
| Curitiba | 25 s | 18 s | 1 s | 2 s | 0,7 GB |
O que demora é **baixar** o extrato da macrorregião (25 s a 26 min, varia muito); o resto de cada região leva menos de 1 minuto. As 5 regiões couberam folgadas (mesmo SP no recorte metropolitano).

## Motor sobre cada pacote
| Região | Abrir | Memória após abrir (pico) | Rota longa | 100 paradas | 300 paradas | Sem caminho |
|---|---|---|---|---|---|---|
| São Paulo | 0,29 s | 318 MB | 17,1 km em 0,06 s | 1,63 s | 4,31 s | 0 |
| Rio | 0,11 s | 177 MB | 27,4 km em 0,04 s | 2,21 s | 4,23 s | 0 |
| Belo Horizonte | 0,10 s | 120 MB | 18,5 km em 0,05 s | 1,11 s | 5,19 s | 0 |
| Recife | 0,06 s | 124 MB | 12,4 km em 0,03 s | 1,05 s | 4,33 s | 0 |
| Curitiba | 0,06 s | 122 MB | 10,8 km em 0,02 s | 1,04 s | 4,12 s | 0 |
(perfil equilibrado, na nuvem; o celular costuma ser várias vezes mais lento.)

## Ponto do endereço quando o número falta (só com endereços do OSM)
Amostra de 2.000 números tirados da base, só ruas com 6+ endereços (mede onde o OSM tem dado; não representa a cidade inteira).
| Região | Mediana | Até 25 m | Até 50 m | Até 100 m | Sem ponto utilizável |
|---|---|---|---|---|---|
| Curitiba | 2 m | **91,8%** | 96,2% | 97,9% | 1,5% |
| Recife | 7 m | 77,8% | 86,1% | 92,3% | 4,1% |
| São Paulo | 9 m | 66,0% | 76,0% | 82,7% | 16,3% |
| Belo Horizonte | 20 m | 54,9% | 67,0% | 77,8% | 17,5% |
| Rio | 21 m | 53,3% | 67,8% | 81,7% | 13,8% |
Os endereços do OSM são **muito desiguais**: Curitiba tem 307 mil e acerta bem; BH tem 11 mil e Rio 21 mil. Em São Paulo, o pacote do IBGE (5,5 milhões de pontos, só local) deu 88% até 50 m na mesma medição, bem melhor que o OSM (76%).

## Conclusões
- O fluxo por **região metropolitana** funciona e é barato: pacotes de **14 a 75 MB** de ruas + 7 a 34 MB de mapa por região, gerados em segundos, motor rápido e leve.
- Tamanho total por capital: de ~22 MB (BH, Recife, Curitiba) a ~110 MB (SP).
- Rota e otimização não dependem do endereço: funcionam igual nas 5 regiões, 0 trechos sem caminho.
- **Endereço com número é o gargalo** e depende da cidade: onde o OSM é rico, acerta; onde não é, precisa do IBGE (licença a confirmar) e do aprendizado pelo GPS.
- Ainda não medido: o Brasil todo, outras cidades, qualidade visual do mapa, hospedagem e catálogo dos pacotes (publicar só com autorização).
