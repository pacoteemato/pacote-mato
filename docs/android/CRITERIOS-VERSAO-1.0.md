# Critérios objetivos para o Radian 1.0 e o que ainda impede o lançamento

Marcação: ✅ cumprido e medido · 🟡 cumprido só em PC/emulador · ❌ não cumprido / não medido.

## A. Corretude (bloqueante)
| # | Critério | Estado |
|---|---|---|
| A1 | Nenhuma entrega perdida/duplicada pelo motor; restrições (prioridade/posição fixa) sempre cumpridas | ✅ `verificarOrdem` em toda otimização + teste de propriedade (60 instâncias) + conferência no emulador (200 paradas) |
| A2 | Rota, ordem e status sobrevivem a fechamento inesperado; reabrir aponta a próxima pendente | 🟡 teste automático + emulador (*force-stop*). Falta: encerramento pelo sistema por falta de memória em aparelho real |
| A3 | Motor online nunca ignora restrições do entregador em silêncio | ✅ bloqueia com mensagem clara |
| A4 | Recálculo na navegação não altera a sequência | ✅ por código (só geometria) e teste do `tracar`; ❌ não validado dirigindo. O `GuiaNativo.kt` (0.9.3, experimental, desligado por padrão) só testado na JVM; recálculo segue em JS |

## B. Precisão (bloqueante)
| # | Critério | Estado |
|---|---|---|
| B1 | Geocoder: erro ≤150 m em ≥95% dos endereços *aceitos automaticamente*; nenhum endereço só-CEP/só-rua aceito sem confirmação | 🟡 meta: erradas >150 m ≤5%. Medido (0.9.3, 6.000 endereços, OSM×CNEFE, SP): **1,0%** erradas, 0 erros >2 km com CEP; periferia 2,0% erradas e 16,6% não achadas (exige confirmação). Medições anteriores (0,4–0,5%) eram de amostras menores |
| B2 | Medir a mesma precisão em ≥3 regiões distintas (periferia, interior, outro estado) | ❌ só São Paulo (município) medido; periferia de SP medida só com n=249 e viés de seleção (0.9.4) |
| B3 | Correção manual lembrada para o mesmo endereço | 🟡 implementado + teste unitário; falta uso em campo |
| B4 | Posição na rua (GPS) ≤ 15 m mediana em movimento | ❌ só celular real |

## C. Qualidade de rota (bloqueante)
| # | Critério | Estado |
|---|---|---|
| C1 | Conjuntos 20–500 reproduzíveis e resultados de referência publicados | ✅ `benchmarks/` |
| C2 | Comparação, nos MESMOS conjuntos, com Spoke e Circuit (km, minutos, tempo de processamento) | ❌ nunca medido. **Não bloqueia o lançamento**, mas sem isso não se declara superioridade |
| C3 | Tempo total para 200 paradas espalhadas ≤ 30 s em celular de 3 GB | ❌ emulador (2 núcleos): 16 s p/ 200; celular real não medido |
| C4 | Desvios por lado de avenida/retornos | 🟡 medido: 2–6% dos km em trechos curtos com desvio >2,5×; mitigação (considerar os dois lados da via) não implementada |

## D. Estabilidade e recursos (bloqueante)
| # | Critério | Estado |
|---|---|---|
| D1 | Sem vazamento de memória em uso repetido | 🟡 emulador: PSS do app 151,5–152,5 MB estável em 6 otimizações de 100 paradas; heap do motor estável em PC |
| D2 | Bateria: ≤ X %/h navegando com tela apagada (X a definir com Circuit/Spoke como referência) | ❌ só celular real |
| D3 | Mapas offline preservados em atualizações | ✅ atualização 0.8→0.9 no emulador manteve pacotes |
| D4 | Sem congelamento da interface (quadro >250 ms) em 200 paradas | 🟡 emulador: maior quadro 321 ms com GPU por software — repetir em celular |
| D5 | Câmera/QR ≥ 98% de leitura em 100 etiquetas reais | ❌ só celular real (ZXing × ML Kit) |

## E. Legal e operacional (bloqueante)
| # | Critério | Estado |
|---|---|---|
| E1 | Licença de redistribuição confirmada por escrito para CNEFE e GeoSampa (ou exclusão do produto) | ❌ não confirmada; ficam fora do APK/catálogo |
| E2 | OSM: atribuição ODbL visível no app | ❌ verificar tela de créditos |
| E3 | Contador de consumo (Geoapify) ativo no Worker real; auditoria Cloudflare | ❌ aguardando token somente leitura; contador não publicado |
| E4 | APK assinado de produção + migração de assinantes sem perda | ❌ fora desta fase (login Google/assinaturas reservados) |

## O que impede o lançamento hoje
1. Nenhuma medição em celular real (GPS, bateria, câmera, fluidez, 2–3 GB): B4, C3, D2, D4, D5.
2. (Não bloqueia, só impede alegar superioridade) Nenhuma comparação medida com Spoke/Circuit: C2.
3. Licenças CNEFE/GeoSampa e créditos OSM: E1, E2.
4. Precisão do geocoder medida em uma região só: B2.
5. Contador/auditoria Cloudflare pendentes: E3.

## Plano mínimo até a 1.0 (sem novas funções)
1. Campanha em campo (2–3 aparelhos de RAM diferente): painel de diagnóstico → relatório anonimizado por rota (itens B4, C3, D2, D4).
2. Mesmos conjuntos de benchmark no Spoke/Circuit; comparar com `scripts/benchmark-rota.cjs --externo` (C2).
3. Fechar E1/E2 (documentos e tela de créditos) e E3 (token somente leitura).
4. Medir geocoder em mais 2 regiões (B2) e decidir sobre a mitigação de lados de avenida (C4) com base no que os testes de rua mostrarem.
Congelar funções novas até esses itens estarem ✅ ou conscientemente aceitos.
