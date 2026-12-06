package com.tinythinkers.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import com.tinythinkers.app.core.TextToSpeech
import platform.AVFAudio.AVSpeechBoundary
import platform.AVFAudio.AVSpeechSynthesisVoice
import platform.AVFAudio.AVSpeechSynthesizer
import platform.AVFAudio.AVSpeechUtterance
import platform.AVFAudio.AVSpeechUtteranceDefaultSpeechRate
import platform.AVFAudio.AVSpeechUtteranceMaximumSpeechRate
import platform.AVFAudio.AVSpeechUtteranceMinimumSpeechRate

/**
 * iOS text-to-speech (AVSpeechSynthesizer), used only for lines without a recording.
 *
 * Picks the most natural installed English voice: Premium, then Enhanced, then Default quality,
 * preferring US English. Parents can download better voices in Settings → Accessibility → Spoken
 * Content → Voices, and the app uses them automatically.
 */
class IosTextToSpeech : TextToSpeech {

    private val synthesizer = AVSpeechSynthesizer()

    /** Chosen once; the voice list does not change while the app runs. */
    private val voice: AVSpeechSynthesisVoice? by lazy { bestVoice() }

    override fun speak(text: String, rate: Double) {
        synthesizer.stopSpeakingAtBoundary(AVSpeechBoundary.AVSpeechBoundaryImmediate)
        val utterance = AVSpeechUtterance.speechUtteranceWithString(text)
        // The page's rate is relative to normal speech (1.0); iOS's normal rate is AVSpeechUtteranceDefaultSpeechRate.
        utterance.rate = (AVSpeechUtteranceDefaultSpeechRate * rate.toFloat())
            .coerceIn(AVSpeechUtteranceMinimumSpeechRate, AVSpeechUtteranceMaximumSpeechRate)
        utterance.pitchMultiplier = PITCH
        utterance.voice = voice
        synthesizer.speakUtterance(utterance)
    }

    override fun stop() {
        synthesizer.stopSpeakingAtBoundary(AVSpeechBoundary.AVSpeechBoundaryImmediate)
    }

    override fun release() = stop()

    private companion object {
        const val PITCH = 1.05f

        /** Highest-quality English voice; US English wins ties. */
        fun bestVoice(): AVSpeechSynthesisVoice? = AVSpeechSynthesisVoice.speechVoices()
            .filterIsInstance<AVSpeechSynthesisVoice>()
            .filter { it.language.startsWith("en") }
            // quality is 1 (default), 2 (enhanced) or 3 (premium)
            .maxWithOrNull(compareBy<AVSpeechSynthesisVoice>({ it.quality }, { it.language == "en-US" }))
            ?: AVSpeechSynthesisVoice.voiceWithLanguage("en-US")
    }
}

/** Creates the engine once for this screen. */
@Composable
actual fun rememberTextToSpeech(): TextToSpeech = remember { IosTextToSpeech() }
