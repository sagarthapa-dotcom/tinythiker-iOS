package com.tinythinkers.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.ActivityNotFoundException
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.tinythinkers.app.core.AppConfig
import com.tinythinkers.app.core.InjectedScripts
import com.tinythinkers.app.core.NavigationPolicy
import com.tinythinkers.app.core.SpeechBridge

/**
 * Android web view for the game.
 *
 * - The page is served from `https://appassets.androidplatform.net/assets/web/` by WebViewAssetLoader,
 *   straight from the APK (no internet permission, no file:// access).
 * - The speech bridge is a WebMessageListener limited to the app's own origin (falls back to a
 *   JavascriptInterface on very old web views).
 * - Back goes to the game's map first; on the map it closes the app.
 * - When the app goes to the background, all speech and sound stop.
 */
@Composable
actual fun GameWebView(bridge: SpeechBridge, modifier: Modifier) {
    val context = LocalContext.current
    val webView = remember { createGameWebView(context, bridge) }

    // Back: let the page go back to its map; if it was already there, close the app.
    BackHandler {
        webView.evaluateJavascript(InjectedScripts.BACK) { handled ->
            if (handled != "true") context.findActivity()?.finish()
        }
    }

    // Pause speech and sound in the background; pause/resume the web view with the activity.
    DisposableEffect(webView) {
        val activity = context.findActivity() as? ComponentActivity
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> { webView.evaluateJavascript(InjectedScripts.PAUSE, null); webView.onPause() }
                Lifecycle.Event.ON_RESUME -> webView.onResume()
                else -> Unit
            }
        }
        activity?.lifecycle?.addObserver(observer)
        onDispose {
            activity?.lifecycle?.removeObserver(observer)
            webView.destroy()
        }
    }

    AndroidView(factory = { webView }, modifier = modifier)
}

/** Builds and configures the web view, then opens the game. */
@SuppressLint("SetJavaScriptEnabled")
private fun createGameWebView(context: Context, bridge: SpeechBridge): WebView {
    val debuggable = (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
    WebView.setWebContentsDebuggingEnabled(debuggable)

    val assets = WebViewAssetLoader.Builder()
        .addPathHandler(AppConfig.ANDROID_ASSETS_PREFIX, WebViewAssetLoader.AssetsPathHandler(context))
        .build()

    return WebView(context).apply {
        setBackgroundColor(AppConfig.BACKGROUND_ARGB.toInt())
        with(settings) {
            javaScriptEnabled = true            // the game is a JavaScript app
            domStorageEnabled = true            // progress is saved in localStorage
            mediaPlaybackRequiresUserGesture = false // narrator can answer straight after a tap's result
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            textZoom = 100                      // ignore the system font scale; the game sizes its own text
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
        }
        // No long-press menus, no overscroll glow: it should feel like an app, not a browser.
        isLongClickable = false
        setOnLongClickListener { true }
        isHapticFeedbackEnabled = false
        overScrollMode = View.OVER_SCROLL_NEVER

        attachBridge(this, bridge)
        webViewClient = GameWebViewClient(assets) { context.findActivity()?.recreate() }
        loadUrl(AppConfig.androidEntryUrl)
    }
}

/**
 * Connects the page's `window.TTNativeAndroid.postMessage(json)` to the [bridge]. Messages are handled
 * on the main thread.
 */
@SuppressLint("JavascriptInterface", "AddJavascriptInterface")
private fun attachBridge(webView: WebView, bridge: SpeechBridge) {
    val main = Handler(Looper.getMainLooper())
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
        // Preferred: only pages from the app's own origin can reach the bridge.
        WebViewCompat.addWebMessageListener(webView, AppConfig.ANDROID_BRIDGE, setOf(AppConfig.ANDROID_ORIGIN)) { _, message, _, isMainFrame, _ ->
            val data = message.data
            if (isMainFrame && data != null) bridge.onMessage(data)
        }
    } else {
        // Older web views: the navigation policy already keeps every other site out of this web view.
        webView.addJavascriptInterface(object {
            @JavascriptInterface
            fun postMessage(json: String) { main.post { bridge.onMessage(json) } }
        }, AppConfig.ANDROID_BRIDGE)
    }
}

/**
 * Serves the bundled files, keeps navigation inside the game, applies the app-mode script and recovers
 * if the web view's renderer is killed (low memory on older tablets).
 */
private class GameWebViewClient(
    private val assets: WebViewAssetLoader,
    private val onRendererGone: () -> Unit
) : WebViewClientCompat() {

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
        assets.shouldInterceptRequest(request.url)

    /** Keeps the web view on the game; email links open the device's mail app. Returns true to cancel. */
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
        when (NavigationPolicy.android.decide(request.url.toString())) {
            NavigationPolicy.Decision.ALLOW -> false
            NavigationPolicy.Decision.BLOCK -> true
            NavigationPolicy.Decision.EXTERNAL -> {
                try {
                    view.context.startActivity(Intent(Intent.ACTION_SENDTO, request.url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (e: ActivityNotFoundException) {
                    // No mail app on this device: nothing to open.
                }
                true
            }
        }

    override fun onPageFinished(view: WebView, url: String?) {
        view.evaluateJavascript(InjectedScripts.APP_MODE, null)
    }

    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        onRendererGone() // the old web view can't be used again: rebuild the screen
        return true
    }
}

/** The Activity behind a (possibly wrapped) context. */
private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
