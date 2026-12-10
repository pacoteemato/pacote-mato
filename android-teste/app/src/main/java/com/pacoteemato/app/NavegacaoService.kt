package com.pacoteemato.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.SystemClock
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import android.speech.tts.TextToSpeech
import java.util.Locale
import java.util.concurrent.ConcurrentLinkedQueue

/**
 * Serviço em primeiro plano de GPS nativo (LocationManager/AOSP, sem Google Play Services, sem custo).
 * Mantém o processo vivo com a tela bloqueada ou com outro app na frente e entrega cada posição ao WebView.
 * Só roda enquanto há navegação ativa (iniciado/parado pela ponte Android.iniciarGpsNativo/pararGpsNativo).
 */
class NavegacaoService : Service(), LocationListener {

    private var lm: LocationManager? = null
    private var wake: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    private var ultimoStartId = 0

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ultimoStartId = startId
        if (intent?.action == ACAO_PARAR) { parar(); return START_NOT_STICKY }
        val titulo = intent?.getStringExtra("titulo") ?: "Radian — navegando"
        val intervalo = intent?.getLongExtra("intervaloMs", 1000L) ?: 1000L
        criarCanal()
        val abrir = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notif: Notification = NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_notification_pacote)
            .setContentTitle(titulo).setContentText("GPS ativo para guiar a rota")
            .setOngoing(true).setCategory(NotificationCompat.CATEGORY_NAVIGATION).setContentIntent(abrir).build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION) else startForeground(ID, notif)
        if (wake == null) { wake = (getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radian:navegacao").apply { setReferenceCounted(false); acquire(WAKE_JANELA_MS) } }
        renovarWake(true)
        intervaloAtual = intervalo; ultimoFixEm = SystemClock.elapsedRealtime()
        iniciarGps(intervalo)
        garantirTts() // carrega a voz já no início: criada só na 1ª posição, a primeira fala se perdia
        ativo = true
        vigia.removeCallbacks(tarefaVigia); vigia.postDelayed(tarefaVigia, 10_000L)
        return START_NOT_STICKY
    }

    private fun iniciarGps(intervalo: Long) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { parar(); return }
        val m = getSystemService(Context.LOCATION_SERVICE) as LocationManager; lm = m
        try { m.removeUpdates(this) } catch (_: Exception) {}
        try { if (m.isProviderEnabled(LocationManager.GPS_PROVIDER)) m.requestLocationUpdates(LocationManager.GPS_PROVIDER, intervalo, 0f, this, Looper.getMainLooper()) } catch (_: SecurityException) {}
        try { if (m.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) m.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 5000L, 0f, this, Looper.getMainLooper()) } catch (_: SecurityException) {}
    }

    // O WakeLock deixou de ter teto fixo de 6 h: é renovado em janelas curtas enquanto chegam fixes e
    // se solta sozinho se o serviço morrer ou o GPS ficar mudo (jornadas de 6-8 h não perdem a CPU acordada).
    private var wakeRenovadoEm = 0L
    private fun renovarWake(forcar: Boolean = false) {
        val agora = SystemClock.elapsedRealtime()
        if (!forcar && agora - wakeRenovadoEm < 60_000L) return
        wakeRenovadoEm = agora
        try { wake?.acquire(WAKE_JANELA_MS) } catch (_: Exception) {}
    }

    // Vigia de sinal: sem fix por 30 s, registra o GPS de novo (cobre provedor que estava desligado ao iniciar,
    // túnel/perda de sinal e atualizações descartadas pelo sistema). Nunca para o serviço sozinho.
    private val vigia = Handler(Looper.getMainLooper())
    private var ultimoFixEm = 0L
    private var intervaloAtual = 1000L
    private val tarefaVigia = object : Runnable {
        override fun run() {
            if (!ativo) return
            val parado = SystemClock.elapsedRealtime() - ultimoFixEm
            if (parado > 30_000L) { iniciarGps(intervaloAtual); ultimoFixEm = SystemClock.elapsedRealtime() - 15_000L }
            vigia.postDelayed(this, 10_000L)
        }
    }

    override fun onLocationChanged(l: Location) {
        ultimoFixEm = SystemClock.elapsedRealtime(); renovarWake()
        val json = "{\"lat\":${l.latitude},\"lon\":${l.longitude},\"acc\":${if (l.hasAccuracy()) l.accuracy else -1.0},\"spd\":${if (l.hasSpeed()) l.speed else -1.0},\"brg\":${if (l.hasBearing()) l.bearing else -1.0},\"ts\":${l.time},\"prov\":\"${l.provider}\"}"
        ultimoFix = json
        MainActivity.enviarFixGps(json)
        guiar(l)
    }

    // ---- Guia nativo (voz, desvio e chegada continuam com a tela bloqueada; ver GuiaNativo.kt) ----
    private var tts: TextToSpeech? = null
    private var ttsPronto = false
    private fun garantirTts() {
        if (tts != null) return
        tts = TextToSpeech(applicationContext) { st ->
            if (st == TextToSpeech.SUCCESS) { val r = tts?.setLanguage(Locale("pt", "BR")); ttsPronto = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED }
        }
    }
    private fun guiar(l: Location) {
        val g = guia ?: return
        garantirTts()
        val acc = if (l.hasAccuracy()) l.accuracy.toDouble() else 20.0
        val vel = if (l.hasSpeed()) l.speed.toDouble() else 0.0
        for (e in g.atualizar(l.latitude, l.longitude, acc, vel)) when (e) {
            is GuiaNativo.Evento.Fala -> { android.util.Log.i("RadianGuia", "m=" + g.progressoM.toInt() + " voz=" + (ttsPronto && vozLigada) + " " + e.chave + " | " + e.texto)
                if (ttsPronto && vozLigada) tts?.speak(e.texto, if (e.urgente) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, e.chave) }
            is GuiaNativo.Evento.Desvio -> { MainActivity.acordarPagina(30_000L); postar("{\"tipo\":\"desvio\",\"distM\":" + e.distM.toInt() + ",\"ts\":" + System.currentTimeMillis() + "}") }
            is GuiaNativo.Evento.Chegada -> postar("{\"tipo\":\"chegada\",\"id\":\"" + e.paradaId.replace("\"", "") + "\",\"ts\":" + System.currentTimeMillis() + "}")
            is GuiaNativo.Evento.NaRota -> postar("{\"tipo\":\"na_rota\",\"ts\":" + System.currentTimeMillis() + "}")
        }
        ultimoProgressoM = g.progressoM.toInt(); ultimoDistRotaM = g.distRotaM.toInt()
    }
    private fun postar(json: String) { eventos.add(json); while (eventos.size > 200) eventos.poll(); MainActivity.enviarEventoNav(json) }

    @Deprecated("API antiga") override fun onStatusChanged(p: String?, s: Int, e: android.os.Bundle?) {}
    override fun onProviderEnabled(p: String) { if (ativo) iniciarGps(intervaloAtual) }
    override fun onProviderDisabled(p: String) {}

    private fun parar() {
        ativo = false; guia = null; vigia.removeCallbacks(tarefaVigia)
        try { tts?.shutdown() } catch (_: Exception) {}; tts = null; ttsPronto = false
        try { lm?.removeUpdates(this) } catch (_: Exception) {}
        try { wake?.let { if (it.isHeld) it.release() } } catch (_: Exception) {}; wake = null
        // stopSelf(startId): se um novo startForegroundService já está na fila (parar seguido de iniciar), o serviço
        // NÃO é derrubado. stopSelf() sem id causava ForegroundServiceDidNotStartInTimeException e fechava o app.
        stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(ultimoStartId)
    }

    override fun onDestroy() { ativo = false; vigia.removeCallbacks(tarefaVigia); try { lm?.removeUpdates(this) } catch (_: Exception) {}; try { wake?.let { if (it.isHeld) it.release() } } catch (_: Exception) {}; super.onDestroy() }

    private fun criarCanal() {
        if (Build.VERSION.SDK_INT >= 26) (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(NotificationChannel(CANAL, "Navegação", NotificationManager.IMPORTANCE_LOW).apply { description = "Mantém o GPS ativo durante a navegação" })
    }

    companion object {
        const val WAKE_JANELA_MS = 15 * 60 * 1000L
        const val CANAL = "radian_navegacao"; const val ID = 4107; const val ACAO_PARAR = "com.pacoteemato.app.PARAR_NAV"
        @Volatile var ativo = false
        @Volatile var ultimoFix: String? = null
        @Volatile var guia: GuiaNativo? = null
        @Volatile var ultimoProgressoM = 0
        @Volatile var ultimoDistRotaM = 0
        @Volatile var vozLigada = true // botão de voz da tela de navegação; mudo também vale para o guia nativo
        val eventos = ConcurrentLinkedQueue<String>()
    }
}
