package com.tinythinkers.app.core

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Tests for URL parsing: the base of the navigation policy. */
class WebUrlTest {
    @Test
    fun parsesSchemeHostAndPath() {
        assertEquals(WebUrl("https", "appassets.androidplatform.net", "/assets/web/index.html"),
            WebUrl.parse("https://appassets.androidplatform.net/assets/web/index.html?x=1#top"))
        assertEquals(WebUrl("tinythinkers", "app", "/voice/pack.mp3"), WebUrl.parse("TinyThinkers://APP/voice/pack.mp3"))
    }

    @Test
    fun dropsPortAndUserInfoFromHost() {
        assertEquals("evil.com", WebUrl.parse("https://appassets.androidplatform.net@evil.com:443/x")?.host)
    }

    @Test
    fun opaqueUrlsKeepOnlyTheirScheme() {
        assertEquals(WebUrl("about", "", ""), WebUrl.parse("about:blank"))
        assertEquals("mailto:", WebUrl.parse("mailto:someone@example.com")?.origin)
    }

    @Test
    fun rootPathDefaultsToSlash() {
        assertEquals("/", WebUrl.parse("tinythinkers://app")?.path)
        assertEquals("/", WebUrl.parse("tinythinkers://app?x")?.path)
    }

    @Test
    fun rejectsTextWithoutAScheme() {
        assertNull(WebUrl.parse("index.html"))
        assertNull(WebUrl.parse(":nothing"))
        assertNull(WebUrl.parse("1http://x"))
    }
}

/** Tests for the rule that keeps children inside the bundled game. */
class NavigationPolicyTest {
    private val android = NavigationPolicy.android
    private val ios = NavigationPolicy.ios

    @Test
    fun allowsTheAppsOwnPages() {
        assertEquals(NavigationPolicy.Decision.ALLOW, android.decide(AppConfig.androidEntryUrl))
        assertEquals(NavigationPolicy.Decision.ALLOW, ios.decide(AppConfig.iosEntryUrl))
        assertEquals(NavigationPolicy.Decision.ALLOW, ios.decide("tinythinkers://app/voice/index.json"))
    }

    @Test
    fun allowsHarmlessInternalSchemes() {
        for (url in listOf("about:blank", "data:text/plain,hi", "blob:tinythinkers://app/1234")) {
            assertEquals(NavigationPolicy.Decision.ALLOW, ios.decide(url), url)
        }
    }

    @Test
    fun blocksEverythingElse() {
        val outside = listOf(
            "https://www.youtube.com/watch?v=1", "http://appassets.androidplatform.net/assets/web/index.html",
            "https://appassets.androidplatform.net.evil.com/", "https://appassets.androidplatform.net@evil.com/",
            "tel:123", "sms:123", "intent://scan#Intent;end", "itms-apps://apps.apple.com/app/id1", "file:///etc/passwd",
            "tinythinkers://other/index.html", "not a url"
        )
        for (url in outside) assertEquals(NavigationPolicy.Decision.BLOCK, android.decide(url), url)
        assertEquals(NavigationPolicy.Decision.BLOCK, ios.decide(AppConfig.androidEntryUrl), "each app has its own origin")
    }

    @Test
    fun handsEmailLinksToTheMailApp() {
        assertEquals(NavigationPolicy.Decision.EXTERNAL, ios.decide("mailto:hello@example.com?subject=Tiny%20Thinkers"))
        assertEquals(NavigationPolicy.Decision.EXTERNAL, android.decide("MAILTO:hello@example.com"))
    }

    @Test
    fun refusesABadOrigin() {
        assertFailsWith<IllegalArgumentException> { NavigationPolicy("no origin here") }
    }
}

/** Tests for mapping requests to bundled files (used by the iOS scheme handler). */
class WebAssetsTest {
    @Test
    fun resolvesPathsInsideTheWebRoot() {
        assertEquals("index.html", WebAssets.resolve("/"))
        assertEquals("index.html", WebAssets.resolve(""))
        assertEquals("voice/pack.mp3", WebAssets.resolve("/voice/pack.mp3"))
        assertEquals("voice/index.json", WebAssets.resolve("/./voice//index.json"))
        assertEquals("my file.txt", WebAssets.resolve("/my%20file.txt"))
    }

    @Test
    fun refusesEscapesFromTheWebRoot() {
        for (p in listOf("/../secret", "/voice/../../x", "/%2e%2e/x", "/a\\b", "/bad%2", "/bad%zz", "/x%00y")) {
            assertNull(WebAssets.resolve(p), p)
        }
    }

    @Test
    fun givesEachFileItsContentType() {
        assertEquals("text/html", WebAssets.mimeTypeFor("index.html"))
        assertEquals("application/json", WebAssets.mimeTypeFor("voice/index.json"))
        assertEquals("audio/mpeg", WebAssets.mimeTypeFor("voice/pack.mp3"))
        assertEquals("application/octet-stream", WebAssets.mimeTypeFor("data.bin"))
        assertEquals("audio/mpeg", WebAssets.mimeTypeFor("A.MP3"))
        assertEquals("application/octet-stream", WebAssets.mimeTypeFor("README"))
        assertTrue(WebAssets.isText("text/html") && WebAssets.isText("application/json"))
        assertTrue(!WebAssets.isText("audio/mpeg"))
    }

    @Test
    fun decodesUtf8PercentEscapes() {
        assertEquals("é", WebAssets.percentDecode("%C3%A9"))
    }
}

/** Tests for the page → app message protocol. */
class BridgeCommandTest {
    @Test
    fun parsesSpeak() {
        assertEquals(BridgeCommand.Speak("Find the cat!", 0.92), BridgeCommand.parse("""{"type":"speak","text":"Find the cat!","rate":0.92}"""))
    }

    @Test
    fun parsesStop() {
        assertEquals(BridgeCommand.Stop, BridgeCommand.parse("""{ "type" : "stop" }"""))
    }

    @Test
    fun decodesEscapesInText() {
        assertEquals(BridgeCommand.Speak("Who says \"Moo\"?\n", 1.0).text.trim(),
            (BridgeCommand.parse("""{"type":"speak","text":"Who says \"Moo\"?\n"}""") as BridgeCommand.Speak).text)
        assertEquals("“Moo”", (BridgeCommand.parse("""{"type":"speak","text":"“Moo”"}""") as BridgeCommand.Speak).text)
    }

    @Test
    fun clampsRateAndDefaultsIt() {
        assertEquals(1.5, (BridgeCommand.parse("""{"type":"speak","text":"Hi","rate":9}""") as BridgeCommand.Speak).rate)
        assertEquals(0.5, (BridgeCommand.parse("""{"type":"speak","text":"Hi","rate":-1e3}""") as BridgeCommand.Speak).rate)
        assertEquals(1.0, (BridgeCommand.parse("""{"type":"speak","text":"Hi","rate":null}""") as BridgeCommand.Speak).rate)
    }

    @Test
    fun ignoresBadMessages() {
        val bad = listOf(
            "", "[]", "not json", """{"type":"speak"}""", """{"type":"speak","text":"   "}""", """{"type":"jump"}""",
            """{"type":"speak","text":"hi"} trailing""", """{"type":"speak","text":{"nested":1}}""",
            """{"type":"speak","text":"${"a".repeat(BridgeCommand.MAX_TEXT + 1)}"}""", "{\"type\":\"speak\",\"text\":\"a\u0001\"}"
        )
        for (json in bad) assertIs<BridgeCommand.Ignored>(BridgeCommand.parse(json), json)
    }
}

/** Tests for routing bridge messages to the speech engine. */
class SpeechBridgeTest {
    /** Records what the bridge asked the engine to do. */
    private class FakeTts : TextToSpeech {
        val calls = mutableListOf<String>()
        override fun speak(text: String, rate: Double) { calls += "speak:$text@$rate" }
        override fun stop() { calls += "stop" }
        override fun release() { calls += "release" }
    }

    @Test
    fun routesSpeakAndStop() {
        val tts = FakeTts()
        val bridge = SpeechBridge(tts)
        bridge.onMessage("""{"type":"speak","text":"Yes!","rate":1}""")
        bridge.onMessage("""{"type":"stop"}""")
        assertEquals(listOf("speak:Yes!@1.0", "stop"), tts.calls)
    }

    @Test
    fun logsAndSkipsIgnoredMessages() {
        val tts = FakeTts()
        val logs = mutableListOf<String>()
        SpeechBridge(tts) { logs += it }.onMessage("oops")
        assertTrue(tts.calls.isEmpty())
        assertEquals(1, logs.size)
    }

    @Test
    fun closeStopsAndReleases() {
        val tts = FakeTts()
        SpeechBridge(tts).close()
        assertEquals(listOf("stop", "release"), tts.calls)
    }
}

/** Tests for the injected page scripts. */
class InjectedScriptsTest {
    @Test
    fun appModeDisablesZoomAndSelectionOnce() {
        val s = InjectedScripts.APP_MODE
        assertTrue("user-scalable=no" in s && "user-select:none" in s && "contextmenu" in s)
        assertTrue("classList.contains('in-app')" in s, "guarded against running twice")
    }

    @Test
    fun backCallsThePageHook() {
        assertTrue("window.ttBack" in InjectedScripts.BACK)
    }

    @Test
    fun pauseCallsThePageHook() {
        assertTrue("window.ttPause" in InjectedScripts.PAUSE)
    }
}
