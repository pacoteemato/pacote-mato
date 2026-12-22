# Radian — resumo do trabalho da madrugada (mapa, rota, otimização, navegação)

Tudo foi testado **no computador e na nuvem gratuita (GitHub Actions)**. **Nada foi testado em celular de verdade.** Nada disso foi para a versão de Produção: mapa, rota, otimização e navegação continuam só para o Teste interno, como combinado. Custo: R$ 0.

## 1. O que melhorei (com números)

| Melhoria | Antes | Depois | Como medi |
|---|---|---|---|
| **Parada na rua certa** (avenida de pista dupla, rua paralela) | 77–89% das paradas no nó da rua do endereço | **98–99%** | 2.000 endereços reais em Salvador, Vitória, Brasília, Porto Alegre e Fortaleza |
| **Trechos sem caminho** em Brasília (100 paradas) | 7–8 | **0** | mesma medição |
| **Pino sugerido quando o número não existe na base** | média 68,9% a até 100 m | **75,2%** (nenhuma capital piorou) | 27 capitais, 2.000 casos cada |
| Pior caso do pino (Porto Velho) | 833 m de erro típico | 353 m | idem |
| **Rotatória na navegação** | várias "vire" seguidas | **"Na rotatória, pegue a 2ª saída para Rua X"** | teste sintético + 189 rotatórias em ruas reais (São Paulo, Serra Negra e outras) |
| **Chegada** | motor próprio falava "Siga a rota destacada" | **"Você chegou ao destino, à direita"** (ou à esquerda) | testes automáticos |
| **Voz perto da parada** | "Seu destino está próximo." | **"Seu destino está próximo, à direita."** (pelo rumo do GPS) | testes automáticos |

O tempo de otimizar ficou igual ao de antes (300 paradas em cerca de 4–5 s na nuvem).

Os pacotes antigos de mapa continuam abrindo. A rotatória só aparece nos pacotes gerados a partir de agora.

## 2. Brasil inteiro: pacote de cada estado

Gerei e testei na nuvem o pacote de ruas, mapa e endereços de **cada um dos 27 estados**:

- **25 estados inteiros: passaram** (mapa, ruas, rota longa entre cidades e otimização de 300 paradas).
- **SP e MG não couberam inteiros** (falta de memória ao montar). **Divididos em 9 partes cada: as 18 partes passaram.**

| UF | Resultado | Pacote de ruas (MB, compactado) | Mapa (MB) | Memória ao abrir (MB) | 300 paradas | Endereço ≤100 m |
|---|---|---|---|---|---|---|
| AC | ok | 6.3 | 5.4 | 106 | 4.64s | 91.0% |
| AL | ok | 36.1 | 25.6 | 295 | 4.34s | 66.9% |
| AM | ok | 17 | 7.3 | 163 | 5.37s | 46.1% |
| AP | ok | 3 | 2.7 | 76 | 4.12s | 81.5% |
| BA | ok | 217.1 | 143.8 | 1133 | 4.93s | 78.3% |
| CE | ok | 124 | 81.7 | 728 | 2.75s | 92.2% |
| DF | ok | 10.6 | 11.7 | 125 | 4.67s | 87.9% |
| ES | ok | 82.5 | 40.6 | 556 | 30.19s (1 sem caminho) | 88.6% |
| GO | ok | 76.6 | 78.4 | 499 | 3.45s | 75.9% |
| MA | ok | 81.3 | 63.9 | 538 | 4.32s | 60.3% |
| MG | FALHOU (extrair,malha,tiles,medir) | - | - | - | - | 83.2% |
| MS | ok | 30.2 | 36.2 | 249 | 4.24s | 75.2% |
| MT | ok | 55.7 | 61 | 417 | 4.41s | 41.3% |
| PA | ok | 77.7 | 46.2 | 530 | 3.03s | 71.3% |
| PB | ok | 105.9 | 67.5 | 653 | 4.3s | 92.0% |
| PE | ok | 127.6 | 81.1 | 746 | 4.83s | 91.1% |
| PI | ok | 109.9 | 80.8 | 665 | 4.35s | 67.8% |
| PR | ok | 129.4 | 107 | 738 | 4.67s | 95.0% |
| RJ | ok | 114.3 | 74.4 | 683 | 4.64s | 80.7% |
| RN | ok | 52.9 | 37.2 | 417 | 4.57s | 81.5% |
| RO | ok | 18.5 | 15.7 | 167 | 4.33s | 66.3% |
| RR | ok | 4.7 | 5.1 | 88 | 4.4s | 53.0% |
| RS | ok | 135.2 | 107.3 | 766 | 4.48s | 84.8% |
| SC | ok | 149.3 | 105.1 | 835 | 4.61s | 89.1% |
| SE | ok | 28.1 | 19.8 | 247 | 4.29s | 78.5% |
| SP | FALHOU (malha,tiles,medir) | - | - | - | - | 86.6% |
| TO | ok | 49.1 | 36 | 398 | 4.51s | 68.2% |

(SP e MG na tabela aparecem como "FALHOU" porque inteiros não cabem; divididos em 9 partes, todas passaram.)

### O problema que os números mostram
Estados grandes ficam **pesados demais para celular simples**: a Bahia inteira tem 217 MB compactados e usa cerca de 1,1 GB de memória ao abrir. Um celular de 2–3 GB não aguenta isso junto com o resto.

**Minha recomendação:** o entregador baixa a **cidade ou região metropolitana** (5–40 MB, como nas capitais), e não o estado inteiro. A ferramenta para gerar isso já existe e foi testada.

## 3. O que ainda falta (não fiz)
1. **Teste em celular de verdade** (GPS na moto, bateria, velocidade em aparelho simples). Só você pode fazer.
2. **O botão "baixar a minha cidade" dentro do app** e a hospedagem grátis dos pacotes. Hoje os pacotes só existem como arquivos da nuvem, guardados por 14 dias.
3. **A licença do IBGE (CNEFE)** continua sem confirmação, por isso os endereços do IBGE não entram em nenhum pacote. Com ela, o endereço com número melhora muito nos estados fracos (MT, AM, RR, MA).
4. **O pin que aprende o lado da pista depois da entrega** (aprendizado). Ainda não comecei.
5. Desenhar a seta da manobra em cima do mapa, estilo Waze. Precisa de teste visual no celular.

## 4. Testes que rodei
- 49 testes automáticos no computador: **todos passaram**.
- Teste geográfico na nuvem (33 cidades do Brasil e do mundo): **passou** depois de cada mudança.
- 27 estados + 18 partes de SP/MG gerados e medidos na nuvem: resultados acima.

## 5. Novo: "Mapa da sua cidade" (só no app de teste, Radian Teste)
- Os mapas das **27 capitais** (ruas, mapa e endereços do OpenStreetMap, com as rotatórias) estão publicados **de graça** em https://pacoteemato.github.io/radian-mapas/ (repositório público `pacoteemato/radian-mapas`, 450 MB no total; o GitHub Pages permite até 1 GB por site e cerca de 100 GB de download por mês).
- O site antigo (política de privacidade e exclusão de conta usados pela Play) **não foi mexido**.
- No **Radian Teste** (app separado, não é o da loja): botão R → "Mapa da sua cidade" → escolha a cidade → "Baixar e usar". Baixa por partes, confere cada parte e já abre. Depois funciona sem internet.
- Testado no computador: download real do site (Palmas, 3,9 MB em ~1 s), cada parte conferida, rota calculada no mapa baixado. **Não testado no celular.**
- A versão da loja (Radian bipagem) **não tem** nada disso.

## 6. Novo: pino que aprende (só no app de teste)
- Quando você **para** perto de uma entrega (GPS bom, parado uns 20 s, na rua do endereço), o celular guarda onde parou e **em que sentido você vinha** (a pista).
- 1 entrega = ponto **provisório** (ainda não muda nada). 2 entregas no mesmo lugar (até 25 m) = ponto **confirmado**: nas próximas rotas o app usa esse ponto e coloca a parada **na pista em que você chega** (avenida de pista dupla).
- Fica **só no seu celular** (sem servidor, sem custo). No botão R → "Pontos aprendidos": ver quantos, compartilhar o arquivo (backup) e apagar todos.
- Testado no computador (50 testes, incluindo a avenida de pista dupla). **Não testado no celular.**
- A seta da curva desenhada no mapa **já existia** no app de teste.

## 7. Mais melhorias (rodada seguinte)
| O que | Antes | Depois |
|---|---|---|
| **Otimização** (tempo de rota, 300 paradas) | SP 283 min · Curitiba 263 · Recife 214 | **SP 257 · Curitiba 248 · Recife 186** (8–13% menos tempo na rua) |
| Otimização, 100 paradas em Recife | 129 min | **115 min** |
| São Paulo inteira, 300 paradas | 707 min | **664 min**, cálculo 16 s no PC |
| **Recálculo sem internet** | ao sair da rota, só com o botão | **automático** com o mapa da cidade no celular (a cada 15 s se continuar fora) |
| **Setas de mão única no mapa offline** | não tinha | **setas no sentido permitido** (zoom de rua) |
| **Cidades para baixar** | 27 capitais | **59 cidades** (+32 grandes do interior: Campinas, Uberlândia, Joinville, Londrina, Feira de Santana...) |
| Escolher a cidade | manual | **sugere a cidade pelo GPS** |

Como a otimização foi medida: mesmas paradas, ruas reais, tempo de percurso calculado pelas ruas. A matriz agora mede as 40 paradas mais próximas de cada uma (antes 12) e todas até 60 paradas.
| **Voz com a tela bloqueada no app de teste** | tinha sido tirada junto com o GPS em segundo plano (17/12) | **voltou só no app de teste**; a versão da loja continua sem esse serviço (conferido no .aab) |
| Emulador Android na nuvem | 6 de 9 | **9 de 9** (abre sem internet, GPS, voz com tela bloqueada, aviso de saída da rota) |

Também preparados para você: `PEDIDO-IBGE-LICENCA-CNEFE.md` (texto pronto para pedir a licença ao IBGE) e `previa-nome-radian.html` (3 opções do nome RADIAN animado, para você escolher).
