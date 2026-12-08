# Guia simples — testar o Radian no celular (0.9.7)

Os recursos nativos vêm **desligados**. Você só liga o que quiser testar. Nada é enviado para fora: o relatório só sai quando você toca em "Exportar relatório único".

## A. No computador (uma vez por sessão de teste)
1. Dê dois cliques em **`android-teste\Iniciar-Servidor-Radian.bat`**. Se o Windows perguntar do Firewall, clique em **Permitir acesso**.
2. A janela mostra o endereço, algo como `http://192.168.15.5:8765/catalogo.json` (já copiado com Ctrl+V). **Deixe a janela aberta.** Celular e PC no mesmo Wi-Fi.

## B. No celular
1. Instale **`Radian-Teste-0.9.7-debug.apk`** (por cima da versão anterior, se houver).
2. Abra o app → toque em **Entrar sem conta**.
3. Toque no botão verde **R** → no campo do catálogo, cole o endereço → **Ver regiões** → **Baixar** em cada pacote (endereços, malha viária, mapa) → **Usar** em cada um. Espere terminar.
4. Use o app **como um entregador**: importe/otimize uma rota (botões "20 paradas" etc. do painel R, se não tiver entregas reais), confira a rota, inicie, siga, marque entregas. GPS, tempos, memória e otimizações são registrados sozinhos.

## C. Testar cada tecnologia (cada uma leva poucos minutos)
**Sequenciador Kotlin e geocoder (automático):** painel R → **Executar bateria de testes** → espere ~30 s sem tocar. Faça isso duas vezes: 1) com a caixa "Geocoder nativo" **desmarcada**; 2) marque a caixa, **feche o app por completo** (recentes → deslizar), abra de novo, espere o pacote abrir e rode a bateria de novo.
**Navegação nativa:** painel R → marque "Navegação nativa", inicie uma rota, bloqueie a tela e ande 15–30 min. Depois repita com a caixa desmarcada.
Observe e me conte (1 frase cada): a voz falou com a tela bloqueada? Avisou chegada? Travou alguma coisa?

## D. Enviar tudo
Painel R → **Exportar relatório único** → escolha WhatsApp/e-mail e me envie o texto. Ele junta todas as baterias salvas (JS e nativo), GPS, tempos, memória e eventos — só números.
Para recomeçar do zero: **Limpar testes salvos**.

## Regras mantidas
Custo R$ 0,00; sem login nem assinatura (modo isolado); nada publicado; `main` intocada. Se algo der errado, desmarque as caixas nativas: o app volta ao JavaScript.
