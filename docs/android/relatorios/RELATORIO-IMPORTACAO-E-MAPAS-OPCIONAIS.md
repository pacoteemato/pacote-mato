# Importação lenta e mapas opcionais (0.9.10)

## 1. Lentidão
Medição com o código real do app (`tests/bench/importacao-etapas.bench.cjs`, Node, PC):

| paradas | ler xlsx (ms) | converter (ms) | checagem de posições via Worker (ms) |
|---|---|---|---|
| 10 | 6–11 | 7 | 2045 |
| 100 | 22–58 | 35–37 | 2979 |
| 500 | 49–136 | 47–163 | 2932 |

Com 300 ms de latência por chamada ao Worker: 2286 / 3145 / 3198 ms.

**Conclusão:** ler e converter a planilha custa < 0,3 s mesmo com 500 paradas. Não há atraso artificial na importação. O tempo perdido estava na OTIMIZAÇÃO:
1. **Checagem de posições (2–3 s):** até 14 consultas ao serviço externo, uma a cada 210 ms. No APK de teste esse serviço é bloqueado de propósito, então a espera era desperdiçada. **Corrigido:** em modo só-local a checagem é pulada (0 ms). Online continua igual (limite de taxa do provedor).
2. **GPS (até 12 s):** a otimização forçava uma nova posição GPS de alta precisão. Dentro de casa podia esperar o tempo limite todo. **Corrigido:** usa a posição recente (≤ 45 s) e, havendo ponto de partida válido, espera no máximo 5 s.
3. **Medição no aparelho:** o app agora registra por etapa (leitura, conversão, salvar/exibir, preparo, checagem, GPS, cálculo) e inclui no relatório exportável (grupos `importacao` e `otimizacao`, só números). Os tempos reais do celular dependem de rodar a 0.9.10.

Motor offline (PC, sem rede): 10 paradas ≈ 1,2 s; 100 ≈ 1,6–3 s; 500 ≈ 4,2 s.

## 2. Mapas opcionais
- Sem pacote: `servico-rota.js` usa o serviço online (otimização + traçado pelas ruas). Com pacote que cobre os pontos: tudo no aparelho. Pacote que não cobre: volta ao online.
- `otimizarRota` só exige o serviço online quando NÃO há mapa offline pronto.
- Nada obriga a baixar mapas ao abrir. Nunca usa linha reta no lugar de rota.
- Sem internet e sem pacote: mensagem clara (sem internet / sem mapa offline / endereços fora da área).
- Teste `tests/otimizacao-online-sem-pacote.test.cjs` (serviço simulado): passa.

**Limite desta verificação:** o APK de teste bloqueia o Worker de produção por isolamento (e o Worker só aceita os domínios oficiais). Por isso a otimização ONLINE não foi provada de ponta a ponta num aparelho; foi provada por teste com serviço simulado e vale para o app de produção. Prova real exige o Worker de teste autorizado.

## 3. Serviço online de teste (0.9.11)
`scripts/servidor-online-teste.cjs` (+ `android-teste/Iniciar-Servico-Online-Teste.bat`, porta 8766) imita `/optimize`, `/route` e `/health` com a malha Radian do PC. Custo zero; não é o Worker de produção e não usa Geoapify.
- Código REAL do app (`servico-rota.js`) contra o servidor por HTTP, 10 paradas da planilha do usuário: mesma ordem ótima (22,1 min, 11,8 km) em 2,2 s, 100% pelo serviço, sem pacote.
- App de teste 0.9.11: campo "Serviço online de teste" + caixa "Forçar rota ONLINE (ignorar mapa offline)".
- Limite: prova o fluxo online do app (HTTP, formato, tratamento de erro), não a qualidade do Geoapify. Painel novo ainda não exercitado no celular.
