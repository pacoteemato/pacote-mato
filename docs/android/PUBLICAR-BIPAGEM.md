# Publicar o Radian só com bipagem na Play (preparo, 17/12/2026)

Decisão do usuário: lançar primeiro o app só de bipagem, criar o ciclo de uso e, depois da publicação, seguir com roteirização e mapa (ramo `android/migracao-nativa`, que não muda). Nada foi publicado.

## Pronto
- Conteúdo da variante: `android-teste/radian-teste/so-bipagem.js` + `RADIAN_SO_BIPAGEM=1 node scripts/montar-www-android.cjs <pasta> android-teste/vendor-cache`.
- APK de teste na nuvem (artifact `radian-apk-bipagem`), nome do app "Radian".

## Só o usuário consegue (precisa do PC/Play Console)
1. **Pacote da loja é `com.pacoteemato.app`**; a variante de teste usa `com.pacoteemato.app.bipagem`. Para a Play, o mesmo conteúdo tem de entrar no projeto de produção (`AndroidStudioProjects/PacoteMato`, assinado com a chave que só existe no PC), gerar o **.aab** assinado e subir primeiro no **teste interno**.
2. **Login com Google**: o app de teste não tem o login nativo. No de produção ele existe (`js/google-vinculo-v81.js` recebe o token do Android); conferir no Firebase/Google Cloud que o SHA-1/SHA-256 da chave de assinatura da Play está cadastrado.
3. **Assinatura paga**: segue como em `ASSINATURA-GOOGLE-PLAY.md` (compra só funciona com servidor que confere o `purchaseToken`; Pix dentro do app precisa ser escondido). Sem isso, publicar com acesso gratuito/teste.
4. Escolher países e clicar em Publicar no Play Console (versão 12 / 1.9.3 continua sem publicar).
5. Testar no celular real: câmera, voz, volta ao app, login Google.

## Login com Google e assinatura (17/12/2026) — código pronto, nada publicado

Como funciona (conta = conta Google; o login por WhatsApp e o Firebase Auth do site não são tocados, então os assinantes atuais não mudam):
1. App abre a seleção Google (já existia: `entrarContaGoogleV81`) → manda o token ao servidor (`POST /sessao`) → o servidor confere com o Google e devolve uma sessão de 60 dias.
2. Sem assinatura ativa, o app mostra "Assinar pelo Google Play" (`assinarRadian`, novo, `AssinaturaPlay.kt`). A compra leva o SHA-256 da conta (`obfuscatedAccountId`).
3. O app manda o `purchaseToken` ao servidor (`POST /assinatura/verificar`). O servidor consulta o Google Play, confere produto e dono da compra, **confirma (acknowledge)** e grava `contas_google/{conta}` no Firestore. Só o servidor libera acesso.
4. Renovação/cancelamento: `GET /assinatura/estado` reconsulta o Play quando falta menos de 36 h para vencer. Sem internet vale o último estado até o vencimento.

Arquivos: `cloudflare/radian-assinatura-worker.js` (servidor), `tests/assinatura-worker.test.mjs` (16 verificações com o Google simulado), `android-teste/app/.../AssinaturaPlay.kt` + 2 métodos em `MainActivity.kt`, e a tela em `android-teste/radian-teste/so-bipagem.js` (`ASSINATURA_URL` e `MODO_TESTE`).

### O que só você pode fazer (custo R$ 0; Workers, Play Developer API e Firestore têm cota gratuita)
1. **Conta de serviço** no Google Cloud (mesmo projeto do Firebase): criar, baixar a chave JSON; no Play Console → Usuários e permissões → convidar o e-mail dela com permissão de ver dados financeiros e gerenciar pedidos/assinaturas. Ativar "Google Play Android Developer API".
2. **Publicar o servidor** no Cloudflare (`wrangler deploy`) como Worker novo e guardar os segredos: `SA_PRIVATE_KEY`, `SA_EMAIL`, `SESSAO_SEGREDO` (texto longo aleatório), e as variáveis `GOOGLE_CLIENT_ID` (o OAuth "Web" do `google-services.json`) e `FIREBASE_PROJECT_ID`. O Firestore não precisa de regra nova: só o servidor escreve em `contas_google` e `compras_play`; mantenha essas duas coleções sem acesso de cliente.
3. Preencher `ASSINATURA_URL` em `so-bipagem.js` com o endereço do Worker e mudar `MODO_TESTE` para `false` na versão da loja.
4. Copiar `AssinaturaPlay.kt` e os 2 métodos do `MainActivity.kt` para o projeto de produção (`AndroidStudioProjects/PacoteMato`), gerar o .aab assinado e subir no **teste interno**; testar com conta de testador de licença (cartão de teste do Google, sem cobrança real).
5. No Play Console confirmar a oferta de teste grátis desejada (hoje 20 dias; o pedido era 7) e o status de comerciante (prazo fev/2027).
6. Só depois escolher países e publicar.
Limites: o painel do dono ainda não lista `contas_google`; o app compilou na nuvem mas compra e login real só podem ser testados num app instalado pela Play.

### Regra comercial definida em 17/12/2026
- Login com Google ganha **10 dias grátis, uma única vez por conta Google** (o servidor grava o fim do teste na conta; novo login nunca reinicia). Quem cria outra conta Google ganha outro teste: limite conhecido.
- Depois: **R$ 9,99/mês** pelo Google Play, renovação automática, cancelamento pela Play Store. O app mostra aviso claro de cobrança.
- **No Play Console**: o preço do plano base `mensal` hoje é R$ 20,00; precisa ser R$ 9,99 (criar/ajustar o plano; o app compra o plano base, sem oferta de teste da Play para não dar teste em dobro; a oferta antiga `teste-gratis-20d` deve ficar desativada).

### Proteção contra abuso do teste grátis (17/12/2026)
O teste é decidido **só no servidor**; o app não decide nada. "Limpar armazenamento" (opção do próprio Android, não do app) não adianta: ao entrar de novo o servidor reconhece a conta e o aparelho.
| Tentativa de burlar | Resultado |
|---|---|
| Limpar dados / reinstalar e entrar com a mesma conta | mesma conta: sem novo teste |
| Criar outra conta Google no mesmo aparelho | aparelho já usou o teste (ANDROID_ID, sobrevive a limpar dados): sem teste |
| Chamar o servidor por fora do app, sem identificar o aparelho | sem teste |
| Inventar identificador de aparelho / app modificado / emulador | com Play Integrity ligado (INTEGRIDADE_OBRIGATORIA=1): sem teste |
| Voltar o relógio do celular | o app exige nova confirmação do servidor |
| Ficar offline para estender | a confirmação vale 3 dias; depois exige internet |
| Sessão ou compra forjada / token de outro app / e-mail não verificado | recusados (testado) |
**Limites que não dá para fechar de graça:** reset de fábrica, ou usar outro celular físico, dá outro teste; e quem tem muitos celulares/contas pode repetir. É o limite de qualquer teste grátis sem cadastro com documento.
**Passo seu:** ligar a Play Integrity API no projeto Google Cloud (cota gratuita) e definir INTEGRIDADE_OBRIGATORIA=1 no Worker da loja.
