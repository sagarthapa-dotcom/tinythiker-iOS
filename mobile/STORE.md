# Store release kit — Teeny-tiny Thinkers

Everything to enter on **App Store Connect** and **Google Play Console**. The app collects no data,
has no ads, no purchases, no accounts and no internet access, which keeps both children's programs simple.

Before you start:
- Apple Developer Program ($99/year) and a Google Play developer account ($25 once). Google requires
  new personal accounts to run a closed test with at least 12 testers for 14 days before production.
- Choose the final app id (now `com.maicha.tinythinker`) in `gradle.properties` and `iosApp/Config.xcconfig`.
  It can't be changed after the first upload.
- Search both stores for "Teeny-tiny Thinkers" first; if the name is taken, pick another (both stores need a unique name).
- A privacy policy URL is required by both stores for children's apps. A short page is enough: the text
  below under "Privacy policy" can be published as-is (for example as a public artifact or on your own site).

## Listing text (both stores)

Names and subtitles may not mention price (no "Free"), and are limited to 30 characters. The app is free
anyway: set the price to Free in Pricing and Availability, and the store shows "Get".


**Name (30 max):** Teeny-tiny Thinkers
**Subtitle (Apple, 30 max):** Learning games for kids
**Short description (Play, 80 max):** Puzzles, letters, math, words, coloring, memory and sudoku for ages 2 to 8.

**Description:**
Teeny-tiny Thinkers is a calm, colorful puzzle world for children aged 2 to 8. No reading needed: a friendly
voice reads every question aloud.

• Picture logic: moms and babies, shadows, odd one out, what comes next and more — over 3,000 puzzles
  that grow with your child, from Easy to Hard.
• Early skills: colors, shapes, sizes, counting, numbers, letters and animal sounds.
• Learn: the alphabet and letter sounds with a recorded voice, numbers, colors, shapes and opposites,
  each with a little movement to do together.
• Coloring book: 115 pictures from simple to detailed, with tap-to-fill and crayons.
• Memory: look at the cards first, then find the pairs.
• Sudoku: real 9×9 puzzles in five levels, with friendly hints.
• Math: addition, subtraction, multiplication and division in four levels, set out like a worksheet, with counting dots for beginners.
• Words: guess the letters to find the word, with a hint that tells you what it means.
• Three age groups (2–3, 4–5, 6–8) with games matched to each.
• Grown-ups area (press and hold) for progress, voice and level settings, and to unlock sections.

Made for little hands: big buttons, no ads, no in-app purchases, no links out of the app for children, and no data
collected. Works offline.

**Keywords (Apple, 100 chars):** preschool,toddler,logic,puzzle,alphabet,phonics,abc,coloring,counting,kindergarten,memory,sudoku

**Category:** Education (secondary: Games → Educational / Puzzle)
**Support URL / contact email:** sagarthapa+littlethinker@gmail.com (a support URL is also required: the published privacy page works)
**Copyright:** 2026 <your name>

## Apple — App Store Connect

- **Kids Category:** yes. Age band: **5 and under** (or 6–8; Apple allows one band — choose where most players are).
  Kids Category rules we already meet: no third-party analytics or ads, no purchases, and the only link
  out of the app (the "email us" link) is inside the Grown-ups area, behind a press-and-hold parental gate.
  If App Review asks for a stronger gate, it can be swapped for a simple grown-up question.
- **Age rating questionnaire:** answer "None" to every content question → 4+.
- **App Privacy ("nutrition label"):** Data Not Collected.
- **Privacy manifest:** included (`iosApp/Sources/PrivacyInfo.xcprivacy`): no tracking, no collected data.
- **Export compliance:** handled in Info.plist (`ITSAppUsesNonExemptEncryption = NO`).
- **Screenshots:** `store/screenshots/ios-6.9/` (iPhone 6.9") and `store/screenshots/ipad-13/` (iPad 13").
  Apple scales these down for smaller devices.
- **App icon:** comes from the app bundle (`AppIcon-1024.png`, no transparency).

## Google — Play Console

- **App content → Target audience:** ages 5 and under, 6–8. This puts the app in the **Families** program.
- **Ads:** No. **In-app purchases:** No.
- **Data safety:** "No data collected" and "No data shared". Data is not encrypted in transit because
  none is sent. Users can't request deletion because nothing is stored off the device.
- **Content rating (IARC questionnaire):** category "Game" or "Reference/Education"; no violence, no
  user interaction, no sharing of location, no purchases → Everyone / PEGI 3.
- **Teacher Approved:** optional; you can apply after release.
- **Store graphics:** icon `store/play-icon-512.png`, feature graphic `store/play-feature-1024x500.png`,
  phone screenshots `store/screenshots/play-phone/`, 7" tablet `store/screenshots/play-7in/`,
  10" tablet `store/screenshots/play-10in/`.
- **Upload:** `./gradlew :androidApp:bundleRelease` → `androidApp/build/outputs/bundle/release/androidApp-release.aab`.

## Privacy policy (publish this text)

> **Teeny-tiny Thinkers — Privacy Policy**
> Teeny-tiny Thinkers does not collect, store on any server, share or sell any personal information.
> The app works entirely on your device and has no internet connection, no accounts, no advertising,
> no analytics and no in-app purchases. Game progress (stars, finished lessons, coloring) is saved only
> on the device and is removed when the app is deleted. If the device's own backup is turned on, that
> progress may be included in the device backup, which is controlled by you and the device maker.
> Questions or suggestions: sagarthapa+littlethinker@gmail.com.

## Release checklist

1. `node build.js` (and the narrator render if lines changed) in the repo root; run all tests.
2. Bump `tt.versionCode`/`tt.versionName` and `TT_VERSION`/`TT_BUILD`.
3. Android: `bundleRelease`, upload to an internal or closed test, then production.
4. iOS: `xcodegen`, Archive, upload, TestFlight, then Submit for Review.
5. Check on a small phone, a large phone and a tablet in both orientations: voice plays after the first
   tap, Back goes to the map (Android), progress survives closing the app.
