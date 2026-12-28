package com.pacoteemato.app

import android.Manifest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import android.app.Activity
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.database.Cursor
import android.os.Build
import android.provider.OpenableColumns
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.media.AudioAttributes
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.util.Locale

class MainActivity : AppCompatActivity(), TextToSpeech.OnInitListener {
    private val geoNativo by lazy { com.pacoteemato.app.geocoder.GeoNativo(java.io.File(filesDir, "geo")) }

    private lateinit var webView: WebView

    private var pendingPermissionRequest: PermissionRequest? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private var pendingGeolocationOrigin: String? = null
    private var pendingGeolocationCallback: GeolocationPermissions.Callback? = null

    private var pendingPdfBytes: ByteArray? = null
    private var pendingPdfName: String = "Radian - Rota.pdf"

    private var textToSpeech: TextToSpeech? = null
    private var ttsPronto = false
    private var falaPendente: String? = null
    private var documentoExterno: Uri? = null
    private var tokenArquivoEmEntrega: String? = null
    private var abrirRotaDaNotificacao = false
    private var enviandoDocumento = false
    private var telaInicialCarregada = false
    private var vinculacaoGoogleEmAndamento = false
    // CatÃ¡logo Google Play, somente leitura. Nenhuma compra ou concessÃ£o de acesso.
    private var catalogoGooglePlayInterno: GooglePlayCatalogo? = null
    private val catalogoGooglePlay: GooglePlayCatalogo
        get() = catalogoGooglePlayInterno ?: GooglePlayCatalogo(this).also { catalogoGooglePlayInterno = it }
    // Assinatura real pelo Google Play (o acesso só é liberado pelo servidor de assinatura).
    private var assinaturaPlayInterna: AssinaturaPlay? = null
    private val assinaturaPlay: AssinaturaPlay
        get() = assinaturaPlayInterna ?: AssinaturaPlay(this).also { assinaturaPlayInterna = it }
    private var consultaDebugBillingFeita = false
    // ETAPA 109B: somente teste do vinculo Firebase WebView -> Worker.
    // O identificador fica somente em memoria e NAO e usado para compras.
    private var rodadaFirebaseBillingTeste = 0
    private var identificadorFirebaseBillingTeste: String? = null
    private var ultimoIdentificadorValidadoTeste: String? = null
    // 109H-D: mostra apenas CODIGOS de status, nunca token, UID ou hash.
    private var ultimoStatusDiagnostico109HD: String? = null
    private var sinalLoginRecebido109HD = false
    // 109L: compra explÃ­cita somente no build DEBUG; token/UID nunca sÃ£o enviados Ã  pÃ¡gina.
    private var compraGooglePlayTeste109L: GooglePlayCompraTeste109L? = null
    private var compraTeste109LEmAndamento = false

    private val preferenciaRota by lazy { getSharedPreferences("pemato_rota_pendente_v81", Context.MODE_PRIVATE) }

    private val assetLoader by lazy {
        androidx.webkit.WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", androidx.webkit.WebViewAssetLoader.AssetsPathHandler(this))
            .build()
    }

    companion object {
        private const val CAMERA_PERMISSION_CODE = 100

        @Volatile private var instancia: MainActivity? = null

        /** Entrega um código lido pelo scanner nativo ao WebView. */
        fun enviarLeituraNativa(json: String) {
            val a = instancia ?: return
            a.webView.post { a.webView.evaluateJavascript("window.RadianLeituraNativa&&window.RadianLeituraNativa(" + org.json.JSONObject.quote(json) + ")", null) }
        }

        /** Entrega uma posição do GPS nativo ao WebView (chamado pelo NavegacaoService). */
        /** Evento do guia nativo (desvio/chegada). Se o WebView estiver dormindo, o evento fica na fila do serviço e a interface o lê ao voltar. */
        fun enviarEventoNav(json: String) {
            val a = instancia ?: return
            a.webView.post { a.webView.evaluateJavascript("window.RadianNavNativoEvento&&window.RadianNavNativoEvento(" + json + ")", null) }
        }

        /** Saída da rota com a tela bloqueada: deixa a página rodar tempo suficiente para recalcular. */
        fun acordarPagina(ms: Long) {
            val a = instancia ?: return
            a.webView.post { (a.webView as? WebViewNavegacao)?.acordar(ms) }
        }

        fun enviarFixGps(json: String) {
            val a = instancia ?: return
            a.webView.post { a.webView.evaluateJavascript("window.RadianGpsNativo&&window.RadianGpsNativo(" + json + ")", null) }
        }

    }

    // Em builds debug, abra o GitHub Pages de testes.
    // Builds release continuam usando o site oficial, sem risco de publicar a URL de teste.
    private val appUrl: String
        // RADIAN TESTE: conteúdo web empacotado no APK (assets/www), servido por WebViewAssetLoader. Não abre o site.
        get() = "https://appassets.androidplatform.net/assets/www/index.html"

    // Mesma origem usada pelo WebView: mantÃ©m o controle de navegaÃ§Ã£o e geolocalizaÃ§Ã£o.
    private val appHost: String
        get() = Uri.parse(appUrl).host.orEmpty()


    // Somente a pÃ¡gina HTTPS exata do app pode receber tokens de login.
    private fun paginaPrincipalConfiavel(): Boolean {
        val atual = try { Uri.parse(webView.url ?: return false) } catch (_: Exception) { return false }
        val base = Uri.parse(appUrl)
        val prefixo = "/assets/www/"
        return atual.scheme.equals("https", true) &&
                atual.host.equals(base.host, true) &&
                atual.path.orEmpty().startsWith(prefixo)
    }

    private fun informarErroVinculoGoogle(mensagem: String, modoLogin: Boolean = false) {
        if (!paginaPrincipalConfiavel()) return
        val callback = if (modoLogin) "window.PEMATO_LOGIN_GOOGLE_V81" else "window.PEMATO_VINCULO_GOOGLE_V81"
        val js = "$callback?.erro(${JSONObject.quote(mensagem)})"
        webView.evaluateJavascript(js, null)
    }

    // ETAPA 111Z20: diagnóstico exclusivo de DEBUG.
    // Nunca encaminha o token Google ao JavaScript.
    private fun selecionarGoogleDiagnostico111Z20() {
        if ((applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return
        if (!paginaPrincipalConfiavel() || vinculacaoGoogleEmAndamento) return

        vinculacaoGoogleEmAndamento = true

        val clientId = try {
            getString(R.string.default_web_client_id)
        } catch (_: Exception) {
            ""
        }

        if (clientId.isBlank()) {
            vinculacaoGoogleEmAndamento = false
            return
        }

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(
                GetSignInWithGoogleOption.Builder(clientId).build()
            ).build()

        lifecycleScope.launch {
            val resultado = try {
                val resposta = CredentialManager.create(this@MainActivity)
                    .getCredential(this@MainActivity, request)

                val credencial = resposta.credential

                if (credencial is CustomCredential &&
                    credencial.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    "SELECAO_CONCLUIDA"
                } else {
                    "SELECAO_FALHOU"
                }
            } catch (_: Exception) {
                "SELECAO_FALHOU"
            } finally {
                vinculacaoGoogleEmAndamento = false
            }

            if (paginaPrincipalConfiavel()) {
                webView.evaluateJavascript(
                    "window.PEMATO_GOOGLE_DIAGNOSTICO?.receberResultado(" +
                        JSONObject.quote(resultado) + ")",
                    null
                )
            }
        }
    }
    private fun selecionarGoogleParaVinculo(modoLogin: Boolean = false) {
        if (vinculacaoGoogleEmAndamento || !paginaPrincipalConfiavel()) return
        vinculacaoGoogleEmAndamento = true

        // O client ID da WEB Ã© produzido pelo google-services.json atualizado.
        // NÃƒO confundir com o client ID Android nem com a chave da conta de serviÃ§o Billing.
        val clientId = try { getString(R.string.default_web_client_id) } catch (_: Exception) { "" }
        if (clientId.isBlank()) {
            vinculacaoGoogleEmAndamento = false
            informarErroVinculoGoogle("Falta o OAuth Web Client ID no google-services.json. Atualize o JSON no Firebase.", modoLogin)
            return
        }

        // O clique em "Vincular minha conta Google" e um fluxo de BOTAO EXPLICITO.
        // Para esse fluxo, o Google recomenda GetSignInWithGoogleOption,
        // nao o seletor automatico de credenciais (GetGoogleIdOption).
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(
                GetSignInWithGoogleOption.Builder(clientId).build()
            ).build()

        // Plano B: se o seletor "Entrar com Google" for cancelado/recusado, tenta o seletor de contas classico.
        val requestAlt = GetCredentialRequest.Builder()
            .addCredentialOption(
                GetGoogleIdOption.Builder().setServerClientId(clientId).setFilterByAuthorizedAccounts(false).build()
            ).build()

        lifecycleScope.launch {
            try {
                val gerenciador = CredentialManager.create(this@MainActivity)
                val resposta = try {
                    gerenciador.getCredential(this@MainActivity, request)
                } catch (c: androidx.credentials.exceptions.GetCredentialCancellationException) {
                    gerenciador.getCredential(this@MainActivity, requestAlt)
                }
                val credencial = resposta.credential
                if (credencial !is CustomCredential ||
                    credencial.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    informarErroVinculoGoogle("NÃ£o foi possÃ­vel obter a credencial Google.", modoLogin)
                    return@launch
                }
                val idToken = GoogleIdTokenCredential.createFrom(credencial.data).idToken
                // Somente a pÃ¡gina principal autorizada recebe a credencial. Firebase Web SDK
                // validarÃ¡ o ID token com linkWithCredential na conta existente.
                if (paginaPrincipalConfiavel()) {
                    webView.evaluateJavascript(
                        "${if (modoLogin) "window.PEMATO_LOGIN_GOOGLE_V81" else "window.PEMATO_VINCULO_GOOGLE_V81"}?.receberToken(${JSONObject.quote(idToken)})",
                        null
                    )
                }
            } catch (erro: GetCredentialException) {
                // Diagnostico SEM mostrar tokens, emails, senhas ou detalhes da conta.
                // Distingue cancelamento, ausencia de credencial e falha de configuracao.
                val classe = erro.javaClass.simpleName.take(70)
                val codigo = erro.type.take(100)
                informarErroVinculoGoogle(
                    "Google nao concluiu a selecao [$classe; $codigo]. " +
                            "Nao apague a conta; informe estes codigos para diagnostico.",
                    modoLogin
                )
            } catch (erro: Exception) {
                val classe = erro.javaClass.simpleName.take(70)
                informarErroVinculoGoogle(
                    "Falha ao abrir a selecao Google [$classe]. " +
                            "Verifique o SHA de debug e o cliente OAuth Web.",
                    modoLogin
                )
            } finally {
                vinculacaoGoogleEmAndamento = false
            }
        }
    }



    /**
     * ETAPA 109K - CONFERE SOMENTE O /health DO WORKER DE TESTE.
     * Nao envia token Firebase, UID, dados da rota nem identificador de conta.
     * Nao consulta compra, nao inicia BillingFlow, nao libera assinatura.
     */
    private fun conferirWorkerDeTeste109K(rodada: Int, identificadorConfirmado: String) {
        if (!prontoParaAutenticacao109H(rodada) ||
            identificadorFirebaseBillingTeste != identificadorConfirmado) return
        Thread({
            val codigo = try {
                val conexao = java.net.URL(
                    "https://pacote-emato-billing-test.joaovitor250p.workers.dev/health"
                ).openConnection() as java.net.HttpURLConnection
                try {
                    conexao.requestMethod = "GET"
                    conexao.connectTimeout = 7000
                    conexao.readTimeout = 7000
                    conexao.instanceFollowRedirects = false
                    conexao.useCaches = false
                    if (conexao.responseCode != 200) {
                        "WORKER_HTTP_" + conexao.responseCode
                    } else {
                        val conteudo = conexao.inputStream.bufferedReader().use { leitor ->
                            val limitado = CharArray(4096)
                            val quantidade = leitor.read(limitado)
                            if (quantidade > 0) String(limitado, 0, quantidade) else ""
                        }
                        val estado = org.json.JSONObject(conteudo)
                        when {
                            estado.optString("environment") != "TESTE" -> "AMBIENTE_INESPERADO"
                            estado.optString("status") != "online" -> "WORKER_NAO_ONLINE"
                            estado.optBoolean("pagamentosReais", true) -> "PAGAMENTOS_REAIS_ATIVOS"
                            estado.optString("etapa") != "109K_VINCULO_TESTE_SEM_ACESSO" -> "ETAPA_DIVERGENTE"
                            estado.optString("bancoD1") != "CONECTADO_TABELA_OK" -> "D1_NAO_CONFIRMADO"
                            estado.optString("compras") != "NAO_HABILITADAS_PELO_WORKER" -> "COMPRAS_INESPERADAMENTE_HABILITADAS"
                            estado.optString("acesso") != "NUNCA_LIBERADO_NESTA_ETAPA" -> "ACESSO_INESPERADO"
                            else -> "109K_OK"
                        }
                    }
                } finally {
                    conexao.disconnect()
                }
            } catch (_: Exception) { "SEM_RESPOSTA_OU_JSON_INVALIDO" }
            runOnUiThread {
                if (!prontoParaAutenticacao109H(rodada) ||
                    identificadorFirebaseBillingTeste != identificadorConfirmado) return@runOnUiThread
                val mensagem = if (codigo == "109K_OK") {
                    "109K: Worker de teste e banco D1 conferidos; Firebase e oferta ja conferidos. " +
                    "Compras e liberacao de acesso desativadas. Nenhuma compra foi feita."
                } else {
                    "109K: verificacao interrompida [$codigo]. Nenhuma compra foi feita."
                }
                android.app.AlertDialog.Builder(this@MainActivity)
                    .setTitle("Radian â€” teste 109K")
                    .setMessage(mensagem)
                    .setPositiveButton("OK", null)
                    .show()
            }
        }, "PEM-109K-Health-ReadOnly").start()
    }

    /**
     * ETAPA 109L â€” fluxo explÃ­cito de compra TESTE22.
     * A compra sÃ³ comeÃ§a depois do toque nativo do usuÃ¡rio, da revalidaÃ§Ã£o do Firebase
     * e da conferÃªncia do identificador obfuscado. Nenhum acesso Ã© liberado nesta etapa.
     */
    private fun iniciarCompraTeste109L(rodada: Int, identificadorConfirmado: String) {
        if (!prontoParaAutenticacao109H(rodada) ||
            identificadorFirebaseBillingTeste != identificadorConfirmado) return
        if (compraTeste109LEmAndamento) {
            android.app.AlertDialog.Builder(this)
                .setTitle("Compra de teste em andamento")
                .setMessage("Aguarde o Google Play concluir a operaÃ§Ã£o atual.")
                .setPositiveButton("OK", null).show()
            return
        }
        compraTeste109LEmAndamento = true
        obterTokenFirebasePrincipal109L(rodada, identificadorConfirmado) { token, codigo ->
            if (token == null) {
                compraTeste109LEmAndamento = false
                mostrarResultadoCompraTeste109L("NÃ£o foi possÃ­vel confirmar a sessÃ£o Firebase [$codigo]. Nenhuma compra foi iniciada.")
                return@obterTokenFirebasePrincipal109L
            }
            // O token foi validado e Ã© usado somente para provar a sessÃ£o antes de abrir o Play.
            val cliente = compraGooglePlayTeste109L
                ?: GooglePlayCompraTeste109L(this).also { compraGooglePlayTeste109L = it }
            cliente.iniciarCompra(identificadorConfirmado) { resultado ->
                processarResultadoCompraTeste109L(rodada, identificadorConfirmado, resultado)
            }
        }
    }

    private fun processarResultadoCompraTeste109L(
        rodada: Int,
        identificadorEsperado: String,
        resultado: GooglePlayCompraTeste109L.Resultado
    ) {
        if (!prontoParaAutenticacao109H(rodada) ||
            identificadorFirebaseBillingTeste != identificadorEsperado) {
            compraTeste109LEmAndamento = false
            return
        }
        when (resultado.status) {
            "COMPRADA" -> {
                val purchaseToken = resultado.purchaseToken
                if (purchaseToken.isNullOrBlank()) {
                    compraTeste109LEmAndamento = false
                    mostrarResultadoCompraTeste109L("O Google Play nÃ£o retornou um comprovante vÃ¡lido. Nenhum acesso foi liberado.")
                } else {
                    // O comprovante segue diretamente do cÃ³digo nativo ao Worker; nunca passa pelo JavaScript.
                    enviarComprovanteCompraTeste109L(rodada, identificadorEsperado, purchaseToken, 0)
                }
            }
            "PENDENTE" -> {
                // MantÃ©m a escuta ativa para receber a atualizaÃ§Ã£o PURCHASED posterior.
                mostrarResultadoCompraTeste109L("O Google Play marcou a compra como PENDENTE. Nenhum acesso foi liberado; aguardaremos a confirmaÃ§Ã£o da loja.")
            }
            "CANCELADA" -> {
                compraTeste109LEmAndamento = false
                mostrarResultadoCompraTeste109L("Compra cancelada no Google Play. Nenhuma assinatura foi ativada.")
            }
            else -> {
                compraTeste109LEmAndamento = false
                val codigo = resultado.status.take(60)
                mostrarResultadoCompraTeste109L("NÃ£o foi possÃ­vel concluir a compra de teste [$codigo]. Nenhum acesso foi liberado.")
            }
        }
    }

    private fun enviarComprovanteCompraTeste109L(
        rodada: Int,
        identificadorEsperado: String,
        purchaseToken: String,
        tentativa: Int
    ) {
        obterTokenFirebasePrincipal109L(rodada, identificadorEsperado) { token, codigo ->
            if (token == null) {
                compraTeste109LEmAndamento = false
                mostrarResultadoCompraTeste109L("A compra foi detectada, mas a sessÃ£o Firebase nÃ£o pÃ´de ser renovada [$codigo]. NÃ£o tente comprar novamente; informe este cÃ³digo.")
                return@obterTokenFirebasePrincipal109L
            }
            Thread({
                val resposta = ConexaoFirebaseBillingTeste109L.validarEConfirmar(token, purchaseToken)
                runOnUiThread {
                    if (isFinishing || isDestroyed) {
                        compraTeste109LEmAndamento = false
                        return@runOnUiThread
                    }
                    if (resposta.sucesso) {
                        compraTeste109LEmAndamento = false
                        mostrarResultadoCompraTeste109L(
                            "109L APROVADA: compra de teste validada pelo Google Play e confirmaÃ§Ã£o ACK recebida. O comprovante foi vinculado Ã  conta correta. O acesso continua bloqueado nesta fase; nenhum Firestore, Pix ou cliente foi alterado."
                        )
                    } else if (tentativa < 2 &&
                        resposta.codigo in setOf("PLAY_ACK_NOT_VISIBLE_YET", "PLAY_ACK_NOT_CONFIRMED", "WORKER_REDE_INDISPONIVEL")) {
                        // RepetiÃ§Ã£o curta e idempotente para falhas transitÃ³rias do ACK.
                        Handler(Looper.getMainLooper()).postDelayed({
                            enviarComprovanteCompraTeste109L(rodada, identificadorEsperado, purchaseToken, tentativa + 1)
                        }, 900L * (tentativa + 1))
                    } else {
                        compraTeste109LEmAndamento = false
                        mostrarResultadoCompraTeste109L(
                            "Compra detectada, mas a validaÃ§Ã£o do servidor ainda nÃ£o foi confirmada [${resposta.codigo}]. NÃ£o repita a compra; informe este cÃ³digo. Nenhum acesso foi liberado."
                        )
                    }
                }
            }, "PEM-109L-ValidarCompra-Teste").start()
        }
    }

    private fun mostrarResultadoCompraTeste109L(mensagem: String) {
        if (!modoTesteBilling109B() || isFinishing || isDestroyed) return
        android.app.AlertDialog.Builder(this)
            .setTitle("Radian â€” compra de teste 109L")
            .setMessage(mensagem)
            .setPositiveButton("OK", null)
            .show()
    }

    /** Busca um ID token recÃ©m-renovado no documento principal e valida-o no Worker.
     * NÃ£o aceita tokens passados como argumento pela ponte JavaScript.
     */
    private fun obterTokenFirebasePrincipal109L(
        rodada: Int,
        identificadorEsperado: String,
        responder: (String?, String?) -> Unit
    ) {
        if (!prontoParaAutenticacao109H(rodada) ||
            identificadorFirebaseBillingTeste != identificadorEsperado) {
            responder(null, "SESSAO_INVALIDA")
            return
        }
        val script = """
            (function() {
              if (typeof auth === 'undefined' || !auth || !auth.currentUser ||
                  typeof auth.currentUser.getIdToken !== 'function') return 'SEM_SESSAO';
              var usuario = auth.currentUser;
              window.__pemato109lToken = {status:'PENDENTE'};
              usuario.getIdToken(true).then(function(token) {
                if (typeof auth !== 'undefined' && auth.currentUser && auth.currentUser.uid === usuario.uid) {
                  window.__pemato109lToken = {status:'PRONTO', uid:usuario.uid, token:token};
                } else {
                  window.__pemato109lToken = {status:'CONTA_ALTERADA'};
                }
              }).catch(function() { window.__pemato109lToken = {status:'ERRO_TOKEN'}; });
              return 'INICIADO';
            })();
        """.trimIndent()
        webView.evaluateJavascript(script) { retorno ->
            if (!prontoParaAutenticacao109H(rodada)) {
                responder(null, "SESSAO_INVALIDA")
                return@evaluateJavascript
            }
            val estado = try { org.json.JSONTokener(retorno ?: "").nextValue() as? String } catch (_: Exception) { null }
            if (estado == "INICIADO") {
                lerTokenFirebasePrincipal109L(rodada, identificadorEsperado, 0, responder)
            } else {
                responder(null, estado ?: "TOKEN_NAO_INICIADO")
            }
        }
    }

    private fun lerTokenFirebasePrincipal109L(
        rodada: Int,
        identificadorEsperado: String,
        tentativas: Int,
        responder: (String?, String?) -> Unit
    ) {
        if (!prontoParaAutenticacao109H(rodada) ||
            identificadorFirebaseBillingTeste != identificadorEsperado) {
            responder(null, "SESSAO_INVALIDA")
            return
        }
        if (tentativas >= 40) {
            responder(null, "TOKEN_TEMPO_ESGOTADO")
            return
        }
        val script = """
            (function() {
              var s = window.__pemato109lToken;
              if (!s) return JSON.stringify({status:'SEM_ESTADO'});
              if (s.status === 'PRONTO') {
                var texto = JSON.stringify(s);
                window.__pemato109lToken = null;
                return texto;
              }
              return JSON.stringify({status:s.status});
            })();
        """.trimIndent()
        webView.evaluateJavascript(script) pollCallback@{ retorno ->
            if (!prontoParaAutenticacao109H(rodada)) {
                responder(null, "SESSAO_INVALIDA")
                return@pollCallback
            }
            val json = resultadoWeb109H(retorno)
            if (json == null) {
                responder(null, "RESPOSTA_WEB_INVALIDA")
                return@pollCallback
            }
            when (json.optString("status")) {
                "PENDENTE" -> Handler(Looper.getMainLooper()).postDelayed({
                    lerTokenFirebasePrincipal109L(rodada, identificadorEsperado, tentativas + 1, responder)
                }, 300L)
                "PRONTO" -> {
                    val uid = json.optString("uid")
                    val token = json.optString("token")
                    if (uid.isBlank() || uid.length > 128 || token.length !in 100..8192 ||
                        IdentificadorContaBilling.aPartirDeUidFirebase(uid) != identificadorEsperado) {
                        responder(null, "CONTA_DIVERGENTE")
                        return@pollCallback
                    }
                    Thread({
                        val validacao = ConexaoFirebaseBillingTeste109B.validar(token)
                        runOnUiThread validacaoCallback@{
                            if (!prontoParaAutenticacao109H(rodada) ||
                                identificadorFirebaseBillingTeste != identificadorEsperado) {
                                responder(null, "SESSAO_INVALIDA")
                                return@validacaoCallback
                            }
                            if (validacao.identificadorValidado != identificadorEsperado) {
                                responder(null, validacao.codigo.take(60))
                                return@validacaoCallback
                            }
                            webView.evaluateJavascript("""
                                (function() {
                                  if (typeof auth === 'undefined' || !auth || !auth.currentUser) return '';
                                  return auth.currentUser.uid;
                                })();
                            """.trimIndent()) uidCallback@{ atual ->
                                if (!prontoParaAutenticacao109H(rodada) ||
                                    identificadorFirebaseBillingTeste != identificadorEsperado) {
                                    responder(null, "SESSAO_INVALIDA")
                                    return@uidCallback
                                }
                                val uidAtual = try { org.json.JSONTokener(atual ?: "").nextValue() as? String } catch (_: Exception) { null }
                                if (uidAtual != uid) responder(null, "SESSAO_MUDOU")
                                else responder(token, null)
                            }
                        }
                    }, "PEM-109L-Firebase-Token").start()
                }
                else -> responder(null, json.optString("status").take(60).ifBlank { "TOKEN_INDISPONIVEL" })
            }
        }
    }

    /**
     * ETAPA 109H â€” SOMENTE DEBUG / SEM COMPRAS.
     *
     * A ponte JavaScript sinaliza somente LOGIN / LOGOUT. Nunca recebe
     * token, uid ou identificador como argumento: subframes podem chamar
     * @JavascriptInterface, portanto a identidade e obtida nativamente
     * por evaluateJavascript da pagina PRINCIPAL e validada pelo Worker.
     */
    private fun modoTesteBilling109B(): Boolean =
        (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0

    private fun diagnosticoSeguro109HD(codigo: String) {
        if (!modoTesteBilling109B() || isFinishing || isDestroyed) return
        // Apenas codigos predefinidos. NAO incluir token, UID, email ou payload.
        android.util.Log.i("PEMATO_109H_D", codigo)
        if (ultimoStatusDiagnostico109HD == codigo) return
        ultimoStatusDiagnostico109HD = codigo
        android.app.AlertDialog.Builder(this)
            .setTitle("Radian â€” teste 109H")
            .setMessage("109H diagnÃ³stico: $codigo")
            .setPositiveButton("OK", null)
            .show()
    }

    private fun conectarSessaoFirebaseBillingTeste109B(tentativa: Int = 0) {
        if (BuildConfig.RADIAN_TESTE) return
        if (!modoTesteBilling109B() || !paginaPrincipalConfiavel()) return
        val js = """
            (function() {
              if (!window.Android ||
                  typeof window.Android.confirmarFirebaseParaBillingTeste !== 'function')
                return 'PONTE_INDISPONIVEL';
              if (window.__pematoFirebaseBilling109H) return 'ESCUTANDO';
              if (typeof auth === 'undefined' || !auth ||
                  typeof auth.onAuthStateChanged !== 'function')
                return 'AUTH_NAO_PRONTO';
              try {
                window.__pematoFirebaseBilling109H = true;
                auth.onAuthStateChanged(function(usuario) {
                  window.Android.confirmarFirebaseParaBillingTeste(usuario ? 'LOGIN' : 'LOGOUT');
                });
                return 'ESCUTANDO';
              } catch (_) {
                window.__pematoFirebaseBilling109H = false;
                return 'ESCUTA_FALHOU';
              }
            })();
        """.trimIndent()
        webView.evaluateJavascript(js) { resposta ->
            if (!modoTesteBilling109B() || !paginaPrincipalConfiavel()) return@evaluateJavascript
            val estado = try {
                org.json.JSONTokener(resposta ?: "").nextValue() as? String
            } catch (_: Exception) { null }
            when (estado) {
                "ESCUTANDO" -> {
                    android.util.Log.i("PEMATO_109H_D", "ESCUTANDO")
                    // Se a pagina ja estava autenticada e o evento foi perdido,
                    // consulte a sessao principal diretamente, sem confiar em iframes.
                    if (tentativa == 0) {
                        Handler(Looper.getMainLooper()).postDelayed({
                            if (modoTesteBilling109B() && paginaPrincipalConfiavel() &&
                                !sinalLoginRecebido109HD) {
                                webView.evaluateJavascript("""
                                    (function() {
                                      return (typeof auth !== 'undefined' && auth &&
                                        auth.currentUser && typeof auth.currentUser.getIdToken === 'function')
                                        ? 'LOGADO' : 'SEM_SESSAO';
                                    })();
                                """.trimIndent()) { estadoAtual ->
                                    val estadoPagina = try {
                                        org.json.JSONTokener(estadoAtual ?: "").nextValue() as? String
                                    } catch (_: Exception) { null }
                                    if (estadoPagina == "LOGADO" &&
                                        !sinalLoginRecebido109HD &&
                                        paginaPrincipalConfiavel()) {
                                        val rodada = ++rodadaFirebaseBillingTeste
                                        buscarTokenPrincipal109H(rodada)
                                    }
                                }
                            }
                        }, 6000)
                    }
                }
                "AUTH_NAO_PRONTO" -> {
                    if (tentativa < 12) {
                        Handler(Looper.getMainLooper()).postDelayed({
                            conectarSessaoFirebaseBillingTeste109B(tentativa + 1)
                        }, 650)
                    } else diagnosticoSeguro109HD("AUTH_NAO_PRONTO")
                }
                "PONTE_INDISPONIVEL" -> diagnosticoSeguro109HD("PONTE_INDISPONIVEL")
                "ESCUTA_FALHOU" -> diagnosticoSeguro109HD("ESCUTA_FALHOU")
                else -> diagnosticoSeguro109HD("INJECAO_SEM_RESPOSTA")
            }
        }
    }

    /** Entende apenas as respostas JSON devolvidas pelo WebView. */
    private fun resultadoWeb109H(resposta: String?): org.json.JSONObject? = try {
        val v = org.json.JSONTokener(resposta ?: "").nextValue()
        when (v) {
            is org.json.JSONObject -> v
            is String -> org.json.JSONObject(v)
            else -> null
        }
    } catch (_: Exception) { null }

    /** Leitura principal: mesmo se uma subpagina disparar LOGIN, nao recebe seu token. */
    private fun buscarTokenPrincipal109H(rodada: Int) {
        if (!prontoParaAutenticacao109H(rodada)) return
        val script = """
            (function() {
              if (typeof auth === 'undefined' || !auth || !auth.currentUser ||
                  typeof auth.currentUser.getIdToken !== 'function') return 'SEM_SESSAO';
              var usuario = auth.currentUser;
              window.__pemato109hTmp = {status:'PENDENTE'};
              usuario.getIdToken(true).then(function(t) {
                if (typeof auth !== 'undefined' && auth.currentUser &&
                    auth.currentUser.uid === usuario.uid) {
                  window.__pemato109hTmp = {status:'PRONTO', uid:usuario.uid, token:t};
                } else {
                  window.__pemato109hTmp = {status:'CONTA_ALTERADA'};
                }
              }).catch(function() {
                window.__pemato109hTmp = {status:'ERRO_TOKEN'};
              });
              return 'INICIADO';
            })();
        """.trimIndent()
        webView.evaluateJavascript(script) { result ->
            val situacao = try {
                org.json.JSONTokener(result ?: "").nextValue() as? String
            } catch (_: Exception) { null }
            if (!prontoParaAutenticacao109H(rodada)) return@evaluateJavascript
            if (situacao == "INICIADO") {
                lerTokenPrincipal109H(rodada, 0)
            } else {
                diagnosticoSeguro109HD(if (situacao == "SEM_SESSAO") "SEM_SESSAO_WEB"
                    else "LEITURA_PRINCIPAL_FALHOU")
            }
        }
    }

    private fun prontoParaAutenticacao109H(rodada: Int): Boolean =
        rodada == rodadaFirebaseBillingTeste &&
        modoTesteBilling109B() && paginaPrincipalConfiavel() &&
        !isFinishing && !isDestroyed

    /** Poll limitado; o token e apagado do estado temporario logo apos a leitura. */
    private fun lerTokenPrincipal109H(rodada: Int, tentativas: Int) {
        if (!prontoParaAutenticacao109H(rodada)) return
        if (tentativas >= 40) {
            diagnosticoSeguro109HD("TOKEN_TEMPO_ESGOTADO")
            return
        }
        val script = """
            (function() {
              var s = window.__pemato109hTmp;
              if (!s) return JSON.stringify({status:'SEM_ESTADO'});
              if (s.status === 'PRONTO') {
                var texto = JSON.stringify(s);
                window.__pemato109hTmp = null;
                return texto;
              }
              return JSON.stringify({status:s.status});
            })();
        """.trimIndent()
        webView.evaluateJavascript(script) { retorno ->
            if (!prontoParaAutenticacao109H(rodada)) return@evaluateJavascript
            val j = resultadoWeb109H(retorno) ?: run {
                diagnosticoSeguro109HD("RESPOSTA_WEB_INVALIDA")
                return@evaluateJavascript
            }
            when (j.optString("status")) {
                "PENDENTE" -> Handler(Looper.getMainLooper()).postDelayed({
                    lerTokenPrincipal109H(rodada, tentativas + 1)
                }, 350)
                "PRONTO" -> {
                    val uidPagina = j.optString("uid")
                    val token = j.optString("token")
                    if (uidPagina.isBlank() || uidPagina.length > 128 ||
                        token.length !in 100..8192) {
                        diagnosticoSeguro109HD("TOKEN_OU_UID_INVALIDO")
                        return@evaluateJavascript
                    }
                    Thread({
                        val validacao = ConexaoFirebaseBillingTeste109B.validar(token)
                        runOnUiThread retornoWorker109H@ {
                            if (!prontoParaAutenticacao109H(rodada)) return@retornoWorker109H
                            val hashEsperado = IdentificadorContaBilling
                                .aPartirDeUidFirebase(uidPagina)
                            if (validacao.identificadorValidado != hashEsperado) {
                                identificadorFirebaseBillingTeste = null
                                val estado = when (validacao.codigo) {
                                    "WORKER_HTTP_401" -> "WORKER_401"
                                    "WORKER_HTTP_403" -> "WORKER_403"
                                    "FALHA_DE_REDE_OU_RESPOSTA" -> "WORKER_SEM_RESPOSTA"
                                    "VALIDO" -> "CONTA_DIVERGENTE"
                                    else -> "VALIDACAO_NAO_CONCLUIDA"
                                }
                                diagnosticoSeguro109HD(estado)
                                return@retornoWorker109H
                            }
                            // Ultimo teste de corrida: o Firebase Web ainda deve ter
                            // exatamente o mesmo uid do token confirmado pelo Worker.
                            webView.evaluateJavascript("""
                                (function() {
                                  if (typeof auth === 'undefined' || !auth || !auth.currentUser)
                                    return '';
                                  return auth.currentUser.uid;
                                })();
                            """.trimIndent()) { atual ->
                                if (!prontoParaAutenticacao109H(rodada)) return@evaluateJavascript
                                val uidAtual = try {
                                    org.json.JSONTokener(atual ?: "").nextValue() as? String
                                } catch (_: Exception) { null }
                                if (uidAtual != uidPagina) {
                                    diagnosticoSeguro109HD("SESSAO_MUDOU")
                                    return@evaluateJavascript
                                }
                                identificadorFirebaseBillingTeste = hashEsperado
                                if (ultimoIdentificadorValidadoTeste != hashEsperado) {
                                    ultimoIdentificadorValidadoTeste = hashEsperado
                                    // O metodo so declara verificacao local; ainda nao
                                    // concede assinatura nem autoriza compra.
                                    catalogoGooglePlay.consultar { catalogo ->
                                        if (!prontoParaAutenticacao109H(rodada) ||
                                            identificadorFirebaseBillingTeste != hashEsperado) {
                                            return@consultar
                                        }
                                        val texto = if (
                                            catalogo.optString("status") == "CATALOGO_OK" &&
                                            catalogo.optBoolean("ofertaTeste20DiasDisponivelNoPlay") &&
                                            catalogo.optString("modo") == "SOMENTE_LEITURA" &&
                                            catalogo.optBoolean("podeComprar") == false
                                        ) {
                                            "109H: Firebase e oferta de 20 dias conferidos. Sem compra."
                                        } else {
                                            "109H: Firebase confirmado; verificar catalogo Play. Sem compra."
                                        }
                                        if (ultimoStatusDiagnostico109HD != texto) {
                                            ultimoStatusDiagnostico109HD = texto
                                            val caixa = android.app.AlertDialog.Builder(this@MainActivity)
                                                .setTitle("Radian â€” teste 109L")
                                                .setMessage(texto)
                                            if (texto == "109H: Firebase e oferta de 20 dias conferidos. Sem compra.") {
                                                caixa.setPositiveButton("Comprar teste 20 dias") { _, _ ->
                                                    iniciarCompraTeste109L(rodada, hashEsperado)
                                                }.setNegativeButton("Agora nao", null)
                                                    .setNeutralButton("Conferir Worker 109K") { _, _ ->
                                                        conferirWorkerDeTeste109K(rodada, hashEsperado)
                                                    }
                                            } else {
                                                caixa.setPositiveButton("OK", null)
                                            }
                                            caixa.show()
                                        }
                                    }
                                }
                            }
                        }
                    }, "PEM-109H-Worker-SemCompra").start()
                }
                "ERRO_TOKEN" -> diagnosticoSeguro109HD("FIREBASE_TOKEN_ERRO")
                "CONTA_ALTERADA" -> diagnosticoSeguro109HD("CONTA_ALTERADA")
                "SEM_ESTADO" -> diagnosticoSeguro109HD("ESTADO_WEB_AUSENTE")
                else -> diagnosticoSeguro109HD("WEB_STATUS_INESPERADO")
            }
        }
    }

    /*
     * Ponte JavaScript -> Android.
     * No site, pode chamar:
     * Android.falar("35")
     */
    inner class AndroidBridge {

        /**
         * ETAPA 109H: ponte SOMENTE de sinalizacao (LOGIN / LOGOUT).
         * Nao aceita JWT, UID, comprovante, token de compra ou ordem de compra.
         * Um iframe pode enviar um sinal, mas a identidade e obtida somente
         * no documento principal, via evaluateJavascript nativo.
         */
        @JavascriptInterface
        fun confirmarFirebaseParaBillingTeste(sinal: String?) {
            if (BuildConfig.RADIAN_TESTE) return
            runOnUiThread {
                if (!modoTesteBilling109B() || !paginaPrincipalConfiavel()) return@runOnUiThread
                if (sinal != "LOGIN" && sinal != "LOGOUT") return@runOnUiThread
                val rodada = ++rodadaFirebaseBillingTeste
                identificadorFirebaseBillingTeste = null
                ultimoIdentificadorValidadoTeste = null
                ultimoStatusDiagnostico109HD = null
                if (sinal == "LOGIN") {
                    sinalLoginRecebido109HD = true
                    buscarTokenPrincipal109H(rodada)
                }
            }
        }


        /** Consulta somente o produto no Google Play; NÃƒO inicia compras nem ativa planos.
         * A pÃ¡gina principal recebe dados pÃºblicos do catÃ¡logo, nunca tokens ou secrets.
         */
        @JavascriptInterface
        fun consultarPlanoGooglePlay() {
            if (BuildConfig.RADIAN_TESTE) return
            runOnUiThread {
                if (!paginaPrincipalConfiavel()) return@runOnUiThread
                catalogoGooglePlay.consultar { resposta ->
                    if (paginaPrincipalConfiavel()) {
                        webView.evaluateJavascript(
                            "window.PEMATO_BILLING_TESTE?.receberPlano(${resposta})",
                            null
                        )
                    }
                    // O botÃ£o de teste no site pode usar PEMATO_BILLING_TESTE.receberPlano.
                }
            }
        }

        /** Fase 1: vincular o provedor Google AO MESMO UID jÃ¡ autenticado no site.
         *  Nunca faz signInWithCredential nativo nem cria outro usuÃ¡rio Firebase.
         */
        @JavascriptInterface
        fun vincularContaGoogle() {
            if (BuildConfig.RADIAN_TESTE) return
            runOnUiThread { selecionarGoogleParaVinculo() }
        }

        /** Somente no TESTE22: autenticaÃ§Ã£o de identidade Google JÃ vinculada.
         *  O site confere o identificador Google salvo apÃ³s vinculaÃ§Ã£o antes
         *  de usar Firebase signInWithCredential. NÃ£o habilitar para produÃ§Ã£o
         *  antes da validaÃ§Ã£o de vinculaÃ§Ã£o no backend.
         */
        // Diagnóstico Google: somente DEBUG.
        // Não autentica nem envia tokens.
        @JavascriptInterface
        fun selecionarGoogleDiagnostico111Z27() {
            if (BuildConfig.RADIAN_TESTE) return
            if ((applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return
            runOnUiThread { selecionarGoogleDiagnostico111Z20() }
        }
        @JavascriptInterface
        fun entrarContaGoogleV81() {
            runOnUiThread { selecionarGoogleParaVinculo(modoLogin = true) }
        }

        /** Identificador do aparelho (SHA-256 do ANDROID_ID): sobrevive a "limpar dados" e a reinstalar; só muda com reset de fábrica. Ligado ao teste grátis no servidor. */
        @JavascriptInterface
        fun idDispositivoRadian(): String {
            return try {
                val bruto = android.provider.Settings.Secure.getString(contentResolver, android.provider.Settings.Secure.ANDROID_ID).orEmpty()
                if (bruto.isBlank()) "" else java.security.MessageDigest.getInstance("SHA-256")
                    .digest(("radian:" + bruto).toByteArray()).joinToString("") { "%02x".format(it) }
            } catch (_: Exception) { "" }
        }

        /** Play Integrity: prova ao servidor que o app é o original da Play e roda em aparelho genuíno. Resposta em window.PEMATO_INTEGRIDADE.resultado({token}|{erro}). */
        @JavascriptInterface
        fun obterIntegridadeRadian(nonce: String?) {
            runOnUiThread {
                if (!paginaPrincipalConfiavel()) return@runOnUiThread
                fun devolver(corpo: JSONObject) { if (paginaPrincipalConfiavel()) webView.evaluateJavascript("window.PEMATO_INTEGRIDADE?.resultado($corpo)", null) }
                try {
                    val pedido = com.google.android.play.core.integrity.IntegrityTokenRequest.builder().setNonce(nonce.orEmpty()).build()
                    com.google.android.play.core.integrity.IntegrityManagerFactory.create(applicationContext)
                        .requestIntegrityToken(pedido)
                        .addOnSuccessListener { devolver(JSONObject().put("token", it.token())) }
                        .addOnFailureListener { devolver(JSONObject().put("erro", it.javaClass.simpleName)) }
                } catch (e: Exception) { devolver(JSONObject().put("erro", e.javaClass.simpleName)) }
            }
        }

        /** Abre a assinatura do Google Play. O resultado volta em window.PEMATO_ASSINATURA.resultado({...}). */
        @JavascriptInterface
        fun assinarRadian(contaOfuscada: String?) {
            runOnUiThread {
                if (!paginaPrincipalConfiavel()) return@runOnUiThread
                assinaturaPlay.comprar(contaOfuscada.orEmpty()) { r ->
                    if (paginaPrincipalConfiavel()) webView.evaluateJavascript("window.PEMATO_ASSINATURA?.resultado($r)", null)
                }
            }
        }

        /** Já tem assinatura neste Google Play? Devolve o token para o servidor conferir (nunca libera sozinho). */
        @JavascriptInterface
        fun restaurarAssinaturaRadian() {
            runOnUiThread {
                if (!paginaPrincipalConfiavel()) return@runOnUiThread
                assinaturaPlay.restaurar { r ->
                    if (paginaPrincipalConfiavel()) webView.evaluateJavascript("window.PEMATO_ASSINATURA?.resultado($r)", null)
                }
            }
        }

        @JavascriptInterface
        fun falar(texto: String?) {
            val frase = texto?.trim().orEmpty()
            if (frase.isBlank()) return

            runOnUiThread {
                falarNativamente(frase)
            }
        }

        /** Lista as vozes em português do aparelho, com nome fácil (Feminina 1, Masculina 1...). */
        @JavascriptInterface
        fun listarVozesRadian(): String {
            val arr = JSONArray()
            var f = 0; var m = 0; var o = 0
            val lista = vozesParaEscolher()
            val salva = preferenciaVoz.getString("nome", null)
            val atual = (lista.firstOrNull { it.first == salva } ?: lista.firstOrNull())?.first
            for ((n, v) in lista) {
                val rotulo = when {
                    n.contains("-afs-") || n.contains("-pte-") || n.contains("female", true) || n.contains("SMTf", true) -> "Feminina " + (++f)
                    n.contains("-ptd-") || n.contains("-male", true) || n.contains("SMTm", true) -> "Masculina " + (++m)
                    else -> "Voz " + (++o)
                }
                arr.put(JSONObject().put("n", n).put("r", rotulo).put("a", n == atual).put("p", vozPrincipal?.name == n))
            }
            return arr.toString()
        }

        @JavascriptInterface
        fun escolherVozRadian(nome: String?, velocidade: Double, tom: Double) {
            runOnUiThread {
                try {
                    val v = velocidade.toFloat().coerceIn(0.6f, 1.6f)
                    val t = tom.toFloat().coerceIn(0.6f, 1.4f)
                    preferenciaVoz.edit().putString("nome", nome).putFloat("velocidade", v).putFloat("tom", t).apply()
                    aplicarPreferenciaDeVoz()
                    falarNativamente("Parada 12. Atenção.")
                } catch (_: Exception) {
                }
            }
        }

        /** Abre os ajustes de voz do Android, onde a pessoa instala mais vozes em português. */
        @JavascriptInterface
        fun abrirAjustesDeVozRadian() {
            runOnUiThread {
                try { startActivity(android.content.Intent("com.android.settings.TTS_SETTINGS").addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) }
                catch (_: Exception) { try { startActivity(android.content.Intent(android.provider.Settings.ACTION_SETTINGS).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) {} }
            }
        }

        @JavascriptInterface
        fun testarVoz() {
            runOnUiThread {
                falarNativamente(
                    "Radian. Teste de voz funcionando."
                )
            }
        }

        @JavascriptInterface
        fun pararVoz() {
            runOnUiThread {
                try {
                    textToSpeech?.stop()
                    ttsExtra?.stop()
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun versaoDoApp(): String = BuildConfig.VERSION_NAME

        /** "Sair" confirmado pela pessoa no botão Voltar. A rota já está guardada. */
        @JavascriptInterface
        fun fecharRadian() { runOnUiThread { if (paginaPrincipalConfiavel()) finish() } }

        @JavascriptInterface
        fun vozDisponivel(): Boolean {
            return ttsPronto
        }

        @JavascriptInterface
        fun localizacaoDisponivel(): Boolean {
            return temPermissaoLocalizacao() && servicoLocalizacaoAtivo()
        }

        @JavascriptInterface
        fun abrirConfiguracoesLocalizacao() {
            runOnUiThread {
                try {
                    startActivity(
                        Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:$packageName")
                        )
                    )
                } catch (_: Exception) {
                }
            }
        }


        /** GPS nativo em segundo plano (serviço em primeiro plano). Retorna false se falta permissão de localização. */
        @JavascriptInterface
        fun iniciarGpsNativo(titulo: String?, intervaloMs: Int): Boolean {
            // A versão da loja (bipagem) não usa GPS em segundo plano: o serviço só existe nos APKs de teste (src/debug).
            if (!BuildConfig.DEBUG) return false
            if (androidx.core.content.ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) return false
            val i = Intent(this@MainActivity, NavegacaoService::class.java).putExtra("titulo", titulo ?: "Radian — navegando").putExtra("intervaloMs", intervaloMs.toLong().coerceIn(500L, 15000L))
            androidx.core.content.ContextCompat.startForegroundService(this@MainActivity, i)
            return true
        }

        @JavascriptInterface
        fun pararGpsNativo() {
            if (BuildConfig.DEBUG) startService(Intent(this@MainActivity, NavegacaoService::class.java).setAction(NavegacaoService.ACAO_PARAR)) // só os APKs de teste têm o serviço
        }

        @JavascriptInterface
        fun gpsNativoAtivo(): Boolean = NavegacaoService.ativo

        /**
         * Guia nativo: JSON {"pts":[lat,lon,...],"manobras":[{"idx":N,"frase":"..."}],"paradas":[{"id":"..","lat":..,"lon":..}]}.
         * Exige o GPS nativo ligado. Substitui qualquer guia anterior (rota recalculada). Retorna false se inválido.
         */
        @JavascriptInterface
        fun navNativoVoz(ligada: Boolean) { NavegacaoService.vozLigada = ligada }

        @JavascriptInterface
        fun navNativoIniciar(json: String?): Boolean {
            return try {
                val o = org.json.JSONObject(json ?: return false)
                val a = o.getJSONArray("pts"); if (a.length() < 4) return false
                val pts = DoubleArray(a.length()) { a.getDouble(it) }
                val m = o.optJSONArray("manobras"); val ms = ArrayList<GuiaNativo.Manobra>()
                if (m != null) for (i in 0 until m.length()) { val x = m.getJSONObject(i); ms.add(GuiaNativo.Manobra(x.getInt("idx"), x.getString("frase"))) }
                val p = o.optJSONArray("paradas"); val ps = ArrayList<GuiaNativo.ParadaGuia>()
                if (p != null) for (i in 0 until p.length()) { val x = p.getJSONObject(i); ps.add(GuiaNativo.ParadaGuia(x.getString("id"), x.getDouble("lat"), x.getDouble("lon"))) }
                NavegacaoService.eventos.clear(); NavegacaoService.guia = GuiaNativo(pts, ms, ps); true
            } catch (_: Exception) { false }
        }

        @JavascriptInterface
        fun navNativoParar() { NavegacaoService.guia = null }

        /** Esvazia e devolve a fila de eventos (array JSON) — usado ao voltar do segundo plano. */
        @JavascriptInterface
        fun navNativoEventos(): String { val s = StringBuilder("["); var p = true; while (true) { val e = NavegacaoService.eventos.poll() ?: break; if (!p) s.append(','); s.append(e); p = false }; return s.append(']').toString() }

        @JavascriptInterface
        fun navNativoEstado(): String = "{\"ativo\":" + (NavegacaoService.guia != null) + ",\"progressoM\":" + NavegacaoService.ultimoProgressoM + ",\"distRotaM\":" + NavegacaoService.ultimoDistRotaM + "}"

        // ---- Geocoder nativo (experimental; o JS continua sendo a referência e o plano B) ----
        @JavascriptInterface fun geoNativoDisponivel(): Boolean = true
        /** Já existe o pacote com esta assinatura (versão+bytes)? Se sim, abre mapeado e devolve true sem o JS reenviar nada. */
        @JavascriptInterface fun geoNativoPronto(id: String?, assinatura: String?): Boolean = try { geoNativo.pronto(id ?: "", assinatura ?: "") } catch (e: Throwable) { false }
        @JavascriptInterface fun geoNativoGravar(id: String?, offset: Double, b64: String?): Boolean = try { geoNativo.gravar(id ?: "", offset.toLong(), android.util.Base64.decode(b64 ?: "", android.util.Base64.NO_WRAP)) } catch (e: Throwable) { false }
        @JavascriptInterface fun geoNativoFechar(id: String?, assinatura: String?, bytes: Double): Boolean = try { geoNativo.fechar(id ?: "", assinatura ?: "", bytes.toLong()) } catch (e: Throwable) { false }
        @JavascriptInterface fun geoNativoGeocodificar(linha: String?, opcJson: String?): String? = try { geoNativo.geocodificar(linha ?: "", opcJson) } catch (e: Throwable) { null }
        @JavascriptInterface fun geoNativoInfo(): String = geoNativo.info()
        @JavascriptInterface fun geoNativoDesligar() { geoNativo.desligar() }
        /** Diagnóstico: roda o sequenciador Kotlin sobre a matriz (Float64 LE em base64) enviada pelo JS. Não afeta as rotas. */
        @JavascriptInterface fun sequenciadorBenchmark(matrizB64: String?, n: Int, ilsMs: Int, sementes: Int): String = try {
            val bb = java.nio.ByteBuffer.wrap(android.util.Base64.decode(matrizB64 ?: "", android.util.Base64.DEFAULT)).order(java.nio.ByteOrder.LITTLE_ENDIAN)
            val c = DoubleArray(n * n) { bb.getDouble(it * 8) }
            val ls = com.pacoteemato.app.engine.OtimizadorMatriz.otimizar(c, n, true, com.pacoteemato.app.engine.OtimizadorMatriz.Opc(limiteMs = 120000))
            val rs = (0 until sementes).joinToString(",") { s -> val r = com.pacoteemato.app.engine.OtimizadorMatriz.otimizar(c, n, true, com.pacoteemato.app.engine.OtimizadorMatriz.Opc(limiteMs = ilsMs.toLong(), ilsMs = ilsMs.toLong(), semente = s)); "{\"custo\":${r.custo},\"iter\":${r.iter}}" }
            "{\"buscaMs\":${ls.ms},\"r\":[$rs]}"
        } catch (e: Throwable) { "{\"erro\":\"${e.message}\"}" }

        /** Abre o leitor nativo contínuo (CameraX + ZXing). */
        @JavascriptInterface
        fun abrirScannerNativo(multiplo: Boolean) { runOnUiThread { startActivity(Intent(this@MainActivity, ScannerActivity::class.java).putExtra("multiplo", multiplo)) } }

        @JavascriptInterface
        fun fecharScannerNativo() { runOnUiThread { ScannerActivity.instancia?.finish() } }

        @JavascriptInterface
        fun scannerResultado(tipo: String?) { runOnUiThread { ScannerActivity.instancia?.resultado(tipo ?: "ok") } }

        @JavascriptInterface
        fun scannerMostrar(titulo: String?, detalhe: String?, tipo: String?) { runOnUiThread { ScannerActivity.instancia?.mostrar(titulo ?: "", detalhe ?: "", tipo ?: "ok") } }

        @JavascriptInterface
        fun scannerEstado(lidos: Int, total: Int, som: Boolean, voz: Boolean) { runOnUiThread { ScannerActivity.instancia?.estado(lidos, total, som, voz) } }

        /** Diagnostico (APK experimental): memoria total do processo (PSS, MB) e modelo do aparelho. Nenhum dado pessoal. */
        @JavascriptInterface
        fun memoriaNativaMB(): Double {
            return try { val mi = android.os.Debug.MemoryInfo(); android.os.Debug.getMemoryInfo(mi); mi.totalPss / 1024.0 } catch (e: Exception) { -1.0 }
        }

        @JavascriptInterface
        fun aparelhoInfo(): String = "${Build.MANUFACTURER} ${Build.MODEL} / Android ${Build.VERSION.RELEASE}"

        /** Abre a folha de compartilhamento do Android com o texto do relatorio (o usuario escolhe para onde enviar). */
        @JavascriptInterface
        fun compartilharTexto(titulo: String, texto: String) {
            runOnUiThread {
                try {
                    val i = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_SUBJECT, titulo); putExtra(Intent.EXTRA_TEXT, texto) }
                    startActivity(Intent.createChooser(i, titulo))
                } catch (e: Exception) { }
            }
        }

        @JavascriptInterface
        fun scannerNativoDisponivel(): Boolean = true

        /** Recebe apenas metadados da rota jÃ¡ salva, nunca endereÃ§os/pacotes. */
        @JavascriptInterface
        fun atualizarRotaPendente(ativa: Boolean, nome: String?, pendentes: Int) {
            runOnUiThread {
                val valido = ativa && pendentes > 0
                preferenciaRota.edit()
                    .putBoolean("pendente", valido)
                    .putString("nome", if (valido) nome.orEmpty().take(65) else "")
                    .putInt("quantidade", if (valido) pendentes.coerceAtMost(9999) else 0)
                    .apply()
                if (!valido) {
                    cancelarAvisoRota()
                } else {
                    pedirNotificacoesSePrecisar()
                }
            }
        }

        /** O site solicita o envio depois de autenticar e carregar os mÃ³dulos. */
        @JavascriptInterface
        fun solicitarArquivoCompartilhado() {
            runOnUiThread { entregarArquivoExternoSePossivel() }
        }

        /** SÃ³ libera a URI recebida quando o fluxo web assumiu o arquivo. */
        @JavascriptInterface
        fun confirmarArquivoCompartilhado(token: String?) {
            runOnUiThread {
                if (!token.isNullOrBlank() && token == tokenArquivoEmEntrega) {
                    documentoExterno = null
                    tokenArquivoEmEntrega = null
                }
            }
        }

        @JavascriptInterface
        fun salvarPdfBase64(nome: String?, base64: String?) {
            val conteudo = base64?.trim().orEmpty()
            if (conteudo.isBlank()) return

            try {
                val bytes = Base64.decode(conteudo, Base64.DEFAULT)
                val nomeSeguro = nome
                    ?.replace(Regex("""[\\/:*?"<>|]+"""), "-")
                    ?.trim()
                    ?.take(100)
                    ?.takeIf { it.isNotBlank() }
                    ?: "Radian - Rota.pdf"

                runOnUiThread {
                    pendingPdfBytes = bytes
                    pendingPdfName = if (nomeSeguro.endsWith(".pdf", ignoreCase = true)) nomeSeguro else "$nomeSeguro.pdf"
                    pdfSaveLauncher.launch(pendingPdfName)
                }
            } catch (_: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "NÃ£o foi possÃ­vel preparar o PDF.", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    /*
     * Seletor de arquivos usado pelo input file do site.
     */
    private val fileChooserLauncher =
        registerForActivityResult(
            ActivityResultContracts.StartActivityForResult()
        ) { result ->

            val arquivos =
                if (result.resultCode == Activity.RESULT_OK) {
                    WebChromeClient.FileChooserParams.parseResult(
                        result.resultCode,
                        result.data
                    )
                } else {
                    null
                }

            filePathCallback?.onReceiveValue(arquivos)
            filePathCallback = null
        }

    /*
     * ExportaÃ§Ã£o de PDF sem permissÃ£o de armazenamento.
     * O Android abre o seletor nativo para o usuÃ¡rio escolher onde salvar.
     */
    private val pdfSaveLauncher =
        registerForActivityResult(
            ActivityResultContracts.CreateDocument("application/pdf")
        ) { uri ->
            val bytes = pendingPdfBytes
            try {
                if (uri != null && bytes != null) {
                    contentResolver.openOutputStream(uri)?.use { output ->
                        output.write(bytes)
                        output.flush()
                    } ?: throw IllegalStateException("NÃ£o foi possÃ­vel abrir o arquivo de destino.")
                    Toast.makeText(this, "PDF salvo com sucesso.", Toast.LENGTH_SHORT).show()
                }
            } catch (_: Exception) {
                Toast.makeText(this, "NÃ£o foi possÃ­vel salvar o PDF.", Toast.LENGTH_LONG).show()
            } finally {
                pendingPdfBytes = null
            }
        }

    /*
     * PermissÃµes de localizaÃ§Ã£o do Android.
     * Aceita localizaÃ§Ã£o precisa ou aproximada.
     */
    private val locationPermissionLauncher =
        registerForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) { result ->

            val precisa =
                result[Manifest.permission.ACCESS_FINE_LOCATION] == true

            val aproximada =
                result[Manifest.permission.ACCESS_COARSE_LOCATION] == true

            if (precisa || aproximada || temPermissaoLocalizacao()) {

                if (servicoLocalizacaoAtivo()) {
                    concluirPedidoGeolocalizacao(true)
                } else {
                    abrirConfiguracoesDoGps()
                }

            } else {
                concluirPedidoGeolocalizacao(false)
            }
        }

    /*
     * Quando o GPS/LocalizaÃ§Ã£o do aparelho estiver desligado,
     * abre a tela oficial do Android para a pessoa ativar.
     */
    private val locationSettingsLauncher =
        registerForActivityResult(
            ActivityResultContracts.StartActivityForResult()
        ) {
            concluirPedidoGeolocalizacao(
                temPermissaoLocalizacao() && servicoLocalizacaoAtivo()
            )
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        instancia = this

        installSplashScreen()
        super.onCreate(savedInstanceState)

        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)

        ativarTelaCheia()

        /*
         * Inicia o TextToSpeech NATIVO do Android.
         */
        textToSpeech =
            TextToSpeech(
                applicationContext,
                this
            )

        configurarWebView()
        configurarBotaoVoltar()
        receberIntentInicial(intent)

        if (savedInstanceState == null) {
            webView.loadUrl(appUrl)
        } else {
            // Se o Android recriou a tela antes de a página carregar, não há nada guardado: sem isto o app ficava branco para sempre.
            val restaurada = webView.restoreState(savedInstanceState)
            if (restaurada == null || restaurada.size == 0) webView.loadUrl(appUrl)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        receberIntentInicial(intent)
        if (telaInicialCarregada) {
            entregarArquivoExternoSePossivel()
            abrirRotaDaNotificacaoSePossivel()
        }
    }

    override fun onStart() {
        super.onStart()
        cancelarAvisoRota()
    }

    override fun onStop() {
        if (!isChangingConfigurations && !isFinishing && preferenciaRota.getBoolean("pendente", false)) {
            programarAvisoRota()
        }
        super.onStop()
    }

    /*
     * ==========================================================
     * TEXT TO SPEECH
     * ==========================================================
     */
    /** Vozes a mais: o motor do Google, quando o aparelho tem e ele não é o padrão. A voz principal continua vindo do motor padrão. */
    private var ttsExtra: TextToSpeech? = null
    @Volatile private var ttsExtraPronto = false
    private val motorGoogle = "com.google.android.tts"
    private val marcaExtra = "google:"

    private fun iniciarVozesExtras() {
        if (ttsExtra != null || isFinishing || isDestroyed) return
        try {
            if (textToSpeech?.defaultEngine == motorGoogle || !packageManager.getApplicationInfo(motorGoogle, 0).enabled) return
            ttsExtra = TextToSpeech(applicationContext, { status -> runOnUiThread {
                val extra = ttsExtra
                if (status == TextToSpeech.SUCCESS && extra != null) try {
                    if (extra.setLanguage(Locale("pt", "BR")) >= TextToSpeech.LANG_AVAILABLE) {
                        extra.setAudioAttributes(atributosDeVoz())
                        extra.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                            override fun onStart(utteranceId: String?) {}
                            override fun onDone(utteranceId: String?) {}
                            @Deprecated("Deprecated in Java")
                            override fun onError(utteranceId: String?) { repetirComVozPrincipal(utteranceId) }
                            override fun onError(utteranceId: String?, errorCode: Int) { repetirComVozPrincipal(utteranceId) }
                        })
                        ttsExtraPronto = true
                        aplicarPreferenciaDeVoz()
                    }
                } catch (_: Exception) {
                }
            } }, motorGoogle)
        } catch (_: Exception) {
        }
    }

    private fun atributosDeVoz() = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()

    override fun onInit(status: Int) {

        if (status != TextToSpeech.SUCCESS) {

            ttsPronto = false

            runOnUiThread {
                Toast.makeText(
                    this,
                    "Falha ao iniciar a voz do Android.",
                    Toast.LENGTH_LONG
                ).show()
            }

            return
        }

        val tts = textToSpeech ?: return

        var resultado =
            tts.setLanguage(
                Locale("pt", "BR")
            )

        /*
         * Fallback para portuguÃªs genÃ©rico.
         */
        if (
            resultado == TextToSpeech.LANG_MISSING_DATA ||
            resultado == TextToSpeech.LANG_NOT_SUPPORTED
        ) {
            resultado =
                tts.setLanguage(
                    Locale("pt")
                )
        }

        ttsPronto =
            resultado != TextToSpeech.LANG_MISSING_DATA &&
                    resultado != TextToSpeech.LANG_NOT_SUPPORTED

        if (!ttsPronto) {

            runOnUiThread {
                Toast.makeText(
                    this,
                    "O Android nÃ£o possui voz em portuguÃªs configurada.",
                    Toast.LENGTH_LONG
                ).show()
            }

            return
        }

        tts.setAudioAttributes(atributosDeVoz())

        // Só para o teste no emulador (desligado no celular): registra cada pedaço que a voz realmente falou.
        if (android.util.Log.isLoggable("RADIAN_VOZ", android.util.Log.DEBUG)) tts.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
            override fun onStart(id: String?) { android.util.Log.d("RADIAN_VOZ", "comecou " + id) }
            override fun onDone(id: String?) { android.util.Log.d("RADIAN_VOZ", "terminou " + id) }
            @Deprecated("Deprecated in Java")
            override fun onError(id: String?) { android.util.Log.d("RADIAN_VOZ", "erro " + id) }
            override fun onStop(id: String?, cortada: Boolean) { android.util.Log.d("RADIAN_VOZ", "cortada " + id) }
            override fun onRangeStart(id: String?, inicio: Int, fim: Int, quadro: Int) { android.util.Log.d("RADIAN_VOZ", "pedaco " + inicio + "-" + fim + " " + id) }
        })

        tts.setSpeechRate(1.0f)
        tts.setPitch(1.0f)

        // Voz feminina (a mesma do Google Maps/Waze): no motor do Google "afs" e "pte" são de mulher; só a "ptd" é de homem.
        try {
            val todas = tts.voices?.filter { vozDoBrasil(it) && (it.locale.language == "pt" || it.locale.language == "por") } ?: emptyList()
            val locais = todas.filter { !it.isNetworkConnectionRequired }
            val escolhida = (locais + todas).firstOrNull { it.name.contains("-afs-") }
                ?: (locais + todas).firstOrNull { it.name.contains("-pta-") }
                ?: (locais + todas).firstOrNull { !it.name.contains("-ptd-") }
            if (escolhida != null) tts.voice = escolhida
        } catch (_: Exception) {
        }
        vozPrincipal = try { tts.voice } catch (_: Exception) { null }
        aplicarPreferenciaDeVoz()
        iniciarVozesExtras()

        /*
         * Fala que chegou antes de o motor terminar de iniciar.
         */
        falaPendente?.let { frase ->

            falaPendente = null

            webView.postDelayed(
                {
                    falarNativamente(frase)
                },
                500
            )
        }
    }

    /** Voz e velocidade escolhidas pela pessoa nas Configurações (ficam salvas no aparelho). */
    private val preferenciaVoz by lazy { getSharedPreferences("radian_voz", Context.MODE_PRIVATE) }

    /** "pt-br-x-afs-local" e "pt-br-x-afs-network" são a mesma pessoa falando. */
    private fun vozBase(nome: String) = nome.lowercase(Locale.ROOT).removeSuffix("-local").removeSuffix("-network")

    /** A voz que o app sempre usou; é a primeira da lista e a que vale para quem nunca escolheu outra. */
    private var vozPrincipal: android.speech.tts.Voice? = null

    /** Só voz do Brasil: alguns motores escrevem o país como "BR", outros como "BRA". */
    private fun vozDoBrasil(v: android.speech.tts.Voice): Boolean {
        val pais = v.locale.country.uppercase(Locale.ROOT)
        return pais == "BR" || pais == "BRA" || (pais.isEmpty() && Regex("(pt|por)[-_]br", RegexOption.IGNORE_CASE).containsMatchIn(v.name))
    }

    /** Vozes brasileiras que já funcionam neste aparelho, sem baixar nada e sem internet; uma por pessoa. */
    private fun vozesPortugues(tts: TextToSpeech): List<android.speech.tts.Voice> = try {
        val prontas = (tts.voices ?: emptySet()).filter {
            (it.locale.language == "pt" || it.locale.language == "por") && vozDoBrasil(it) && !it.isNetworkConnectionRequired &&
                it.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) != true
        }.sortedBy { it.name }.distinctBy { vozBase(it.name) }
        // "pt-BR-language" é só um atalho para uma das outras vozes
        prontas.filter { !it.name.endsWith("-language", true) }.ifEmpty { prontas }
            .sortedBy { it.name }
    } catch (_: Exception) { emptyList() }

    /** Voz principal primeiro, depois as outras do aparelho e as do motor do Google (nome com "google:"). */
    private fun vozesParaEscolher(): List<Pair<String, android.speech.tts.Voice>> {
        val tts = textToSpeech ?: return emptyList()
        if (!ttsPronto) return emptyList()
        val principal = vozPrincipal
        val lista = ArrayList<Pair<String, android.speech.tts.Voice>>()
        if (principal != null) lista.add(principal.name to principal)
        vozesPortugues(tts).filter { principal == null || vozBase(it.name) != vozBase(principal.name) }.forEach { lista.add(it.name to it) }
        val extra = ttsExtra
        if (extra != null && ttsExtraPronto) vozesPortugues(extra).forEach { lista.add((marcaExtra + it.name) to it) }
        return lista
    }

    /** A última frase dita por uma voz do motor do Google, para repetir se ela falhar. */
    @Volatile private var ultimaFala: Pair<String, String>? = null

    private fun repetirComVozPrincipal(id: String?) {
        val fala = ultimaFala ?: return
        if (fala.first != id) return
        ultimaFala = null
        runOnUiThread {
            try { textToSpeech?.speak(fala.second, TextToSpeech.QUEUE_FLUSH, null, "pacote_emato_principal") } catch (_: Exception) {}
        }
    }

    private fun aplicarPreferenciaDeVoz() {
        var nome = preferenciaVoz.getString("nome", null)
        // quem tinha escolhido uma voz de Portugal volta para a voz principal
        val salva = nome
        if (salva != null) try {
            val doExtra = salva.startsWith(marcaExtra)
            val voz = (if (doExtra) ttsExtra else textToSpeech)?.voices?.firstOrNull { it.name == salva.removePrefix(marcaExtra) }
            if (voz != null && !vozDoBrasil(voz)) { preferenciaVoz.edit().remove("nome").apply(); nome = null }
        } catch (_: Exception) {
        }
        // a voz principal do aparelho não é brasileira, mas o motor do Google tem uma que é: usa essa
        val principal = vozPrincipal
        if (nome == null && ttsExtraPronto && principal != null && !vozDoBrasil(principal)) {
            nome = vozesParaEscolher().firstOrNull { it.first.startsWith(marcaExtra) }?.first
            if (nome != null) preferenciaVoz.edit().putString("nome", nome).apply()
        }
        for (tts in listOfNotNull(textToSpeech, ttsExtra.takeIf { ttsExtraPronto })) {
            try {
                val doExtra = tts === ttsExtra
                val escolhida = vozesParaEscolher().firstOrNull { it.first == nome && it.first.startsWith(marcaExtra) == doExtra }?.second
                    ?: if (doExtra) null else vozPrincipal
                if (escolhida != null) tts.voice = escolhida
                tts.setSpeechRate(preferenciaVoz.getFloat("velocidade", 1.0f))
                tts.setPitch(preferenciaVoz.getFloat("tom", 1.0f))
            } catch (_: Exception) {
            }
        }
    }

    private fun falarNativamente(texto: String) {

        val frase = texto.trim()

        if (frase.isBlank()) {
            return
        }

        // Silencia SOMENTE o aviso "Voz ativada".
        // Todo o restante do TTS (paradas, navegaÃ§Ã£o e testes) continua igual.
        val avisoNormalizado = frase.trim().trimEnd('.', '!', '?')
        if (avisoNormalizado.equals("Voz ativada", ignoreCase = true)) {
            return
        }

        val tts = textToSpeech

        if (!ttsPronto || tts == null) {
            falaPendente = frase
            return
        }

        try {

            val id = "pacote_emato_${System.nanoTime()}"
            if (android.util.Log.isLoggable("RADIAN_VOZ", android.util.Log.DEBUG)) android.util.Log.d("RADIAN_VOZ", "frase [" + frase + "] voz " + tts.voice?.name + " " + id)
            val extra = ttsExtra.takeIf { ttsExtraPronto && preferenciaVoz.getString("nome", null)?.startsWith(marcaExtra) == true }
            ultimaFala = if (extra != null) id to frase else null
            if (extra != null) {
                tts.stop()
                if (extra.speak(frase, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS) return
                ultimaFala = null
            } else if (ttsExtraPronto) ttsExtra?.stop()
            tts.speak(
                frase,
                TextToSpeech.QUEUE_FLUSH,
                null,
                id
            )

        } catch (e: Exception) {

            Toast.makeText(
                this,
                "Erro na voz: ${e.message ?: "desconhecido"}",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    /*
     * ==========================================================
     * WEBVIEW
     * ==========================================================
     */
    private fun configurarWebView() {

        /*
         * Cria a ponte "Android" para o JavaScript.
         */
        webView.addJavascriptInterface(
            AndroidBridge(),
            "Android"
        )

        webView.settings.apply {

            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            setGeolocationEnabled(BuildConfig.DEBUG) // a loja (release) não usa localização

            cacheMode =
                WebSettings.LOAD_DEFAULT

            allowFileAccess = true
            allowContentAccess = true

            mediaPlaybackRequiresUserGesture =
                false

            useWideViewPort = true
            loadWithOverviewMode = false

            builtInZoomControls = false
            displayZoomControls = false

            javaScriptCanOpenWindowsAutomatically =
                true
        }

        webView.settings.mixedContentMode = if (BuildConfig.DEBUG) WebSettings.MIXED_CONTENT_ALWAYS_ALLOW else WebSettings.MIXED_CONTENT_NEVER_ALLOW // SOMENTE teste: baixar pacotes do servidor HTTP da rede local
        webView.webViewClient =
            object : WebViewClient() {

                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): android.webkit.WebResourceResponse? {
                    val u = request?.url ?: return null
                    // ISOLAMENTO (variante de teste): nada vai para Firebase/Google APIs/Worker/Mercado Pago de PRODUÇÃO nem consome créditos do Geoapify.
                    val h = u.host?.lowercase().orEmpty()
                    if (h.endsWith(".googleapis.com") || h.endsWith("firebaseio.com") || h.endsWith("firebaseapp.com") || (h.endsWith("workers.dev") && h != "radian-pontos.joaovitor250p.workers.dev" && h != "radian-assinatura.joaovitor250p.workers.dev") || // exceção: Worker de pontos compartilhados (anônimo, só chave+coordenada)
                        
                        h.endsWith("mercadopago.com") || h.endsWith("mercadolibre.com") || h.endsWith("geoapify.com")) {
                        android.util.Log.i("RADIAN_ISOLAMENTO", "bloqueado: " + h)
                        return android.webkit.WebResourceResponse("text/plain", "utf-8", 403, "Bloqueado (Radian Teste isolado)", mapOf("Access-Control-Allow-Origin" to "*"), java.io.ByteArrayInputStream(ByteArray(0)))
                    }
                    return assetLoader.shouldInterceptRequest(u)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {

                    val uri =
                        request?.url
                            ?: return false

                    return tratarLink(uri)
                }

                @Suppress("DEPRECATION")
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    url: String?
                ): Boolean {

                    if (url.isNullOrBlank()) {
                        return false
                    }

                    return tratarLink(
                        Uri.parse(url)
                    )
                }

                override fun onPageFinished(
                    view: WebView?,
                    url: String?
                ) {

                    super.onPageFinished(
                        view,
                        url
                    )

                    val host =
                        try {
                            Uri.parse(url)
                                .host
                                ?.lowercase()
                        } catch (_: Exception) {
                            null
                        }

                    /*
                     * SÃ³ injeta a ponte no domÃ­nio oficial.
                     */
                    if (host == appHost) {

                        telaInicialCarregada = true
                        conectarSessaoFirebaseBillingTeste109B()

        // ETAPA 110Q: consulta somente de leitura.
        // Habilitada apenas por configuracao explicita do build.
        // Nao inicia compra, ACK ou liberacao de assinatura.
        if (!BuildConfig.RADIAN_TESTE && BuildConfig.BILLING_DIAGNOSTICO_INTERNO) {
            catalogoGooglePlay.consultar { resposta ->
                android.util.Log.i(
                    "PEMATO_110L",
                    "CATALOGO_STATUS=" + resposta.optString("status", "SEM_STATUS")
                )
            }
        }
                        instalarVozNativaNoSite()
                        entregarArquivoExternoSePossivel()
                        abrirRotaDaNotificacaoSePossivel()

                        // No Android Studio (build DEBUG) testa somente se o produto aparece.
                        // NÃ£o exibe cobranÃ§a; no release Ã© completamente silencioso.
                        if (!BuildConfig.RADIAN_TESTE && !consultaDebugBillingFeita &&
                            (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
                        ) {
                            consultaDebugBillingFeita = true
                            catalogoGooglePlay.consultar { resposta ->
                                val texto = when {
                                    resposta.optString("status") != "CATALOGO_OK" ->
                                        "Google Play: ${resposta.optString("status", "indisponÃ­vel")}"
                                    resposta.optBoolean("ofertaTeste20DiasDisponivelNoPlay") ->
                                        "Google Play: oferta gratuita de 20 dias disponivel para teste"
                                    resposta.optBoolean("planoMensalEncontrado") ->
                                        "Google Play: plano mensal encontrado; oferta de 20 dias nao retornada"
                                    else -> "Google Play: plano mensal nÃ£o encontrado"
                                }
                                Toast.makeText(this@MainActivity, texto, Toast.LENGTH_LONG).show()
                                // DEBUG APENAS. Diagnostico local visual; NAO inicia compras.
                                if (resposta.optString("status") == "CATALOGO_OK" &&
                                    !resposta.optBoolean("ofertaTeste20DiasDisponivelNoPlay") &&
                                    !isFinishing && !isDestroyed
                                ) {
                                    val total = resposta.optInt("numeroOfertas", 0)
                                    val ofertaAlvo = resposta.optBoolean("ofertaIdAlvoRetornada", false)
                                    val fases = resposta.optString("fasesRetornadas", "")
                                    val resumo = "Ofertas retornadas: $total\n" +
                                        "ID teste-gratis-20d encontrado: $ofertaAlvo\n\n" +
                                        "Detalhes (sem tokens):\n" +
                                        (if (fases.isBlank()) "Nenhuma oferta listada" else fases)
                                    androidx.appcompat.app.AlertDialog.Builder(this@MainActivity)
                                        .setTitle("Google Play: diagnostico 109F")
                                        .setMessage(resumo)
                                        .setPositiveButton("OK", null)
                                        .show()
                                }
                            }
                        }

                        /*
                         * Reinjeta para evitar que scripts do site
                         * substituam as funÃ§Ãµes depois do carregamento.
                         */
                        webView.postDelayed(
                            {
                                instalarVozNativaNoSite()
                            },
                            800
                        )

                        webView.postDelayed(
                            {
                                instalarVozNativaNoSite()
                            },
                            2500
                        )

                        webView.postDelayed(
                            {
                                instalarVozNativaNoSite()
                            },
                            5000
                        )
                    }
                }
            }

        webView.webChromeClient =
            object : WebChromeClient() {

                /*
                 * LOCALIZAÃ‡ÃƒO
                 * O site pede navigator.geolocation e o Android
                 * solicita a permissÃ£o nativa ao motorista.
                 */
                override fun onGeolocationPermissionsShowPrompt(
                    origin: String?,
                    callback: GeolocationPermissions.Callback?
                ) {

                    runOnUiThread {
                        tratarPedidoGeolocalizacao(origin, callback)
                    }
                }

                /*
                 * CÃ‚MERA
                 */
                override fun onPermissionRequest(
                    request: PermissionRequest
                ) {

                    runOnUiThread {

                        if (
                            request.resources.contains(
                                PermissionRequest
                                    .RESOURCE_VIDEO_CAPTURE
                            )
                        ) {

                            if (
                                ContextCompat
                                    .checkSelfPermission(
                                        this@MainActivity,
                                        Manifest.permission.CAMERA
                                    )
                                ==
                                PackageManager.PERMISSION_GRANTED
                            ) {

                                request.grant(
                                    arrayOf(
                                        PermissionRequest
                                            .RESOURCE_VIDEO_CAPTURE
                                    )
                                )

                            } else {

                                pendingPermissionRequest =
                                    request

                                ActivityCompat
                                    .requestPermissions(
                                        this@MainActivity,
                                        arrayOf(
                                            Manifest.permission.CAMERA
                                        ),
                                        CAMERA_PERMISSION_CODE
                                    )
                            }

                        } else {

                            request.deny()
                        }
                    }
                }

                /*
                 * SELETOR DE ARQUIVOS
                 */
                override fun onShowFileChooser(
                    webView: WebView?,
                    callback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {

                    filePathCallback
                        ?.onReceiveValue(null)

                    filePathCallback =
                        callback

                    return try {

                        val intent =
                            fileChooserParams
                                ?.createIntent()
                                ?: Intent(
                                    Intent.ACTION_OPEN_DOCUMENT
                                ).apply {

                                    addCategory(
                                        Intent.CATEGORY_OPENABLE
                                    )

                                    type = "*/*"
                                }

                        fileChooserLauncher
                            .launch(intent)

                        true

                    } catch (_: Exception) {

                        filePathCallback
                            ?.onReceiveValue(null)

                        filePathCallback =
                            null

                        false
                    }
                }
            }
    }

    /*
     * ==========================================================
     * SUBSTITUI A VOZ WEB PELA VOZ NATIVA
     * ==========================================================
     */
    private fun instalarVozNativaNoSite() {

        val javascript = """
            (function() {
                try {

                    if (!window.Android) {
                        console.log('Ponte Android indisponÃ­vel');
                        return;
                    }

                    /*
                     * CorreÃ§Ã£o definitiva para instalaÃ§Ãµes vindas da Play:
                     * uma instalaÃ§Ã£o antiga pode ter restaurado 'mudo' pelo backup.
                     * Nesta nova versÃ£o, a voz Ã© reativada UMA Ãºnica vez.
                     */
                    if (localStorage.getItem('fix_voz_nativa_v4') !== '1') {
                        localStorage.setItem(
                            'voz_preferida',
                            'navegacao_feminina'
                        );

                        localStorage.setItem(
                            'fix_voz_nativa_v4',
                            '1'
                        );
                    }

                    /*
                     * FunÃ§Ã£o central de fala.
                     */
                    window.falarComPerfil = function(texto, tipo) {

                        var preferencia =
                            localStorage.getItem('voz_preferida') ||
                            'navegacao_feminina';

                        if (
                            tipo === 'mudo' ||
                            preferencia === 'mudo'
                        ) {
                            return false;
                        }

                        Android.falar(
                            String(texto || '')
                        );

                        return true;
                    };

                    /* A fala da parada fica só no js/app.js (falarParada): ele sabe quando a parada é múltipla e fala "Atenção". Não trocar aqui. */

                    /*
                     * MantÃ©m o botÃ£o de voz do site funcionando.
                     */
                    window.salvarVoz = function(tipo, testarAgora) {

                        var escolha =
                            tipo === 'mudo'
                                ? 'mudo'
                                : 'navegacao_feminina';

                        localStorage.setItem(
                            'voz_preferida',
                            escolha
                        );

                        try {

                            var btnVoz =
                                document.getElementById(
                                    'voice_navegacao_feminina'
                                );

                            var btnMudo =
                                document.getElementById(
                                    'voice_mudo'
                                );

                            if (btnVoz) {
                                btnVoz.classList.toggle(
                                    'active',
                                    escolha !== 'mudo'
                                );
                            }

                            if (btnMudo) {
                                btnMudo.classList.toggle(
                                    'active',
                                    escolha === 'mudo'
                                );
                            }

                        } catch (_) {}

                        if (escolha === 'mudo') {

                            try {
                                Android.pararVoz();
                            } catch (_) {}

                            return;
                        }

                        /*
                         * A preferÃªncia Ã© salva normalmente, mas sem falar
                         * a mensagem "Voz ativada" ao selecionar a voz.
                         */
                    };

                    console.log(
                        'Radian: voz nativa Android instalada'
                    );

                } catch (e) {

                    console.error(
                        'Erro na ponte de voz Android:',
                        e
                    );
                }
            })();
        """.trimIndent()

        webView.evaluateJavascript(
            javascript,
            null
        )
    }

    /*
     * ImportaÃ§Ã£o externa: ACTION_VIEW/ACTION_SEND de WhatsApp/Arquivos.
     * SÃ³ lÃª content:// com permissÃ£o transitÃ³ria concedida pelo Android.
     * O JS recebe partes pequenas, sem servidor ou upload automÃ¡tico.
     */
    private fun receberIntentInicial(recebido: Intent?) {
        if (recebido == null) return
        if (recebido.getBooleanExtra("pemato_abrir_rota", false)) {
            abrirRotaDaNotificacao = true
        }
        val uri = when (recebido.action) {
            Intent.ACTION_VIEW -> recebido.data
            Intent.ACTION_SEND -> {
                @Suppress("DEPRECATION")
                val arquivo = recebido.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                arquivo ?: recebido.clipData?.getItemAt(0)?.uri
            }
            else -> null
        }
        if (uri?.scheme == "content") {
            documentoExterno = uri
            tokenArquivoEmEntrega = null
        }
    }

    private fun entregarArquivoExternoSePossivel() {
        val uri = documentoExterno ?: return
        if (enviandoDocumento) return
        enviandoDocumento = true
        Thread {
            try {
                val nome = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) cursor.getString(0) else null
                } ?: (uri.lastPathSegment ?: "arquivo")
                val nomeSeguro = nome.substringAfterLast('/').take(150)
                val extensao = nomeSeguro.substringAfterLast('.', "").lowercase(Locale.ROOT)
                if (extensao !in setOf("xlsx", "xls", "csv", "pdf")) {
                    throw IllegalArgumentException("Formato nÃ£o aceito. Use XLSX, XLS, CSV ou PDF.")
                }
                val maxBytes = 8 * 1024 * 1024
                val output = ByteArrayOutputStream()
                contentResolver.openInputStream(uri)?.use { input ->
                    val buffer = ByteArray(32 * 1024)
                    while (true) {
                        val lidos = input.read(buffer)
                        if (lidos < 0) break
                        if (output.size() + lidos > maxBytes) throw IllegalArgumentException("O arquivo deve ter atÃ© 8 MB.")
                        output.write(buffer, 0, lidos)
                    }
                } ?: throw IllegalArgumentException("NÃ£o foi possÃ­vel ler o arquivo recebido.")
                val base64 = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
                // Espera os scripts do site ficarem prontos; nÃ£o executa importaÃ§Ã£o antes do login.
                runOnUiThread { iniciarEnvioExterno(nomeSeguro, base64, 0) }
            } catch (erro: Exception) {
                runOnUiThread {
                    enviandoDocumento = false
                    documentoExterno = null
                    Toast.makeText(this, erro.message ?: "Falha ao abrir o arquivo.", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun iniciarEnvioExterno(nome: String, base64: String, tentativa: Int) {
        if (isFinishing) { enviandoDocumento = false; return }
        webView.evaluateJavascript("Boolean(window.PacoteEMatoEntradaAndroid && window.PacoteEMatoEntradaAndroid.iniciar)") { pronto ->
            if (pronto != "true") {
                if (tentativa < 25) webView.postDelayed({ iniciarEnvioExterno(nome, base64, tentativa + 1) }, 500)
                else { enviandoDocumento = false; Toast.makeText(this, "Importador indisponÃ­vel. Abra o aplicativo novamente.", Toast.LENGTH_LONG).show() }
                return@evaluateJavascript
            }
            val token = System.currentTimeMillis().toString()
            tokenArquivoEmEntrega = token
            webView.evaluateJavascript("window.PacoteEMatoEntradaAndroid.iniciar(${JSONObject.quote(token)},${JSONObject.quote(nome)},${base64.length})") {
                enviarParteExterna(token, base64, 0)
            }
        }
    }

    private fun enviarParteExterna(token: String, base64: String, offset: Int) {
        if (offset >= base64.length) {
            webView.evaluateJavascript("window.PacoteEMatoEntradaAndroid.finalizar(${JSONObject.quote(token)})") {
                // NÃ£o apaga a URI antes de confirmar a importaÃ§Ã£o na pÃ¡gina.
                // Se ocorrer login ou recarga do WebView, podemos reenviar.
                enviandoDocumento = false
            }
            return
        }
        val fim = (offset + 32_768).coerceAtMost(base64.length)
        val parte = base64.substring(offset, fim)
        webView.evaluateJavascript("window.PacoteEMatoEntradaAndroid.bloco(${JSONObject.quote(token)},${JSONObject.quote(parte)})") {
            enviarParteExterna(token, base64, fim)
        }
    }

    private fun abrirRotaDaNotificacaoSePossivel(tentativa: Int = 0) {
        if (!abrirRotaDaNotificacao) return
        webView.evaluateJavascript("Boolean(window.PacoteEMatoEntradaAndroid && window.PacoteEMatoEntradaAndroid.abrirRotaPendente)") { ok ->
            if (ok == "true") {
                webView.evaluateJavascript("window.PacoteEMatoEntradaAndroid.abrirRotaPendente()", null)
                abrirRotaDaNotificacao = false
            } else if (tentativa < 20) {
                webView.postDelayed({ abrirRotaDaNotificacaoSePossivel(tentativa + 1) }, 500)
            }
        }
    }

    private fun pedirNotificacoesSePrecisar() {
        if (Build.VERSION.SDK_INT < 33) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        if (preferenciaRota.getBoolean("notificacoes_perguntadas", false)) return
        preferenciaRota.edit().putBoolean("notificacoes_perguntadas", true).apply()
        ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 3402)
    }

    private fun programarAvisoRota() {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val scheduler = getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
        val job = JobInfo.Builder(RotaPendenteJobService.JOB_ID, ComponentName(this, RotaPendenteJobService::class.java))
            .setMinimumLatency(15 * 60 * 1000L)
            .setOverrideDeadline(30 * 60 * 1000L)
            .build()
        scheduler.schedule(job)
    }

    private fun cancelarAvisoRota() {
        val scheduler = getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
        scheduler.cancel(RotaPendenteJobService.JOB_ID)
        val notification = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        notification.cancel(RotaPendenteJobService.NOTIFICATION_ID)
    }

    /*
     * ==========================================================
     * LOCALIZAÃ‡ÃƒO NATIVA + WEBVIEW
     * ==========================================================
     */
    private fun tratarPedidoGeolocalizacao(
        origin: String?,
        callback: GeolocationPermissions.Callback?
    ) {

        if (callback == null || !origemOficial(origin)) {
            callback?.invoke(origin, false, false)
            return
        }

        pendingGeolocationOrigin = origin
        pendingGeolocationCallback = callback

        if (!temPermissaoLocalizacao()) {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
            return
        }

        if (!servicoLocalizacaoAtivo()) {
            abrirConfiguracoesDoGps()
            return
        }

        concluirPedidoGeolocalizacao(true)
    }

    private fun origemOficial(origin: String?): Boolean {

        if (origin.isNullOrBlank()) return false

        return try {
            val uri = Uri.parse(origin)
            uri.scheme.equals("https", ignoreCase = true) &&
                    uri.host.equals(appHost, ignoreCase = true)
        } catch (_: Exception) {
            false
        }
    }

    private fun temPermissaoLocalizacao(): Boolean {

        val fine =
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_FINE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED

        val coarse =
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED

        return fine || coarse
    }

    private fun servicoLocalizacaoAtivo(): Boolean {

        return try {
            val manager =
                getSystemService(Context.LOCATION_SERVICE) as LocationManager

            manager.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
                    manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
        } catch (_: Exception) {
            false
        }
    }

    private fun abrirConfiguracoesDoGps() {

        try {
            locationSettingsLauncher.launch(
                Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
            )
        } catch (_: Exception) {
            concluirPedidoGeolocalizacao(false)
        }
    }

    private fun concluirPedidoGeolocalizacao(permitir: Boolean) {

        val origin = pendingGeolocationOrigin
        val callback = pendingGeolocationCallback

        pendingGeolocationOrigin = null
        pendingGeolocationCallback = null

        if (origin != null && callback != null) {
            callback.invoke(origin, permitir, false)
        }
    }

    /*
     * ==========================================================
     * LINKS EXTERNOS
     * ==========================================================
     */
    private fun tratarLink(
        uri: Uri
    ): Boolean {

        val scheme =
            uri.scheme
                ?.lowercase()

        val host =
            uri.host
                ?.lowercase()

        /*
         * DomÃ­nio oficial continua dentro do app.
         */
        if (
            (scheme == "https" || scheme == "http")
            &&
            host == appHost
        ) {
            return false
        }

        /*
         * Outros links abrem no Android.
         */
        if (!scheme.isNullOrBlank()) {

            try {
                startActivity(
                    Intent(
                        Intent.ACTION_VIEW,
                        uri
                    )
                )
            } catch (_: Exception) {
            }

            return true
        }

        return false
    }

    /*
     * ==========================================================
     * PERMISSÃƒO DA CÃ‚MERA
     * ==========================================================
     */
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {

        super.onRequestPermissionsResult(
            requestCode,
            permissions,
            grantResults
        )

        if (
            requestCode ==
            CAMERA_PERMISSION_CODE
        ) {

            if (
                grantResults.isNotEmpty()
                &&
                grantResults[0]
                ==
                PackageManager.PERMISSION_GRANTED
            ) {

                pendingPermissionRequest
                    ?.grant(
                        arrayOf(
                            PermissionRequest
                                .RESOURCE_VIDEO_CAPTURE
                        )
                    )

            } else {

                pendingPermissionRequest
                    ?.deny()
            }

            pendingPermissionRequest =
                null
        }
    }

    /*
     * ==========================================================
     * BOTÃƒO VOLTAR
     * ==========================================================
     */
    private fun configurarBotaoVoltar() {

        onBackPressedDispatcher
            .addCallback(
                this,
                object :
                    OnBackPressedCallback(true) {

                    override fun handleOnBackPressed() {

                        // A página sabe o que está aberto por cima (lista, menu, aviso...). Só fecha o app se ela mandar; sem resposta, vale a regra antiga.
                        webView.evaluateJavascript("(window.radianVoltar?window.radianVoltar():'')") { r ->
                            when {
                                r == "\"ok\"" -> Unit
                                r == "\"sair\"" -> finish()
                                webView.canGoBack() -> webView.goBack()
                                else -> finish()
                            }
                        }
                    }
                }
            )
    }

    /*
     * ==========================================================
     * TELA CHEIA
     * ==========================================================
     */
    private fun ativarTelaCheia() {

        WindowCompat.setDecorFitsSystemWindows(
            window,
            false
        )

        val controller =
            WindowCompat.getInsetsController(
                window,
                window.decorView
            )

        controller.hide(
            WindowInsetsCompat.Type.systemBars()
        )

        controller.systemBarsBehavior =
            WindowInsetsControllerCompat
                .BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    override fun onWindowFocusChanged(
        hasFocus: Boolean
    ) {

        super.onWindowFocusChanged(
            hasFocus
        )

        if (hasFocus) {
            ativarTelaCheia()
        }
    }

    /*
     * ==========================================================
     * SALVA ESTADO
     * ==========================================================
     */
    override fun onSaveInstanceState(
        outState: Bundle
    ) {

        webView.saveState(
            outState
        )

        super.onSaveInstanceState(
            outState
        )
    }

    /*
     * ==========================================================
     * LIMPEZA
     * ==========================================================
     */
    override fun onDestroy() {
        if (instancia === this) instancia = null

        filePathCallback
            ?.onReceiveValue(null)

        filePathCallback =
            null

        pendingPermissionRequest
            ?.deny()

        pendingPermissionRequest =
            null

        concluirPedidoGeolocalizacao(false)

        try {
            textToSpeech?.stop()
            textToSpeech?.shutdown()
            ttsExtraPronto = false
            ttsExtra?.shutdown()
            ttsExtra = null
        } catch (_: Exception) {
        }

        textToSpeech =
            null

        ttsPronto =
            false

        falaPendente =
            null

        try {
            webView.removeJavascriptInterface(
                "Android"
            )

            webView.destroy()
        } catch (_: Exception) {
        }

        // Invalida qualquer resposta de autenticacao ainda em voo.
        rodadaFirebaseBillingTeste++
        identificadorFirebaseBillingTeste = null
        ultimoIdentificadorValidadoTeste = null
        // Billing de teste separado; nÃ£o interfere na limpeza da WebView, cÃ¢mera ou voz.
        compraGooglePlayTeste109L?.fechar()
        compraGooglePlayTeste109L = null
        assinaturaPlayInterna?.fechar()
        assinaturaPlayInterna = null
        catalogoGooglePlayInterno?.fechar()
        catalogoGooglePlayInterno = null
        super.onDestroy()
    }
}





