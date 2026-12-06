// Root build: declares the plugins (applied in the modules) and the task that copies the built game
// (../dist: index.html + voice/) into the iOS app. Android copies it itself (see androidApp).
plugins {
    alias(libs.plugins.androidApplication) apply false
    alias(libs.plugins.androidLibrary) apply false
    alias(libs.plugins.kotlinAndroid) apply false
    alias(libs.plugins.kotlinMultiplatform) apply false
    alias(libs.plugins.composeMultiplatform) apply false
    alias(libs.plugins.composeCompiler) apply false
}

/** Copies the game into iosApp/web (an Xcode folder reference). Run by Xcode's pre-build script. */
tasks.register<Sync>("syncIosWeb") {
    description = "Copies ../dist/index.html and ../dist/voice into iosApp/web."
    // The built web game: run `node build.js` (and tools/render_voice.py for the voice) in the repo root.
    val dist = layout.projectDirectory.dir("../dist")
    val index = dist.file("index.html").asFile // a plain File, so the check below is configuration-cache safe
    from(dist) {
        include("index.html", "voice/**")
    }
    into(layout.projectDirectory.dir("iosApp/web"))
    preserve { include("README.txt") }
    doFirst { check(index.exists()) { "Build the game first: node build.js (repo root)" } }
}
