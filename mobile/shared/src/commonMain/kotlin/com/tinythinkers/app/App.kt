package com.tinythinkers.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.tinythinkers.app.core.AppConfig
import com.tinythinkers.app.core.SpeechBridge
import com.tinythinkers.app.core.TextToSpeech

/**
 * The whole app: the game page, full screen, on the game's sky-blue background, kept clear of notches,
 * rounded corners and system bars on phones and tablets.
 *
 * The same composable runs on Android (from MainActivity) and iOS (from MainViewController); only the
 * web view and the speech engine are platform code ([GameWebView], [rememberTextToSpeech]).
 */
@Composable
fun App() {
    val tts = rememberTextToSpeech()
    val bridge = remember(tts) { SpeechBridge(tts) { message -> println("TinyThinkers: $message") } }
    // Free the speech engine when the screen leaves composition.
    DisposableEffect(bridge) { onDispose { bridge.close() } }

    Box(
        Modifier
            .fillMaxSize()
            .background(Color(AppConfig.BACKGROUND_ARGB))
            .windowInsetsPadding(WindowInsets.safeDrawing)
    ) {
        GameWebView(bridge = bridge, modifier = Modifier.fillMaxSize())
    }
}

/** The platform's text-to-speech engine, created once per screen. */
@Composable
expect fun rememberTextToSpeech(): TextToSpeech

/**
 * The web view showing the bundled game, served from the app's private origin, with the speech
 * [bridge] connected and navigation limited to the game itself.
 */
@Composable
expect fun GameWebView(bridge: SpeechBridge, modifier: Modifier)
