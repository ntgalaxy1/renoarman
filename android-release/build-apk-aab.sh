#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
OUT_DIR="$ROOT_DIR/release/android-builds"

chmod +x "$ANDROID_DIR/gradlew"
(cd "$ANDROID_DIR" && ./gradlew --no-daemon bundleGooglePlayRelease bundleCafeBazaarRelease assembleCafeBazaarRelease assembleCafeBazaarDebug)

mkdir -p "$OUT_DIR"
cp "$ANDROID_DIR"/app/build/outputs/bundle/googlePlayRelease/*.aab "$OUT_DIR/renoarman-google-play-v10.0.1.aab"
cp "$ANDROID_DIR"/app/build/outputs/bundle/cafeBazaarRelease/*.aab "$OUT_DIR/renoarman-cafe-bazaar-v10.0.1.aab"
cp "$ANDROID_DIR"/app/build/outputs/apk/cafeBazaar/release/*.apk "$OUT_DIR/renoarman-cafe-bazaar-v10.0.1-release.apk"
cp "$ANDROID_DIR"/app/build/outputs/apk/cafeBazaar/debug/*.apk "$OUT_DIR/renoarman-v10.0.1-installable.apk"

echo "[SUCCESS] APK and AAB files are ready in: $OUT_DIR"
ls -lh "$OUT_DIR"
