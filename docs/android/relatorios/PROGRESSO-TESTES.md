# Progresso da bateria de testes (retomável)
Estado salvo antes de pausar por CPU 100% no notebook (host: 14,3 GB RAM, 4 CPUs lógicas; sem celular físico via ADB).
Regra: UM teste pesado por vez; encerrar emulador/gradle/node de teste ao terminar cada um.

## Pronto (commit 8d48125, branch android/migracao-nativa)
- APK 0.9.7, baterias guiadas no painel R, servidor .bat, pacotes de teste (SP endereços c/ município; malha e mapa Zona Leste regenerados) em android-teste/pacotes-teste/.
- Sequenciador JS×Kotlin: JVM PC ganho 2–3×; emulador sem ganho. Geocoder nativo: paridade 0 divergências (800 sintéticas + 3.000 reais); emulador sem vantagem demonstrada.

## Ordem a executar (1 por vez)
1. [Node/JVM, leve] Scanner ZXing: 100+ códigos gerados (QR/Code128, ruído/rotação).
2. [Node] Segurança estática: manifest, WebView, segredos, backup/debuggable.
3. [Node] Geocoder: precisão + erros de digitação (bench existente, dados em %TEMP%\geo-bench).
4. [Node] Otimização 20/50/100/200/300/500 na malha Zona Leste (JS, tempos por fase).
5. [Emulador, pesado] Abertura do app, otimização no app, geocoder JS vs nativo, memória, fluidez, GPS simulado + tela bloqueada, recalculo, force-stop/recuperação.
6. [Emulador, pesado] RAM 2/3/4/8 GB (um AVD por vez, 8 GB só se a RAM do host permitir).
7. Corrigir achados, reexecutar, relatório final em docs/android/relatorios/RELATORIO-TESTES-0.9.7.md.
Pendente por exigir aparelho físico em movimento: GPS real, bateria real, câmera real, fluidez em GPU real, calor.
