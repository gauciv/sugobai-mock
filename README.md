# SugoBai

Book trusted pros for home jobs in Cebu City, or get hired for the work you do.

The same screens ship two ways:

| | Web demo | Android app |
|---|---|---|
| Where | https://sugobai-app.web.app (Firebase Hosting) | APK on GitHub Releases |
| Data | Built-in sample pros, jobs and chats (`js/demo.js`) | Real accounts and shared data on Firebase (`src/live.js`) |
| Sign-in | None, you're "Jun" | Email and password |

Screens and components don't know which one they're running on. They read the shared cache `DB` and call `window.API` (`js/core.js`), which `js/demo.js` or `src/live.js` implements.

## Layout
```
index.html, styles/, js/      web app (no build step)
  js/core.js                  data cache, selectors, formatting
  js/demo.js                  sample data + in-memory API   (web only)
  js/components.js, screens.js, app.js
src/live.js                   Firebase API (Auth + Firestore)  (app only)
scripts/build-app.mjs         builds www/ for Android: strips the demo, bundles live.js
android/                      Capacitor 8 project
firestore.rules               security rules (tested in tests/)
```

## Build the APK
Needs Node 22+, the Android SDK, and JDK 17 (Gradle fetches JDK 21 for compiling).

```sh
npm install
npm run apk      # builds www/, syncs Android, runs assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

Release signing reads `android/keystore.properties` (git-ignored):
```
storeFile=/absolute/path/to/sugobai-release.jks
storePassword=…
keyAlias=sugobai
keyPassword=…
```
Without that file the release APK is unsigned and won't install. Keep the keystore backed up: updates to an installed app must be signed with the same key.

## Firebase
Project `sugobai-app` (Auth with email/password, Firestore in asia-southeast1). Photos are compressed on the phone and stored as small data URLs in Firestore, so the free Spark plan is enough.

```sh
npm run test:rules     # runs tests/rules.test.mjs on the Firestore emulator (needs JDK 21+)
npm run deploy:rules   # deploys firestore.rules
```

Deploy the web demo with `npm run deploy:web`: it copies the demo's files into `dist/` (`scripts/build-web.mjs`) and deploys that to Firebase Hosting. Locally the demo still runs from the repo root with any static server.

To try the app build against local emulators instead of the real project, start `firebase emulators:start --only auth,firestore`, serve `www/` and open `index.html?emulator`.
