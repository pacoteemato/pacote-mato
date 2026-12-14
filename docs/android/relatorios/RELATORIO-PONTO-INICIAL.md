# Ponto inicial do endereço (quando o número não está na base)

**O que mudou:** o geocoder local (`js/geocoder/radian-geocoder.js`) passou a **estimar** o ponto pelos números vizinhos da mesma rua, do mesmo lado (par/ímpar) e do mesmo bairro/CEP, em vez de recusar e pedir correção manual. Resultado novo: `precisao: 'estimada'`, `lado: 'mesmo' | 'oposto'`. O app aceita esse ponto sozinho (`precisaoGeocodificacao = 'estimada_local'`) e **não mostra aviso nenhum**. Se os vizinhos estão longe demais (mais de 60 números ou 400 m), continua recusando: não chuta.
Custo: R$ 0 (roda no aparelho). Nada foi publicado.

## Como foi medido
Para cada endereço da amostra, o número real é **tirado da base** (todos os pontos com aquele número) e o app geocodifica de novo; compara-se com a posição real. 3 amostras aleatórias de 4.000 endereços de São Paulo (pacote local do CNEFE/IBGE; **só para este teste, não vai para o Git**; licença de distribuição ainda não confirmada). `tests/ponto-inicial/medir.cjs`.

| | Antes | Depois |
|---|---|---|
| Endereços que o app aceita sozinho | ~28% | **~97%** |
| Erro mediano | 25 m | **10 m** |
| Até 25 m | ~50% | **~77%** |
| Até 50 m | ~70% | **~88%** |
| Até 100 m | ~86% | **~94%** |
| 90% dos casos erram menos que | 123 m | **~60 m** |

Observações:
- Do lado oposto (número ímpar quando só há pares na base, ~1,5% dos casos) o erro mediano é ~39 m e 58% ficam em 50 m: pior, mas bem melhor que recusar.
- Prolongar a direção da rua além do último vizinho **piorou**; por isso usa só o vizinho mais próximo na ponta.

## Limites (sem enfeitar)
- Medido só em **São Paulo** com dados do CNEFE; outras cidades e o OpenStreetMap puro não foram medidos aqui.
- O teste simula "número ausente" tirando um número da base. A base real também tem pontos imprecisos.
- Ainda **não** é o aprendizado compartilhado (paradas confirmadas por GPS): isso é a etapa seguinte.
- Testes de Node: 40 passaram, 0 falharam. Nada foi testado em celular.
