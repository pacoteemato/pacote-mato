# Radian — estado real do produto (pós-0.9)

Documento de realismo: o que está pronto, o que é experimental e o que ainda não foi provado. Nada aqui afirma superioridade sobre Spoke/Circuit: **não há comparação medida com eles**.

Legenda: ✅ verificado · 🟡 verificado só em PC/emulador · 🔬 depende de teste físico · 🌐 depende de serviço externo.

## 1. Totalmente implementado e verificado
- ✅ Motor de rota próprio (grafo OSM, restrições de conversão, Dijkstra por arestas, A* nas rotas únicas — saída idêntica, −58% no tempo de traçado em PC).
- ✅ Otimização: vizinho mais próximo + Or-opt + 2-opt + ILS em 5 fases com 3 reinícios (média 0,6–1,4% melhor em 200 paradas; variância entre sementes ≈1%). Só aceita melhorias: a melhor solução válida é sempre preservada.
- ✅ Restrições: posição fixa e prioritária, aviso quando o acréscimo ≥15%, inserção de nova entrega na rota ativa sem mexer nas concluídas. Motor online é bloqueado (erro claro) quando há restrições que ele não atende.
- ✅ Geocoder offline (exato/interpolado/só rua, CEP nunca confirma sozinho, correção manual salva e reaplicada).
- ✅ Reabertura da rota no ponto certo (testes unitários + emulador); mapas offline sobrevivem a atualização (emulador).
- ✅ Painel de diagnóstico anonimizado com relatório exportável.
- ✅ Atribuição OSM (© OpenStreetMap contributors, ODbL) no app e em `CREDITOS-E-LICENCAS.md`.

## 2. Ainda experimental
- 🟡 Perfis Leve/Equilibrado/Alto (limiares calibrados em PC e emulador, não em aparelhos reais).
- 🟡 Lado da avenida / retornos: medido (potencial ≤2,4%), **não implementado**.
- 🟡 Traçado das ruas após otimizar (~5 s de 16 s em 200 paradas no PC): pode virar preguiçoso/em segundo plano; não feito.

## 3. Depende de teste físico (🔬)
- Tempo real de matriz/otimização em celulares modestos (no emulador: 20 paradas, matriz ≈15 s no perfil Leve — emulador é muito mais lento que aparelho real, não usar como número de produto).
- Bateria, aquecimento e memória em rota de 6–8 h; perda de GPS/internet em campo; precisão do GPS com o aparelho no suporte da moto.
- Partida a frio (~40 s no emulador) e o clarão da tela de login antes de entrar sem conta.

## 4. Depende de serviço externo (🌐)
- Login/assinatura atuais (Firebase, Worker Cloudflare, Google Play Billing) — não alterados.
- Catálogo de mapas/pacotes (hospedagem dos `.rgraph/.rtiles/.rgeo2`).
- Fontes de endereço: OSM (ok, ODbL). **CNEFE/IBGE e GeoSampa: redistribuição não confirmada → não distribuir.** Overture/OpenAddresses: termos para o Brasil não verificados.

## 5. WebView × nativo
- WebView (toda a interface e o motor em JavaScript/Web Workers): mapa, importação, otimização, navegação, entrega, geocoder, painel.
- Nativo Kotlin (casca): ponte (memória, info do aparelho, compartilhar), GPS/permissões, compra Google Play, empacotamento.
- Não existe motor de rota ou navegação 100% nativos. Chamar de "migração nativa" é só o nome da branch.

## 6. Fluxo do entregador (emulador, 20 paradas)
Importar → localizar → otimizar → "Rota calculada / Confira antes de iniciar" (paradas, km, duração, término, lista numerada) → Confirmar rota. A tela de conferência é clara e curta.
Achados:
- "Otimizar rota" aparece habilitado mesmo sem paradas pendentes (apenas avisa; vale desabilitar).
- Rótulo "TESTE22" no botão do Google e textos legados do fluxo de login — remover antes de qualquer lançamento (não alterado agora: login está fora do escopo).
- Partida a frio longa e tela de login piscando antes do acesso local.
- Navegação/entrega/finalização: só cobertas por testes de reabertura; falta passada completa em aparelho real.

## 7. Riscos que bloqueiam lançamento comercial seguro
1. Nenhuma medição em aparelho físico (desempenho, bateria, GPS). **Bloqueia.**
2. Licença de dados de endereço para distribuição (CNEFE/GeoSampa) não confirmada — sem isso a cobertura nacional de endereços fora do OSM fica em aberto. **Bloqueia a distribuição desses pacotes.**
3. APK assinado com chave de debug; sem canal de produção, sem política de privacidade revisada para o relatório de diagnóstico.
4. Login/administração/assinaturas/monitoramento: próxima etapa, não iniciada.
5. Comparação com Spoke/Circuit: **não é bloqueio**, mas enquanto não existir, não declarar superioridade. O script `scripts/benchmark-rota.cjs` já mede com o mesmo custo quando alguém exportar a ordem do concorrente.

## 8. Próxima etapa comercial (não implementada)
Login Google nativo, integração segura das contas atuais, painel administrativo central, gestão de usuários/assinaturas, monitoramento de erros/consumo, expansão nacional/internacional. Tudo com orçamento R$ 0,00 e sem tocar nos assinantes atuais.

## 9. Geocoder — teste independente multi-bairro
Amostra: endereços do OSM (voluntários) como "verdade" contra um índice do CNEFE (IBGE): fontes distintas, então o erro não é circular. Limites: o OSM também tem erro (mediana OSM×CNEFE ≈11 m); só ~14% dos endereços OSM têm bairro, então a separação foi por **zona** (distância ao centro) e **tipo de via**, não por bairro. Tabelas completas: `benchmarks/RESULTADOS-GEOCODER.md` (1.500 endereços × 4 variantes; o teste de 6.000 era lento demais — a busca por digitação errada varre a cidade inteira — e foi substituído por este, com os mesmos dados).

**Defeito encontrado e corrigido:** com o endereço completo, ~1,2% das respostas "exata/alta" estavam erradas, algumas a 12–21 km (rua homônima em outro bairro, e o número só existia lá). Agora, se a rua tem trechos separados por mais de 1,5 km e nem CEP nem bairro decidem, o geocoder **pede confirmação** em vez de chutar.

| endereço completo | antes | depois |
|---|---|---|
| exata ≤40 m | 63,9% | 51,3% |
| aceita e ERRADA (>150 m) | 1,2% | **0,4%** (3 de 6 erros entre 150–300 m; nenhum >5 km nesta amostra exceto 1) |
| pede confirmação (ambígua) | 2,7% | 17,8% |

Custo real: menos acertos automáticos, mais confirmações. É a troca pedida: prefere perguntar a errar. Por zona (completo, depois): centro 48,6% exata / 0,6% errada; intermediária 62,5% / 0,0%; periferia 21,6% / 1,2% (e 16,8% não achada: o CNEFE-SP cobre pior as ruas periféricas pequenas). Letra faltando: 46,5% exata, 0,6% errada. Letras trocadas: 42,0%, 0,5% errada, 10,9% não achada. Sem número: 0% aceitas, 97% pedem confirmação (correto). Via por tipo: ruas e avenidas bem; alameda 48,6% ambígua (nomes repetidos).
Pendente (resolvido na 0.9.3): a busca por digitação errada agora usa trigramas + Damerau-Levenshtein (1.500 endereços: 319 s → 25 s).

**Meta × medido (0.9.3, 6.000 endereços, `benchmarks/RESULTADOS-GEOCODER.md`)** — a meta de projeto é ≤150 m em ≥95% das respostas aceitas automaticamente; o resultado medido é:
| indicador | meta | medido |
|---|---|---|
| aceita e errada (>150 m), endereço completo | ≤5% (critério B1) | **1,0%** (61 erros; 50 entre 150–600 m, ruas longas em que OSM e CNEFE discordam). Na amostra menor (1.500) deu 0,4%: a amostra maior revelou mais casos |
| erro >2 km com CEP no endereço | 0 | **0** (5.062 endereços com CEP) |
| sem CEP nem cidade: erros grandes | 0 | 6 de 6.000 (0,1%) — sem como saber o município |
| exata ≤40 m | — | 51,9% |
| periferia: exata / errada / não achada | — | 20,8% / 2,0% / 16,6% — **ainda exige confirmação do entregador** |
Os 1,0% e a periferia estão acima do que se desejaria: não declarar o geocoder "resolvido". A meta B1 só vale como ✅ para Pinheiros/centro; periferia e outras regiões seguem ❌ (B2).

**Correção da leitura da periferia (0.9.4):** as taxas acima de "periferia" (20,8% exata / 2,0% errada / 16,6% não achada) misturavam endereços de **outros municípios** (o OSM foi extraído por retângulo e o índice é só São Paulo). Com o filtro por CEP de SP (n=249 na periferia, viés de seleção): 57,4% exata / 1,6% errada / 0,4% não achada. O problema real é outro: **sem o município informado, rua homônima de outra cidade é respondida com a de São Paulo** (88 de 108 erros da periferia estavam a >5 km). O app nunca preenchia o município no índice; agora o `.rgeo2` pode levá-lo no cabeçalho (`fora_da_cobertura`). Pacotes antigos precisam ser regerados. Detalhes: `benchmarks/RESULTADOS-GEOCODER.md`.

## 9b. Geocoder nativo (0.9.4) — 🟡 experimental, desligado por padrão
Porte Kotlin do geocoder com `.rgeo2` mapeado em memória; paridade com o JS: 800 consultas sintéticas + 3.000 em CNEFE-SP real, **0 divergências**. Medidas só em JVM de PC (heap +13 MB após abrir; 0,91 ms/consulta vs 0,82 ms do JS em Node — empate, sem ganho de velocidade). Ganho de memória/velocidade em celular de 2–3 GB: **não medido**. O JS segue como referência e plano B.

## 10. Guia de navegação nativo (`GuiaNativo.kt`) — 🔬 experimental
Serviço Kotlin em primeiro plano fala as manobras (3 fases por velocidade), detecta desvio (3 fixes), chegada e "destino próximo", e guarda eventos para a UI. Desligado por padrão (painel "R"). Verificado: 4 testes JVM e início do serviço no emulador. **Não verificado:** fluxo de eventos com GPS real/simulado, voz com tela bloqueada, bateria. Recálculo de rota continua em JavaScript; o mapa continua no WebView.

**Fontes alternativas (pesquisa; nada foi baixado nem redistribuído):**
- CNEFE/IBGE: licença específica **não confirmada** (política federal de dados abertos exige citar a fonte e cada órgão define a licença do conjunto; precisa ler os metadados do conjunto no IBGE). Seguir sem distribuir.
- GeoSampa: idem, não confirmada.
- Overture Maps (endereços): agrega 175+ fontes; licenças permissivas (preferência CDLA-P v2), algumas com atribuição/termos próprios. A entrada do Brasil não pôde ser verificada. Antes de usar: abrir `docs.overturemaps.org/attribution`, listar as fontes brasileiras e suas licenças. Se vier do próprio OSM, vale ODbL (atribuição + compartilhamento).
- OpenAddresses: cada fonte mantém a licença original (muitas exigem atribuição ou compartilhamento igual); sem garantia. Só usar fontes brasileiras uma a uma, com licença lida.
- Caminho sem risco hoje: OSM (ODbL) já usado + correções manuais dos próprios usuários (dado do próprio app) + aprender com entregas confirmadas.

## 11. Sequenciador nativo (`engine/OtimizadorMatriz.kt`) — 🟡 só JVM de PC, não integrado ao app
Porte do `otimizarMatriz` (vizinho mais próximo + Or-opt + 2-opt dirigido + ILS em 5 fases, mesmo gerador pseudo-aleatório). Referência e fixtures: `tests/bench/otimizador-matriz.bench.cjs`; teste `OtimizadorMatrizTest` (3 testes; o de paridade exige `RADIAN_OTIM`).
- **Paridade:** a busca local (determinística) converge à MESMA ordem e custo do JS em n=22/102/202/502. Em ILS (limitado por tempo) a execução não é reproduzível bit a bit; comparou-se custo × tempo.
- **Medido (PC, matrizes assimétricas sintéticas, orçamento ILS 3 s, 3 sementes):** busca local n=502: 1153 ms (JS/Node) × 97 ms (Kotlin/JVM). ILS: 2,2–3,1× mais iterações no mesmo tempo e custo médio menor ou igual (n=202: 475.424 JS × 470.130 Kotlin; n=502: 762.712 × 757.702; n=22 empate).
- **Limites:** só o sequenciador (matriz viária e traçado continuam em JS); JVM de PC ≠ ART de celular; matrizes sintéticas, não rotas reais. Não integrado: passar matrizes grandes pela ponte WebView custa cópia (n=500 ≈ 2 MB); a integração exige decidir se a matriz também vai para Kotlin. Portão do plano (≥30% menor tempo, memória ≤ JS, em celular fraco) **ainda não fechado**.

**Medição no emulador (0.9.5, Pixel_7 2 GB/2 núcleos x86_64, n=202, ILS 2 s, média de 3 sementes, 3 execuções do botão):** Kotlin NÃO foi mais rápido. Iterações Kotlin/JS: 75/176 (1ª execução, ART frio; busca local 1239 ms), 259/455 e 221/316 (aquecido; busca local 89–143 ms). Custo médio: 529.768 × 521.682; 520.941 × 515.607; 519.798 × 519.537 (JS igual ou melhor). O ganho de 2–3× visto na JVM do PC **não se reproduziu** nesse ambiente (ART/JIT do emulador, sem aquecimento, carga do host). Conclusão: o portão do Engine nativo **não está cumprido**; migrar a matriz/ILS para Kotlin só se justifica se um celular real mostrar vantagem. Emulador não é aparelho real: repetir em celular antes de decidir.

## 9c. Geocoder nativo no emulador (0.9.5, Pixel_7 2 núcleos, pacote SP 5,56 mi endereços com município) — 🟡 parcial
- **Funciona de ponta a ponta:** download do pacote, entrega ao Kotlin em blocos, abertura mapeada (47.236 ruas) e consultas pelo painel. As 4 consultas testadas deram as mesmas decisões e coordenadas que o JS.
- **Tempos (emulador, ruidosos):** abrir JS 2,0–8,4 s; abrir nativo 4,1 s na 1ª vez (copia 35 MB) e 9,4 s numa partida a frio. Consulta: JS 15–175 ms, nativo 66–132 ms. **Sem vantagem demonstrada.**
- **Memória (PSS app + renderer, uma medição cada):** JS ≈ 718 MB; nativo ≈ 653 MB (~9%). Uma amostra, emulador, processo antigo possivelmente ainda com o índice JS: **não é prova de ganho**.
- **Defeitos achados:** a caixa "Geocoder nativo" do painel "R" marca na tela mas NÃO grava `rt_geo_nativo` (o nativo só ligou ao definir a chave por depuração); a lista de regiões fica duplicada ao repetir "Ver regiões". Corrigir antes de testar em celular.
- Pendente: repetir cada modo em processo novo (≥5 execuções) e em celular real.
