#!/usr/bin/env bash
# Publish the built APK where the app looks for updates. Usage: tools/publish_release.sh <notes.md>
set -euo pipefail
cd "$(dirname "$0")/.."
notes="${1:?give a file with the release notes}"
repo=thekiwismarthome/ksh-family-hub-app
version=$(node -p "require('./app.json').expo.version")
apk=android/app/build/outputs/apk/release/app-release.apk
sdk="${ANDROID_HOME:-$HOME/Android/Sdk}"
tools=$(ls -d "$sdk"/build-tools/* | sort -V | tail -1)
built=$("$tools/aapt2" dump badging "$apk" | sed -n "s/^package:.*versionName='\([^']*\)'.*/\1/p")
[ "$built" = "$version" ] || { echo "The APK is version $built but app.json says $version: build it again."; exit 1; }
# never publish a copy signed with the debug key every React Native project shares: anyone could sign an "update" with it
# (results are collected first: with pipefail, "| grep -q" could report a match as a failure and let a bad file through)
certs=$("$tools/apksigner" verify --print-certs "$apk")
if grep -qi fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c <<<"$certs"; then
  echo "The APK is signed with the public debug key. Build it with your own key first (docs/RELEASING.md)."; exit 1
fi
# nor one that carries this computer's user name inside it
found=$(unzip -p "$apk" | grep -caF "$HOME" || true)
if [ "$found" != 0 ]; then
  echo "The APK contains folder paths from this computer ($HOME). Check plugins/with-clean-paths.js and build again."; exit 1
fi
out="dist-apk/ksh-family-hub-$version.apk"
mkdir -p dist-apk && cp "$apk" "$out"
# the release's tag is put on the commit that is checked out, which must already be on GitHub
[ -z "$(git status --porcelain)" ] || { echo "There are changes that are not committed. Commit and push them first."; exit 1; }
commit=$(git rev-parse HEAD)
git fetch -q origin
git merge-base --is-ancestor "$commit" origin/main || { echo "Push this commit to GitHub first."; exit 1; }
gh release create "v$version" "$out" --repo "$repo" --target "$commit" --title "$version" --notes-file "$notes" --latest
