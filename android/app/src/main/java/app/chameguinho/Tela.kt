package app.chameguinho

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.*
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging

class Tela : Activity() {
    companion object { @Volatile var aberta = false }
    private lateinit var web: WebView
    private var arquivo: ValueCallback<Array<Uri>>? = null
    private var camera: PermissionRequest? = null
    private fun nosso(u: Uri) = u.scheme == "https" && u.host == Uri.parse(SITE).host && (u.path ?: "").startsWith("/chameguinho")

    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        web = WebView(this); setContentView(web)
        web.setBackgroundColor(android.graphics.Color.TRANSPARENT)
        web.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; allowFileAccess = false; allowContentAccess = false; mediaPlaybackRequiresUserGesture = false; textZoom = 100 }
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false)
        web.addJavascriptInterface(Ponte(), "Android")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (nosso(r.url)) return false
                if (r.url.scheme == "https") try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (_: Exception) {}
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(v: WebView, d: Boolean, g: Boolean, m: android.os.Message) = false
            override fun onPermissionRequest(r: PermissionRequest) = runOnUiThread {
                if (!nosso(r.origin.buildUpon().path("/chameguinho/").build()) || r.resources.none { it == PermissionRequest.RESOURCE_VIDEO_CAPTURE }) r.deny()
                else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) r.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                else { camera = r; requestPermissions(arrayOf(Manifest.permission.CAMERA), 2) }
            }
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                arquivo?.onReceiveValue(null); arquivo = cb
                return try { @Suppress("DEPRECATION") startActivityForResult(p.createIntent(), 3); true } catch (_: Exception) { arquivo = null; false }
            }
        }
        if (s != null) web.restoreState(s) else web.loadUrl(SITE)
        if (FirebaseApp.getApps(this).isNotEmpty()) FirebaseMessaging.getInstance().token.addOnSuccessListener { Dados.prefs(this).edit().putString("fcm", it).apply() }
        Dados.agendar(this)
    }
    override fun onSaveInstanceState(o: Bundle) { super.onSaveInstanceState(o); web.saveState(o) }
    override fun onResume() { super.onResume(); aberta = true; web.onResume(); Dados.jaBuscar(this) }
    override fun onPause() { aberta = false; web.onPause(); super.onPause() }
    override fun onDestroy() { web.destroy(); super.onDestroy() }
    override fun onRequestPermissionsResult(n: Int, p: Array<String>, g: IntArray) {
        if (n == 2) { val r = camera; camera = null; if (g.firstOrNull() == PackageManager.PERMISSION_GRANTED) r?.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) else r?.deny() }
    }
    @Deprecated("") override fun onActivityResult(n: Int, r: Int, d: Intent?) { if (n == 3) { arquivo?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r, d)); arquivo = null } }
    // voltar fecha a janelinha aberta antes de sair do app
    @Deprecated("") override fun onBackPressed() {
        web.evaluateJavascript("(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();if(!d||d.id==='login')return 0;if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close();return 1})()") { if (it != "1") moveTaskToBack(true) }
    }

    inner class Ponte {
        @JavascriptInterface fun temCodigo() = Dados.prefs(this@Tela).contains("codigo")
        @JavascriptInterface fun guardarCodigo(t: String) { if (Regex("[0-9a-f]{64}").matches(t)) { Dados.prefs(this@Tela).edit().putString("codigo", t).commit(); Dados.jaBuscar(this@Tela) } }
        @JavascriptInterface fun aviso(): String = Dados.prefs(this@Tela).getString("fcm", "") ?: ""
        @Suppress("DEPRECATION") @JavascriptInterface fun tema(escuro: Boolean) = runOnUiThread {
            window.statusBarColor = if (escuro) 0xFF4A363A.toInt() else 0xFFFBDCCB.toInt()
            window.navigationBarColor = if (escuro) 0xFF3B2D30.toInt() else 0xFFFFFAF1.toInt()
            web.setBackgroundColor(if (escuro) 0xFF2B2023.toInt() else 0xFFFDF3E4.toInt())
            androidx.core.view.WindowCompat.getInsetsController(window, web).apply { isAppearanceLightStatusBars = !escuro; isAppearanceLightNavigationBars = !escuro }
        }
        @JavascriptInterface fun pedirAvisos() = runOnUiThread { if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1) }
        @JavascriptInterface fun saiu() { val f = aviso(); Dados.prefs(this@Tela).edit().clear().putString("fcm", f).commit(); Widget.desenhar(this@Tela) }
    }
}
