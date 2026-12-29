package app.chameguinho

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.*
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

const val SITE = "https://mushyushi.github.io/chameguinho/"
const val API = "https://qeftdbzisperkbrdrlpo.supabase.co/functions/v1/widget"

object Dados {
    fun prefs(c: Context) = c.getSharedPreferences("chameguinho", Context.MODE_PRIVATE)
    fun abrir(c: Context): PendingIntent = PendingIntent.getActivity(c, 0, Intent(c, Tela::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    fun avisar(c: Context, id: Int, texto: String) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("bilhetes", "Bilhetinhos e datas", NotificationManager.IMPORTANCE_HIGH))
        nm.notify(id, NotificationCompat.Builder(c, "bilhetes").setSmallIcon(R.drawable.coracao).setColor(0xFF87502F.toInt()).setContentTitle("Chameguinho").setContentText(texto).setContentIntent(abrir(c)).setAutoCancel(true).build())
    }

    fun agendar(c: Context) {
        val rede = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("busca", ExistingPeriodicWorkPolicy.KEEP, PeriodicWorkRequestBuilder<Busca>(15, TimeUnit.MINUTES).setConstraints(rede).build())
    }
    fun jaBuscar(c: Context) {
        val rede = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        WorkManager.getInstance(c).enqueueUniqueWork("agora", ExistingWorkPolicy.REPLACE, OneTimeWorkRequestBuilder<Busca>().setConstraints(rede).setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST).build())
    }
}

/** Busca o último bilhetinho, atualiza o widget e avisa se for novidade. */
class Busca(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun getForegroundInfo(): ForegroundInfo {
        applicationContext.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("busca", "Atualização", NotificationManager.IMPORTANCE_MIN))
        return ForegroundInfo(9, NotificationCompat.Builder(applicationContext, "busca").setSmallIcon(R.drawable.coracao).setContentTitle("Atualizando").build())
    }
    override fun doWork(): Result {
        val c = applicationContext; val pr = Dados.prefs(c)
        val codigo = pr.getString("codigo", null) ?: return Result.success()
        val h = (URL(API).openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 15000; setRequestProperty("x-widget", codigo) }
        val corpo = try { if (h.responseCode != 200) return Result.success(); h.inputStream.bufferedReader().readText() } catch (e: java.io.IOException) { return if (runAttemptCount < 3) Result.retry() else Result.success() } finally { h.disconnect() }
        if (pr.getString("codigo", null) != codigo) return Result.success()
        val j = JSONObject(corpo); val b = j.optJSONObject("bilhete"); val id = b?.optString("id")
        val primeira = !pr.contains("dados"); val antes = pr.getString("ultimo", null)
        pr.edit().putString("dados", corpo).putString("ultimo", id).apply()
        Widget.desenhar(c)
        if (!primeira && b != null && id != antes && !b.optBoolean("visto") && !Tela.aberta && pr.getString("avisado", null) != id) {
            pr.edit().putString("avisado", id).apply()
            Dados.avisar(c, 1, b.optString("de") + " te mandou um " + if (b.optString("tipo") == "foto") "instante" else "bilhetinho")
        }
        // lembrete de data especial: 7 dias antes, na véspera e no dia
        j.optJSONObject("proxima")?.let { d ->
            val n = d.optInt("dias"); val hoje = java.time.LocalDate.now().toString() + d.optString("nome")
            if (n in listOf(0, 1, 7) && java.time.LocalTime.now().hour >= 9 && pr.getString("lembrete", null) != hoje) {
                pr.edit().putString("lembrete", hoje).apply()
                Dados.avisar(c, 2, d.optString("nome") + when (n) { 0 -> ": é hoje!"; 1 -> ": é amanhã!"; else -> ": faltam 7 dias" })
            }
        }
        return Result.success()
    }
}
