package com.tinythinkers.app.core

/**
 * Maps request paths to bundled files and gives each file its content type.
 * Used by the iOS URL-scheme handler (Android's WebViewAssetLoader does the same job itself, but the
 * shared rules document and test exactly what the game needs).
 */
object WebAssets {

    /** Content types for every kind of file the game ships. Unknown types are served as raw bytes. */
    private val mimeTypes = mapOf(
        "html" to "text/html",
        "js" to "text/javascript",
        "css" to "text/css",
        "json" to "application/json",
        "bin" to "application/octet-stream",
        "mp3" to "audio/mpeg",
        "svg" to "image/svg+xml",
        "png" to "image/png",
        "woff2" to "font/woff2",
        "txt" to "text/plain"
    )

    /** Content type for [path], from its extension (case-insensitive). */
    fun mimeTypeFor(path: String): String =
        mimeTypes[path.substringAfterLast('/').substringAfterLast('.', "").lowercase()] ?: "application/octet-stream"

    /** True for text types, which are sent with a UTF-8 charset. */
    fun isText(mimeType: String): Boolean =
        mimeType.startsWith("text/") || mimeType == "application/json" || mimeType == "image/svg+xml"

    /**
     * Turns a URL path into a file path relative to the web root, or null when the request must be
     * refused. "/" means the start page. Percent-escapes are decoded; "." segments are dropped; any ".."
     * segment, backslash or empty result is refused, so a page can never read files outside the web root.
     */
    fun resolve(urlPath: String): String? {
        val decoded = percentDecode(urlPath) ?: return null
        if ('\\' in decoded || '\u0000' in decoded) return null
        val segments = decoded.split('/').filter { it.isNotEmpty() && it != "." }
        if (segments.any { it == ".." }) return null
        return if (segments.isEmpty()) AppConfig.ENTRY else segments.joinToString("/")
    }

    /** Decodes %XX escapes as UTF-8; returns null for malformed escapes. */
    internal fun percentDecode(text: String): String? {
        if ('%' !in text) return text
        val bytes = ArrayList<Byte>(text.length)
        var i = 0
        while (i < text.length) {
            val c = text[i]
            if (c == '%') {
                if (i + 2 >= text.length) return null
                val hex = text.substring(i + 1, i + 3).toIntOrNull(16) ?: return null
                bytes.add(hex.toByte()); i += 3
            } else {
                c.toString().encodeToByteArray().forEach { bytes.add(it) }; i++
            }
        }
        return bytes.toByteArray().decodeToString()
    }
}
