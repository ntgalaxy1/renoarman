#!/usr/bin/env node
/**
 * Automated Clean Website Release Packager for Hosting / cPanel (public_html)
 *
 * Usage:
 *   npm run release:web
 *   node scripts/package-web-release.mjs --skip-build
 *
 * Produces:
 *   release/renoarman-web-release.zip
 *
 * Strictly includes only production dist/ output, PHP api/, .htaccess,
 * .well-known/assetlinks.json, lightweight WebP/SVG/PNG assets, and
 * database/schema.sql + database/cpanel.env.example.
 * Strictly excludes node_modules/, .git/, .env, tests, source maps,
 * unreferenced raw JPGs, and Android keystores.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DATABASE_DIR = path.join(ROOT_DIR, 'database');
const RELEASE_DIR = path.join(ROOT_DIR, 'release');
const STAGING_DIR = path.join(RELEASE_DIR, 'web-staging');
const ZIP_PATH = path.join(RELEASE_DIR, 'renoarman-web-release.zip');

const FORBIDDEN_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.playwright-cli',
  'dev-dist',
  'release',
  'downloads',
  '__tests__',
]);

const FORBIDDEN_FILES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  'keystore.properties',
  '.DS_Store',
  'Thumbs.db',
]);

const FORBIDDEN_EXTS = [
  '.map',
  '.zip',
  '.jks',
  '.keystore',
  '.p12',
  '.pem',
  '.key',
  '.test.ts',
  '.test.tsx',
  '.spec.ts',
];

function walkFiles(dir, baseDir = dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      results.push({ fullPath, rel });
    }
  }
  return results;
}

function collectReferencedAssets() {
  const refs = new Set();
  const scanFiles = [path.join(ROOT_DIR, 'index.html')];
  for (const f of walkFiles(path.join(ROOT_DIR, 'src'))) {
    if (/\.(ts|tsx|css|html)$/.test(f.rel) && !f.rel.includes('.test.')) {
      scanFiles.push(f.fullPath);
    }
  }
  const assetRegex = /\/?(assets\/[a-zA-Z0-9_\-./]+\.(?:webp|svg|png|jpg|jpeg))/g;
  for (const filePath of scanFiles) {
    if (!fs.existsSync(filePath)) continue;
    const text = fs.readFileSync(filePath, 'utf8');
    let m;
    while ((m = assetRegex.exec(text)) !== null) {
      refs.add(m[1]);
    }
  }
  return refs;
}

function isExcluded(relPath, referencedAssets) {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/');
  const filename = parts[parts.length - 1] || '';

  for (const seg of parts) {
    if (FORBIDDEN_SEGMENTS.has(seg)) return true;
  }
  if (FORBIDDEN_FILES.has(filename)) return true;
  if (filename.startsWith('.env') && !filename.endsWith('.example')) return true;

  const lower = normalized.toLowerCase();
  for (const ext of FORBIDDEN_EXTS) {
    if (lower.endsWith(ext)) return true;
  }
  if ((lower.endsWith('.jpg') || lower.endsWith('.jpeg')) && !referencedAssets.has(normalized)) {
    return true;
  }
  return false;
}

// Pure-Node CRC32 table for standards-compliant ZIP creation without external binaries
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

function getDosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function createZipArchive(entries, outPath) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  const { dosTime, dosDate } = getDosDateTime();

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.rel, 'utf8');
    const rawData = fs.readFileSync(entry.fullPath);
    const compressed = zlib.deflateRawSync(rawData, { level: 9 });
    const useDeflate = compressed.length < rawData.length;
    const payload = useDeflate ? compressed : rawData;
    const method = useDeflate ? 8 : 0;
    const checksum = crc32(rawData);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10); // Mod time
    localHeader.writeUInt16LE(dosDate, 12); // Mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // UNIX version made by
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38); // Explicit UNIX 0644 permissions
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(outPath, Buffer.concat([...localChunks, centralDir, eocd]));
}

function main() {
  const skipBuild = process.argv.includes('--skip-build');
  if (!skipBuild || !fs.existsSync(DIST_DIR)) {
    console.log('[release:web] Running production Vite build...');
    execSync('npm run build', { stdio: 'inherit', cwd: ROOT_DIR });
  }

  const referencedAssets = collectReferencedAssets();

  // Clean staging directory
  fs.rmSync(STAGING_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGING_DIR, { recursive: true });

  const distFiles = walkFiles(DIST_DIR);
  const stagedSet = new Set();

  for (const file of distFiles) {
    if (isExcluded(file.rel, referencedAssets)) {
      console.log(`[release:web] Excluded: ${file.rel}`);
      continue;
    }
    const dest = path.join(STAGING_DIR, file.rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file.fullPath, dest);
    stagedSet.add(file.rel);
  }

  // Include database schema & cPanel env template (protected by .htaccess)
  for (const dbFile of ['schema.sql', 'cpanel.env.example']) {
    const srcPath = path.join(DATABASE_DIR, dbFile);
    if (fs.existsSync(srcPath)) {
      const rel = `database/${dbFile}`;
      const dest = path.join(STAGING_DIR, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(srcPath, dest);
      stagedSet.add(rel);
    }
  }

  // Verify zero broken asset references
  const missingAssets = Array.from(referencedAssets).filter((a) => !stagedSet.has(a));
  if (missingAssets.length > 0) {
    console.error('[release:web] ERROR: Broken/missing asset paths detected:', missingAssets);
    process.exit(1);
  }

  // Verify critical cPanel/PWA/API files are present
  const requiredEntries = [
    'index.html',
    '.htaccess',
    '.well-known/assetlinks.json',
    'manifest.webmanifest',
    'sw.js',
    'api/db.php',
    'api/rates.php',
    'api/rates_service.php',
    'api/currency/rates.php',
    'api/parts/list.php',
    'api/vehicles/list.php',
    'api/admin/auth/login.php',
    'api/admin/auth/logout.php',
    'api/admin/auth/setup.php',
    'api/admin/auth/change-password.php',
    'api/admin/auth/profile.php',
    'api/admin/rates/get.php',
    'api/admin/rates/save.php',
    'api/admin/rates/refresh.php',
    'api/admin/currency/save.php',
    'api/admin/parts/price-history.php',
    'api/admin/vehicles/save.php',
    'api/admin/vehicles/toggle-active.php',
    'api/admin/categories/toggle-active.php',
    'api/admin/media/auto-webp.php',
    'api/admin/media/webp_storage.php',
    'api/admin/visuals/generate.php',
    'api/admin/visuals/studio_generator.php',
    'database/schema.sql',
    'database/cpanel.env.example',
  ];
  const missingRequired = requiredEntries.filter((req) => !stagedSet.has(req));
  if (missingRequired.length > 0) {
    console.error('[release:web] ERROR: Missing critical release files:', missingRequired);
    process.exit(1);
  }

  // Verify forced HTTPS rule in staged .htaccess
  const htaccessText = fs.readFileSync(path.join(STAGING_DIR, '.htaccess'), 'utf8');
  if (!htaccessText.includes('RewriteCond %{HTTPS} !=on') || !htaccessText.includes('https://%{HTTP_HOST}')) {
    console.error('[release:web] ERROR: Staged .htaccess is missing forced HTTPS redirect rule.');
    process.exit(1);
  }

  // Verify immutable footer attribution exists in staged production bundle
  const stagedJsFiles = walkFiles(path.join(STAGING_DIR, 'assets')).filter((f) =>
    f.rel.endsWith('.js'),
  );
  const hasFooterCredit = stagedJsFiles.some((f) =>
    fs.readFileSync(f.fullPath, 'utf8').includes('Powered by Naser Tavakkoli . @ntgalaxy'),
  );
  if (!hasFooterCredit) {
    console.error('[release:web] ERROR: Missing immutable footer attribution in staged production bundle.');
    process.exit(1);
  }

  const stagedEntries = walkFiles(STAGING_DIR).sort((a, b) => a.rel.localeCompare(b.rel));
  createZipArchive(stagedEntries, ZIP_PATH);

  const zipBytes = fs.statSync(ZIP_PATH).size;
  const zipKB = (zipBytes / 1024).toFixed(1);
  console.log(`\n[release:web] SUCCESS: Created ${path.relative(ROOT_DIR, ZIP_PATH)}`);
  console.log(`[release:web] Files packaged: ${stagedEntries.length}`);
  console.log(`[release:web] Referenced assets verified: ${referencedAssets.size} (0 broken)`);
  console.log(`[release:web] Forced HTTPS (.htaccess) & immutable footer credit verified`);
  console.log(`[release:web] Archive size: ${zipKB} KB (ready for cPanel public_html upload)`);
}

main();
