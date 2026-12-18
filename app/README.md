# iPhone & Android app

The app is the website (`dist/`), packaged with [Capacitor 9](https://capacitorjs.com). The native projects are
committed: `ios/` (Xcode, Swift Package Manager, no CocoaPods) and `android/` (Android Studio / Gradle).
Nothing in `site/` has to be rewritten for the app; `site/native.js` bridges the few things a web view can't do.

The store checklist (accounts, listing text, screenshots, privacy answers, review notes) is in
[docs/APP_STORE.md](../docs/APP_STORE.md).

## Update the app after the website changes

    cd app
    npm ci                 # once (needs Node 24+)
    npm run sync           # = python3 scripts/build_web.py, then npx cap sync (copies dist/ into both projects)

Then bump the version (see below) and build. `dist/` and the copies inside the native projects are not committed.

## Build

**iPhone** (a Mac with the current Xcode):

    npx cap open ios       # Xcode: pick the "App" scheme → Any iOS Device → Product → Archive → Distribute App

**Android** (Android Studio, any computer):

    npx cap open android   # Build → Generate Signed App Bundle → .aab for Google Play

## Version numbers (raise both for every upload)
- iOS: Xcode → App target → General → Version (`MARKETING_VERSION`, e.g. 1.0.1) and Build (`CURRENT_PROJECT_VERSION`, 2, 3…).
- Android: `android/app/build.gradle` → `versionName "1.0.1"` and `versionCode 2` (must go up every upload).

## What the app adds to the website
| | Plugin | Used by |
|---|---|---|
| Daily reminder (30 days ahead, each naming that day's saint or Gospel) | @capacitor/local-notifications | `today.js` (ids 1–30) |
| Rosary evening reminder (every day at the chosen time) | same | `evening.js` (id 800) |
| Ash Wednesday + Fridays of Lent reminders | same | `lent.js` (ids 900–911) |
| Tapping a reminder opens its page (Today, Rosary, Pray) | same | `native.js` |
| Haptic taps in the games | @capacitor/haptics | `games.js` |
| Progress backup that iOS does not clear when storage is low | @capacitor/preferences | `habit.js` |
| Share pictures (holy cards, Christmas cards, results) and save a backup through the phone's share sheet | @capacitor/share + @capacitor/filesystem | `native.js` (patches `navigator.share` and download links) |
| "Use my location" in Find a Church | the web view's geolocation (permission text in `Info.plist`, `ACCESS_COARSE_LOCATION`) | `parish.js` |

Inside the app there is no visit counting (GoatCounter is off on `localhost`) and no account (`api/config` is the
local placeholder), so it collects no data. Everything (10 years of calendar and readings, the Bible, people, art,
church list) is bundled, so it works offline from the first launch.

## Icons and splash screens
`python3 scripts/build_app_assets.py` redraws them from the website's mark (results are committed).

## Testing the native paths without a phone
The web test `app/tests/native-m.js` (usage in its first lines) loads the site with a fake `window.Capacitor`
and checks every reminder, share and notification-tap path. On a real phone, check: a reminder arrives at the set
time; tapping it opens the right page; Share on a holy card opens the share sheet; Me → Export opens the share
sheet with a .json; Find a Church → Use my location asks once.
