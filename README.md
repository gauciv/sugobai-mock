# SugoBai

Book trusted pros for home jobs in Cebu City, or get hired for the work you do.

The same screens ship two ways:

| | Web demo | Android app |
|---|---|---|
| Where | https://sugobai-app.web.app (Firebase Hosting) | APK on GitHub Releases |
| Data | Built-in sample people and jobs (`js/sample.js`, `js/demo.js`) | Real accounts and shared data on Firebase (`src/live.js`), with seeded sample accounts |
| Sign-in | None, you're "Jun" | Email and password |

Screens and components don't know which one they're running on. They read the shared cache `DB` and call `window.API` (`js/core.js`), which `js/demo.js` or `src/live.js` implements. The Inbox tab is now Activity; job coordination happens through quotes, status updates and the gate code.

This is a class prototype. Verification and Sugo Credits purchases are simulated. ID and certificate photos stay on the device; payment checkout moves no money. The Android build includes a sample-account password so sample people can respond to jobs; those accounts and their data are demo-only and are not a security boundary.

## Layout
```
index.html, styles/, js/      web app (no build step)
  js/core.js                  data cache, selectors, formatting
  js/sample.js, demo.js       sample data + in-memory API   (web only)
  js/components.js, screens.js, jobs.js, onboard.js, simulate.js, app.js
src/live.js                   Firebase API (Auth + Firestore)  (app only)
scripts/seed.mjs              creates sample accounts and jobs in Firestore
scripts/build-app.mjs         builds www/ for Android: strips the demo, bundles live.js
android/                      Capacitor 8 project
firestore.rules               security rules (tested in tests/)
```

## Build the APK
Needs Node 22+, the Android SDK, and a current JDK for Gradle and the Firestore emulator.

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
node scripts/seed.mjs  # creates or reuses sample accounts and jobs in production
```

Deploy the web demo with `npm run deploy:web`: it copies the demo's files into `dist/` (`scripts/build-web.mjs`) and deploys that to Firebase Hosting. Locally the demo still runs from the repo root with any static server.

To try the app build against local emulators instead of the real project, start `firebase emulators:start --only auth,firestore`, serve `www/` and open `index.html?emulator`.
