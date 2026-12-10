package com.pacoteemato.app

import org.junit.Assert.*
import org.junit.Test

class GuiaNativoTest {
    // Rua reta para o norte com ~1 km (lon fixa), pontos a cada ~111 m; curva (manobra) no ponto 7.
    private val pts = DoubleArray(22) { if (it % 2 == 0) -23.5 + (it / 2) * 0.001 else -46.6 }
    private fun guia() = GuiaNativo(pts, listOf(GuiaNativo.Manobra(7, "vire à direita na Rua X")), listOf(GuiaNativo.ParadaGuia("p1", -23.5 + 10 * 0.001, -46.6)))
    private fun falas(e: List<GuiaNativo.Evento>) = e.filterIsInstance<GuiaNativo.Evento.Fala>().map { it.texto }

    @Test fun anunciaManobraEmTresFasesUmaVezCada() {
        val g = guia(); val todas = ArrayList<String>()
        for (i in 0..70) todas += falas(g.atualizar(-23.5 + i * 0.0001, -46.6, 5.0, 8.0))
        val m = todas.filter { it.contains("vire à direita") }
        assertEquals(m.toString(), 3, m.size)             // longe, perto, agora — cada uma uma vez
        assertTrue(m.last() == "vire à direita na Rua X")
    }

    @Test fun detectaDesvioSoDepoisDeVariosFixesEAvisaUmaVez() {
        val g = guia(); g.atualizar(-23.5, -46.6, 5.0, 8.0)
        val ev = ArrayList<GuiaNativo.Evento>()
        for (i in 1..6) ev += g.atualizar(-23.5 + 0.0005, -46.598, 5.0, 8.0)   // ~200 m para o lado
        assertEquals(1, ev.count { it is GuiaNativo.Evento.Desvio })
        assertTrue(falas(ev).contains("Você saiu da rota."))
        // continua fora: pede novo recálculo de tempos em tempos, sem repetir a fala
        val depois = ArrayList<GuiaNativo.Evento>(); for (i in 1..90) depois += g.atualizar(-23.5 + 0.0005, -46.598, 5.0, 8.0)
        assertEquals(2, depois.count { it is GuiaNativo.Evento.Desvio })
        assertTrue(depois.none { it is GuiaNativo.Evento.Fala && it.chave == "desvio" })
        val volta = g.atualizar(-23.5 + 0.0006, -46.6, 5.0, 8.0)
        assertTrue(volta.any { it is GuiaNativo.Evento.NaRota })
    }

    @Test fun desvioNaoDisparaComUmFixRuimIsolado() {
        val g = guia(); g.atualizar(-23.5, -46.6, 5.0, 8.0)
        val ev = g.atualizar(-23.5 + 0.0005, -46.598, 5.0, 8.0) + g.atualizar(-23.5 + 0.0006, -46.6, 5.0, 8.0)
        assertTrue(ev.none { it is GuiaNativo.Evento.Desvio })
    }

    @Test fun chegadaNaParadaUmaVezEProgressoSeRecuperaAposSalto() {
        val g = guia(); val ev = ArrayList<GuiaNativo.Evento>()
        g.atualizar(-23.5, -46.6, 5.0, 8.0)
        for (i in 0..2) ev += g.atualizar(-23.5 + 0.0099 + i * 0.00001, -46.6, 5.0, 3.0)   // dá um salto (app dormindo) direto para perto do fim
        assertEquals(1, ev.count { it is GuiaNativo.Evento.Chegada })
        assertTrue(g.progressoM > 900)                        // recuperou o progresso sem passar por todos os segmentos
    }
}
