# Arquitetura para expansão nacional (preparação — nada administrativo implementado)

## Pacote regional (unidade de distribuição)
Uma região (UF ou recorte metropolitano) = 3 arquivos independentes no catálogo (`catalogo.json`, blocos de 1 MiB + SHA-256):
| Arquivo | Conteúdo | Gerador | Ex. Zona Leste SP |
|---|---|---|---|
| `*.rtiles` | mapa visual vetorial com nomes de ruas (z10–15; acima faz overzoom) | `scripts/construir-tiles-vias.cjs` | 8,1 MB |
| `*.rgraph` | malha viária p/ roteirização (restrições de conversão incluídas) | `scripts/construir-pacote-malha.cjs` | 15,1 MB |
| `*.rgeo2` | endereços (CNEFE/OSM) p/ geocodificação | `scripts/importar-cnefe.cjs` | município SP 33,5 MB |
O app abre só o necessário: `.rtiles` abre em ~0,9 s (só lê cabeçalho; sem grafo), `.rgraph` só ao otimizar/navegar. Regiões vizinhas = pacotes vizinhos (sem recorte de rota na borda ainda: pendente).
## Escala (estimativa por extrapolação, não medida)
Brasil ≈ 5.570 municípios; pacote por município/distrito. SP capital: ~60 MB (grafo município) + 33 MB (endereços) + mapa. Distribuição gratuita via GitHub Releases (≤ 2 GiB/arquivo; confirmar política de uso) — não usar R2/CDN pago. Geração em lote roda no PC/Actions gratuito.
## Ganchos para o futuro (sem implementar agora)
- **Identidade:** toda chamada de rede passa por `PacoteEMatoServicoRota`/Worker; o Worker já recebe `uid` — trocar por ID token Firebase verificado quando houver login nativo Google (Credential Manager já está nas dependências do shell).
- **Planos/assinaturas:** catálogo de regiões pode ganhar campo `plano` (gratuito/pago); o app só baixa o que o plano permite; verificação no Worker, não no cliente.
- **Painel/monitoramento:** contador de consumo (Durable Object) já registra uso por usuário; erros: enviar eventos pelo mesmo Worker (amostrados). Nada disso ativo.
- **Integridade/autenticidade:** hoje SHA-256 por bloco; antes de distribuir publicamente, assinar o catálogo (Ed25519, chave pública embutida no app) para impedir catálogo falso.
- **Atualização segura:** pacote novo só substitui o antigo depois de todos os blocos verificados (já implementado em `radian-maps.js`).
