#!/usr/bin/env node
/**
 * Automated Clean Android Project Release Packager — Renoarman (رنوآرمان)
 *
 * Syncs the latest production dist/ into Capacitor's android/ project and
 * generates release/renoarman-android-v<version>.zip ready to build
 * signed Google Play (.aab) and Cafe Bazaar (.aab / .apk) binaries via
 * Android Studio, local Gradle, or GitHub Actions.
 *
 * Strictly excludes signing secrets (keystore.properties, *.jks, *.keystore),
 * .env files, .gradle/, build/ caches, and unreferenced raw .jpg mockups.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const RELEASE_DIR = path.join(ROOT_DIR, 'release');

function readAndroidVersionName() {
  const gradlePath = path.join(ROOT_DIR, 'android/app/build.gradle');
  if (fs.existsSync(gradlePath)) {
    const text = fs.readFileSync(gradlePath, 'utf8');
    const match =
      text.match(/ANDROID_VERSION_NAME"\)\s*\?:\s*"([^"]+)"/) ||
      text.match(/versionName\s+["']([^"']+)["']/);
    if (match) return match[1];
  }
  return '10.0.2';
}

const ANDROID_VERSION = readAndroidVersionName();
const ZIP_PATH = path.join(RELEASE_DIR, `renoarman-android-v${ANDROID_VERSION}.zip`);

const EXCLUDED_DIRS = new Set([
  '.gradle',
  'build',
  '.idea',
  'captures',
  'downloads',
  'node_modules',
  '.git',
]);

const EXCLUDED_FILES = new Set([
  'local.properties',
  'keystore.properties',
  '.env',
  '.env.local',
  '.env.production',
  '.DS_Store',
]);

const EXCLUDED_EXTS = ['.jks', '.keystore', '.p12', '.pem', '.key', '.apk', '.aab', '.map'];

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipArchive(entries, outPath) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.zipRel, 'utf8');
    const rawData = fs.readFileSync(entry.fullPath);
    const compressed = zlib.deflateRawSync(rawData, { level: 9 });
    const useDeflate = compressed.length < rawData.length;
    const payload = useDeflate ? compressed : rawData;
    const method = useDeflate ? 8 : 0;
    const checksum = crc32(rawData);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localChunks.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // UNIX version made by
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    // Preserve executable bit on gradlew and .sh scripts
    if (entry.zipRel.endsWith('/gradlew') || entry.zipRel === 'gradlew' || entry.zipRel.endsWith('.sh')) {
      centralHeader.writeUInt32LE((0o100755 << 16) >>> 0, 38);
    } else {
      centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    }
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.concat([...localChunks, centralDir, eocd]));
}

function collectAndroidFiles(dir, prefix, entries) {
  if (!fs.existsSync(dir)) return;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.isDirectory()) {
      if (EXCLUDED_DIRS.has(item.name)) continue;
      collectAndroidFiles(path.join(dir, item.name), `${prefix}/${item.name}`, entries);
    } else if (item.isFile()) {
      const lower = item.name.toLowerCase();
      if (EXCLUDED_FILES.has(item.name)) continue;
      if (EXCLUDED_EXTS.some((ext) => lower.endsWith(ext))) continue;
      // Exclude unreferenced raw uploaded JPG attachments from synced web assets
      if (
        (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) &&
        prefix.includes('assets/public/assets/aistudio')
      ) {
        continue;
      }
      entries.push({
        fullPath: path.join(dir, item.name),
        zipRel: `${prefix}/${item.name}`,
      });
    }
  }
}

function main() {
  const skipSync = process.argv.includes('--skip-sync');
  if (!skipSync) {
    if (!fs.existsSync(path.join(ROOT_DIR, 'dist'))) {
      console.log('[release:android:zip] Building production dist/ first...');
      execSync('npm run build', { stdio: 'inherit', cwd: ROOT_DIR });
    }
    console.log('[release:android:zip] Syncing latest production build into Capacitor android/...');
    execSync('npx cap sync android', { stdio: 'inherit', cwd: ROOT_DIR });
  }

  // Never embed downloadable release ZIPs inside Android web assets
  fs.rmSync(path.join(ROOT_DIR, 'android/app/src/main/assets/public/downloads'), {
    recursive: true,
    force: true,
  });

  const entries = [];
  collectAndroidFiles(path.join(ROOT_DIR, 'android'), 'android', entries);

  const rootFiles = [
    'capacitor.config.json',
    'twa-manifest.json',
    'README.md',
    'RELEASE_CHECKLIST.md',
    'android-release/keystore.properties.example',
    'android-release/signing-config.gradle',
    'android-release/BUILD_APK_AAB.bat',
    'android-release/build-apk-aab.sh',
    '.github/workflows/release.yml',
  ];
  for (const rel of rootFiles) {
    const fullPath = path.join(ROOT_DIR, rel);
    if (fs.existsSync(fullPath)) {
      entries.push({ fullPath, zipRel: rel });
    }
  }

  entries.sort((a, b) => a.zipRel.localeCompare(b.zipRel));
  createZipArchive(entries, ZIP_PATH);

  const zipKB = (fs.statSync(ZIP_PATH).size / 1024).toFixed(1);
  console.log(`\n[release:android:zip] SUCCESS: Created ${path.relative(ROOT_DIR, ZIP_PATH)}`);
  console.log(`[release:android:zip] Files packaged: ${entries.length}`);
  console.log(`[release:android:zip] Archive size: ${zipKB} KB (ready for Google Play .aab & Cafe Bazaar .aab/.apk build)`);
}

main();
