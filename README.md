# KSH Family Hub (Android app)

The Family Hub as a real Android app, not a web page in a wrapper: chores, shopping, meals, a calendar and pocket money
that work on the phone with no server. Home Assistant is optional, for syncing the family's data between phones and the
[Home Assistant integration](https://github.com/thekiwismarthome/ksh-family-hub).

Built with React Native and Expo. The family's data lives in SQLite on the phone.

## Install

Download the `.apk` from the [latest release](https://github.com/thekiwismarthome/ksh-family-hub-app/releases/latest) on an Android
phone or tablet (64-bit) and open it. Android asks you to allow installing from your browser; Samsung's Auto Blocker has to be off.
After that the app tells you when there is a newer version (with a quiet notification if you have not opened it for a while) and installs it for you.

To connect it to Home Assistant, open the hub's Settings in Home Assistant, press **Show QR code** under *Phone and tablet app*, and scan it from the app's Home Assistant screen. Signing in with a username and password, or pasting an access token, also work.

## Status

| Stage | What | State |
| --- | --- | --- |
| 1 | Foundation: app shell, ten themes (light and dark), local database, People & guests with PINs | **done** |
| 2 | Chores, routines, points, rewards, pocket-money rules and the kids screen | **done** |
| 3 | Shopping: lists, aisles, product catalogue for 9 regions, ticking off in the shop, price totals (works offline) | **done** |
| 3b | Shopping extras: loyalty cards, supermarkets, barcode scan | later |
| 4 | Calendar (month and coming up, events that repeat, chores alongside), Meals (recipes from a web page or by hand, scaling, meal plan, ingredients to the shopping list), Finance (Cash and Bank, pocket money paid automatically) | **done** |
| 5 | Optional sync with Home Assistant (home Wi-Fi, Nabu Casa or VPN): live updates, works offline and catches up, Home Assistant wins clashes. Needs the integration's new `ksh_sync` part (2026.11.4) | **done** (needs integration 2026.11.4 or newer) |
| 6 | Reminders as phone notifications (events and chores, even when the app is closed), a home-screen widget for today, kiosk mode for a wall tablet, signing and Play Store preparation ([docs/RELEASING.md](docs/RELEASING.md), [privacy policy](docs/PRIVACY.md)) | **done** (not yet on the Play Store) |
| 7 | Tablet layout like the hub, pictures for people, ready-made chores and seasonal jobs, Home Assistant calendars, updates from inside the app | **done** |

## Develop

```bash
npm install
npm test                    # the rules (people, PINs, database) run in Node, no phone needed
npm run typecheck
npx expo start --android    # on a phone or emulator
```

Build an APK to install by hand (Android Studio's JDK and the Android SDK needed):

```bash
npx expo prebuild --platform android
cd android && JAVA_HOME=/path/to/android-studio/jbr ./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

Signing and publishing a release: [docs/RELEASING.md](docs/RELEASING.md).

## How it is organised

```
src/core/     the rules, with no phone code in them, so they are tested in Node (people, PINs, chores, routines, points, rewards, pocket money)
src/data/     the phone side: SQLite, crypto, the app's state
src/theme/    the ten themes (generated from the Home Assistant integration by tools/import-themes.mjs)
src/app/      the screens (Expo Router)
tests/        the rules' tests; tests/golden/chores.json is recorded from the Home Assistant integration (tools/gen_golden.py) and the TypeScript rules must match it step by step
```

The rules are written to match the Home Assistant integration (for example a PIN is kept as `sha256("salt:pin")`), so
the two can be synced later.

## Licence

MIT, see [LICENSE](LICENSE).
