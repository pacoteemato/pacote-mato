package com.pacoteemato.app.geocoder

import org.junit.Assert.*
import org.junit.Test
import java.io.File

class GeoNativoTest {
    private val bytes = javaClass.getResourceAsStream("/geocoder/indice.rgeo2")!!.readBytes()
    private fun pasta() = File.createTempFile("geo", "").let { it.delete(); it.mkdirs(); it }

    private fun enviar(g: GeoNativo, id: String, sig: String): Boolean {
        var o = 0; val b = 4000
        while (o < bytes.size) { val fim = minOf(o + b, bytes.size); assertTrue(g.gravar(id, o.toLong(), bytes.copyOfRange(o, fim))); o = fim }
        return g.fechar(id, sig, bytes.size.toLong())
    }

    @Test fun enviaEmBlocosAbreMapeadoEReabreSemReenviar() {
        val d = pasta(); try {
            val g = GeoNativo(d); assertFalse(g.pronto("sp", "sp|1|${bytes.size}")); assertNull(g.geocodificar("Rua Harmonia, 10", null))
            assertTrue(enviar(g, "sp", "sp|1|${bytes.size}"))
            val r = MiniJson.parse(g.geocodificar("Rua Harmonia, 10", "{\"cidade\":\"São Paulo\",\"regiao\":{\"lat\":-23.55,\"lon\":-46.67}}")!!) as Map<*, *>
            assertNotNull(r["nivel"])
            // novo processo: o arquivo já existe com a mesma assinatura → abre sem receber nada
            val g2 = GeoNativo(d); assertTrue(g2.pronto("sp", "sp|1|${bytes.size}")); assertTrue(g2.info().contains("\"aberto\":true"))
            // versão nova do pacote → assinatura diferente → exige reenvio
            assertFalse(GeoNativo(d).pronto("sp", "sp|2|${bytes.size}"))
        } finally { d.deleteRecursively() }
    }

    @Test fun tamanhoErradoNaoSubstituiNemAbre() {
        val d = pasta(); try { val g = GeoNativo(d); assertTrue(g.gravar("x", 0, bytes.copyOf(100))); assertFalse(g.fechar("x", "s", bytes.size.toLong())); assertNull(g.geo) } finally { d.deleteRecursively() }
    }
}
