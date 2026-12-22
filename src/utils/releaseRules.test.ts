import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  auditGitignoreForSecrets,
  auditStagedReleasePaths,
  auditTextForHardcodedSecrets,
  buildGitHubReleaseArtifactNames,
  bumpPatchSemver,
  extractReferencedAssetPaths,
  findMissingReferencedAssets,
  isExcludedFromWebRelease,
  parseGradleVersionDefaults,
  shouldSkipAutoVersionBump,
  validateAndroidReleaseConsistency,
} from './releaseRules';

test('isExcludedFromWebRelease strips dev clutter, secrets, and unreferenced raw JPGs', () => {
  const referenced = new Set(['assets/aistudio/hero_renoarman.webp']);

  assert.equal(isExcludedFromWebRelease('node_modules/react/index.js', referenced), true);
  assert.equal(isExcludedFromWebRelease('.git/config', referenced), true);
  assert.equal(isExcludedFromWebRelease('.env', referenced), true);
  assert.equal(isExcludedFromWebRelease('.env.production', referenced), true);
  assert.equal(isExcludedFromWebRelease('keystore.properties', referenced), true);
  assert.equal(isExcludedFromWebRelease('android/release.jks', referenced), true);
  assert.equal(isExcludedFromWebRelease('assets/index-abc.js.map', referenced), true);
  assert.equal(
    isExcludedFromWebRelease('assets/aistudio/1796879037240_699bfd05.jpg', referenced),
    true,
  );

  // Required production files must be kept
  assert.equal(isExcludedFromWebRelease('index.html', referenced), false);
  assert.equal(isExcludedFromWebRelease('.htaccess', referenced), false);
  assert.equal(isExcludedFromWebRelease('.well-known/assetlinks.json', referenced), false);
  assert.equal(isExcludedFromWebRelease('api/parts/list.php', referenced), false);
  assert.equal(isExcludedFromWebRelease('database/schema.sql', referenced), false);
  assert.equal(isExcludedFromWebRelease('database/cpanel.env.example', referenced), false);
  assert.equal(isExcludedFromWebRelease('assets/aistudio/hero_renoarman.webp', referenced), false);
});

test('extractReferencedAssetPaths and findMissingReferencedAssets detect broken asset links', () => {
  const sample = `
    <link rel="preload" href="/assets/aistudio/hero_renoarman.webp" />
    const img = '/assets/renault/car_renault_l90.webp';
    const missing = '/assets/renault/missing_part.webp';
  `;
  const extracted = extractReferencedAssetPaths(sample);
  assert.deepEqual(extracted, [
    'assets/aistudio/hero_renoarman.webp',
    'assets/renault/car_renault_l90.webp',
    'assets/renault/missing_part.webp',
  ]);

  const staged = new Set([
    'assets/aistudio/hero_renoarman.webp',
    'assets/renault/car_renault_l90.webp',
  ]);
  assert.deepEqual(findMissingReferencedAssets(extracted, staged), [
    'assets/renault/missing_part.webp',
  ]);
});

test('auditStagedReleasePaths flags leaked secrets and passes clean release trees', () => {
  const clean = [
    '.htaccess',
    '.well-known/assetlinks.json',
    'index.html',
    'api/db.php',
    'database/schema.sql',
    'database/cpanel.env.example',
    'assets/renault/car_renault_duster.webp',
  ];
  assert.deepEqual(auditStagedReleasePaths(clean), []);

  const leaked = [...clean, '.env', 'keystore.properties', 'upload.jks'];
  assert.deepEqual(auditStagedReleasePaths(leaked), ['.env', 'keystore.properties', 'upload.jks']);
});

test('validateAndroidReleaseConsistency verifies matching package ID, versions, and store flavors', () => {
  const valid = validateAndroidReleaseConsistency({
    capacitorAppId: 'com.renoarman.store',
    gradleApplicationId: 'com.renoarman.store',
    gradleVersionCode: 100002,
    gradleVersionName: '10.0.2',
    twaPackageId: 'com.renoarman.store',
    twaVersionCode: 100002,
    twaVersionName: '10.0.2',
    assetLinksPackageName: 'com.renoarman.store',
    hasGooglePlayFlavor: true,
    hasCafeBazaarFlavor: true,
  });
  assert.deepEqual(valid, []);

  const mismatched = validateAndroidReleaseConsistency({
    capacitorAppId: 'com.renoarman.store',
    gradleApplicationId: 'com.other.app',
    gradleVersionCode: 100003,
    gradleVersionName: '10.0.3',
    twaPackageId: 'com.renoarman.store',
    twaVersionCode: 100002,
    twaVersionName: '10.0.2',
    assetLinksPackageName: 'com.renoarman.store',
    hasGooglePlayFlavor: true,
    hasCafeBazaarFlavor: false,
  });
  assert.equal(mismatched.length, 4);
});

test('auditTextForHardcodedSecrets blocks real credentials while allowing env lookups and templates', () => {
  const safeGradle = `
    def releaseStorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: keystoreProps.getProperty("storePassword")
    storePassword releaseStorePassword
    keyPassword releaseKeyPassword
  `;
  assert.deepEqual(auditTextForHardcodedSecrets(safeGradle), []);

  const unsafeGradle = `
    storePassword "MySecretPassword123"
    keyPassword "AnotherSecret456"
  `;
  assert.equal(auditTextForHardcodedSecrets(unsafeGradle).length, 2);
});

test('buildGitHubReleaseArtifactNames, parseGradleVersionDefaults, and auditGitignoreForSecrets enforce GitHub Release contract', () => {
  const artifacts = buildGitHubReleaseArtifactNames('10.0.2');
  assert.equal(artifacts.tag, 'v10.0.2');
  assert.equal(artifacts.webZipCanonical, 'renoarman-web-release.zip');
  assert.equal(artifacts.webZipVersioned, 'renoarman-web-release-v10.0.2.zip');
  assert.equal(artifacts.googlePlayAab, 'renoarman-google-play-v10.0.2.aab');
  assert.equal(artifacts.cafeBazaarAab, 'renoarman-cafe-bazaar-v10.0.2.aab');
  assert.equal(artifacts.cafeBazaarReleaseApk, 'renoarman-cafe-bazaar-v10.0.2-release.apk');
  assert.equal(artifacts.installableApk, 'renoarman-v10.0.2-installable.apk');
  assert.equal(artifacts.canonicalChecksumsFile, 'SHA256SUMS.txt');
  assert.equal(artifacts.checksumsFile, 'renoarman-v10.0.2-SHA256SUMS.txt');

  const parsed = parseGradleVersionDefaults(`
    def resolvedVersionCode = (System.getenv("ANDROID_VERSION_CODE") ?: "100002").toInteger()
    def resolvedVersionName = System.getenv("ANDROID_VERSION_NAME") ?: "10.0.2"
  `);
  assert.deepEqual(parsed, { versionCode: 100002, versionName: '10.0.2' });

  const missingIgnores = auditGitignoreForSecrets('node_modules/\ndist/\n');
  assert.ok(missingIgnores.includes('.env'));
  assert.ok(missingIgnores.includes('*.jks'));
  assert.deepEqual(
    auditGitignoreForSecrets(
      'node_modules/\ndist/\nrelease/\n.env\nkeystore.properties\n*.jks\n*.keystore\n',
    ),
    [],
  );
});

test('bumpPatchSemver and shouldSkipAutoVersionBump prevent infinite release bump loops', () => {
  assert.equal(bumpPatchSemver('10.0.1'), '10.0.2');
  assert.equal(bumpPatchSemver('10.0.2'), '10.0.3');
  assert.equal(bumpPatchSemver('v10.0.9'), '10.0.10');
  assert.throws(() => bumpPatchSemver('10.0'), /Invalid semantic versionName/);

  // Normal branch commit -> MUST auto-bump
  assert.equal(
    shouldSkipAutoVersionBump({
      refType: 'branch',
      commitMessage: 'feat: add cascading category hide toggle',
      existingHeadTags: [],
    }),
    false,
  );

  // Release bump commit / skip directives / tag push / tagged HEAD -> MUST skip re-bump
  assert.equal(
    shouldSkipAutoVersionBump({
      refType: 'branch',
      commitMessage: 'chore(release): bump version to v10.0.2 (versionCode 100002) [skip ci]',
      existingHeadTags: [],
    }),
    true,
  );
  assert.equal(
    shouldSkipAutoVersionBump({
      refType: 'branch',
      commitMessage: 'docs: tweak readme [skip bump]',
      existingHeadTags: [],
    }),
    true,
  );
  assert.equal(
    shouldSkipAutoVersionBump({
      refType: 'tag',
      commitMessage: 'feat: anything',
      existingHeadTags: [],
    }),
    true,
  );
  assert.equal(
    shouldSkipAutoVersionBump({
      refType: 'branch',
      commitMessage: 'feat: already tagged commit',
      existingHeadTags: ['v10.0.2'],
    }),
    true,
  );
  assert.equal(
    shouldSkipAutoVersionBump({
      refType: 'branch',
      commitMessage: 'feat: manual skip',
      existingHeadTags: [],
      skipBumpInput: true,
    }),
    true,
  );
});

test('.github/workflows/release.yml enforces auto patch bump, loop guards, 4-secret Android signing, and SHA256SUMS.txt', () => {
  const workflow = fs.readFileSync(
    path.join(process.cwd(), '.github/workflows/release.yml'),
    'utf8',
  );

  // Full checkout history + loop guards + automated patch bump + commit/tag push
  assert.ok(workflow.includes('fetch-depth: 0'), 'Workflow must fetch full git history for tag guards');
  assert.ok(workflow.includes("git tag --points-at HEAD 'v*'"), 'Workflow must check existing HEAD release tags');
  assert.ok(workflow.includes('chore(release):'), 'Workflow must guard against chore(release): loops');
  assert.ok(workflow.includes('node scripts/bump-version.mjs patch --github-output'));
  assert.ok(workflow.includes('git tag -a "$TAG"'));
  assert.ok(workflow.includes('git push origin "$TAG"'));

  // All 4 Android keystore secrets + jarsigner verification + always() cleanup
  for (const secretName of [
    'ANDROID_KEYSTORE_BASE64',
    'ANDROID_KEYSTORE_PASSWORD',
    'ANDROID_KEY_ALIAS',
    'ANDROID_KEY_PASSWORD',
  ]) {
    assert.ok(workflow.includes(secretName), `Workflow must reference ${secretName}`);
  }
  assert.ok(workflow.includes('jarsigner -verify -strict'), 'Workflow must verify signed Android artifacts');
  assert.ok(workflow.includes('if: always()'), 'Workflow must always clean up temporary decoded keystore');

  // Required GitHub Release assets + canonical SHA256SUMS.txt + safe FTP TLS verify default
  assert.ok(workflow.includes('renoarman-web-release.zip'));
  assert.ok(workflow.includes('renoarman-google-play-v${APP_VER}.aab'));
  assert.ok(workflow.includes('renoarman-cafe-bazaar-v${APP_VER}.aab'));
  assert.ok(workflow.includes('renoarman-cafe-bazaar-v${APP_VER}-release.apk'));
  assert.ok(workflow.includes('> "SHA256SUMS.txt"'));
  assert.ok(workflow.includes('sha256sum -c "SHA256SUMS.txt"'));
  assert.ok(!workflow.includes('set ssl:verify-certificate no'));
});

