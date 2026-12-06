package com.tinythinkers.app.core

/**
 * The parts of a URL the app needs (scheme, host, path), parsed without platform libraries so the
 * same rules run and are tested on Android and iOS.
 *
 * Only absolute URLs with an authority (`scheme://host/path`) produce a host; opaque URLs such as
 * `about:blank` or `data:…` keep only their scheme.
 *
 * @property scheme lower-case scheme, e.g. "https"
 * @property host lower-case host without port, or "" when there is none
 * @property path path starting with "/", without query or fragment ("" for opaque URLs)
 */
data class WebUrl(val scheme: String, val host: String, val path: String) {

    /** "scheme://host", the origin used for same-origin checks. */
    val origin: String get() = if (host.isEmpty()) "$scheme:" else "$scheme://$host"

    companion object {
        /**
         * Parses [raw]; returns null when it has no valid scheme.
         * Ports and user info are dropped from the host; query and fragment are dropped from the path.
         */
        fun parse(raw: String): WebUrl? {
            val text = raw.trim()
            val colon = text.indexOf(':')
            if (colon <= 0) return null
            val scheme = text.substring(0, colon).lowercase()
            // A scheme is a letter followed by letters, digits, '+', '-' or '.'.
            if (!scheme.first().isLetter() || !scheme.all { it.isLetterOrDigit() || it in "+-." }) return null
            val rest = text.substring(colon + 1)
            if (!rest.startsWith("//")) return WebUrl(scheme, "", "")
            val afterSlashes = rest.substring(2)
            val pathStart = afterSlashes.indexOfFirst { it == '/' || it == '?' || it == '#' }
            val authority = if (pathStart < 0) afterSlashes else afterSlashes.substring(0, pathStart)
            val host = authority.substringAfterLast('@').substringBefore(':').lowercase()
            val tail = if (pathStart < 0) "" else afterSlashes.substring(pathStart)
            val path = tail.substringBefore('?').substringBefore('#').ifEmpty { "/" }.let { if (it.startsWith("/")) it else "/$it" }
            return WebUrl(scheme, host, path)
        }
    }
}
