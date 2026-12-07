# Radian — arquitetura para vários países (sem recompilar o app)

Tudo o que muda por país é **dado**, baixado pelo catálogo de mapas; o código é o mesmo.

## Pacote de país (`catalogo.json`, por entrada)
| Campo | Exemplo | Uso |
|---|---|---|
| `pais` / `localidade` | `BR` / `pt-BR` | escolhe o conjunto de regras de endereço em `js/geocoder/locales.js` |
| `malha` | `sp-zonaleste-malha.rgraph` | grafo viário (OSM) com mão única, acesso por veículo, restrições |
| `enderecos` | `sp-capital-enderecos.rgeo2` | índice de endereços da região |
| `mapa` | `sp-zonaleste-mapa.rtiles` | tiles vetoriais offline |
| `licenca` / `atribuicao` | `ODbL` | exibida no app; fontes sem redistribuição confirmada não entram no catálogo |
| `ladoMao` | `direita`/`esquerda` | manobras e voz (hoje: direita) |
| `unidades` | `km`/`mi` | exibição |
| `perfisVeiculo` | `moto`, `bicicleta`, `carro` | filtro de acesso das vias (tags `motorcycle`/`bicycle`/`motor_vehicle`) |

## O que já é modular
- **Idiomas/endereços**: `locales.js` define tipos de logradouro, ordem (prefixo pt-BR/es, sufixo + número-primeiro en), stop words; novo país = nova entrada.
- **Regras de trânsito**: derivadas do OSM (mão única, restrições de conversão, acesso por veículo), não codificadas por país.
- **Mapas**: baixados do catálogo; trocar de país = baixar outro pacote.
- **Fontes de endereço**: `mesclar-fontes.js` aceita qualquer fonte aberta (OSM, bases oficiais abertas) com dedupe e detecção de divergência.

## Falta para ser realmente global (não feito)
- Textos de voz e interface por idioma (hoje pt-BR); `ladoMao`/`unidades` ainda não lidos pelo código de manobras.
- Hospedagem de pacotes por país (R$ 0: usar o catálogo atual até esgotar limites gratuitos).
- Validação de endereços reais em cada país com amostra independente antes de liberar.
