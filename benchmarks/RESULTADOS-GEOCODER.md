# Geocoder — teste independente estratificado (SP capital)

Gerado por `tests/bench/geocoder-estratificado.bench.cjs` (1.500 endereços sorteados do OSM × índice CNEFE, semente fixa). Após a correção de ruas homônimas.

amostra: 1500 endereços OSM (voluntários) × índice CNEFE (IBGE). Fontes distintas.

### Por variante de digitação
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| completo | 1500 | 51.3% | 6.3% | 0.4% | 21.7% + amb 17.8% | 2.4% | 13 / 43 |
| letra faltando | 1500 | 46.5% | 5.6% | 0.6% | 21.3% + amb 22.2% | 3.8% | 13 / 44 |
| letras trocadas | 1500 | 42.0% | 5.1% | 0.5% | 20.1% + amb 21.4% | 10.9% | 13 / 44 |
| sem número | 1500 | 0.0% | 0.0% | 0.0% | 97.0% + amb 0.6% | 2.4% | - / - |

### Endereço completo por zona (centro→periferia)
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| central (<6 km) | 714 | 48.6% | 6.7% | 0.6% | 18.1% + amb 25.5% | 0.6% | 16 / 47 |
| intermediária (6–13 km) | 619 | 62.5% | 6.3% | 0.0% | 20.0% + amb 10.5% | 0.6% | 12 / 38 |
| periferia (>13 km) | 167 | 21.6% | 4.8% | 1.2% | 43.7% + amb 12.0% | 16.8% | 14 / 63 |

### Endereço completo por tipo de via
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| alameda | 37 | 29.7% | 8.1% | 0.0% | 10.8% + amb 48.6% | 2.7% | 20 / 47 |
| avenida | 310 | 38.4% | 9.0% | 0.3% | 30.3% + amb 17.7% | 4.2% | 15 / 65 |
| estrada | 10 | 0.0% | 0.0% | 0.0% | 70.0% + amb 20.0% | 10.0% | - / - |
| outro | 11 | 18.2% | 0.0% | 9.1% | 54.5% + amb 9.1% | 9.1% | 16 / 326 |
| praça | 14 | 50.0% | 0.0% | 0.0% | 28.6% + amb 21.4% | 0.0% | 15 / 29 |
| rua | 1109 | 56.4% | 5.7% | 0.4% | 18.8% + amb 17.0% | 1.7% | 13 / 39 |
| travessa | 8 | 62.5% | 12.5% | 0.0% | 12.5% + amb 0.0% | 12.5% | 14 / 59 |
| viela | 1 | 0.0% | 0.0% | 0.0% | 100.0% + amb 0.0% | 0.0% | - / - |

### Letra faltando por zona
| grupo | n | exata ≤40 m | aprox 40–150 m | ERRADA >150 m | pede confirmação | não achou | erro mediano/p90 (m) |
|---|---|---|---|---|---|---|---|
| central (<6 km) | 714 | 43.4% | 5.9% | 0.7% | 18.8% + amb 29.8% | 1.4% | 16 / 48 |
| intermediária (6–13 km) | 619 | 57.4% | 5.5% | 0.2% | 20.2% + amb 15.7% | 1.1% | 12 / 38 |
| periferia (>13 km) | 167 | 19.8% | 4.8% | 1.8% | 35.9% + amb 13.8% | 24.0% | 17 / 67 |

### Respostas aceitas automaticamente: erradas por nível de confiança
- alta: 1062 aceitas, 6 erradas (0.56%)
- media: 1314 aceitas, 17 erradas (1.29%)
