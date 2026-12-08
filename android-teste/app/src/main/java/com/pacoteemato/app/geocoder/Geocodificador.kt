package com.pacoteemato.app.geocoder

import java.math.BigDecimal
import java.math.RoundingMode

class Opcoes(
    val localidade: String? = null, val cidade: String? = null, val regiao: Pair<Double, Double>? = null,
    val excluir: ((Ponto) -> Boolean)? = null, val gapHomonimo: Double = 1500.0, val raioHomonimo: Double = 300.0,
    val maxIntervalo: Int = 60, val maxDistInterp: Double = 250.0
)

private class Cand(val lat: Double, val lon: Double, val rua: String, val bairro: String? = null, val cep: String? = null, val numero: Int? = null)
private class Cr(val r: Int, val score: Double)

/** Índice de trigramas (com bordas) sobre chaves: busca aproximada sem varrer tudo. Listas de ids em IntArray (menos heap que listas de strings). */
private class Tri(val chaves: List<String>) {
    val mapa = HashMap<String, IntArray>(); private val cont = IntArray(chaves.size); private val tocados = ListaInt()
    init { val tmp = HashMap<String, ListaInt>(); chaves.forEachIndexed { i, k -> for (g in LinkedHashSet(Texto.trigramas(k))) tmp.getOrPut(g) { ListaInt() }.add(i) }; for ((g, l) in tmp) mapa[g] = l.toArray() }
    /** Chaves a até `max` edições (Damerau) de q, na ordem do primeiro toque (igual ao JS); filtra por trigramas em comum antes de calcular a distância. */
    fun vizinhos(q: String, max: Int): List<Pair<Int, Int>> {
        val gs = LinkedHashSet(Texto.trigramas(q)); tocados.n = 0
        for (g in gs) mapa[g]?.let { for (k in it) { if (cont[k] == 0) tocados.add(k); cont[k]++ } }
        val min = maxOf(1, gs.size - 3 * max); val out = ArrayList<Pair<Int, Int>>()
        for (x in 0 until tocados.n) { val k = tocados.a[x]; val c = cont[k]; cont[k] = 0
            if (c < min || Math.abs(chaves[k].length - q.length) > max) continue
            val d = Texto.damerau(q, chaves[k], max); if (d <= max) out.add(k to d) }
        return out
    }
}

/**
 * Geocodificador nativo: mesma lógica e mesmas regras do `radian-geocoder.js` (a referência), sobre o índice .rgeo2 mapeado em memória.
 * Nunca inventa coordenada; precisão sempre declarada; CEP/bairro só desempatam; rua homônima ou CEP divergente → pede confirmação.
 */
class Geocodificador(private val idx: IndiceRgeo2) {
    private val triToken: Tri by lazy { Tri(idx.porToken.keys.toList()) }
    private val triRua: Tri by lazy { Tri(idx.porNucleo.keys.toList()) }
    private val tokensLista: List<String> by lazy { idx.porToken.keys.toList() }
    private val nucleosLista: List<String> by lazy { idx.porNucleo.keys.toList() }
    private val ruaPorPos: IntArray by lazy { idx.porNucleo.values.toIntArray() }

    private fun r2(x: Double) = BigDecimal(x).setScale(2, RoundingMode.HALF_UP).toDouble()
    private fun r1(x: Double) = BigDecimal(x).setScale(1, RoundingMode.HALF_UP).toDouble()
    private fun dist(a: Cand, la: Double, lo: Double) = Texto.dist(a.lat, a.lon, la, lo)
    private fun dist(a: Ponto, b: Ponto) = Texto.dist(a.lat, a.lon, b.lat, b.lon)

    private fun corrigirTokens(toks: List<String>): List<String> {
        val mapped = toks.map { t ->
            if (idx.porToken.containsKey(t) || t.length < 4 || t.any { it in '0'..'9' }) t else {
                val max = if (t.length >= 8) 2 else 1; var melhor: String? = null; var bd = max + 1; var empate = false
                for ((k, d) in triToken.vizinhos(t, max)) { val w = tokensLista[k]; if (d < bd) { bd = d; melhor = w; empate = false } else if (d == bd && melhor != w) empate = true }
                if (melhor != null && !empate) melhor else t } }
        return mapped.filter { t -> mapped.size < 2 || t.length > 3 || idx.porToken.containsKey(t) } // palavra curta desconhecida é ruído
    }

    private fun candidatasRua(n: Norm): List<Cr> {
        idx.porNucleo[n.nucleo]?.let { return listOf(Cr(it, 1.0)) }
        val toksQ = corrigirTokens(n.tokens); val cont = LinkedHashMap<Int, Int>()
        for (t in toksQ) idx.porToken[t]?.let { for (r in it) cont[r] = (cont[r] ?: 0) + 1 }
        val saida = ArrayList<Cr>()
        for ((r, c) in cont) { val tr = idx.nucleos[r].split(' '); val uni = LinkedHashSet<String>().apply { addAll(tr); addAll(toksQ) }.size; val j = c.toDouble() / uni; if (j >= 0.6) saida.add(Cr(r, j * 0.9)) }
        if (saida.isEmpty() && n.nucleo.length >= 4) { val max = if (n.nucleo.length >= 6) 2 else 1; for ((k, d) in triRua.vizinhos(n.nucleo, max)) saida.add(Cr(ruaPorPos[k], 0.85 - 0.1 * d)) } // erro de digitação (Damerau + trigramas)
        return saida.sortedByDescending { it.score }.take(3)
    }

    /** Representantes dos trechos separados por mais de `gap` metros: ruas homônimas ou trechos desconexos. */
    private fun grupos(pts: List<Ponto>, gap: Double): List<Ponto> {
        val cel = gap / 111000.0; val m = LinkedHashMap<String, Ponto>(); val cx = HashMap<String, LongArray>()
        for (p in pts) { val x = Math.floor(p.lat / cel).toLong(); val y = Math.floor(p.lon / cel).toLong(); val k = "$x:$y"; if (!m.containsKey(k)) { m[k] = p; cx[k] = longArrayOf(x, y) } }
        val pai = HashMap<String, String>(); fun f(k0: String): String { var k = k0; while (pai[k] != k) { pai[k] = pai[pai[k]!!]!!; k = pai[k]!! }; return k }
        for (k in m.keys) pai[k] = k
        for (k in m.keys) { val (x, y) = cx[k]!!; for (dx in -1..1) for (dy in -1..1) { val v = "${x + dx}:${y + dy}"; if (m.containsKey(v)) pai[f(k)] = f(v) } }
        val rep = LinkedHashMap<String, Ponto>(); for ((k, p) in m) { val r = f(k); if (!rep.containsKey(r)) rep[r] = p }
        return rep.values.toList()
    }

    /** Candidatos para o mapa (nunca confirmados sozinhos). A região da rota só ORDENA (sugerida = a mais próxima); não exclui ninguém. */
    private fun candidatos(lista: List<Cand>, regiao: Pair<Double, Double>?): List<Map<String, Any?>> {
        var c = lista.filter { it.lat.isFinite() && it.lon.isFinite() }.map { p -> LinkedHashMap<String, Any?>().apply { put("lat", p.lat); put("lon", p.lon); put("rua", p.rua); p.bairro?.let { put("bairro", it) }; p.cep?.let { put("cep", it) }; p.numero?.let { put("numero", it) } } }
        if (regiao != null) { c.forEach { it["distKm"] = r1(Texto.dist(it["lat"] as Double, it["lon"] as Double, regiao.first, regiao.second) / 1000) }; c = c.sortedBy { it["distKm"] as Double }; if (c.isNotEmpty()) c[0]["sugerida"] = true }
        return c.take(8)
    }

    private fun centro(pts: List<Ponto>): Pair<Double, Double> { var la = 0.0; var lo = 0.0; for (p in pts) { la += p.lat / pts.size; lo += p.lon / pts.size }; return la to lo }
    private fun cand(p: Ponto, rua: String) = Cand(p.lat, p.lon, rua, p.bairro, p.cep, p.numero)

    /** Pontos de um CEP varrendo as ruas uma a uma (sem manter tudo no heap): só usado quando a rua não é achada. */
    private fun pontosDoCep(cep: String): List<Pair<Ponto, String>> {
        val out = ArrayList<Pair<Ponto, String>>()
        for (i in idx.porNucleo.values) { if (idx.qtd(i) == 0) continue; for (p in idx.pontos(i)) if (p.cep == cep) out.add(p to idx.nomes[i]) }
        return out
    }

    @Synchronized fun geocodificar(linha: String, o: Opcoes = Opcoes()): Map<String, Any?> {
        val r = LinkedHashMap(base(linha, o)); val ok = r["ok"] == true
        r["nivel"] = if (ok) (if (r["precisao"] == "exata" && (r["confianca"] as Double) >= 0.9) "alta" else "media") else if (r["candidato"] != null) "baixa" else if (((r["motivo"] as? String) ?: "").contains("ambiguo")) "ambigua" else "nenhuma"
        return r
    }
    fun geocodificarJson(linha: String, o: Opcoes = Opcoes()): String = MiniJson.escrever(geocodificar(linha, o))

    private fun m(vararg kv: Pair<String, Any?>): Map<String, Any?> { val r = LinkedHashMap<String, Any?>(); for ((k, v) in kv) if (v != null) r[k] = v; return r }

    private fun base(linha: String, o: Opcoes): Map<String, Any?> {
        val loc = o.localidade ?: idx.localidade; val e = Texto.interpretarEndereco(linha, loc); val n = Texto.normalizarLogradouro(e.logradouro, loc)
        if (n.nucleo.isEmpty()) return m("ok" to false, "motivo" to "sem_logradouro")
        if (o.cidade != null && idx.municipio != null && Texto.semAcento(o.cidade) != Texto.semAcento(idx.municipio)) return m("ok" to false, "motivo" to "fora_da_cobertura", "exigeConfirmacao" to true, "municipioIndice" to idx.municipio)
        var cand = candidatasRua(n); val restoTxt = Texto.semAcento(e.resto.joinToString(","))
        if (cand.isEmpty()) {
            val pc = if (e.cep != null) pontosDoCep(e.cep) else emptyList()
            if (pc.isNotEmpty()) { val c = centro(pc.map { it.first }); return m("ok" to false, "motivo" to "rua_nao_encontrada", "candidato" to m("lat" to c.first, "lon" to c.second, "precisao" to "cep", "rua" to pc[0].second, "cep" to e.cep), "exigeConfirmacao" to true) }
            return m("ok" to false, "motivo" to "rua_nao_encontrada")
        }
        if (cand.size > 1 && cand[0].score - cand[1].score < 0.05 && cand[0].score < 1) { // nomes parecidos: CEP/bairro desempatam; sem eles, pede confirmação
            val ok = cand.filter { c -> idx.pontos(c.r).any { p -> (e.cep != null && p.cep == e.cep) || (restoTxt.length >= 3 && p.bairro != null && restoTxt.contains(Texto.semAcento(p.bairro))) } }
            if (ok.size == 1) cand = ok else return m("ok" to false, "motivo" to "ambiguo", "opcoes" to cand.map { idx.nomes[it.r] },
                "candidatos" to candidatos(cand.map { c -> val ct = centro(idx.pontos(c.r)); Cand(ct.first, ct.second, idx.nomes[c.r]) }, o.regiao))
        }
        val ri = cand[0].r; val score = cand[0].score; val nome = idx.nomes[ri]; val todos = idx.pontos(ri)
        var pts = if (o.excluir != null) todos.filter { !o.excluir.invoke(it) } else todos; val ptsTodos = pts; var filtrado = false
        if (e.cep != null) { val f = pts.filter { it.cep == e.cep }
            if (f.isNotEmpty()) { pts = f; filtrado = true }
            else if (pts.any { it.cep != null } && !pts.any { it.cep != null && it.cep.take(5) == e.cep.take(5) })
                return m("ok" to false, "motivo" to "cep_divergente", "exigeConfirmacao" to true, "rua" to nome, "cepInformado" to e.cep, "candidatos" to candidatos(grupos(pts, o.gapHomonimo).map { cand(it, nome) }, o.regiao)) } // CEP não bate com NENHUM trecho: provável outro município/rua homônima fora do pacote
        val resto = Texto.semAcento(e.resto.joinToString(",")); if (resto.length >= 3) { val f = pts.filter { it.bairro != null && resto.contains(Texto.semAcento(it.bairro)) }; if (f.isNotEmpty()) { pts = f; filtrado = true } }
        val ptsFiltrados = pts // CEP/bairro são preferência, não exigência: se o número não existe entre os filtrados, tenta com todos da rua
        for (conj in (if (!filtrado) listOf(ptsTodos) else listOf(ptsFiltrados, ptsTodos))) { pts = conj
            if (e.numero != null) {
                val ex = pts.filter { it.numero == e.numero }
                if (ex.isNotEmpty()) { // homônimas em lugares diferentes: sem CEP/bairro para decidir, NÃO escolhe por sorte
                    val longe = ex.filter { dist(it, ex[0]) > o.raioHomonimo }; val reps = if (longe.isNotEmpty()) ex else grupos(pts, o.gapHomonimo)
                    if (longe.isNotEmpty() || reps.size > 1) { val lst = if (longe.isNotEmpty()) ex else reps
                        val ops = lst.map { m("bairro" to it.bairro, "cep" to it.cep, "lat" to it.lat, "lon" to it.lon) }
                        val dedup = ArrayList<Map<String, Any?>>(); for (q in ops) if (dedup.none { it["bairro"] == q["bairro"] && it["cep"] == q["cep"] }) dedup.add(q)
                        return m("ok" to false, "motivo" to "ambiguo_homonimo", "exigeConfirmacao" to true, "rua" to nome, "candidatos" to candidatos(lst.map { cand(it, nome) }, o.regiao), "opcoes" to dedup.take(8)) }
                    val p = ex[0]; return m("ok" to true, "lat" to p.lat, "lon" to p.lon, "precisao" to "exata", "confianca" to r2(0.97 * score), "rua" to nome, "bairro" to p.bairro, "cep" to p.cep, "fonte" to p.fonte)
                }
                // interpolação só entre vizinhos do MESMO bairro/CEP (homônimos não se misturam)
                val grupo = LinkedHashMap<String, ArrayList<Ponto>>(); for (p in pts) grupo.getOrPut((p.bairro ?: "") + "|" + (p.cep ?: "")) { ArrayList() }.add(p)
                for (g in grupo.values) { val num = g.sortedBy { it.numero }; var menor: Ponto? = null; var maior: Ponto? = null
                    for (p in num) { if (p.numero < e.numero) menor = p else if (p.numero > e.numero) { maior = p; break } }
                    if (menor != null && maior != null && (maior.numero - menor.numero) <= o.maxIntervalo && dist(menor, maior) <= o.maxDistInterp && (menor.numero % 2) == (e.numero % 2) && (maior.numero % 2) == (e.numero % 2)) {
                        val f = (e.numero - menor.numero).toDouble() / (maior.numero - menor.numero)
                        return m("ok" to true, "lat" to menor.lat + f * (maior.lat - menor.lat), "lon" to menor.lon + f * (maior.lon - menor.lon), "precisao" to "interpolada", "confianca" to r2(0.7 * score), "rua" to nome, "bairro" to menor.bairro, "entre" to listOf(menor.numero, maior.numero), "exigeConfirmacao" to true) } }
            }
        }
        pts = ptsFiltrados
        // só a rua: devolve o ponto central MAS marca como não utilizável para parada sem confirmação
        val c = centro(pts)
        return m("ok" to false, "motivo" to (if (e.numero == null) "sem_numero" else "numero_nao_encontrado"), "candidato" to m("lat" to c.first, "lon" to c.second, "precisao" to "rua", "rua" to nome),
            "candidatos" to candidatos(grupos(pts, o.gapHomonimo).map { cand(it, nome) }, o.regiao), "exigeConfirmacao" to true)
    }
}
