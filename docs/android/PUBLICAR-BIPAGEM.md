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
