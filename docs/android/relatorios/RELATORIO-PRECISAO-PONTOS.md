# Precisão dos pontos — 11/12/2026

Medido na nuvem (run 48842298609, Node) com ruas reais do OpenStreetMap de São Paulo (Tatuapé), Curitiba (centro) e Recife (centro): 400 pontos sobre ruas com nome por cidade e por desvio (1.200 por desvio). Código: `tests/precisao/rodar.cjs`, `tests/precisao-ponto.test.cjs`.

## O que NÃO foi medido
- Endereços reais com número, geocodificador real, GPS de celular, mapa desatualizado/rua que falta, entradas de condomínio, travessias de avenida. A "verdade" aqui é a rua do próprio mapa; o desvio (0/15/30/50 m, direção aleatória) simula um geocodificador ou GPS ruim.
- Só ruas de 3 recortes de ~18 km²; não é "todo o Brasil".

## Resultado: a rua escolhida está certa? (média das 3 cidades)
| Desvio do ponto | Rua mais próxima (como era) | Com o nome da rua do endereço | Nome de OUTRA rua informado: avisado |
|---|---|---|---|
| 0 m | 100% | 100% | 100% |
| 15 m | 88,9% | **99,8%** | 100% |
| 30 m | 64,3% | **99,3%** | 100% |
| 50 m | 38,6% | 68,8% (os demais avisados como baixa precisão) | 99,9% |

## Sem o nome da rua não dá para saber
Sem o nome, o motor só vê "a rua mais próxima". Nas medições, ele só avisa ~44% das escolhas erradas e ainda marca ~25% das certas por precaução. Testei outras regras e nenhuma melhorou. Conclusão: **o nome da rua do endereço precisa ir junto com cada parada.**

## O que foi feito
- `avaliarPonto` (motor): acha a rua do ponto, compara com a rua do endereço (ignora "Rua/Av./R.", acentos, caixa), prefere a rua de mesmo nome mesmo com outra paralela mais perto, e classifica **alta / média / baixa** com o motivo em texto (ex.: "a rua X não existe no mapa perto do ponto; a mais próxima é Y a 40 m", "o ponto está a 70 m da rua", "duas ruas quase à mesma distância").
- A otimização local agora devolve `avisosPrecisao` por parada (só as que pedem confirmação), com o id da parada, e o `servico-rota.js` repassa o nome da rua (`rua`/`street`/`logradouro`) de cada parada ao motor.
- Não aceita em silêncio: nada é descartado, o aviso vai junto do resultado.

## Em aberto (decisão de produto/tela)
- **Nenhuma tela mostra esses avisos ainda.** Hoje eles chegam no resultado da rota; falta decidir onde e como o entregador confirma ou corrige.
- A rota ainda é calculada sobre o ponto original; a correção para a rua do endereço (ponto projetado) está disponível no resultado (`lat/lon`), mas não é aplicada sozinha.
- Pendente: teste com endereços reais geocodificados, condomínios e endereços sem número.
