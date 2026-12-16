package com.pacoteemato.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Size
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.*
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import com.google.zxing.*
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.multi.GenericMultipleBarcodeReader
import java.util.concurrent.Executors

/**
 * Leitor nativo contínuo: CameraX (Apache-2.0) + ZXing core (Apache-2.0), 100% offline e sem Google Play Services.
 * Analisa só o plano de luminância (Y) de um recorte central — sem converter para Bitmap — para usar pouca memória e CPU.
 * Cada código novo é entregue ao WebView (window.RadianLeituraNativa) sem fechar a câmera; o app responde com Android.scannerResultado().
 */
class ScannerActivity : AppCompatActivity() {

    private lateinit var previewView: PreviewView
    private lateinit var overlay: Overlay
    private lateinit var contador: TextView
    private var camera: Camera? = null
    private lateinit var painelTitulo: TextView
    private lateinit var painelDetalhe: TextView
    private lateinit var painel: LinearLayout
    private lateinit var botaoLista: TextView
    private lateinit var botaoSom: TextView
    private lateinit var botaoVoz: TextView
    private var somLigado = true

    private fun fundo(cor: Int) = GradientDrawable().apply { setColor(cor); cornerRadius = 48f }
    private fun margem() = LinearLayout.LayoutParams(-2, -2).apply { setMargins(10, 0, 10, 0) }
    private fun pilula(rotulo: String, aoTocar: () -> Unit) = TextView(this).apply { text = rotulo; textSize = 15f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; setPadding(40, 28, 40, 28); background = fundo(0xCC141917.toInt()); setOnClickListener { aoTocar() } }

    /** Contagem e estado dos botões, enviados pelo app. */
    fun estado(lidos: Int, total: Int, som: Boolean, voz: Boolean) {
        somLigado = som; botaoLista.text = "$lidos/$total pacotes bipados · ver lista"
        botaoSom.text = if (som) "Som ligado" else "Som desligado"; botaoVoz.text = if (voz) "Voz ligada" else "Voz desligada"
    }
    private val executor = Executors.newSingleThreadExecutor()
    private val tom by lazy { try { ToneGenerator(AudioManager.STREAM_MUSIC, 85) } catch (_: Exception) { null } }
    private var multiplo = false
    private var lidos = 0
    private val vistos = HashMap<String, Long>()
    private var quadro = 0

    private val formatos = listOf(BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.ITF, BarcodeFormat.DATA_MATRIX, BarcodeFormat.PDF_417, BarcodeFormat.CODABAR)
    private val leitor = MultiFormatReader().apply { setHints(mapOf(DecodeHintType.POSSIBLE_FORMATS to formatos)) }
    /** Leitor lento e tolerante (TRY_HARDER: também lê 1D girado 90°, mais ruído); usado só a cada 3 quadros quando os rápidos falham. */
    private val leitorDuro = MultiFormatReader().apply { setHints(mapOf(DecodeHintType.POSSIBLE_FORMATS to formatos, DecodeHintType.TRY_HARDER to true)) }
    private val leitorMultiplo = GenericMultipleBarcodeReader(leitor)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instancia = this
        multiplo = intent.getBooleanExtra("multiplo", false)
        val raiz = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        previewView = PreviewView(this).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE; scaleType = PreviewView.ScaleType.FILL_CENTER }
        overlay = Overlay(this)
        raiz.addView(previewView, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        raiz.addView(overlay, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        contador = TextView(this).apply { setTextColor(Color.WHITE); textSize = 16f; text = "Aponte para o código"; gravity = Gravity.CENTER; setPadding(24, 20, 24, 20) }
        painelTitulo = TextView(this).apply { textSize = 56f; gravity = Gravity.CENTER; typeface = Typeface.DEFAULT_BOLD }
        painelDetalhe = TextView(this).apply { textSize = 17f; gravity = Gravity.CENTER; setTextColor(Color.LTGRAY) }
        painel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = fundo(0xF2141917.toInt()); setPadding(32, 20, 32, 24); visibility = View.GONE; addView(painelTitulo); addView(painelDetalhe) }
        botaoLista = pilula("Ver pacotes") { MainActivity.enviarLeituraNativa("{\"cmd\":\"lista\"}") }
        botaoSom = pilula("Som") { MainActivity.enviarLeituraNativa("{\"cmd\":\"som\"}") }
        botaoVoz = pilula("Voz") { MainActivity.enviarLeituraNativa("{\"cmd\":\"voz\"}") }
        var luz = false
        val lanterna = pilula("Lanterna") {}
        lanterna.setOnClickListener { luz = !luz; camera?.cameraControl?.enableTorch(luz); lanterna.text = if (luz) "Lanterna ligada" else "Lanterna" }
        val controles = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setPadding(0, 16, 0, 0); addView(lanterna, margem()); addView(botaoSom, margem()); addView(botaoVoz, margem()) }
        if (!packageName.endsWith(".bipagem")) { // app completo: mantém o modo "Vários" e não mostra os botões da bipagem
            botaoLista.visibility = View.GONE; botaoSom.visibility = View.GONE; botaoVoz.visibility = View.GONE
            val modo = pilula(if (multiplo) "Vários: ON" else "Vários: OFF") {}
            modo.setOnClickListener { multiplo = !multiplo; modo.text = if (multiplo) "Vários: ON" else "Vários: OFF" }
            controles.addView(modo, margem())
        }
        val base = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(32, 0, 32, 40); addView(contador); addView(painel, LinearLayout.LayoutParams(-1, -2)); addView(botaoLista, margem()); addView(controles) }
        raiz.addView(base, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        raiz.addView(pilula("‹ Voltar") { finish() }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.START).apply { setMargins(32, 64, 0, 0) })
        setContentView(raiz)
        previewView.post { MainActivity.enviarLeituraNativa("{\"cmd\":\"pronto\"}") }
        previewView.setOnTouchListener { v, ev -> if (ev.action == android.view.MotionEvent.ACTION_UP) { val p = previewView.meteringPointFactory.createPoint(ev.x, ev.y); camera?.cameraControl?.startFocusAndMetering(FocusMeteringAction.Builder(p).build()); v.performClick() }; true }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) iniciarCamera() else requestPermissions(arrayOf(Manifest.permission.CAMERA), 77)
    }

    override fun onRequestPermissionsResult(c: Int, p: Array<out String>, r: IntArray) { super.onRequestPermissionsResult(c, p, r); if (c == 77 && r.firstOrNull() == PackageManager.PERMISSION_GRANTED) iniciarCamera() else finish() }

    private fun iniciarCamera() {
        val fut = ProcessCameraProvider.getInstance(this)
        fut.addListener({
            val provider = fut.get()
            val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
            val analise = ImageAnalysis.Builder()
                .setResolutionSelector(ResolutionSelector.Builder().setResolutionStrategy(ResolutionStrategy(Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build())
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
            analise.setAnalyzer(executor) { img -> try { analisar(img) } finally { img.close() } }
            provider.unbindAll()
            camera = provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analise)
        }, ContextCompat.getMainExecutor(this))
    }

    private fun analisar(img: ImageProxy) {
        quadro++
        val plano = img.planes[0]; val w = img.width; val h = img.height; val stride = plano.rowStride; val buf = plano.buffer
        // recorte central 80% × 60% (no referencial do sensor); depois gira p/ a orientação da tela para os códigos 1D ficarem na horizontal
        val cw = (w * 0.8).toInt(); val ch = (h * 0.6).toInt(); val x0 = (w - cw) / 2; val y0 = (h - ch) / 2
        var dados = ByteArray(cw * ch); for (y in 0 until ch) { buf.position((y0 + y) * stride + x0); buf.get(dados, y * cw, cw) }
        var rw = cw; var rh = ch
        when (img.imageInfo.rotationDegrees) { 90 -> { dados = girar90(dados, cw, ch); rw = ch; rh = cw } 270 -> { dados = girar90(girar90(girar90(dados, cw, ch), ch, cw), cw, ch); rw = ch; rh = cw } 180 -> { dados.reverse() } }
        val fonte = PlanarYUVLuminanceSource(dados, rw, rh, 0, 0, rw, rh, false)
        var res: Array<Result>? = null
        try {
            val bm = BinaryBitmap(HybridBinarizer(fonte))
            res = if (multiplo) try { leitorMultiplo.decodeMultiple(bm) } catch (_: NotFoundException) { null } else arrayOf(leitor.decodeWithState(bm))
        } catch (_: NotFoundException) {} catch (_: Exception) {} finally { leitor.reset() }
        if (res == null && quadro % 2 == 0) { // 2ª tentativa mais tolerante (códigos 1D com pouco contraste / invertidos)
            try { res = arrayOf(leitor.decodeWithState(BinaryBitmap(GlobalHistogramBinarizer(fonte.invert())))) } catch (_: Exception) {} finally { leitor.reset() }
        }
        if (res == null && quadro % 3 == 0) { // 3ª tentativa: TRY_HARDER (código 1D deitado/girado, ruído)
            try { res = arrayOf(leitorDuro.decodeWithState(BinaryBitmap(HybridBinarizer(fonte)))) } catch (_: Exception) {} finally { leitorDuro.reset() }
            if (res == null) { // o TRY_HARDER do ZXing não gira PlanarYUVLuminanceSource: girar 90° aqui (1D com a etiqueta na vertical)
                try { res = arrayOf(leitorDuro.decodeWithState(BinaryBitmap(HybridBinarizer(PlanarYUVLuminanceSource(girar90(dados, rw, rh), rh, rw, 0, 0, rh, rw, false))))) } catch (_: Exception) {} finally { leitorDuro.reset() }
            }
        }
        res?.forEach { aoLer(it) }
    }

    private fun girar90(src: ByteArray, w: Int, h: Int): ByteArray { val out = ByteArray(src.size); for (y in 0 until h) for (x in 0 until w) out[x * h + (h - 1 - y)] = src[y * w + x]; return out }

    private fun aoLer(r: Result) {
        val texto = r.text ?: return; val agora = System.currentTimeMillis()
        synchronized(vistos) { val ult = vistos[texto]; if (ult != null && agora - ult < 3000) { vistos[texto] = agora; return }; vistos[texto] = agora; if (vistos.size > 400) vistos.entries.removeAll { agora - it.value > 60000 } }
        lidos++
        runOnUiThread { if (somLigado) bipar(true); overlay.piscar(Color.GREEN); contador.text = "Lido ($lidos): ${texto.take(40)}" }
        val esc = texto.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "")
        MainActivity.enviarLeituraNativa("{\"texto\":\"$esc\",\"formato\":\"${r.barcodeFormat}\",\"ts\":$agora}")
    }

    fun bipar(ok: Boolean) {
        try { tom?.startTone(if (ok) ToneGenerator.TONE_PROP_BEEP else ToneGenerator.TONE_PROP_NACK, if (ok) 90 else 220) } catch (_: Exception) {}
        try { val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator; if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(if (ok) 40 else 120, VibrationEffect.DEFAULT_AMPLITUDE)) else @Suppress("DEPRECATION") v.vibrate(40) } catch (_: Exception) {}
    }

    /** Número da parada (ou o aviso de erro) grande, por cima da câmera. */
    fun mostrar(titulo: String, detalhe: String, tipo: String) {
        val erro = tipo == "erro"
        painelTitulo.text = titulo; painelTitulo.textSize = if (erro) 28f else 56f
        painelTitulo.setTextColor(when (tipo) { "erro" -> Color.rgb(255, 107, 94); "duplo" -> Color.rgb(255, 200, 61); else -> Color.rgb(52, 209, 122) })
        painelDetalhe.text = detalhe; painel.visibility = View.VISIBLE; contador.visibility = View.GONE
    }

    /** Resposta do app: "ok" (aceito), "duplicado" ou "erro" (não pertence à rota). */
    fun resultado(tipo: String) { runOnUiThread { when (tipo) { "duplicado" -> { if (somLigado) bipar(false); overlay.piscar(0xFFFFB300.toInt()) } "erro" -> { if (somLigado) bipar(false); overlay.piscar(Color.RED) } else -> overlay.piscar(Color.GREEN) } } }

    override fun onDestroy() { if (instancia === this) instancia = null; try { tom?.release() } catch (_: Exception) {}; executor.shutdown(); super.onDestroy() }

    /** Moldura + linha de leitura animada. */
    private class Overlay(c: Context) : View(c) {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG); private var cor = Color.WHITE; private var ate = 0L
        fun piscar(c: Int) { cor = c; ate = System.currentTimeMillis() + 350; invalidate() }
        override fun onDraw(cv: Canvas) {
            val w = width.toFloat(); val h = height.toFloat(); val lado = w * 0.72f; val r = RectF((w - lado) / 2, h * 0.4f - lado / 2, (w + lado) / 2, h * 0.4f + lado / 2)
            val ativo = System.currentTimeMillis() < ate; p.style = Paint.Style.STROKE; p.strokeWidth = 12f; p.strokeCap = Paint.Cap.ROUND; p.color = if (ativo) cor else Color.WHITE
            val c = lado * 0.14f
            for ((x, dx) in listOf(r.left to c, r.right to -c)) for ((y, dy) in listOf(r.top to c, r.bottom to -c)) { cv.drawLine(x, y, x + dx, y, p); cv.drawLine(x, y, x, y + dy, p) }
            if (ativo) postInvalidateDelayed(50)
        }
    }

    companion object { @Volatile var instancia: ScannerActivity? = null }
}
