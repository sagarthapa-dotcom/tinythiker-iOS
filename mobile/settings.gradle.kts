// Tiny Thinkers mobile: one Kotlin Multiplatform module (shared) used by the Android app (androidApp)
// and the iOS app (iosApp, an Xcode project generated from iosApp/project.yml).
rootProject.name = "TinyThinkers"
enableFeaturePreview("TYPESAFE_PROJECT_ACCESSORS")

pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}

include(":shared")
include(":androidApp")
