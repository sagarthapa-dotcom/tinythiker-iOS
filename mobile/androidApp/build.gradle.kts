import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

// The Android app (phones and tablets): an activity hosting the shared Compose UI, with the game copied
// into assets/web at build time.
plugins {
    alias(libs.plugins.androidApplication)
    alias(libs.plugins.kotlinAndroid)
    alias(libs.plugins.composeCompiler)
}

/** Release signing, read from mobile/keystore.properties (never committed). See STORE.md. */
val keystore = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "com.tinythinkers.app"
    compileSdk = libs.versions.android.compileSdk.get().toInt()

    defaultConfig {
        applicationId = providers.gradleProperty("tt.appId").get()
        minSdk = libs.versions.android.minSdk.get().toInt()
        targetSdk = libs.versions.android.targetSdk.get().toInt()
        versionCode = providers.gradleProperty("tt.versionCode").get().toInt()
        versionName = providers.gradleProperty("tt.versionName").get()
    }

    signingConfigs {
        if (keystore.isNotEmpty()) {
            create("release") {
                storeFile = rootProject.file(keystore.getProperty("storeFile"))
                storePassword = keystore.getProperty("storePassword")
                keyAlias = keystore.getProperty("keyAlias")
                keyPassword = keystore.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    // The voice pack and clips are already compressed audio: store them as-is for fast reads.
    androidResources {
        noCompress += listOf("bin", "mp3")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { compose = true }
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

dependencies {
    implementation(projects.shared)
    implementation(libs.androidx.activity.compose)
}

/** Copies the built game (../dist: index.html + voice/) into assets/web before every build. */
val syncWebAssets = tasks.register<Sync>("syncWebAssets") {
    val dist = rootProject.layout.projectDirectory.dir("../dist")
    val index = dist.file("index.html").asFile // a plain File, so the check below is configuration-cache safe
    from(dist) { include("index.html", "voice/**") }
    into(layout.projectDirectory.dir("src/main/assets/web"))
    doFirst { check(index.exists()) { "Build the game first: node build.js (repo root)" } }
}
tasks.named("preBuild") { dependsOn(syncWebAssets) }
