# Login com Google no APK — o que falta configurar (uma vez só)

O código do app já está pronto. O Google só aceita o login se ele souber **qual aplicativo** está pedindo.
Faça estes 3 passos no Google/Firebase e depois me mande o item 2.

## 1. Registrar o aplicativo Android no Firebase
Firebase Console → projeto **pacote-e-mato** → Configurações do projeto → "Seus apps" → **Adicionar app → Android**.
- Nome do pacote: `br.com.pacoteemato.app`
- Certificado SHA-1 (APK de teste): `F3:9F:EA:8C:0C:74:0F:26:0E:16:8F:18:58:B4:68:1F:4C:C3:53:F4`

## 2. Pegar o "Web client ID"
Firebase Console → Authentication → Método de login → **Google** → "Configuração do SDK da Web" → **ID do cliente da Web**.
Ele termina com `.apps.googleusercontent.com`.
Cole em `js/capacitor-bridge.js`, na linha `GOOGLE_WEB_CLIENT_ID`.

## 3. Gerar o APK de novo
GitHub → Actions → "Gerar APK (Android)" → Run workflow.

> O SHA-1 acima é da chave de TESTE (arquivo `apk/debug.keystore`, que é pública no repositório).
> Para a Play Store será outra chave, e o SHA-1 dela deve ser adicionado do mesmo jeito.
