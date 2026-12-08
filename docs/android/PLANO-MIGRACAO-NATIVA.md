# Radian — plano de migração gradual para nativo

Hoje: interface, mapa (MapLibre GL JS), Engine, Geocoder e navegação rodam em WebView + JavaScript; Kotlin é só a casca (GPS, permissões, compra, ponte). **Nenhum número abaixo é de aparelho físico: são hipóteses a validar com os portões de decisão.** Ninguém deve afirmar ganho nativo antes de medir.

## Princípios
1. O motor JS atual é a **referência**: nada é substituído sem passar nos testes de equivalência e vencer em métrica medida.
2. Troca por componente, atrás de uma interface estável (mesmas mensagens do `engine-worker.js`), com chave para voltar ao JS.
3. Formatos de dados já são neutros de linguagem e **reaproveitáveis como estão**: `.rgraph` (malha), `.rtiles` (mapa), `.rgeo2` (endereços), catálogo/hash de mapas. Nenhuma conversão para migrar.
4. Sem tecnologia por moda: cada etapa tem benefício esperado, custo e portão.

## O que vale migrar primeiro (ordem por benefício ÷ risco)
| # | Componente | Por quê | Reaproveita | Portão (medir antes de seguir) |
|---|---|---|---|---|
| 1 | **Serviço de navegação/GPS em primeiro plano (Kotlin)** | WebView é throttled com tela apagada; é onde está o maior risco de estabilidade e bateria para o entregador. Kotlin já tem o GPS. | Lógica de recálculo/ordem (JS) por enquanto, via ponte | Rota de 2 h com tela apagada: sem perda de posição/voz; bateria %/h vs WebView |
| 2 | **Geocoder nativo com leitura mapeada em memória (mmap)** — *0.9.4: porte feito, paridade 0 divergências em dados reais (JVM); falta medir memória/ms em aparelho fraco (portão)* | O `.rgeo2` hoje é carregado inteiro no heap do JS; mmap reduz memória e partida a frio. Busca é simples de portar. | `.rgeo2`, regras de normalização/`locales`, testes e a amostra independente como *golden set* | Mesma saída que o JS em ≥99,9% do conjunto estratificado; memória e ms/consulta menores em aparelho fraco |
| 3 | **Engine (matriz esparsa + ILS) em Kotlin** — *0.9.5: sequenciador portado, paridade da busca local e ILS ≥ JS em custo/tempo na JVM; falta matriz/traçado, integração e celular* — Rust/NDK só se Kotlin não bastar | Matriz+traçado são o trecho mais pesado (≈15 s em 20 paradas no emulador Leve; ≈5 de 16 s no traçado em PC antes do A*). | Algoritmos (Dijkstra por arestas, A*, Or-opt/2-opt/ILS), `.rgraph`, `tests/radian-engine.test.cjs` e benchmarks como referência | Custo total da rota igual ou melhor, tempo ≥30% menor, memória ≤ JS em 200–500 paradas, em celular fraco |
| 4 | **Banco local (Room/SQLite) para rotas, histórico e correções** | Hoje IndexedDB/localStorage dentro do WebView; ponteiros dessincronizados já deram bug. Transações resolvem. | Esquema atual de `rota-store`; migração lê o IndexedDB e converte uma vez, preservando históricos | Nenhuma rota/histórico perdido em teste de migração com dados reais |
| 5 | **Telas Compose, uma por vez** (configurações, histórico, login depois) | Menos memória que WebView, abertura rápida, acessibilidade. | Textos/regras de negócio | Cada tela com paridade funcional antes de remover a web |
| 6 | **Mapa com MapLibre Native** | Melhor memória/bateria/FPS que WebGL em WebView; mas só compensa com a UI em Compose. Último porque é o maior corte. | Estilo e `.rtiles` (mesmo formato MVT) | Pinos, rotas, seguir-GPS e 500 paradas fluidos em aparelho fraco |

Rust/C++: considerar só se Kotlin ficar >1,5× mais lento que o necessário no portão 3; custo é toolchain NDK (gratuita) e ponte JNI. Não decidir antes de medir.

## Como medir o benefício real
Reusar o painel de diagnóstico: tempo (geocodificação, matriz, otimização, total), memória (PSS do app inteiro), km/min, precisão de GPS, mais bateria %/h e frames lentos. Rodar em ≥3 aparelhos (fraco 2–3 GB, médio, forte), mesmo conjunto (`benchmarks/conjuntos`) e mesma região, JS × nativo. Registrar em `benchmarks/`.

## Arquitetura alvo (modular, sem reconstruir depois)
- `:core-engine` (roteamento/otimização), `:core-geocoder`, `:core-maps` (formatos e catálogo), `:core-data` (banco), `:feature-*` (telas), `:app` (casca). Módulos Kotlin puros testáveis na JVM sem Android.
- Fronteiras por interface (`Roteirizador`, `Geocodificador`, `RepositorioRotas`): a versão JS e a nativa implementam a mesma; a casca escolhe por chave de configuração.
- Internacional: textos em recursos por idioma, `locales` do geocoder já cobre pt/en/es/fr/it; regiões por pacotes (catálogo); atribuições por fonte exibidas no app.
- Segurança/privacidade: dados do entregador ficam no aparelho; relatório anonimizado só compartilhado por ação do usuário.
- Fora desta etapa (reservado): login Google nativo, contas existentes, painel administrativo, assinaturas, monitoramento.

## Riscos
- Duas bases de código durante a transição (custo de manutenção) → mitigar migrando por componente e removendo o JS só após um ciclo estável.
- Ganho de velocidade pode ser pequeno (JIT do V8 é bom): por isso o portão é medido, não suposto.
- Tempo de desenvolvimento por uma pessoa: executar 1→2→3 antes de qualquer tela.
