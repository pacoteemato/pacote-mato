# Auditoria técnica — Radian teste 0.9.14 → 0.9.16

Somente `android/migracao-nativa`. R$ 0,00. Nada publicado, nenhum deploy, `main` e versão estável intocadas.
APK de testes separado: `android-teste/saida/Radian-Teste-0.9.16-debug.apk` (pacote `com.pacoteemato.app.radianteste`).

**Importante:** todos os tempos abaixo são do **emulador Pixel 7 com GPU por software** (WebView real). Nenhum teste foi feito em aparelho físico. Os tempos servem para comparar antes/depois, não como tempo de celular real.

## 1. Problemas encontrados, correção e tempos (emulador)

| # | Problema | Causa | Correção | Antes | Depois |
|---|---|---|---|---|---|
| 1 | Abrir o app com rota de 500 paradas demorava minutos | `marcadores.js`: para cada parada varria toda a geometria restante com haversine (O(pontos×paradas), ~35 mi de chamadas) a cada desenho | Busca por distância plana (elege o mesmo ponto) + memória do último cálculo | perfil de CPU na partida: `distanciaMetros` **109 s** de 320 s; carga completa **229 s** | `pontoMaisProximo` **1,7 s**; perfil 96 s; carga completa **74 s** |
| 2 | Salvar rota grande levava até 2 min | rota de ~6 MB: geometria duplicada em `visualStatusBase`, coordenadas com 15 casas, 3–4 cópias profundas por salvamento | arredondar a 6 casas (≈11 cm), compartilhar a referência quando o retrato visual é idêntico, tirar cópia/normalização redundante | `salvarRota`: **138 s / 38 s / 12 s** | **4,3 s / 5,3 s / 5,6 s** |
| 3 | Rede de segurança em localStorage falhava calado | snapshot de 6 MB estoura a cota (~5 MB) e o antigo ficava obsoleto | acima de 2,5 MB grava versão leve (sem geometria, marcada p/ recalcular); se falhar, apaga o snapshot velho | `QuotaExceededError`, snapshot antigo de 0,8 MB | snapshot sempre atual |
| 4 | Lista de 500 cards levava 22 s | `quantidadePacotesFisicos` por card varria todas as paradas (O(n²)) | contador em lote (corrigido já na 0.9.14) | 21,9 s | 1,7 s |
| 5 | Otimizar 500 paradas: 270 s | soma de 1, 2 e 4 + GPS a frio | idem + GPS aquecido na importação | **270 s** (GPS 19 s, cálculo 111 s, exibir/salvar 140 s) | **72 s** (GPS 0,02 s, cálculo 63 s, exibir/salvar 9 s) |
| 6 | Importar 500 paradas | lista + salvar | 4 + 2 | 47–80 s | 18 s (uma passada; o emulador oscila: houve passada de 61 s) |
| 7 | WakeLock do GPS expirava em 6 h fixas | jornadas de 6–8 h perdem a CPU acordada | renovado a cada fix (janela de 15 min); solta sozinho se o GPS ficar mudo | teto 6 h | sem teto, bounded |
| 8 | GPS não se recuperava se o provedor estava desligado ao iniciar / voltava depois | `onProviderEnabled` vazio, sem vigia | re-registra ao reativar provedor + vigia de 30 s sem fix | sem recuperação | **comprovado** (item 3.2) |

Qualidade preservada: o maior deslocamento de um ponto da geometria por causa do arredondamento é **0,075 m** (teste automático); a busca de âncoras produz **exatamente o mesmo resultado** da versão antiga em 5 cenários + 500 paradas/70 mil pontos (teste de equivalência). O otimizador de rotas não foi alterado. Rota de 500 após as mudanças: 500 paradas únicas, 234,8 km, rota válida; 10 paradas: importa 0,6 s e otimiza 10 s (antes 12,6 s).

## 2. Prints (antes/depois)
Em `docs/android/relatorios/prints-0.9.15/`:
- `antes-500-finalizando-0.9.14.png` — tela "Finalizando sua rota" travada com 500 paradas (0.9.14).
- `depois-500-revisao-0.9.15.png`, `depois-500-mapa-rota-0.9.15.png` — revisão e rota de 500 paradas calculada.
- `depois-500-restaurada-0.9.15.png` — rota de 500 restaurada após reiniciar o app.
As telas não mudaram visualmente; a diferença está nos tempos. Não tenho um print "antes" da restauração (o app levava minutos para chegar à tela).

## 3. Verificações

### 3.1 Automatizadas [PC]
29/29 testes unitários (novos: `rota-store-grande`, `segmentos-status-equivalencia`, `contador-pacotes-fisicos`, além de `destino-final`).

### 3.2 Emulador [EMU]
- **GPS em segundo plano e recuperação:** serviço em primeiro plano (`foregroundServiceType=location`) com WakeLock ativo. Desliguei a localização do sistema por 45 s e religuei: o log do sistema mostra o registro removido (18:08:35), re-registrado ao religar (18:08:55) e fixes de 1 Hz de volta em ~4 s; serviço manteve-se vivo.
- **RAM com rota de 500 paradas:** app ≈ 340 MB + renderer do WebView ≈ 438 MB ≈ **780 MB**. O emulador reporta ~4 GB e ignora `-memory`, então **não consegui simular 2 GB / 3 GB**.
- **Memória ao longo do tempo (navegação ativa):** ver seção 3.4.
- Regressão: Destino final, importação 10 paradas e otimização continuam funcionando; restauração de rota de 500 e persistência OK.

### 3.3 Aparelho físico [FÍSICO]
**Nenhum teste feito.**

### 3.4 Amostragem de memória (10 min, navegação ativa, rota de 10 paradas)
11 amostras, 1 por minuto, com GPS a 1 Hz e serviço em primeiro plano: PSS do app **173 MB constante** (172,9–173,4 MB), heap Java **24,6–24,8 MB constante**, renderer do WebView **~398–407 MB constante**, ~120 fixes/min entregues, 1 processo, sem crash. Sem sinal de vazamento em 10 min. **Isso NÃO prova estabilidade em 6–8 h**: só tendência curta no emulador.

## 4. Pendente / não foi possível
- **Memória em 2 GB/3 GB:** ~780 MB com 500 paradas é arriscado em 2 GB (o Android pode encerrar o app). Precisa medir em celular real. Possível próximo passo: reduzir cópias profundas (`clone` ainda é ~13 s do perfil de partida) e limitar a geometria mantida em memória.
- **Partida com 500 paradas ainda lenta no emulador (74 s):** o que sobra é pintura do MapLibre por GPU de software e GC. Em GPU real deve ser bem menor, mas não está medido.
- **Histórico de rotas:** `listarRotas` lê todas as rotas salvas (inclusive as grandes) em cada atualização; não otimizado.
- **GPS a frio longo após importar 500:** a falha "Não foi possível obter sua localização" quando o GPS está frio e a tela ocupada continua possível; mitigada pelo aquecimento, não eliminada.
- **Câmera, QR e etiquetas:** exigem aparelho físico (o emulador não tem câmera útil). Só a decodificação é coberta por teste automatizado.
- **Sugestões reais de endereço:** o app de teste bloqueia o serviço real de propósito e ele só aceita as origens oficiais; testei apenas o substituto local. Precisa de build de produção ou liberação explícita (não feito: sem deploy).
- **Bateria e aquecimento:** o emulador não mede isso. O serviço usa GPS a 1 s e rede a 5 s ao mesmo tempo (o provedor de rede é redundante com GPS bom); candidato a reduzir após medir em aparelho.
- **Jornadas de 6–8 h:** só o teto do WakeLock foi corrigido por análise de código e teste curto; não rodei uma jornada longa. `START_NOT_STICKY` significa que, se o Android matar o serviço, a navegação nativa não volta sozinha.
- O Android do emulador chegou a reiniciar sozinho uma vez (instabilidade do emulador).

## 5. Autorização
Nada foi publicado nem enviado a produção. Aguardo sua autorização para qualquer publicação.

## 6. Adendo 0.9.17

APK: `android-teste/saida/Radian-Teste-0.9.17-debug.apk`. 30/30 testes unitários [PC]. Nada testado em aparelho físico.

| Problema | Correção | Prova |
|---|---|---|
| **Crash do app** (`ForegroundServiceDidNotStartInTimeException`) quando o GPS nativo era parado e reiniciado em sequência; visto no emulador com a localização desligada e o app em segundo plano | `stopSelf(startId)` em `NavegacaoService` (não derruba o serviço com um novo início na fila) | [EMU] reproduzido antes (app morreu); depois, 3 rodadas de 15 ciclos parar+iniciar sem exceção e "parar" ainda encerra o serviço |
| Otimizar com GPS frio e sem ponto de partida desistia após uma espera de 13 s | até 3 tentativas; permissão negada encerra na hora; mensagem nova quando o GPS não responde; com ponto de partida válido nada muda | [PC] `gps-partida-tentativas`; [EMU] localização desligada e religada aos 18 s: mostrou "Procurando sinal de GPS" e calculou a rota |

Não testado no emulador: o caminho "3 tentativas sem sinal → mensagem final" (só no teste unitário).

## 7. Adendo 0.9.18: teste com planilha real e navegação [EMU]

APK: `android-teste/saida/Radian-Teste-0.9.18-debug.apk`. 31/31 testes unitários [PC]. Emulador sem internet, GPS simulado. Nada testado em aparelho físico. A rota da planilha foi apagada do emulador ao final.

| Teste | Resultado |
|---|---|
| Importar planilha real (10 paradas, perfil SPX) | 1,2 s após escolher "Nova rota" |
| Otimizar com mapa offline | 9,3 km / 18 min; cálculo 3 s; primeira vez 35 s no total (30 s salvando/exibindo), segunda 7 s |
| Destino final por endereço | achado a 5 m; rota de 11,2 km terminando a 5 m do destino |
| Tela bloqueada, modo padrão | GPS continua (56 posições em 124 s), **sem nenhuma fala** (a voz do app pausa em segundo plano, por projeto) |
| Tela bloqueada, navegação nativa ligada (painel "R") | 14 falas em português em ~2 min |

Defeitos corrigidos (só afetavam a navegação nativa ligada):
- as duas vozes falavam juntas com a tela ligada: depois, 13 falas nativas e 0 do app em 80 s;
- o botão de mudo não calava a voz nativa: depois, 0 falas em 70 s no mudo.

Modo padrão após a correção: 15 falas do app em 80 s de percurso.

## 8. Adendo 0.9.19: navegação nativa ligada por padrão

APK: `android-teste/saida/Radian-Teste-0.9.19-debug.apk`. 32/32 testes unitários [PC]. Autorizado pelo usuário. Desliga no painel "R"; quem já tinha desmarcado continua desligado.

Corrigido antes de ligar por padrão:
- **manobras no lugar errado**: o guia nativo usava o índice local de cada trecho, errado do 2º trecho em diante;
- anunciava "você chegou" em qualquer parada pendente por perto (agora só a próxima);
- calava os avisos "todas as paradas tratadas" e "siga até o ponto final".

[EMU] Mesmo percurso (~2,4 km, rota de teste): nativa com tela bloqueada 11 pedidos de fala; voz do app com tela ligada 13. Sem exceções. O texto falado pelo guia nativo não é registrado no log: conferir no aparelho se cada frase sai no lugar certo.
Após desbloquear, o botão pode mostrar "Voz ligada · testar" (estado da voz do app, comportamento anterior).

## 9. Adendo 0.9.20: conteúdo das falas e saída da rota

APK: `android-teste/saida/Radian-Teste-0.9.20-debug.apk`. 33/33 testes [PC] + 4/4 do guia nativo (JVM). Nada testado em aparelho físico.

- Texto e local das falas nativas conferidos pelo log (`RadianGuia`): as manobras do trecho saíram com a rua certa, o aviso final ~40 m antes. [EMU]
- Corrigido: rotas do motor offline só falavam "Siga a rota destacada" nas curvas (as duas vozes). Agora dizem a direção. [PC + EMU]
- Corrigido: fora da rota o guia nativo dizia "Recalculando" sem haver recálculo; agora diz "Você saiu da rota".
- Voz nativa carregada no início do serviço (numa rodada a primeira fala se perdeu).
- **Pendente:** com a tela bloqueada a WebView para de receber o GPS após algum tempo, então a rota **não é recalculada** até desbloquear. Em 1 de 3 rodadas o recálculo foi visto após desbloquear (nas outras o GPS simulado tinha voltado para a rota).

## 10. Adendo 0.9.21: recálculo com a tela bloqueada

APK: `android-teste/saida/Radian-Teste-0.9.21-debug.apk`. 34/34 testes [PC] + 4/4 do guia nativo (JVM). Emulador apenas.

Correção do adendo 9: a WebView **não** para de receber o GPS. A causa era o motor de rotas (Web Worker) ficar parado com a página escondida; o ajuste da posição à via esperava por ele e segurava todas as posições.

- GPS não espera mais o ajuste à via (prazo de 0,8 s, um pedido pendente por vez).
- Um recálculo por vez (ao desbloquear saíam ~50 simultâneos).
- Na saída da rota o serviço nativo "acorda" a página por 30 s (e de novo a cada ~45 s se continuar fora).
- [EMU] Tela bloqueada: dois recálculos concluídos em menos de 1 s cada, rota atualizada, GPS contínuo.
- [EMU] Processador com tela bloqueada: 13% de um núcleo antes, 16% agora. (Descartada a opção de manter a página sempre visível: 53 a 66%.)
- Só funciona com a navegação nativa ligada.

Pendências observadas:
- **Mapas e rotas do app de teste sumiram 2 vezes no emulador** (IndexedDB recriado). Reprodução deliberada (fechar à força durante a navegação) não repetiu. Causa desconhecida; conferir no aparelho.
- Enquanto o motor offline não abriu (~1 min após abrir o app no emulador), o recálculo tenta o servidor de rotas de **produção**; o navegador bloqueia por CORS, mas o pedido de verificação chega ao servidor. Isolamento do app de teste a revisar.
