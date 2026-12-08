package com.pacoteemato.app.scanner

import com.google.zxing.*
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random

/** Taxa de leitura do ZXing (mesma configuração do ScannerActivity) em códigos GERADOS e degradados. NÃO substitui teste com câmera real. */
class ScannerZxingTest {
    private val formatos = listOf(BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.ITF, BarcodeFormat.DATA_MATRIX, BarcodeFormat.PDF_417, BarcodeFormat.CODABAR)
    private val leitorDuro = MultiFormatReader().apply { setHints(mapOf(DecodeHintType.POSSIBLE_FORMATS to formatos, DecodeHintType.TRY_HARDER to true)) }
    private val leitor = MultiFormatReader().apply { setHints(mapOf(DecodeHintType.POSSIBLE_FORMATS to formatos)) }

    class Img(val w: Int, val h: Int, val px: IntArray)
    private fun frame(m: com.google.zxing.common.BitMatrix, escala: Int, w: Int = 640, h: Int = 480): Img {
        val px = IntArray(w * h) { 200 }; val ow = (w - m.width * escala) / 2; val oh = (h - m.height * escala) / 2
        for (y in 0 until m.height * escala) for (x in 0 until m.width * escala) { val xx = ow + x; val yy = oh + y; if (xx in 0 until w && yy in 0 until h) px[yy * w + xx] = if (m.get(x / escala, y / escala)) 20 else 235 }
        return Img(w, h, px)
    }
    private fun rot90(i: Img) = Img(i.h, i.w, IntArray(i.px.size).also { o -> for (y in 0 until i.h) for (x in 0 until i.w) o[x * i.h + (i.h - 1 - y)] = i.px[y * i.w + x] })
    private fun rot180(i: Img) = Img(i.w, i.h, IntArray(i.px.size) { i.px[i.px.size - 1 - it] })
    private fun ruido(i: Img, s: Double, r: Random) = Img(i.w, i.h, IntArray(i.px.size) { (i.px[it] + r.nextGaussian() * s).toInt().coerceIn(0, 255) })
    private fun contraste(i: Img, f: Double) = Img(i.w, i.h, IntArray(i.px.size) { (128 + (i.px[it] - 128) * f).toInt().coerceIn(0, 255) })
    private fun borrar(i: Img): Img { val o = IntArray(i.px.size); for (y in 0 until i.h) for (x in 0 until i.w) { var s = 0; var n = 0; for (dy in -1..1) for (dx in -1..1) { val xx = x + dx; val yy = y + dy; if (xx in 0 until i.w && yy in 0 until i.h) { s += i.px[yy * i.w + xx]; n++ } }; o[y * i.w + x] = s / n }; return Img(i.w, i.h, o) }
    private fun ler(i: Img, esperado: String, girado: Boolean = false): Boolean {
        val lum = object : LuminanceSource(i.w, i.h) { override fun getRow(y: Int, row: ByteArray?): ByteArray { val r = row ?: ByteArray(i.w); for (x in 0 until i.w) r[x] = i.px[y * i.w + x].toByte(); return r }
            override fun getMatrix(): ByteArray = ByteArray(i.w * i.h) { i.px[it].toByte() }; override fun isCropSupported() = false; override fun invert(): LuminanceSource = object : LuminanceSource(i.w, i.h) { override fun getRow(y: Int, row: ByteArray?): ByteArray { val r = row ?: ByteArray(i.w); for (x in 0 until i.w) r[x] = (255 - i.px[y * i.w + x]).toByte(); return r }; override fun getMatrix() = ByteArray(i.w * i.h) { (255 - i.px[it]).toByte() } } }
        try { return leitor.decodeWithState(BinaryBitmap(HybridBinarizer(lum))).text == esperado } catch (_: Exception) {} finally { leitor.reset() }
        try { return leitor.decodeWithState(BinaryBitmap(GlobalHistogramBinarizer(lum.invert()))).text == esperado } catch (_: Exception) {} finally { leitor.reset() }
        try { return leitorDuro.decodeWithState(BinaryBitmap(HybridBinarizer(lum))).text == esperado } catch (_: Exception) {} finally { leitorDuro.reset() }
        if (!girado) return ler(rot90(i), esperado, true)
        return false
    }

    @Test fun taxaDeLeituraPorCondicao() {
        val r = Random(7); val w = MultiFormatWriter(); val tipos = listOf(BarcodeFormat.QR_CODE to 0, BarcodeFormat.CODE_128 to 1, BarcodeFormat.EAN_13 to 2, BarcodeFormat.DATA_MATRIX to 3, BarcodeFormat.PDF_417 to 4)
        val cond = linkedMapOf<String, IntArray>(); val porTipo = linkedMapOf<String, IntArray>(); val t0 = System.nanoTime(); var total = 0
        fun reg(c: String, t: String, ok: Boolean) { cond.getOrPut(c) { IntArray(2) }.also { it[0] += if (ok) 1 else 0; it[1]++ }; porTipo.getOrPut(t) { IntArray(2) }.also { it[0] += if (ok) 1 else 0; it[1]++ }; total++ }
        for (n in 0 until 24) for ((fmt, k) in tipos) {
            val txt = when (fmt) { BarcodeFormat.EAN_13 -> (1000000000000L + r.nextLong().mod(8999999999999L)).toString().take(12).let { d -> val s = (0 until 12).sumOf { (d[it] - '0') * (if (it % 2 == 0) 1 else 3) }; d + ((10 - s % 10) % 10) }
                BarcodeFormat.QR_CODE -> "BR" + (100000000000L + r.nextLong().mod(899999999999L)) + "SPX" + n; else -> "RD" + (10000000 + r.nextInt(89999999)) + "X" + n }
            val hints = mapOf(EncodeHintType.MARGIN to 2); val bm = try { w.encode(txt, fmt, if (fmt == BarcodeFormat.QR_CODE || fmt == BarcodeFormat.DATA_MATRIX) 29 else 200, if (fmt == BarcodeFormat.QR_CODE || fmt == BarcodeFormat.DATA_MATRIX) 29 else 60, hints) } catch (e: Exception) { continue }
            val nome = fmt.name; val esc = if (fmt == BarcodeFormat.QR_CODE || fmt == BarcodeFormat.DATA_MATRIX) 5 else 2; val base = frame(bm, esc)
            reg("limpo", nome, ler(base, txt)); reg("rotacao 90", nome, ler(rot90(base), txt)); reg("rotacao 180", nome, ler(rot180(base), txt))
            reg("ruido s=25", nome, ler(ruido(base, 25.0, r), txt)); reg("baixo contraste 35%", nome, ler(contraste(base, 0.35), txt)); reg("borrado 3x3", nome, ler(borrar(base), txt))
            reg("pequeno (escala menor)", nome, ler(frame(bm, maxOf(1, esc - 2)), txt)); reg("ruido+borrado+contraste 50%", nome, ler(contraste(ruido(borrar(base), 15.0, r), 0.5), txt))
        }
        val ms = (System.nanoTime() - t0) / 1e6
        println("SCANNER ZXING com 3ª tentativa TRY_HARDER (códigos gerados, ${total} tentativas, ${"%.0f".format(ms / total)} ms/tentativa na JVM do PC):")
        cond.forEach { (c, v) -> println("SCANNER  condição %-30s %3d/%-3d = %5.1f%%".format(c, v[0], v[1], 100.0 * v[0] / v[1])) }
        porTipo.forEach { (c, v) -> println("SCANNER  formato %-14s %3d/%-3d = %5.1f%%".format(c, v[0], v[1], 100.0 * v[0] / v[1])) }
        assertTrue("códigos limpos devem ser lidos 100%", cond["limpo"]!![0] == cond["limpo"]!![1])
    }
}
