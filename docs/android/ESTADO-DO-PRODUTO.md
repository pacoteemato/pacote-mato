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
(preencher com resultado da seção abaixo)
