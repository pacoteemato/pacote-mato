package com.pacoteemato.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobParameters
import android.app.job.JobService
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.os.Build

/** Lembrete único, após inatividade. Não rastreia localização nem usa rede. */
class RotaPendenteJobService : JobService() {
    companion object {
        const val JOB_ID = 88081
        const val NOTIFICATION_ID = 88082
        private const val CHANNEL_ID = "pemato_rota_pendente_v81"
    }

    override fun onStartJob(params: JobParameters): Boolean {
        val prefs = getSharedPreferences("pemato_rota_pendente_v81", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("pendente", false)) return false
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(CHANNEL_ID, "Rotas pendentes", NotificationManager.IMPORTANCE_DEFAULT)
            channel.description = "Lembrete de rota não finalizada do Pacote É Mato"
            manager.createNotificationChannel(channel)
        }
        val abrir = Intent(this, MainActivity::class.java).apply {
            putExtra("pemato_abrir_rota", true)
            addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pending = PendingIntent.getActivity(this, NOTIFICATION_ID, abrir, flags)
        val nome = prefs.getString("nome", "")?.take(65).orEmpty()
        val pendentes = prefs.getInt("quantidade", 0)
        val detalhe = if (pendentes > 0) "$pendentes parada(s) aguardando atendimento. Toque para continuar." else "Toque para retomar sua rota."
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL_ID) else Notification.Builder(this)
        builder.setSmallIcon(R.drawable.ic_notification_pacote)
            .setLargeIcon(BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher))
            .setContentTitle(if (nome.isBlank()) "Pacote É Mato — rota pendente" else "Rota pendente: $nome")
            .setContentText(detalhe)
            .setStyle(Notification.BigTextStyle().bigText(detalhe))
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
        manager.notify(NOTIFICATION_ID, builder.build())
        return false
    }

    override fun onStopJob(params: JobParameters): Boolean = false
}
