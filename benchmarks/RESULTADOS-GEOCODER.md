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
