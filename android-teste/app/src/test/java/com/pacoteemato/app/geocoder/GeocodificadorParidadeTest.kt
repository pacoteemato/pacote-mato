package com.pacoteemato.app.geocoder

import org.junit.Assert.*
import org.junit.Test

/**
 * Paridade com a versão JavaScript (referência): índice sintético + 800 consultas cujas respostas foram geradas por
 * `node tests/gerar-golden-geocoder.cjs`. Qualquer divergência de ok/motivo/precisão/coordenadas/candidatos reprova.
 */
class GeocodificadorParidadeTest {
    private fun recurso(n: String) = javaClass.getResourceAsStream("/geocoder/$n")!!.readBytes()
    @Suppress("UNCHECKED_CAST") private val golden = MiniJson.parse(String(recurso("golden.json"), Charsets.UTF_8)) as Map<String, Any?>
    private fun indice() = IndiceRgeo2.abrir(recurso("indice.rgeo2")).also { it.municipio = golden["municipio"] as String }

    /** Compara árvores JSON; ausente == null; números com tolerância de 1e-9. */
    private fun igual(a: Any?, b: Any?, caminho: String, erros: MutableList<String>) {
        when {
            a is Number && b is Number -> if (Math.abs(a.toDouble() - b.toDouble()) > 1e-9) erros.add("$caminho: $a != $b")
            a is Map<*, *> && b is Map<*, *> -> for (k in (a.keys + b.keys).toSet()) igual(a[k], b[k], "$caminho.$k", erros)
            a is List<*> && b is List<*> -> { if (a.size != b.size) erros.add("$caminho: tamanho ${a.size} != ${b.size}") else a.indices.forEach { igual(a[it], b[it], "$caminho[$it]", erros) } }
            else -> if (a != b) erros.add("$caminho: $a != $b")
        }
    }

    @Test fun normalizacaoEInterpretacaoIguaisAoJs() {
        val erros = ArrayList<String>()
        @Suppress("UNCHECKED_CAST") for (c in golden["norm"] as List<Map<String, Any?>>) {
            val l = c["linha"] as String; val n = c["n"] as Map<String, Any?>; val e = c["e"] as Map<String, Any?>
            val kn = Texto.normalizarLogradouro(l); val ke = Texto.interpretarEndereco(l)
            if (kn.nucleo != n["nucleo"]) erros.add("nucleo '$l': ${kn.nucleo} != ${n["nucleo"]}")
            if (kn.tipo != n["tipo"]) erros.add("tipo '$l': ${kn.tipo} != ${n["tipo"]}")
            if (ke.logradouro != e["logradouro"]) erros.add("logradouro '$l': ${ke.logradouro} != ${e["logradouro"]}")
            if (ke.numero?.toDouble() != (e["numero"] as? Double)) erros.add("numero '$l': ${ke.numero} != ${e["numero"]}")
            if (ke.cep != e["cep"]) erros.add("cep '$l': ${ke.cep} != ${e["cep"]}")
        }
        assertTrue(erros.take(15).joinToString("\n"), erros.isEmpty())
    }

    @Test fun respostasIguaisAoJsEm800Consultas() {
        val g = Geocodificador(indice()); val erros = ArrayList<String>(); var n = 0
        @Suppress("UNCHECKED_CAST") for (c in golden["casos"] as List<Map<String, Any?>>) {
            val opc = c["opc"] as Map<String, Any?>; val reg = opc["regiao"] as? Map<String, Any?>
            val o = Opcoes(localidade = opc["localidade"] as? String, cidade = opc["cidade"] as? String, regiao = reg?.let { (it["lat"] as Double) to (it["lon"] as Double) })
            val r = g.geocodificar(c["linha"] as String, o); val e = ArrayList<String>(); igual(r, c["res"], "'" + c["linha"] + "'", e); erros += e; n++
        }
        assertTrue("${erros.size} divergências em $n consultas:\n" + erros.take(20).joinToString("\n"), erros.isEmpty())
    }

    @Test fun pontosDecodificadosSoSobDemandaECacheLimitado() {
        val i = IndiceRgeo2.abrir(recurso("indice.rgeo2"), lru = 3); assertEquals(0, i.cacheTamanho())
        for (r in 0 until 10) i.pontos(r); assertEquals(3, i.cacheTamanho())
        assertTrue(i.total > 1000 && i.pontos(0).isNotEmpty())
    }
}
