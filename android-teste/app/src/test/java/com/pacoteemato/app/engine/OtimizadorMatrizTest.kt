package com.pacoteemato.app.engine

import com.pacoteemato.app.geocoder.MiniJson
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

class OtimizadorMatrizTest {
    private fun matriz(n: Int, seed: Int): DoubleArray {
        var s = seed; fun rnd(): Double { s = (s * 1103515245 + 12345) and 0x7fffffff; return s / 2147483647.0 }
        val x = DoubleArray(n) { rnd() }; val y = DoubleArray(n) { rnd() }; val C = DoubleArray(n * n)
        for (i in 0 until n) for (j in 0 until n) if (i != j) C[i * n + j] = Math.hypot(x[i] - x[j], y[i] - y[j]) * 10000 * (1.2 + 0.4 * rnd())
        return C
    }
    private fun custoSeq(C: DoubleArray, n: Int, ordem: IntArray, temFim: Boolean): Double {
        val seq = intArrayOf(0) + ordem + (if (temFim) intArrayOf(n - 1) else intArrayOf()); var s = 0.0; for (i in 1 until seq.size) s += C[seq[i - 1] * n + seq[i]]; return s
    }

    @Test fun ordemValidaCustoCorretoEMelhoraOVizinhoMaisProximo() {
        for (temFim in listOf(true, false)) for (n in listOf(10, 31, 62)) {
            val C = matriz(n, 7 + n); val k = n - 1 - (if (temFim) 1 else 0)
            val nn = OtimizadorMatriz.otimizar(C, n, temFim, OtimizadorMatriz.Opc(somenteVizinho = true))
            val ls = OtimizadorMatriz.otimizar(C, n, temFim, OtimizadorMatriz.Opc(limiteMs = 10_000))
            val ils = OtimizadorMatriz.otimizar(C, n, temFim, OtimizadorMatriz.Opc(limiteMs = 10_000, ilsMs = 300))
            for (r in listOf(nn, ls, ils)) { assertEquals((1..k).toList(), r.ordem.sorted()); assertEquals(custoSeq(C, n, r.ordem, temFim), r.custo, 1e-6) }
            assertTrue(ls.custo <= nn.custo + 1e-9); assertTrue(ils.custo <= ls.custo + 1e-9)
            if (n >= 31) assertTrue("busca local deve melhorar o vizinho mais próximo (n=$n)", ls.custo < nn.custo)
        }
    }

    @Test fun inicialDadaEPreservadaOuMelhorada() {
        val n = 40; val C = matriz(n, 3); val ini = (1..n - 2).toList().toIntArray()
        val r = OtimizadorMatriz.otimizar(C, n, true, OtimizadorMatriz.Opc(inicial = ini, limiteMs = 5000))
        assertEquals((1..n - 2).toList(), r.ordem.sorted()); assertTrue(r.custo <= custoSeq(C, n, ini, true) + 1e-9)
    }

    /** Só roda com RADIAN_OTIM apontando para a pasta de tests/bench/otimizador-matriz.bench.cjs. Imprime custo × tempo (JVM de PC, NÃO celular). */
    @Test fun paridadeEComparacaoComOJs() {
        val dir = System.getenv("RADIAN_OTIM"); assumeTrue(dir != null)
        @Suppress("UNCHECKED_CAST") val ref = MiniJson.parse(File(dir!!, "referencia.json").readText()) as Map<String, Any?>
        val ilsMs = (ref["ilsMs"] as Double).toLong()
        @Suppress("UNCHECKED_CAST") for (cs in ref["casos"] as List<Map<String, Any?>>) {
            val n = (cs["n"] as Double).toInt(); val bb = ByteBuffer.wrap(File(dir, "matriz-$n.bin").readBytes()).order(ByteOrder.LITTLE_ENDIAN)
            val C = DoubleArray(n * n) { bb.getDouble(it * 8) }
            val nn = OtimizadorMatriz.otimizar(C, n, true, OtimizadorMatriz.Opc(somenteVizinho = true)); assertEquals(cs["nn"] as Double, nn.custo, 1e-3)
            @Suppress("UNCHECKED_CAST") val b = cs["busca"] as Map<String, Any?>
            val ls = OtimizadorMatriz.otimizar(C, n, true, OtimizadorMatriz.Opc(limiteMs = 120_000))
            assertEquals("busca local converge ao mesmo custo do JS (n=$n)", b["custo"] as Double, ls.custo, 1e-3)
            @Suppress("UNCHECKED_CAST") assertEquals((b["ordem"] as List<Double>).map { it.toInt() }, ls.ordem.toList())
            @Suppress("UNCHECKED_CAST") val jsIls = cs["ils"] as List<Map<String, Any?>>
            val kt = (0..2).map { OtimizadorMatriz.otimizar(C, n, true, OtimizadorMatriz.Opc(limiteMs = ilsMs, ilsMs = ilsMs, semente = it)) }
            println("OTIM n=$n | busca local JS ${"%.0f".format(b["ms"] as Double)} ms, Kotlin ${ls.ms} ms (mesmo custo ${"%.0f".format(ls.custo)}) | ILS ${ilsMs} ms: custo JS ${jsIls.joinToString("/") { "%.0f".format(it["custo"] as Double) }} (média ${"%.0f".format(jsIls.map { it["custo"] as Double }.average())}, ${jsIls.map { (it["iter"] as Double).toInt() }.average().toInt()} it) × Kotlin ${kt.joinToString("/") { "%.0f".format(it.custo) }} (média ${"%.0f".format(kt.map { it.custo }.average())}, ${kt.map { it.iter }.average().toInt()} it)")
        }
    }
}
