#!/usr/bin/env bash
# Baixa o extrato de UMA macrorregião uma vez e gera as capitais dela, uma por vez (cada uma registra passou/falhou e segue).
# Uso: bash scripts/ci/gerar-lote.sh <macro> <url1> <url2>      (lê scripts/ci/capitais.txt: macro|id|nome|bbox|capital|outro)
set +e
MACRO="$1"; URL1="$2"; URL2="$3"; D=dados; R=relatorios; mkdir -p $D $R
ini=$(date +%s); ok=1
for t in 1 2 3; do curl -fsSL --connect-timeout 30 --max-time 2700 -A "RadianEngine-CI/1.0" -o $D/regiao.osm.pbf "$URL1" && break; echo "Geofabrik falhou ($t); espelho"; curl -fsSL --connect-timeout 30 --max-time 2700 -A "RadianEngine-CI/1.0" -o $D/regiao.osm.pbf "$URL2" && break; ok=0; done
[ -s $D/regiao.osm.pbf ] || { echo "download falhou"; echo "baixar($MACRO): FALHOU" > $R/status-lote-$MACRO.txt; exit 0; }
echo "baixar($MACRO): $(( $(date +%s) - ini ))s $(ls -l $D/regiao.osm.pbf | awk '{print $5}') bytes" | tee $R/status-lote-$MACRO.txt
while IFS='|' read -r m id nome bbox cap outro uf; do
  [ "$m" = "$MACRO" ] || continue
  echo "=== $nome ($id)"; PBF_PRONTO=1 bash scripts/ci/gerar-regiao.sh "$id" "" "" "$bbox" "$cap" "$outro" > $R/log-$id.txt 2>&1; tail -3 $R/log-$id.txt
  rm -f $D/$id.ndjson $D/$id-enderecos.json   # economiza disco
done < "${LISTA:-scripts/ci/capitais.txt}"
exit 0
