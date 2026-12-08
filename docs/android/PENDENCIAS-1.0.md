# O que falta para o Radian 1.0 — análise objetiva

Base: `CRITERIOS-VERSAO-1.0.md`, `ESTADO-DO-PRODUTO.md` e as medições já feitas (nada novo foi medido para escrever isto). Legenda: 🔴 bloqueia o lançamento · 🟡 importante, mas pode sair em 1.0.x · ⚪ pós-1.0.

## Decisão de arquitetura para a 1.0
Lançar com o caminho **JavaScript (validado)** como padrão. Componentes nativos Kotlin ficam **desligados por padrão** como experimentais:
| Componente | Resultado medido | Veredito |
|---|---|---|
| Geocoder nativo (mmap) | Paridade 0 divergências (800 sintéticas + 3.000 reais, JVM). Emulador: sem ganho de velocidade; memória ~9% menor em 1 amostra | **Não aprovado como padrão**; manter experimental |
| Sequenciador Kotlin | JVM do PC: 2–3× mais iterações. Emulador: sem ganho (JS igual ou melhor) | **Reprovado como padrão**; não integrar ao fluxo antes de medir em celular |
| Navegação nativa (GuiaNativo) | 4 testes JVM + início do serviço no emulador; nada com GPS real/tela bloqueada | **Não aprovado**; depende de teste de campo |
| Scanner ZXing | 960 leituras de códigos gerados (QR, Code128, EAN13, DataMatrix, PDF417): limpo 100%; **rotação 90° 60% → 100%** após a correção; baixo contraste, borrado e escala pequena 100%; ruído forte sintético 55%. Câmera real **não testada** | Corrigido no código (3ª tentativa TRY_HARDER + giro 90° a cada 3 quadros); falta validar em câmera real |

## 🔴 Essencial para o lançamento
1. **Validação em celular real** (2 aparelhos, um de 2–3 GB): GPS na moto (B4), bateria navegando com tela apagada (D2), fluidez (D4), câmera/scanner em 100 etiquetas reais (D5), partida a frio, 200 paradas em ≤30 s (C3). *Só você pode fazer; o roteiro está em `GUIA-TESTE-ENTREGADOR.md` e as baterias exportam um relatório único.*
2. **Passada completa do fluxo do entregador em aparelho real** (importar → otimizar → conferir → navegar → entregar → finalizar → reabrir após fechar). Hoje só há testes unitários e emulador.
3. **Dados de endereço sem risco legal (E1):** enquanto a licença do CNEFE/IBGE não for confirmada por escrito, lançar com OSM + correções do próprio usuário e **sem distribuir CNEFE**. Ação: você (ou o jurídico) pedir a confirmação ao IBGE; sem resposta, a 1.0 sai só com OSM.
4. **Créditos OSM visíveis na interface do entregador (E2):** o texto existe no painel de teste e em `CREDITOS-E-LICENCAS.md`; falta conferir a tela de créditos do app final.
5. ~~Defeitos de UX ("Otimizar rota" sem paradas, "TESTE22" visível, clarão do login)~~ — **já corrigidos na 0.9.2** (conferido em 08/12; só restam identificadores internos com "TESTE22" em código/comentários do login e da compra, fora da interface).
6. **APK de produção assinado + migração de assinantes sem perda (E4)** e **contador/auditoria de consumo (E3):** dependem de chave de assinatura e token somente leitura que são **seus**; fazem parte da etapa comercial (login Google, painel, assinaturas) e só devem ser feitos com sua autorização.
7. **Pacotes de endereço regerados com município** (`fora_da_cobertura`) antes de qualquer publicação.
8. **Precisão do geocoder fora de SP (B2):** medir ≥3 regiões distintas, ou lançar declarando só as regiões medidas.

## 🟡 Importante, mas pode ser 1.0.x
- Mitigação de lado de avenida/retorno (C4: 2–6% dos km em trechos curtos).
- Traçado das ruas preguiçoso/em segundo plano (~5 s de 16 s em 200 paradas no PC).
- Política de privacidade revisada para o relatório de diagnóstico.
- Texto de internacionalização além de pt-BR (os pacotes de idioma do geocoder já existem para en/es/fr/it).
- Lista de regiões/pacotes: indicar tamanho e progresso mais claramente para o usuário comum.

## ⚪ Pós-1.0 (não bloqueiam)
- Engine nativo em Kotlin (matriz/ILS/traçado), banco Room, telas Compose, MapLibre Native — só com ganho medido em celular real (portões em `PLANO-MIGRACAO-NATIVA.md`).
- Comparação medida com Spoke/Circuit (C2): necessária para **afirmar superioridade**, não para lançar.
- Geocoder/navegação nativos como padrão (se os portões fecharem).
- Aprendizado a partir de entregas confirmadas, mais países, cobertura nacional de endereços.

## Próximos passos seguros e leves (sem emulador)
1. ~~Defeitos de UX~~ (já corrigidos) e ~~teste do scanner~~ (feito; ver tabela).
3. Benchmark de otimização 20–500 no Node (JS) sobre a malha da Zona Leste, **um conjunto por vez**, só se você quiser os números agora.
4. Reexecutar emulador (2/3/4/8 GB) somente depois do item 1 e com o notebook livre; é a parte mais pesada e a menos conclusiva (emulador ≠ celular).

## Regras de trabalho adotadas (a partir de agora)
Um processo pesado por vez; encerrar emulador/Gradle/servidor ao terminar; testes específicos do que mudou; agrupar alterações antes de compilar o APK; sem benchmarks completos a cada mudança; ≥15 GB livres (hoje ~39 GB); nada de exclusões de arquivos importantes.
