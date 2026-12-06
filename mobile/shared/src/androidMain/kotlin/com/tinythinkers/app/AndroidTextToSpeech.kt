package com.tinythinkers.app

import android.content.Context
import android.speech.tts.TextToSpeech.OnInitListener
import android.speech.tts.Voice
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.tinythinkers.app.core.TextToSpeech
import java.util.Locale
import android.speech.tts.TextToSpeech as Engine

/**
 * Android's text-to-speech, used only for lines without a recording.
 *
 * The engine starts asynchronously: a line requested before it is ready is kept and spoken as soon as
 * it is. Once ready, the most natural installed English voice is chosen (highest quality, on-device,
 * fully installed), with a slightly raised pitch that suits a children's game.
 */
class AndroidTextToSpeech(context: Context) : TextToSpeech, OnInitListener {

    private val engine = Engine(context.applicationContext, this)

    @Volatile private var ready = false
    @Volatile private var released = false
    private var pending: Pair<String, Double>? = null

    /** Called by the engine once it has started. */
    override fun onInit(status: Int) {
        if (released || status != Engine.SUCCESS) return
        engine.language = Locale.US
        bestVoice(engine.voices.orEmpty())?.let { engine.voice = it }
        engine.setPitch(PITCH)
        ready = true
        pending?.let { (text, rate) -> pending = null; speak(text, rate) }
    }

    override fun speak(text: String, rate: Double) {
        if (released) return
        if (!ready) { pending = text to rate; return }
        engine.setSpeechRate(rate.toFloat())
        engine.speak(text, Engine.QUEUE_FLUSH, null, UTTERANCE_ID)
    }

    override fun stop() {
        pending = null
        if (ready) engine.stop()
    }

    override fun release() {
        released = true
        pending = null
        engine.shutdown()
    }

    companion object {
        private const val UTTERANCE_ID = "tiny-thinkers"
        private const val PITCH = 1.05f

        /**
         * The most natural English voice: on-device and fully installed first, then highest quality,
         * preferring US English. Returns null to keep the engine's default.
         */
        internal fun bestVoice(voices: Collection<Voice>): Voice? = voices
            .filter { it.locale.language == "en" && !it.isNetworkConnectionRequired && Engine.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty() }
            .maxWithOrNull(compareBy<Voice>({ it.quality }, { it.locale.country == "US" }, { -it.latency }))
    }
}

/** Creates the engine once for this screen. */
@Composable
actual fun rememberTextToSpeech(): TextToSpeech {
    val context = LocalContext.current
    return remember { AndroidTextToSpeech(context) }
}
