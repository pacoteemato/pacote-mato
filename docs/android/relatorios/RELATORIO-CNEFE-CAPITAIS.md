# IBGE (CNEFE) contra OpenStreetMap nas 27 capitais (execução 49871532774, 16/12/2026)
Nuvem (GitHub Actions), R$ 0. **Não é medida em celular.** Nada publicado; nenhum pacote do IBGE foi guardado como arquivo para baixar, só os números. Fontes: IBGE, CNEFE, Censo Demográfico 2022; © contribuidores do OpenStreetMap (ODbL).

## Como foi medido
2.000 endereços sorteados do CNEFE dentro da caixa de cada capital. A posição do CNEFE é a referência, então **a coluna do IBGE é favorecida** (mesma fonte) e a referência é a coordenada do recenseador, não uma porta conferida.
- "IBGE": o número é tirado da base antes de perguntar (mede o caso de número ausente).
- "OSM": o pacote de endereços do OSM como está, respondendo os mesmos endereços.
- Mede só o pacote de endereços: os outros recursos do app quando o endereço falha não entram. A pergunta leva o bairro do IBGE, que o OSM pode escrever diferente (efeito não medido).

| Capital | IBGE até 25 m | IBGE até 50 m | IBGE até 100 m | OSM até 50 m | OSM sem ponto | Pacote IBGE MB (compactado) |
|---|---|---|---|---|---|---|
| Macapá | 75,8% | 85% | 90,6% | 10,9% | 47,9% | 1 (0,6) |
| Boa Vista | 76% | 84,2% | 88,4% | 1,7% | 69,8% | 0,9 (0,5) |
| Porto Velho | 75,2% | 82% | 88,2% | 1,3% | 63,4% | 1,3 (0,8) |
| Belo Horizonte | 67% | 81,8% | 89,1% | 4% | 64,3% | 7,1 (3,5) |
| Fortaleza | 69,2% | 79,1% | 86,5% | 56,1% | 13,8% | 6,7 (3,6) |
| Campo Grande | 70,2% | 78,8% | 85,6% | 1,9% | 71,6% | 2,9 (1,6) |
| Curitiba | 65,8% | 78,3% | 88,3% | 72,4% | 7,6% | 5,6 (2,8) |
| Florianópolis | 59,2% | 78,1% | 90,1% | 16,3% | 46,5% | 1,9 (0,9) |
| Vitória | 55,7% | 77,3% | 91,5% | 47,3% | 28% | 1 (0,4) |
| São Paulo | 64% | 77,3% | 86,4% | 15,8% | 50,5% | 33,5 (16) |
| Rio Branco | 68,8% | 76,1% | 80,7% | 42,9% | 23,6% | 1,1 (0,6) |
| Porto Alegre | 62% | 75,5% | 85,3% | 10,3% | 45,1% | 4,5 (1,9) |
| João Pessoa | 62,8% | 75,4% | 84,9% | 4% | 81,6% | 2,4 (1) |
| Palmas | 60,9% | 73% | 79,9% | 0,1% | 95,7% | 1,4 (0,6) |
| Natal | 60,5% | 70,5% | 80% | 3,5% | 72,2% | 2,5 (1,3) |
| Recife | 52% | 69% | 80,8% | 36,5% | 31,2% | 4,4 (2,2) |
| Teresina | 56,4% | 66,6% | 77,6% | 4,2% | 65% | 2,1 (1,2) |
| Rio de Janeiro | 47,9% | 65,3% | 76,1% | 10,7% | 51,9% | 17,9 (8,1) |
| Belém | 52,3% | 64,6% | 72,5% | 14,4% | 30,6% | 3,6 (2) |
| Aracaju | 54,9% | 63,1% | 72% | 5,1% | 56,2% | 1,8 (0,9) |
| Salvador | 46,1% | 62,8% | 74,8% | 7,8% | 65,5% | 7,8 (4) |
| Manaus | 48,4% | 57,9% | 66,6% | 1,1% | 78,6% | 5,1 (2,9) |
| Maceió | 39,9% | 54,7% | 65% | 4,5% | 71,2% | 2,7 (1,4) |
| Goiânia | 36,6% | 53,4% | 65,2% | 2,9% | 56% | 1,6 (0,7) |
| Brasília | 39% | 49,1% | 58,4% | 0,6% | 96,5% | 0,5 (0,2) |
| Cuiabá | 39,9% | 48,8% | 59% | 2,8% | 72,9% | 1,7 (1) |
| São Luís | 31,9% | 41,7% | 50,7% | 3,1% | 42,5% | 2,4 (1,5) |

## Conclusões
- **O IBGE resolve a maior parte do problema:** mediana das 27 capitais de 73% até 50 m mesmo com o número ausente; o OSM como está tem mediana de 4,5%.
- Faixa do IBGE: de 42% (São Luís) a 85% (Macapá). Onde fica baixo, falta o aprendizado pelo GPS.
- **Correção dos relatórios anteriores:** os testes só com OSM (RELATORIO-REGIOES e RELATORIO-CAPITAIS) sorteavam endereços da própria base do OSM e ficaram muito otimistas (ex.: Curitiba 96% contra 72% aqui; Rio Branco 84% contra 43%). Valem os números desta tabela.
- Antes de distribuir pacotes do IBGE: ver [LICENCA-CNEFE.md](LICENCA-CNEFE.md) e ter autorização para publicar.
