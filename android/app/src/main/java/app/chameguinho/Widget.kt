package app.chameguinho

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

class Widget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) { desenhar(c); Dados.agendar(c); Dados.jaBuscar(c) }
    companion object {
        fun desenhar(c: Context) {
            val j = Dados.prefs(c).getString("dados", null)?.let { JSONObject(it) }
            val b = j?.optJSONObject("bilhete"); val d = j?.optJSONObject("proxima")
            val v = RemoteViews(c.packageName, R.layout.widget)
            v.setTextViewText(R.id.de, b?.optString("de") ?: "Chameguinho")
            v.setTextViewText(R.id.texto, b?.optString("texto") ?: "Seu bilhetinho aparece aqui")
            v.setImageViewResource(R.id.coala, if (b?.optString("coala") == "ela") R.drawable.ela else R.drawable.ele)
            val dias = d?.optInt("dias") ?: 99
            v.setViewVisibility(R.id.data, if (dias <= 7) View.VISIBLE else View.GONE)
            if (dias <= 7) v.setTextViewText(R.id.data, d!!.optString("nome") + when (dias) { 0 -> ": é hoje!"; 1 -> ": é amanhã!"; else -> ": faltam $dias dias" })
            v.setOnClickPendingIntent(R.id.tudo, Dados.abrir(c))
            AppWidgetManager.getInstance(c).updateAppWidget(ComponentName(c, Widget::class.java), v)
        }
    }
}
