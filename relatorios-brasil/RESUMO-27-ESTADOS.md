# Radian: teste das 27 unidades da federação (capital de cada uma)

Gerado em 19/12/2026 a partir dos relatórios automáticos já existentes (GitHub Actions, 15/12/2026). Teste feito só no computador/nuvem, **não em celular**.

- **Rota/otimização**: o motor próprio abriu o mapa, traçou rotas e otimizou 100 e 300 paradas sem falha (veja a coluna).
- **Endereço (OSM)**: erro mediano do ponto achado só com dados do OpenStreetMap, e % dos pontos a até 100 m.
- **Endereço (IBGE/CNEFE)**: o mesmo, com a base do IBGE (**só medição; não distribuída, licença não confirmada**).

| UF | Capital | Etapas | Otimizar 300 paradas | OSM: mediana | OSM ≤100 m | IBGE: mediana | IBGE ≤100 m |
|---|---|---|---|---|---|---|---|
| AC | Rio Branco | ok | 4.19 s | 7 m | 90.3% | 11 m | 80.7% |
| AL | Maceió | ok | 4.2 s | 40 m | 70.8% | 39 m | 65% |
| AM | Manaus | ok | 4.54 s | 84 m | 52.9% | 28 m | 66.6% |
| AP | Macapá | ok | 3.97 s | 51 m | 65.3% | 10 m | 90.6% |
| BA | Salvador | ok | 4.94 s | 35 m | 78.0% | 29 m | 74.8% |
| CE | Fortaleza | ok | 2.53 s | 5 m | 92.1% | 11 m | 86.5% |
| DF | Brasília | ok | 4.35 s | 11 m | 85.2% | 52 m | 58.4% |
| ES | Vitória | ok | 5.22 s | 16 m | 89.3% | 21 m | 91.5% |
| GO | Goiânia | ok | 4.1 s | 197 m | 47.5% | 43 m | 65.2% |
| MA | São Luís | ok | 4.25 s | 15 m | 66.1% | 95 m | 50.7% |
| MG | Belo Horizonte | ok | 5.19 s | 20 m | 77.8% | 15 m | 89.1% |
| MS | Campo Grande | ok | 4.07 s | 167 m | 44.7% | 10 m | 85.6% |
| MT | Cuiabá | ok | 4.22 s | 336 m | 33.7% | 53 m | 59% |
| PA | Belém | ok | 3.18 s | 45 m | 68.0% | 22 m | 72.5% |
| PB | João Pessoa | ok | 4.27 s | 36 m | 72.4% | 15 m | 84.9% |
| PE | Recife | ok | 4.33 s | 7 m | 92.3% | 24 m | 80.8% |
| PI | Teresina | ok | 4.24 s | 30 m | 63.3% | 18 m | 77.6% |
| PR | Curitiba | ok | 4.12 s | 2 m | 97.9% | 14 m | 88.3% |
| RJ | Rio de Janeiro | ok | 4.23 s | 21 m | 81.7% | 27 m | 76.1% |
| RN | Natal | ok | 4.46 s | 18 m | 77.5% | 15 m | 80% |
| RO | Porto Velho | ok | 4.09 s | 833 m | 18.9% | 9 m | 88.2% |
| RR | Boa Vista | ok | 4.16 s | 610 m | 22.1% | 10 m | 88.4% |
| RS | Porto Alegre | ok | 4.09 s | 36 m | 67.5% | 16 m | 85.3% |
| SC | Florianópolis | ok | 4.17 s | 35 m | 70.2% | 19 m | 90.1% |
| SE | Aracaju | ok | 4.28 s | 57 m | 61.2% | 17 m | 72% |
| SP | São Paulo | ok | 4.31 s | 9 m | 82.7% | 14 m | 86.4% |
| TO | Palmas | ok | 4.1 s | 7 m | 90.5% | 15 m | 79.9% |

**Resultado:** 27 de 27 passaram em todas as etapas (mapa, ruas, rota e otimização).

**Pontos fracos (endereço só com OSM, menos de 60% a até 100 m):** Manaus (AM) 52.9%; Goiânia (GO) 47.5%; Campo Grande (MS) 44.7%; Cuiabá (MT) 33.7%; Porto Velho (RO) 18.9%; Boa Vista (RR) 22.1%.

## O que isso quer dizer
- Mapa, rota e otimização funcionam nas 27 capitais.
- O ponto fraco é o **endereço com número**: onde o OpenStreetMap tem poucos números de casa, o ponto erra centenas de metros. A base do IBGE melhora muito, mas a licença para distribuir ainda não foi confirmada.
- Isto cobre as capitais. Testar todas as cidades, bairros e ruas do Brasil (5.570 municípios) não é possível de uma vez; o próximo degrau é o pacote do estado inteiro.

## Cuidado ao comparar as duas colunas de endereço
As colunas "OSM" e "IBGE" vieram de dois testes diferentes e **não são medidas idênticas** (amostras e método diferentes). Use cada uma só como sinal: por exemplo, em Brasília e São Luís a medida do IBGE saiu pior que a do OSM. O ganho real do IBGE só pode ser afirmado depois de medir os dois no mesmo teste.

## Licença do IBGE (CNEFE)
Não encontrei nenhum texto de licença nas páginas do IBGE nem na pasta de download (uma página bloqueou leitura automática e a outra não traz o texto). **Continua não confirmado** e a base não foi incluída em nenhum pacote público. Isso é com o IBGE ou um advogado.

## Correção
Eu havia dito que faltavam 14 estados testados. Estava errado: os testes das 27 capitais já existiam (rodados em 15/12/2026) e passam em todas as etapas.
