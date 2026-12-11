# Radian na nuvem (GitHub Actions)

Workflow: `.github/workflows/radian-android.yml`. Não publica nem faz deploy.

## Como usar
- **APK novo:** enviar o código para `android/migracao-nativa`. Mudança só em documentação não dispara nada.
- **Emulador:** incluir `[emulador]` na mensagem do commit.
- **Pular a execução:** incluir `[skip ci]`.
- **Baixar o APK:** [Actions](https://github.com/pacoteemato/pacote-mato/actions/workflows/radian-android.yml) → execução com marca verde → *Artifacts* → `radian-apk-teste` (zip; precisa estar logado no GitHub; fica 14 dias).
- Antes de instalar, ler no resumo da execução a linha **"Mesma assinatura do celular"**. Se for NÃO, não instalar: desinstalar o app apaga rotas e mapas.

## Chave de assinatura de teste (feito uma vez, pelo dono)
Para o APK da nuvem instalar por cima do que está no celular, rodar no PC (PowerShell):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\.android\debug.keystore")) | gh secret set RADIAN_DEBUG_KEYSTORE_B64 --repo pacoteemato/pacote-mato
```

É a chave de **depuração** do Android, não a de produção.

## O que roda
| Etapa | Conteúdo | Tempo medido (2026-12-11) |
|---|---|---|
| Testes e sintaxe | 36 testes de Node + `node --check` | ~40 s |
| Telas no Chromium | painel, mapa, histórico, botões | 35–50 s |
| APK de teste | testes Kotlin (14, 2 pulados), compilação, lint, bibliotecas por SHA-256 | 2–3 min |
| Emulador (opcional, experimental) | 9 verificações, sem internet no aparelho | ~4 min quando passa, ~8 quando cai |

## Custo
Repositório **público**: runners padrão são gratuitos e sem cota de minutos. Se virar privado, o plano gratuito dá 2.000 min/mês: cerca de 6 min por execução sem emulador e 10 com.
Por ser público, os logs e o APK de teste podem ser vistos por outras pessoas logadas no GitHub.

## Limites
- O emulador não testa o recálculo offline nem o mapa: os pacotes de mapa não estão no repositório.
- **O emulador não é confiável:** em 14 tentativas passou 3 (as 9 verificações passaram). Nas outras caiu ou o app não abriu nele, em geral logo no início, na parte gráfica da máquina virtual. Mexer em núcleos, memória, imagem, versão, Vulkan e 3D não resolveu. Uma falha nele não reprova a execução; trate como sinal extra, não como prova.
- Só no celular físico: GPS real, câmera, etiquetas, QR, voz audível, bateria, aquecimento, muitas paradas, uso longo.
- Lint (informativo, não bloqueia): 5 erros e 80 avisos. Um é defeito real: falta a permissão `VIBRATE`, então o leitor não vibra ao bipar.
