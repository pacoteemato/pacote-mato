# Radian Android nativo — Etapa 1: auditoria e arquitetura

Data: 2026-12-07 · Base: `main` @ 7d69df0 · Branch: `android/migracao-nativa`
Status: **auditoria concluída; nenhuma linha do app foi alterada.** Nada foi publicado, contratado ou excluído.

## 1. O que existe hoje (fatos verificados no código)

| Item | Situação |
|---|---|
| App | PWA em JS puro (~29 mil linhas: `app.js` 7,4k, `roteirizacao.js` 2,8k, `navegacao.js` 2,2k, `mapa.js` 0,9k, `servico-rota.js` 0,7k). Sem framework, sem build. |
| Hospedagem | GitHub Pages (`pacoteemato.github.io/pacote-mato/`), publicado a partir da `main`. **Não há service worker** (o app só limpa caches antigos). |
| Mapa | MapLibre GL JS + tiles `tiles.openfreemap.org` (e fallback `tile.openstreetmap.org`). |
| Backend | Cloudflare Worker "holy-frog" (`holy-frog-272c.joaovitor250p.workers.dev`): proxy para **Geoapify** (geocode, routing, routeplanner), **Mercado Pago** (pagamentos), **Firebase** (Auth via identitytoolkit, Firestore via REST) e painel admin. |
| Firebase | Projeto `pacote-e-mato` (Auth + Firestore). Coleções: `usuarios`, `rotas_v*`, `dispositivos_bloqueados`, `sistema_config`. |
| Dados locais | localStorage: `usuario_zap_salvo`, `historico_rotas_usuario`, `rota_ativa_completa`, `pemato_config_v2`, `voz_preferida`, `tema_preferido`, `app_device_hw_id`, `pemato_auth_uid_zap_*`, etc. IndexedDB: `pacote_e_mato_rotas_v2`, `pacote_e_mato_historico_db`, `pacote_e_mato_geocache_v1`. |
| Câmera/QR | `html5-qrcode` (CDN) — depende de WebView/navegador. |
| Importação | XLSX/CSV (SheetJS), PDF (pdf.js, leitores por transportadora), bipagem. |
| Voz | Web Speech/TTS do navegador; já existe ponte opcional `window.Android.falar/pararVoz`. |
| Ponte nativa legada | O app já espera um objeto `window.Android` com: `entrarContaGoogleV`, `vincularContaGoogle`, `solicitarArquivoCompartilhado`, `confirmarArquivoCompartilhado`, `atualizarRotaPendente`, `falar`, `pararVoz`. Este é o contrato que qualquer shell nativo deve cumprir (ou substituir). |
| APK existente | PR #26 / branch `apk-capacitor`: Capacitor 7 empacotando os arquivos **localmente** (`webDir: www`), appId **`br.com.pacoteemato.app`** (protótipo; a produção real é `com.pacoteemato.app` — ver APK-RADIAN-TESTE.md), Google Login via `@capgo/capacitor-social-login`, workflow de build. É WebView com assets locais (não abre o site), mas não é app nativo. |
| CI | Um workflow de testes (`testes-migracao.yml`). Sem workflow de release. |

## 2. Ambiente de desenvolvimento desta máquina

Android Studio, SDK (platforms 36/37, build-tools 35/36, emulator, ndk, cmake), `adb`, 3 AVDs (Pixel_7*). JDK do sistema é 25 (Gradle/AGP exigem 17 ou 21: usar o JBR do Android Studio). Hardware: i5-6300U, 14 GB RAM, **~21 GB livres em disco** — suficiente para um projeto, apertado para vários emuladores/mapas offline. Emulador roda lento nessa CPU; testes de GPS, câmera e bateria precisam de aparelho físico.

## 3. Avaliação técnica honesta

**Escopo.** Reescrever tudo em Kotlin/Compose equivale a reconstruir ~29 mil linhas de regras de negócio (importação por transportadora, agrupamento de endereços, bipagem de múltiplos, otimização, navegação por manobras, partilha, pagamentos, admin). É um projeto de meses. Fazê-lo de uma vez e "trocar a chave" tem alto risco de regressão para quem entrega todo dia.

**Recomendação: migração em camadas, mantendo o app atual funcionando.**

1. **Fase A — Shell nativo próprio (Kotlin), sem site.** Activity nativa que carrega a interface atual dos assets empacotados no APK (nunca do site), expondo o contrato `window.Android` acima. Mantém 100% das funções e dados e já elimina a dependência de site/Chrome. Mantém o `applicationId` de PRODUÇÃO **`com.pacoteemato.app`** (corrigido na Etapa 5; obrigatório para atualizar instalações existentes e para o SHA-1 do login Google).
2. **Fase B — Módulos nativos que resolvem as dores reais**, cada um atrás de uma interface substituível:
   - GPS: Foreground Service de localização + notificação + WakeLock/tela ligada.
   - Scanner: CameraX + ML Kit Barcode (offline, contínuo, lanterna/zoom/vibração/anti-duplicata), exposto como tela nativa que devolve códigos ao JS.
   - Voz: TextToSpeech nativo.
   - Banco/sync: Room + WorkManager para fila offline.
   - Atualização: checagem em GitHub Releases + download + SHA-256 + instalador do sistema.
3. **Fase C — Mapa/navegação nativos (MapLibre Native)**, só depois de medir. Hoje o mapa é MapLibre GL JS, o mesmo motor de renderização; o ganho nativo é fluidez/rotação/3D em aparelhos fracos, a ser **medido em Motorola/Xiaomi intermediários** antes de reescrever 3k linhas de navegação.
4. **Fase D — Telas em Jetpack Compose**, uma por vez (histórico, configurações, bipagem…), substituindo as telas web somente quando a versão nativa for equivalente ou melhor.

Capacitor continua sendo uma opção válida para a Fase A (já existe o PR #26), mas um shell Kotlin próprio evita plugins de terceiros no caminho crítico e dá controle total sobre serviços em segundo plano. Decisão pendente (ver §6).

## 4. Serviços e custos — pontos que precisam de verificação com fontes oficiais

Não estimei valores em R$ neste documento: **preços e franquias mudam e precisam ser conferidos nas páginas oficiais de cada provedor antes de qualquer número ser tratado como verdadeiro.** Mapa de dependências a precificar:

| Função | Hoje | Alternativa livre a avaliar | Observação |
|---|---|---|---|
| Tiles do mapa | OpenFreeMap (gratuito, mantido por doações, sem SLA) | Tiles próprios (OSM + Protomaps/PMTiles em armazenamento barato) | Servidor público de demonstração não é infraestrutura comercial segura. |
| Geocodificação | Geoapify (plano com franquia) | Nominatim próprio/Photon; Pelias | Política do Nominatim público proíbe uso comercial intenso. |
| Roteamento | Geoapify routing | OSRM ou Valhalla (hospedagem própria; Valhalla tem perfil de moto) | Exige VPS; custo fixo previsível. |
| Otimização | Algoritmo próprio + Geoapify routeplanner | VROOM (+OSRM) | Só substituir se comprovar resultado igual ou melhor (benchmark 20–200 paradas). |
| Auth/DB | Firebase Auth + Firestore | manter | Cobrança por leituras/escritas acima da franquia; sync offline deve minimizar leituras. |
| Backend | Cloudflare Workers | manter | Franquia de requisições; conferir limites. |
| Pagamentos | Mercado Pago | manter | Taxas por transação, não por usuário ativo. |
| APK/atualização | — | GitHub Releases | Gratuito para repositório público; conferir limites de banda. |

Entrega pendente (Etapa 1b): planilha de custos para 10/100/500/1.000/5.000/10.000 usuários, com fontes oficiais citadas, após consulta às páginas de preço.

## 5. Riscos e restrições identificados

- **Chave de assinatura:** o login Google depende do SHA-1 do certificado. A chave de produção deve ser gerada uma única vez, guardada fora do repositório (secret do GitHub + backup offline). A branch `apk-capacitor` contém `apk/debug.keystore` versionado: aceitável só para debug, jamais para produção.
- **Migração de dados:** localStorage/IndexedDB do Chrome **não** são acessíveis ao APK. Dados do usuário já estão no Firestore (`usuarios`, `rotas_v*`); o histórico exclusivamente local (`pacote_e_mato_historico_db`) precisa de exportação/importação ou envio ao Firestore **antes** de desativar a versão web. Nunca testar contra dados de produção sem conta de teste.
- **Segredos:** `MP_ACCESS_TOKEN`, `FIREBASE_PRIVATE_KEY`, `GEOAPIFY_API_KEY` ficam só no Worker; o APK não deve receber nenhum deles. A `apiKey` web do Firebase é pública por projeto, mas deve ter restrições configuradas no console.
- **Offline total:** roteamento/geocodificação offline exige dados regionais e motor local (ou servidor próprio); viabilidade e tamanho para São Paulo só podem ser afirmados depois de medir (disco: 21 GB livres aqui).
- **Testes:** emulador em CPU i5 de 6ª geração é lento; bateria, GPS em segundo plano e câmera exigem aparelho físico (idealmente um Motorola e um Xiaomi de entrada). Sem aparelho, esses itens ficam **"não testado"** nos relatórios.
- **Repositório:** ainda se chama `pacoteemato/pacote-mato`. Renomear muda a URL do GitHub Pages e quebra o PWA instalado; adiado por decisão pendente.

## 6. Decisões que precisam do dono do projeto

1. **Abordagem:** migração em camadas (A→D, recomendada) ou reescrita completa em Compose?
2. **Fase A:** shell Kotlin próprio (recomendado) ou reaproveitar o Capacitor do PR #26?
3. **Aparelhos de teste físicos:** há um Motorola/Xiaomi disponível para conectar por USB?
4. **Servidor próprio (VPS) para OSRM/VROOM/tiles:** autorizado estudar custo fixo ou manter Geoapify enquanto couber na franquia?
5. **Chave de assinatura:** autoriza gerar a chave de produção (guardada fora do Git) quando chegar a Etapa 7?
6. **Transportadoras:** enviar exemplos reais (Shopee, Mercado Livre, Loggi) para a importação inteligente.

## 7. Próximas etapas propostas

- 1b: levantamento de preços com fontes oficiais e planilha de custos.
- 2: base Android (Gradle, módulos, ícone adaptativo Radian, splash nativa, `applicationId` preservado) + workflow de build de APK de debug.
- 3 em diante conforme §3.
