package com.tinythinkers.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.UIKitInteropProperties
import androidx.compose.ui.viewinterop.UIKitView
import com.tinythinkers.app.core.AppConfig
import com.tinythinkers.app.core.InjectedScripts
import com.tinythinkers.app.core.NavigationPolicy
import com.tinythinkers.app.core.SpeechBridge
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.readValue
import platform.AVFAudio.AVAudioSession
import platform.AVFAudio.AVAudioSessionCategoryPlayback
import platform.CoreGraphics.CGRectZero
import platform.Foundation.NSNotificationCenter
import platform.Foundation.NSOperationQueue
import platform.Foundation.NSURL
import platform.Foundation.NSURLRequest
import platform.UIKit.UIApplication
import platform.UIKit.UIApplicationDidEnterBackgroundNotification
import platform.UIKit.UIColor
import platform.UIKit.UIScrollViewContentInsetAdjustmentBehavior
import platform.WebKit.WKAudiovisualMediaTypeNone
import platform.WebKit.WKNavigationAction
import platform.WebKit.WKNavigationActionPolicy
import platform.WebKit.WKNavigationDelegateProtocol
import platform.WebKit.WKScriptMessage
import platform.WebKit.WKScriptMessageHandlerProtocol
import platform.WebKit.WKUserContentController
import platform.WebKit.WKUserScript
import platform.WebKit.WKUserScriptInjectionTime
import platform.WebKit.WKWebView
import platform.WebKit.WKWebViewConfiguration
import platform.WebKit.WKWebsiteDataStore
import platform.darwin.NSObject

/**
 * iOS web view for the game.
 *
 * - The page is served at `tinythinkers://app/` by [AppSchemeHandler] from the app bundle.
 * - The speech bridge is the `ttnative` script message handler (main frame only).
 * - Navigation is limited to the game by [NavigationPolicy.ios].
 * - Sound plays even with the ring/silent switch on (the game is all about listening), and stops when
 *   the app goes to the background.
 */
@OptIn(ExperimentalForeignApi::class, ExperimentalComposeUiApi::class)
@Composable
actual fun GameWebView(bridge: SpeechBridge, modifier: Modifier) {
    val holder = remember { WebViewHolder(bridge) }

    DisposableEffect(holder) {
        val observer = NSNotificationCenter.defaultCenter.addObserverForName(
            name = UIApplicationDidEnterBackgroundNotification, `object` = null, queue = NSOperationQueue.mainQueue
        ) { _ -> holder.webView.evaluateJavaScript(InjectedScripts.PAUSE, completionHandler = null) }
        onDispose {
            NSNotificationCenter.defaultCenter.removeObserver(observer)
            holder.close()
        }
    }

    UIKitView(
        factory = { holder.webView },
        modifier = modifier,
        properties = UIKitInteropProperties(isInteractive = true, isNativeAccessibilityEnabled = true)
    )
}

/**
 * Owns the web view and its delegates. WKWebView keeps only a weak reference to its navigation delegate,
 * so the holder keeps it alive for as long as the screen exists.
 */
@OptIn(ExperimentalForeignApi::class)
private class WebViewHolder(bridge: SpeechBridge) {

    private val navigation = NavigationDelegate()
    private val messages = BridgeMessageHandler(bridge)

    val webView: WKWebView = run {
        // Playback category: the narrator is heard even when the silent switch is on.
        // WebKit activates the session itself when the page plays sound.
        AVAudioSession.sharedInstance().setCategory(AVAudioSessionCategoryPlayback, error = null)

        val config = WKWebViewConfiguration().apply {
            setURLSchemeHandler(AppSchemeHandler(), forURLScheme = AppConfig.IOS_SCHEME)
            allowsInlineMediaPlayback = true
            mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone
            websiteDataStore = WKWebsiteDataStore.defaultDataStore() // progress survives restarts
            userContentController.addScriptMessageHandler(messages, name = AppConfig.IOS_BRIDGE)
            userContentController.addUserScript(
                WKUserScript(
                    source = InjectedScripts.APP_MODE,
                    injectionTime = WKUserScriptInjectionTime.WKUserScriptInjectionTimeAtDocumentEnd,
                    forMainFrameOnly = true
                )
            )
        }
        WKWebView(frame = CGRectZero.readValue(), configuration = config).apply {
            navigationDelegate = navigation
            allowsLinkPreview = false
            allowsBackForwardNavigationGestures = false
            opaque = false
            backgroundColor = UIColor(red = 0x7E / 255.0, green = 0xC8 / 255.0, blue = 0xE3 / 255.0, alpha = 1.0)
            scrollView.bounces = false
            scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentBehavior.UIScrollViewContentInsetAdjustmentNever
            loadRequest(NSURLRequest.requestWithURL(NSURL.URLWithString(AppConfig.iosEntryUrl)!!))
        }
    }

    /** Stops the page and detaches the bridge (the content controller would otherwise keep it alive). */
    fun close() {
        webView.evaluateJavaScript(InjectedScripts.PAUSE, completionHandler = null)
        webView.configuration.userContentController.removeScriptMessageHandlerForName(AppConfig.IOS_BRIDGE)
        webView.navigationDelegate = null
    }
}

/** Keeps navigation inside the game, and reloads if WebKit's content process is killed. */
private class NavigationDelegate : NSObject(), WKNavigationDelegateProtocol {

    override fun webView(
        webView: WKWebView,
        decidePolicyForNavigationAction: WKNavigationAction,
        decisionHandler: (WKNavigationActionPolicy) -> Unit
    ) {
        val nsUrl = decidePolicyForNavigationAction.request.URL
        when (NavigationPolicy.ios.decide(nsUrl?.absoluteString.orEmpty())) {
            NavigationPolicy.Decision.ALLOW -> decisionHandler(WKNavigationActionPolicy.WKNavigationActionPolicyAllow)
            NavigationPolicy.Decision.BLOCK -> decisionHandler(WKNavigationActionPolicy.WKNavigationActionPolicyCancel)
            NavigationPolicy.Decision.EXTERNAL -> {
                // Email link from the Grown-ups corner: open the Mail app.
                decisionHandler(WKNavigationActionPolicy.WKNavigationActionPolicyCancel)
                nsUrl?.let { UIApplication.sharedApplication.openURL(it, options = emptyMap<Any?, Any?>(), completionHandler = null) }
            }
        }
    }

    override fun webViewWebContentProcessDidTerminate(webView: WKWebView) {
        webView.reload()
    }
}

/** Passes the page's `webkit.messageHandlers.ttnative.postMessage(json)` to the speech bridge. */
private class BridgeMessageHandler(private val bridge: SpeechBridge) : NSObject(), WKScriptMessageHandlerProtocol {
    override fun userContentController(userContentController: WKUserContentController, didReceiveScriptMessage: WKScriptMessage) {
        val body = didReceiveScriptMessage.body as? String ?: return
        if (didReceiveScriptMessage.frameInfo.mainFrame) bridge.onMessage(body)
    }
}
