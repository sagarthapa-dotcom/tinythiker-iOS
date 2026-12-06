package com.tinythinkers.app.core

/**
 * The platform's text-to-speech engine (Android TextToSpeech, iOS AVSpeechSynthesizer).
 * Used only for lines the recorded narrator has no recording for.
 */
interface TextToSpeech {
    /** Speaks [text], replacing anything still being spoken. [rate] is 1.0 for normal speed. */
    fun speak(text: String, rate: Double)

    /** Stops speaking immediately. */
    fun stop()

    /** Frees the engine (when the screen goes away). */
    fun release()
}

/**
 * Receives the page's bridge messages and drives the [tts] engine.
 *
 * Pattern: adapter between the web page's JSON protocol ([BridgeCommand]) and the platform engine,
 * with no platform code of its own, so the routing is unit-tested once for both apps.
 *
 * @param tts the platform engine
 * @param log where ignored messages are reported (debug builds print them; tests collect them)
 */
class SpeechBridge(
    private val tts: TextToSpeech,
    private val log: (String) -> Unit = {}
) {
    /** Handles one raw JSON message from the page; returns the command that was acted on. */
    fun onMessage(json: String): BridgeCommand {
        val command = BridgeCommand.parse(json)
        when (command) {
            is BridgeCommand.Speak -> tts.speak(command.text, command.rate)
            BridgeCommand.Stop -> tts.stop()
            is BridgeCommand.Ignored -> log("bridge message ignored: ${command.reason}")
        }
        return command
    }

    /** Stops speech and frees the engine. */
    fun close() {
        tts.stop()
        tts.release()
    }
}
