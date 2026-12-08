package com.pacoteemato.app.geocoder

import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/**
 * Paridade e medição em DADOS REAIS (só roda se RADIAN_RGEO2 e RADIAN_GOLDEN apontarem para os arquivos; ver tests/bench/golden-real.bench.cjs).
 * Os números impressos são da JVM do PC, NÃO de celular.
 */
class GeocodificadorRealTest {
    @Test fun paridadeEMedidasNoIndiceReal() {
        val rg = System.getenv("RADIAN_RGEO2"); val gd = System.getenv("RADIAN_GOLDEN"); assumeTrue(rg != null && gd != null)
        @Suppress("UNCHECKED_CAST") val golden = MiniJson.parse(File(gd!!).readText()) as Map<String, Any?>
        val rt = Runtime.getRuntime(); System.gc(); val h0 = rt.totalMemory() - rt.freeMemory()
        val t0 = System.nanoTime(); val idx = IndiceRgeo2.abrirArquivo(File(rg!!), 64); idx.municipio = golden["municipio"] as String; val g = Geocodificador(idx); val tAbrir = (System.nanoTime() - t0) / 1e6
        System.gc(); val h1 = rt.totalMemory() - rt.freeMemory()
        @Suppress("UNCHECKED_CAST") val casos = golden["casos"] as List<Map<String, Any?>>
        val dif = ArrayList<String>(); val t1 = System.nanoTime()
        for (c in casos) {
            @Suppress("UNCHECKED_CAST") val opc = c["opc"] as Map<String, Any?>; val reg = opc["regiao"] as? Map<String, Any?>
            val r = g.geocodificar(c["linha"] as String, Opcoes(regiao = reg?.let { (it["lat"] as Double) to (it["lon"] as Double) }))
            @Suppress("UNCHECKED_CAST") val e = c["res"] as Map<String, Any?>
            val a = listOf(r["ok"], r["motivo"], r["precisao"], r["nivel"]); val b = listOf(e["ok"], e["motivo"], e["precisao"], e["nivel"])
            var igual = a == b
            if (igual && r["ok"] == true) igual = Math.abs((r["lat"] as Double) - (e["lat"] as Double)) < 1e-9 && Math.abs((r["lon"] as Double) - (e["lon"] as Double)) < 1e-9
            if (!igual) dif.add("'${c["linha"]}': kt=$a js=$b")
        }
        val ms = (System.nanoTime() - t1) / 1e6; System.gc(); val h2 = rt.totalMemory() - rt.freeMemory()
        @Suppress("UNCHECKED_CAST") val js = golden["js"] as Map<String, Any?>
        println("REAL ruas=${idx.nr} enderecos=${idx.total} arquivoMB=${idx.tamanhoBytes / 1048576} | abrir ${"%.0f".format(tAbrir)} ms | heap após abrir +${(h1 - h0) / 1048576} MB, após ${casos.size} consultas +${(h2 - h0) / 1048576} MB | ${"%.2f".format(ms / casos.size)} ms/consulta (JS ${"%.2f".format((js["consultasMs"] as Double) / casos.size)}) | divergências ${dif.size}")
        assertTrue("${dif.size} divergências:\n" + dif.take(15).joinToString("\n"), dif.isEmpty())
    }
}
