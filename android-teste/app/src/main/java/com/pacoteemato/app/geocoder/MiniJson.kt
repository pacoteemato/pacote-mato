package com.pacoteemato.app.geocoder

/** JSON mínimo e sem dependências (roda na JVM dos testes e no Android). Objetos → LinkedHashMap, listas → ArrayList, números → Double. */
object MiniJson {
    fun parse(s: String): Any? { val p = P(s); return p.valor() }

    private class P(val s: String) {
        var i = 0
        fun ws() { while (i < s.length && s[i].isWhitespace()) i++ }
        fun valor(): Any? { ws(); return when (s[i]) {
            '{' -> obj(); '[' -> arr(); '"' -> str()
            't' -> { i += 4; true }; 'f' -> { i += 5; false }; 'n' -> { i += 4; null }
            else -> num() } }
        fun obj(): Map<String, Any?> { val m = LinkedHashMap<String, Any?>(); i++; ws(); if (s[i] == '}') { i++; return m }
            while (true) { ws(); val k = str(); ws(); i++ /* : */; m[k] = valor(); ws(); if (s[i++] == '}') return m } }
        fun arr(): List<Any?> { val l = ArrayList<Any?>(); i++; ws(); if (s[i] == ']') { i++; return l }
            while (true) { l.add(valor()); ws(); if (s[i++] == ']') return l } }
        fun str(): String { i++; val sb = StringBuilder()
            while (true) { val c = s[i++]
                when (c) { '"' -> return sb.toString()
                    '\\' -> when (val e = s[i++]) { 'n' -> sb.append('\n'); 't' -> sb.append('\t'); 'r' -> sb.append('\r'); 'b' -> sb.append('\b'); 'f' -> sb.append('\u000c')
                        'u' -> { sb.append(s.substring(i, i + 4).toInt(16).toChar()); i += 4 }; else -> sb.append(e) }
                    else -> sb.append(c) } } }
        fun num(): Double { val a = i; while (i < s.length && (s[i].isDigit() || s[i] in "+-.eE")) i++; return s.substring(a, i).toDouble() }
    }

    fun escrever(v: Any?): String { val sb = StringBuilder(); esc(v, sb); return sb.toString() }
    private fun esc(v: Any?, sb: StringBuilder) {
        when (v) {
            null -> sb.append("null")
            is Boolean -> sb.append(v)
            is Int, is Long -> sb.append(v.toString())
            is Double -> if (v.isNaN() || v.isInfinite()) sb.append("null") else if (v == Math.rint(v) && Math.abs(v) < 1e15) sb.append(v.toLong()) else sb.append(v.toString())
            is String -> { sb.append('"'); for (c in v) when (c) { '"' -> sb.append("\\\""); '\\' -> sb.append("\\\\"); '\n' -> sb.append("\\n"); '\r' -> sb.append("\\r"); '\t' -> sb.append("\\t")
                else -> if (c < ' ') sb.append(String.format("\\u%04x", c.code)) else sb.append(c) }; sb.append('"') }
            is Map<*, *> -> { sb.append('{'); var p = false; for ((k, x) in v) { if (p) sb.append(','); p = true; esc(k.toString(), sb); sb.append(':'); esc(x, sb) }; sb.append('}') }
            is Iterable<*> -> { sb.append('['); var p = false; for (x in v) { if (p) sb.append(','); p = true; esc(x, sb) }; sb.append(']') }
            else -> esc(v.toString(), sb)
        }
    }
}
