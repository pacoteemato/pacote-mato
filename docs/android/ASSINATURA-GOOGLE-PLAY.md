# Assinatura pelo Google Play: o que existe e o que falta (11/12/2026)

Levantamento feito só por leitura (Play Console, código local). Nada foi publicado nem alterado.

## O que já existe no Play Console
- App `com.pacoteemato.app`: produção liberada pelo Google, mas **só um rascunho, sem países**. Teste interno = versão 12 (1.9.3); teste fechado = versão 9.
- Assinatura `pacote_emato_premium`, plano `mensal` (R$ 20,00, renovação automática, Brasil), oferta `teste-gratis-20d` (**20 dias** grátis, só para quem nunca assinou).
- Pendência do Google: declarar o status de comerciante até fevereiro de 2027.

## O que falta para vender de verdade (estado do código)
1. **Compra desligada no app de loja.** No projeto `AndroidStudioProjects/PacoteMato`, todo o fluxo de compra só roda se o app for "debuggable" (`modoTesteBilling109B`). Na versão de loja não roda.
2. **Não existe botão de assinar pelo Google no site.** O site só tem `PEMATO_BILLING_TESTE.receberPlano`, que não está no repositório. A ponte `consultarPlanoGooglePlay` só mostra o preço.
3. **Conferência da compra em servidor de teste** (`pacote-emato-billing-test`, `/billing/verify-purchase`). O código dele **não está neste computador**, e o banco D1 dele respondeu com erro. Precisa de um servidor de verdade que consulte a API do Google Play (Play Developer API), confirme o `purchaseToken` e libere o acesso do usuário no Firebase.
4. **O site ainda cobra por Pix dentro do app.** O Google exige cobrar assinatura digital pelo próprio Google Play. Dentro do app é preciso esconder Pix/Mercado Pago e o botão de teste grátis próprio (10 dias).
5. **Teste grátis duplicado:** o site dá 10 dias, o Play 20. O pedido é 7 dias.

## Plano (nada disso foi feito ainda)
| Etapa | Onde | Precisa de você? |
|---|---|---|
| A. Trocar a oferta para 7 dias | Play Console (criar oferta `teste-gratis-7d`; a antiga não pode ser editada, só desativada) | Sim, autorizar |
| B. Servidor que confere a compra | Cloudflare Worker novo, plano gratuito | Sim: criar uma **conta de serviço** no Google Cloud, ligar a Play Developer API e dar acesso a ela no Play Console (Usuários e permissões). A chave fica só como segredo do Worker. |
| C. Botão "Assinar" e esconder Pix quando estiver no app | Site (GitHub Pages, ramo `main`) | Sim: mexer em `main` afeta assinantes atuais |
| D. Ligar a compra na versão de loja e conectar ao servidor novo | Projeto Android de produção (fazer numa cópia) | Não |
| E. Testar com conta de testador de licença no teste interno | Celular físico | Sim, só você tem o celular |
| F. Escolher países, enviar para revisão, publicar | Play Console | Sim, autorizar cada passo |

Nenhuma etapa será feita sem autorização: B, C e F mudam coisas em produção.
