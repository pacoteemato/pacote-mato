# Etapa 4 — Escala do Engine, Geocoder compacto e Radian Maps (medições reais, PC)

> Todos os números abaixo são de **computador (Windows, Node 24)**. Não provam desempenho, bateria ou temperatura em Android.
> Custo desta etapa: R$ 0 (downloads públicos Geofabrik e IBGE; nenhuma API paga; nada publicado; nada na `main`).

## 1. Dados usados
| Fonte | Tamanho | Verificação |
|---|---|---|
| OSM Sudeste (Geofabrik, `sudeste-latest.osm.pbf`) | 865.218.700 B | tamanho exato + MD5 `e16f3aea…` igual ao publicado |
| CNEFE/IBGE Censo 2022, município 3550308 (São Paulo) | 186 MB zip → 945 MB CSV | arquivos "públicos" no FTP do IBGE; **licença de redistribuição ainda não confirmada** (ver §5) |
Os dados ficam fora do Git (`dados-osm/` ignorado; arquivos de trabalho na pasta temporária da sessão).

## 2. Radian Engine em escala (grafo para moto, Dijkstra por arestas com restrições de conversão)
| Recorte | Arquivo | Nós / arestas | Leitura+grafo | RSS |
|---|---|---|---|---|
| Pinheiros (ref.) | ~3 MB | ~25 mil nós | <1 s | <200 MB |
| Vizinhas (oeste/centro) | 17 MB | — | — | 328 MB |
| Zona Leste | 31 MB | 297 mil / 566 mil | 1,0 s + 2,6 s | 512 MB |
| Município de SP | 127 MB | 1,24 mi / 2,32 mi | 5,0 s + 14,5 s | **1,47 GB** |
Matriz de tempos, 100 paradas, zona de 8×8 km: **esparsa ≈ 1–1,5 s** vs completa ≈ 14–15 s (completa só serve de referência de qualidade).
Qualidade da esparsa vs completa (custo da rota): −3,0 % a +6,5 % (média ≈ +2,5 %); com 200 paradas ≈ +6 %.
Região inteira (município, paradas espalhadas por ~40 km): matriz esparsa **22–49 s** — inviável sem Contraction Hierarchies/ALT.
**Conclusões honestas**
1. A matriz esparsa resolve o caso típico (paradas num raio de poucos km) com ganho de ~10×; custo é perder 0–6 % de qualidade.
2. O grafo do município **não cabe no padrão celular fraco** (1,5 GB em objetos JS). Antes de levar ao Android é obrigatório: grafo em **TypedArrays/CSR binário pré-construído no PC** (estimativa: 1,24 mi nós ≈ 60–100 MB; pacote por zona ≈ 10–25 MB) — ainda NÃO implementado; é o próximo passo do Engine.
3. CH/ALT só se justificam para rotas longas entre paradas distantes; para entregas urbanas densas o ganho principal vem do pacote regional pequeno + matriz esparsa. Decisão final após medir o grafo binário.
4. Comparação com Valhalla/OSRM locais **ainda não feita** (exige compilar/baixar binários e preparar tiles; planejada).

## 3. Radian Geocoder — arquitetura compacta sob demanda
Antes: índice em memória por objetos (zona oeste, 1,22 mi endereços): **12 s e 1,2 GB**.
Agora (`js/geocoder/indice-compacto.js`, formato `.rgeo2`): diretório de logradouros + um `Uint8Array` com pontos em varint/delta; só a rua consultada é decodificada (LRU de 64).
| Medida (município inteiro, 5,56 mi endereços CNEFE) | Resultado |
|---|---|
| Arquivo | **33,5 MB** bruto / **16,8 MB** gzip (distribuição) |
| Abertura (arquivo já lido) | **263 ms** (leitura 19 ms) |
| Memória adicional | heap +41 MB, buffers +33 MB (+33 MB de cópia por desalinhamento do Buffer nos testes → ≈ 75 MB reais) — dentro da meta de 100 MB, **a validar no Android** |
| Busca | mediana **0,04 ms**, p95 0,29 ms, p99 0,8 ms, máx 43 ms (decodifica rua fria) |
Precisão (CNEFE como verdade, amostra reproduzível):
- Endereço completo (rua, nº, bairro, CEP): **98,7 % exata**, 0,3 % ambígua (homônimas, pede confirmação), 1,0 % outros; erro mediano 0 m (p99 102 m: mesmo número repetido em pontos distantes da mesma rua).
- Número retido (interpolação, mesmo bairro, intervalo ≤ 60, mesma paridade): resolve **35 %**, recusa 65 % (não inventa); erro **mediana 7 m, p90 25 m, p99 106 m**.
- Erro de digitação (1 letra a menos): rua certa em **77 %**; o restante: não encontrada (15 %), ambígua (3 %), número ausente (3 %).
Regras de segurança: nunca devolve coordenada sem precisão declarada; homônimas em lugares diferentes sem CEP/bairro → `ambiguo_homonimo` com opções; só-rua → `exigeConfirmacao`.
**Escolha de arquitetura (por que não FTS5/R-Tree/mmap agora):** busca já <1 ms com índice por nome normalizado + token; SQLite/FTS5 acrescentaria dependência nativa (≈1–2 MB por ABI) sem ganho mensurável; R-Tree só será útil para "pontos próximos" (busca reversa/mapa), não para endereço textual. mmap fica para o shell nativo (arquivo mapeado, zero cópia). Partição por município (SP capital 33 MB) já cumpre a meta; partição por distrito só se algum município grande ultrapassar o orçamento de RAM.

## 4. OSM × CNEFE (Pinheiros, caixa −23,575/−46,705/−23,540/−46,670)
| | OSM | CNEFE |
|---|---|---|
| Endereços numerados | 16.330 (334 ruas) | 84.511 (630 ruas) |
| Pares rua+nº em comum | 12.655 (77 % do OSM) | |
| Só no OSM | 3.675 | |
| Números distintos só no CNEFE | | 13.121 de 23.681 |
Divergência de coordenada (mesmo rua+nº): mediana **11 m**, p90 33 m, p99 108 m.
→ CNEFE é a base (cobertura e numeração, inclusive periferia); OSM complementa números novos e ruas fora do recenseamento. Combinação no `.rgeo2` é próxima etapa (merge com preferência por CNEFE e marcação `fonte`).

## 5. Licenças (pesquisa; **não** é parecer jurídico)
- OSM: ODbL — atribuição obrigatória; derivados de banco de dados devem manter ODbL (os pacotes regionais gerados do OSM herdam isso).
- CNEFE/IBGE: arquivos "públicos" no FTP; **a licença/condição de redistribuição não apareceu nas fontes consultadas** → confirmar no metadado do IBGE antes de distribuir pacotes aos usuários. Dados não contêm pessoas (endereço, nº, coordenada); mesmo assim tratar sob LGPD (sem cruzar com dados pessoais).
- GeoSampa (Prefeitura de SP): páginas da prefeitura citam uso livre com citação da fonte e Creative Commons BY 4.0 (Infocidade); **licença da camada de logradouros específica não confirmada**.

## 6. Radian Maps (`js/maps/radian-maps.js`, testado)
Catálogo por região/UF; tamanho a baixar mostrado antes; progresso; pausa/retomada por blocos de 1 MiB com SHA-256 por bloco; recuperação de bloco corrompido (rebaixa); atualização **incremental** (só blocos cujo hash mudou: teste 3 de 12 blocos); exclusão limpa; uso offline; região que cobre um ponto. `scripts/gerar-manifesto-mapas.cjs` gera o catálogo. Distribuição gratuita: **GitHub Releases** (assets ≤ 2 GiB, público, sem custo; política não é CDN comercial — monitorar) ou Cloudflare R2 (exige cartão → **não usar**). Tamanho real vs informado: o manifesto traz `bytes` e os hashes; o download é validado contra eles.
Pendente: espaço pós-instalação (hoje = tamanho do arquivo, sem descompactar), pacote que reúna mapa visual + grafo + endereços + restrições.

## 7. Custo operacional do contador (Cloudflare)
Chamada paga = 2 requisições ao Durable Object + 2 escritas; pedidos negados **não escrevem** (teste). Teto 2.700 créditos/dia ⇒ ≤ ~5.400 req e escritas por dia; cota gratuita citada pela Cloudflare (a confirmar no painel): 100 mil req/dia. Plano Free não cobra: ao esgotar a cota o DO falha → o guarda **falha fechado** (nenhuma chamada Geoapify). Risco residual: um ataque pode esgotar a cota gratuita do Worker (inclusive do Worker atual), deixando o serviço fora do ar — sem custo, mas com indisponibilidade; o app cai para o modo local.

## 8. Ainda NÃO feito (honesto)
Grafo binário CSR/pacote regional do Engine; comparação com Valhalla/OSRM; merge OSM+CNEFE; Navigator curva a curva; perfis Leve/Equilibrado/Alta e medições por categoria de aparelho; shell Android/APK de teste (nenhum aparelho físico testado); bateria/temperatura.

## 9. Atualização — pacote binário da malha viária (`.rgraph`) e perfis de desempenho
`construirGrafo` (PC) → `serializarGrafo` → `abrirGrafo` + `criarMotorDeGrafo` (aparelho). TypedArrays (coordenadas 1e-7°, Float32 para custo), grade espacial pré-calculada, restrições de conversão em pares; teste prova que matriz/rota/snap/restrições são iguais ao motor direto.
| Região | Antes (JSON→objetos) | Depois (`.rgraph`) |
|---|---|---|
| Zona Leste (297 mil nós / 566 mil arestas) | 3,6 s, RSS 512 MB | **abrir 145 ms, +44 MB**; arquivo **15,1 MB** (gz **7,1 MB**) |
| Município de SP (1,24 mi nós / 2,32 mi arestas) | 19,5 s, RSS 1,47 GB | **abrir 565 ms, +156 MB**; arquivo **61,7 MB** (gz **29,3 MB**) |
Otimização (PC, zona 8×8 km, matriz esparsa + 2-opt/Or-opt, pacote do município): 20 paradas ≈ 1,1 s · 100 ≈ 1,6 s · 200 ≈ 1,5 s · 300 ≈ 5,2 s · 500 ≈ 4,1 s (matriz+otimização; varia com a instância). Zona Leste: 500 paradas ≈ 2,7 s. **São números de desktop; no Android espere várias vezes mais — não comprovado.**
Decisão: pacotes **por zona/distrito (~15 MB, +45 MB RAM)** são o alvo para celulares de 2–3 GB; o pacote do município inteiro (+156 MB) fica para aparelhos de ≥ 6 GB. CH/ALT continuam sem justificativa para entregas densas; só para paradas muito espalhadas (matriz esparsa de 22–49 s no município inteiro).
`js/core/perfil-dispositivo.js`: perfis Leve/Equilibrado/Alto, detecção por RAM/núcleos/economia, escolha manual, rebaixo por pressão de memória, GPS adaptativo (navegação sempre ≤ 1 s em qualquer perfil). Perfis ainda não ligados à interface/Android.
Teste de CI novos: `tests/engine-binario.test.cjs`, `tests/perfil-dispositivo.test.cjs`.
