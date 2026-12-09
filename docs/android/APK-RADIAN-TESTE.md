# Radian Teste — APK experimental (variante isolada)

## Identificador de produção (investigado)
- **Produção atual: `com.pacoteemato.app`** (app Kotlin em `~/AndroidStudioProjects/PacoteMato`, versionCode 12 / 1.9.3, Firebase + Google Play Billing, assinatura `pacote-emato-release.jks`; `google-services.json` só lista `com.pacoteemato.app` e `.debug`).
- `br.com.pacoteemato.app` era do protótipo Capacitor (PR #26, branch `apk-capacitor`), **nunca** foi produção. O relatório da Etapa 1 estava errado ao recomendar preservá-lo; **a versão definitiva deve manter `com.pacoteemato.app` e a chave de produção existente** (não gerar outra).
- Teste: **`com.pacoteemato.app.radianteste`**, nome "Radian Teste", assinatura de DEPURAÇÃO do Android SDK, instala ao lado do app de produção (verificado no emulador, que já tinha o de produção), armazenamento (WebView/IndexedDB/localStorage) independente.

## O que é
Cópia em `android-teste/` (sem `google-services.json`, sem chaves, sem backups). O app web é **empacotado** em `assets/www` (nunca abre o site) com as bibliotecas de CDN baixadas uma vez e embutidas (`scripts/montar-www-android.cjs`; licenças: pdf.js/SheetJS/html5-qrcode/Firebase Apache-2.0, qrcode.js/jsPDF MIT, MapLibre BSD-3).
- **Isolamento:** o aplicativo bloqueia (HTTP 403) `*.googleapis.com`, `firebaseio.com`, `firebaseapp.com`, `workers.dev`, Mercado Pago e Geoapify. Verificado dentro do WebView real: chamada ao Worker → 403. Nenhum dado de produção é lido/gravado e nenhum crédito é gasto. Billing/Firebase nativos ficam inertes.
- **Botão verde "R"** abre o painel: perfil de desempenho (auto/manual), mapas regionais (listar/baixar/pausar/excluir/usar), pesquisa de endereço, benchmark de otimização (20–500) e **"Entrar sem conta (modo teste isolado)"**.
- **Integrado ao fluxo real do app:** `geocodificacao.js` tenta o Radian Geocoder local primeiro; `servico-rota.js` usa o Radian Engine (sequência + percurso pelas ruas) quando há pacote de malha que cobre as paradas; senão segue o fluxo anterior. Sem pacote carregado, nada muda.

## Como instalar e testar no celular
1. Arquivo: `android-teste/saida/Radian-Teste-0.1-debug.apk` (11,6 MB). Copie para o celular (cabo, Drive, WhatsApp) e instale (permita "fontes desconhecidas" para o app que usar para abrir o arquivo). Ele **não substitui** o Radian atual.
2. No PC, na pasta do projeto: `node scripts/servir-mapas-teste.cjs "<pasta com catalogo.json e pacotes>" 8765` (os pacotes de teste foram gerados na pasta temporária da sessão; ver `scripts/gerar-manifesto-mapas.cjs`). O PC e o celular precisam estar no mesmo Wi-Fi. No painel, URL: `http://192.168.0.117:8765/catalogo.json` (o IP do seu PC na rede; confira com `ipconfig`).
3. Painel R → **Ver regiões** → baixar "SP capital — endereços" (33,5 MB) e "SP Zona Leste — malha viária" (15,1 MB) → **desligue o Wi-Fi/dados** → abra o app, "Entrar sem conta", importe uma planilha de endereços de SP (zona leste, no recorte do pacote) e otimize.
**Os pacotes de endereços usam o CNEFE/IBGE: só para o seu teste pessoal; não distribuir enquanto a redistribuição não for confirmada.**

## O que funciona OFFLINE e o que ainda exige internet
| Recurso | Offline? |
|---|---|
| Abrir o app, interface, histórico, importar planilha | Sim (assets embutidos; dados no aparelho) |
| Pesquisa/geocodificação de endereço | Sim, com pacote de endereços instalado (recusa o que não achar; sem Geoapify no APK de teste) |
| Otimização + percurso pelas ruas | Sim, com pacote de malha da região (só dentro da caixa do pacote) |
| Leitura de QR/código de barras | Biblioteca embutida (html5-qrcode); **não testado em aparelho** |
| GPS / voz (TTS Android) | Código herdado do app; **não testado em aparelho** |
| **Mapa visual (tiles)** | **NÃO** — tiles ainda vêm de openfreemap.org/OSM (internet). Pacote de tiles offline é a próxima etapa |
| Login / assinatura / sincronização | Desativados nesta variante (isolamento) |
| Navegação curva a curva própria | Não implementada ainda (usa o código herdado) |
| Atualização por APK | Não incluída nesta variante |

## Medições no emulador (Pixel 7 AVD, 2 GB, 2 núcleos, x86_64, API 37, GPU por software) — NÃO representam celulares reais
Perfil automático: **Leve** (≤4 núcleos). Heap JS ≈ 82 MB com os dois pacotes abertos. Download de 49 MB da LAN: 36,6 s + 14,9 s (verificação SHA-256 por bloco + gravação no IndexedDB). Abrir os dois pacotes: 7,7 s. Fluxo completo pelo código do app: 20 paradas = 10,8 s geocodificação + 14,4 s otimização/traçado; 50 = 23,7 + 10,0 s; 100 = 43,0 + 8,5 s; 200 = 82,4 + 13,4 s (todas resolvidas localmente, sem rede). No PC o mesmo fluxo com 50 paradas leva ~3,7 s. **A geocodificação em lote está lenta (≈0,4 s por parada no emulador): provável custo de eventos/atualização de interface por parada (`resumo()` O(n²) + render), não do índice (0,04 ms/consulta no PC). Ainda não perfilado.**
Não medidos: bateria, temperatura, FPS, estabilidade por horas, memória nativa total, recuperação após o Android matar o processo.

## Auditoria do contador/Geoapify (item 9)
- O **cliente web nunca chama o Geoapify diretamente** (nenhum `api.geoapify.com` em `js/` ou `index.html`). Todas as chamadas passam por Workers.
- Há **dois arquivos de Worker com 3 chamadas diretas cada** (geocode/search, routeplanner, routing): `cloudflare/WORKER-HOLY-FROG-V79-…txt` (o ao vivo, holy-frog) e `cloudflare/geocodificacao-worker.js` (`pacote-emato-rotas`). **Se ambos estiverem implantados, os dois precisam do mesmo Durable Object** (binding com `script_name`) — senão o contador enxerga só metade do consumo. Confirme no painel Cloudflare quais Workers existem.
- Outros caminhos que ignorariam o contador: a mesma `GEOAPIFY_API_KEY` usada em qualquer outro lugar (outro Worker, script local, página do Geoapify) — **só você consegue conferir** no painel do Geoapify (uso por chave/IP). Recomenda-se gerar uma chave nova exclusiva do Worker contado e revogar a antiga ao ativar.
- O contador cobre créditos/dia, por usuário, simultâneas, duplicadas e rajada; custo próprio ≈ 2 req + 2 escritas por chamada paga e **negados não escrevem**; falha fechada se o DO sumir. Limites de armazenamento do Durable Object (linhas escritas/lidas por dia) estão muito acima do uso máximo (≤ ~5.400/dia contra 100 mil na cota gratuita informada pela Cloudflare — confirmar no painel). **Não publicado; aguardando sua revisão.**

## Atualização 0.2 — geocodificação em lote
Causa da lentidão: a lista e o mapa eram redesenhados a cada endereço (`pemato:geo:update`). Agora as atualizações são agrupadas em um quadro de animação (`roteirizacao.js`). Emulador (mesmas condições acima): 200 endereços **82 s → 0,56 s**; 100 → 0,24 s; 50 → 1,1 s. Otimização + traçado (200 paradas, emulador): 14,5 s. Continua sendo medição de emulador, não de celular.

## Versão 0.3 — Engine em segundo plano + Dijkstra mais rápido
- `js/engine/engine-worker.js`: a malha, a matriz, a otimização e o traçado rodam em um Web Worker; a interface não executa mais esse cálculo. O app chama `RadianMotorLocal.calcular()` (assíncrono, com progresso). Instalar por cima do 0.2 preserva os mapas baixados (mesma assinatura/ID; conferido no emulador).
- `radian-engine.js` (mesmo resultado, testes iguais): heap em arrays tipados sem alocação, restrições de conversão consultadas só nas arestas que têm restrição, reset por lista de nós tocados em vez de `fill` de 566 mil posições. PC (Zona Leste): matriz 3,7–4,6 s → 2,2–2,6 s (~1,8×), custos de rota idênticos.
- Emulador 2 GB/2 núcleos (não é celular), zona leste, total matriz+otimização+traçado: 50 paradas 5,5 s · 100 → 7,4 s · 200 → 8,2 s (era 14,5 s) · 300 → 10,1 s · 500 → 21,1 s. A primeira execução logo após abrir o app é bem mais lenta (JIT/abertura). Pior pausa de quadros medida ainda ~400–700 ms no emulador (CPU de 2 núcleos disputada com o próprio emulador): **não comprovado** que a interface fica fluida; precisa de teste em celular.
- Próximo: paralelizar a matriz em vários Workers nos perfis Equilibrado/Alto, e ALT/CH apenas se as medições justificarem.

## Versão 0.4 (em andamento)
- **Mapa visual offline** (`js/mapa/mvt-vias.js` + worker): tiles vetoriais MVT gerados no aparelho a partir da malha `.rgraph` aberta, servidos ao MapLibre pelo protocolo `radian://z/x/y`. Classes por velocidade (local/coletora/rápida), sem rótulos de rua ainda (faltam glifos offline). Ativação: caixa "Usar mapa offline" no painel R, ou automático sem internet. Cobre só a região do pacote de malha instalado. Verificado no emulador (renderiza ruas da Zona Leste, 0 erros); tempo de 1ª pintura ~15 s no emulador (a malha ainda abria em segundo plano).
- **Navegação curva a curva** (`js/engine/manobras.js`, teste `tests/manobras.test.cjs`): o Engine gera passos (partida, direita/esquerda/ligeiramente/fechada, retorno, chegada, troca de rua) no formato Geoapify, então o módulo de navegação/voz existente (setas, instrução, fala) funciona com rota 100% local. Ainda a validar em rota real no aparelho (recálculo automático e GPS).
- **Recuperação da rota após morte do processo**: verificado no emulador (`am force-stop`, novo PID): a rota ativa (2 paradas, 1 entregue) voltou intacta via `PacoteEMatoRotaStore` (IndexedDB + snapshot local). Ainda NÃO verificado: reabrir direto na tela de navegação/próxima parada, e GPS em segundo plano.
- **Matriz paralela** (`ajudantesMotor` por perfil: Leve 0, Equilibrado 0, Alto até 3, limitado a núcleos−1): cada ajudante é um Worker com sua cópia da malha (+~45 MB por zona) e calcula uma fatia das origens; teste prova matriz idêntica. No emulador de 2 núcleos **não houve ganho mensurável** (medição ruidosa), por isso só o perfil Alto usa; falta medir em celular de 6+ núcleos.
- Pendente (exige código Kotlin nativo e aparelho): GPS em segundo plano (serviço em primeiro plano + permissões), câmera nativa com leitura contínua de QR/código de barras (CameraX + ML Kit é gratuito mas é biblioteca do Google — avaliar ZXing, Apache-2.0, para manter tudo livre), cache de rótulos de ruas no mapa offline, mesclagem OSM+CNEFE.

## Versão 0.5
- **Mapa offline pré-gerado (`.rtiles`)**: tiles com nomes de ruas/avenidas gerados no PC; no aparelho abrir = 0,9–2,8 s (antes ~10–28 s construindo o grafo só para desenhar). MapLibre só pede os tiles da área visível. Fontes (Noto Sans, OFL) embutidas em `radian-teste/fontes`. Pacote Zona Leste: 8,1 MB. O desenho no emulador continua lento (~17 s até ociosidade: renderização WebGL por software, 5 quadros em 17 s) — **só um celular mostra o desempenho real do mapa**.
- **GPS nativo em segundo plano**: `NavegacaoService` (serviço em primeiro plano, LocationManager/AOSP, sem Google Play Services) + ponte `Android.iniciarGpsNativo/pararGpsNativo`; o WebView recebe os fixes via `window.RadianGpsNativo` e o shim substitui `watchPosition`. Emulador: com `adb emu geo fix` os fixes chegaram com app na tela, na tela inicial (outro app) e com a tela apagada. Filtro de precisão + Kalman (ruído 11,6 m → 2,2 m em teste sintético) + projeção na via (`projetar`, só em movimento). Não validado: precisão real em rua, bateria, kill por fabricante (Xiaomi/Samsung/Motorola).
- **Recálculo offline**: `calcularRotaPelasRuas` usa o Engine local (`RadianMotorLocal.tracar`) quando a malha cobre os pontos, com manobras; a navegação existente já recalcula ao sair da rota. Não validado em rota real.
- **Scanner nativo** (`ScannerActivity`): CameraX 1.3.4 + ZXing core 3.5.3 (ambos Apache-2.0), análise só do plano Y de um recorte central, linha animada, lanterna, toque para focar, bipe+vibração, anti-duplicidade (3 s), modo "Vários" (várias etiquetas por quadro), responde ao app via `Android.scannerResultado`. **Escolha ZXing e não ML Kit** por: sem Google Play Services (aparelhos baratos/Huawei), ~0,6 MB vs vários MB + modelo, licença livre; a comparação de precisão/velocidade vs ML Kit exige aparelho físico e códigos reais — não feita. A câmera do emulador não funciona (HAL aborta), então a leitura em si **não foi testada**; só a abertura da tela.
- **Roteirização**: otimização com partida a quente entre rodadas (PC, 500 paradas: 1,1 → 0,7–0,8 s de otimização; custo equivalente). Medi k=6/8/12 vizinhos: o tempo só muda de lugar (matriz × rodadas), sem ganho líquido. O ganho real para paradas espalhadas exige CH/ALT (não implementado; o gargalo é o Dijkstra por origem).
- Arquitetura nacional: `docs/android/ARQUITETURA-NACIONAL.md`.

## Versão 0.6
- **"Entrar sem conta" corrigido.** Causa: a tela de login (`#telaBloqueio`, z-index 1.000.000) cobria o botão "R" onde ficava o atalho. Agora há um botão "Entrar sem conta (modo teste)" na própria tela de login; verificado no emulador (instalação limpa → toque → app principal). CameraX subido para 1.4.2 (bibliotecas nativas alinhadas a páginas de 16 KB; o 0.5 mostrava aviso de compatibilidade em aparelhos 16 KB).
- **Qualidade da roteirização (ILS — busca local iterada)**, malha real Zona Leste SP, PC, `tests/bench/otimizacao-qualidade.bench.cjs` (custo = minutos de deslocamento exatos na malha, mesma instância antes/depois):
| Cenário | Antes (min · km) | ILS 2 s (min · km) | ILS 5 s | Δ tempo (2 s) |
|---|---|---|---|---|
| próximas 100 | 174,4 · 70,4 | 170,4 · 69,4 | 163,3 · 64,2 | −2,3 % |
| próximas 200 | 433,2 · 179,8 | 417,9 · 172,9 | 415,5 · 171,7 | −3,5 % |
| espalhadas 100 (6 bairros) | 324,0 · 154,0 | 320,7 · 149,9 | 320,7 · 149,9 | −1,0 % |
| espalhadas 200 | 551,4 · 278,0 | 506,3 · 248,6 | 503,9 · 245,0 | **−8,2 % (−29 km)** |
| próximas 500 | 819,5 · 318,5 | 780,2 · 301,0 | 786,4 · 302,4 | −4,8 % |
| espalhadas 300 | 714,4 · 337,6 | 689,6 · 323,8 | 673,9 · 317,6 | −3,5 % |
O orçamento de ILS é por perfil (Leve 1,5 s · Equilibrado 3 s · Alto 6 s), medido em tempo real: celular lento faz menos iterações, nunca pior que antes. O motor não impõe limite de paradas.
- Emulador (2 núcleos, máquina sem outra carga): 100 paradas 2,2 s · 200 → 3,5 s · 500 → 6,1 s (inclui matriz, ILS e traçado). Medições anteriores no emulador estavam inflacionadas por carga concorrente no PC — comparar só dentro de uma mesma sessão.
- **CH/ALT (avaliação, não implementado):** o grafo é por arestas (com restrições de conversão), o que complica CH; ALT ajuda consulta ponto a ponto, não a matriz um-para-muitos usada na otimização. Com matriz em ~1–2 s no PC para 300 paradas espalhadas, o ganho prioritário veio da qualidade (ILS). CH segue como opção só se medições em celular fraco mostrarem a matriz como gargalo.
- **Geocoder neutro de país:** `js/geocoder/locales.js` (pt-BR, en, es) define tipo de via (prefixo/sufixo), títulos, ordem número/rua e código postal; `criarIndice(pontos, localidade)` e `geocodificar(..., {localidade})`. Teste: "100 N Main St, Springfield, IL 62704" resolve no índice `en`; pt-BR inalterado. Falta: pacotes de endereços de outros países (fonte livre, p. ex. OpenAddresses/OSM) e declarar a localidade no catálogo de regiões.

## Versão 0.7

**Engine (PC, Zona Leste de SP, mesmas entregas/malha/custo = tempo de moto exato na malha; `tests/bench/comparar-algoritmos.bench.cjs`)** — custo real em min / km:

| Cenário | Vizinho mais próximo | + Or-opt/2-opt | + ILS 2 s | + ILS 6 s |
|---|---|---|---|---|
| próximas 200 | 499,3 / 212 | 435,0 / 177 | 414,5 / 169 | 406,5 / 165 |
| espalhadas 200 | 540,0 / 251 | 490,2 / 222 | 473,3 / 211 | 469,6 / 209 |
| espalhadas 300 | 724,6 / 342 | 703,2 / 321 | 693,4 / 316 | 661,0 / 296 |

O vizinho mais próximo sozinho perde 15–18 % para a busca local em entregas próximas; ILS reduz mais 5–6 %.
Mão única, acesso de moto e restrições de conversão já entram no grafo (`radian-engine.js`); pontes/barreiras são tratadas porque só existe rota pelo grafo real (sem caminho = ponto marcado, nunca reta). Não implementamos CH/ALT: a medição não mostrou a matriz como gargalo no PC e falta medir em celular.

**Inserção em rota ativa (`inserirParada`)**: 10 entregas novas numa rota de 200 espalhadas — +17,1 min, 1,3 s (60 rotas exatas) contra 7,5 s para reotimizar tudo; a rota inserida ficou 0,5 % pior que a reotimização completa (490,4 × 488,0 min). Boa para o entregador que recebe pedidos durante a rota; reotimizar tudo continua disponível. Ponte: `RadianMotorLocal.inserir(pts, ordem, novo, fim)` (ainda sem botão na interface).

**Geocodificador** (`tests/bench/geocoder-independente.bench.cjs`, amostra independente do índice): "não encontrado" por erro de digitação caiu de 18,8 % para 5,3 %. Mesclagem OSM+CNEFE (`js/geocoder/mesclar-fontes.js`, `scripts/mesclar-enderecos.cjs`): com reserva de teste, +3,7 p.p. de acertos exatos; divergências > limite viram `ambiguo`, nunca coordenada inventada. Resultados sempre reportados separados: exato / aproximado / ambíguo / não encontrado.
**Licenças**: OSM (ODbL) pode ser redistribuído com atribuição e compartilhamento pela mesma licença. CNEFE/IBGE e GeoSampa: redistribuição **não confirmada** → uso apenas local, não vai para o catálogo público nem no APK.

**Benchmark contra concorrentes**: `node scripts/benchmark-rota.cjs <malha.rgraph> <entregas.csv>` (CSV `id,lat,lon[,ordem_externa]`). Avalia a ordem do Radian e a ordem exportada do Spoke/Circuit com o mesmo custo (min, km, trechos sem caminho) e tempo de processamento. Memória, bateria e celular fraco só em aparelho físico: protocolo — mesmas 100/200 entregas, bateria 100 %, brilho fixo, `adb shell dumpsys batterystats --reset` antes e `dumpsys meminfo <pacote>` e `batterystats` depois, 3 repetições por app; anotar modelo/RAM. **Nenhum resultado contra Circuit/Spoke foi medido ainda; não afirmamos superioridade.**

**Expansão internacional**: ver `docs/android/ARQUITETURA-INTERNACIONAL.md`.
**Ainda exige celular físico**: GPS/navegação/voz em movimento, câmera/leitura de código (ZXing × ML Kit), bateria, fluidez do mapa, velocidade da matriz em aparelho de 2–3 GB.

## Versão 0.8 (consolidação)

- **Engine**: restrições do entregador — `prioritaria` (vem antes das demais pendentes) e `posicaoFixa` (entrega exatamente na N-ésima posição entre as pendentes) em `aplicarRestricoes/otimizarComRestricoes`; editor de parada ganhou os dois campos; concluídas ficam fora da reorganização. Custo de restringir é real e vem à tona: no conjunto espalhadas-100, 3 fixas + 5 prioritárias subiram o deslocamento de 357 para 513 min (restrições arbitrárias em polos distantes). **Adicionar entrega em rota ativa**: ao escolher "manter ordem atual", a parada nova entra na posição de menor custo extra (`inserirNaMelhorPosicao`, rotas reais), sem mexer nas demais; "otimizar novamente" continua disponível.
- **ILS**: busca local restrita à janela da perturbação (mais iterações no mesmo tempo) e Or-opt com segmentos até 10 (antes 3). Teste de 5 variantes em 4 conjuntos (ILS 3 s): média 449,5 min com janela+Or-10 contra 463,0 do ILS global anterior (−2,9%); resultado varia por instância (espalhadas-100 piorou 344,7→356,6 contra a variante anterior com janela e Or-3). Não é ganho uniforme.
- **Geocoder**: CEP/bairro agora desempatam nomes parecidos e são preferência, não exigência (CEP da base pode diferir). Rua desconhecida com CEP vira *candidato por CEP* (nunca resposta confirmada): na amostra independente, 57,8% dos candidatos ficaram a ≤150 m; antes eram 0. Pacotes de localidade `fr` e `it` (além de pt-BR, en, es).
- **Benchmark reproduzível**: `benchmarks/conjuntos/{proximas,espalhadas}-{20,50,100,200,300,500}.csv`, geração com semente fixa (`scripts/gerar-conjuntos-benchmark.cjs`), execução `scripts/rodar-conjuntos-benchmark.cjs`, resultados em `benchmarks/RESULTADOS-PC.md`. Para comparar com Spoke/Circuit: importar o CSV no app deles, exportar a ordem e passar `--externo=ordem.csv` (colunas `id,ordem_externa`).
- Auditoria: `docs/android/AUDITORIA-0.8.md`. Nenhuma comparação com concorrentes foi medida.

## Versão 0.9 (candidata a consolidação)

- **Engine**: ILS em 3 fases (janela+Or-10 → global+Or-3 → janela, outra semente), cada fase parte da melhor solução e só a troca se o custo cair; toda otimização passa por `verificarOrdem` (permutação exata, fixas e prioridades) — erro em vez de resultado inválido. Variação entre sementes continua (~±3% por instância): não há como garantir que uma versão nova nunca ache menos que outra em um caso isolado; garante-se que dentro de uma execução nada piora. Restrições devolvem `acrescimoPct`; acima de 15% o app avisa o entregador (minutos extras). O motor online antigo **não ignora mais** prioridade/posição fixa: se o Radian Engine local não puder atender, a otimização para com explicação. Inserção em rota ativa respeita posições fixas e prioridades (`minPos/maxPos`) e avalia 10 candidatas pelas ruas.
- **Geocoder**: `nivel` de confiança (alta/media/baixa/ambigua/nenhuma) — só informativo; CEP nunca confirma sozinho (continua `ok:false` + candidato a confirmar). Correção manual no mapa fica gravada por endereço (`correcoes.js`, só no aparelho) e é reutilizada nas próximas entregas do mesmo logradouro+número+cidade (CEP/bairro divergentes anulam).
- **Estabilidade**: achados e correções — (1) ao restaurar a rota, `proximaParadaId` podia apontar para entrega já concluída (teste novo `rota-reabertura.test.cjs`); (2) o ponteiro da rota ativa agora é lido primeiro do IndexedDB (confirmado ao salvar) e só depois do localStorage, que o WebView pode não ter gravado se o processo morrer de repente.
- **Diagnóstico** (painel "R" → seção 4): tempos de geocodificação/matriz/otimização/total, km e minutos, memória (heap JS + PSS nativo), precisão do GPS, perfil. "Copiar" ou "Compartilhar relatório" (folha de compartilhamento do Android) gera JSON só com números e rótulos fixos — sem endereços, coordenadas, códigos, nomes ou credenciais (teste `diagnostico.test.cjs`).
- Investigação de desvios (`tests/bench/desvios-retornos.bench.cjs`): em trechos curtos (<500 m em linha reta), 4–7% têm caminho >2,5× a reta; somam 2,2–6,1% dos km. Parte vem de mão única/canteiros entre pistas. Não implementado: considerar os dois lados da avenida.
- Critérios e bloqueios do 1.0: `docs/android/CRITERIOS-VERSAO-1.0.md`.

## 0.9.1 (consolidação, versionCode 10)
Sem funcionalidades novas de produto; só consolidação medida:
- Rota única com **A\***: mesma saída (182 pares, 0 divergências), traçado ~58% mais rápido em PC.
- ILS em 5 fases com 3 reinícios e opção `semente`; cada fase só aceita melhoria. Média 0,6–1,4% melhor em 200 paradas; variância entre sementes ≈1%.
- Lado da avenida/retornos: potencial medido ≤2,4%; não implementado (ganho pequeno, risco de regressão).
- Créditos OSM no painel "R" (seção 5) e em `CREDITOS-E-LICENCAS.md`.
- Estado honesto do produto: `ESTADO-DO-PRODUTO.md`.
- Emulador (20 paradas): tela "Rota calculada" correta; matriz ≈15 s no perfil Leve (emulador, não representa aparelho real).
Nada foi medido em celular físico.

### 0.9.2 (correções, versionCode 11)
- Geocoder: rua com trechos separados >1,5 km sem CEP/bairro agora **pede confirmação** (antes aceitava "exata" até 21 km errada). Erradas 1,2% → 0,4% (endereço completo); exatas automáticas 63,9% → 51,3%. Ver `benchmarks/RESULTADOS-GEOCODER.md`.
- "Otimizar rota" desabilitado sem entregas pendentes.
- Entrar sem conta: tela de login escondida desde o início quando já se entrou antes (sem clarão); entrada local após 100 ms (antes 1,5 s).
- Removido "TESTE22" de textos visíveis (botão Google, diagnóstico de sessão).
- Abertura a frio no emulador (DCL ≈28 s): ~250 recursos, bibliotecas grandes carregadas de forma bloqueante (xlsx, maplibre, jspdf, pdf.js, firebase×3, ~12 s cada em paralelo no emulador). Só otimizar com medida em aparelho real.
- Traçado progressivo: não implementado — com A* o traçado caiu ~58%, o ganho de torná-lo preguiçoso não compensa o risco agora.
- Plano de migração nativa: `PLANO-MIGRACAO-NATIVA.md`.

### 0.9.3 (versionCode 12)
**Geocoder** (6.000 endereços; `benchmarks/RESULTADOS-GEOCODER.md`)
- Erro de 18 km: o endereço de verdade era de **outro município** (Santo André, CEP 09010-160); o índice cobre só a capital, onde existe rua de mesmo nome. Agora: CEP informado que não bate com nenhum trecho da rua → `cep_divergente` (pede confirmação); `cidade` informada ≠ município do índice → `fora_da_cobertura`. Com CEP no endereço: **0 erros >2 km** em 5.062 endereços. Sem CEP nem cidade, 6 de 6.000 (0,1%) seguem erradas (outro município): sem esse dado não há como saber.
- Erro de digitação: índice de trigramas + Damerau-Levenshtein (transposição = 1 edição) no lugar da varredura da cidade. 1.500 endereços × 4 variantes: **319 s → 25 s** (≈12×); letras trocadas 42,0% → 46,3% exatas. Corrigido também um bug antigo: palavras com "d" nunca eram corrigidas.
- Região da rota só **ordena** candidatos (★ = mais perto); nunca exclui nem aceita sozinha. Ao "Marcar no mapa", os candidatos aparecem como pinos laranja (toque escolhe o ponto).
- Resultado honesto, endereço completo, 6.000: exatas 51,9%; aceitas e erradas (>150 m) **1,0%** (0,4% na amostra de 1.500: a maior revelou mais casos); ~22% pedem confirmação + 17% ambíguas. Periferia: 20,8% exatas, 2,0% erradas, 16,6% não achadas. Dos 61 erros, 50 estão entre 150 e 600 m (divergência OSM×CNEFE em ruas longas) e 6 passam de 2 km (outro município). Ainda **não** dispensa a confirmação do entregador na periferia.
- Overture/OpenAddresses (leitura direta): o Overture lista **IBGE (CNEFE) como fonte do Brasil, "CC0", distribuído por AddressForAll** (acesso em 2024-10-13); o OpenAddresses tem 27 pastas estaduais (`sources/br/*`) que, nas 3 lidas (AC, AL, AM), pedem **atribuição ao IBGE**, sem texto de licença. Divergem (CC0 × atribuição), então **nada foi baixado ou distribuído**; falta confirmar nos metadados do IBGE/AddressForAll. Se confirmado, o Overture é o caminho mais simples para o Brasil e outros países.

**Abertura / carga sob demanda** (emulador, mesmas condições, `DOMContentLoaded` em ms): antes 67.708, 30.435, 75.181, 45.653 (mediana ≈56 s) → depois 24.049, 15.928, 16.274, 22.967, 16.256 (mediana ≈16 s), cerca de 3× mais rápido. XLSX, jsPDF, PDF.js, QRCode e leitor de QR carregam do próprio APK só no primeiro uso (XLSX ≈0,8 s; as outras <0,25 s). Firebase e MapLibre seguem no início (login e mapa dependem deles). É número de emulador, **não** de celular, e a variação entre rodadas é grande.

**Navegação nativa (experimental, desligada por padrão)**: `GuiaNativo.kt` (Kotlin puro, 4 testes JVM) dentro do serviço de GPS em primeiro plano. Fala as manobras em 3 fases por velocidade, detecta desvio (3 fixes seguidos), chegada e "destino próximo", recupera o progresso após salto e guarda eventos para a interface ler ao voltar. Liga no painel "R". Desligada, a navegação JavaScript segue igual (a voz JS só é silenciada quando a nativa está ativa). **Limites:** recalcular a rota ainda é do Engine em JS (o guia nativo avisa "Recalculando" e a interface recalcula quando acordar); usa a polilinha e as frases já geradas pelo app; mapa e posição na tela continuam no WebView. Falta rota real em aparelho.

## 0.9.4 (versionCode 13) — Geocoder nativo em Kotlin (experimental, desligado por padrão)
- **O que é:** `android-teste/app/src/main/java/com/pacoteemato/app/geocoder/` — porte fiel de `js/geocoder/radian-geocoder.js` (a versão JS continua sendo a **referência e o plano B**): normalização/interpretação (pt-BR + en/es/fr/it por pacotes de localidade), trigramas + Damerau-Levenshtein, CEP divergente, ruas homônimas, interpolação, candidatos, município. Mesmo arquivo `.rgeo2`, sem conversão.
- **Leitura mapeada em memória:** offsets, contagens e pontos ficam no arquivo mapeado (`FileChannel.map`), fora do heap; só o diretório de ruas (nome/núcleo) e um cache LRU de ruas decodificadas ficam no heap. A busca por CEP varre ruas uma a uma, sem materializar o índice inteiro.
- **Ponte:** `Android.geoNativo*`. O JS entrega o pacote ao Kotlin em blocos de 512 KB **uma vez por versão** (assinatura `id|versão|bytes`); depois só abre o arquivo. Liga no painel "R" ("Geocoder nativo"); vale na próxima abertura do pacote. Se falhar, cai para o JS. Custo: o pacote fica duplicado (IndexedDB + arquivo) até a migração do armazenamento.
- **Testes:** 800 consultas sintéticas (`tests/gerar-golden-geocoder.cjs`) + 3.000 consultas em **dados reais** (CNEFE São Paulo, 5,56 milhões de endereços, 47.236 ruas; `tests/bench/golden-real.bench.cjs`): **0 divergências** entre JS e Kotlin em ok/motivo/precisão/nível/coordenadas.
- **Medidas (JVM do PC, NÃO celular; valem só como ordem de grandeza):** abrir 0,58 s; heap Kotlin +13 MB após abrir e +20 MB após 3.000 consultas (arquivo mapeado de 33 MB fora do heap); 0,91 ms/consulta (JS em Node: 0,82 ms). O JS mediu RSS +300 MB no Node — métrica diferente (RSS × heap), **não é comparação direta**. Ganho de memória/velocidade em aparelho de 2–3 GB: **não medido**.
- **Licenças (pesquisa de 08/12/2026, nada redistribuído):** Overture lista "IBGE" para o Brasil como CC0, distribuído pela AddressForAll, sem citar CNEFE; o OpenAddresses `br/sp/statewide.json` aponta a página do CNEFE como origem e exige atribuição ao IBGE, sem texto de licença. As páginas do IBGE e os metadados (`metadadosgeo.ibge.gov.br`) responderam 403 para o leitor automático: **licença do CNEFE segue não confirmada**. Para benchmark local o CNEFE foi baixado do FTP público do IBGE e não é distribuído.

## 0.9.5-radian-teste (versionCode 14)
- Novo botão no painel "R": **Testar sequenciador: JavaScript × Kotlin**. Gera uma matriz sintética de 200 paradas, roda o `otimizarMatriz` em JS e o `OtimizadorMatriz.kt` (3 sementes, 2 s cada) e escreve no Registro custo médio, iterações e tempo da busca local. É o portão de medição em aparelho real do Engine nativo; **não altera rotas** (o sequenciador ainda não está ligado ao fluxo do app: o Web Worker não alcança a ponte Kotlin). Tela parada ~15 s durante o teste.
- Validado: compilação, testes JVM e sintaxe do JS; **o botão não foi executado em aparelho/emulador nesta rodada**.

## 0.9.6-radian-teste (versionCode 15)
- Corrige: a caixa "Geocoder nativo" do painel "R" não gravava a escolha (o 0.9.5 trouxe o botão do sequenciador por cima da declaração `const gn`; o evento nunca era ligado — defeito presente também no 0.9.5 e no 0.9.4 após a inserção do botão no 0.9.5; no 0.9.4 a caixa funcionava por código, mas não foi testada na tela).
- Corrige: lista de regiões duplicada quando "Ver regiões" e a conclusão de um download disparavam a listagem ao mesmo tempo.
- Versão exibida no diagnóstico atualizada. Validado: compilação, testes JVM, sintaxe. **Não reexecutado no emulador ainda.**
- **Verificado no emulador (0.9.6):** a caixa "Geocoder nativo" grava `rt_geo_nativo` nos dois sentidos (acionada por clique no DOM via depuração; toque físico não conferido, pois o emulador estava travado por "System UI isn't responding"); 3 cliques simultâneos em "Ver regiões" geram 1 entrada (sem duplicata); o geocoder nativo abre sozinho na partida seguinte quando a chave está ligada. Tempos de consulta nesta rodada (98–1324 ms) foram inflados pela sobrecarga do emulador e **não** servem de comparação JS × nativo; essa medição segue pendente (precisa de aparelho real ou emulador estável).

## 0.9.7-radian-teste (versionCode 16)
- Novo no painel "R": **Testes guiados** — "Executar bateria de testes" (sequenciador JS×Kotlin 3 rodadas + geocoder no modo atual + sessão: modo, bateria, RAM), "Exportar relatório único" (todas as baterias salvas + GPS/tempos/memória/eventos já coletados sozinhos) e "Limpar testes salvos". Os testes ficam no aparelho (`rt_testes`) e sobrevivem ao fechar o app. Relatório só com números/enums fixos (teste unitário garante que texto livre é descartado).
- Componentes nativos continuam **desligados por padrão**; o JavaScript segue como alternativa.
- PC: `android-teste/Iniciar-Servidor-Radian.bat` (dois cliques) prepara `catalogo.json` com URLs relativas e serve `android-teste/pacotes-teste/` na porta 8765, imprimindo e copiando o endereço do Wi-Fi. Pacotes (git-ignorados, não distribuir): endereços SP (com município), malha e mapa da Zona Leste regenerados do OSM/Geofabrik (ODbL) após a limpeza de armazenamento. Guia: `GUIA-TESTE-ENTREGADOR.md`.

## 0.9.8 (candidato a 1.0)
`saida/Radian-Teste-0.9.8-debug.apk`. Igual à 0.9.7 mais a correção do scanner (leitor TRY_HARDER + rotação 90° manual; teste ZXing com 100% nos códigos limpos). JavaScript segue como padrão; nativo desligado. Pendente: validação em celular físico (câmera real, GPS em movimento, bateria, celular básico).
