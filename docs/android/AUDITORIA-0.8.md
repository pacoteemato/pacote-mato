# Auditoria do Radian Teste 0.8 — o que foi testado e onde

Legenda: **PC** = Node/CI automático · **EMU** = emulador Pixel 7 (2 GB, 2 núcleos, GPU por software) · **FÍSICO** = só vale em celular real (ainda NÃO testado).

| Área | PC | EMU | FÍSICO | Observação |
|---|---|---|---|---|
| Travamentos da interface durante otimização | protocolo do worker (`engine-worker.test.cjs`) | 200 paradas sem congelar a tela (0.3+) | fluidez em celular de 2–3 GB | cálculo roda em Web Worker |
| Vazamento de memória | 15 rodadas matriz+otimização+inserção: heap estável em 5,4–5,5 MB (`memoria-repeticao.bench.cjs`) | — | memória do WebView/mapa em uso longo | só o motor foi medido; mapa/WebView não |
| Recuperação após fechamento inesperado | — | rota recuperada após *force-stop* (0.5/0.6) | fechamento pelo sistema por falta de memória | rota/ordem salvas em `rota-store` |
| Voltar direto à próxima entrega pendente | — | — | — | lógica revisada em código (`navegacao.js:177`, `rota-store.js:381`: usa `proximaParadaId` ou primeira pendente da ordem). Teste automático ainda pendente |
| Recálculo automático | `tracar` do worker devolve trechos+manobras (teste novo) | recálculo offline via `RadianMotorLocal.tracar` carregado | recálculo ao sair da rota em movimento real | |
| Posição na rua | filtro/Kalman e projeção em segmento testados | GPS simulado (`adb emu geo fix`) em 1º/2º plano e tela apagada | precisão real, túneis, prédios altos | |
| Offline | motor/geocoder/mapa sem rede | mapa offline abre em 0,9–2,8 s | consumo e estabilidade em horas | |
| Bateria / calor | — | — | **tudo** | sem medição; protocolo em `APK-RADIAN-TESTE.md` |
| Celulares básicos | perfis Leve/Equilibrado/Alto | 2 GB/2 núcleos | 2–3 GB reais, armazenamento lento | matriz esparsa ainda é o maior custo (4–7 s no PC com 200–500 paradas espalhadas) |
| Câmera/QR | — | HAL do emulador não entrega imagem | **tudo** (ZXing × ML Kit) | |

## Achados desta auditoria
1. Restrições (prioritária / posição fixa) valem só no Radian Engine local; no caminho online antigo (Geoapify) são ignoradas. Fica documentado, não alterei o caminho online.
2. A inserção usa paradas individuais; paradas que compartilham o mesmo endereço físico (grupo) ainda são tratadas como uma parada só pelo otimizador, mas a inserção as vê separadas.
3. Entregas concluídas nunca entram na otimização (`otimizarComparando` filtra `entregue/concluida/nao_entregue`) e a inserção parte da última concluída — comportamento coberto por revisão de código, sem teste automatizado de interface.
4. Sem CNEFE/GeoSampa no APK nem no catálogo: licença de redistribuição segue **não confirmada** (nova busca nesta rodada também não encontrou o termo; o Decreto 8.777/2016 exige que cada órgão escolha licença para cada base, o que precisa ser lido na página de metadados do CNEFE e no portal GeoSampa antes de qualquer distribuição).
