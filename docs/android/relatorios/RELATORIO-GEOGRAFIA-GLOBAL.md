# Auditoria de expansão global (Brasil e mundo) — 11/12/2026

Executado na nuvem (GitHub Actions, run 48835489772, ramo `android/migracao-nativa`, commit ec2c44f). Tudo grátis, nada publicado, `main` intocada.
Tabela completa: [geografia-tabela.md](geografia-tabela.md). Imagem das rotas: [geografia-mapas.png](geografia-mapas.png). Dados © contribuidores do OpenStreetMap (ODbL).

## O que foi testado (e o que NÃO foi)
**Testado, de verdade:** 33 locais (14 do Brasil: SP capital, interior de SP, rural de MT, Manaus, Belém, Rio Branco, Recife, Salvador, Caicó, Porto Alegre, Curitiba, Brasília, Goiânia, Cuiabá; e 19 de fora: Nova York, Toronto, Cidade do México, Buenos Aires, Bogotá, Lisboa, Madri, Londres, Paris, Berlim, Sófia, Cairo, Nairóbi, Cidade do Cabo, Tóquio, Mumbai, Bangkok, Sydney, Auckland). Em cada um, com recortes reais do OpenStreetMap (quadrados de cerca de 1,3 km de lado; a zona rural tem cerca de 6,7 km de lado):
- montagem da malha viária, gravação como pacote offline e reabertura, com rota idêntica à do motor direto;
- 247 rotas calculadas: 0 trechos na contramão, nenhuma menor que a linha reta;
- alcançabilidade entre 9 pontos: 100% em 30 locais; 88–89% em Nova York, Madri e Bangkok (ruas isoladas no recorte);
- busca offline com endereços reais do mapa, no formato local: Brasil 424 certos, 1 errado, 18 pedem confirmação; exterior 595 certos, 9 errados, 35 pedem confirmação;
- conferidor de endereços do app com nomes de rua reais (inclusive cirílico, árabe, japonês, tailandês): mesma rua aceita (99–100% na maioria; Goiânia 59% e Bogotá 59%, amostras pequenas), rua trocada aceita (0–7% na maioria; ver problemas).

**NÃO testado:** o servidor online (Geoapify), porque cada chamada gasta crédito do servidor de produção; cobertura online de endereços por país; celular físico, câmera e GPS; desenho de mapa (tiles) fora de SP; trânsito real; regras de trânsito locais além de mão única e mão inglesa nas rotas; fuso horário em tela. Cada local é uma amostra pequena: não prova a cidade inteira nem o país inteiro.

## Corrigido nesta auditoria (no ramo, nada publicado)
1. Endereços em russo, árabe, japonês, tailandês, ß, ł… eram recusados (a limpeza de texto apagava tudo fora de a–z). Texto brasileiro continua idêntico (teste compara com a regra antiga).
2. `30 mph` era lido como 30 km/h (EUA, Reino Unido): 896 vias do teste usam mph.
3. "Calle del Carmen, 22" (vírgula antes do número) não era entendido fora do Brasil: 0 de 40 acertos no México, Buenos Aires, Lisboa, Madri e Berlim passou para 38–40 de 40.
4. "Oak Street" e "Main Street" eram aceitas como a mesma rua (só "street" em comum).
5. Código postal: Portugal (1100-053), Canadá (M5H 2N2) e Alemanha passaram a ser reconhecidos.
6. Preparado, ainda não ligado nas telas: instruções de manobra em português, inglês e espanhol; formatação de km/milhas e data/hora com fuso (`js/core/regiao.js`).
Testes novos: `tests/internacional.test.cjs` e `tests/geografia/`. Todos os 37+ testes antigos seguem passando.

## O que já funciona no mundo todo
Onde existir dado de mapa: motor de rotas (moto), pacote offline, buscador offline e conferidor de endereços funcionaram nos 33 locais, em 6 continentes, mão direita e inglesa, 5 alfabetos.

## O que só funciona em certas regiões
- **Offline, hoje, só uma área de SP**: não existe pacote de mais nenhuma região, nem catálogo nacional. O Brasil inteiro tem 2,0 GB no Geofabrik (Sudeste 826 MB, Nordeste 426, Sul 415, Centro-Oeste 200, Norte 155). Gerar e hospedar esses pacotes ainda não foi feito.
- **Online**: depende do Geoapify (servidor de produção). Cobertura por país não está confirmada nas páginas oficiais que li, e eu não testei.

## O que limita a cobertura
Geoapify grátis: 3.000 créditos/dia e 5 pedidos/s. A otimização gasta n × mín(n,10) créditos: 10 paradas = 100 créditos (~30 rotas/dia), 37 = 370 (~8/dia), 300 = 3.000 (o dia inteiro). Máximo de 300 pontos. Sem garantia de disponibilidade no plano grátis. OpenFreeMap (mapa de fundo): sem limite de uso, sem garantia. Overpass e Nominatim públicos: só para baixar dados uma vez; proibidos como serviço de produção.

## O que precisa ser adaptado
- Telas só em português e km; datas fixas em pt-BR; mapa abre em São Paulo.
- Motor só de moto; sem pedágio (54 vias de pedágio nos dados, ignoradas), sem balsa, sem trânsito, restrição de conversão só por nó, sem "rotatória" nas instruções.
- Buscador: ruas numeradas (Nova York: 44% das ruas trocadas aceitas, ex. 34th x 35th); Bangkok 3 erros; Goiânia 15 de 27, Bogotá 6 de 6 e Brasília 2 de 3 pedem confirmação (endereços do mapa sem formato padrão); endereço sem número nunca é aceito sozinho (de propósito).
- Código postal: faltam Holanda, Japão, Índia e outros. Só 5 idiomas de endereço (pt-BR, en, es, fr, it) + pt-PT e de.
- Tempo de cálculo: não medido em cidades grandes; Dijkstra sem aceleração (precisa de trabalho para 500 paradas).

## Pode custar dinheiro
Geoapify acima de 3.000 créditos/dia: plano "API 10" (10.000 créditos/dia) a US$ 59/mês. Firestore, Cloudflare Workers e GitHub Actions seguem no grátis nos números atuais. Hospedar pacotes de mapa do país inteiro (alguns GB) pode exigir armazenamento: ainda não escolhido.

## Pronto para expansão?
Brasil: o **motor está pronto**; falta gerar/hospedar os pacotes por região e fazer teste em celular. Mundo: a **base técnica funciona**, mas a interface (idioma, unidades) e os pacotes ainda não estão ligados. Nenhuma promessa além do que as tabelas mostram.
