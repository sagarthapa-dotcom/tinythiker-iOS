# Keep the methods the page calls through the JavaScript bridge (older web views only).
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
