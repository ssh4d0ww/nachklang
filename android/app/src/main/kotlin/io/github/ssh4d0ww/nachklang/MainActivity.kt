package io.github.ssh4d0ww.nachklang

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.spotify.sdk.android.auth.AuthorizationClient
import com.spotify.sdk.android.auth.AuthorizationRequest
import com.spotify.sdk.android.auth.AuthorizationResponse
import com.spotify.sdk.android.auth.PKCEInformation
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

/**
 * Shows the web app from the folder above and gives it what a web page cannot
 * do: talk to the Spotify app, full screen, keep the display on, turn with the
 * phone. The other side of this is js/phone.js.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var spotify: Spotify
    private var page: JavaScriptReplyProxy? = null
    private var insets = JSONObject()
    private var asked: ((Any?, Throwable?) -> Unit)? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        window.setDecorFitsSystemWindows(false)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            setContentView(TextView(this).apply { text = getString(R.string.old_webview); setPadding(60, 200, 60, 60) })
            return
        }
        spotify = Spotify(this, ::tell)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        val files = WebViewAssetLoader.Builder().addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.ground))
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            textZoom = 100
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = files.shouldInterceptRequest(request.url)

            // everything that is not our own page belongs into the browser
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame || request.url.host == HOST) return false
                open(request.url)
                return true
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                recreate()
                return true
            }
        }
        WebViewCompat.addWebMessageListener(web, "nkPhone", setOf("https://$HOST")) { _, message, _, isMainFrame, reply ->
            if (isMainFrame) message.data?.let { heard(JSONObject(it), reply) }
        }

        val box = FrameLayout(this)
        box.addView(web)
        box.setOnApplyWindowInsetsListener { _, now ->
            // the keyboard makes the page smaller, everything else is up to the page
            val keyboard = now.getInsets(WindowInsets.Type.ime()).bottom
            box.setPadding(0, 0, 0, keyboard)
            val i = now.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            val d = resources.displayMetrics.density.toDouble()
            insets = JSONObject().put("top", i.top / d).put("right", i.right / d).put("bottom", if (keyboard > 0) 0.0 else i.bottom / d).put("left", i.left / d)
            tell(JSONObject().put("event", "insets").put("insets", insets))
            WindowInsets.CONSUMED
        }
        setContentView(box)
        val demo = if (intent.getBooleanExtra("demo", false)) "?demo" else ""
        web.loadUrl("https://$HOST/index.html$demo")
    }

    override fun onStart() {
        super.onStart()
        if (!::web.isInitialized) return
        web.onResume()
        spotify.comeBack()
    }

    override fun onResume() {
        super.onResume()
        if (::spotify.isInitialized) spotify.inFront = true
    }

    override fun onPause() {
        super.onPause()
        if (::spotify.isInitialized) spotify.inFront = false
    }

    override fun onStop() {
        super.onStop()
        if (!::web.isInitialized) return
        web.onPause()
        spotify.leave()
    }

    override fun onDestroy() {
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }

    override fun onConfigurationChanged(now: Configuration) {
        super.onConfigurationChanged(now)
        tell(JSONObject().put("event", "turn").put("sideways", sideways()))
    }

    private fun sideways() = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // the page closes what is open, or says "leave"
        if (page != null) tell(JSONObject().put("event", "back")) else moveTaskToBack(true)
    }

    // ---- between the page and the phone ----

    private fun tell(m: JSONObject) {
        page?.postMessage(m.toString())
    }

    private fun heard(m: JSONObject, from: JavaScriptReplyProxy) {
        page = from
        val id = m.optInt("id")
        fun done(value: Any?, e: Throwable?) {
            val answer = JSONObject().put("id", id)
            if (e == null) answer.put("value", value ?: JSONObject.NULL)
            else answer.put("error", e.message ?: "").put("code", e.javaClass.simpleName)
            from.postMessage(answer.toString())
        }
        try {
            when (val what = m.getString("do")) {
                "hello" -> done(about(), null)
                "connect" -> spotify.connect(m.getString("clientId"), m.optBoolean("ask")) { e -> done(true, e) }
                "allow" -> allow(m, ::done)
                "wake" -> {
                    openSpotify()
                    spotify.wake(m.getString("clientId")) { e -> done(true, e) }
                }
                "facts" -> facts(m.getString("path"), ::done)
                "card" -> card(m.getString("kind"), m.getString("id"), ::done)
                "cinema" -> done(cinema(m.getBoolean("open"), m.getBoolean("awake")), null)
                "turn" -> done(turnWith(m.getBoolean("on")), null)
                "copy" -> done(copy(m.getString("text")), null)
                "openSpotify" -> done(openSpotify(), null)
                "leave" -> done(moveTaskToBack(true), null)
                else -> spotify.run(what, m, ::done)
            }
        } catch (e: Exception) {
            done(null, e)
        }
    }

    private fun about() = JSONObject()
        .put("insets", insets)
        .put("sideways", sideways())
        .put("version", BuildConfig.VERSION_NAME)
        .put("package", packageName)
        .put("fingerprint", fingerprint())
        .put("redirect", Spotify.REDIRECT)
        .put("android", Build.VERSION.SDK_INT)
        .put("phone", Build.MODEL)
        .put("spotify", runCatching { packageManager.getPackageInfo("com.spotify.music", 0).versionName }.getOrNull() ?: "not installed")

    private fun fingerprint(): String {
        val info = packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo
        val key = info?.apkContentsSigners?.firstOrNull()?.toByteArray() ?: return ""
        return MessageDigest.getInstance("SHA-1").digest(key).joinToString(":") { "%02X".format(it) }
    }

    /** Full screen and the display stays on; the page decides when. */
    private fun cinema(open: Boolean, awake: Boolean) {
        window.insetsController?.apply {
            systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            if (open) hide(WindowInsets.Type.systemBars()) else show(WindowInsets.Type.systemBars())
        }
        if (awake) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun turnWith(on: Boolean) {
        requestedOrientation = if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR else ActivityInfo.SCREEN_ORIENTATION_USER
    }

    private fun copy(text: String) = getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Nachklang", text))

    private fun open(uri: Uri) = try {
        startActivity(Intent(Intent.ACTION_VIEW, uri))
    } catch (_: Exception) {
        // no browser on this phone
    }

    private fun openSpotify() {
        startActivity(packageManager.getLaunchIntentForPackage("com.spotify.music") ?: throw IllegalStateException("The Spotify app is not installed on this phone."))
    }

    /**
     * Spotify's own window "Do you allow this app?", opened by Spotify's login
     * library. It also says what is wrong if the app is not set up correctly.
     * The page gets a code for it and turns that into a login (js/auth.js); only
     * the page knows the secret (PKCE) that is needed for this.
     */
    private fun allow(m: JSONObject, done: (Any?, Throwable?) -> Unit) {
        val scopes = m.getJSONArray("scopes")
        val request = AuthorizationRequest.Builder(m.getString("clientId"), AuthorizationResponse.Type.CODE, Spotify.REDIRECT)
            .setScopes(Array(scopes.length()) { scopes.getString(it) })
            .setState(m.getString("state"))
            .setPkceInformation(PKCEInformation.sha256("", m.getString("challenge")))
            .build()
        asked = done
        AuthorizationClient.openLoginActivity(this, ALLOW, request)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != ALLOW) return
        val answer = if (resultCode == RESULT_OK) AuthorizationClient.getResponse(resultCode, data) else null
        asked?.invoke(JSONObject()
            .put("ok", answer?.type == AuthorizationResponse.Type.CODE)
            .put("code", answer?.code ?: "")
            .put("state", answer?.state ?: "")
            .put("error", if (answer == null) "cancelled" else answer.error ?: answer.type.name), null)
        asked = null
    }

    /** Tempo and key of songs from ReccoBeats, which does not answer to web pages. */
    private fun facts(path: String, done: (Any?, Throwable?) -> Unit) {
        require(path.startsWith("/") && !path.contains(".."))
        read("https://api.reccobeats.com/v1$path", done)
    }

    /** Name and cover behind a Spotify link, from Spotify's public link preview. */
    private fun card(kind: String, id: String, done: (Any?, Throwable?) -> Unit) {
        require(kind in setOf("playlist", "album", "artist", "track", "show", "episode") && id.matches(Regex("[A-Za-z0-9]{22}")))
        read("https://open.spotify.com/oembed?url=https%3A%2F%2Fopen.spotify.com%2F$kind%2F$id", done)
    }

    private fun read(address: String, done: (Any?, Throwable?) -> Unit) {
        thread {
            val result = runCatching {
                val c = URL(address).openConnection() as HttpURLConnection
                c.connectTimeout = 8000
                c.readTimeout = 8000
                try {
                    when (c.responseCode) {
                        200 -> c.inputStream.use { it.readBytes().decodeToString() }
                        in 400..404 -> "{}" // nothing known about it
                        else -> throw IllegalStateException("${c.url.host}: ${c.responseCode}")
                    }
                } finally {
                    c.disconnect()
                }
            }
            runOnUiThread { done(result.getOrNull(), result.exceptionOrNull()) }
        }
    }

    companion object {
        const val HOST = "appassets.androidplatform.net"
        const val ALLOW = 7
    }
}
