# Velocidade da otimização — 11/12/2026

Medido na nuvem (GitHub Actions, Node 24, Linux): runs 48837920025 (base), 48839407045 (com correção do trecho impossível + curva qualidade x tempo) e 48841048086 (ajustado). Dados: ruas reais do OpenStreetMap (ODbL) de ~18 km² em São Paulo (Tatuapé), Curitiba (centro) e Recife (centro), paradas sorteadas sobre as ruas, mesma semente. Código: `tests/otimizacao/`.

## O que NÃO foi medido (importante)
- **Celular físico e emulador.** Os 72 s vieram do emulador (AUDITORIA-0.9.16: cálculo 63 s). Nesta medição o mesmo cálculo (matriz + otimização + traçado) levou 1 a 11 s em Node. **Não consegui reproduzir os 72 s**; a diferença é do aparelho/emulador (CPU lenta, pintura do mapa, salvar a rota) e precisa ser medida lá. Os números abaixo são limite inferior, não promessa para o celular.
- A tela (desenhar mapa, salvar a rota) não está incluída.
- Pontos sorteados, não endereços de uma rota real; ruas só de 3 cidades.

## Onde o tempo vai (500 paradas)
Matriz de distâncias 0,1–0,2 s; traçado das ruas + instruções 0,02–0,03 s; **otimização 2–10 s, que é quase todo um limite de tempo de busca que o próprio app reserva** (perfil leve 2+1,5 s, equilibrado 3+3 s, alto 4+6 s). Ou seja, o tempo é um botão de qualidade, não conta de cálculo.

## Resultado das metas (todos os perfis, 27 casos)
| Paradas | Meta | Antes (pior caso) | Depois (pior caso) |
|---|---|---|---|
| 100 | 5 s | 7,7 s (perfil alto, Recife) | **1,9 s** |
| 300 | 10 s | 7,9 s | **6,0 s** |
| 500 | 15 s | 20,1 s (alto, Recife) | **10,9 s** |
Todos os 27 casos ficaram dentro da meta **neste ambiente**. Memória: pico de 60–146 MB.

## O que mudou
1. **Busca extra proporcional ao número de paradas** (15 ms por parada, mínimo 500 ms, nunca acima do perfil). A curva mostrou que com 100 paradas 1,5 s dá a mesma rota que 6 s (0,0% de diferença em SP e Curitiba; em Recife a rota de 1,5 s foi 2,9% melhor, é ruído da busca). Percurso com 100 paradas: igual ou melhor nas 9 comparações (perfil leve, equilibrado e alto).
2. **Defeito corrigido:** parada em fim de rua de mão única deixava um trecho impossível no meio da sequência (custo infinito). Em 4 de 27 casos a rota final tinha um trecho sem caminho; no app isso derruba a otimização. Teste novo `tests/otimizador-sem-saida.test.cjs` (falha sem a correção, passa com ela). Limite de rodadas extras: 9.

## Qualidade (honesto)
Com 300 e 500 paradas o percurso oscila de uma execução para outra: de −3% a +4% (ex.: São Paulo 500, perfil leve, 376 → 390 min; perfil equilibrado, 394 → 382 min), porque a busca é limitada por tempo e não repete exatamente. Com 6 s de busca em vez de 1,5 s a rota melhora de ~0 a 2,6% (500 paradas). Não mexi nos perfis do aparelho: reduzir o tempo de 300/500 paradas custa rota, e isso é decisão de produto.

## Em aberto
- **Paradas inalcançáveis:** em Recife com 500 paradas, 2 paradas não são alcançáveis de nenhum ponto naquele recorte (pode ser efeito do corte do mapa). Resta 1 trecho sem caminho nesse caso. O app precisa **avisar o entregador** em vez de falhar ou sumir com a parada; isso exige decisão de tela e não foi feito.
- Medir no emulador/celular com o app de teste (onde estão os 72 s).
- Itens do pedido **não feitos** nesta etapa: precisão dos pontos (map matching, ruas paralelas, entradas de condomínio) e comparação de custos Google Maps/Mapbox para 1.000/10.000/100.000 entregadores.
- Já existiam, sem mudança: ajudantes em paralelo (`ajudantesMotor`, perfil alto), partida a quente entre rodadas, inserção incremental de uma parada (`inserirParada`).
