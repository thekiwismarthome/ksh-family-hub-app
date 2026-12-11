# Releasing the app

## Test builds (what the stage releases are)

```bash
export JAVA_HOME=/snap/android-studio/current/jbr ANDROID_HOME=$HOME/Android/Sdk
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
# → android/app/build/outputs/apk/release/app-release.apk
```

Without your own key this is signed with a debug key. It installs fine, but the Play Store will not take it, and an app signed with
a different key can only be installed over this one after uninstalling it (which loses its data).

## Publishing an update the app can find

The app looks for releases in this repository, **thekiwismarthome/ksh-family-hub-app**. It offers the highest release that is not
a draft or pre-release, has a tag like `v2026.12.1`, and has an `.apk` file. Commit and push first: the release is tagged on that commit.

1. Raise `version` (also in `package.json`) and `android.versionCode` in `app.json`. Versions follow the date, as the hub's do: **YEAR.MONTH.RELEASE** (2026.12.1, 2026.12.2, then 2027.1.1), and the release number starts again at 1 each month.
2. Build the APK with `tools/build_release.sh`, **signed with the same key as the copies already installed**: Android refuses an update signed with another.
3. `tools/publish_release.sh notes.md` uploads it. Write the notes for the people who use the app; the first few lines show in it.

The permission `REQUEST_INSTALL_PACKAGES` (in `app.json`) is what lets the app hand an update to Android's installer. Google Play
does not allow it for an app like this: remove it, and the update card, before building for the Play Store.

## Your own signing key (once)

```bash
mkdir -p -m 700 ~/keys
keytool -genkeypair -v -storetype PKCS12 -keystore ~/keys/ksh-upload.jks -alias ksh-upload \
        -keyalg RSA -keysize 2048 -validity 10000
```

Put the settings in `~/keys/ksh-upload.env` (readable only by you: `chmod 600`):

```bash
export KSH_KEYSTORE="$HOME/keys/ksh-upload.jks"
export KSH_KEYSTORE_PASSWORD="..."
export KSH_KEY_ALIAS="ksh-upload"
export KSH_KEY_PASSWORD="..."
```

**Back up both files somewhere safe and never commit them.** If they are lost, installed copies can no longer be updated.
`tools/build_release.sh` reads that file and builds the signed APK (the project's `plugins/with-release-signing.js` takes the values
from the environment). For the Play Store, build a bundle instead:

```bash
source ~/keys/ksh-upload.env
npx expo prebuild --platform android --clean
cd android && ./gradlew bundleRelease        # the Play Store wants this: app/build/outputs/bundle/release/app-release.aab
```

Raise `android.versionCode` in `app.json` for every upload (Play refuses a repeated number).

## Play Console checklist

1. Create the app (Android, free), package name `nz.kiwismarthome.familyhub`. Turn on **Play App Signing** and upload the `.aab`.
2. **Privacy policy:** host `docs/PRIVACY.md` somewhere public (for example on the project's GitHub Pages site) and paste its address.
3. **Data safety form:** collects no data; shares no data; data is not sent off the device unless the user connects their own Home Assistant.
   Say that all data is encrypted in transit only when the user's own address is https (cleartext http is allowed so that a Home Assistant on the
   home network, which usually has no certificate, can be reached).
4. **Permissions declarations:**
   - `USE_EXACT_ALARM`: the app is a family calendar whose reminders must arrive on time (an allowed use of this permission).
   - Notifications (`POST_NOTIFICATIONS`): reminders for events and chores.
5. **Content rating:** everyone. **Target audience:** adults (it is used by families but is not directed at children).
6. Screenshots: phone (the home screen, chores, kids' screen, calendar), and the widget on a home screen.

## Not done

- **Push notifications from a server.** Reminders are scheduled on the phone, so there is nothing to push. The Home Assistant side could
  send pushes through its own companion app; this app does not need them.
- **iOS.** The app is Android only.
