package com.pacoteemato.app

import android.util.Base64
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

/**
 * ETAPA 109B - somente teste DEBUG, sem compras, sem liberar acesso,
 * sem Firestore, sem guardar ID token ou UID Firebase.
 *
 * O Worker testa a assinatura, emissor, audiencia e validade do ID token.
 * Somente APOS ele aprovar o token extraimos o sub do mesmo JWT para
 * gerar o obfuscatedAccountId. Esta classe nao declara login verificado
 * se a API nao responder corretamente.
 *
 * ATENCAO: este prototipo deve ser endurecido antes de habilitar compras:
 * no WebView, interfaces Javascript sao acessiveis a subframes. A etapa
 * somente testa a cadeia de autenticacao; nao concede direitos.
 */
internal object ConexaoFirebaseBillingTeste109B {
    private const val URL_WORKER =
        "https://pacote-emato-billing-test.joaovitor250p.workers.dev/billing/test-firebase-auth"

    data class Resultado(val identificadorValidado: String?, val codigo: String)

    fun validar(token: String): Resultado {
        if (token.length !in 100..8192) return Resultado(null, "TOKEN_INVALIDO")
        var conexao: HttpsURLConnection? = null
        return try {
            conexao = (URL(URL_WORKER).openConnection() as HttpsURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8000
                readTimeout = 8000
                instanceFollowRedirects = false
                doOutput = true
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
            }
            conexao.outputStream.use { it.write("{}".toByteArray(Charsets.UTF_8)) }
            if (conexao.responseCode != 200) {
                Resultado(null, "WORKER_HTTP_${conexao.responseCode}")
            } else {
                val body = conexao.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                val json = JSONObject(body)
                if (json.optBoolean("success") &&
                    json.optString("firebaseIdToken") == "VALIDO" &&
                    json.optBoolean("accountIdentified") &&
                    !json.optBoolean("entitlementGranted", false)) {
                    val pedacos = token.split('.')
                    if (pedacos.size != 3) return Resultado(null, "JWT_INVALIDO")
                    val payload = String(
                        Base64.decode(pedacos[1], Base64.URL_SAFE or Base64.NO_WRAP),
                        Charsets.UTF_8
                    )
                    val uid = JSONObject(payload).optString("sub")
                    if (uid.isBlank() || uid.length > 128) Resultado(null, "UID_INVALIDO")
                    else Resultado(IdentificadorContaBilling.aPartirDeUidFirebase(uid), "VALIDO")
                } else {
                    Resultado(null, "NAO_VALIDADO")
                }
            }
        } catch (_: Exception) {
            // Nunca inserir token, endereco do usuario nem cabecalhos em logs.
            Resultado(null, "FALHA_DE_REDE_OU_RESPOSTA")
        } finally {
            conexao?.disconnect()
        }
    }
}
