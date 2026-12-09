# Relatório de testes — Radian teste 0.9.12 → 0.9.14

Branch `android/migracao-nativa`. Custo R$ 0,00. Nada publicado, `main` intocada.
Pacote de teste: `com.pacoteemato.app.radianteste` (o app `com.pacoteemato.app` não foi tocado).

Legenda: **[PC]** teste automatizado em Node · **[EMU]** emulador Pixel 7 (Android, GPU por software, WebView real, toques via `adb input`, JS via DevTools) · **[FÍSICO]** celular real (nenhum teste feito).

## 1. Testes feitos e aprovados

### Destino final
| Teste | Onde | Resultado |
|---|---|---|
| Digitar endereço (teclado real do emulador) → sugestão → Definir | [EMU] | OK. Sugestão veio do `/geocode` do servidor de teste (NÃO é o serviço real de endereços). `pontoFinal` gravado com lat/lon. |
| Marcar no mapa (toque real na tela) | [EMU] | OK. Banner aparece, toque grava `tipo:"mapa"`. |
| Salvar "Minha casa", remover, reaplicar | [EMU] | OK. `radian_minha_casa` gravado; botão Minha casa reaplica (`tipo:"casa"`). |
| Trocar/remover destino | [EMU] | OK. Remoção volta `pontoFinal:null`. |
| Persistência do destino | [EMU] | OK. Rota + destino sobreviveram a reboot do emulador. |
| Recalcular rota em andamento (2 concluídas + 8 pendentes), trocando destino | [EMU] | OK. 20 s. Ordem com 10 ids únicos, 2 concluídas não repetem, só 8 pendentes reordenadas. Trajeto termina a 41 m do destino. |
| Destino é sempre o último ponto | [EMU] + [PC] | OK. |
| Prioridade sobre "Retornar ao ponto inicial" | [EMU] + [PC] | OK. Com os dois: termina no destino. Sem destino + retornar: termina a 3 m do início. |
| Sem destino = comportamento anterior | [EMU] | OK. 26,1 km, igual ao medido antes da feature. |
| Menu "Ações da rota" → "Destino final" | código [PC] | Entrada nova no menu (0.9.14). Só validada por sintaxe; não clicada no emulador. |

### Online (sem pacote offline)
| Teste | Onde | Resultado |
|---|---|---|
| Otimizar 10 paradas sem nenhum pacote offline | [EMU] | OK. Importação 0,6–1,6 s. Otimização 12,6 s com GPS já quente (cálculo 11,8 s no servidor de teste). |
| 100 paradas | [EMU] | OK. Importação 1,0 s; otimização 56 s (cálculo 45 s, exibição 10,5 s). |
| 500 paradas | [EMU] | Importação OK; otimização OK mas **270 s** (GPS 19 s, cálculo 111 s, exibição/salvar 140 s). Ver seção 2. |
| App não depende de mapa offline para funcionar online | [EMU] + [PC] | OK. |
| Mensagem clara quando não há mapa nem serviço | [PC] | OK. |

### Adicionais
| Teste | Onde | Resultado |
|---|---|---|
| Suíte unitária completa | [PC] | **27/27** (inclui os novos `destino-final` e `contador-pacotes-fisicos`). |
| GPS simulado (`adb emu geo fix`) | [EMU] | OK. Posição usada como partida. |
| Permissões: revogar/conceder localização | [EMU] | OK. Android encerra o processo ao revogar; ao reabrir a rota de 500 paradas foi preservada e o GPS voltou. |
| Persistência | [EMU] | OK. Dados sobreviveram a troca de processo e a reboot. |
| Estabilidade (monkey, 600 eventos aleatórios) | [EMU] | Sem crash/ANR do app. |
| Importação 10/100/500 por etapa | [EMU] | Medida (tabela acima e `RELATORIO-IMPORTACAO-E-MAPAS-OPCIONAIS.md`). |

## 2. Testes feitos e que falharam / problemas achados

1. **Lista de 500 paradas levava 22 s para desenhar (O(n²))** — corrigido na 0.9.14: contador de pacotes físicos em lote. Lista passou de 21,9 s para 1,7 s no emulador; em Node 2,9 s → 22 ms (teste `contador-pacotes-fisicos`). Resultado idêntico ao cálculo antigo.
2. **Otimização logo após importar 500 falhou** ("Não foi possível obter sua localização"): a importação deixa a thread ocupada ~1 min e o GPS a frio do emulador leva ~10–12 s, no limite do tempo. Com GPS aquecido antes, funcionou. Não corrigido (em celular real o fix costuma estar quente; precisa confirmar).
3. **500 paradas continua lento no emulador**: a rota calculada pesa ~6 MB (geometria por trecho); normalizar 7 s, salvar 27 s, desenhar 16 s, restauração na abertura ~50 s. Não é algoritmo quadrático (normalização é linear: 0,2 s para 660 KB), é volume + E/S + GPU por software. **Não corrigido** (reduzir a geometria muda a qualidade da rota; fora do escopo). Precisa medir em celular real.
4. **Emulador reiniciou o Android sozinho uma vez** (system_server recriado) e matou o app; recuperado com reboot. Atribuído ao emulador, não ao app.
5. **Toque virou seleção de texto** em botão "Otimizar rota" (lentidão do emulador); o texto do botão é selecionável. Cosmético, não corrigido.
6. **Sugestões reais de endereço**: o serviço de produção não é alcançável do app de teste (bloqueado de propósito + origem não autorizada). Testei só o stand-in local.

## 3. Impossível sem intervenção física

- Câmera/leitura real de etiquetas (scanner): emulador não tem câmera útil. O `ScannerZxingTest` cobre só a decodificação.
- GPS real em movimento (moto), precisão e atraso de fix a frio de verdade.
- Desempenho real (2–3 GB de RAM, GPU real): os tempos acima são do emulador com GPU por software e **não** valem como tempo do celular.
- Bateria, calor, tela bloqueada, voz de navegação com tela apagada, jornada de 6–8 h.
- Sugestões de endereço do serviço real (Geoapify) em rede real.
- Toque/gestos reais na tela (o emulador injeta toques, mas não substitui dedo + tela real).

## Entrega
`android-teste/saida/Radian-Teste-0.9.14-debug.apk` (versionCode 23, instalado e iniciado no emulador sem crash). Validado: itens da seção 1. **Não** validado em celular físico.
