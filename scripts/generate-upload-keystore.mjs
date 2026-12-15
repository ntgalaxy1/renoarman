#!/usr/bin/env node
/**
 * Local Upload Keystore Generator — Renoarman (رنوآرمان)
 *
 * Generates a private RSA 2048-bit Android upload keystore locally for signing
 * Google Play (.aab) and Cafe Bazaar (.aab/.apk) releases.
 * NEVER commits the keystore or passwords to Git.
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const KEYSTORE_PATH = path.join(ROOT_DIR, 'android-release', 'upload-keystore.jks');
const PROPS_PATH = path.join(ROOT_DIR, 'android', 'keystore.properties');

function main() {
  if (fs.existsSync(KEYSTORE_PATH)) {
    console.log(`[android:keystore] Existing keystore found at ${path.relative(ROOT_DIR, KEYSTORE_PATH)}.`);
    console.log('[android:keystore] Refusing to overwrite your signing key. Keep this file backed up safely!');
    return;
  }

  const alias = 'renoarman-upload';
  const password = crypto.randomBytes(18).toString('base64url');
  fs.mkdirSync(path.dirname(KEYSTORE_PATH), { recursive: true });

  execFileSync(
    'keytool',
    [
      '-genkeypair',
      '-v',
      '-keystore',
      KEYSTORE_PATH,
      '-storetype',
      'PKCS12',
      '-alias',
      alias,
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-storepass',
      password,
      '-keypass',
      password,
      '-dname',
      'CN=RenoArman, OU=Mobile, O=RenoArman, L=Tehran, ST=Tehran, C=IR',
    ],
    { stdio: 'inherit' }
  );

  const props = [
    `storeFile=../android-release/upload-keystore.jks`,
    `storePassword=${password}`,
    `keyAlias=${alias}`,
    `keyPassword=${password}`,
  ].join('\n');
  fs.writeFileSync(PROPS_PATH, `${props}\n`, { mode: 0o600 });

  const b64 = fs.readFileSync(KEYSTORE_PATH).toString('base64');
  console.log('\n====================================================================');
  console.log(' RENOARMAN UPLOAD KEYSTORE GENERATED (BACK UP SAFELY — DO NOT COMMIT)');
  console.log('====================================================================');
  console.log(`Keystore file: ${path.relative(ROOT_DIR, KEYSTORE_PATH)}`);
  console.log(`Gradle props:  ${path.relative(ROOT_DIR, PROPS_PATH)}`);
  console.log('\nPaste these 4 values into GitHub Repo -> Settings -> Secrets -> Actions:');
  console.log(`  ANDROID_KEY_ALIAS      = ${alias}`);
  console.log(`  ANDROID_KEYSTORE_PASSWORD = ${password}`);
  console.log(`  ANDROID_KEY_PASSWORD   = ${password}`);
  console.log(`  ANDROID_KEYSTORE_BASE64 = ${b64}`);
  console.log('====================================================================\n');
}

main();
