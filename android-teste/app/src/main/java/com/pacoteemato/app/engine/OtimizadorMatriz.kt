package com.pacoteemato.app.engine

/**
 * Porte em Kotlin do sequenciador `otimizarMatriz` de js/engine/radian-engine.js (vizinho mais próximo + Or-opt + 2-opt dirigido + ILS em 5 fases).
 * O JS segue como REFERÊNCIA: mesmo algoritmo, mesmas fases, mesmo gerador pseudo-aleatório (inclusive a perda de precisão do produto em double do JS).
 * Como a busca é limitada por tempo, duas execuções só são idênticas com o mesmo número de iterações; a comparação justa é custo × tempo (ver OtimizadorMatrizTest).
 * C é a matriz n×n linearizada (custos assimétricos). Índice 0 = início; 1..k paradas; n-1 = fim, se temFim.
 */
class ResultadoOtimizacao(val ordem: IntArray, val custo: Double, val ms: Long, val passes: Int, val iter: Int, val ganhos: Int)

object OtimizadorMatriz {
    class Opc(val limiteMs: Long = 3000, val ilsMs: Long = 0, val orMax: Int = 10, val semJanela: Boolean = false, val somenteVizinho: Boolean = false, val semente: Int = 0, val inicial: IntArray? = null)

    fun otimizar(C: DoubleArray, n: Int, temFim: Boolean, o: Opc = Opc(), relogio: () -> Long = { System.nanoTime() / 1_000_000 }): ResultadoOtimizacao {
        val t0 = relogio(); val k = n - 1 - (if (temFim) 1 else 0)
        fun c(a: Int, b: Int) = C[a * n + b]
        // solução inicial: vizinho mais próximo (desempate pelo menor índice) ou a ordem inicial dada
        val rl = 1 + k + (if (temFim) 1 else 0)
        val r = IntArray(rl); var len = 1
        if (o.inicial != null && o.inicial.size == k) { for (x in o.inicial) r[len++] = x }
        else { val livre = BooleanArray(n); for (i in 1..k) livre[i] = true; var at = 0
            for (s in 0 until k) { var b = -1; var bd = Double.POSITIVE_INFINITY
                for (j in 1..k) if (livre[j]) { val d = c(at, j); if (d < bd || (d == bd && j < b)) { bd = d; b = j } }
                livre[b] = false; r[len++] = b; at = b } }
        if (temFim) r[len++] = n - 1
        fun custo(): Double { var s = 0.0; for (i in 1 until rl) s += c(r[i - 1], r[i]); return s }
        fun ordemFinal(a: IntArray) = a.filter { it in 1..k }.toIntArray()
        if (o.somenteVizinho) return ResultadoOtimizacao(ordemFinal(r), custo(), relogio() - t0, 0, 0, 0)

        val L = if (temFim) rl - 1 else rl; var passes = 0
        val orMax0 = if (o.orMax > 0) o.orMax else 10; var orMax = orMax0
        val fw = DoubleArray(rl); val bw = DoubleArray(rl); val seg = IntArray(maxOf(orMax0, 3) + 1)
        fun refaz() { for (x in 1 until rl) { fw[x] = fw[x - 1] + c(r[x - 1], r[x]); bw[x] = bw[x - 1] + c(r[x], r[x - 1]) } }

        fun buscaLocal(tLim: Long, lo: Int = 1, hi: Int = L - 1) {
            val janela = lo > 1 || hi < L - 1; var melhorou = true
            while (melhorou && (tLim == Long.MAX_VALUE || relogio() - t0 < tLim)) {
                melhorou = false; passes++
                for (sl in 1..orMax) { var i = lo; while (i <= hi && i + sl - 1 < L) {
                    val p = r[i - 1]; val s0 = r[i]; val s1 = r[i + sl - 1]; val q = if (i + sl < rl) r[i + sl] else -1
                    val rem = c(p, s0) + (if (q != -1) c(s1, q) - c(p, q) else 0.0); var mg = 1e-9; var mp = -1
                    for (j in 0 until rl - 1) { if (j >= i - 1 && j <= i + sl - 1) continue; val u = r[j]; val v = r[j + 1]; val g = rem - (c(u, s0) + c(s1, v) - c(u, v)); if (g > mg) { mg = g; mp = j } }
                    if (mp >= 0) {
                        for (t in 0 until sl) seg[t] = r[i + t]
                        if (mp > i) { for (t in i + sl..mp) r[t - sl] = r[t]; for (t in 0 until sl) r[mp - sl + 1 + t] = seg[t] }
                        else { for (t in i - 1 downTo mp + 1) r[t + sl] = r[t]; for (t in 0 until sl) r[mp + 1 + t] = seg[t] }
                        melhorou = true
                    }
                    i++ } }
                refaz()
                var i = 1
                while (i < L - 1) { var j = i + 1
                    while (j < L) {
                        if (janela && !(i in lo..hi) && !(j in lo..hi)) { if (j < lo) { j = lo; continue } else break }
                        val a = r[i - 1]; val ri = r[i]; val rj = r[j]; val d = if (j + 1 < rl) r[j + 1] else -1
                        val antes = c(a, ri) + (fw[j] - fw[i]) + (if (d >= 0) c(rj, d) else 0.0)
                        val depois = c(a, rj) + (bw[j] - bw[i]) + (if (d >= 0) c(ri, d) else 0.0)
                        if (depois + 1e-9 < antes) { var l = i; var qq = j; while (l < qq) { val t = r[l]; r[l] = r[qq]; r[qq] = t; l++; qq-- }; refaz(); melhorou = true }
                        j++ }
                    i++ }
            }
        }
        buscaLocal(o.limiteMs)

        var iter = 0; var ganhos = 0
        if (o.ilsMs > 0 && k >= 8) {
            val inicio = r.copyOf(); var melhor = inicio; var melhorC = custo()
            class Fase(val w: Double, val janela: Boolean, val or: Int, val seed: Int, val reinicio: Boolean = false)
            val fases = if (o.semJanela) listOf(Fase(1.0, false, orMax0, 12345))
                else listOf(Fase(0.15, true, orMax0, 12345, true), Fase(0.15, true, 3, 22345, true), Fase(0.15, true, orMax0, 32345, true), Fase(0.2, false, 3, 777), Fase(0.35, true, orMax0, 99991))
            val tmp = IntArray(rl)
            fun rodar(base: IntArray, f: Fase): Pair<IntArray, Double> {
                // mesma aritmética do JS: (sd*1103515245 + 12345) em double, depois ToInt32 e máscara
                var sd = (f.seed + o.semente * 7919) and 0x7fffffff; orMax = f.or
                System.arraycopy(base, 0, r, 0, rl); var bestL = base.copyOf(); var bestC = custo(); val fimFase = relogio() + (o.ilsMs * f.w).toLong()
                fun rn(m: Int): Int { val d = sd.toDouble() * 1103515245.0 + 12345.0; sd = d.toLong().toInt() and 0x7fffffff; return sd % m }
                while (relogio() < fimFase) {
                    iter++; val W = minOf(k, 40); val a = 1 + rn(maxOf(1, L - 1 - W)); val i1 = a + 1 + rn(maxOf(1, W / 3)); val i2 = i1 + 1 + rn(maxOf(1, W / 3)); val i3 = minOf(L, i2 + 1 + rn(maxOf(1, W / 3)))
                    if (!(a < i1 && i1 < i2 && i2 < i3 && i3 <= L)) continue
                    // double-bridge: r[0,i1) + r[i2,i3) + r[i1,i2) + r[i3..]
                    var w = 0; for (t in 0 until i1) tmp[w++] = r[t]; for (t in i2 until i3) tmp[w++] = r[t]; for (t in i1 until i2) tmp[w++] = r[t]; for (t in i3 until rl) tmp[w++] = r[t]
                    System.arraycopy(tmp, 0, r, 0, rl)
                    if (f.janela) buscaLocal(Long.MAX_VALUE, maxOf(1, a - 3), minOf(L - 1, i3 + 3)) else buscaLocal(Long.MAX_VALUE)
                    val cc = custo(); if (cc + 1e-9 < bestC) { bestC = cc; bestL = r.copyOf(); ganhos++ } else System.arraycopy(bestL, 0, r, 0, rl)
                }
                return bestL to bestC
            }
            for (f in fases) { val (ord, cu) = rodar(if (f.reinicio) inicio else melhor, f); if (cu + 1e-9 < melhorC) { melhor = ord; melhorC = cu } }
            System.arraycopy(melhor, 0, r, 0, rl)
        }
        return ResultadoOtimizacao(ordemFinal(r), custo(), relogio() - t0, passes, iter, ganhos)
    }
}
