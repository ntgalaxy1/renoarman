<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Shared PHP 8+ MySQL PDO, Auth, Admin Guard, Validation & Mail Bootstrap
 *
 * Provides:
 * - Server-only environment loading outside the public web root
 * - Native PDO MySQL connection (ERRMODE_EXCEPTION, ATTR_EMULATE_PREPARES => false, utf8mb4)
 * - Strict CORS (explicit ALLOWED_ORIGIN only) & JSON security headers
 * - Dual JSON & form-encoded payload reader (POST / PUT / DELETE)
 * - HMAC-SHA256 stateless Bearer token issuance & verification with role claims
 * - Customer (`requireAuthenticatedUser`) and Admin (`requireAdminUser` 401/403) guards
 * - Trilingual (fa / tr / en) customer & admin input validation helpers
 * - Safe password reset email dispatcher with header-injection protection
 */

const RENOARMAN_ORDER_STATUSES = [
    'pending',
    'paid',
    'confirmed',
    'preparing',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
];

const RENOARMAN_SUPPLIER_STATUSES = [
    'pending',
    'reviewed',
    'approved',
    'rejected',
];

const RENOARMAN_PAYMENT_STATUSES = [
    'pending',
    'approved',
    'rejected',
];

function loadServerEnvFile(): void
{
    static $loaded = false;
    if ($loaded) {
        return;
    }
    $loaded = true;

    // Look strictly OUTSIDE public/ (two levels above public/api/db.php)
    // so database credentials, admin passcodes, and signing secrets are never web-accessible.
    $candidates = [
        dirname(__DIR__, 2) . '/.env',
        dirname(__DIR__, 2) . '/.env.cpanel',
    ];

    foreach ($candidates as $envPath) {
        if (!is_file($envPath) || !is_readable($envPath)) {
            continue;
        }
        $lines = @file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($lines)) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#') || !str_contains($trimmed, '=')) {
                continue;
            }
            [$rawKey, $rawVal] = explode('=', $trimmed, 2);
            $key = trim($rawKey);
            if (!preg_match('/^[A-Z0-9_]+$/', $key)) {
                continue;
            }
            // Never override variables already injected by cPanel / Apache SetEnv / secret store
            $existing = getenv($key);
            if ($existing !== false && $existing !== '') {
                continue;
            }
            $val = trim($rawVal);
            if (
                (str_starts_with($val, '"') && str_ends_with($val, '"')) ||
                (str_starts_with($val, "'") && str_ends_with($val, "'"))
            ) {
                $val = substr($val, 1, -1);
            }
            $_ENV[$key] = $val;
            $_SERVER[$key] = $val;
            @putenv($key . '=' . $val);
        }
        break;
    }
}

function getServerEnv(string $key, string $default = ''): string
{
    loadServerEnvFile();
    $val = getenv($key);
    if ($val !== false && $val !== '') {
        return (string) $val;
    }
    if (isset($_ENV[$key]) && $_ENV[$key] !== '') {
        return (string) $_ENV[$key];
    }
    if (isset($_SERVER[$key]) && $_SERVER[$key] !== '') {
        return (string) $_SERVER[$key];
    }
    return $default;
}

loadServerEnvFile();

if (!headers_sent()) {
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');

    $allowedOrigin = getServerEnv('ALLOWED_ORIGIN', '');
    $requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($allowedOrigin !== '' && $allowedOrigin !== '*' && $requestOrigin === $allowedOrigin) {
        header('Access-Control-Allow-Origin: ' . $allowedOrigin);
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function getDbConnection(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = getServerEnv('DB_HOST', 'localhost');
    $port = getServerEnv('DB_PORT', '3306');
    $dbName = getServerEnv('DB_NAME', 'renoarman_db');
    $dbUser = getServerEnv('DB_USER', 'renoarman_user');
    $dbPass = getServerEnv('DB_PASS', '');

    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $dbName);
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

/**
 * Idempotently ensures all Admin Panel MySQL tables & columns exist (utf8mb4).
 * Safe to call at the start of any /api/admin/* or /api/categories/* request.
 */
function ensureAdminSchema(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    $ddl = [
        "CREATE TABLE IF NOT EXISTS admin_users (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            email VARCHAR(191) NOT NULL,
            full_name VARCHAR(120) NOT NULL DEFAULT 'RENOARMAN Admin',
            password_hash VARCHAR(255) NOT NULL,
            password_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_admin_users_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS categories (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            slug VARCHAR(64) NOT NULL,
            name_fa VARCHAR(160) NOT NULL,
            name_tr VARCHAR(160) NOT NULL,
            name_en VARCHAR(160) NOT NULL,
            image_webp VARCHAR(255) DEFAULT NULL,
            accent_icon VARCHAR(40) NOT NULL DEFAULT 'engine',
            sort_order INT UNSIGNED NOT NULL DEFAULT 10,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_categories_slug (slug),
            KEY idx_categories_sort (is_active, sort_order, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS payments (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            order_id BIGINT UNSIGNED NOT NULL,
            user_id BIGINT UNSIGNED DEFAULT NULL,
            reference_code VARCHAR(64) NOT NULL,
            tracking_code VARCHAR(80) NOT NULL DEFAULT '',
            amount_toman BIGINT UNSIGNED NOT NULL DEFAULT 0,
            amount_usd DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            payment_method ENUM('online_gateway','card_to_card','cod') NOT NULL DEFAULT 'online_gateway',
            receipt_url VARCHAR(255) DEFAULT NULL,
            payer_name VARCHAR(120) NOT NULL DEFAULT '',
            payer_mobile VARCHAR(32) NOT NULL DEFAULT '',
            payer_email VARCHAR(191) NOT NULL DEFAULT '',
            status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
            verified_by VARCHAR(191) DEFAULT NULL,
            verified_at DATETIME DEFAULT NULL,
            notes VARCHAR(500) NOT NULL DEFAULT '',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_payments_reference (reference_code),
            KEY idx_payments_order (order_id),
            KEY idx_payments_status_created (status, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        "CREATE TABLE IF NOT EXISTS admin_logs (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            admin_email VARCHAR(191) NOT NULL,
            action VARCHAR(64) NOT NULL,
            entity_type VARCHAR(48) NOT NULL,
            entity_id VARCHAR(64) NOT NULL DEFAULT '',
            summary VARCHAR(500) NOT NULL,
            ip_address VARCHAR(64) NOT NULL DEFAULT '',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_admin_logs_created (created_at, id),
            KEY idx_admin_logs_entity (entity_type, entity_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];

    foreach ($ddl as $sql) {
        try {
            $pdo->exec($sql);
        } catch (Throwable $e) {
            error_log('[RENOARMAN ensureAdminSchema] ' . $e->getMessage());
        }
    }

    // Best-effort non-destructive column upgrades for pre-existing tables
    $alterStatements = [
        "ALTER TABLE users ADD COLUMN password_updated_at TIMESTAMP NULL DEFAULT NULL AFTER password_hash",
        "ALTER TABLE parts MODIFY COLUMN category VARCHAR(64) NOT NULL",
        "ALTER TABLE parts ADD COLUMN is_call_for_price TINYINT(1) NOT NULL DEFAULT 0 AFTER price_toman",
        "ALTER TABLE orders ADD COLUMN tracking_code VARCHAR(80) DEFAULT NULL AFTER payment_method",
        "ALTER TABLE orders MODIFY COLUMN status ENUM('pending','paid','confirmed','preparing','processing','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending'",
    ];
    foreach ($alterStatements as $alterSql) {
        try {
            $pdo->exec($alterSql);
        } catch (Throwable $e) {
            // Ignore duplicate column / already-migrated notices
        }
    }

    // Seed default 7 categories only when categories table is empty
    try {
        $catCount = (int) $pdo->query('SELECT COUNT(*) FROM categories')->fetchColumn();
        if ($catCount === 0) {
            $seedStmt = $pdo->prepare(
                'INSERT IGNORE INTO categories (slug, name_fa, name_tr, name_en, image_webp, accent_icon, sort_order, is_active)
                 VALUES (:slug, :fa, :tr, :en, :img, :icon, :sort, 1)'
            );
            $defaults = [
                ['filters', 'سیستم تهویه', 'Klima ve Filtreler', 'HVAC & Filters', '/assets/renault/cat_cooling.webp', 'filters', 1],
                ['transmission', 'گیربکس', 'Şanzıman', 'Gearbox', '/assets/renault/cat_gearbox.webp', 'clutch', 2],
                ['body', 'بدنه و کابین', 'Kaporta ve Kabin', 'Body & Cabin', '/assets/renault/cat_body.webp', 'radiator', 3],
                ['engine', 'موتوری', 'Motor Parçaları', 'Engine Parts', '/assets/renault/cat_engine.webp', 'timing', 4],
                ['ignition', 'برقی', 'Elektrik ve Ateşleme', 'Electrical', '/assets/renault/cat_electrical.webp', 'ignition', 5],
                ['suspension', 'جلوبندی', 'Ön Takım', 'Suspension', '/assets/renault/cat_suspension.webp', 'suspension', 6],
                ['brakes', 'سیستم ترمز', 'Fren Sistemi', 'Brake System', '/assets/renault/cat_brakes.webp', 'brakes', 7],
            ];
            foreach ($defaults as $row) {
                $seedStmt->execute([
                    ':slug' => $row[0],
                    ':fa' => $row[1],
                    ':tr' => $row[2],
                    ':en' => $row[3],
                    ':img' => $row[4],
                    ':icon' => $row[5],
                    ':sort' => $row[6],
                ]);
            }
        }
    } catch (Throwable $e) {
        error_log('[RENOARMAN seedCategories] ' . $e->getMessage());
    }
}

function recordAdminLog(
    PDO $pdo,
    string $adminEmail,
    string $action,
    string $entityType,
    string $entityId,
    string $summary
): void {
    try {
        $ip = normalizeTextInput($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ($_SERVER['REMOTE_ADDR'] ?? ''), 64);
        if (str_contains($ip, ',')) {
            $ip = trim(explode(',', $ip)[0]);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO admin_logs (admin_email, action, entity_type, entity_id, summary, ip_address)
             VALUES (:email, :action, :entity_type, :entity_id, :summary, :ip)'
        );
        $stmt->execute([
            ':email' => normalizeEmailInput($adminEmail) ?: 'admin@renoarman.com',
            ':action' => normalizeTextInput($action, 64),
            ':entity_type' => normalizeTextInput($entityType, 48),
            ':entity_id' => normalizeTextInput($entityId, 64),
            ':summary' => normalizeTextInput($summary, 500),
            ':ip' => $ip,
        ]);
    } catch (Throwable $e) {
        error_log('[RENOARMAN recordAdminLog] ' . $e->getMessage());
    }
}

function readJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Accepts JSON request bodies as well as form-encoded payloads ($_POST or raw
 * application/x-www-form-urlencoded for PUT/DELETE) and merges query fallback IDs safely.
 */
function readRequestPayload(): array
{
    $contentType = strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? ''));
    $raw = file_get_contents('php://input');

    if (is_string($raw) && trim($raw) !== '') {
        if (str_contains($contentType, 'application/json') || str_starts_with(ltrim($raw), '{')) {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        if (str_contains($contentType, 'application/x-www-form-urlencoded')) {
            $parsed = [];
            parse_str($raw, $parsed);
            if (is_array($parsed) && !empty($parsed)) {
                return $parsed;
            }
        }
    }

    if (!empty($_POST) && is_array($_POST)) {
        return $_POST;
    }

    return [];
}

function getActiveLang(array $input = []): string
{
    $lang = $input['lang'] ?? ($_GET['lang'] ?? 'fa');
    return in_array($lang, ['fa', 'tr', 'en'], true) ? $lang : 'fa';
}

function trMsg(string $lang, string $fa, string $tr, string $en): string
{
    if ($lang === 'fa') {
        return $fa;
    }
    if ($lang === 'tr') {
        return $tr;
    }
    return $en;
}

function sendJson(array $payload, int $statusCode = 200): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function normalizeDigitsToAscii(string $value): string
{
    $localized = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    $ascii     = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    return str_replace($localized, $ascii, $value);
}

function normalizeTextInput(mixed $raw, int $maxLength = 500): string
{
    if (!is_scalar($raw)) {
        return '';
    }
    $text = trim((string) $raw);
    $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', '', $text) ?? $text;
    if (function_exists('mb_substr')) {
        return mb_substr($text, 0, $maxLength, 'UTF-8');
    }
    return substr($text, 0, $maxLength);
}

function normalizeEmailInput(mixed $raw): string
{
    return strtolower(normalizeTextInput($raw, 191));
}

function normalizeMobileInput(mixed $raw): string
{
    $text = normalizeDigitsToAscii(normalizeTextInput($raw, 32));
    return preg_replace('/\s+/', ' ', $text) ?? $text;
}

/**
 * Parses a positive integer ID (> 0) from JSON/form/query input. Returns null if invalid.
 */
function parsePositiveIntId(mixed $raw): ?int
{
    if (is_int($raw)) {
        return $raw > 0 ? $raw : null;
    }
    if (!is_scalar($raw)) {
        return null;
    }
    $clean = trim(normalizeDigitsToAscii((string) $raw));
    if ($clean === '' || !preg_match('/^[1-9][0-9]*$/', $clean)) {
        return null;
    }
    $filtered = filter_var($clean, FILTER_VALIDATE_INT);
    if ($filtered === false || (int) $filtered <= 0) {
        return null;
    }
    return (int) $filtered;
}

/**
 * Parses safe page & limit parameters for paginated admin and customer list endpoints.
 *
 * @return array{page: int, per_page: int, offset: int}
 */
function parsePaginationParams(array $source, int $defaultLimit = 20, int $maxLimit = 50): array
{
    $pageRaw = filter_var($source['page'] ?? 1, FILTER_VALIDATE_INT);
    $page = ($pageRaw !== false && (int) $pageRaw >= 1) ? min(100000, (int) $pageRaw) : 1;

    $limitRaw = filter_var($source['limit'] ?? ($source['per_page'] ?? $defaultLimit), FILTER_VALIDATE_INT);
    $perPage = ($limitRaw !== false) ? max(1, min($maxLimit, (int) $limitRaw)) : $defaultLimit;

    return [
        'page' => $page,
        'per_page' => $perPage,
        'offset' => ($page - 1) * $perPage,
    ];
}

/**
 * Validates and sanitizes an optional WebP image path/URL.
 * Allows empty/null (returns null), safe relative `/...webp` paths without `..`,
 * or `https://...webp` URLs. Returns false if invalid or unsafe.
 */
function sanitizeWebpImagePath(mixed $raw): string|false|null
{
    if ($raw === null) {
        return null;
    }
    if (!is_scalar($raw)) {
        return false;
    }
    $path = trim((string) $raw);
    if ($path === '') {
        return null;
    }
    if (strlen($path) > 255 || str_contains($path, '..') || preg_match('/[\x00-\x1F\x7F\s"\'<>]/', $path)) {
        return false;
    }

    // Safe relative asset path (e.g., /assets/renault/prod_l90_disc.webp)
    if (str_starts_with($path, '/') && !str_starts_with($path, '//')) {
        if (!preg_match('/^\/[A-Za-z0-9_\/-]+\.webp$/i', $path)) {
            return false;
        }
        return $path;
    }

    // Safe HTTPS WebP URL
    if (filter_var($path, FILTER_VALIDATE_URL)) {
        $scheme = strtolower((string) parse_url($path, PHP_URL_SCHEME));
        $urlPath = (string) parse_url($path, PHP_URL_PATH);
        if ($scheme === 'https' && preg_match('/\.webp$/i', $urlPath)) {
            return $path;
        }
    }

    return false;
}

function validateFullNameField(string $fullName, string $lang): ?string
{
    $len = function_exists('mb_strlen') ? mb_strlen($fullName, 'UTF-8') : strlen($fullName);
    $words = preg_split('/\s+/u', $fullName, -1, PREG_SPLIT_NO_EMPTY);
    if ($len < 4 || $len > 120 || count($words ?: []) < 2) {
        return trMsg(
            $lang,
            'لطفاً اسم و فامیل کامل خود را (حداقل دو بخش و حداکثر ۱۲۰ کاراکتر) وارد کنید.',
            'Lütfen adınızı ve soyadınızı eksiksiz giriniz (en az iki kelime).',
            'Please enter your full first and last name (at least two words).'
        );
    }
    return null;
}

function validateMobileField(string $mobile, string $lang): ?string
{
    $compact = preg_replace('/[\s\-()]/', '', $mobile) ?? '';
    if (!preg_match('/^\+?[0-9]{10,15}$/', $compact)) {
        return trMsg(
            $lang,
            'شماره موبایل معتبر وارد کنید (مثال: +989123456789 یا 09123456789).',
            'Geçerli bir cep telefonu numarası giriniz (Örn: +905321234567).',
            'Enter a valid mobile number with country or area code (10–15 digits).'
        );
    }
    return null;
}

function validateAddressField(string $fullAddress, string $lang): ?string
{
    $len = function_exists('mb_strlen') ? mb_strlen($fullAddress, 'UTF-8') : strlen($fullAddress);
    if ($len < 12 || $len > 500) {
        return trMsg(
            $lang,
            'لطفاً آدرس کامل پستی (شهر، خیابان، پلاک و واحد) را حداقل در ۱۲ کاراکتر وارد کنید.',
            'Lütfen mahalle, cadde, bina/daire ve ilçe/il bilgilerini içeren tam adresinizi giriniz (en az 12 karakter).',
            'Please enter your complete street, building/unit, and city address (minimum 12 characters).'
        );
    }
    return null;
}

function validateEmailField(string $email, string $lang): ?string
{
    if ($email === '' || strlen($email) > 191 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return trMsg(
            $lang,
            'لطفاً یک آدرس ایمیل معتبر برای نام کاربری ورود وارد کنید.',
            'Lütfen giriş kullanıcı adınız için geçerli bir e-posta adresi giriniz.',
            'Please enter a valid email address to use as your login username.'
        );
    }
    return null;
}

function validatePasswordStrength(string $password, string $lang): ?string
{
    $len = strlen($password);
    if ($len < 8 || $len > 128 || !preg_match('/[A-Za-z]/', $password) || !preg_match('/[0-9]/', $password)) {
        return trMsg(
            $lang,
            'پسوورد باید حداقل ۸ کاراکتر و شامل حداقل یک حرف انگلیسی و یک عدد باشد.',
            'Şifre en az 8 karakter olmalı, en az bir harf ve bir rakam içermelidir.',
            'Password must be at least 8 characters and include at least one letter and one number.'
        );
    }
    return null;
}

/**
 * Formats a public user record without EVER exposing password_hash or internal secrets.
 */
function formatPublicUser(array $user): array
{
    $role = isset($user['role']) && $user['role'] === 'admin' ? 'admin' : 'customer';
    return [
        'id' => (string) $user['id'],
        'full_name' => (string) $user['full_name'],
        'mobile' => (string) $user['mobile'],
        'full_address' => (string) $user['full_address'],
        'email' => (string) $user['email'],
        'role' => $role,
        'created_at' => (string) ($user['created_at'] ?? gmdate('c')),
    ];
}

/**
 * Returns normalized lowercase emails listed in server-only ADMIN_EMAILS env variable.
 *
 * @return list<string>
 */
function getConfiguredAdminEmails(): array
{
    $raw = getServerEnv('ADMIN_EMAILS', '');
    if ($raw === '') {
        return [];
    }
    $parts = array_map(static fn (string $v): string => strtolower(trim($v)), explode(',', $raw));
    return array_values(array_filter($parts, static fn (string $v): bool => $v !== '' && filter_var($v, FILTER_VALIDATE_EMAIL) !== false));
}

function isEmailConfiguredAdmin(string $email): bool
{
    $normalized = strtolower(trim($email));
    if ($normalized === '') {
        return false;
    }
    return in_array($normalized, getConfiguredAdminEmails(), true);
}

function getSigningSecret(): string
{
    $envSecret = getServerEnv('APP_TOKEN_SECRET', '');
    if (strlen($envSecret) >= 32) {
        return $envSecret;
    }
    // Deterministic per-host runtime fallback if APP_TOKEN_SECRET is not yet set in cPanel
    return hash('sha256', __FILE__ . '|' . getServerEnv('DB_USER', 'renoarman') . '|' . php_uname('n'));
}

function issueAuthToken(int $userId, string $email, string $role = 'customer'): string
{
    $normalizedRole = $role === 'admin' ? 'admin' : 'customer';
    $payload = [
        'sub' => $userId,
        'email' => strtolower($email),
        'role' => $normalizedRole,
        'iat' => time(),
        'exp' => time() + ($normalizedRole === 'admin' ? 86400 : 86400 * 7),
    ];
    $b64 = rtrim(strtr(base64_encode((string) json_encode($payload)), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $b64, getSigningSecret());
    return $b64 . '.' . $sig;
}

function verifyAuthToken(): ?array
{
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (!preg_match('/^Bearer\s+([A-Za-z0-9\-_]+\.[a-f0-9]{64})$/i', trim($authHeader), $matches)) {
        return null;
    }

    [$b64, $sig] = explode('.', $matches[1], 2);
    $expected = hash_hmac('sha256', $b64, getSigningSecret());
    if (!hash_equals($expected, strtolower($sig))) {
        return null;
    }

    $json = base64_decode(strtr($b64, '-_', '+/'), true);
    if (!$json) {
        return null;
    }

    $data = json_decode($json, true);
    if (!is_array($data) || !array_key_exists('sub', $data) || empty($data['exp']) || (int) $data['exp'] < time()) {
        return null;
    }

    $sub = (int) $data['sub'];
    $role = (string) ($data['role'] ?? 'customer');
    // Allow sub === 0 strictly for server-signed passcode admin sessions
    if ($sub <= 0 && !($sub === 0 && $role === 'admin')) {
        return null;
    }

    return $data;
}

function requireAuthenticatedUser(PDO $pdo, string $lang): array
{
    $claims = verifyAuthToken();
    if (!$claims || (int) $claims['sub'] <= 0) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'نشست کاربری شما منقضی شده است. لطفاً دوباره وارد شوید.',
                'Oturumunuz sona erdi. Lütfen tekrar giriş yapın.',
                'Your session has expired. Please sign in again.'
            ),
        ], 401);
    }

    $stmt = $pdo->prepare(
        'SELECT id, full_name, mobile, full_address, email, role, created_at
         FROM users
         WHERE id = :id
         LIMIT 1'
    );
    $stmt->bindValue(':id', (int) $claims['sub'], PDO::PARAM_INT);
    $stmt->execute();
    $user = $stmt->fetch();

    if (!$user) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'حساب کاربری معتبر یافت نشد.',
                'Geçerli müşteri hesabı bulunamadı.',
                'Authenticated customer account not found.'
            ),
        ], 401);
    }

    return $user;
}

/**
 * Enforces strict admin authentication (HTTP 401) and authorization (HTTP 403)
 * on all `/api/admin/*` endpoints.
 *
 * Accepts either:
 * 1) A signed Bearer token for a DB user whose `users.role = 'admin'` OR whose email
 *    appears in server-side `ADMIN_EMAILS`.
 * 2) A signed admin-passcode Bearer token (`sub = 0`, `role = 'admin'`) when
 *    server-side `ADMIN_PASSCODE` is configured.
 */
function requireAdminUser(PDO $pdo, string $lang): array
{
    $claims = verifyAuthToken();
    if (!$claims) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'احراز هویت مدیر انجام نشده است. لطفاً وارد پنل مدیریت شوید.',
                'Yönetici kimlik doğrulaması gerekli. Lütfen yönetici paneline giriş yapın.',
                'Admin authentication required. Please sign in to the admin console.'
            ),
        ], 401);
    }

    $sub = (int) $claims['sub'];
    $claimRole = (string) ($claims['role'] ?? 'customer');
    $claimEmail = strtolower((string) ($claims['email'] ?? ''));

    ensureAdminSchema($pdo);

    // Passcode-authenticated server admin session (only valid if ADMIN_PASSCODE is active on server)
    if ($sub === 0 && $claimRole === 'admin') {
        if (getServerEnv('ADMIN_PASSCODE', '') === '') {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'نشست مدیریت معتبر نیست.',
                    'Yönetici oturumu geçersiz.',
                    'Admin session is no longer valid.'
                ),
            ], 401);
        }
        return [
            'id' => 0,
            'email' => $claimEmail !== '' ? $claimEmail : 'admin@renoarman.com',
            'full_name' => 'RENOARMAN Admin',
            'role' => 'admin',
            'source' => 'passcode',
        ];
    }

    // Check dedicated `admin_users` table first when claimRole === 'admin'
    if ($claimRole === 'admin' && $claimEmail !== '') {
        try {
            $adminStmt = $pdo->prepare(
                'SELECT id, email, full_name, password_updated_at, created_at
                 FROM admin_users
                 WHERE email = :email
                 LIMIT 1'
            );
            $adminStmt->bindValue(':email', $claimEmail, PDO::PARAM_STR);
            $adminStmt->execute();
            $adminRow = $adminStmt->fetch();
            if ($adminRow) {
                return [
                    'id' => (int) $adminRow['id'],
                    'email' => (string) $adminRow['email'],
                    'full_name' => (string) $adminRow['full_name'],
                    'role' => 'admin',
                    'source' => 'admin_users',
                    'password_updated_at' => (string) ($adminRow['password_updated_at'] ?? ''),
                ];
            }
        } catch (Throwable $e) {
            error_log('[RENOARMAN requireAdminUser admin_users] ' . $e->getMessage());
        }
    }

    $stmt = $pdo->prepare(
        'SELECT id, full_name, mobile, full_address, email, role, created_at
         FROM users
         WHERE id = :id
         LIMIT 1'
    );
    $stmt->bindValue(':id', $sub, PDO::PARAM_INT);
    $stmt->execute();
    $user = $stmt->fetch();

    if (!$user) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'حساب کاربری معتبر یافت نشد.',
                'Geçerli hesap bulunamadı.',
                'Authenticated user account not found.'
            ),
        ], 401);
    }

    $isAdmin = (($user['role'] ?? 'customer') === 'admin') || isEmailConfiguredAdmin((string) $user['email']);
    if (!$isAdmin) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'دسترسی غیرمجاز: این عملیات فقط برای مدیران سیستم مجاز است.',
                'Yetkisiz erişim: Bu işlem yalnızca sistem yöneticilerine açıktır.',
                'Forbidden: Administrator privileges are required for this endpoint.'
            ),
        ], 403);
    }

    $user['source'] = 'users';
    return $user;
}

function isPreviewMailMode(): bool
{
    $appEnv = strtolower(getServerEnv('APP_ENV', 'production'));
    $smtpMode = strtolower(getServerEnv('SMTP_MODE', ''));
    return $appEnv === 'development' || $appEnv === 'local' || $smtpMode === 'preview';
}

/**
 * Dispatches password reset token via server-configured SMTP_FROM / PHP mail()
 * while stripping CR/LF to prevent email header injection.
 */
function dispatchPasswordResetEmail(
    string $toEmail,
    string $fullName,
    string $rawToken,
    string $lang
): bool {
    $safeTo = str_replace(["\r", "\n"], '', $toEmail);
    $rawFrom = getServerEnv('SMTP_FROM', 'no-reply@renoarman.com');
    $safeFrom = str_replace(["\r", "\n"], '', $rawFrom);
    if (!filter_var($safeFrom, FILTER_VALIDATE_EMAIL)) {
        $safeFrom = 'no-reply@renoarman.com';
    }

    $subject = trMsg(
        $lang,
        'RENOARMAN - کد بازیابی رمز عبور',
        'RENOARMAN - Şifre Sıfırlama Kodu',
        'RENOARMAN - Password Reset Token'
    );

    $body = trMsg(
        $lang,
        "سلام {$fullName} عزیز،\n\nتوکن بازیابی رمز عبور حساب شما در رنوآرمان:\n{$rawToken}\n\nاین کد تا ۱۵ دقیقه معتبر است و فقط یک بار قابل استفاده می‌باشد.\n",
        "Merhaba {$fullName},\n\nRENOARMAN hesabınız için şifre sıfırlama kodunuz:\n{$rawToken}\n\nBu kod 15 dakika boyunca geçerlidir ve tek kullanımlıktır.\n",
        "Hello {$fullName},\n\nYour RENOARMAN password reset token is:\n{$rawToken}\n\nThis token expires in 15 minutes and can only be used once.\n"
    );

    $headers = implode("\r\n", [
        'From: RENOARMAN <' . $safeFrom . '>',
        'Reply-To: ' . $safeFrom,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
    ]);

    return @mail($safeTo, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, $headers);
}
