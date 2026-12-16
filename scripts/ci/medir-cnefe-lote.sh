#!/usr/bin/env bash
# Para cada capital do lote: baixa o CSV do município no servidor público do IBGE, monta o índice, mede e APAGA o índice.
set +e
MACRO="$1"; D=dados; R=relatorios; mkdir -p $D $R
BASE="https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio"
UA="RadianEngine-CI/1.0"
while IFS='|' read -r m id cod bbox; do
  [ "$m" = "$MACRO" ] || continue
  uf=${cod:0:2}
  pasta=$(curl -fsSL --retry 3 -A "$UA" "$BASE/" | grep -oE "href=\"${uf}_[A-Z]{2}/\"" | head -1 | cut -d'"' -f2)
  arq=$(curl -fsSL --retry 3 -A "$UA" "$BASE/$pasta" | grep -oE "href=\"${cod}[^\"]*\.zip\"" | head -1 | cut -d'"' -f2)
  if [ -z "$arq" ]; then echo "$id: FALHOU (arquivo do IBGE não encontrado)" | tee -a $R/status-$MACRO.txt; continue; fi
  curl -fsSL --retry 3 --max-time 1800 -A "$UA" -o $D/$id.zip "$BASE/$pasta$arq" && unzip -p $D/$id.zip > $D/$id.csv && \
  node --max-old-space-size=12288 scripts/importar-cnefe.cjs $D/$id.csv $D/$id-cnefe.rgeo.gz > $R/importar-$id.txt 2>&1 && \
  node --max-old-space-size=12288 scripts/ci/medir-cnefe.cjs $D/$id-cnefe.rgeo osm/$id.rgeo2 "$bbox" 2000 > $R/cnefe-$id.json 2> $R/erro-$id.txt
  echo "$id: exit=$?" | tee -a $R/status-$MACRO.txt
  cat $R/cnefe-$id.json
  rm -f $D/$id.zip $D/$id.csv $D/$id-cnefe.rgeo $D/$id-cnefe.rgeo.gz
done < scripts/ci/cnefe-capitais.txt
exit 0
