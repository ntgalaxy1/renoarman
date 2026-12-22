#!/usr/bin/env node
/**
 * One-Command Automated Android APK & AAB Builder — Renoarman (رنوآرمان)
 *
 * Runs web build + Capacitor sync + Gradle release/debug builds and copies
 * all versioned .aab and .apk outputs into release/android-builds/.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const ANDROID_DIR = path.join(ROOT_DIR, 'android');
const OUT_DIR = path.join(ROOT_DIR, 'release', 'android-builds');

function readVersionName() {
  const gradlePath = path.join(ANDROID_DIR, 'app', 'build.gradle');
  if (fs.existsSync(gradlePath)) {
    const text = fs.readFileSync(gradlePath, 'utf8');
    const m =
      text.match(/ANDROID_VERSION_NAME"\)\s*\?:\s*"([^"]+)"/) ||
      text.match(/versionName\s+["']([^"']+)["']/);
    if (m) return m[1];
  }
  return '10.0.2';
}

function findFirst(dir, ext) {
  if (!fs.existsSync(dir)) return null;
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith(ext)) return path.join(dir, name);
  }
  return null;
}

function main() {
  const version = readVersionName();
  console.log(`\n[android:auto] Starting automated Web + Android v${version} build...`);

  execSync('npm run release:all', { stdio: 'inherit', cwd: ROOT_DIR });
  fs.rmSync(path.join(ANDROID_DIR, 'app/src/main/assets/public/downloads'), {
    recursive: true,
    force: true,
  });

  const isWin = process.platform === 'win32';
  const gradleCmd = isWin
    ? 'gradlew.bat bundleGooglePlayRelease bundleCafeBazaarRelease assembleCafeBazaarRelease assembleCafeBazaarDebug'
    : './gradlew --no-daemon bundleGooglePlayRelease bundleCafeBazaarRelease assembleCafeBazaarRelease assembleCafeBazaarDebug';

  if (!isWin) {
    fs.chmodSync(path.join(ANDROID_DIR, 'gradlew'), 0o755);
  }

  console.log(`\n[android:auto] Building Google Play (.aab) & Cafe Bazaar (.aab + .apk)...`);
  execSync(gradleCmd, { stdio: 'inherit', cwd: ANDROID_DIR });

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const copies = [
    {
      src: findFirst(path.join(ANDROID_DIR, 'app/build/outputs/bundle/googlePlayRelease'), '.aab'),
      dest: path.join(OUT_DIR, `renoarman-google-play-v${version}.aab`),
    },
    {
      src: findFirst(path.join(ANDROID_DIR, 'app/build/outputs/bundle/cafeBazaarRelease'), '.aab'),
      dest: path.join(OUT_DIR, `renoarman-cafe-bazaar-v${version}.aab`),
    },
    {
      src: findFirst(path.join(ANDROID_DIR, 'app/build/outputs/apk/cafeBazaar/release'), '.apk'),
      dest: path.join(OUT_DIR, `renoarman-cafe-bazaar-v${version}-release.apk`),
    },
    {
      src: findFirst(path.join(ANDROID_DIR, 'app/build/outputs/apk/cafeBazaar/debug'), '.apk'),
      dest: path.join(OUT_DIR, `renoarman-v${version}-installable.apk`),
    },
  ];

  console.log('\n[android:auto] Generated Android packages:');
  for (const item of copies) {
    if (item.src && fs.existsSync(item.src)) {
      fs.copyFileSync(item.src, item.dest);
      const mb = (fs.statSync(item.dest).size / (1024 * 1024)).toFixed(2);
      console.log(`  ✓ ${path.relative(ROOT_DIR, item.dest)} (${mb} MB)`);
    }
  }
}

main();
