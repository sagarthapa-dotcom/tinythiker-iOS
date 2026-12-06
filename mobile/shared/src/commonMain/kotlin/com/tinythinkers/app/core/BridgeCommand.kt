package com.tinythinkers.app.core

/**
 * A message from the game page to the app, sent as JSON through the platform bridge:
 *   {"type":"speak","text":"Find the cat!","rate":0.92}
 *   {"type":"stop"}
 *
 * Pattern: sealed command hierarchy + a strict parser. Anything malformed, unknown or oversized becomes
 * [Ignored], so a bad message can never crash the app.
 */
sealed interface BridgeCommand {
    /** Read [text] aloud at [rate] (1.0 = the page's normal speed). */
    data class Speak(val text: String, val rate: Double) : BridgeCommand

    /** Stop speaking. */
    data object Stop : BridgeCommand

    /** Not understood; [reason] is for logs only. */
    data class Ignored(val reason: String) : BridgeCommand

    companion object {
        /** Longest text the app will read in one go (the game's lines are far shorter). */
        const val MAX_TEXT = 600

        /** Allowed speaking-rate range (the page's own slider is 0.6–1.1). */
        val RATE_RANGE = 0.5..1.5

        /** Parses one bridge message. */
        fun parse(json: String): BridgeCommand {
            if (json.length > MAX_TEXT * 4) return Ignored("too long")
            val obj = FlatJson.parseObject(json) ?: return Ignored("not a JSON object")
            return when (obj["type"]) {
                "stop" -> Stop
                "speak" -> {
                    val text = (obj["text"] as? String)?.trim().orEmpty()
                    when {
                        text.isEmpty() -> Ignored("empty text")
                        text.length > MAX_TEXT -> Ignored("text too long")
                        else -> Speak(text, ((obj["rate"] as? Double) ?: 1.0).coerceIn(RATE_RANGE))
                    }
                }
                else -> Ignored("unknown type")
            }
        }
    }
}

/**
 * A minimal JSON reader for one flat object whose values are strings, numbers, booleans or null — all
 * the bridge needs, without pulling a serialization library into the app. Nested objects and arrays are
 * rejected (the parser returns null).
 */
internal object FlatJson {

    /** Parses `{"k": value, …}` into a map (numbers become Double), or null when the text is not that. */
    fun parseObject(text: String): Map<String, Any?>? = try {
        Reader(text).readObject()
    } catch (e: IllegalStateException) {
        null
    }

    /** Cursor over the text; every read method throws IllegalStateException on bad input. */
    private class Reader(private val s: String) {
        private var i = 0

        fun readObject(): Map<String, Any?> {
            skipSpace(); expect('{')
            val out = LinkedHashMap<String, Any?>()
            skipSpace()
            if (peek() == '}') { i++; return out.also { end() } }
            while (true) {
                skipSpace(); val key = readString()
                skipSpace(); expect(':')
                skipSpace(); out[key] = readValue()
                skipSpace()
                when (next()) {
                    ',' -> continue
                    '}' -> return out.also { end() }
                    else -> error("expected , or }")
                }
            }
        }

        private fun readValue(): Any? = when (peek()) {
            '"' -> readString()
            't' -> word("true", true)
            'f' -> word("false", false)
            'n' -> word("null", null)
            else -> readNumber()
        }

        private fun readString(): String {
            expect('"')
            val sb = StringBuilder()
            while (true) {
                val c = next()
                when (c) {
                    '"' -> return sb.toString()
                    '\\' -> when (val e = next()) {
                        '"', '\\', '/' -> sb.append(e)
                        'b' -> sb.append('\b'); 'f' -> sb.append('\u000C'); 'n' -> sb.append('\n')
                        'r' -> sb.append('\r'); 't' -> sb.append('\t')
                        'u' -> { check(i + 4 <= s.length) { "bad escape" }; sb.append(s.substring(i, i + 4).toInt(16).toChar()); i += 4 }
                        else -> error("bad escape")
                    }
                    else -> { check(c >= ' ') { "control character" }; sb.append(c) }
                }
            }
        }

        private fun readNumber(): Double {
            val start = i
            while (i < s.length && (s[i].isDigit() || s[i] in "+-.eE")) i++
            return s.substring(start, i).toDoubleOrNull() ?: error("bad number")
        }

        private fun word(w: String, value: Any?): Any? {
            check(s.startsWith(w, i)) { "bad literal" }; i += w.length; return value
        }

        private fun skipSpace() { while (i < s.length && s[i].isWhitespace()) i++ }
        private fun peek(): Char { check(i < s.length) { "unexpected end" }; return s[i] }
        private fun next(): Char = peek().also { i++ }
        private fun expect(c: Char) { check(next() == c) { "expected $c" } }
        private fun end() { skipSpace(); check(i == s.length) { "trailing text" } }
    }
}
