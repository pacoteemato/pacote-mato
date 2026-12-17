package com.pacoteemato.app

import androidx.appcompat.app.AppCompatActivity
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONObject

/**
 * Assinatura Radian pelo Google Play (compra real).
 * O app NUNCA libera acesso por conta própria: só devolve o purchaseToken à página, que o envia ao
 * servidor de assinatura (cloudflare/radian-assinatura-worker.js). O servidor confere no Google Play,
 * confirma a compra (acknowledge) e grava o acesso. Sem a confirmação em até 3 dias o Google devolve o dinheiro.
 */
internal class AssinaturaPlay(private val activity: AppCompatActivity) {
    private companion object {
        const val PRODUTO = "pacote_emato_premium"
        const val PLANO = "mensal"
    }

    private var callbackCompra: ((JSONObject) -> Unit)? = null
    private var encerrado = false
    private var conectando = false

    private val billingClient = BillingClient.newBuilder(activity)
        .setListener { resultado, compras -> processarAtualizacao(resultado, compras) }
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .enableAutoServiceReconnection()
        .build()

    private fun resposta(status: String, token: String? = null, codigo: Int = -1, preco: String = ""): JSONObject =
        JSONObject().put("status", status).put("codigoPlay", codigo).put("precoLocalizado", preco)
            .apply { if (token != null) put("purchaseToken", token) }

    private fun conectar(depois: () -> Unit, falha: (JSONObject) -> Unit) {
        if (encerrado || activity.isFinishing || activity.isDestroyed) { falha(resposta("APP_INDISPONIVEL")); return }
        if (billingClient.isReady) { depois(); return }
        if (conectando) { falha(resposta("OCUPADO")); return }
        conectando = true
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                activity.runOnUiThread {
                    conectando = false
                    if (encerrado) return@runOnUiThread
                    if (result.responseCode == BillingClient.BillingResponseCode.OK) depois()
                    else falha(resposta("PLAY_INDISPONIVEL", codigo = result.responseCode))
                }
            }
            override fun onBillingServiceDisconnected() {
                activity.runOnUiThread { conectando = false }
            }
        })
    }

    /** Já existe assinatura neste Google Play (reinstalou o app, trocou de aparelho)? Devolve o token para o servidor conferir. */
    fun restaurar(responder: (JSONObject) -> Unit) {
        conectar({
            val consulta = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()
            billingClient.queryPurchasesAsync(consulta) { resultado, compras ->
                activity.runOnUiThread {
                    if (encerrado) return@runOnUiThread
                    if (resultado.responseCode != BillingClient.BillingResponseCode.OK) {
                        responder(resposta("CONSULTA_FALHOU", codigo = resultado.responseCode)); return@runOnUiThread
                    }
                    val existente = compras.firstOrNull { it.products.contains(PRODUTO) && it.purchaseState == Purchase.PurchaseState.PURCHASED }
                    if (existente != null) responder(resposta("COMPRADA", existente.purchaseToken))
                    else responder(resposta("SEM_ASSINATURA"))
                }
            }
        }, responder)
    }

    /** Abre a tela de assinatura do Google Play. [contaOfuscada] = SHA-256 do UID, para o servidor conferir de quem é a compra. */
    fun comprar(contaOfuscada: String, responder: (JSONObject) -> Unit) {
        if (!contaOfuscada.matches(Regex("^[0-9a-f]{64}$"))) { responder(resposta("CONTA_INVALIDA")); return }
        if (callbackCompra != null) { responder(resposta("COMPRA_EM_ANDAMENTO")); return }
        conectar({ buscarProduto(contaOfuscada, responder) }, responder)
    }

    private fun escolherOferta(detalhe: ProductDetails): ProductDetails.SubscriptionOfferDetails? {
        val ofertas = detalhe.subscriptionOfferDetails.orEmpty().filter { it.basePlanId == PLANO }
        // Prefere a oferta com período grátis (o Google só a mostra a quem nunca assinou); senão o plano base.
        return ofertas.firstOrNull { it.offerId != null && it.pricingPhases.pricingPhaseList.any { f -> f.priceAmountMicros == 0L } }
            ?: ofertas.firstOrNull { it.offerId == null }
            ?: ofertas.firstOrNull()
    }

    private fun buscarProduto(conta: String, responder: (JSONObject) -> Unit) {
        val produto = QueryProductDetailsParams.Product.newBuilder().setProductId(PRODUTO).setProductType(BillingClient.ProductType.SUBS).build()
        billingClient.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(listOf(produto)).build()) { resultado, consulta ->
            activity.runOnUiThread {
                if (encerrado) return@runOnUiThread
                if (resultado.responseCode != BillingClient.BillingResponseCode.OK) {
                    responder(resposta("CONSULTA_PRODUTO_FALHOU", codigo = resultado.responseCode)); return@runOnUiThread
                }
                val detalhe = consulta.productDetailsList.firstOrNull { it.productId == PRODUTO }
                val oferta = detalhe?.let { escolherOferta(it) }
                if (detalhe == null || oferta == null) { responder(resposta("PRODUTO_NAO_DISPONIVEL")); return@runOnUiThread }
                val item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(detalhe).setOfferToken(oferta.offerToken).build()
                val fluxo = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(item)).setObfuscatedAccountId(conta).build()
                callbackCompra = responder
                val inicio = billingClient.launchBillingFlow(activity, fluxo)
                if (inicio.responseCode != BillingClient.BillingResponseCode.OK) {
                    callbackCompra = null
                    responder(resposta("INICIO_COMPRA_FALHOU", codigo = inicio.responseCode))
                }
            }
        }
    }

    private fun processarAtualizacao(resultado: BillingResult, compras: MutableList<Purchase>?) {
        activity.runOnUiThread {
            val callback = callbackCompra ?: return@runOnUiThread
            if (encerrado) { callbackCompra = null; return@runOnUiThread }
            when (resultado.responseCode) {
                BillingClient.BillingResponseCode.USER_CANCELED -> { callbackCompra = null; callback(resposta("CANCELADA", codigo = resultado.responseCode)); return@runOnUiThread }
                BillingClient.BillingResponseCode.OK -> Unit
                else -> { callbackCompra = null; callback(resposta("FALHOU", codigo = resultado.responseCode)); return@runOnUiThread }
            }
            val compra = compras.orEmpty().firstOrNull { it.products.contains(PRODUTO) }
            if (compra == null) { callbackCompra = null; callback(resposta("COMPRA_NAO_ENCONTRADA")); return@runOnUiThread }
            when (compra.purchaseState) {
                Purchase.PurchaseState.PENDING -> { callbackCompra = null; callback(resposta("PENDENTE")) }
                Purchase.PurchaseState.PURCHASED -> { callbackCompra = null; callback(resposta("COMPRADA", compra.purchaseToken)) }
                else -> { callbackCompra = null; callback(resposta("ESTADO_DESCONHECIDO")) }
            }
        }
    }

    fun fechar() {
        encerrado = true
        callbackCompra = null
        try { billingClient.endConnection() } catch (_: Exception) { }
    }
}
