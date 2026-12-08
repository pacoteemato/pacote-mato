# Resultados de referência — Radian Engine no PC

Gerado por `node scripts/rodar-conjuntos-benchmark.cjs <malha.rgraph> 2000` sobre a malha OSM da Zona Leste de SP (commit 0.8), ILS 2 s. **PC de desenvolvimento, não celular**: tempos de celular fraco serão bem maiores e precisam ser medidos no aparelho. Deslocamento = tempo de moto exato pelas ruas (mão única, restrições, acesso de moto). Sem comparação externa ainda (coluna vazia até existir ordem exportada de Spoke/Circuit).

| conjunto | entregas | tempo total (s) | matriz (s) | otimização (s) | deslocamento (min) | distância (km) | ganho sobre vizinho mais próximo | trechos sem caminho | externo (min) | diferença |
|---|---|---|---|---|---|---|---|---|---|---|
| espalhadas-20 | 20 | 8.0 | 6.7 | 1.2 | 145.8 | 86 | 7.9% | 0 | — | — |
| espalhadas-50 | 50 | 7.2 | 5.6 | 1.6 | 208.5 | 103.5 | 10.9% | 0 | — | — |
| espalhadas-100 | 100 | 7.5 | 4.3 | 3.2 | 357.1 | 188.8 | 8.7% | 0 | — | — |
| espalhadas-200 | 200 | 10.1 | 4.8 | 5.3 | 490.3 | 225.6 | 12.4% | 0 | — | — |
| espalhadas-300 | 300 | 11.3 | 5.1 | 6.2 | 634 | 279.8 | 14% | 0 | — | — |
| espalhadas-500 | 500 | 12.6 | 4.0 | 8.6 | 844.6 | 385.2 | 14.1% | 0 | — | — |
| proximas-20 | 20 | 2.4 | 1.2 | 1.2 | 94.3 | 41.2 | 3.9% | 0 | — | — |
| proximas-50 | 50 | 1.8 | 0.6 | 1.2 | 137.9 | 61.7 | 12.3% | 0 | — | — |
| proximas-100 | 100 | 2.1 | 0.9 | 1.3 | 224.3 | 90.4 | 11.6% | 0 | — | — |
| proximas-200 | 200 | 4.7 | 1.4 | 3.2 | 334.4 | 138 | 15.1% | 0 | — | — |
| proximas-300 | 300 | 4.7 | 1.2 | 3.4 | 438.7 | 164.5 | 16.4% | 0 | — | — |
| proximas-500 | 500 | 7.3 | 1.5 | 5.8 | 628 | 239 | 12.1% | 0 | — | — |

## Otimização 20–500 entregas (malha Zona Leste regenerada, PC, JS)

Comando: `node scripts/rodar-conjuntos-benchmark.cjs android-teste/pacotes-teste/sp-zona-leste.rgraph 2000`

| conjunto | entregas | tempo total (s) | matriz (s) | otimização (s) | deslocamento (min) | distância (km) | ganho s/ vizinho mais próximo | trechos sem caminho |
|---|---|---|---|---|---|---|---|---|
| espalhadas-20 | 20 | 4.1 | 2.9 | 1.2 | 151.5 | 85.5 | 6.2% | 0 |
| espalhadas-50 | 50 | 2.9 | 1.4 | 1.5 | 208.5 | 103.5 | 11.2% | 0 |
| espalhadas-100 | 99 | 2.7 | 0.7 | 2.0 | 345.6 | 170.2 | 7.5% | 0 |
| espalhadas-200 | 197 | 3.7 | 0.8 | 2.9 | 481.7 | 221.9 | 15.1% | 0 |
| espalhadas-300 | 294 | 4.4 | 1.1 | 3.3 | 606.8 | 258.8 | 14.5% | 0 |
| espalhadas-500 | 491 | 6.1 | 0.9 | 5.2 | 762.3 | 321.0 | 20.1% | 4 |
| proximas-20 | 20 | 1.6 | 0.4 | 1.2 | 93.7 | 42.1 | 4.5% | 0 |
| proximas-50 | 50 | 1.5 | 0.3 | 1.2 | 137.9 | 61.7 | 12.3% | 0 |
| proximas-100 | 100 | 1.6 | 0.4 | 1.2 | 223.7 | 90.5 | 11.8% | 0 |
| proximas-200 | 200 | 3.2 | 0.5 | 2.8 | 332.4 | 136.0 | 15.7% | 0 |
| proximas-300 | 300 | 3.4 | 0.5 | 3.0 | 448.3 | 170.5 | 14.6% | 0 |
| proximas-500 | 500 | 4.2 | 0.6 | 3.6 | 622.4 | 237.6 | 12.9% | 0 |

Sem falhas; todos ≤ 6,1 s no PC. Ressalvas: a malha regenerada é menor que a 0.8 (não comparável diretamente); os 4 trechos sem caminho em espalhadas-500 são pontos fora da cobertura da malha. Tempo em celular básico: pendente de aparelho físico.
