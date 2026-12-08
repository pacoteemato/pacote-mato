package com.pacoteemato.app.geocoder

import java.text.Normalizer
import java.util.Locale

/** Pacote de localidade: como cada país escreve tipo de via, títulos, ordem número/rua e código postal. País novo = novo pacote, o motor não conhece país nenhum. */
class Localidade(
    val id: String, val tipoSufixo: Boolean, val numeroAntes: Boolean, val tipos: Map<String, String>, val titulos: Map<String, String>,
    val stop: Set<String>, val postal: Regex?, val postalNormaliza: (MatchResult) -> String
)

object Localidades {
    private val pt = Localidade("pt-BR", false, false, emptyMap(), emptyMap(), emptySet(), Regex("\\b(\\d{5})-?(\\d{3})\\b")) { it.groupValues[1] + it.groupValues[2] }
    private val en = Localidade("en", true, true,
        mapOf("st" to "street", "street" to "street", "ave" to "avenue", "av" to "avenue", "avenue" to "avenue", "rd" to "road", "road" to "road", "blvd" to "boulevard", "boulevard" to "boulevard", "ln" to "lane", "lane" to "lane", "dr" to "drive", "drive" to "drive", "ct" to "court", "court" to "court", "pl" to "place", "place" to "place", "hwy" to "highway", "highway" to "highway", "way" to "way", "cres" to "crescent", "crescent" to "crescent", "sq" to "square", "square" to "square", "ter" to "terrace", "terrace" to "terrace", "pkwy" to "parkway", "parkway" to "parkway"),
        mapOf("n" to "north", "s" to "south", "e" to "east", "w" to "west", "ne" to "northeast", "nw" to "northwest", "se" to "southeast", "sw" to "southwest", "mt" to "mount", "ft" to "fort", "st" to "saint"),
        setOf("the", "of"), Regex("\\b(\\d{5})(?:-(\\d{4}))?\\b|\\b([A-Z]{1,2}\\d[A-Z\\d]?)\\s*(\\d[A-Z]{2})\\b", RegexOption.IGNORE_CASE)
    ) { m -> val g = m.groups; (if (g[1] != null) g[1]!!.value else (g[3]?.value ?: "") + (g[4]?.value ?: "")).uppercase(Locale.ROOT) }
    private val es = Localidade("es", false, false,
        mapOf("c" to "calle", "calle" to "calle", "cl" to "calle", "av" to "avenida", "avda" to "avenida", "avenida" to "avenida", "pza" to "plaza", "plaza" to "plaza", "ps" to "paseo", "paseo" to "paseo", "cra" to "carrera", "carrera" to "carrera", "cll" to "calle", "ctra" to "carretera", "carretera" to "carretera"),
        mapOf("dr" to "doctor", "gral" to "general", "pdte" to "presidente", "sta" to "santa", "sto" to "santo"),
        setOf("de", "del", "la", "las", "el", "los", "y"), Regex("\\b(\\d{4,5})\\b")) { it.groupValues[1] }
    private val fr = Localidade("fr", false, true,
        mapOf("r" to "rue", "rue" to "rue", "av" to "avenue", "ave" to "avenue", "avenue" to "avenue", "bd" to "boulevard", "bld" to "boulevard", "boulevard" to "boulevard", "pl" to "place", "place" to "place", "all" to "allee", "allee" to "allee", "imp" to "impasse", "impasse" to "impasse", "ch" to "chemin", "chemin" to "chemin", "qu" to "quai", "quai" to "quai", "rte" to "route", "route" to "route"),
        mapOf("st" to "saint", "ste" to "sainte", "dr" to "docteur", "gal" to "general", "pdt" to "president", "mal" to "marechal"),
        setOf("de", "du", "des", "la", "le", "les", "l", "d"), Regex("\\b(\\d{5})\\b")) { it.groupValues[1] }
    private val it_ = Localidade("it", false, false,
        mapOf("v" to "via", "via" to "via", "vle" to "viale", "viale" to "viale", "p" to "piazza", "pza" to "piazza", "piazza" to "piazza", "c" to "corso", "cso" to "corso", "corso" to "corso", "vic" to "vicolo", "vicolo" to "vicolo", "l" to "largo", "largo" to "largo", "str" to "strada", "strada" to "strada"),
        mapOf("s" to "san", "sn" to "san", "sta" to "santa", "dr" to "dottor", "gen" to "generale"),
        setOf("di", "del", "della", "dei", "delle", "degli", "dello", "e"), Regex("\\b(\\d{5})\\b")) { it.groupValues[1] }
    private val registro = HashMap<String, Localidade>().apply { put("pt-BR", pt); put("pt", pt); put("en", en); put("en-US", en); put("en-GB", en); put("es", es); put("fr", fr); put("fr-FR", fr); put("it", it_); put("it-IT", it_) }
    fun obter(id: String?): Localidade = registro[id ?: "pt-BR"] ?: registro[(id ?: "").split('-')[0]] ?: pt
    fun registrar(l: Localidade) { registro[l.id] = l }
}

class Norm(val tipo: String?, val nucleo: String, val tokens: List<String>)
class Endereco(val logradouro: String, val numero: Int?, val cep: String?, val resto: List<String>)

/** Normalização e interpretação de endereços — porte fiel de `js/geocoder/radian-geocoder.js` (a versão JS é a referência). */
object Texto {
    private val COMB = Regex("[\u0300-\u036f]")
    private val ESP = Regex("[\\s\u00a0]+")
    private val PONTUA_PT = Regex("[.,;:()º°ª]")
    private val PONTUA_GEN = Regex("[.,;:()]")
    private val TRACOS = Regex("[-–—/]")

    private val TIPOS: Map<String, String> = linkedMapOf("r" to "rua", "rua" to "rua", "av" to "avenida", "avenida" to "avenida", "al" to "alameda", "alameda" to "alameda", "tv" to "travessa", "trav" to "travessa", "travessa" to "travessa", "pc" to "praca", "pca" to "praca", "praca" to "praca", "est" to "estrada", "estr" to "estrada", "estrada" to "estrada", "rod" to "rodovia", "rodovia" to "rodovia", "lg" to "largo", "lgo" to "largo", "largo" to "largo", "vl" to "vila", "viela" to "viela", "bc" to "beco", "beco" to "beco", "pq" to "parque", "parque" to "parque", "jd" to "jardim", "jardim" to "jardim", "cj" to "conjunto", "cond" to "condominio")
    private val TITULOS = mapOf("dr" to "doutor", "dra" to "doutora", "prof" to "professor", "profa" to "professora", "cel" to "coronel", "gal" to "general", "cap" to "capitao", "ten" to "tenente", "mal" to "marechal", "eng" to "engenheiro", "pe" to "padre", "pres" to "presidente", "sta" to "santa", "sto" to "santo", "sao" to "sao", "s" to "sao", "n" to "nossa", "ns" to "nossa", "sra" to "senhora", "vis" to "visconde", "bar" to "barao", "min" to "ministro", "des" to "desembargador", "dep" to "deputado", "vereador" to "vereador", "ver" to "vereador", "cons" to "conselheiro")
    private val STOP = setOf("de", "da", "do", "das", "dos", "e")
    private val CEP_RE = Regex("\\b(\\d{5})-?(\\d{3})\\b")
    private val SPLIT_PT = Regex("\\s*[,;–—-]\\s+|\\s*,\\s*")
    private val SPLIT_GEN = Regex("\\s*[,;]\\s*")
    private val NUM_FIM = Regex("^(.*?)[\\s,]+(?:n[º°o.]?\\s*)?(\\d{1,5})\\s*([a-z]?)\\s*$", RegexOption.IGNORE_CASE)
    private val NUM_RESTO = Regex("^(?:n[º°o.]?\\s*)?(\\d{1,5})(?:\\b|$)", RegexOption.IGNORE_CASE)
    private val SEM_NUM = Regex("\\bs/?n\\b|sem numero|sem número", RegexOption.IGNORE_CASE)
    private val GEN_ANTES = Regex("^(\\d{1,6})[a-z]?\\s+(.+)$", RegexOption.IGNORE_CASE)
    private val GEN_DEPOIS = Regex("^(.*?)[\\s,]+(?:n[º°o.]?\\s*)?(\\d{1,6})\\s*[a-z]?\\s*$", RegexOption.IGNORE_CASE)

    fun semAcentoMin(t: String): String = Normalizer.normalize(t.lowercase(Locale.ROOT), Normalizer.Form.NFD).replace(COMB, "")
    /** Para comparar cidade/bairro: sem acento e em maiúsculas. */
    fun semAcento(t: String?): String = Normalizer.normalize(t ?: "", Normalizer.Form.NFD).replace(COMB, "").uppercase(Locale.ROOT)

    fun normalizarLogradouro(txt: String?, loc: String? = null): Norm {
        val L = Localidades.obter(loc); if (L.id != "pt-BR") return normalizarGenerico(txt, L)
        val s = semAcentoMin(txt ?: "").replace(PONTUA_PT, " ").replace(TRACOS, " ").replace(ESP, " ").trim()
        val toks = s.split(' ').filter { it.isNotEmpty() }.toMutableList(); var tipo: String? = null
        // tipo colado ao nome ("RuaHarmonia"): separa quando o resto tem ≥ 3 letras
        if (toks.isNotEmpty() && !TIPOS.containsKey(toks[0])) for (k in TIPOS.keys) if (k.length >= 3 && toks[0].startsWith(k) && toks[0].length - k.length >= 3) { val r = toks[0].substring(k.length); toks[0] = k; toks.add(1, r); break }
        if (toks.isNotEmpty() && TIPOS.containsKey(toks[0])) tipo = TIPOS[toks.removeAt(0)]
        else if (toks.size > 1 && toks[0].length >= 2) { val t0 = toks[0]; for (k in TIPOS.keys) if (k.length >= 3 && Math.abs(k.length - t0.length) <= 1 && lev(t0, k, 1) <= 1) { tipo = TIPOS[k]; toks.removeAt(0); break } }
        val nuc = toks.map { TITULOS[it] ?: it }.filter { it !in STOP }
        return Norm(tipo, nuc.joinToString(" "), nuc)
    }

    private fun normalizarGenerico(txt: String?, L: Localidade): Norm {
        val s = semAcentoMin(txt ?: "").replace(PONTUA_GEN, " ").replace(TRACOS, " ").replace(ESP, " ").trim()
        val toks = s.split(' ').filter { it.isNotEmpty() }.toMutableList(); var tipo: String? = null
        if (L.tipoSufixo) { if (toks.size > 1 && L.tipos.containsKey(toks.last())) tipo = L.tipos[toks.removeAt(toks.size - 1)] } else if (toks.isNotEmpty() && L.tipos.containsKey(toks[0])) tipo = L.tipos[toks.removeAt(0)]
        val nuc = toks.map { L.titulos[it] ?: it }.filter { it !in L.stop }
        return Norm(tipo, nuc.joinToString(" "), nuc)
    }

    /** Extrai logradouro, número e CEP/código postal de uma linha livre: "Rua X, 123 apto 4 - Bairro, 05413-010". */
    fun interpretarEndereco(linha: String?, loc: String? = null): Endereco {
        val L = Localidades.obter(loc); if (L.id != "pt-BR") return interpretarGenerico(linha, L)
        var s = (linha ?: "").trim(); val cepM = CEP_RE.find(s); val cep = cepM?.let { it.groupValues[1] + it.groupValues[2] }; if (cepM != null) s = s.replaceFirst(cepM.value, " ")
        val partes = SPLIT_PT.split(s).map { it.trim() }.filter { it.isNotEmpty() }
        var logradouro = partes.firstOrNull() ?: ""; var numero: Int? = null; val resto = if (partes.size > 1) partes.subList(1, partes.size) else emptyList()
        val m = NUM_FIM.find(logradouro)
        if (m != null) { logradouro = m.groupValues[1]; numero = m.groupValues[2].toInt() }
        else for (p in resto) { val n = NUM_RESTO.find(p); if (n != null) { numero = n.groupValues[1].toInt(); break } }
        if (SEM_NUM.containsMatchIn(linha ?: "")) numero = null
        return Endereco(logradouro, numero, cep, resto)
    }

    private fun interpretarGenerico(linha: String?, L: Localidade): Endereco {
        var s = (linha ?: "").trim(); val pm = L.postal?.find(s); val cep = pm?.let { L.postalNormaliza(it) }; if (pm != null) s = s.replaceFirst(pm.value, " ")
        val partes = SPLIT_GEN.split(s).map { it.trim() }.filter { it.isNotEmpty() }; var logradouro = partes.firstOrNull() ?: ""; var numero: Int? = null; val resto = if (partes.size > 1) partes.subList(1, partes.size) else emptyList()
        val m = if (L.numeroAntes) GEN_ANTES.find(logradouro) else GEN_DEPOIS.find(logradouro)
        if (m != null) { if (L.numeroAntes) { numero = m.groupValues[1].toInt(); logradouro = m.groupValues[2] } else { logradouro = m.groupValues[1]; numero = m.groupValues[2].toInt() } }
        return Endereco(logradouro, numero, cep, resto)
    }

    fun lev(a: String, b: String, max: Int): Int {
        if (Math.abs(a.length - b.length) > max) return max + 1
        val dp = IntArray(b.length + 1) { it }
        for (i in 1..a.length) { var prev = dp[0]; dp[0] = i; var melhor = dp[0]
            for (j in 1..b.length) { val t = dp[j]; dp[j] = minOf(dp[j] + 1, dp[j - 1] + 1, prev + (if (a[i - 1] == b[j - 1]) 0 else 1)); prev = t; if (dp[j] < melhor) melhor = dp[j] }
            if (melhor > max) return max + 1 }
        return dp[b.length]
    }

    /** Damerau-Levenshtein (transposição adjacente = 1 edição) com corte em `max`. */
    fun damerau(a: String, b: String, max: Int): Int {
        val la = a.length; val lb = b.length; if (Math.abs(la - lb) > max) return max + 1
        var p2 = IntArray(lb + 1); var p1 = IntArray(lb + 1) { it }
        for (i in 1..la) { val c = IntArray(lb + 1); c[0] = i; var min = i
            for (j in 1..lb) { var v = minOf(p1[j] + 1, c[j - 1] + 1, p1[j - 1] + (if (a[i - 1] == b[j - 1]) 0 else 1))
                if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) v = minOf(v, p2[j - 2] + 1)
                c[j] = v; if (v < min) min = v }
            if (min > max) return max + 1
            p2 = p1; p1 = c }
        return p1[lb]
    }

    fun trigramas(s: String): List<String> { val p = "^$s$"; val o = ArrayList<String>(p.length); var i = 0; while (i + 3 <= p.length) { o.add(p.substring(i, i + 3)); i++ }; return o }

    fun dist(la1: Double, lo1: Double, la2: Double, lo2: Double): Double { val r = Math.PI / 180; val x = Math.pow(Math.sin((la2 - la1) * r / 2), 2.0) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.pow(Math.sin((lo2 - lo1) * r / 2), 2.0); return 12742000 * Math.asin(Math.sqrt(x)) }
}
