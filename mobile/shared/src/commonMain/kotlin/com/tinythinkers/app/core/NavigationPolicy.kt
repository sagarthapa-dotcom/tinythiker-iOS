package com.tinythinkers.app.core

/**
 * Decides what the game's web view may load. This is a children's app, so it never leaves the bundled
 * game: pages from the app's own origin are allowed, a few harmless internal schemes are allowed, email
 * links (only in the Grown-ups corner, behind its press-and-hold gate) are handed to the device's mail
 * app, and everything else (web sites, app-store links, phone, other apps) is blocked.
 *
 * Pattern: a small pure policy object, used by both the Android WebViewClient and the iOS navigation
 * delegate, so the rule is written and tested once.
 *
 * @param appOrigin the origin the app serves the game from (see [AppConfig])
 */
class NavigationPolicy(appOrigin: String) {

    /** What to do with a navigation: show it in the web view, ignore it, or hand it to the system (mail app). */
    enum class Decision { ALLOW, BLOCK, EXTERNAL }

    private val origin: String = WebUrl.parse(appOrigin)?.origin
        ?: throw IllegalArgumentException("Not an origin: $appOrigin")

    /** Schemes that never leave the device and are needed by the page (blank frames, inline data, blobs). */
    private val internalSchemes = setOf("about", "data", "blob")

    /** Schemes opened by the device itself: the "email us" link in the Grown-ups corner. */
    private val externalSchemes = setOf("mailto")

    /**
     * Returns [Decision.ALLOW] for the app's own pages and internal schemes, [Decision.EXTERNAL] for email
     * links, and [Decision.BLOCK] otherwise (including anything that cannot be parsed).
     */
    fun decide(url: String): Decision {
        val parsed = WebUrl.parse(url) ?: return Decision.BLOCK
        return when {
            parsed.scheme in internalSchemes -> Decision.ALLOW
            parsed.scheme in externalSchemes -> Decision.EXTERNAL
            parsed.origin == origin -> Decision.ALLOW
            else -> Decision.BLOCK
        }
    }

    companion object {
        /** The policy for the Android app. */
        val android: NavigationPolicy by lazy { NavigationPolicy(AppConfig.ANDROID_ORIGIN) }

        /** The policy for the iOS app. */
        val ios: NavigationPolicy by lazy { NavigationPolicy(AppConfig.IOS_ORIGIN) }
    }
}
