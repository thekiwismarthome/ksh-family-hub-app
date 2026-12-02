#!/usr/bin/env bash
# Build the release APK signed with your own key. The key's settings are read from a file outside the project
# (KSH_SIGNING_ENV, default ~/keys/ksh-upload.env), so nothing secret is ever written here.
set -euo pipefail
cd "$(dirname "$0")/.."
env_file="${KSH_SIGNING_ENV:-$HOME/keys/ksh-upload.env}"
[ -f "$env_file" ] || { echo "No signing settings at $env_file (docs/RELEASING.md)."; exit 1; }
# shellcheck disable=SC1090
source "$env_file"
export JAVA_HOME="${JAVA_HOME:-/snap/android-studio/current/jbr}" ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
npx expo prebuild --platform android --no-install
cd android
# KSH_ARCH=x86_64 builds a copy for the Android emulator; the default is for phones and tablets
./gradlew assembleRelease -PreactNativeArchitectures="${KSH_ARCH:-arm64-v8a}"
./gradlew --stop
