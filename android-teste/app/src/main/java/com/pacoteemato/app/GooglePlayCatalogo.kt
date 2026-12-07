package com.pacoteemato.app

import androidx.appcompat.app.AppCompatActivity
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.QueryProductDetailsParams
import org.json.JSONObject

/**
 * ETAPA 104 — CATÁLOGO DE ASSINATURAS GOOGLE PLAY (SOMENTE LEITURA)
 *
 * Aqui não existe launchBillingFlow, acknowledgePurchase ou concessão de acesso.
 * Os benefícios só poderão ser liberados depois de validação no backend por UID.
 * Não colocar tokens de compra, Firebase ou credenciais da conta de serviço aqui.
 */
internal class GooglePlayCatalogo(private val activity: AppCompatActivity) {

    private companion object {
        const val PRODUTO = "pacote_emato_premium"
        const val PLANO = "mensal"
        const val OFERTA = "teste-gratis-20d"
    }

    private val billingClient = BillingClient.newBuilder(activity)
        .setListener { _, _ ->
            // Não iniciamos compra nessa fase; nenhum evento concede acesso.
        }
        .enablePendingPurchases(
            PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
        )
        .enableAutoServiceReconnection()
        .build()

    private var conectando = false
    private val aguardando = mutableListOf<(JSONObject) -> Unit>()
    private var encerrado = false

    /** Todas as chamadas devem ocorrer na thread principal da Activity. */
    fun consultar(responder: (JSONObject) -> Unit) {
        if (encerrado) return
        if (billingClient.isReady) {
            consultarProduto(responder)
            return
        }
        aguardando.add(responder)
        if (conectando) return
        conectando = true
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                activity.runOnUiThread {
                    conectando = false
                    if (encerrado) return@runOnUiThread
                    val callbacks = aguardando.toList()
                    aguardando.clear()
                    if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                        callbacks.forEach { it(estado("PLAY_INDISPONIVEL", result.responseCode)) }
                    } else {
                        callbacks.forEach { consultarProduto(it) }
                    }
                }
            }

            override fun onBillingServiceDisconnected() {
                activity.runOnUiThread {
                    conectando = false
                    if (encerrado) return@runOnUiThread
                    val callbacks = aguardando.toList()
                    aguardando.clear()
                    callbacks.forEach { it(estado("PLAY_DESCONECTADO")) }
                }
            }
        })
    }

    private fun consultarProduto(responder: (JSONObject) -> Unit) {
        if (encerrado) return
        val produto = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(PRODUTO)
            .setProductType(BillingClient.ProductType.SUBS)
            .build()
        val parametros = QueryProductDetailsParams.newBuilder()
            .setProductList(listOf(produto))
            .build()

        billingClient.queryProductDetailsAsync(parametros) { resultado, consulta ->
            activity.runOnUiThread {
                if (encerrado) return@runOnUiThread
                if (resultado.responseCode != BillingClient.BillingResponseCode.OK) {
                    responder(estado("CONSULTA_FALHOU", resultado.responseCode))
                    return@runOnUiThread
                }
                val item = consulta.productDetailsList.firstOrNull { it.productId == PRODUTO }
                if (item == null) {
                    responder(estado("PRODUTO_NAO_DISPONIVEL"))
                    return@runOnUiThread
                }
                val ofertas = item.subscriptionOfferDetails.orEmpty()
                val planoBase = ofertas.firstOrNull { it.basePlanId == PLANO && it.offerId == null }
                val promocao = ofertas.firstOrNull { it.basePlanId == PLANO && it.offerId == OFERTA }
                val fasesPlano = planoBase?.pricingPhases?.pricingPhaseList.orEmpty()
                val fasesPromocao = promocao?.pricingPhases?.pricingPhaseList.orEmpty()
                val faseMensal = (fasesPlano + fasesPromocao)
                    .firstOrNull { it.billingPeriod == "P1M" && it.priceAmountMicros > 0L }
                val faseGratis = fasesPromocao.firstOrNull {
                    it.priceAmountMicros == 0L && representa20Dias(it.billingPeriod)
                }
                // Somente metadados publicos do catalogo: NUNCA tokens, UID ou credenciais.
                // Lista TODAS as ofertas realmente recebidas da Play Store neste aparelho.
                val resumoOfertas = ofertas.joinToString("\n") { oferta ->
                    val resumoFases = oferta.pricingPhases.pricingPhaseList.joinToString(", ") { fase ->
                        val preco = if (fase.priceAmountMicros == 0L) "gratis" else "pago"
                        "${fase.billingPeriod}:$preco"
                    }
                    "plano=${oferta.basePlanId} oferta=${oferta.offerId ?: "(base)"} fases=[$resumoFases]"
                }
                responder(JSONObject()
                    .put("status", "CATALOGO_OK")
                    .put("produto", PRODUTO)
                    .put("planoMensalEncontrado", planoBase != null || promocao != null)
                    .put("ofertaTeste20DiasDisponivelNoPlay", promocao != null && faseGratis != null)
                    .put("precoLocalizado", faseMensal?.formattedPrice ?: "")
                    .put("duracaoGratuita", faseGratis?.billingPeriod ?: "")
                    .put("numeroOfertas", ofertas.size)
                    .put("ofertaIdAlvoRetornada", promocao != null)
                    .put("fasesRetornadas", resumoOfertas)
                    .put("modo", "SOMENTE_LEITURA")
                    .put("podeComprar", false)
                    .put("acessoLiberado", false)
                )
            }
        }
    }

    private fun estado(status: String, code: Int? = null): JSONObject =
        JSONObject()
            .put("status", status)
            .put("codigoPlay", code ?: -1)
            .put("modo", "SOMENTE_LEITURA")
            .put("podeComprar", false)
            .put("acessoLiberado", false)

    /**
     * O Play pode representar 20 dias como P20D ou P2W6D.
     * Aceitamos somente semanas/dias que somem EXATAMENTE 20 dias:
     * nao confundimos meses (P1M) nem outras duracoes com teste gratuito.
     */
    private fun representa20Dias(periodo: String): Boolean {
        val grupos = Regex("""^P(?:(\d+)W)?(?:(\d+)D)?$""").matchEntire(periodo) ?: return false
        if (grupos.groupValues[1].isEmpty() && grupos.groupValues[2].isEmpty()) return false
        val semanas = grupos.groupValues[1].ifEmpty { "0" }.toIntOrNull() ?: return false
        val dias = grupos.groupValues[2].ifEmpty { "0" }.toIntOrNull() ?: return false
        return semanas <= 2 && dias <= 20 && semanas * 7 + dias == 20
    }

    fun fechar() {
        encerrado = true
        aguardando.clear()
        billingClient.endConnection()
    }
}
