# Roteiro de teste em celular real — Radian Teste 0.9.6

Objetivo: obter os números que faltam (portões do plano de migração). Nada aqui publica nada nem usa serviço pago; o pacote de endereços de SP é só para o seu teste e **não deve ser distribuído** (licença do CNEFE não confirmada).

Anote sempre: modelo do celular, RAM, versão do Android, bateria inicial e se estava na tomada.

## 0. Preparação (no PC, uma vez)
1. Instale `Radian-Teste-0.9.6-debug.apk` no celular (permitir fontes desconhecidas). Se já houver versão anterior, instale por cima: os pacotes são preservados.
2. No PC, na pasta do projeto, sirva os pacotes na sua rede Wi-Fi (celular e PC na mesma rede):
```powershell
node scripts/servir-mapas-teste.cjs "$env:TEMP\pacotes-geo" 8765
```
O comando imprime o endereço `http://<IP-do-PC>:8765/catalogo.json`. Se a pasta não existir mais, avise-me que eu regero.
3. No app: abrir o painel **R** → campo do catálogo: cole o endereço acima → **Ver regiões** → **Baixar** em "SP enderecos teste" (33,5 MB) → aguarde terminar.

## 1. Sequenciador JS × Kotlin (5 min)
1. Painel R → role até **Testar sequenciador: JavaScript × Kotlin** → toque uma vez e **não mexa** (~15 s).
2. Leia o Registro (fim do painel). Repita **3 vezes** (a 1ª é "fria"). Anote as 3 linhas inteiras (custo médio e iterações de JS e Kotlin, e "busca local Kotlin ms").
3. O que decide: Kotlin precisa de ≥30% mais iterações **e** custo igual ou menor, nas execuções 2 e 3.

## 2. Geocoder JS × nativo (15 min)
Faça primeiro com a caixa **Geocoder nativo DESMARCADA** (modo JS), depois MARCADA.
1. Feche o app por completo (deslizar nas recentes) e abra de novo; aguarde aparecer no Registro "geocoder aberto…" (JS) ou "geocoder NATIVO aberto…". Anote o tempo informado.
2. Em "2. Endereço", pesquise, uma por vez, e anote a linha do Registro (resultado e "em X ms"):
   - Rua Teodoro Sampaio 1000
   - Avenida Paulista 900
   - Rua Augusta 1500
   - Rua Oscar Freire 300
   Repita a sequência uma 2ª vez (a 1ª é fria).
3. Painel R → seção 4 → **Atualizar**: anote "Memória nativa" e "heap JS".
4. Se tiver cabo USB e `adb`: `adb shell dumpsys meminfo` e anote as duas linhas `com.pacoteemato.app.radianteste` (app e `sandboxed_process`) — é a memória total que importa.
5. Para trocar de modo: marque/desmarque a caixa, feche o app por completo e reabra. O resultado de cada consulta deve ser igual nos dois modos; qualquer diferença é defeito e me interessa.

## 3. Navegação nativa com a tela bloqueada (30–60 min, de carro/moto/a pé)
1. Painel R → marque **Navegação nativa em Kotlin**.
2. Importe/otimize uma rota pequena (ex.: botão "20 paradas" do painel, ou suas entregas reais) e toque **Iniciar rota**.
3. Bloqueie a tela e siga 15–30 min. Anote: a voz falou as manobras? Avisou "destino próximo" e chegada? Houve desvio detectado ao sair da rota? A notificação do serviço ficou visível?
4. Repita com a caixa **desmarcada** (navegação JS) e compare: perdeu voz/posição com a tela bloqueada?
5. Bateria: anote % antes e depois e o tempo de tela apagada, nos dois modos.

## 4. Relatório
Painel R → seção 4 → **Copiar relatório** (ou Compartilhar) e cole/envie para mim junto com suas anotações. O relatório tem só números (sem endereços, coordenadas ou credenciais).

## Modelo de anotação
```
Celular / RAM / Android:
Bateria inicial / tomada:
[1] Sequenciador, 3 linhas:
[2] JS: abrir ___ ms; consultas (1ª volta | 2ª volta): ___; memória app+sandbox: ___
[2] Nativo: abrir ___ ms; consultas (1ª volta | 2ª volta): ___; memória app+sandbox: ___
[2] Resultados idênticos nos dois modos? sim/não (qual diferiu)
[3] Nativa: voz com tela bloqueada ok? desvio? chegada? bateria ___%/__ min
[3] JS: idem
Problemas/travamentos:
```

## Como interpretar (portões)
- Engine nativo só segue se o item 1 mostrar ganho ≥30% de iterações com custo igual ou menor.
- Geocoder nativo só vira padrão se, no item 2, memória total for menor, ms por consulta não for pior e os resultados forem idênticos.
- Navegação nativa só vira padrão se, no item 3, a voz e a posição se mantiverem com a tela bloqueada onde o modo JS falhar, sem custo maior de bateria.
