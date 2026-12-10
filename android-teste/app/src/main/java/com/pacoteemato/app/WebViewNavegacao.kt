package com.pacoteemato.app

import android.content.Context
import android.os.SystemClock
import android.util.AttributeSet
import android.view.View
import android.webkit.WebView

/**
 * Com a tela bloqueada o WebView avisa à página que ela ficou escondida e o Chromium deixa o motor de rotas
 * (Web Worker) parado: o recálculo só terminava ao desbloquear. Quando o serviço nativo detecta saída da rota,
 * a página é "acordada" por alguns segundos para recalcular e depois volta ao estado real.
 * Ficar visível o tempo todo resolvia, mas gastava 4 a 5 vezes mais processador com a tela apagada.
 */
class WebViewNavegacao @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : WebView(context, attrs) {
    private var acordadoAte = 0L
    private val dormir = Runnable { acordadoAte = 0L; super.onWindowVisibilityChanged(windowVisibility) }

    fun acordar(ms: Long) {
        acordadoAte = SystemClock.elapsedRealtime() + ms
        removeCallbacks(dormir); postDelayed(dormir, ms)
        super.onWindowVisibilityChanged(View.VISIBLE)
    }

    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(if (SystemClock.elapsedRealtime() < acordadoAte) View.VISIBLE else visibility)
    }
}
