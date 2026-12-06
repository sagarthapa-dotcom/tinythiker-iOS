package com.tinythinkers.app.core

/**
 * JavaScript the apps run in the page once it has loaded, to make the web page feel like a native app:
 *  - no pinch-zoom or double-tap zoom (small fingers trigger them by accident),
 *  - no text selection, copy menus or long-press image previews,
 *  - no rubber-band overscroll glow,
 *  - a marker class (`in-app`) the page can style against.
 * The same script runs on both platforms.
 */
object InjectedScripts {

    /** Script run after the page loads. Safe to run more than once. */
    val APP_MODE: String = """
        (function () {
          if (document.documentElement.classList.contains('in-app')) return;
          document.documentElement.classList.add('in-app');
          var meta = document.querySelector('meta[name=viewport]') || document.head.appendChild(document.createElement('meta'));
          meta.name = 'viewport';
          meta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
          var style = document.createElement('style');
          style.textContent = 'html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}';
          document.head.appendChild(style);
          document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        })();
    """.trimIndent()

    /**
     * Script for the Android Back button: asks the page to go back to its map. The page's `ttBack()`
     * returns true when it handled the press, false when already on the map (then the app may close).
     */
    const val BACK: String = "(function(){return !!(window.ttBack && window.ttBack());})()"

    /** Script run when the app goes to the background: the page stops every voice and sound. */
    const val PAUSE: String = "window.ttPause && window.ttPause();"
}
