#!/usr/bin/env bash
# Gera e mede os pacotes de UMA região (ruas, mapa visual, endereços do OSM) a partir de um extrato .pbf público. Cada etapa registra passou/falhou e segue.
# Uso: bash scripts/ci/gerar-regiao.sh <id> <url1> <url2> "<sul oeste norte leste>" "<lat lon capital>" "<lat lon outro ponto>"
set +e
ID="$1"; URL1="$2"; URL2="$3"; BBOX="$4"; CAP="$5"; OUT="$6"; D=dados; R=relatorios; mkdir -p $D $R; S=$R/status-$ID.txt; : > $S
etapa() { nome="$1"; shift; ini=$(date +%s); "$@" 2> >(tee $R/erro-$ID-$nome.txt >&2); cod=$?; [ $cod -ne 0 ] && tail -4 $R/erro-$ID-$nome.txt | tee -a $S; echo "$nome: exit=$cod tempo=$(( $(date +%s) - ini ))s" | tee -a $S; return $cod; }
baixar() { for t in 1 2 3; do curl -fsSL --connect-timeout 30 --max-time 2400 -A "RadianEngine-CI/1.0" -o $D/regiao.osm.pbf "$URL1" && return 0; echo "Geofabrik falhou ($t); tentando o espelho"; curl -fsSL --connect-timeout 30 --max-time 2400 -A "RadianEngine-CI/1.0" -o $D/regiao.osm.pbf "$URL2" && return 0; done; return 1; }
if [ -z "$PBF_PRONTO" ]; then etapa baixar baixar; else echo "baixar: exit=0 tempo=0s (extrato já baixado)" | tee -a $S; fi; ls -l $D/regiao.osm.pbf | tee -a $S
etapa extrair /usr/bin/time -v -o $R/t-$ID-extrair.txt node --max-old-space-size=12288 scripts/extrair-pbf.cjs $D/regiao.osm.pbf $BBOX $D/$ID.ndjson
etapa malha /usr/bin/time -v -o $R/t-$ID-malha.txt node --max-old-space-size=12288 scripts/construir-pacote-malha.cjs $D/$ID.ndjson $D/$ID.rgraph
etapa tiles /usr/bin/time -v -o $R/t-$ID-tiles.txt node --max-old-space-size=12288 scripts/construir-tiles-vias.cjs $D/$ID.rgraph $D/$ID.rtiles
etapa enderecos /usr/bin/time -v -o $R/t-$ID-enderecos.txt node --max-old-space-size=12288 scripts/extrair-enderecos-pbf.cjs $D/regiao.osm.pbf $BBOX $D/$ID-enderecos.json
etapa rgeo2 node scripts/osm-para-rgeo2.cjs $D/$ID-enderecos.json $D/$ID.rgeo2
etapa medir node --max-old-space-size=12288 scripts/ci/medir-estado.cjs $D/$ID.rgraph $ID $CAP $OUT
ini=$(date +%s); MIN_PONTOS=6 node tests/ponto-inicial/medir.cjs $D/$ID.rgeo2 2000 7 > $R/ponto-$ID.json 2> $R/erro-$ID-ponto.txt; echo "ponto: exit=$? tempo=$(( $(date +%s) - ini ))s" | tee -a $S
node -e "
const fs=require('fs'),id=process.argv[1],R='relatorios',D='dados';const sz=f=>fs.existsSync(f)?+(fs.statSync(f).size/1048576).toFixed(1):null;
const rd=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(_){return null}};const mem=n=>{try{const m=/Maximum resident set size \(kbytes\): (\d+)/.exec(fs.readFileSync(R+'/t-'+id+'-'+n+'.txt','utf8'));return m?Math.round(m[1]/1024):null}catch(_){return null}};
const st=fs.readFileSync(R+'/status-'+id+'.txt','utf8'),t=n=>{const m=new RegExp('^'+n+': exit=(\\\\d+) tempo=(\\\\d+)s','m').exec(st);return m?{ok:m[1]==='0',s:+m[2]}:null};
const me=rd(R+'/estado-'+id+'-malha.json'),po=rd(R+'/ponto-'+id+'.json'),en=rd(D+'/'+id+'-enderecos.json');
fs.writeFileSync(R+'/resumo-'+id+'.json',JSON.stringify({id,etapas:{baixar:t('baixar'),extrair:t('extrair'),malha:t('malha'),tiles:t('tiles'),enderecos:t('enderecos'),rgeo2:t('rgeo2'),medir:t('medir')},
 pacotesMB:{ndjson:sz(D+'/'+id+'.ndjson'),rgraph:sz(D+'/'+id+'.rgraph'),rgraphGz:sz(D+'/'+id+'.rgraph.gz'),rtiles:sz(D+'/'+id+'.rtiles'),rgeo2:sz(D+'/'+id+'.rgeo2')},
 memPicoMB:{extrair:mem('extrair'),malha:mem('malha'),tiles:mem('tiles')},malha:me,pontoNumeroAusente:po&&{amostra:po.amostra,mediana:po.mediana,ate25m:po.ate25m,ate50m:po.ate50m,ate100m:po.ate100m,tipos:po.tipos},
 enderecosOSM:en&&en.estatisticas},null,1));" "$ID"
cat $R/resumo-$ID.json | head -60
exit 0
