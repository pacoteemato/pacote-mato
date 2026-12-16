# Pacotes das 22 capitais restantes (execução 49547801001, 15/12/2026)

> **Atenção (16/12/2026):** a precisão de endereço abaixo foi medida com endereços da própria base do OSM e ficou muito otimista. Ver [RELATORIO-CNEFE-CAPITAIS.md](RELATORIO-CNEFE-CAPITAIS.md).
Nuvem (Node, 16 GB), 5 lotes por macrorregião. **Não é medida em celular.** Nada publicado. R$ 0. Dados © contribuidores do OpenStreetMap (ODbL). Só OSM (sem IBGE).
Junto com as 5 de [RELATORIO-REGIOES.md](RELATORIO-REGIOES.md) = 27 capitais. **Todas** geraram ruas, mapa e passaram na otimização (100 e 300 paradas, 0 trechos sem caminho; 1,0–2,7 s e 2,5–5,2 s na nuvem).
Recortes de ~25–55 km por capital (caixa retangular fixa, não limite do município): conferir cobertura da região metropolitana antes de usar.

| Capital | Ruas MB | Mapa MB | Mem. malha MB | Endereços OSM (recorte) | Até 25 m | Até 50 m |
|---|---|---|---|---|---|---|
| Brasília | 18,1 | 9,4 | 807 | 4.137 | 67,1% | 77,0% |
| Fortaleza | 10,9 | 6,7 | 533 | 296.883 | 79,4% | 86,7% |
| Rio Branco | 2,7 | 1,3 | 177 | 46.935 | 74,6% | 84,3% |
| Palmas | 2,5 | 1,2 | 177 | 450 | 74,4% | 81,6% |
| Vitória | 8,3 | 4,1 | 398 | 27.043 | 64,5% | 80,2% |
| São Luís | 7,0 | 3,7 | 363 | 4.131 | 56,8% | 62,1% |
| Natal | 5,3 | 3,7 | 321 | 1.903 | 54,9% | 67,3% |
| Porto Alegre | 8,6 | 6,0 | 427 | 9.167 | 43,5% | 58,0% |
| Salvador | 12,7 | 5,2 | 611 | 6.740 | 42,3% | 61,1% |
| Teresina | 5,6 | 3,6 | 329 | 7.267 | 41,1% | 50,8% |
| Florianópolis | 5,3 | 2,5 | 307 | 4.693 | 41,0% | 57,7% |
| João Pessoa | 3,8 | 2,5 | 247 | 836 | 40,8% | 58,6% |
| Maceió | 3,6 | 2,1 | 245 | 1.496 | 37,8% | 55,7% |
| Aracaju | 3,7 | 2,2 | 247 | 1.531 | 35,6% | 47,6% |
| Manaus | 7,2 | 3,9 | 366 | 926 | 34,9% | 45,0% |
| Macapá | 1,1 | 0,8 | 109 | 2.238 | 34,0% | 48,2% |
| Belém | 4,9 | 3,0 | 307 | 13.701 | 30,9% | 52,7% |
| Goiânia | 10,1 | 7,8 | 524 | 639 | 19,4% | 26,8% |
| Campo Grande | 4,0 | 3,4 | 251 | 1.513 | 16,2% | 32,5% |
| Porto Velho | 1,8 | 1,1 | 142 | 361 | 10,6% | 13,2% |
| Cuiabá | 5,4 | 3,7 | 329 | 794 | 5,9% | 14,0% |
| Boa Vista | 1,6 | 1,4 | 133 | 429 | 0,0% | 7,3% |

Precisão = erro quando o número falta, amostra de até 2.000 números só de ruas com 6+ endereços (com poucos endereços a amostra é pequena e o resultado pouco confiável).

## Conclusões
- **Ruas, mapa e otimização: resolvido para as 27 capitais** (pacotes de 1 a 75 MB de ruas; cada capital 2–110 MB no total).
- **Endereços com número são o problema, e variam de 0 a 80%.** Onde o OSM é rico (Fortaleza, Curitiba, Rio Branco) acerta; em Goiânia, Cuiabá, Porto Velho, Boa Vista é fraco. Nessas, o ponto inicial depende do IBGE (licença a confirmar) e do aprendizado pelo GPS.
- Baixar o extrato foi o gargalo (10 s a 17 min).
