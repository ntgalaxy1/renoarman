#!/usr/bin/env node
/**
 * Synchronized Version Bumper — Renoarman (رنوآرمان)
 *
 * Usage:
 *   npm run version:bump -- patch
 *   npm run version:bump -- 10.0.2 100002
 *   node scripts/bump-version.mjs patch --json
 *   node scripts/bump-version.mjs patch --github-output
 *   node scripts/bump-version.mjs --check
 *
 * Keeps package.json, android/app/build.gradle, twa-manifest.json, and
 * src/config/releaseMeta.ts strictly synchronized for automated GitHub Releases,
 * Google Play (.aab), and Cafe Bazaar (.aab / .apk).
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const PKG_PATH = path.join(ROOT_DIR, 'package.json');
const GRADLE_PATH = path.join(ROOT_DIR, 'android/app/build.gradle');
const TWA_PATH = path.join(ROOT_DIR, 'twa-manifest.json');
const RELEASE_META_PATH = path.join(ROOT_DIR, 'src/config/releaseMeta.ts');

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

function writeReleaseMeta(versionName, versionCode) {
  const content = [
    '/**',
    ' * Synchronized Release Version Metadata — Renoarman (رنوآرمان)',
    ' *',
    ' * Automatically kept in sync with package.json, android/app/build.gradle,',
    ' * and twa-manifest.json by scripts/bump-version.mjs on every release.',
    ' */',
    `export const RELEASE_VERSION_NAME = '${versionName}';`,
    `export const RELEASE_VERSION_CODE = ${versionCode};`,
    'export const ANDROID_ARCHIVE_FILENAME = `renoarman-android-v${RELEASE_VERSION_NAME}.zip`;',
    '',
  ].join('\n');
  fs.writeFileSync(RELEASE_META_PATH, content);
}

function emitOutputs(result, { asJson, writeGithubOutput }) {
  if (writeGithubOutput && process.env.GITHUB_OUTPUT) {
    const lines = [
      `previous_name=${result.previousName}`,
      `previous_code=${result.previousCode}`,
      `name=${result.nextName}`,
      `code=${result.nextCode}`,
      `tag=v${result.nextName}`,
    ];
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
  }

  if (asJson) {
    console.log(JSON.stringify(result));
    return;
  }

  console.log('[version:bump] ✓ Synchronized release version:');
  console.log(`  versionName: ${result.previousName} -> ${result.nextName}`);
  console.log(`  versionCode: ${result.previousCode} -> ${result.nextCode}`);
  console.log(
    '  Updated: package.json, android/app/build.gradle, twa-manifest.json, src/config/releaseMeta.ts',
  );
  console.log(
    `  Next step: npm run release:all && git tag v${result.nextName} && git push --follow-tags`,
  );
}

function main() {
  const rawArgs = process.argv.slice(2);
  const asJson = rawArgs.includes('--json');
  const checkOnly = rawArgs.includes('--check');
  const writeGithubOutput = rawArgs.includes('--github-output');
  const positional = rawArgs.filter((arg) => !arg.startsWith('--'));

  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  const gradleText = fs.readFileSync(GRADLE_PATH, 'utf8');
  const twa = JSON.parse(fs.readFileSync(TWA_PATH, 'utf8'));
  const current = parseGradleDefaults(gradleText);

  if (checkOnly) {
    const issues = [];
    if (pkg.version !== current.versionName) {
      issues.push(`package.json (${pkg.version}) !== build.gradle (${current.versionName})`);
    }
    if (twa.appVersionName !== current.versionName) {
      issues.push(`twa-manifest.json (${twa.appVersionName}) !== build.gradle (${current.versionName})`);
    }
    if (twa.appVersionCode !== current.versionCode) {
      issues.push(`twa-manifest.json code (${twa.appVersionCode}) !== build.gradle (${current.versionCode})`);
    }
    if (fs.existsSync(RELEASE_META_PATH)) {
      const metaText = fs.readFileSync(RELEASE_META_PATH, 'utf8');
      if (!metaText.includes(`RELEASE_VERSION_NAME = '${current.versionName}'`)) {
        issues.push(`src/config/releaseMeta.ts versionName !== ${current.versionName}`);
      }
      if (!metaText.includes(`RELEASE_VERSION_CODE = ${current.versionCode};`)) {
        issues.push(`src/config/releaseMeta.ts versionCode !== ${current.versionCode}`);
      }
    }
    if (issues.length > 0) {
      console.error('[version:bump] ❌ Version mismatch detected:\n  - ' + issues.join('\n  - '));
      process.exit(1);
    }
    if (asJson) {
      console.log(
        JSON.stringify({
          versionName: current.versionName,
          versionCode: current.versionCode,
          tag: `v${current.versionName}`,
        }),
      );
    } else {
      console.log(
        `[version:bump] ✓ All release metadata synchronized at v${current.versionName} (versionCode ${current.versionCode}).`,
      );
    }
    return;
  }

  let nextName;
  let nextCode;

  if (positional.length === 0 || positional[0] === 'patch') {
    nextName = bumpPatch(current.versionName);
    nextCode = current.versionCode + 1;
  } else {
    nextName = positional[0].replace(/^v/i, '');
    nextCode = positional[1] ? Number(positional[1]) : current.versionCode + 1;
  }

  if (!/^\d+\.\d+\.\d+$/.test(nextName)) {
    console.error(
      `[version:bump] ERROR: Invalid versionName "${nextName}" (expected MAJOR.MINOR.PATCH).`,
    );
    process.exit(1);
  }
  if (!Number.isInteger(nextCode) || nextCode <= current.versionCode) {
    console.error(
      `[version:bump] ERROR: versionCode (${nextCode}) must be an integer greater than current (${current.versionCode}).`,
    );
    process.exit(1);
  }

  // 1. Update package.json
  pkg.version = nextName;
  fs.writeFileSync(PKG_PATH, `${JSON.stringify(pkg, null, 2)}\n`);

  // 2. Update android/app/build.gradle (defaults + descriptive comment)
  let updatedGradle = gradleText.replace(
    /(ANDROID_VERSION_CODE"\)\s*\?:\s*")\d+(")/,
    `$1${nextCode}$2`,
  );
  updatedGradle = updatedGradle.replace(
    /(ANDROID_VERSION_NAME"\)\s*\?:\s*")[^"]+(")/,
    `$1${nextName}$2`,
  );
  updatedGradle = updatedGradle.replace(
    /(\/\/ Increment versionCode on EVERY Google Play & Cafe Bazaar release \()[^)]+(\))/,
    `$1${nextName} -> ${nextCode}$2`,
  );
  fs.writeFileSync(GRADLE_PATH, updatedGradle);

  // 3. Update twa-manifest.json
  twa.appVersionName = nextName;
  twa.appVersionCode = nextCode;
  fs.writeFileSync(TWA_PATH, `${JSON.stringify(twa, null, 2)}\n`);

  // 4. Update src/config/releaseMeta.ts
  writeReleaseMeta(nextName, nextCode);

  emitOutputs(
    {
      previousName: current.versionName,
      previousCode: current.versionCode,
      nextName,
      nextCode,
      tag: `v${nextName}`,
    },
    { asJson, writeGithubOutput },
  );
}

main();
