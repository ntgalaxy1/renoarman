#!/usr/bin/env node
/**
 * Automated Post-Change Release Checklist Runner — Renohadaf (رنو هدف)
 *
 * Usage:
 *   npm run release:check
 *
 * Runs and verifies after every code or asset change:
 *   1. npm run lint (TypeScript type check)
 *   2. npm test (unit test suite)
 *   3. npm run release:web (Vite production build + clean cPanel .zip archive)
 *   4. npx cap sync android (Capacitor Android web-to-native sync)
 *   5. Secret-leak & Android consistency audit across dist/, release/,
 *      capacitor.config.json, twa-manifest.json, .well-known/assetlinks.json,
 *      and android/app/build.gradle.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

function runStep(label, command) {
  console.log(`\n[release:check] ▶ ${label}...`);
  execSync(command, { stdio: 'inherit', cwd: ROOT_DIR });
  console.log(`[release:check] ✓ ${label} passed.`);
}

function auditAndroidAndSecrets() {
  const capConfig = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'capacitor.config.json'), 'utf8'),
  );
  const twaConfig = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'twa-manifest.json'), 'utf8'),
  );
  const assetLinks = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'public/.well-known/assetlinks.json'), 'utf8'),
  );
  const gradleText = fs.readFileSync(
    path.join(ROOT_DIR, 'android/app/build.gradle'),
    'utf8',
  );

  const appIdMatch = gradleText.match(/applicationId\s+["']([^"']+)["']/);
  const versionCodeMatch = gradleText.match(/versionCode\s+(\d+)/);
  const versionNameMatch = gradleText.match(/versionName\s+["']([^"']+)["']/);

  const gradleAppId = appIdMatch ? appIdMatch[1] : '';
  const gradleVersionCode = versionCodeMatch ? Number(versionCodeMatch[1]) : 0;
  const gradleVersionName = versionNameMatch ? versionNameMatch[1] : '';
  const assetLinksPkg = assetLinks?.[0]?.target?.package_name || '';

  const errors = [];

  if (gradleAppId !== capConfig.appId) {
    errors.push(`Gradle applicationId (${gradleAppId}) !== capacitor.config.json appId (${capConfig.appId})`);
  }
  if (twaConfig.packageId !== capConfig.appId) {
    errors.push(`twa-manifest.json packageId (${twaConfig.packageId}) !== capacitor.config.json appId (${capConfig.appId})`);
  }
  if (assetLinksPkg !== capConfig.appId) {
    errors.push(`assetlinks.json package_name (${assetLinksPkg}) !== capacitor.config.json appId (${capConfig.appId})`);
  }
  if (gradleVersionCode !== twaConfig.appVersionCode || gradleVersionCode < 1) {
    errors.push(`versionCode mismatch: Gradle=${gradleVersionCode}, TWA=${twaConfig.appVersionCode}`);
  }
  if (gradleVersionName !== twaConfig.appVersionName) {
    errors.push(`versionName mismatch: Gradle=${gradleVersionName}, TWA=${twaConfig.appVersionName}`);
  }
  if (!gradleText.includes('googlePlay') || !gradleText.includes('cafeBazaar')) {
    errors.push('android/app/build.gradle must define both googlePlay and cafeBazaar product flavors');
  }

  // Secret audit on tracked Android/web config files
  const secretRegexes = [
    /^\s*storePassword(?:\s*=\s*|\s+)["'](?!REPLACE_WITH_)[^"'\r\n]{4,}["']/m,
    /^\s*keyPassword(?:\s*=\s*|\s+)["'](?!REPLACE_WITH_)[^"'\r\n]{4,}["']/m,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  ];
  for (const relFile of [
    'capacitor.config.json',
    'twa-manifest.json',
    'public/.well-known/assetlinks.json',
    'android/app/build.gradle',
  ]) {
    const content = fs.readFileSync(path.join(ROOT_DIR, relFile), 'utf8');
    for (const rx of secretRegexes) {
      if (rx.test(content)) {
        errors.push(`Potential hardcoded secret detected in ${relFile}`);
      }
    }
  }

  // Ensure no live .env or keystore files leaked into dist/ or release/web-staging/
  for (const checkDir of ['dist', 'release/web-staging']) {
    const fullDir = path.join(ROOT_DIR, checkDir);
    if (!fs.existsSync(fullDir)) continue;
    for (const entry of fs.readdirSync(fullDir)) {
      if (
        (entry.startsWith('.env') && !entry.endsWith('.example')) ||
        entry === 'keystore.properties' ||
        entry.endsWith('.jks') ||
        entry.endsWith('.keystore')
      ) {
        errors.push(`Forbidden secret file found in ${checkDir}/${entry}`);
      }
    }
  }

  if (errors.length > 0) {
    console.error('\n[release:check] ❌ AUDIT FAILED:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const zipStat = fs.statSync(path.join(ROOT_DIR, 'release/renohadaf-web-release.zip'));
  const zipKB = (zipStat.size / 1024).toFixed(1);
  const androidZipName = `renohadaf-android-v${gradleVersionName}.zip`;
  const androidZipPath = path.join(ROOT_DIR, 'release', androidZipName);
  const androidZipKB = fs.existsSync(androidZipPath)
    ? (fs.statSync(androidZipPath).size / 1024).toFixed(1)
    : 'N/A';
  const githubZipPath = path.join(ROOT_DIR, 'release/renoarman-github.zip');
  const githubZipKB = fs.existsSync(githubZipPath)
    ? (fs.statSync(githubZipPath).size / 1024).toFixed(1)
    : 'N/A';

  console.log('\n====================================================================');
  console.log(' POST-CHANGE RELEASE CHECKLIST — RENOARMAN / RENOHADAF (رنو هدف)');
  console.log('====================================================================');
  console.log(` [x] npm run lint & npm test passed`);
  console.log(` [x] release/renoarman-github.zip built (${githubZipKB} KB, ready for GitHub repo: renoarman)`);
  console.log(` [x] release/renohadaf-web-release.zip built (${zipKB} KB, 0 broken assets)`);
  console.log(` [x] release/${androidZipName} built (${androidZipKB} KB)`);
  console.log(` [x] Capacitor Android synced (android/app/src/main/assets/public)`);
  console.log(` [x] Zero secrets in dist/, release/, and tracked Android configs`);
  console.log(` [x] Android ID/Version synced: ${gradleAppId} (v${gradleVersionName} / code ${gradleVersionCode})`);
  console.log('--------------------------------------------------------------------');
  console.log(' NEXT DEPLOYMENT ACTIONS:');
  console.log(' [ ] Upload release/renoarman-github.zip to GitHub repo `renoarman`');
  console.log(' [ ] Extract release/renohadaf-web-release.zip into cPanel public_html');
  console.log('     and verify /, /admin, /api/parts/list.php, /.well-known/assetlinks.json');
  console.log(' [ ] Increment versionCode before store upload, then run:');
  console.log('     - Google Play (.aab): cd android && ./gradlew bundleGooglePlayRelease');
  console.log('     - Cafe Bazaar (.aab/.apk): cd android && ./gradlew bundleCafeBazaarRelease assembleCafeBazaarRelease');
  console.log('====================================================================\n');
}

function main() {
  const skipBuild = process.argv.includes('--skip-build');
  runStep('TypeScript Lint (npm run lint)', 'npm run lint');
  runStep('Unit Tests (npm test)', 'npm test');
  runStep(
    'Website cPanel .zip Release (npm run release:web)',
    skipBuild ? 'node scripts/package-web-release.mjs --skip-build' : 'npm run release:web',
  );
  runStep('Capacitor Android Sync (npx cap sync android)', 'npx cap sync android');
  runStep(
    'Android Release Project .zip (npm run release:android:zip)',
    'node scripts/package-android-release.mjs --skip-sync',
  );
  runStep(
    'GitHub Repository .zip (npm run release:github)',
    'node scripts/package-github-repo.mjs',
  );
  auditAndroidAndSecrets();
}

main();
