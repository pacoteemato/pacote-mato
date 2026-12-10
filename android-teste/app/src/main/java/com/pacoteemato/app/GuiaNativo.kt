package com.pacoteemato.app

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Guia de navegação NATIVO (Kotlin puro, sem Android: testável na JVM).
 * Recebe a rota já calculada (polilinha + frases das manobras + paradas) e, a cada posição do GPS, informa o que falar,
 * se saiu da rota e se chegou a uma parada. Roda dentro do serviço em primeiro plano: continua com a tela bloqueada.
 * Não recalcula rota (isso é do Engine): ao detectar desvio apenas avisa; a interface/Engine entrega a nova rota via [GuiaNativo] novo.
 */
class GuiaNativo(
    private val pts: DoubleArray,                 // lat0, lon0, lat1, lon1, ...
    private val manobras: List<Manobra>,
    private val paradas: List<ParadaGuia>,
) {
    data class Manobra(val idx: Int, val frase: String)
    data class ParadaGuia(val id: String, val lat: Double, val lon: Double)
    sealed class Evento {
        data class Fala(val texto: String, val chave: String, val urgente: Boolean = false) : Evento()
        data class Desvio(val distM: Double) : Evento()
        data class Chegada(val paradaId: String) : Evento()
        object NaRota : Evento()
    }

    private val n = pts.size / 2
    private val cum = DoubleArray(n)
    private val falado = HashSet<String>()
    private val chegou = HashSet<String>()
    private var seg = 0
    private var foraSeguidos = 0
    private var desvioAvisado = false
    var progressoM = 0.0; private set
    var distRotaM = 0.0; private set

    init { for (i in 1 until n) cum[i] = cum[i - 1] + dist(lat(i - 1), lon(i - 1), lat(i), lon(i)) }

    private fun lat(i: Int) = pts[2 * i]
    private fun lon(i: Int) = pts[2 * i + 1]
    val comprimentoM: Double get() = if (n > 0) cum[n - 1] else 0.0

    /** Projeta no segmento [i,i+1]: devolve (distância ao segmento em m, posição ao longo em m). */
    private fun proj(i: Int, la: Double, lo: Double): Pair<Double, Double> {
        val k = 111320.0 * cos(Math.toRadians(la))
        val ax = (lon(i) - lo) * k; val ay = (lat(i) - la) * 110540.0
        val bx = (lon(i + 1) - lo) * k; val by = (lat(i + 1) - la) * 110540.0
        val dx = bx - ax; val dy = by - ay; val l2 = dx * dx + dy * dy
        val t = if (l2 == 0.0) 0.0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / l2))
        val px = ax + t * dx; val py = ay + t * dy
        return Pair(hypot(px, py), cum[i] + t * sqrt(l2))
    }
    private fun sqrt(v: Double) = Math.sqrt(v)

    fun atualizar(la: Double, lo: Double, acc: Double, velMs: Double): List<Evento> {
        val ev = ArrayList<Evento>()
        if (n >= 2) {
            // procura perto do progresso; se estiver longe, varre tudo (recuperação após perda de GPS/app dormindo)
            var melhor = Double.MAX_VALUE; var pos = progressoM; var s = seg
            val de = max(0, seg - 5); val ate = min(n - 2, seg + 80)
            for (i in de..ate) { val (d, p) = proj(i, la, lo); if (d < melhor) { melhor = d; pos = p; s = i } }
            if (melhor > 60.0) for (i in 0 until n - 1) { val (d, p) = proj(i, la, lo); if (d < melhor - 5) { melhor = d; pos = p; s = i } }
            seg = s; distRotaM = melhor
            if (pos >= progressoM - 30) progressoM = max(progressoM, pos) else progressoM = pos // recuo grande = voltou ao trecho anterior
            val limDesvio = max(40.0, 2.5 * (if (acc > 0) acc else 20.0))
            if (melhor > limDesvio) {
                foraSeguidos++
                if (foraSeguidos >= 3 && !desvioAvisado) { desvioAvisado = true; ev.add(Evento.Fala("Você saiu da rota.", "desvio", true)); ev.add(Evento.Desvio(melhor)) }
                else if (desvioAvisado && foraSeguidos % 45 == 0) ev.add(Evento.Desvio(melhor)) // continua fora: nova chance de recalcular, sem repetir a fala
            } else if (melhor < 25.0) { if (desvioAvisado) ev.add(Evento.NaRota); foraSeguidos = 0; desvioAvisado = false }
            if (!desvioAvisado) falarManobra(velMs, ev)
        }
        for (p in paradas) {
            if (chegou.contains(p.id)) continue
            val d = dist(la, lo, p.lat, p.lon)
            if (d <= 120.0 && falado.add("perto:" + p.id)) ev.add(Evento.Fala("Seu destino está próximo.", "parada:" + p.id + ":perto"))
            if (d <= 30.0) { chegou.add(p.id); ev.add(Evento.Fala("Você chegou ao destino.", "parada:" + p.id + ":chegou", true)); ev.add(Evento.Chegada(p.id)) }
        }
        return ev
    }

    private fun limites(velMs: Double): Triple<Double, Double, Double> {
        val kmh = max(0.0, velMs) * 3.6
        return when { kmh >= 70 -> Triple(430.0, 170.0, 65.0); kmh >= 45 -> Triple(360.0, 140.0, 50.0); kmh >= 20 -> Triple(310.0, 115.0, 40.0); else -> Triple(220.0, 90.0, 30.0) }
    }

    private fun natural(d: Double): Int = if (d < 80) max(20, (d / 10).roundToInt() * 10) else if (d < 180) (d / 20).roundToInt() * 20 else (d / 50).roundToInt() * 50

    private fun falarManobra(velMs: Double, ev: MutableList<Evento>) {
        val m = manobras.firstOrNull { it.idx in 0 until n && cum[it.idx] - progressoM > -10.0 } ?: return
        val d = cum[m.idx] - progressoM
        val (longe, perto, agora) = limites(velMs)
        val id = m.idx.toString()
        when {
            d <= agora -> if (falado.add("m:$id:agora")) { falado.add("m:$id:perto"); falado.add("m:$id:longe"); ev.add(Evento.Fala(m.frase, "m:$id:agora", true)) }
            d <= perto -> if (falado.add("m:$id:perto")) { falado.add("m:$id:longe"); ev.add(Evento.Fala("Em ${natural(d)} metros, ${m.frase}", "m:$id:perto")) }
            d <= longe -> if (falado.add("m:$id:longe")) ev.add(Evento.Fala("Em ${natural(d)} metros, ${m.frase}", "m:$id:longe"))
        }
    }

    companion object {
        fun dist(a: Double, b: Double, c: Double, d: Double): Double {
            val r = Math.PI / 180; val x = Math.sin((c - a) * r / 2).let { it * it } + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2).let { it * it }
            return 12742000.0 * Math.asin(min(1.0, Math.sqrt(x)))
        }
    }
}
