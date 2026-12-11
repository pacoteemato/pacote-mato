# Custos de mapas e rotas — Google, Mapbox e alternativas abertas — 11/12/2026

Preços lidos nas páginas oficiais em 11/12/2026 (valores em **dólar**, sem converter para real; preços mudam, confira antes de decidir). Nenhuma conta foi criada, nenhum cartão usado, nenhuma cobrança ativada: é só leitura.

## Preços oficiais (por 1.000 pedidos, por mês, somados na conta)
**Google Maps Platform** ([lista de preços](https://developers.google.com/maps/billing-and-pricing/pricing)); faixas: até 100 mil · 100–500 mil · 500 mil–1 mi · 1–5 mi · acima de 5 mi
| Serviço | Grátis/mês | Preço nas faixas |
|---|---|---|
| Geocoding (endereço → ponto) | 10.000 | 5,00 · 4,00 · 3,00 · 1,50 · 0,38 |
| Compute Routes (Essentials) | 10.000 | 5,00 · 4,00 · 3,00 · 1,50 · 0,38 |
| Compute Route Matrix (Essentials) — cobrado por elemento (origem×destino)* | 10.000 | 5,00 · 4,00 · 3,00 · 1,50 · 0,38 |
| Route Optimization – 1 veículo | 5.000 | 10,00 · 4,00 · 2,00 · 0,80 · 0,70 |
| Route Optimization – frota | 1.000 | 30,00 · 14,00 · 6,00 · 2,40 · 2,10 |
\* a página diz "por 1.000 eventos"; que o evento da matriz é o elemento é o que entendo da documentação do Google, não foi confirmado nesta leitura. Limites por segundo: não publicados na página.

**Mapbox** ([preços](https://www.mapbox.com/pricing)): Directions, Optimization e Map Matching: 100.000 grátis/mês, depois 2,00 · 1,60 · 1,20 (de 100 mil a 500 mil · até 1 mi · até 5 mi); Matrix igual, mas por elemento. Geocoding **temporário**: 100.000 grátis, depois 0,75 · 0,60 · 0,45, **sem poder guardar/cachear o resultado**; geocoding **permanente** (pode guardar): sem faixa grátis, 5,00 (até 500 mil) · 4,00 (até 1 mi). Acima de 5 mi: "fale com vendas". Não confirmei o limite de paradas por pedido do Optimization/Matrix (precisa ver na documentação antes de depender dele).

**Alternativas abertas**
- **Geoapify** ([detalhes](https://www.geoapify.com/pricing-details)): grátis 3.000 créditos/dia (~90 mil/mês); geocodificar = 1 crédito. Plano pago de ~US$ 59/mês com 10.000 créditos/dia aparece em fonte secundária; **não li a página de planos nem se uso comercial é permitido no grátis** — conferir nos termos.
- **Nominatim público** ([política](https://operations.osmfoundation.org/policies/nominatim/)): máximo 1 pedido/segundo, uso pesado/em massa proibido, precisa guardar resultados e dar crédito; app que geocodifica em lote "é fortemente desencorajado". Não serve para escala.
- **OSRM demo** ([política](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server)): "uso razoável, não comercial", 1 pedido/segundo, sem garantia.
- **OpenRouteService:** não consegui ler os limites (página carrega por JavaScript). Sem número.
- **Rodar o próprio servidor** (Nominatim/Photon/OSRM): software livre, mas exige máquina própria — custo real e fora do R$ 0,00.

## Como o Radian gasta hoje
Otimização, matriz e traçado de ruas rodam **no aparelho** com o mapa OpenStreetMap baixado (Radian Engine): **custo por uso = 0**, qualquer número de entregadores. O único custo variável é **converter endereço em ponto (geocodificação)** e o download dos mapas.

## Cenários mensais (suposição minha, não medida em campo)
Por entregador: **26 dias de trabalho, 1 rota/dia de 100 paradas, 100 endereços geocodificados por rota → 2.600 geocodificações e 26 otimizações por mês**. Sem reaproveitar endereços já resolvidos (cache). Dólar/mês:
| Entregadores ativos | Geocoding Google | Otimização Google (1 veículo / frota) | Matriz Google se otimizasse lá (100×100 = 10.000 elementos/rota) | Geocoding Mapbox temp. | Otimização Mapbox |
|---|---|---|---|---|---|
| 1.000 (2,6 mi geoc. / 26 mil otim.) | 5.950 | 210 / 750 | 106.450 | 1.320 | 0 (grátis) |
| 10.000 (26 mi / 260 mil) | 17.530 | 1.590 / 5.210 | 995.650 | acima de 5 mi: sob consulta (até 5 mi seriam 2.400) | 320 |
| 100.000 (260 mi / 2,6 mi) | 106.450 | 4.830 / 15.410 | 9.887.650 | sob consulta | 3.520 |
Observações: (1) otimização em Google/Mapbox pressupõe que o pedido aceite 100 paradas — não verifiquei o limite; (2) Mapbox temporário não permite guardar resultado, o que conflita com guardar o endereço já resolvido; (3) o desconto de volume do Google já está nas contas (faixas), mas não considerei contrato negociado; (4) Geoapify grátis (~90 mil/mês) cobre só ~34 entregadores nessa suposição (90.000 ÷ 2.600).

## Conclusão
- **Com R$ 0,00 não existe geocodificação em escala:** 1.000 entregadores já passam todos os planos grátis (Google 10 mil, Mapbox 100 mil, Geoapify ~90 mil por mês).
- **Manter a otimização no aparelho** é o que evita o maior custo: usar a matriz do Google custaria ordens de grandeza a mais (US$ 106 mil/mês com 1.000 entregadores).
- O que reduz a conta de geocodificação: guardar endereço já resolvido (cache), pontos que já vêm da planilha/Shopee com coordenada, entregador confirma o ponto uma vez. Não medi quanto isso economiza.
- Decisão de dinheiro (qual provedor e quando pagar) é sua; não contratei nem ativei nada.
