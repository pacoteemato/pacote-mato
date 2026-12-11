#!/usr/bin/env bash
# Roda a sintaxe e todos os testes de Node; gera relatório. Falha se qualquer um falhar.
set -u
mkdir -p relatorios
R=relatorios/testes-node.md; falhas=0; ok=0; sintaxe=0
while IFS= read -r f; do node --check "$f" 2>>relatorios/sintaxe.log || { echo "ERRO DE SINTAXE: $f"; sintaxe=$((sintaxe+1)); }; done < <(git ls-files 'js/*.js' 'scripts/*.cjs' 'android-teste/radian-teste/*.js' 'cloudflare/*.js')
echo "| Teste | Resultado | Tempo |" > "$R"; echo "|---|---|---|" >> "$R"
for t in tests/*.test.cjs tests/*.test.mjs; do
  i=$(date +%s)
  if timeout 170 node "$t" > relatorios/saida.tmp 2>&1; then st="passou"; ok=$((ok+1)); else st="**FALHOU**"; falhas=$((falhas+1)); echo "::group::$t"; tail -40 relatorios/saida.tmp; echo "::endgroup::"; fi
  echo "| $t | $st | $(( $(date +%s)-i ))s |" >> "$R"
done
rm -f relatorios/saida.tmp
resumo="Testes de Node: $ok passaram, $falhas falharam. Erros de sintaxe: $sintaxe."
echo "$resumo"
{ echo "### $resumo"; echo; cat "$R"; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
[ "$falhas" -eq 0 ] && [ "$sintaxe" -eq 0 ]
