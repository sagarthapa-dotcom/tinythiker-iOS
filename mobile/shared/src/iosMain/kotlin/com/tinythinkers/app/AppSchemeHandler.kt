package com.tinythinkers.app

import com.tinythinkers.app.core.AppConfig
import com.tinythinkers.app.core.WebAssets
import kotlinx.cinterop.ObjCSignatureOverride
import platform.Foundation.NSBundle
import platform.Foundation.NSData
import platform.Foundation.NSHTTPURLResponse
import platform.Foundation.dataWithContentsOfFile
import platform.WebKit.WKURLSchemeHandlerProtocol
import platform.WebKit.WKURLSchemeTaskProtocol
import platform.WebKit.WKWebView
import platform.darwin.NSObject

/**
 * Serves the bundled game at `tinythinkers://app/…` from the app bundle's `web` folder.
 *
 * WKWebView cannot `fetch` from file:// URLs, and the game fetches its voice pack, so the files are
 * served through this custom scheme instead: a real origin for fetch and localStorage, nothing on the
 * internet. Paths are checked by [WebAssets.resolve], so a request can never reach files outside `web`.
 */
class AppSchemeHandler : NSObject(), WKURLSchemeHandlerProtocol {

    /** Folder holding index.html and voice/ inside the app bundle. */
    private val webRoot: String? = NSBundle.mainBundle.resourcePath?.let { "$it/${AppConfig.WEB_ROOT}" }

    @ObjCSignatureOverride
    override fun webView(webView: WKWebView, startURLSchemeTask: WKURLSchemeTaskProtocol) {
        val task = startURLSchemeTask
        val url = task.request.URL ?: return
        val relative = if (url.host == AppConfig.IOS_HOST) url.path?.let { WebAssets.resolve(it) } else null
        val data: NSData? = if (relative != null && webRoot != null) NSData.dataWithContentsOfFile("$webRoot/$relative") else null

        if (relative == null || data == null) {
            // Unknown file: a plain 404, so the page's own fallbacks run (e.g. device voice instead of recordings).
            val notFound = NSHTTPURLResponse(uRL = url, statusCode = 404, HTTPVersion = "HTTP/1.1", headerFields = null)
            task.didReceiveResponse(notFound)
            task.didFinish()
            return
        }

        val mime = WebAssets.mimeTypeFor(relative)
        val contentType = if (WebAssets.isText(mime)) "$mime; charset=utf-8" else mime
        val headers = mapOf<Any?, Any?>(
            "Content-Type" to contentType,
            "Content-Length" to data.length.toString(),
            "Cache-Control" to "no-cache"
        )
        val response = NSHTTPURLResponse(uRL = url, statusCode = 200, HTTPVersion = "HTTP/1.1", headerFields = headers)
        task.didReceiveResponse(response)
        task.didReceiveData(data)
        task.didFinish()
    }

    @ObjCSignatureOverride
    override fun webView(webView: WKWebView, stopURLSchemeTask: WKURLSchemeTaskProtocol) {
        // Files are answered synchronously, so there is never a task left to cancel.
    }
}
