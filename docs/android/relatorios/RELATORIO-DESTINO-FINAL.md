# Destino final (0.9.12)

## O que foi feito
- Cartão **Destino final (opcional)** na tela de planejamento (abaixo do topo, antes da lista de paradas): digitar endereço (sugestões online ou geocoder local), **Marcar no mapa**, **Salvar como Minha casa** / botão **Minha casa**, **Remover destino**.
- Integrado ao motor atual (sem segunda lógica): o destino é o `pontoFinal` que o otimizador já tratava como fim obrigatório (`temFim` no motor offline, `end` no serviço online). Não é parada, não entra na lista, não conta como entrega.
- **Precedência:** destino personalizado > "Retornar ao ponto inicial" (servico-rota, otimizador-local e navegação). Sem destino, tudo igual a antes; o retorno ao início continua disponível.
- **Rota em andamento:** definir/alterar/remover recalcula só as entregas pendentes; concluídas ficam preservadas na frente. Se o recálculo falha, a rota e o destino anteriores são mantidos.
- Bug corrigido (pré-existente, apareceu no teste): ao reotimizar com paradas concluídas, a ordem podia repetir as concluídas.

## Testes automáticos (PC)
- `tests/destino-final.test.cjs`: end = destino; destino não é parada; prevalece sobre o retorno; trajeto termina nele; motor offline recebe `temFim` e destino como último ponto; só pendentes em rota andando; troca de destino; sem destino = antes.
- Todos os 26 testes do projeto passam.
- Verificação na interface real (app web montado, navegador do computador, servidor de teste local): marcar no mapa → destino aparece e persiste após recarregar; "Minha casa" salvo; otimização online sem pacotes (6 paradas, 0,4 s); revisão mostra o destino como ponto final; rota em andamento (2 entregues): destino definido → 8,3 → 9,3 km, 6 paradas sem repetição, trajeto termina no destino; remover destino recalcula.

## NÃO testado
Celular físico (toque no mapa, teclado, GPS), digitar endereço com sugestões do serviço real, navegação até o destino em movimento. O servidor online é de teste (malha Radian), não o Worker de produção.

## Importação (pedido 1) e online/offline (pedido 2)
Ver `RELATORIO-IMPORTACAO-E-MAPAS-OPCIONAIS.md`. Medição na interface (6 paradas, navegador do PC): importar 74 ms; otimizar online 0,4 s. Tempos no celular dependem de rodar a 0.9.12 e exportar o relatório (grupos `importacao`/`otimizacao`).
