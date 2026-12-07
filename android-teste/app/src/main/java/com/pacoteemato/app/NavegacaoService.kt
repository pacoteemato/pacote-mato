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
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * Serviço em primeiro plano de GPS nativo (LocationManager/AOSP, sem Google Play Services, sem custo).
 * Mantém o processo vivo com a tela bloqueada ou com outro app na frente e entrega cada posição ao WebView.
 * Só roda enquanto há navegação ativa (iniciado/parado pela ponte Android.iniciarGpsNativo/pararGpsNativo).
 */
class NavegacaoService : Service(), LocationListener {

    private var lm: LocationManager? = null
    private var wake: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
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
        if (wake == null) { wake = (getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "radian:navegacao").apply { setReferenceCounted(false); acquire(6 * 60 * 60 * 1000L) } }
        iniciarGps(intervalo)
        ativo = true
        return START_NOT_STICKY
    }

    private fun iniciarGps(intervalo: Long) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { parar(); return }
        val m = getSystemService(Context.LOCATION_SERVICE) as LocationManager; lm = m
        try { m.removeUpdates(this) } catch (_: Exception) {}
        try { if (m.isProviderEnabled(LocationManager.GPS_PROVIDER)) m.requestLocationUpdates(LocationManager.GPS_PROVIDER, intervalo, 0f, this, Looper.getMainLooper()) } catch (_: SecurityException) {}
        try { if (m.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) m.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 5000L, 0f, this, Looper.getMainLooper()) } catch (_: SecurityException) {}
    }

    override fun onLocationChanged(l: Location) {
        val json = "{\"lat\":${l.latitude},\"lon\":${l.longitude},\"acc\":${if (l.hasAccuracy()) l.accuracy else -1.0},\"spd\":${if (l.hasSpeed()) l.speed else -1.0},\"brg\":${if (l.hasBearing()) l.bearing else -1.0},\"ts\":${l.time},\"prov\":\"${l.provider}\"}"
        ultimoFix = json
        MainActivity.enviarFixGps(json)
    }

    @Deprecated("API antiga") override fun onStatusChanged(p: String?, s: Int, e: android.os.Bundle?) {}
    override fun onProviderEnabled(p: String) {}
    override fun onProviderDisabled(p: String) {}

    private fun parar() {
        ativo = false
        try { lm?.removeUpdates(this) } catch (_: Exception) {}
        try { wake?.let { if (it.isHeld) it.release() } } catch (_: Exception) {}; wake = null
        stopForeground(STOP_FOREGROUND_REMOVE); stopSelf()
    }

    override fun onDestroy() { ativo = false; try { lm?.removeUpdates(this) } catch (_: Exception) {}; try { wake?.let { if (it.isHeld) it.release() } } catch (_: Exception) {}; super.onDestroy() }

    private fun criarCanal() {
        if (Build.VERSION.SDK_INT >= 26) (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(NotificationChannel(CANAL, "Navegação", NotificationManager.IMPORTANCE_LOW).apply { description = "Mantém o GPS ativo durante a navegação" })
    }

    companion object {
        const val CANAL = "radian_navegacao"; const val ID = 4107; const val ACAO_PARAR = "com.pacoteemato.app.PARAR_NAV"
        @Volatile var ativo = false
        @Volatile var ultimoFix: String? = null
    }
}
