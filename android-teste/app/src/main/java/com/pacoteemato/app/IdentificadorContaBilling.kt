package com.pacoteemato.app

import java.security.MessageDigest

/**
 * ETAPA 109A — identificador de vínculo Firebase/Google Play.
 *
 * Produz EXATAMENTE o obfuscatedExternalAccountId esperado pelo Worker de
 * TESTES da Etapa 107: SHA-256 (UTF-8 de "pacote-emato:v1:" + UID Firebase),
 * codificado como 64 caracteres hexadecimais minúsculos.
 *
 * Não autentica o usuário, não acessa a rede, não inicia compras, não modifica
 * Firestore e não libera assinaturas. O UID usado FUTURAMENTE na compra deve
 * vir da sessão Firebase Web efetivamente autenticada e ser validado pelo
 * Worker. Nunca use email, número de telefone ou Google account ID aqui.
 */
internal object IdentificadorContaBilling {
    private const val PREFIXO = "pacote-emato:v1:"
    private val HEX = "0123456789abcdef".toCharArray()

    fun aPartirDeUidFirebase(uid: String): String {
        require(uid.isNotBlank() && uid.length <= 128) { "UID Firebase inválido" }

        val bytes = (PREFIXO + uid).toByteArray(Charsets.UTF_8)
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val resultado = CharArray(digest.size * 2)
        digest.forEachIndexed { posicao, byte ->
            val valor = byte.toInt() and 0xff
            resultado[posicao * 2] = HEX[valor ushr 4]
            resultado[posicao * 2 + 1] = HEX[valor and 0x0f]
        }
        return String(resultado)
    }
}
