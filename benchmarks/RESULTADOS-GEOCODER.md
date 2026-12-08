# Geocoder — teste independente estratificado (SP capital, 6.000 endereços)

`tests/bench/geocoder-estratificado.bench.cjs` (OSM voluntário × índice CNEFE, semente fixa). Versão 0.9.3: busca aproximada por trigramas + Damerau-Levenshtein, CEP divergente, município e candidatos.

completo + CEP (só endereços com CEP) ok 163s
amostra: 6000 endereços OSM (voluntários) × índice CNEFE (IBGE). Fontes distintas.

### Por variante de digitação
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| completo + CEP (só endereços com CEP) | 5062 | 61.8% | 6.8% | 1.1% | 18.6% + amb 6.1% | 5.5% | 13 / 43 |
| completo | 6000 | 51.9% | 5.9% | 1.0% | 22.2% + amb 16.6% | 2.4% | 13 / 44 |
| letra faltando | 6000 | 47.1% | 5.4% | 0.9% | 22.0% + amb 20.1% | 4.5% | 13 / 44 |
| letras trocadas | 6000 | 46.8% | 5.2% | 0.9% | 21.0% + amb 15.6% | 10.6% | 13 / 43 |
| sem número | 6000 | 0.0% | 0.0% | 0.0% | 97.0% + amb 0.7% | 2.4% | - / - |

### Endereço completo por zona (centro→periferia)
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| central (<6 km) | 2967 | 49.3% | 6.1% | 1.2% | 19.9% + amb 23.1% | 0.4% | 15 / 47 |
| intermediária (6–13 km) | 2371 | 63.9% | 6.2% | 0.5% | 19.0% + amb 9.7% | 0.8% | 11 / 38 |
| periferia (>13 km) | 662 | 20.8% | 4.2% | 2.0% | 44.0% + amb 12.4% | 16.6% | 16 / 78 |

### Endereço completo por tipo de via
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| alameda | 163 | 38.7% | 6.1% | 0.0% | 12.9% + amb 41.7% | 0.6% | 20 / 47 |
| avenida | 1199 | 40.0% | 7.7% | 1.1% | 29.7% + amb 17.9% | 3.6% | 15 / 59 |
| estrada | 34 | 0.0% | 0.0% | 0.0% | 67.6% + amb 23.5% | 8.8% | - / - |
| outro | 59 | 27.1% | 1.7% | 3.4% | 42.4% + amb 20.3% | 5.1% | 15 / 290 |
| praça | 91 | 44.0% | 4.4% | 0.0% | 31.9% + amb 13.2% | 6.6% | 17 / 37 |
| rua | 4405 | 56.5% | 5.6% | 1.0% | 19.6% + amb 15.4% | 1.8% | 13 / 41 |
| travessa | 45 | 64.4% | 4.4% | 0.0% | 22.2% + amb 0.0% | 8.9% | 7 / 25 |
| viela | 4 | 0.0% | 0.0% | 0.0% | 75.0% + amb 0.0% | 25.0% | - / - |

### Letra faltando por zona
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| central (<6 km) | 2967 | 44.7% | 5.7% | 1.0% | 20.6% + amb 26.1% | 1.9% | 15 / 47 |
| intermediária (6–13 km) | 2371 | 58.0% | 5.6% | 0.6% | 18.9% + amb 14.6% | 2.4% | 11 / 39 |
| periferia (>13 km) | 662 | 18.9% | 3.9% | 1.8% | 39.3% + amb 12.8% | 23.3% | 16 / 78 |

### Respostas aceitas automaticamente: erradas por nível de confiança
- alta: 7832 aceitas, 132 erradas (1.69%)
- media: 5608 aceitas, 94 erradas (1.68%)

## 0.9.4 — periferia: o 'erro' era em grande parte de OUTROS municípios

Investigação (08/12/2026, OSM Geofabrik Sudeste × CNEFE-SP 2022, 5,56 mi endereços, 47.236 ruas). O OSM extraído por **retângulo** (-24,01…-23,35; -46,83…-46,36) inclui Guarulhos, Osasco, Santo André etc., que **não estão** no índice de São Paulo. Sem filtro de município, a 'periferia (>13 km)' deu 22,5% exata / 3,3% errada / **18,6% não achou**; das erradas, 88 de 108 estavam a **mais de 5 km** (rua homônima de outro município respondida com a de São Paulo). Filtrando só endereços com CEP de São Paulo (`CEP_FAIXAS="1000-5999,8000-8499"`, 6.000 consultas):

### Por variante de digitação
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| completo + CEP (só endereços com CEP) | 6000 | 66.5% | 6.1% | 1.2% | 19.0% + amb 5.6% | 1.6% | 13 / 40 |
| completo | 6000 | 57.3% | 5.2% | 1.0% | 19.0% + amb 17.1% | 0.3% | 13 / 39 |
| letra faltando | 6000 | 52.2% | 4.7% | 0.9% | 19.9% + amb 20.4% | 1.8% | 13 / 39 |
| letras trocadas | 6000 | 50.6% | 4.6% | 0.9% | 19.4% + amb 16.2% | 8.4% | 13 / 40 |
| sem número | 6000 | 0.0% | 0.0% | 0.0% | 99.4% + amb 0.2% | 0.3% | 104 / 104 |

### Endereço completo por zona (centro→periferia)
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| central (<6 km) | 3340 | 50.5% | 5.1% | 1.3% | 19.9% + amb 22.8% | 0.4% | 14 / 42 |
| intermediária (6–13 km) | 2411 | 66.8% | 4.8% | 0.5% | 17.5% + amb 10.3% | 0.2% | 11 / 34 |
| periferia (>13 km) | 249 | 57.4% | 10.4% | 1.6% | 22.1% + amb 8.0% | 0.4% | 14 / 62 |

Ressalvas: periferia filtrada tem só n=249 (poucos endereços OSM com CEP no extremo); filtrar por CEP favorece endereços melhor cadastrados (viés de seleção); o OSM é a verdade de referência e também erra. **Não** é prova de 'periferia resolvida'.

Erros que sobram na periferia de SP (amostra de 1.500, só CEP de SP): 45 errados — 30 entre 150–300 m, 11 entre 300 m–1 km, 2 acima de 5 km; 238 'número não encontrado' (CNEFE não tem aquele número na rua; pede confirmação) e 118 homônimos (pede confirmação). Os 'errados' de 150–300 m são, em geral, avenidas longas em que OSM e CNEFE posicionam o número de modo diferente.

**Correção feita:** o `.rgeo2` agora pode carregar o nome do município no cabeçalho (`node scripts/importar-cnefe.cjs <csv> <saida> "São Paulo"`; campo opcional, compatível com leitores antigos). Com ele, `cidade` ≠ município → `fora_da_cobertura` (pede confirmação) em vez de responder com a rua homônima de outro município. **Antes, o aplicativo nunca preenchia o município** e essa proteção ficava inerte. Pacotes já publicados sem o campo continuam sem ela até serem regerados.
