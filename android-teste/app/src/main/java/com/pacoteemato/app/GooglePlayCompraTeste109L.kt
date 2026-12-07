package com.pacoteemato.app

import android.content.pm.ApplicationInfo
import androidx.appcompat.app.AppCompatActivity
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams

/**
 * Fluxo explícito de compra do Google Play exclusivo de DEBUG/TESTE22.
 * Só devolve o purchaseToken à camada nativa que o envia ao Worker de testes.
 * Não confirma compra localmente e não concede acesso.
 */
internal class GooglePlayCompraTeste109L(private val activity: AppCompatActivity) {
    data class Resultado(
        val status: String,
        val purchaseToken: String? = null,
        val codigoPlay: Int = -1
    )

    private companion object {
        const val PRODUTO = "pacote_emato_premium"
        const val PLANO = "mensal"
        const val OFERTA = "teste-gratis-20d"
    }

    private var callbackCompra: ((Resultado) -> Unit)? = null
    private var encerrado = false
    private var conectando = false

    private val billingClient = BillingClient.newBuilder(activity)
        .setListener { resultado, compras -> processarAtualizacaoCompra(resultado, compras) }
        .enablePendingPurchases(
            PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
        )
        .enableAutoServiceReconnection()
        .build()

    fun iniciarCompra(obfuscatedAccountId: String, responder: (Resultado) -> Unit) {
        if (encerrado || activity.isFinishing || activity.isDestroyed) {
            responder(Resultado("APP_INDISPONIVEL")); return
        }
        if ((activity.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) == 0) {
            responder(Resultado("SOMENTE_BUILD_DE_TESTE")); return
        }
        if (!obfuscatedAccountId.matches(Regex("^[0-9a-f]{64}$"))) {
            responder(Resultado("IDENTIFICADOR_CONTA_INVALIDO")); return
        }
        if (callbackCompra != null || conectando) {
            responder(Resultado("COMPRA_JA_EM_ANDAMENTO")); return
        }
        if (billingClient.isReady) {
            verificarCompraExistenteOuAbrir(obfuscatedAccountId, responder)
            return
        }
        conectando = true
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                activity.runOnUiThread {
                    conectando = false
                    if (encerrado) return@runOnUiThread
                    if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                        responder(Resultado("PLAY_INDISPONIVEL", codigoPlay = result.responseCode))
                    } else {
                        verificarCompraExistenteOuAbrir(obfuscatedAccountId, responder)
                    }
                }
            }
            override fun onBillingServiceDisconnected() {
                activity.runOnUiThread {
                    conectando = false
                    if (!encerrado) responder(Resultado("PLAY_DESCONECTADO"))
                }
            }
        })
    }

    private fun verificarCompraExistenteOuAbrir(
        accountId: String,
        responder: (Resultado) -> Unit
    ) {
        if (encerrado || !billingClient.isReady) {
            responder(Resultado("PLAY_INDISPONIVEL")); return
        }
        val query = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.SUBS)
            .build()
        billingClient.queryPurchasesAsync(query) { result, compras ->
            activity.runOnUiThread {
                if (encerrado) return@runOnUiThread
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    responder(Resultado("CONSULTA_COMPRAS_FALHOU", codigoPlay = result.responseCode))
                    return@runOnUiThread
                }
                val existente = compras.firstOrNull {
                    it.products.contains(PRODUTO) && it.purchaseState == Purchase.PurchaseState.PURCHASED
                }
                if (existente != null) {
                    // Revalidar no Worker; uma compra existente nunca libera acesso localmente.
                    responder(Resultado("COMPRADA", existente.purchaseToken))
                } else {
                    consultarOfertaEIniciar(accountId, responder)
                }
            }
        }
    }

    private fun consultarOfertaEIniciar(accountId: String, responder: (Resultado) -> Unit) {
        val produto = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(PRODUTO)
            .setProductType(BillingClient.ProductType.SUBS)
            .build()
        val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(produto)).build()
        billingClient.queryProductDetailsAsync(params) { result, consulta ->
            activity.runOnUiThread {
                if (encerrado) return@runOnUiThread
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    responder(Resultado("CONSULTA_PRODUTO_FALHOU", codigoPlay = result.responseCode))
                    return@runOnUiThread
                }
                val detalhe = consulta.productDetailsList.firstOrNull { it.productId == PRODUTO }
                if (detalhe == null) {
                    responder(Resultado("PRODUTO_NAO_DISPONIVEL")); return@runOnUiThread
                }
                val oferta = detalhe.subscriptionOfferDetails.orEmpty().firstOrNull { item ->
                    item.basePlanId == PLANO && item.offerId == OFERTA &&
                        item.pricingPhases.pricingPhaseList.any { fase ->
                            fase.priceAmountMicros == 0L && representa20Dias(fase.billingPeriod)
                        }
                }
                if (oferta == null) {
                    responder(Resultado("OFERTA_20_DIAS_NAO_DISPONIVEL")); return@runOnUiThread
                }
                val itemCompra = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(detalhe)
                    .setOfferToken(oferta.offerToken)
                    .build()
                val fluxo = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(listOf(itemCompra))
                    .setObfuscatedAccountId(accountId)
                    .build()
                callbackCompra = responder
                val inicio = billingClient.launchBillingFlow(activity, fluxo)
                if (inicio.responseCode != BillingClient.BillingResponseCode.OK) {
                    callbackCompra = null
                    responder(Resultado("INICIO_COMPRA_FALHOU", codigoPlay = inicio.responseCode))
                }
            }
        }
    }

    private fun processarAtualizacaoCompra(result: BillingResult, compras: MutableList<Purchase>?) {
        activity.runOnUiThread {
            val callback = callbackCompra ?: return@runOnUiThread
            if (encerrado) { callbackCompra = null; return@runOnUiThread }
            if (result.responseCode == BillingClient.BillingResponseCode.USER_CANCELED) {
                callbackCompra = null
                callback(Resultado("CANCELADA", codigoPlay = result.responseCode))
                return@runOnUiThread
            }
            if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                callbackCompra = null
                callback(Resultado("ATUALIZACAO_COMPRA_FALHOU", codigoPlay = result.responseCode))
                return@runOnUiThread
            }
            val compra = compras.orEmpty().firstOrNull { it.products.contains(PRODUTO) }
            if (compra == null) {
                callbackCompra = null
                callback(Resultado("COMPRA_NAO_ENCONTRADA", codigoPlay = result.responseCode))
                return@runOnUiThread
            }
            when (compra.purchaseState) {
                Purchase.PurchaseState.PENDING -> callback(Resultado("PENDENTE", codigoPlay = result.responseCode))
                Purchase.PurchaseState.PURCHASED -> {
                    callbackCompra = null
                    if (compra.purchaseToken.isBlank()) callback(Resultado("TOKEN_COMPRA_AUSENTE"))
                    else callback(Resultado("COMPRADA", compra.purchaseToken, result.responseCode))
                }
                else -> {
                    callbackCompra = null
                    callback(Resultado("ESTADO_COMPRA_DESCONHECIDO", codigoPlay = result.responseCode))
                }
            }
        }
    }

    private fun representa20Dias(periodo: String): Boolean {
        val partes = Regex("^P(?:(\\d+)W)?(?:(\\d+)D)?$").matchEntire(periodo) ?: return false
        if (partes.groupValues[1].isEmpty() && partes.groupValues[2].isEmpty()) return false
        val semanas = partes.groupValues[1].ifEmpty { "0" }.toIntOrNull() ?: return false
        val dias = partes.groupValues[2].ifEmpty { "0" }.toIntOrNull() ?: return false
        return semanas <= 2 && dias <= 20 && semanas * 7 + dias == 20
    }

    fun fechar() {
        encerrado = true
        callbackCompra = null
        try { billingClient.endConnection() } catch (_: Exception) { }
    }
}
