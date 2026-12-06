package com.tinythinkers.app.core

/**
 * Where the bundled game lives inside each app, and the one origin the web view may show.
 *
 * The game is the same offline web page on both platforms (index.html + voice pack), shipped inside the
 * app. Each platform serves it from a private origin, never from the internet:
 *  - Android: `https://appassets.androidplatform.net/assets/web/…`, served by androidx WebViewAssetLoader
 *    from the APK's `assets/web` folder (a https origin, so `fetch` and `localStorage` behave normally).
 *  - iOS: `tinythinkers://app/…`, served by our WKURLSchemeHandler from the bundle's `web` folder.
 */
object AppConfig {
    /** Folder (inside Android assets / the iOS bundle) holding index.html and voice/. */
    const val WEB_ROOT = "web"

    /** The page to open. */
    const val ENTRY = "index.html"

    /** Android: WebViewAssetLoader's reserved host, and the path prefix it maps to the assets folder. */
    const val ANDROID_ORIGIN = "https://appassets.androidplatform.net"
    const val ANDROID_ASSETS_PREFIX = "/assets/"

    /** iOS: custom URL scheme handled by the app itself. */
    const val IOS_SCHEME = "tinythinkers"
    const val IOS_HOST = "app"
    const val IOS_ORIGIN = "$IOS_SCHEME://$IOS_HOST"

    /** Name of the JavaScript bridge: Android interface object / iOS script message handler. */
    const val ANDROID_BRIDGE = "TTNativeAndroid"
    const val IOS_BRIDGE = "ttnative"

    /** Full URL of the game's start page on Android. */
    val androidEntryUrl: String get() = "$ANDROID_ORIGIN${ANDROID_ASSETS_PREFIX}$WEB_ROOT/$ENTRY"

    /** Full URL of the game's start page on iOS. */
    val iosEntryUrl: String get() = "$IOS_ORIGIN/$ENTRY"

    /** Background colour shown behind the page while it loads (the game's sky blue), as ARGB. */
    const val BACKGROUND_ARGB: Long = 0xFF7EC8E3
}
