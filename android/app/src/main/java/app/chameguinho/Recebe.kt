package app.chameguinho

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Aviso do Google: chega em segundos e já atualiza o widget. */
class Recebe : FirebaseMessagingService() {
    override fun onNewToken(t: String) { Dados.prefs(this).edit().putString("fcm", t).apply() }
    override fun onMessageReceived(m: RemoteMessage) {
        val pr = Dados.prefs(this)
        if (pr.getString("codigo", null) == null) return
        val id = m.data["id"]
        if (!Tela.aberta && pr.getString("avisado", null) != id) { pr.edit().putString("avisado", id).apply(); Dados.avisar(this, 1, m.data["texto"] ?: "Tem bilhetinho novo") }
        Dados.jaBuscar(this)
    }
}
