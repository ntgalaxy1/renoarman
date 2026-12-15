#!/usr/bin/env node
/**
 * Synchronized Version Bumper — Renoarman (رنوآرمان)
 *
 * Usage:
 *   npm run version:bump -- 10.0.2 100002
 *   npm run version:bump -- patch
 *
 * Keeps package.json, android/app/build.gradle, and twa-manifest.json
 * strictly synchronized for GitHub Releases, Google Play, and Cafe Bazaar.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const PKG_PATH = path.join(ROOT_DIR, 'package.json');
const GRADLE_PATH = path.join(ROOT_DIR, 'android/app/build.gradle');
const TWA_PATH = path.join(ROOT_DIR, 'twa-manifest.json');

function parseGradleDefaults(text) {
  const codeMatch =
    text.match(/ANDROID_VERSION_CODE"\)\s*\?:\s*"(\d+)"/) ||
    text.match(/versionCode\s+(\d+)/);
  const nameMatch =
    text.match(/ANDROID_VERSION_NAME"\)\s*\?:\s*"([^"]+)"/) ||
    text.match(/versionName\s+["']([^"']+)["']/);
  return {
    versionCode: codeMatch ? Number(codeMatch[1]) : 100001,
    versionName: nameMatch ? nameMatch[1] : '10.0.1',
  };
}

function bumpPatch(versionName) {
  const parts = versionName.split('.').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) {
    throw new Error(`Cannot auto-bump non-semver versionName: ${versionName}`);
  }
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
}

function main() {
  const args = process.argv.slice(2);
  const gradleText = fs.readFileSync(GRADLE_PATH, 'utf8');
  const current = parseGradleDefaults(gradleText);

  let nextName;
  let nextCode;

  if (args.length === 0 || args[0] === 'patch') {
    nextName = bumpPatch(current.versionName);
    nextCode = current.versionCode + 1;
  } else {
    nextName = args[0].replace(/^v/i, '');
    nextCode = args[1] ? Number(args[1]) : current.versionCode + 1;
  }

  if (!/^\d+\.\d+\.\d+$/.test(nextName)) {
    console.error(`[version:bump] ERROR: Invalid versionName "${nextName}" (expected MAJOR.MINOR.PATCH).`);
    process.exit(1);
  }
  if (!Number.isInteger(nextCode) || nextCode <= current.versionCode) {
    console.error(
      `[version:bump] ERROR: versionCode (${nextCode}) must be an integer greater than current (${current.versionCode}).`,
    );
    process.exit(1);
  }

  // 1. Update package.json
  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  pkg.version = nextName;
  fs.writeFileSync(PKG_PATH, `${JSON.stringify(pkg, null, 2)}\n`);

  // 2. Update android/app/build.gradle
  let updatedGradle = gradleText.replace(
    /(ANDROID_VERSION_CODE"\)\s*\?:\s*")\d+(")/,
    `$1${nextCode}$2`,
  );
  updatedGradle = updatedGradle.replace(
    /(ANDROID_VERSION_NAME"\)\s*\?:\s*")[^"]+(")/,
    `$1${nextName}$2`,
  );
  fs.writeFileSync(GRADLE_PATH, updatedGradle);

  // 3. Update twa-manifest.json
  const twa = JSON.parse(fs.readFileSync(TWA_PATH, 'utf8'));
  twa.appVersionName = nextName;
  twa.appVersionCode = nextCode;
  fs.writeFileSync(TWA_PATH, `${JSON.stringify(twa, null, 2)}\n`);

  console.log(`[version:bump] ✓ Synchronized release version:`);
  console.log(`  versionName: ${current.versionName} -> ${nextName}`);
  console.log(`  versionCode: ${current.versionCode} -> ${nextCode}`);
  console.log(`  Updated: package.json, android/app/build.gradle, twa-manifest.json`);
  console.log(`  Next step: npm run release:all && git tag v${nextName} && git push --follow-tags`);
}

main();
