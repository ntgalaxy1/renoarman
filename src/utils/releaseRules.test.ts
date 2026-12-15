import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditStagedReleasePaths,
  auditTextForHardcodedSecrets,
  extractReferencedAssetPaths,
  findMissingReferencedAssets,
  isExcludedFromWebRelease,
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
    gradleVersionCode: 100001,
    gradleVersionName: '10.0.1',
    twaPackageId: 'com.renoarman.store',
    twaVersionCode: 100001,
    twaVersionName: '10.0.1',
    assetLinksPackageName: 'com.renoarman.store',
    hasGooglePlayFlavor: true,
    hasCafeBazaarFlavor: true,
  });
  assert.deepEqual(valid, []);

  const mismatched = validateAndroidReleaseConsistency({
    capacitorAppId: 'com.renoarman.store',
    gradleApplicationId: 'com.other.app',
    gradleVersionCode: 100002,
    gradleVersionName: '10.0.2',
    twaPackageId: 'com.renoarman.store',
    twaVersionCode: 100001,
    twaVersionName: '10.0.1',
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
