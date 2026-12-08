package com.pacoteemato.app.geocoder

import java.io.File
import java.io.RandomAccessFile

/**
 * Ciclo de vida do Geocodificador nativo (ponte com o JavaScript, que continua sendo a referência e o plano B).
 * O JS entrega o pacote .rgeo2 em blocos UMA vez por versão; depois o arquivo fica em disco e é só mapeado em memória.
 * Pura JVM (sem Android) para ser testável.
 */
class GeoNativo(private val dir: File) {
    @Volatile var geo: Geocodificador? = null; private set
    @Volatile var indice: IndiceRgeo2? = null; private set
    @Volatile var ultimoErro: String? = null; private set
    var lru = 64
    private fun seguro(id: String) = id.replace(Regex("[^A-Za-z0-9._-]"), "_")
    private fun arq(id: String) = File(dir, seguro(id) + ".rgeo2")
    private fun meta(id: String) = File(dir, seguro(id) + ".meta")
    private fun tmp(id: String) = File(dir, seguro(id) + ".rgeo2.tmp")

    /** Já existe, com a mesma assinatura (versão+tamanho)? Então abre sem o JS reenviar nada. */
    @Synchronized fun pronto(id: String, assinatura: String): Boolean {
        if (!arq(id).exists() || !meta(id).exists() || meta(id).readText() != assinatura) return false
        return abrir(id)
    }
    /** Recebe um bloco do pacote (offset 0 recomeça o arquivo temporário). */
    @Synchronized fun gravar(id: String, offset: Long, dados: ByteArray): Boolean = try {
        dir.mkdirs(); val f = tmp(id); if (offset == 0L && f.exists()) f.delete()
        RandomAccessFile(f, "rw").use { it.seek(offset); it.write(dados) }; true
    } catch (e: Exception) { ultimoErro = "gravar: ${e.message}"; false }
    /** Conclui: confere o tamanho, troca o arquivo e abre mapeado. */
    @Synchronized fun fechar(id: String, assinatura: String, bytesEsperados: Long): Boolean {
        val t = tmp(id); if (!t.exists() || t.length() != bytesEsperados) { ultimoErro = "tamanho ${t.length()} != $bytesEsperados"; return false }
        geo = null; indice = null; arq(id).delete(); if (!t.renameTo(arq(id))) { ultimoErro = "renomear"; return false }
        meta(id).writeText(assinatura); return abrir(id)
    }
    private fun abrir(id: String): Boolean = try {
        val i = IndiceRgeo2.abrirArquivo(arq(id), lru); indice = i; geo = Geocodificador(i); ultimoErro = null; true
    } catch (e: Exception) { ultimoErro = "abrir: ${e.message}"; geo = null; indice = null; false }

    fun definirMunicipio(m: String?) { indice?.municipio = m }
    fun desligar() { geo = null; indice = null }

    /** `opcJson`: {cidade?, regiao?:{lat,lon}, localidade?}. Devolve o resultado em JSON (mesmo contrato do geocoder JS) ou null se não aberto. */
    fun geocodificar(linha: String, opcJson: String?): String? {
        val g = geo ?: return null
        @Suppress("UNCHECKED_CAST") val m = (if (opcJson.isNullOrBlank()) null else MiniJson.parse(opcJson)) as? Map<String, Any?>
        val reg = m?.get("regiao") as? Map<String, Any?>
        val o = Opcoes(localidade = m?.get("localidade") as? String, cidade = m?.get("cidade") as? String,
            regiao = if (reg != null && reg["lat"] is Double && reg["lon"] is Double) (reg["lat"] as Double) to (reg["lon"] as Double) else null)
        return g.geocodificarJson(linha, o)
    }
    fun info(): String { val i = indice; return if (i == null) "{\"aberto\":false,\"erro\":${MiniJson.escrever(ultimoErro)}}" else "{\"aberto\":true,\"ruas\":${i.nr},\"enderecos\":${i.total},\"arquivoBytes\":${i.tamanhoBytes},\"ruasEmCache\":${i.cacheTamanho()}}" }
}
