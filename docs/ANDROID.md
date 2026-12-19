# Cagey on Android

The Android app is the same web build as the website, wrapped by
[Capacitor](https://capacitorjs.com/). The native project lives in `android/`
and is committed. This guide covers building it, signing it, and getting it
onto Google Play.

| What             | Value                                                                          |
| ---------------- | ------------------------------------------------------------------------------ |
| Package name     | `com.tevyn.cagey` (`capacitor.config.ts`), **permanent once published**        |
| Min / target SDK | 26 (Android 8.0) / 37                                                          |
| Version          | `package.json` `version` (see [Versions](#versions))                           |
| Signing          | Upload key, from `android/keystore.properties` or CI secrets                   |
| Store listing    | `store/listing.md`, with the icon, feature graphic and screenshots in `store/` |
| Privacy policy   | `public/privacy.html`, live at https://cagey.tevynbell.com/privacy.html        |

## What the app does differently from the website

All in `src/platform/native.ts`, and all no-ops in a browser:

- **Back button / gesture** steps out one level at a time: an open panel, then
  the success screen, then board to title screen, then the app goes to the
  background.
- **Edge to edge.** The page draws under the status and navigation bars, and
  every surface pinned to a screen edge pads by the bar's size (`--safe-*` in
  `src/index.css`).
- **Status-bar icons** follow the in-app theme, not just the phone's.
- **Splash** (the brand tile on the page colour) stays up until the first frame
  is painted.
- Tap highlights, long-press text selection and overscroll glow are off.
- **Portrait only on phones**, where landscape doesn't fit the board. Android
  16+ ignores the lock on tablets and foldables.

Puzzle generation runs in a Web Worker on both platforms
(`src/game/generateInBackground.ts`).

## Building

You need:

- **Node 24+** (the Capacitor CLI requires it; `.nvmrc` pins it).
- **JDK 21.**
- **Android Studio** (current stable), with the **Android SDK Platform 37**
  installed from its SDK Manager.

Day to day:

```bash
npm run android:sync
```

builds the web app and copies it into `android/`. Run it after every web
change. Then

```bash
npm run android:open
```

opens the project in Android Studio; press Run to install on a phone or
emulator. A plain debug build from the command line:

```bash
cd android && ./gradlew assembleDebug
```

### Versions

Bump `version` in `package.json` and nothing else. `versionName` is that
string, and `versionCode` (which Play requires to go up with every upload) is
derived from it: `MAJOR*10000 + MINOR*100 + PATCH`, so 1.0.0 is 10000 and
1.2.3 is 10203. Every upload needs a new version.

## Signing

Google Play uses two keys:

- The **app signing key**, which Google creates and keeps (Play App Signing).
  It signs what users download. You never handle it.
- Your **upload key**, which signs the bundles you upload, so Google knows
  they came from you. If you lose it, Google can reset it, but that takes a
  support request and a wait.

### Create the upload key (once)

```bash
keytool -genkeypair -v -keystore cagey-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password and a name. Keep the `.jks` file and the password in a
password manager. **Never commit them**; `.gitignore` already blocks `*.jks`,
`*.keystore` and `keystore.properties`.

### Sign on your own machine

Create `android/keystore.properties`:

```properties
storeFile=/absolute/path/to/cagey-upload.jks
storePassword=your-store-password
keyAlias=upload
keyPassword=your-key-password
```

Then

```bash
npm run android:bundle
```

writes the signed bundle to
`android/app/build/outputs/bundle/release/app-release.aab`.

### Sign in GitHub Actions

`.github/workflows/android-release.yml` builds the signed bundle whenever you
push a tag `v<version>`, or when you run it by hand from the Actions tab. Add
these repository secrets (Settings > Secrets and variables > Actions):

| Secret                           | Value                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------- |
| `ANDROID_UPLOAD_KEYSTORE_BASE64` | output of `base64 -w0 cagey-upload.jks` (macOS: `base64 -i cagey-upload.jks`) |
| `ANDROID_UPLOAD_STORE_PASSWORD`  | the store password                                                            |
| `ANDROID_UPLOAD_KEY_ALIAS`       | `upload`                                                                      |
| `ANDROID_UPLOAD_KEY_PASSWORD`    | the key password                                                              |

Then release with:

```bash
git tag v1.0.0
```

```bash
git push origin v1.0.0
```

The workflow runs the tests, checks the tag matches `package.json`, and attaches
`app-release.aab` to the run as an artifact.

## Launch checklist

### One-time setup

1. **Pick the package name for good.** `com.tevyn.cagey` is set in
   `capacitor.config.ts` and `android/app/build.gradle`. Play never lets it
   change after the first upload. To use another, change both (and the Java
   package folder under `android/app/src/main/java/`) before uploading.
2. **Create a Google Play developer account** at
   <https://play.google.com/console/signup>: a one-time US$25 fee, plus
   identity verification. A personal account is fine for a solo developer.
3. **Create the upload key** and back it up (above).
4. **Publish the privacy policy.** The website's Vercel project (`kenken`)
   already answers to `cagey.tevynbell.com`; it goes live once GoDaddy has a
   DNS record for it (DNS > Add record: type `CNAME`, name `cagey`, value
   `84da26cbb443e7ca.vercel-dns-017.com`). Replace `CONTACT_EMAIL` in
   `public/privacy.html` with the Cagey address, merge to `main`, and check
   that https://cagey.tevynbell.com/privacy.html loads.

### In Play Console

5. **Create the app:** name "Cagey: Math Logic Puzzles", default language,
   _Game_, _Free_. Accept the declarations.
6. **Fill in the store listing** and **App content** from `store/listing.md`:
   descriptions, icon, feature graphic, screenshots, category, contact email,
   privacy policy, ads (none), app access, content rating, target audience, and
   data safety (no data collected).
7. **Internal testing:** create a release, upload `app-release.aab`, and
   accept Play App Signing when asked. Add yourself as a tester and install
   from the opt-in link. Check: back button, both themes, a 9×9 Expert game,
   leaving and coming back mid-game, and the notch and gesture-bar areas.
8. **Closed testing.** New personal developer accounts must run a closed test
   with **at least 12 testers who stay opted in for 14 days in a row** before
   Play unlocks production. Friends and family on Android are enough; they
   join through an opt-in link from the closed-testing track.
9. **Apply for production** from the Dashboard once the 14 days are up. Google
   asks a few questions about the test, then reviews the app (usually a few
   days).
10. **Roll out to production.**

### Every update after that

1. Bump `version` in `package.json` and commit.
2. Tag and push (`git tag v1.0.1`, `git push origin v1.0.1`), or run
   `npm run android:bundle` locally.
3. Upload the `.aab` to a new release in Play Console and roll it out.

### Keeping up with Play's rules

Play requires new apps and updates to target a recent Android API level,
currently API 36 or newer for submissions after August 31, 2026. The app
targets 37. Each year, when Google raises the bar, update Capacitor
(`npm install @capacitor/core@latest @capacitor/android@latest @capacitor/cli@latest`,
then `npx cap sync android`) and check `android/variables.gradle`.
