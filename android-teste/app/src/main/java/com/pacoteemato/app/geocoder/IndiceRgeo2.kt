package com.pacoteemato.app.geocoder

import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel

class Ponto(val numero: Int, val lat: Double, val lon: Double, val cep: String?, val bairro: String?, val fonte: String?)

class ListaInt { var a = IntArray(4); var n = 0
    fun add(x: Int) { if (n == a.size) a = a.copyOf(n * 2); a[n++] = x }
    fun toArray(): IntArray = a.copyOf(n) }

/**
 * Índice de endereços no formato .rgeo2 (mesmo arquivo do JavaScript), lido por MAPEAMENTO EM MEMÓRIA:
 * os offsets, as contagens e os pontos ficam no arquivo mapeado (páginas do sistema, descartáveis pelo Android) — não no heap.
 * No heap ficam só o diretório de ruas (nome/núcleo) e o cache LRU de ruas decodificadas.
 * Formato: u32 tamanhoCabeçalho | cabeçalho JSON | Int32[nr+1] offsets | Int32[nr] contagens | dados (varint/zigzag em delta), tudo little-endian.
 */
class IndiceRgeo2 private constructor(private val buf: ByteBuffer, lru: Int) {
    val nomes: Array<String>; val nucleos: Array<String>; val tipos: Array<String>; val bairros: List<String>
    val total: Int; val fonte: String?; val nr: Int
    private val oOff: Int; private val oCnt: Int; private val oDados: Int
    /** núcleo normalizado → índice da rua (em duplicata vale a última, como no Map do JS). */
    val porNucleo = LinkedHashMap<String, Int>()
    /** token → ruas que o contêm (na ordem de inserção, como no JS). */
    val porToken = LinkedHashMap<String, IntArray>()
    private val cache = object : LinkedHashMap<Int, List<Ponto>>(16, 0.75f, true) { override fun removeEldestEntry(e: MutableMap.MutableEntry<Int, List<Ponto>>?) = size > lru }
    var localidade: String = "pt-BR"
    var municipio: String? = null

    init {
        buf.order(ByteOrder.LITTLE_ENDIAN)
        val hl = buf.getInt(0); val cabBytes = ByteArray(hl); val d = buf.duplicate(); d.position(4); d.get(cabBytes, 0, hl)
        @Suppress("UNCHECKED_CAST") val cab = MiniJson.parse(String(cabBytes, Charsets.UTF_8)) as Map<String, Any?>
        municipio = cab["municipio"] as? String
        nr = (cab["nr"] as Double).toInt(); total = (cab["total"] as Double).toInt(); fonte = cab["fonte"] as? String
        @Suppress("UNCHECKED_CAST") val ruas = cab["ruas"] as List<List<Any?>>
        nomes = Array(nr) { ruas[it][0] as String }; nucleos = Array(nr) { ruas[it][1] as String }; tipos = Array(nr) { (ruas[it].getOrNull(2) as? String) ?: "" }
        @Suppress("UNCHECKED_CAST") bairros = (cab["bairros"] as List<String>)
        oOff = 4 + hl; oCnt = oOff + (nr + 1) * 4; oDados = oCnt + nr * 4
        for (i in 0 until nr) porNucleo[nucleos[i]] = i
        val tmp = LinkedHashMap<String, ListaInt>()
        for (i in porNucleo.values) for (t in LinkedHashSet(nucleos[i].split(' '))) tmp.getOrPut(t) { ListaInt() }.add(i)
        for ((k, v) in tmp) porToken[k] = v.toArray()
    }

    fun qtd(i: Int): Int = buf.getInt(oCnt + 4 * i)
    val tamanhoBytes: Int get() = buf.capacity()
    fun cacheTamanho(): Int = synchronized(cache) { cache.size }

    /** Decodifica os pontos de UMA rua (ordenados por bairro e número), com cache LRU. */
    fun pontos(i: Int): List<Ponto> {
        synchronized(cache) { cache[i]?.let { return it } }
        var p = oDados + buf.getInt(oOff + 4 * i); val n = qtd(i); val pts = ArrayList<Ponto>(n)
        var b = 0; var num = 0; var la = 0; var lo = 0; var cep = 0
        fun lerz(): Int { var x = 0; var s = 0; var c: Int; do { c = buf.get(p++).toInt() and 0xff; x = x or ((c and 127) shl s); s += 7 } while (c and 128 != 0); return (x ushr 1) xor -(x and 1) }
        for (k in 0 until n) { b += lerz(); num += lerz(); la += lerz(); lo += lerz(); cep += lerz()
            val bairro = bairros.getOrNull(b)?.takeIf { it.isNotEmpty() }
            pts.add(Ponto(num, la / 1e6, lo / 1e6, if (cep != 0) cep.toString().padStart(8, '0') else null, bairro, fonte)) }
        synchronized(cache) { cache[i] = pts }
        return pts
    }

    companion object {
        /** `bytes` já descompactado (o .rgeo2 é gravado em disco sem gzip para poder ser mapeado). */
        fun abrir(bytes: ByteBuffer, lru: Int = 64) = IndiceRgeo2(bytes, lru)
        fun abrir(bytes: ByteArray, lru: Int = 64) = IndiceRgeo2(ByteBuffer.wrap(bytes), lru)
        /** Mapeia o arquivo: o conteúdo não é copiado para o heap. */
        fun abrirArquivo(f: File, lru: Int = 64): IndiceRgeo2 {
            val raf = RandomAccessFile(f, "r"); val m = raf.channel.use { it.map(FileChannel.MapMode.READ_ONLY, 0, it.size()) }; raf.close(); return IndiceRgeo2(m, lru)
        }
    }
}
