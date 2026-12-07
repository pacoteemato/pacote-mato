package com.pacoteemato.app

import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

/**
 * Envia o purchaseToken somente do Android nativo para o Worker isolado de testes.
 * Não escreve no Firestore, não concede acesso e não envia o token à página web.
 */
internal object ConexaoFirebaseBillingTeste109L {
    private const val URL_WORKER =
        "https://pacote-emato-billing-test.joaovitor250p.workers.dev/billing/verify-purchase"

    data class Resultado(val sucesso: Boolean, val codigo: String, val acknowledgementConfirmado: Boolean = false)

    fun validarEConfirmar(idTokenFirebase: String, purchaseToken: String): Resultado {
        if (idTokenFirebase.length !in 100..8192) return Resultado(false, "FIREBASE_TOKEN_INVALIDO")
        if (purchaseToken.length !in 8..4096 || purchaseToken.any { it.isWhitespace() }) {
            return Resultado(false, "PURCHASE_TOKEN_INVALIDO")
        }
        var conexao: HttpsURLConnection? = null
        return try {
            conexao = (URL(URL_WORKER).openConnection() as HttpsURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 12000
                readTimeout = 18000
                instanceFollowRedirects = false
                useCaches = false
                doOutput = true
                setRequestProperty("Authorization", "Bearer $idTokenFirebase")
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            val corpo = JSONObject().put("purchaseToken", purchaseToken).toString()
            conexao.outputStream.use { it.write(corpo.toByteArray(Charsets.UTF_8)) }
            val statusHttp = conexao.responseCode
            val fluxo = if (statusHttp in 200..299) conexao.inputStream else conexao.errorStream
            val texto = fluxo?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val json = try { JSONObject(texto) } catch (_: Exception) { JSONObject() }
            val codigoBruto = json.optString("code", "WORKER_HTTP_$statusHttp")
            val codigo = codigoBruto.takeIf { it.matches(Regex("^[A-Z0-9_]{1,80}$")) }
                ?: "WORKER_RESPOSTA_INVALIDA"
            val ack = json.optString("acknowledgement") == "CONFIRMADO_NO_GOOGLE_PLAY"
            val sucesso = statusHttp == 200 && json.optBoolean("success") &&
                json.optString("stage") == "109L_TEST_PURCHASE_ACKNOWLEDGED" &&
                json.optBoolean("isGooglePlayTestPurchase") &&
                json.optBoolean("purchaseVerified") && ack &&
                json.optString("d1TestRegistration") == "REGISTRADO_CONFIRMADO_SEM_ACESSO" &&
                !json.optBoolean("entitlementGranted", true) &&
                !json.optBoolean("pagamentosReais", true)
            if (sucesso) Resultado(true, "COMPRA_TESTE_VALIDADA_ACK_OK", true)
            else Resultado(false, codigo, ack)
        } catch (_: Exception) {
            Resultado(false, "WORKER_REDE_INDISPONIVEL")
        } finally {
            conexao?.disconnect()
        }
    }
}
