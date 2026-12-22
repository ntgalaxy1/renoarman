import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const readRepoFile = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

function extractTableBlock(sql: string, tableName: string): string {
  const rx = new RegExp(
    `CREATE TABLE IF NOT EXISTS ${tableName}\\s*\\(([\\s\\S]*?)\\)\\s*ENGINE=InnoDB[^;"]*`,
    'i',
  );
  const match = sql.match(rx);
  assert.ok(match, `Expected CREATE TABLE IF NOT EXISTS ${tableName} with InnoDB`);
  return match[0];
}

test('schema.sql defines vehicles, categories, and parts with exact BIGINT UNSIGNED PKs, trilingual columns, FKs, and indexes', () => {
  const schema = readRepoFile('database/schema.sql');

  // 1. vehicles table
  const vehiclesSql = extractTableBlock(schema, 'vehicles');
  assert.match(vehiclesSql, /id\s+BIGINT UNSIGNED NOT NULL AUTO_INCREMENT/i);
  assert.match(vehiclesSql, /slug\s+VARCHAR\(100\) NOT NULL/i);
  assert.match(vehiclesSql, /UNIQUE KEY\s+\w+\s*\(slug\)/i);
  for (const col of [
    'name_fa',
    'name_tr',
    'name_en',
    'year_range',
    'image_path',
    'sort_order',
    'is_active',
    'created_at',
    'updated_at',
  ]) {
    assert.match(vehiclesSql, new RegExp(`\\b${col}\\b`, 'i'), `vehicles missing column ${col}`);
  }
  assert.match(vehiclesSql, /created_at\s+TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP/i);
  assert.match(
    vehiclesSql,
    /updated_at\s+TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP/i,
  );
  assert.match(vehiclesSql, /KEY\s+idx_vehicles_active_sort\s*\(is_active,\s*sort_order\)/i);
  assert.match(vehiclesSql, /DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci/i);

  // 2. categories table
  const categoriesSql = extractTableBlock(schema, 'categories');
  assert.match(categoriesSql, /id\s+BIGINT UNSIGNED NOT NULL AUTO_INCREMENT/i);
  assert.match(categoriesSql, /slug\s+VARCHAR\(120\) NOT NULL/i);
  assert.match(categoriesSql, /UNIQUE KEY\s+\w+\s*\(slug\)/i);
  for (const col of [
    'name_fa',
    'name_tr',
    'name_en',
    'description_fa',
    'description_tr',
    'description_en',
    'image_path',
    'sort_order',
    'is_active',
    'created_at',
    'updated_at',
  ]) {
    assert.match(categoriesSql, new RegExp(`\\b${col}\\b`, 'i'), `categories missing column ${col}`);
  }
  assert.match(categoriesSql, /KEY\s+idx_categories_active_sort\s*\(is_active,\s*sort_order\)/i);
  assert.match(categoriesSql, /DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci/i);

  // 3. parts table
  const partsSql = extractTableBlock(schema, 'parts');
  assert.match(partsSql, /id\s+BIGINT UNSIGNED NOT NULL AUTO_INCREMENT/i);
  assert.match(partsSql, /vehicle_id\s+BIGINT UNSIGNED NULL/i);
  assert.match(partsSql, /category_id\s+BIGINT UNSIGNED NOT NULL/i);
  assert.match(partsSql, /oem_code\s+VARCHAR\(64\) NOT NULL/i);
  assert.match(partsSql, /price\s+DECIMAL\(14,2\) NOT NULL DEFAULT 0\.00/i);
  assert.match(partsSql, /stock_qty\s+INT NOT NULL DEFAULT 0/i);
  assert.match(partsSql, /is_featured\s+TINYINT\(1\) NOT NULL DEFAULT 0/i);
  assert.match(partsSql, /is_active\s+TINYINT\(1\) NOT NULL DEFAULT 1/i);
  for (const col of [
    'name_fa',
    'name_tr',
    'name_en',
    'description_fa',
    'description_tr',
    'description_en',
    'image_path',
    'created_at',
    'updated_at',
  ]) {
    assert.match(partsSql, new RegExp(`\\b${col}\\b`, 'i'), `parts missing column ${col}`);
  }
  // Explicit foreign keys
  assert.match(
    partsSql,
    /FOREIGN KEY\s*\(vehicle_id\)\s*REFERENCES\s+vehicles\s*\(id\)\s*ON DELETE SET NULL ON UPDATE CASCADE/i,
  );
  assert.match(
    partsSql,
    /FOREIGN KEY\s*\(category_id\)\s*REFERENCES\s+categories\s*\(id\)\s*ON DELETE RESTRICT ON UPDATE CASCADE/i,
  );
  // Required performance indexes
  assert.match(partsSql, /KEY\s+idx_parts_vehicle_id\s*\(vehicle_id\)/i);
  assert.match(partsSql, /KEY\s+idx_parts_category_id\s*\(category_id\)/i);
  assert.match(partsSql, /KEY\s+idx_parts_oem_code\s*\(oem_code\)/i);
  assert.match(partsSql, /KEY\s+idx_parts_active_id\s*\(is_active,\s*id\)/i);
});

test('public/api/db.php configures PDO via env vars with strict options, safe auto-init, and empty-table seeding', () => {
  const dbPhp = readRepoFile('public/api/db.php');

  for (const envVar of [
    'DB_HOST',
    'DB_PORT',
    'DB_NAME',
    'DB_USER',
    'DB_PASS',
    'AUTO_INIT_SCHEMA',
    'AUTO_SEED_ENABLED',
  ]) {
    assert.ok(dbPhp.includes(`'${envVar}'`), `db.php must read env var ${envVar}`);
  }

  assert.ok(dbPhp.includes('charset=utf8mb4'));
  assert.ok(dbPhp.includes('PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION'));
  assert.ok(dbPhp.includes('PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC'));
  assert.ok(dbPhp.includes('PDO::ATTR_EMULATE_PREPARES => false'));
  assert.ok(dbPhp.includes('function runInTransaction(PDO $pdo, callable $callback)'));
  assert.ok(dbPhp.includes('fk_parts_vehicle'));
  assert.ok(dbPhp.includes('fk_parts_category'));
  assert.ok(dbPhp.includes('fk_payments_order'));
  assert.ok(!dbPhp.includes("Access-Control-Allow-Origin: *"), 'Must never emit wildcard CORS');
});

test('all admin CRUD endpoints enforce requireAdminUser, transactions, and prepared statements without legacy SQL columns', () => {
  const mutationEndpoints = [
    'public/api/admin/vehicles/save.php',
    'public/api/admin/vehicles/toggle-active.php',
    'public/api/admin/vehicles/delete.php',
    'public/api/admin/categories/save.php',
    'public/api/admin/categories/toggle-active.php',
    'public/api/admin/categories/delete.php',
    'public/api/admin/parts/create.php',
    'public/api/admin/parts/update.php',
    'public/api/admin/parts/delete.php',
    'public/api/admin/parts/bulk-price.php',
  ];

  for (const file of mutationEndpoints) {
    const code = readRepoFile(file);
    assert.ok(code.includes('requireAdminUser($pdo, $lang)'), `${file} must enforce requireAdminUser`);
    assert.ok(code.includes('$pdo->beginTransaction()'), `${file} must begin a PDO transaction`);
    assert.ok(code.includes('$pdo->commit()'), `${file} must commit the PDO transaction`);
    assert.ok(code.includes('$pdo->rollBack()'), `${file} must rollBack on error`);
    assert.ok(code.includes('$pdo->prepare('), `${file} must use prepared statements`);
    assert.doesNotMatch(code, /\bSET\s+stock\s*=/i, `${file} must use stock_qty instead of legacy stock column`);
    assert.doesNotMatch(
      code,
      /\bSELECT\b[^;]*\bdesc_fa\b/i,
      `${file} must query description_fa instead of legacy desc_fa`,
    );
  }

  // Verify bulk-price.php computes price_toman before mutating p.price (MySQL left-to-right SET rule)
  const bulkPrice = readRepoFile('public/api/admin/parts/bulk-price.php');
  const percentIdxToman = bulkPrice.indexOf('SET p.price_toman = CASE');
  const percentIdxUsd = bulkPrice.indexOf('p.price = ROUND(GREATEST(0, p.price * :factor_usd), 2)');
  assert.ok(
    percentIdxToman > 0 && percentIdxUsd > percentIdxToman,
    'bulk-price.php must assign p.price_toman before p.price in percent mode',
  );
});

test('public catalog endpoints use prepared statements and LIMIT/OFFSET pagination', () => {
  const partsHelpers = readRepoFile('public/api/parts/query_helpers.php');
  const vehiclesList = readRepoFile('public/api/vehicles/list.php');
  const categoriesList = readRepoFile('public/api/categories/list.php');

  assert.ok(partsHelpers.includes('LIMIT :limit OFFSET :offset'));
  assert.ok(partsHelpers.includes('p.vehicle_id = :filter_vehicle_id'));
  assert.ok(partsHelpers.includes('p.category_id = :filter_category_id'));
  assert.ok(vehiclesList.includes('LIMIT :limit OFFSET :offset'));
  assert.ok(categoriesList.includes('LIMIT :limit OFFSET :offset'));
});

test('auto-WebP media endpoints enforce admin auth, structured /uploads/webp/ storage, magic-byte validation, text-free studio visuals, and DB rollback cleanup', () => {
  const storagePhp = readRepoFile('public/api/admin/media/webp_storage.php');
  const autoWebpPhp = readRepoFile('public/api/admin/media/auto-webp.php');
  const studioTs = readRepoFile('src/utils/studioVisualGenerator.ts');
  const htaccess = readRepoFile('public/.htaccess');

  // Structured storage directories & path confinement
  assert.ok(storagePhp.includes("'/uploads/webp/'"));
  assert.ok(storagePhp.includes("'vehicles'"));
  assert.ok(storagePhp.includes("'categories'"));
  assert.ok(storagePhp.includes("'parts'"));
  assert.ok(storagePhp.includes('realpath('));
  assert.ok(storagePhp.includes('DIRECTORY_SEPARATOR'));
  assert.ok(storagePhp.includes('function cleanupManagedWebpFile('));
  assert.ok(storagePhp.includes('imagewebp('));
  assert.ok(storagePhp.includes('imagecreatefromstring('));
  assert.ok(storagePhp.includes("'RIFF'") && storagePhp.includes("'WEBP'"));
  assert.ok(storagePhp.includes('\\xFF\\xD8\\xFF'));
  assert.ok(storagePhp.includes('\\x89PNG'));

  // Zero overlaid text / watermark clutter in both PHP GD and Canvas studio generators
  assert.ok(!storagePhp.includes('imagestring('), 'PHP studio generator must not overlay extra text with imagestring');
  assert.ok(!studioTs.includes('fillText('), 'Canvas studio generator must not overlay extra text with fillText');

  // Admin auth on unified media endpoint
  assert.ok(autoWebpPhp.includes('requireAdminUser($pdo, $lang)'));

  // Rollback cleanup on DB failure across all create/save/update endpoints
  for (const crudFile of [
    'public/api/admin/vehicles/save.php',
    'public/api/admin/categories/save.php',
    'public/api/admin/parts/create.php',
    'public/api/admin/parts/update.php',
  ]) {
    const code = readRepoFile(crudFile);
    assert.ok(code.includes('resolveAdminItemWebpAsset('), `${crudFile} must use resolveAdminItemWebpAsset`);
    assert.ok(code.includes('cleanupManagedWebpFile('), `${crudFile} must clean up newly created WebP on DB failure`);
    const authIdx = code.indexOf('requireAdminUser($pdo, $lang)');
    const mediaIdx = code.indexOf('resolveAdminItemWebpAsset(');
    assert.ok(
      authIdx > 0 && mediaIdx > authIdx,
      `${crudFile} must authenticate admin BEFORE generating or writing any WebP file`,
    );
  }

  // .htaccess blocks script execution inside uploads/
  assert.match(htaccess, /RewriteRule\s+\^uploads\/\.\*\\\.\(php\|phtml/i);
});

test('all 12 required MySQL tables exist in both schema.sql and api/db.php, and CI FTP TLS verification defaults to yes', () => {
  const schema = readRepoFile('database/schema.sql');
  const dbPhp = readRepoFile('public/api/db.php');
  const workflow = readRepoFile('.github/workflows/release.yml');

  const requiredTables = [
    'admin_users',
    'users',
    'password_resets',
    'vehicles',
    'categories',
    'parts',
    'currency_settings',
    'part_price_history',
    'orders',
    'order_items',
    'payments',
    'supplier_applications',
    'admin_logs',
  ];

  for (const table of requiredTables) {
    assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${table}\\b`, 'i'), `schema.sql missing ${table}`);
    assert.match(dbPhp, new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${table}\\b`, 'i'), `api/db.php missing ${table}`);
  }

  assert.match(
    schema,
    /FOREIGN KEY\s*\(part_id\)\s*REFERENCES\s+parts\s*\(id\)\s*ON DELETE CASCADE ON UPDATE CASCADE/i,
  );
  assert.ok(dbPhp.includes('function recordPartPriceHistory('));
  assert.ok(dbPhp.includes('function getCurrencySettings('));
  assert.ok(!workflow.includes('set ssl:verify-certificate no'), 'release.yml must not hardcode disabled TLS verification');
});

test('production hygiene: zero fake test/seed users/orders/suppliers/payments or reset-token bypasses exist anywhere', () => {
  const schema = readRepoFile('database/schema.sql');
  const dbPhp = readRepoFile('public/api/db.php');
  const forgotPhp = readRepoFile('public/api/auth/forgot-password.php');
  const apiServiceTs = readRepoFile('src/services/apiService.ts');
  const adminDashTs = readRepoFile('src/components/AdminDashboard.tsx');
  const currencySavePhp = readRepoFile('public/api/admin/currency/save.php');
  const priceHistoryPhp = readRepoFile('public/api/admin/parts/price-history.php');

  assert.ok(!schema.includes('SUP-734120'), 'schema.sql must not seed fake supplier SUP-734120');
  assert.ok(!dbPhp.includes('isPreviewMailMode'), 'db.php must not contain preview mail bypass');
  assert.ok(!forgotPhp.includes('previewResetToken'), 'forgot-password.php must never leak previewResetToken');
  assert.ok(!apiServiceTs.includes('SEED_ACCOUNTS'), 'apiService.ts must not contain SEED_ACCOUNTS');
  assert.ok(!apiServiceTs.includes('SEED_ORDERS'), 'apiService.ts must not contain SEED_ORDERS');
  assert.ok(!apiServiceTs.includes('SEED_PAYMENTS'), 'apiService.ts must not contain SEED_PAYMENTS');
  assert.ok(!apiServiceTs.includes('SEED_SUPPLIERS'), 'apiService.ts must not contain SEED_SUPPLIERS');
  assert.ok(!apiServiceTs.includes('SEED_LOGS'), 'apiService.ts must not contain SEED_LOGS');
  assert.ok(!apiServiceTs.includes('previewResetToken'), 'apiService.ts must not expose previewResetToken');
  assert.ok(!adminDashTs.includes('onResetCatalog'), 'AdminDashboard must not expose factory-reset demo button');

  const ratesServicePhp = readRepoFile('public/api/rates_service.php');
  const publicRatesPhp = readRepoFile('public/api/rates.php');
  const adminRatesGetPhp = readRepoFile('public/api/admin/rates/get.php');
  const adminRatesSavePhp = readRepoFile('public/api/admin/rates/save.php');
  const adminRatesRefreshPhp = readRepoFile('public/api/admin/rates/refresh.php');
  const currencyRatesAliasPhp = readRepoFile('public/api/currency/rates.php');
  const currencySaveAliasPhp = readRepoFile('public/api/admin/currency/save.php');

  assert.ok(ratesServicePhp.includes('function isSafePublicHttpsUrl('));
  assert.ok(ratesServicePhp.includes('function getLiveExchangeRates('));
  assert.ok(ratesServicePhp.includes('function resolveLivePartPricesServer('));
  assert.ok(publicRatesPhp.includes('getLiveExchangeRates('));
  assert.ok(currencyRatesAliasPhp.includes('../rates.php'));
  assert.ok(currencySaveAliasPhp.includes('../rates/save.php'));

  assert.ok(adminRatesGetPhp.includes('requireAdminUser($pdo, $lang)'));
  assert.ok(adminRatesSavePhp.includes('requireAdminUser($pdo, $lang)'));
  assert.ok(adminRatesSavePhp.includes('$pdo->beginTransaction()'));
  assert.ok(adminRatesRefreshPhp.includes('requireAdminUser($pdo, $lang)'));
  assert.ok(priceHistoryPhp.includes('requireAdminUser($pdo, $lang)'));
});

function parseColumnNamesFromCreateTable(tableSql: string): string[] {
  const openIdx = tableSql.indexOf('(');
  const closeIdx = tableSql.lastIndexOf(')');
  assert.ok(openIdx > -1 && closeIdx > openIdx, 'Invalid CREATE TABLE block');
  const body = tableSql.slice(openIdx + 1, closeIdx);
  const cols: string[] = [];
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    if (
      !line ||
      line.startsWith('--') ||
      /^(PRIMARY|UNIQUE|KEY|INDEX|CONSTRAINT|FOREIGN|FULLTEXT)\b/i.test(line)
    ) {
      continue;
    }
    const m = line.match(/^`?([a-z][a-z0-9_]*)`?\s+[A-Z]+/i);
    if (m) {
      cols.push(m[1].toLowerCase());
    }
  }
  return cols.sort();
}

function parseForeignKeyNamesFromCreateTable(tableSql: string): string[] {
  const names: string[] = [];
  const rx = /CONSTRAINT\s+`?([a-z0-9_]+)`?\s+FOREIGN\s+KEY/gi;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(tableSql)) !== null) {
    names.push(match[1].toLowerCase());
  }
  return names.sort();
}

function listPhpFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listPhpFilesRecursive(fullPath));
    } else if (entry.name.endsWith('.php')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

test('exact 13-table column and foreign-key parity between database/schema.sql and public/api/db.php with zero destructive DDL', () => {
  const schema = readRepoFile('database/schema.sql');
  const dbPhp = readRepoFile('public/api/db.php');

  // Guard against accidental destructive drops on live MySQL databases
  for (const [label, content] of [
    ['database/schema.sql', schema],
    ['public/api/db.php', dbPhp],
  ] as const) {
    assert.doesNotMatch(content, /\bDROP\s+TABLE\b/i, `${label} must never run destructive DROP TABLE`);
    assert.doesNotMatch(content, /\bDROP\s+COLUMN\b/i, `${label} must never run destructive DROP COLUMN`);
    assert.doesNotMatch(content, /\bTRUNCATE\s+TABLE\b/i, `${label} must never run destructive TRUNCATE TABLE`);
  }

  const tables = [
    'admin_users',
    'users',
    'password_resets',
    'vehicles',
    'categories',
    'parts',
    'currency_settings',
    'part_price_history',
    'orders',
    'order_items',
    'payments',
    'supplier_applications',
    'admin_logs',
  ];

  for (const table of tables) {
    const schemaBlock = extractTableBlock(schema, table);
    const dbPhpBlock = extractTableBlock(dbPhp, table);

    const schemaCols = parseColumnNamesFromCreateTable(schemaBlock);
    const dbPhpCols = parseColumnNamesFromCreateTable(dbPhpBlock);
    assert.deepEqual(
      dbPhpCols,
      schemaCols,
      `Column mismatch between database/schema.sql and public/api/db.php for table "${table}"`,
    );

    const schemaFks = parseForeignKeyNamesFromCreateTable(schemaBlock);
    const dbPhpFks = parseForeignKeyNamesFromCreateTable(dbPhpBlock);
    assert.deepEqual(
      dbPhpFks,
      schemaFks,
      `Foreign-key constraint mismatch between database/schema.sql and public/api/db.php for table "${table}"`,
    );
  }

  // Verify shared safe PDO SQLSTATE 23000 helper exists and is wired into FK-sensitive endpoints
  assert.ok(dbPhp.includes('function sendSafeDatabaseExceptionResponse('));
  assert.ok(dbPhp.includes("if ($sqlState === '23000')"));
  assert.ok(dbPhp.includes('$driverCode === 1062'));
  assert.ok(dbPhp.includes('$driverCode === 1451'));
  assert.ok(dbPhp.includes('$driverCode === 1452'));

  for (const fkEndpoint of [
    'public/api/admin/categories/save.php',
    'public/api/admin/categories/toggle-active.php',
    'public/api/admin/categories/delete.php',
    'public/api/admin/vehicles/save.php',
    'public/api/admin/vehicles/toggle-active.php',
    'public/api/admin/vehicles/delete.php',
    'public/api/admin/parts/delete.php',
    'public/api/orders/create.php',
    'public/api/admin/payments/verify.php',
  ]) {
    const code = readRepoFile(fkEndpoint);
    assert.ok(
      code.includes('sendSafeDatabaseExceptionResponse('),
      `${fkEndpoint} must delegate PDO exceptions to sendSafeDatabaseExceptionResponse`,
    );
  }
});

test('all PHP API endpoints avoid raw SQL error leaks and unparameterized variable queries', () => {
  const phpFiles = listPhpFilesRecursive(path.join(ROOT, 'public/api'));
  assert.ok(phpFiles.length >= 30, 'Expected full PHP API tree under public/api');

  for (const fullPath of phpFiles) {
    const relPath = path.relative(ROOT, fullPath);
    const code = fs.readFileSync(fullPath, 'utf8');
    assert.doesNotMatch(
      code,
      /sendJson\s*\([^;]{0,400}->getMessage\(\)/,
      `${relPath} must never expose raw exception messages in JSON API responses`,
    );
    assert.doesNotMatch(
      code,
      /->query\s*\([^)]*\$/,
      `${relPath} must use PDO prepared statements instead of interpolating variables into ->query()`,
    );
  }
});

test('site architecture, brand theme, immutable footer credit, and overflow containment remain intact', () => {
  const indexCss = readRepoFile('src/index.css');
  const appTsx = readRepoFile('src/App.tsx');
  const footerTsx = readRepoFile('src/components/FooterAndInfoModals.tsx');

  // Strict CSS containment & Renoarman theme tokens
  assert.ok(indexCss.includes('box-sizing: border-box;'));
  assert.ok(indexCss.includes('max-width: 100%;'));
  assert.ok(indexCss.includes('min-width: 0;'));
  assert.ok(indexCss.includes('overflow-x: clip;'));
  assert.ok(indexCss.includes('#0D0D0D'));
  assert.ok(indexCss.includes('#F7C300'));
  assert.ok(indexCss.includes('#C98A00'));

  // Isolated /admin route and single header/footer mounts
  assert.ok(appTsx.includes("appRoute === 'admin'"));
  assert.equal((appTsx.match(/<Header\b/g) || []).length, 1, 'App.tsx must mount Header exactly once');
  assert.equal(
    (appTsx.match(/<FooterAndInfoModals\b/g) || []).length,
    1,
    'App.tsx must mount FooterAndInfoModals exactly once',
  );

  // Immutable brand and footer credit
  assert.ok(footerTsx.includes('Powered by Naser Tavakkoli . @ntgalaxy'));
  assert.ok(footerTsx.includes('RENOARMAN') || footerTsx.includes('رنوآرمان'));
});

test('admin Username+Password authentication enforces password_verify, HttpOnly cookies, CSRF, lockout, session rotation, and zero hardcoded passwords', () => {
  const schema = readRepoFile('database/schema.sql');
  const dbPhp = readRepoFile('public/api/db.php');
  const loginPhp = readRepoFile('public/api/admin/auth/login.php');
  const logoutPhp = readRepoFile('public/api/admin/auth/logout.php');
  const setupPhp = readRepoFile('public/api/admin/auth/setup.php');
  const changePwdPhp = readRepoFile('public/api/admin/auth/change-password.php');
  const profilePhp = readRepoFile('public/api/admin/auth/profile.php');
  const authGateTsx = readRepoFile('src/components/admin/AdminAuthGate.tsx');
  const adminDashTsx = readRepoFile('src/components/AdminDashboard.tsx');

  // admin_users schema columns for username + lockout + session revocation
  const adminUsersSql = extractTableBlock(schema, 'admin_users');
  for (const col of [
    'username',
    'email',
    'password_hash',
    'session_version',
    'failed_login_attempts',
    'locked_until',
    'last_login_at',
  ]) {
    assert.match(adminUsersSql, new RegExp(`\\b${col}\\b`, 'i'), `admin_users missing ${col}`);
  }

  // Server-side cookie, CSRF, rate-limit, and requireAdminUser helpers in db.php
  for (const fn of [
    'function setAdminSessionCookie(',
    'function clearAdminSessionCookie(',
    'function deriveAdminCsrfToken(',
    'function verifyAdminCsrfForMutation(',
    'function checkAdminLoginRateLimit(',
    'function recordAdminLoginFailure(',
    'function clearAdminLoginFailures(',
    'function requireAdminUser(',
  ]) {
    assert.ok(dbPhp.includes(fn), `db.php missing ${fn}`);
  }
  assert.ok(dbPhp.includes("'httponly' => true"), 'Admin session cookie must be HttpOnly');
  assert.ok(dbPhp.includes("'samesite' => 'Lax'"), 'Admin session cookie must be SameSite=Lax');

  // Login endpoint verifies username+password with password_verify, lockout, and HttpOnly cookie
  assert.ok(loginPhp.includes('password_verify('));
  assert.ok(loginPhp.includes('checkAdminLoginRateLimit('));
  assert.ok(loginPhp.includes('setAdminSessionCookie('));
  assert.ok(loginPhp.includes('deriveAdminCsrfToken('));

  // Logout endpoint revokes session_version and clears cookie
  assert.ok(logoutPhp.includes('session_version = session_version + 1'));
  assert.ok(logoutPhp.includes('clearAdminSessionCookie('));
  assert.ok(logoutPhp.includes('verifyAdminCsrfForMutation('));

  // Setup endpoint locks once any admin exists or ADMIN_PASSCODE is configured
  assert.ok(setupPhp.includes('SELECT COUNT(*) FROM admin_users FOR UPDATE'));
  assert.ok(setupPhp.includes('password_hash($password, PASSWORD_DEFAULT)'));
  assert.ok(setupPhp.includes('setAdminSessionCookie('));

  // Change-password and profile endpoints enforce requireAdminUser, atomic transactions, and session rotation
  for (const [label, code] of [
    ['change-password.php', changePwdPhp],
    ['profile.php', profilePhp],
  ] as const) {
    assert.ok(code.includes('requireAdminUser($pdo, $lang)'), `${label} must enforce requireAdminUser`);
    assert.ok(code.includes('$pdo->beginTransaction()'), `${label} must use transaction`);
    assert.ok(
      code.includes('session_version = session_version + 1') || code.includes('session_version = :sv'),
      `${label} must rotate session_version`,
    );
    assert.ok(code.includes('setAdminSessionCookie('), `${label} must rotate HttpOnly session cookie`);
    assert.ok(code.includes('recordAdminLog('), `${label} must log to admin_logs`);
  }
  assert.ok(changePwdPhp.includes('password_verify($currentPassword'));
  assert.ok(changePwdPhp.includes('password_hash($newPassword, PASSWORD_DEFAULT)'));

  // Frontend gate enforces username+password with zero hardcoded password defaults and no USE_LIVE_API auth bypass
  assert.ok(authGateTsx.includes('data-testid="admin-login-username"'));
  assert.ok(authGateTsx.includes('data-testid="admin-login-password"'));
  assert.ok(authGateTsx.includes('data-testid="admin-profile-card"'));
  assert.ok(authGateTsx.includes('data-testid="admin-change-password-card"'));
  assert.ok(authGateTsx.includes("useState('')"), 'Password inputs must initialize empty');
  assert.ok(
    !adminDashTsx.includes('API_CONFIG.USE_LIVE_API && isAdminAuthRequired'),
    'AdminDashboard must never bypass AdminAuthGate when unauthenticated',
  );

  // MariaDB / MySQL 5.7+ compatibility: no REGEXP_REPLACE in db.php and isolated ensureAdminAuthColumns()
  assert.ok(dbPhp.includes('function ensureAdminAuthColumns('));
  assert.ok(!dbPhp.includes('REGEXP_REPLACE('), 'db.php must not use MySQL 8-only REGEXP_REPLACE');

  // Admin panel displays ONLY Android app download (zero GitHub/cPanel web upload ZIP links inside /admin)
  const pkgJson = JSON.parse(readRepoFile('package.json')) as { version: string };
  const releaseMetaTs = readRepoFile('src/config/releaseMeta.ts');
  assert.ok(!adminDashTsx.includes('renoarman-github.zip'), 'AdminDashboard must not show GitHub upload ZIP link');
  assert.ok(!adminDashTsx.includes('renoarman-web-release.zip'), 'AdminDashboard must not show cPanel web ZIP link');
  assert.ok(
    adminDashTsx.includes('ANDROID_ARCHIVE_FILENAME') &&
      releaseMetaTs.includes(`RELEASE_VERSION_NAME = '${pkgJson.version}'`),
    'AdminDashboard must keep synchronized Android app download link',
  );
});

test('vehicles and categories temporary disable toggles cascade cleanly across SQL queries, admin UI, and cart checkout guards', () => {
  const schema = readRepoFile('database/schema.sql');
  const dbPhp = readRepoFile('public/api/db.php');
  const vehTogglePhp = readRepoFile('public/api/admin/vehicles/toggle-active.php');
  const catTogglePhp = readRepoFile('public/api/admin/categories/toggle-active.php');
  const partsHelpersPhp = readRepoFile('public/api/parts/query_helpers.php');
  const catsListPhp = readRepoFile('public/api/categories/list.php');
  const adminPartsListPhp = readRepoFile('public/api/admin/parts/list.php');
  const adminPartsHelpersPhp = readRepoFile('public/api/admin/parts/helpers.php');
  const ordersCreatePhp = readRepoFile('public/api/orders/create.php');
  const adminVehiclesTsx = readRepoFile('src/components/admin/AdminVehiclesTab.tsx');
  const adminCategoriesTsx = readRepoFile('src/components/admin/AdminCategoriesTab.tsx');
  const adminDashTsx = readRepoFile('src/components/AdminDashboard.tsx');
  const cartDrawerTsx = readRepoFile('src/components/CartCheckoutDrawer.tsx');

  // Guarded schema & parent category hierarchy
  assert.match(schema, /parent_id\s+BIGINT UNSIGNED NULL DEFAULT NULL/i);
  assert.match(schema, /CONSTRAINT\s+fk_categories_parent\s+FOREIGN KEY/i);
  assert.ok(dbPhp.includes('fk_categories_parent'));

  // Toggle endpoints audit previous and new is_active inside atomic transactions
  for (const [label, code] of [
    ['vehicles/toggle-active.php', vehTogglePhp],
    ['categories/toggle-active.php', catTogglePhp],
  ] as const) {
    assert.ok(code.includes('recordAdminLog('), `${label} must record admin_logs audit entry`);
    assert.ok(code.includes('$previousActive'), `${label} must record previous is_active state`);
    assert.ok(code.includes('$nextActive'), `${label} must record new is_active state`);
    assert.doesNotMatch(code, /UPDATE\s+parts\s+SET\s+is_active/i, `${label} must NOT destructively mutate parts.is_active`);
  }

  // Cascading storefront SQL filters & checkout protection
  assert.ok(partsHelpersPhp.includes('c.is_active = 1'));
  assert.ok(partsHelpersPhp.includes('cp.is_active = 1'));
  assert.ok(partsHelpersPhp.includes('v.is_active = 1'));
  assert.ok(catsListPhp.includes('cp.is_active = 1'));
  assert.ok(adminPartsListPhp.includes('category_is_active'));
  assert.ok(adminPartsHelpersPhp.includes('hidden_via_category'));
  assert.ok(adminPartsHelpersPhp.includes('hidden_via_vehicle'));
  assert.ok(ordersCreatePhp.includes('c.is_active AS category_is_active'));
  assert.ok(ordersCreatePhp.includes('v.is_active AS vehicle_is_active'));

  // Frontend toggle switches, non-destructive admin part badges, and cart blocker
  assert.ok(adminVehiclesTsx.includes('admin-vehicle-toggle-'));
  assert.ok(adminCategoriesTsx.includes('admin-category-toggle-'));
  assert.ok(adminDashTsx.includes('part-hidden-via-category-'));
  assert.ok(adminDashTsx.includes('part-hidden-via-vehicle-'));
  assert.ok(cartDrawerTsx.includes('cart-unavailable-banner'));
  assert.ok(cartDrawerTsx.includes('evaluateCartAvailability'));
});

test('ultra-light live exchange-rate transport enforces ETag/304, Brotli/Gzip, Data-Saver pause, and zero catalog re-fetch', () => {
  const ratesServicePhp = readRepoFile('public/api/rates_service.php');
  const ratesPhp = readRepoFile('public/api/rates.php');
  const ratesSavePhp = readRepoFile('public/api/admin/rates/save.php');
  const htaccess = readRepoFile('public/.htaccess');
  const viteConfig = readRepoFile('vite.config.ts');
  const apiServiceTs = readRepoFile('src/services/apiService.ts');
  const appTsx = readRepoFile('src/App.tsx');
  const catalogSectionTsx = readRepoFile('src/components/CatalogSection.tsx');
  const adminCurrencyTsx = readRepoFile('src/components/admin/AdminCurrencyAndHistoryPanel.tsx');

  // Compact public payload + strong hash/version on backend
  assert.ok(ratesServicePhp.includes('function computeRatesVersionHash'));
  assert.ok(ratesServicePhp.includes('function buildCompactPublicRatesPayload'));
  assert.ok(ratesPhp.includes('buildCompactPublicRatesPayload'));
  assert.ok(ratesPhp.includes('ETag:'));
  assert.ok(ratesPhp.includes('HTTP_IF_NONE_MATCH'));
  assert.ok(ratesPhp.includes('304'));
  assert.ok(ratesPhp.includes('stale-while-revalidate='));
  assert.ok(ratesPhp.includes('Vary: Accept-Encoding'));
  assert.ok(ratesPhp.includes('gzencode('));
  assert.ok(ratesSavePhp.includes('Cache-Control: no-store'));

  // Compression + forced HTTPS preserved in .htaccess
  assert.ok(htaccess.includes('mod_brotli.c'));
  assert.ok(htaccess.includes('mod_deflate.c'));
  assert.ok(htaccess.includes('RewriteCond %{HTTPS} !=on'));

  // Dev preview middleware mirrors compact payload + ETag/304
  assert.ok(viteConfig.includes('stale-while-revalidate='));
  assert.ok(viteConfig.includes('if-none-match'));
  assert.ok(viteConfig.includes('res.statusCode = 304'));

  // Client timestamped + ETag localStorage cache & conditional 304 support
  assert.ok(apiServiceTs.includes('readCachedCurrencyRatesEnvelope'));
  assert.ok(apiServiceTs.includes('writeCachedCurrencyRatesEnvelope'));
  assert.ok(apiServiceTs.includes('If-None-Match'));
  assert.ok(apiServiceTs.includes('response.status === 304'));
  assert.ok(apiServiceTs.includes('parseCompactRatesResponse'));

  // Data-Saver & visibility-aware adaptive polling decoupled from catalog re-fetches
  assert.ok(appTsx.includes('readCachedCurrencyRatesEnvelope'));
  assert.ok(appTsx.includes('isDataSaverActive'));
  assert.ok(appTsx.includes('shouldAutoFetchRates'));
  assert.ok(appTsx.includes('computeNextPollDelayMs'));
  assert.ok(appTsx.includes('visibilitychange'));

  // Single manual refresh rate button in storefront switcher & /admin
  assert.ok(catalogSectionTsx.includes('data-testid="refresh-live-rates-btn"'));
  assert.ok(adminCurrencyTsx.includes('admin-refresh-live-rates-btn'));
});

