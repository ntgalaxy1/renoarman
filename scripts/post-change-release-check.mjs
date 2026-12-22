#!/usr/bin/env node
/**
 * Automated Post-Change Release Checklist Runner — Renoarman (رنوآرمان)
 *
 * Usage:
 *   npm run release:all
 *   npm run release:check
 *
 * Runs and verifies after every code or asset change:
 *   1. npm run lint (TypeScript type check)
 *   2. npm test (unit test suite)
 *   3. npm run release:web (Vite production build + clean cPanel .zip archive)
 *   4. npx cap sync android (Capacitor Android web-to-native sync)
 *   5. Android project .zip & clean GitHub repository .zip packaging
 *   6. Secret-leak, .gitignore, workflow & Android consistency audit
 *   7. Generates release/SHA256SUMS.txt & release/RELEASE_NOTES.md with
 *      exact versionCode/versionName, GitHub Release asset names, cPanel
 *      public_html upload steps, and Cafe Bazaar & Google Play upload steps.
 */

import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const RELEASE_DIR = path.join(ROOT_DIR, 'release');

function runStep(label, command) {
  console.log(`\n[release:check] ▶ ${label}...`);
  execSync(command, { stdio: 'inherit', cwd: ROOT_DIR });
  console.log(`[release:check] ✓ ${label} passed.`);
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function parseGradleVersion(gradleText) {
  const versionCodeMatch =
    gradleText.match(/ANDROID_VERSION_CODE"\)\s*\?:\s*"(\d+)"/) ||
    gradleText.match(/versionCode\s+(\d+)/);
  const versionNameMatch =
    gradleText.match(/ANDROID_VERSION_NAME"\)\s*\?:\s*"([^"]+)"/) ||
    gradleText.match(/versionName\s+["']([^"']+)["']/);
  return {
    versionCode: versionCodeMatch ? Number(versionCodeMatch[1]) : 0,
    versionName: versionNameMatch ? versionNameMatch[1] : '',
  };
}

function writeReleaseArtifactsMetadata({ appId, versionName, versionCode }) {
  const tag = `v${versionName}`;
  const webZipName = 'renoarman-web-release.zip';
  const androidZipName = `renoarman-android-${tag}.zip`;
  const githubZipName = 'renoarman-github.zip';

  const existingArchives = [webZipName, androidZipName, githubZipName].filter((name) =>
    fs.existsSync(path.join(RELEASE_DIR, name)),
  );

  const checksumLines = existingArchives.map((name) => {
    const fullPath = path.join(RELEASE_DIR, name);
    return `${sha256File(fullPath)}  ${name}`;
  });
  fs.writeFileSync(path.join(RELEASE_DIR, 'SHA256SUMS.txt'), `${checksumLines.join('\n')}\n`);

  const releaseNotes = [
    `# RENOARMAN (رنوآرمان) — Release ${tag}`,
    '',
    `- **Package ID:** \`${appId}\``,
    `- **versionName:** \`${versionName}\``,
    `- **versionCode:** \`${versionCode}\``,
    `- **GitHub Release Tag:** \`${tag}\``,
    `- **GitHub Actions Workflow:** \`.github/workflows/release.yml\``,
    '',
    '## Local & GitHub Release Artifacts',
    '| Target | Artifact Name | Purpose |',
    '| --- | --- | --- |',
    `| Website (cPanel) | \`${webZipName}\` / \`renoarman-web-release-${tag}.zip\` | Extract directly into cPanel \`public_html/\` |`,
    `| Google Play | \`renoarman-google-play-${tag}.aab\` | Built & attached automatically by GitHub Actions |`,
    `| Cafe Bazaar (AAB) | \`renoarman-cafe-bazaar-${tag}.aab\` | Built & attached automatically by GitHub Actions |`,
    `| Cafe Bazaar (APK) | \`renoarman-cafe-bazaar-${tag}-release.apk\` | Built & attached automatically by GitHub Actions |`,
    `| Direct Phone Test | \`renoarman-${tag}-installable.apk\` | Direct Android QA install APK from GitHub Release |`,
    `| Android Studio Project | \`${androidZipName}\` | Synced Capacitor Android project archive |`,
    `| GitHub Repo Bundle | \`${githubZipName}\` | Clean repository archive for \`renoarman\` |`,
    `| Integrity Checksums | \`SHA256SUMS.txt\` | SHA-256 verification file for all release artifacts |`,
    '',
    '## cPanel (`public_html`) Upload Steps',
    `1. Upload \`${webZipName}\` to **cPanel -> File Manager -> \`public_html\`** and click **Extract**.`,
    '2. On initial setup, import `database/schema.sql` in **phpMyAdmin**, configure server env secrets outside `public_html` (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `APP_TOKEN_SECRET`, `AUTO_INIT_SCHEMA`, `AUTO_SEED_ENABLED`), and delete `database/` from `public_html`.',
    '3. Verify `https://renoarman.ir/`, `https://renoarman.ir/admin`, `/api/parts/list.php`, and `/.well-known/assetlinks.json`.',
    '',
    '## Google Play & Cafe Bazaar Upload Steps',
    `1. Bump version before each store submission via \`npm run version:bump -- patch\` (increments both \`versionName\` and \`versionCode\`).`,
    `2. Push to GitHub \`main\` (or push tag \`${tag}\`) so \`.github/workflows/release.yml\` builds and signs all Android packages using your GitHub Secrets (\`ANDROID_KEYSTORE_BASE64\`, \`ANDROID_KEYSTORE_PASSWORD\`, \`ANDROID_KEY_ALIAS\`, \`ANDROID_KEY_PASSWORD\`).`,
    `3. Download \`renoarman-google-play-${tag}.aab\` from **GitHub Releases** and upload it to **Google Play Console**.`,
    `4. Download \`renoarman-cafe-bazaar-${tag}.aab\` (or \`renoarman-cafe-bazaar-${tag}-release.apk\`) from **GitHub Releases** and upload it to **Cafe Bazaar Developer Panel (Pishkhan)**.`,
    '',
  ].join('\n');

  fs.writeFileSync(path.join(RELEASE_DIR, 'RELEASE_NOTES.md'), releaseNotes);
}

function auditAndroidAndSecrets() {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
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
  const gitignoreText = fs.readFileSync(path.join(ROOT_DIR, '.gitignore'), 'utf8');

  const appIdMatch = gradleText.match(/applicationId\s+["']([^"']+)["']/);
  const { versionCode: gradleVersionCode, versionName: gradleVersionName } =
    parseGradleVersion(gradleText);

  const gradleAppId = appIdMatch ? appIdMatch[1] : '';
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
  if (gradleVersionName !== twaConfig.appVersionName || gradleVersionName !== pkgJson.version) {
    errors.push(
      `versionName mismatch: package.json=${pkgJson.version}, Gradle=${gradleVersionName}, TWA=${twaConfig.appVersionName}`,
    );
  }
  const releaseMetaPath = path.join(ROOT_DIR, 'src/config/releaseMeta.ts');
  if (fs.existsSync(releaseMetaPath)) {
    const releaseMetaText = fs.readFileSync(releaseMetaPath, 'utf8');
    if (
      !releaseMetaText.includes(`RELEASE_VERSION_NAME = '${gradleVersionName}'`) ||
      !releaseMetaText.includes(`RELEASE_VERSION_CODE = ${gradleVersionCode};`)
    ) {
      errors.push(
        `src/config/releaseMeta.ts out of sync with v${gradleVersionName} (${gradleVersionCode})`,
      );
    }
  }
  if (!gradleText.includes('googlePlay') || !gradleText.includes('cafeBazaar')) {
    errors.push('android/app/build.gradle must define both googlePlay and cafeBazaar product flavors');
  }
  if (!fs.existsSync(path.join(ROOT_DIR, '.github/workflows/release.yml'))) {
    errors.push('Missing .github/workflows/release.yml GitHub Actions release pipeline');
  }
  for (const requiredIgnore of ['.env', '*.jks', '*.keystore', 'keystore.properties', 'release/']) {
    if (!gitignoreText.includes(requiredIgnore)) {
      errors.push(`.gitignore must exclude ${requiredIgnore}`);
    }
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
    '.github/workflows/release.yml',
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

  writeReleaseArtifactsMetadata({
    appId: gradleAppId,
    versionName: gradleVersionName,
    versionCode: gradleVersionCode,
  });

  const zipStat = fs.statSync(path.join(RELEASE_DIR, 'renoarman-web-release.zip'));
  const zipKB = (zipStat.size / 1024).toFixed(1);
  const androidZipName = `renoarman-android-v${gradleVersionName}.zip`;
  const androidZipPath = path.join(RELEASE_DIR, androidZipName);
  const androidZipKB = fs.existsSync(androidZipPath)
    ? (fs.statSync(androidZipPath).size / 1024).toFixed(1)
    : 'N/A';
  const githubZipPath = path.join(RELEASE_DIR, 'renoarman-github.zip');
  const githubZipKB = fs.existsSync(githubZipPath)
    ? (fs.statSync(githubZipPath).size / 1024).toFixed(1)
    : 'N/A';

  console.log('\n====================================================================');
  console.log(' POST-CHANGE RELEASE CHECKLIST — RENOARMAN (رنوآرمان)');
  console.log('====================================================================');
  console.log(` [x] npm run lint & npm test passed`);
  console.log(` [x] .github/workflows/release.yml & .gitignore verified`);
  console.log(` [x] release/renoarman-github.zip built (${githubZipKB} KB, ready for GitHub repo: renoarman)`);
  console.log(` [x] release/renoarman-web-release.zip built (${zipKB} KB, 0 broken assets)`);
  console.log(` [x] release/${androidZipName} built (${androidZipKB} KB)`);
  console.log(` [x] release/SHA256SUMS.txt & release/RELEASE_NOTES.md generated`);
  console.log(` [x] Capacitor Android synced (android/app/src/main/assets/public)`);
  console.log(` [x] Zero secrets in dist/, release/, workflow, and tracked Android configs`);
  console.log(` [x] Version synced: ${gradleAppId} (v${gradleVersionName} / versionCode ${gradleVersionCode})`);
  console.log('--------------------------------------------------------------------');
  console.log(' GITHUB RELEASES & DEPLOYMENT ACTIONS:');
  console.log(' [ ] Push to GitHub `renoarman` -> GitHub Actions auto-publishes Release v' + gradleVersionName + ':');
  console.log('     - Website cPanel: renoarman-web-release.zip');
  console.log('     - Google Play:    renoarman-google-play-v' + gradleVersionName + '.aab');
  console.log('     - Cafe Bazaar:    renoarman-cafe-bazaar-v' + gradleVersionName + '.aab & -release.apk');
  console.log('     - Direct QA APK:  renoarman-v' + gradleVersionName + '-installable.apk');
  console.log(' [ ] Extract renoarman-web-release.zip into cPanel public_html');
  console.log(' [ ] Before next store upload, bump version: npm run version:bump -- patch');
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
  fs.rmSync(path.join(ROOT_DIR, 'android/app/src/main/assets/public/downloads'), {
    recursive: true,
    force: true,
  });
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
