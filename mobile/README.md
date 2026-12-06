# Tiny Thinkers — iOS & Android apps (phones and tablets)

One Kotlin Multiplatform project builds both store apps. The game itself is the same offline web page
as the web version (`../dist/index.html` plus the recorded narrator in `../dist/voice/`), bundled
inside each app and shown full screen in a locked-down web view. No internet access, no data
collection, no links out of the app.

```
mobile/
  shared/           Kotlin Multiplatform module (Compose Multiplatform UI)
    commonMain/     App(): the full-screen host; core/: navigation policy, asset rules,
                    page↔app bridge protocol, speech routing, injected scripts (all unit-tested)
    androidMain/    WebView + WebViewAssetLoader, Android TextToSpeech
    iosMain/        WKWebView + tinythinkers:// scheme handler, AVSpeechSynthesizer, MainViewController
    commonTest/     tests for the core rules (run on Android and iOS)
  androidApp/       Android app: MainActivity, manifest (no permissions), icons
  iosApp/           iOS app: XcodeGen spec, SwiftUI host (2 small files), Info.plist, privacy manifest
  tools/            icon and store-screenshot generators
  store/            icons, feature graphic and screenshots for both stores
  STORE.md          everything to fill in on App Store Connect and Play Console
```

## How it fits together

| Concern | Android | iOS | Shared rule |
|---|---|---|---|
| Serving the game | `https://appassets.androidplatform.net/assets/web/` via WebViewAssetLoader | `tinythinkers://app/` via `AppSchemeHandler` | `AppConfig`, `WebAssets` |
| Staying inside the game | `shouldOverrideUrlLoading` | `decidePolicyForNavigationAction` | `NavigationPolicy` |
| Voice for unrecorded lines | `TextToSpeech` (best installed voice) | `AVSpeechSynthesizer` (Premium/Enhanced first) | `BridgeCommand`, `SpeechBridge` |
| App feel (no zoom, no copy menus) | injected after load | WKUserScript at document end | `InjectedScripts.APP_MODE` |
| Back button / background | Back → page's map, then exit; pause on `ON_PAUSE` | pause on entering background | `InjectedScripts.BACK` / `PAUSE` |
| Progress | web view localStorage, in device backup | persistent WKWebsiteDataStore | — |

The page talks to the app with one JSON message type on both platforms:
`{"type":"speak","text":"…","rate":0.92}` or `{"type":"stop"}`.

## Requirements

- JDK 17+, Android Studio (Narwhal or newer) for Android.
- A Mac with Xcode 16+ and [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`) for iOS.
- Node 18+ (to build the game) and, only to re-record the narrator, Python 3 with `kokoro-onnx`.

## Build

1. **Build the game** (repo root):
   ```
   node build.js
   node tools/phrases.js && python3 tools/render_voice.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin   # only when lines change
   ```
2. **Android** (from `mobile/`):
   ```
   ./gradlew :androidApp:installDebug          # run on a connected phone/tablet or emulator
   ./gradlew :androidApp:bundleRelease         # store upload: androidApp/build/outputs/bundle/release/*.aab
   ```
   The game is copied into the app automatically (`syncWebAssets`, before every build).
3. **iOS** (from `mobile/iosApp/` on a Mac):
   ```
   xcodegen                                    # creates TinyThinkers.xcodeproj
   open TinyThinkers.xcodeproj                 # pick a simulator or device, press Run
   ```
   Set your Team ID in `iosApp/Config.xcconfig` first. Xcode's pre-build step runs
   `./gradlew syncIosWeb :shared:embedAndSignAppleFrameworkForXcode` (copies the game, builds the Kotlin framework).
   For the store: Product → Archive → Distribute App → App Store Connect.

## Tests

```
./gradlew :shared:testDebugUnitTest           # shared core rules on the JVM (Android)
./gradlew :shared:iosSimulatorArm64Test       # the same tests on an iOS simulator (Mac)
```
The web game has its own tests in the repo root: `node --test *.test.js` and `python3 ui_smoke_test.py`.

## Release signing (Android)

Create an upload key once and keep it safe (Play App Signing holds the real signing key):
```
keytool -genkeypair -v -keystore upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```
Then create `mobile/keystore.properties` (ignored by git):
```
storeFile=upload.jks
storePassword=…
keyAlias=upload
keyPassword=…
```

## Changing the app's identity

- Android id and version: `gradle.properties` (`tt.appId`, `tt.versionCode`, `tt.versionName`).
- iOS bundle id, team and version: `iosApp/Config.xcconfig`.
- Icons: edit `tools/icon.svg`, then `python3 tools/make_icons.py`.
- Screenshots: `python3 tools/store_screenshots.py` (after `node build.js`).

## Versions

Kotlin 2.2.20, Compose Multiplatform 1.9.0, AGP 8.12.0, Gradle 8.14.3, compile/target SDK 36,
min SDK 26 (Android 8.0), iOS 16+. If Gradle can't find one of these, update it in
`gradle/libs.versions.toml` to the newest stable release.
