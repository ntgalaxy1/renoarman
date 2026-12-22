<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Shared PHP 8+ MySQL PDO, Auto-Initialization, Auth & Validation Bootstrap
 *
 * Provides:
 * - Server-only environment loading strictly outside the public web root
 * - Native PDO MySQL connection (ERRMODE_EXCEPTION, FETCH_ASSOC, EMULATE_PREPARES => false, utf8mb4)
 * - Automatic idempotent schema & index initialization (`AUTO_INIT_SCHEMA`) + non-destructive upgrades
 * - Safe empty-table-only initial seeding (`AUTO_SEED_ENABLED`) for vehicles, categories, and parts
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

    // Priority order: outside public_html first (/home/<user>/.env, addon domain parent, HOME),
    // then .htaccess-protected public_html/.env (blocked via <FilesMatch "^\.env.*"> Require all denied).
    $candidates = [
        dirname(__DIR__, 2) . '/.env',
        dirname(__DIR__, 2) . '/.env.cpanel',
        dirname(__DIR__, 3) . '/.env',
        dirname(__DIR__, 3) . '/.env.cpanel',
    ];
    $homeDir = $_SERVER['HOME'] ?? getenv('HOME');
    if (is_string($homeDir) && $homeDir !== '') {
        $candidates[] = rtrim($homeDir, '/\\') . '/.env';
        $candidates[] = rtrim($homeDir, '/\\') . '/.env.cpanel';
    }
    $candidates[] = dirname(__DIR__, 1) . '/.env';
    $candidates[] = dirname(__DIR__, 1) . '/.env.cpanel';
    $candidates = array_values(array_unique($candidates));

    foreach ($candidates as $envPath) {
        if (!@is_file($envPath) || !@is_readable($envPath)) {
            continue;
        }
        $lines = @file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($lines)) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim((string) preg_replace('/^\xEF\xBB\xBF/', '', (string) $line));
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

function getServerEnvBool(string $key, bool $default = true): bool
{
    $raw = strtolower(trim(getServerEnv($key, $default ? 'true' : 'false')));
    if ($raw === '') {
        return $default;
    }
    return in_array($raw, ['1', 'true', 'yes', 'on'], true);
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
        header('Access-Control-Allow-Credentials: true');
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-CSRF-Token');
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
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    if (defined('PDO::MYSQL_ATTR_INIT_COMMAND')) {
        $options[PDO::MYSQL_ATTR_INIT_COMMAND] = 'SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci';
    }
    try {
        $pdo = new PDO($dsn, $dbUser, $dbPass, $options);
    } catch (PDOException $e) {
        $altHost = $host === 'localhost' ? '127.0.0.1' : ($host === '127.0.0.1' ? 'localhost' : '');
        if ($altHost !== '' && ((int) $e->getCode() === 2002 || str_contains($e->getMessage(), '2002'))) {
            $altDsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $altHost, $port, $dbName);
            $pdo = new PDO($altDsn, $dbUser, $dbPass, $options);
        } else {
            throw $e;
        }
    }

    return $pdo;
}

/**
 * Executes a callback inside a PDO transaction with automatic commit/rollBack.
 * Safe for nested callers (reuses an already-active transaction).
 *
 * @template T
 * @param callable(PDO): T $callback
 * @return T
 */
function runInTransaction(PDO $pdo, callable $callback): mixed
{
    $startedHere = !$pdo->inTransaction();
    if ($startedHere) {
        $pdo->beginTransaction();
    }

    try {
        $result = $callback($pdo);
        if ($startedHere && $pdo->inTransaction()) {
            $pdo->commit();
        }
        return $result;
    } catch (Throwable $e) {
        if ($startedHere && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Checks whether a column exists on a MySQL table in the current database.
 */
function dbColumnExists(PDO $pdo, string $table, string $column): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :table_name
           AND COLUMN_NAME = :col_name'
    );
    $stmt->execute([
        ':table_name' => $table,
        ':col_name' => $column,
    ]);
    return (int) $stmt->fetchColumn() > 0;
}

/**
 * Checks whether an index or constraint name exists on a MySQL table.
 */
function dbConstraintOrIndexExists(PDO $pdo, string $table, string $name): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :table_name
           AND INDEX_NAME = :idx_name'
    );
    $stmt->execute([
        ':table_name' => $table,
        ':idx_name' => $name,
    ]);
    if ((int) $stmt->fetchColumn() > 0) {
        return true;
    }

    $fkStmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM information_schema.TABLE_CONSTRAINTS
         WHERE CONSTRAINT_SCHEMA = DATABASE()
           AND TABLE_NAME = :table_name
           AND CONSTRAINT_NAME = :fk_name'
    );
    $fkStmt->execute([
        ':table_name' => $table,
        ':fk_name' => $name,
    ]);
    return (int) $fkStmt->fetchColumn() > 0;
}

/**
 * Idempotently ensures all relational MySQL tables (vehicles, categories, parts,
 * users, admin_users, password_resets, orders, order_items, payments,
 * supplier_applications, admin_logs), foreign keys, and performance indexes exist.
 *
 * Controlled by server env flags:
 * - AUTO_INIT_SCHEMA (default true): runs CREATE TABLE IF NOT EXISTS & safe upgrades
 * - AUTO_SEED_ENABLED (default true): seeds starter rows ONLY when a table is empty
 */
function ensureDatabaseSchema(PDO $pdo): void
{
    static $initialized = false;
    if ($initialized) {
        return;
    }
    $initialized = true;

    if (!getServerEnvBool('AUTO_INIT_SCHEMA', true)) {
        return;
    }

    $ddl = [
        "CREATE TABLE IF NOT EXISTS users (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            full_name VARCHAR(120) NOT NULL,
            mobile VARCHAR(32) NOT NULL,
            full_address TEXT NOT NULL,
            email VARCHAR(191) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            password_updated_at TIMESTAMP NULL DEFAULT NULL,
            role ENUM('customer','admin') NOT NULL DEFAULT 'customer',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_users_email (email),
            KEY idx_users_mobile (mobile),
            KEY idx_users_role (role)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS admin_users (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            username VARCHAR(64) NOT NULL,
            email VARCHAR(191) NOT NULL,
            full_name VARCHAR(120) NOT NULL DEFAULT 'RENOARMAN Admin',
            password_hash VARCHAR(255) NOT NULL,
            session_version INT UNSIGNED NOT NULL DEFAULT 1,
            failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0,
            locked_until DATETIME NULL DEFAULT NULL,
            last_login_at TIMESTAMP NULL DEFAULT NULL,
            password_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_admin_users_username (username),
            UNIQUE KEY uniq_admin_users_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS vehicles (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            slug VARCHAR(100) NOT NULL,
            name_fa VARCHAR(160) NOT NULL,
            name_tr VARCHAR(160) NOT NULL,
            name_en VARCHAR(160) NOT NULL,
            short_name_fa VARCHAR(100) NOT NULL DEFAULT '',
            short_name_tr VARCHAR(100) NOT NULL DEFAULT '',
            short_name_en VARCHAR(100) NOT NULL DEFAULT '',
            year_range VARCHAR(40) NOT NULL DEFAULT '',
            engine_summary VARCHAR(160) NOT NULL DEFAULT '',
            image_path VARCHAR(255) DEFAULT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_vehicles_slug (slug),
            KEY idx_vehicles_active_sort (is_active, sort_order)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS categories (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            parent_id BIGINT UNSIGNED NULL DEFAULT NULL,
            slug VARCHAR(120) NOT NULL,
            name_fa VARCHAR(160) NOT NULL,
            name_tr VARCHAR(160) NOT NULL,
            name_en VARCHAR(160) NOT NULL,
            description_fa TEXT NULL,
            description_tr TEXT NULL,
            description_en TEXT NULL,
            image_path VARCHAR(255) DEFAULT NULL,
            accent_icon VARCHAR(40) NOT NULL DEFAULT 'timing',
            sort_order INT NOT NULL DEFAULT 0,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_categories_slug (slug),
            KEY idx_categories_parent_id (parent_id),
            KEY idx_categories_active_sort (is_active, sort_order),
            CONSTRAINT fk_categories_parent
              FOREIGN KEY (parent_id) REFERENCES categories (id)
              ON DELETE SET NULL ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS password_resets (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id BIGINT UNSIGNED NOT NULL,
            email VARCHAR(191) NOT NULL,
            token_hash CHAR(64) NOT NULL,
            expires_at DATETIME NOT NULL,
            used_at DATETIME DEFAULT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_password_resets_token_hash (token_hash),
            KEY idx_password_resets_email_expires (email, expires_at),
            KEY idx_password_resets_user_used (user_id, used_at),
            CONSTRAINT fk_password_resets_user
              FOREIGN KEY (user_id) REFERENCES users (id)
              ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS parts (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            vehicle_id BIGINT UNSIGNED NULL,
            category_id BIGINT UNSIGNED NOT NULL,
            slug VARCHAR(80) NOT NULL,
            oem_code VARCHAR(64) NOT NULL,
            cross_ref_codes VARCHAR(255) NOT NULL DEFAULT '',
            category VARCHAR(120) NOT NULL,
            renault_model VARCHAR(255) NOT NULL DEFAULT '',
            engine_codes VARCHAR(255) NOT NULL DEFAULT '',
            name_fa VARCHAR(220) NOT NULL,
            name_tr VARCHAR(220) NOT NULL,
            name_en VARCHAR(220) NOT NULL,
            description_fa TEXT NOT NULL,
            description_tr TEXT NOT NULL,
            description_en TEXT NOT NULL,
            origin_fa VARCHAR(160) NOT NULL DEFAULT '',
            origin_tr VARCHAR(160) NOT NULL DEFAULT '',
            origin_en VARCHAR(160) NOT NULL DEFAULT '',
            specs_json JSON NOT NULL,
            price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            price_toman BIGINT UNSIGNED DEFAULT NULL,
            price_try DECIMAL(14,2) DEFAULT NULL,
            is_call_for_price TINYINT(1) NOT NULL DEFAULT 0,
            stock_qty INT NOT NULL DEFAULT 0,
            featured_priority SMALLINT UNSIGNED NOT NULL DEFAULT 100,
            image_path VARCHAR(255) DEFAULT NULL,
            svg_diagram_type VARCHAR(32) NOT NULL DEFAULT 'timing',
            is_featured TINYINT(1) NOT NULL DEFAULT 0,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_parts_slug (slug),
            UNIQUE KEY uniq_parts_oem_code (oem_code),
            KEY idx_parts_vehicle_id (vehicle_id),
            KEY idx_parts_category_id (category_id),
            KEY idx_parts_oem_code (oem_code),
            KEY idx_parts_active_id (is_active, id),
            KEY idx_parts_active_featured (is_active, is_featured, featured_priority, created_at, id),
            KEY idx_parts_active_category (is_active, category, stock_qty, price),
            KEY idx_parts_renault_model (renault_model),
            CONSTRAINT fk_parts_vehicle
              FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
              ON DELETE SET NULL ON UPDATE CASCADE,
            CONSTRAINT fk_parts_category
              FOREIGN KEY (category_id) REFERENCES categories (id)
              ON DELETE RESTRICT ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS part_price_history (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            part_id BIGINT UNSIGNED NOT NULL,
            oem_code VARCHAR(64) NOT NULL DEFAULT '',
            old_price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            new_price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            old_price_toman BIGINT UNSIGNED DEFAULT NULL,
            new_price_toman BIGINT UNSIGNED DEFAULT NULL,
            old_price_try DECIMAL(14,2) DEFAULT NULL,
            new_price_try DECIMAL(14,2) DEFAULT NULL,
            old_call_for_price TINYINT(1) NOT NULL DEFAULT 0,
            new_call_for_price TINYINT(1) NOT NULL DEFAULT 0,
            currency_context VARCHAR(32) NOT NULL DEFAULT 'USD',
            changed_by VARCHAR(191) NOT NULL,
            change_reason VARCHAR(255) NOT NULL DEFAULT '',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_part_price_history_part_created (part_id, created_at),
            KEY idx_part_price_history_created (created_at, id),
            CONSTRAINT fk_part_price_history_part
              FOREIGN KEY (part_id) REFERENCES parts (id)
              ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS currency_settings (
            id TINYINT UNSIGNED NOT NULL DEFAULT 1,
            base_currency ENUM('USD','IRT','TRY') NOT NULL DEFAULT 'IRT',
            rate_mode ENUM('live','manual') NOT NULL DEFAULT 'live',
            usd_to_irt_rate DECIMAL(14,2) NOT NULL DEFAULT 298000.00,
            usd_to_try_rate DECIMAL(10,4) NOT NULL DEFAULT 38.0000,
            try_to_irt_rate DECIMAL(14,2) NOT NULL DEFAULT 7842.11,
            irt_to_irr_multiplier TINYINT UNSIGNED NOT NULL DEFAULT 10,
            margin_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
            cache_ttl_seconds SMALLINT UNSIGNED NOT NULL DEFAULT 60,
            live_source VARCHAR(64) NOT NULL DEFAULT 'live_feed',
            live_fetched_at DATETIME DEFAULT NULL,
            pricing_note_fa VARCHAR(255) NOT NULL DEFAULT 'قیمت‌ها به‌صورت لحظه‌ای از نرخ روز ارز (دلار و لیر) محاسبه شده و در فاکتور نهایی تثبیت می‌شوند.',
            pricing_note_tr VARCHAR(255) NOT NULL DEFAULT 'USD ve TRY fiyatları güncel canlı döviz kuru üzerinden anlık hesaplanır ve siparişte sabitlenir.',
            pricing_note_en VARCHAR(255) NOT NULL DEFAULT 'USD and TRY prices recalculate dynamically from live exchange rates and lock at checkout.',
            updated_by VARCHAR(191) NOT NULL DEFAULT 'system',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS orders (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            order_code VARCHAR(32) NOT NULL,
            user_id BIGINT UNSIGNED NOT NULL,
            customer_email VARCHAR(191) NOT NULL,
            customer_name VARCHAR(120) NOT NULL,
            customer_mobile VARCHAR(32) NOT NULL,
            delivery_address TEXT NOT NULL,
            delivery_method ENUM('standard','express') NOT NULL DEFAULT 'standard',
            payment_method ENUM('online','cod','bank_transfer') NOT NULL DEFAULT 'online',
            currency_code ENUM('IRT','IRR','USD','TRY') NOT NULL DEFAULT 'IRT',
            exchange_rate_irt DECIMAL(14,2) NOT NULL DEFAULT 298000.00,
            exchange_rate_try DECIMAL(10,4) NOT NULL DEFAULT 38.0000,
            exchange_rate_try_irt DECIMAL(14,2) NOT NULL DEFAULT 7842.11,
            rate_source VARCHAR(64) NOT NULL DEFAULT 'live_feed',
            tracking_code VARCHAR(80) DEFAULT NULL,
            subtotal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            shipping DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            total DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            subtotal_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
            shipping_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
            total_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
            total_irr BIGINT UNSIGNED NOT NULL DEFAULT 0,
            total_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            status ENUM('pending','paid','confirmed','preparing','processing','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_orders_code (order_code),
            KEY idx_orders_user_created (user_id, created_at),
            KEY idx_orders_status_created (status, created_at),
            KEY idx_orders_currency_created (currency_code, created_at),
            CONSTRAINT fk_orders_user
              FOREIGN KEY (user_id) REFERENCES users (id)
              ON DELETE RESTRICT ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS order_items (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            order_id BIGINT UNSIGNED NOT NULL,
            part_db_id BIGINT UNSIGNED DEFAULT NULL,
            part_id VARCHAR(80) NOT NULL,
            oem_code VARCHAR(64) NOT NULL,
            title_fa VARCHAR(220) NOT NULL,
            title_tr VARCHAR(220) NOT NULL,
            title_en VARCHAR(220) NOT NULL,
            unit_price DECIMAL(14,2) NOT NULL,
            line_total DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            unit_price_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
            unit_price_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            line_total_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
            line_total_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            quantity INT UNSIGNED NOT NULL DEFAULT 1,
            PRIMARY KEY (id),
            KEY idx_order_items_order (order_id),
            KEY idx_order_items_part_db (part_db_id),
            KEY idx_order_items_part (part_id),
            CONSTRAINT fk_order_items_order
              FOREIGN KEY (order_id) REFERENCES orders (id)
              ON DELETE CASCADE ON UPDATE CASCADE,
            CONSTRAINT fk_order_items_part_db
              FOREIGN KEY (part_db_id) REFERENCES parts (id)
              ON DELETE RESTRICT ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS payments (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            order_id BIGINT UNSIGNED NOT NULL,
            user_id BIGINT UNSIGNED DEFAULT NULL,
            reference_code VARCHAR(64) NOT NULL,
            tracking_code VARCHAR(80) NOT NULL DEFAULT '',
            currency_code ENUM('IRT','IRR','USD','TRY') NOT NULL DEFAULT 'IRT',
            amount_toman BIGINT UNSIGNED NOT NULL DEFAULT 0,
            amount_irr BIGINT UNSIGNED NOT NULL DEFAULT 0,
            amount_usd DECIMAL(14,2) NOT NULL DEFAULT 0.00,
            amount_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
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
            KEY idx_payments_status_created (status, created_at),
            CONSTRAINT fk_payments_order
              FOREIGN KEY (order_id) REFERENCES orders (id)
              ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS supplier_applications (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            reference_code VARCHAR(32) NOT NULL,
            company_name VARCHAR(160) NOT NULL,
            contact_person VARCHAR(120) NOT NULL,
            mobile VARCHAR(32) NOT NULL,
            email VARCHAR(191) NOT NULL,
            city VARCHAR(100) NOT NULL,
            part_categories VARCHAR(255) NOT NULL,
            notes TEXT NOT NULL,
            status ENUM('pending','reviewed','approved','rejected') NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_supplier_reference (reference_code),
            KEY idx_supplier_status_created (status, created_at, id),
            KEY idx_supplier_created_id (created_at, id)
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
            error_log('[RENOARMAN ensureDatabaseSchema DDL] ' . $e->getMessage());
        }
    }

    // Non-destructive upgrade migrations for pre-existing deployments
    try {
        if (!dbColumnExists($pdo, 'users', 'password_updated_at')) {
            $pdo->exec('ALTER TABLE users ADD COLUMN password_updated_at TIMESTAMP NULL DEFAULT NULL AFTER password_hash');
        }
        // Non-destructive admin_users upgrades for username, session_version, lockout & last_login_at
        ensureAdminAuthColumns($pdo);
        if (!dbColumnExists($pdo, 'orders', 'tracking_code')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN tracking_code VARCHAR(80) DEFAULT NULL AFTER payment_method');
        }
        $pdo->exec("ALTER TABLE orders MODIFY COLUMN status ENUM('pending','paid','confirmed','preparing','processing','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending'");

        // Ensure vehicles table columns and active/sort index exist on upgraded deployments
        if (!dbColumnExists($pdo, 'vehicles', 'year_range')) {
            $pdo->exec("ALTER TABLE vehicles ADD COLUMN year_range VARCHAR(40) NOT NULL DEFAULT '' AFTER short_name_en");
        }
        if (!dbColumnExists($pdo, 'vehicles', 'image_path')) {
            $pdo->exec('ALTER TABLE vehicles ADD COLUMN image_path VARCHAR(255) DEFAULT NULL AFTER engine_summary');
        }
        if (!dbColumnExists($pdo, 'vehicles', 'is_active')) {
            $pdo->exec('ALTER TABLE vehicles ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER sort_order');
        }
        if (!dbConstraintOrIndexExists($pdo, 'vehicles', 'idx_vehicles_active_sort')) {
            $pdo->exec('ALTER TABLE vehicles ADD KEY idx_vehicles_active_sort (is_active, sort_order)');
        }

        // Migrate legacy categories columns cleanly
        if (dbColumnExists($pdo, 'categories', 'image_webp') && !dbColumnExists($pdo, 'categories', 'image_path')) {
            $pdo->exec('ALTER TABLE categories CHANGE COLUMN image_webp image_path VARCHAR(255) DEFAULT NULL');
        }
        if (!dbColumnExists($pdo, 'categories', 'parent_id')) {
            $pdo->exec('ALTER TABLE categories ADD COLUMN parent_id BIGINT UNSIGNED NULL DEFAULT NULL AFTER id');
        }
        if (!dbColumnExists($pdo, 'categories', 'description_fa')) {
            $pdo->exec('ALTER TABLE categories ADD COLUMN description_fa TEXT NULL AFTER name_en');
        }
        if (!dbColumnExists($pdo, 'categories', 'description_tr')) {
            $pdo->exec('ALTER TABLE categories ADD COLUMN description_tr TEXT NULL AFTER description_fa');
        }
        if (!dbColumnExists($pdo, 'categories', 'description_en')) {
            $pdo->exec('ALTER TABLE categories ADD COLUMN description_en TEXT NULL AFTER description_tr');
        }
        if (!dbColumnExists($pdo, 'categories', 'is_active')) {
            $pdo->exec('ALTER TABLE categories ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER sort_order');
        }
        $pdo->exec('ALTER TABLE categories MODIFY COLUMN slug VARCHAR(120) NOT NULL');
        if (!dbConstraintOrIndexExists($pdo, 'categories', 'idx_categories_parent_id')) {
            $pdo->exec('ALTER TABLE categories ADD KEY idx_categories_parent_id (parent_id)');
        }
        if (!dbConstraintOrIndexExists($pdo, 'categories', 'idx_categories_active_sort')) {
            $pdo->exec('ALTER TABLE categories ADD KEY idx_categories_active_sort (is_active, sort_order)');
        }
        if (!dbConstraintOrIndexExists($pdo, 'categories', 'fk_categories_parent')) {
            try {
                $pdo->exec(
                    'ALTER TABLE categories
                     ADD CONSTRAINT fk_categories_parent
                     FOREIGN KEY (parent_id) REFERENCES categories (id)
                     ON DELETE SET NULL ON UPDATE CASCADE'
                );
            } catch (Throwable $fkErr) {
                error_log('[RENOARMAN ensureDatabaseSchema fk_categories_parent] ' . $fkErr->getMessage());
            }
        }

        // Migrate legacy parts columns cleanly
        if (dbColumnExists($pdo, 'parts', 'desc_fa') && !dbColumnExists($pdo, 'parts', 'description_fa')) {
            $pdo->exec('ALTER TABLE parts CHANGE COLUMN desc_fa description_fa TEXT NOT NULL');
        }
        if (dbColumnExists($pdo, 'parts', 'desc_tr') && !dbColumnExists($pdo, 'parts', 'description_tr')) {
            $pdo->exec('ALTER TABLE parts CHANGE COLUMN desc_tr description_tr TEXT NOT NULL');
        }
        if (dbColumnExists($pdo, 'parts', 'desc_en') && !dbColumnExists($pdo, 'parts', 'description_en')) {
            $pdo->exec('ALTER TABLE parts CHANGE COLUMN desc_en description_en TEXT NOT NULL');
        }
        if (dbColumnExists($pdo, 'parts', 'stock') && !dbColumnExists($pdo, 'parts', 'stock_qty')) {
            $pdo->exec('ALTER TABLE parts CHANGE COLUMN stock stock_qty INT NOT NULL DEFAULT 0');
        }
        if (dbColumnExists($pdo, 'parts', 'image_webp') && !dbColumnExists($pdo, 'parts', 'image_path')) {
            $pdo->exec('ALTER TABLE parts CHANGE COLUMN image_webp image_path VARCHAR(255) DEFAULT NULL');
        }
        if (!dbColumnExists($pdo, 'parts', 'price_try')) {
            $pdo->exec('ALTER TABLE parts ADD COLUMN price_try DECIMAL(14,2) DEFAULT NULL AFTER price_toman');
        }
        if (!dbColumnExists($pdo, 'parts', 'is_call_for_price')) {
            $pdo->exec('ALTER TABLE parts ADD COLUMN is_call_for_price TINYINT(1) NOT NULL DEFAULT 0 AFTER price_try');
        }
        if (!dbColumnExists($pdo, 'parts', 'is_featured')) {
            $pdo->exec('ALTER TABLE parts ADD COLUMN is_featured TINYINT(1) NOT NULL DEFAULT 0 AFTER svg_diagram_type');
        }
        if (!dbColumnExists($pdo, 'parts', 'vehicle_id')) {
            $pdo->exec('ALTER TABLE parts ADD COLUMN vehicle_id BIGINT UNSIGNED NULL AFTER id');
        }
        if (!dbColumnExists($pdo, 'parts', 'category_id')) {
            $pdo->exec('ALTER TABLE parts ADD COLUMN category_id BIGINT UNSIGNED NULL AFTER vehicle_id');
        }
        $pdo->exec('ALTER TABLE parts MODIFY COLUMN category VARCHAR(120) NOT NULL');
        $pdo->exec('ALTER TABLE parts MODIFY COLUMN price DECIMAL(14,2) NOT NULL DEFAULT 0.00');

        // Upgrade part_price_history for tri-currency audit trails
        if (!dbColumnExists($pdo, 'part_price_history', 'oem_code')) {
            $pdo->exec("ALTER TABLE part_price_history ADD COLUMN oem_code VARCHAR(64) NOT NULL DEFAULT '' AFTER part_id");
        }
        if (!dbColumnExists($pdo, 'part_price_history', 'old_price_try')) {
            $pdo->exec('ALTER TABLE part_price_history ADD COLUMN old_price_try DECIMAL(14,2) DEFAULT NULL AFTER new_price_toman');
        }
        if (!dbColumnExists($pdo, 'part_price_history', 'new_price_try')) {
            $pdo->exec('ALTER TABLE part_price_history ADD COLUMN new_price_try DECIMAL(14,2) DEFAULT NULL AFTER old_price_try');
        }
        if (!dbColumnExists($pdo, 'part_price_history', 'old_call_for_price')) {
            $pdo->exec('ALTER TABLE part_price_history ADD COLUMN old_call_for_price TINYINT(1) NOT NULL DEFAULT 0 AFTER new_price_try');
        }
        if (!dbColumnExists($pdo, 'part_price_history', 'new_call_for_price')) {
            $pdo->exec('ALTER TABLE part_price_history ADD COLUMN new_call_for_price TINYINT(1) NOT NULL DEFAULT 0 AFTER old_call_for_price');
        }
        if (!dbColumnExists($pdo, 'part_price_history', 'currency_context')) {
            $pdo->exec("ALTER TABLE part_price_history ADD COLUMN currency_context VARCHAR(32) NOT NULL DEFAULT 'USD' AFTER new_call_for_price");
        } else {
            $pdo->exec("ALTER TABLE part_price_history MODIFY COLUMN currency_context VARCHAR(32) NOT NULL DEFAULT 'USD'");
        }

        // Upgrade orders, order_items, and payments for full tri-currency (IRT / IRR / USD / TRY) persistence
        if (!dbColumnExists($pdo, 'orders', 'currency_code')) {
            $pdo->exec("ALTER TABLE orders ADD COLUMN currency_code ENUM('IRT','IRR','USD','TRY') NOT NULL DEFAULT 'IRT' AFTER payment_method");
        }
        if (!dbColumnExists($pdo, 'orders', 'exchange_rate_irt')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN exchange_rate_irt DECIMAL(14,2) NOT NULL DEFAULT 298000.00 AFTER currency_code');
        }
        if (!dbColumnExists($pdo, 'orders', 'exchange_rate_try')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN exchange_rate_try DECIMAL(10,4) NOT NULL DEFAULT 38.0000 AFTER exchange_rate_irt');
        }
        if (!dbColumnExists($pdo, 'orders', 'exchange_rate_try_irt')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN exchange_rate_try_irt DECIMAL(14,2) NOT NULL DEFAULT 7842.11 AFTER exchange_rate_try');
        }
        if (!dbColumnExists($pdo, 'orders', 'rate_source')) {
            $pdo->exec("ALTER TABLE orders ADD COLUMN rate_source VARCHAR(64) NOT NULL DEFAULT 'live_feed' AFTER exchange_rate_try_irt");
        }
        if (!dbColumnExists($pdo, 'orders', 'subtotal_irt')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN subtotal_irt BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER total');
        }
        if (!dbColumnExists($pdo, 'orders', 'shipping_irt')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN shipping_irt BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER subtotal_irt');
        }
        if (!dbColumnExists($pdo, 'orders', 'total_irt')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN total_irt BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER shipping_irt');
        }
        if (!dbColumnExists($pdo, 'orders', 'total_irr')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN total_irr BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER total_irt');
        }
        if (!dbColumnExists($pdo, 'orders', 'total_try')) {
            $pdo->exec('ALTER TABLE orders ADD COLUMN total_try DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER total_irr');
        }
        if (!dbConstraintOrIndexExists($pdo, 'orders', 'idx_orders_currency_created')) {
            $pdo->exec('ALTER TABLE orders ADD KEY idx_orders_currency_created (currency_code, created_at)');
        }

        if (!dbColumnExists($pdo, 'order_items', 'unit_price_irt')) {
            $pdo->exec('ALTER TABLE order_items ADD COLUMN unit_price_irt BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER line_total');
        }
        if (!dbColumnExists($pdo, 'order_items', 'unit_price_try')) {
            $pdo->exec('ALTER TABLE order_items ADD COLUMN unit_price_try DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER unit_price_irt');
        }
        if (!dbColumnExists($pdo, 'order_items', 'line_total_irt')) {
            $pdo->exec('ALTER TABLE order_items ADD COLUMN line_total_irt BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER unit_price_try');
        }
        if (!dbColumnExists($pdo, 'order_items', 'line_total_try')) {
            $pdo->exec('ALTER TABLE order_items ADD COLUMN line_total_try DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER line_total_irt');
        }

        if (!dbColumnExists($pdo, 'payments', 'currency_code')) {
            $pdo->exec("ALTER TABLE payments ADD COLUMN currency_code ENUM('IRT','IRR','USD','TRY') NOT NULL DEFAULT 'IRT' AFTER tracking_code");
        }
        if (!dbColumnExists($pdo, 'payments', 'amount_irr')) {
            $pdo->exec('ALTER TABLE payments ADD COLUMN amount_irr BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER amount_toman');
        }
        if (!dbColumnExists($pdo, 'payments', 'amount_try')) {
            $pdo->exec('ALTER TABLE payments ADD COLUMN amount_try DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER amount_usd');
        }

        // Upgrade currency_settings for live exchange-rate engine
        if (!dbColumnExists($pdo, 'currency_settings', 'rate_mode')) {
            $pdo->exec("ALTER TABLE currency_settings ADD COLUMN rate_mode ENUM('live','manual') NOT NULL DEFAULT 'live' AFTER base_currency");
        }
        if (!dbColumnExists($pdo, 'currency_settings', 'try_to_irt_rate')) {
            $pdo->exec('ALTER TABLE currency_settings ADD COLUMN try_to_irt_rate DECIMAL(14,2) NOT NULL DEFAULT 7842.11 AFTER usd_to_try_rate');
        }
        if (!dbColumnExists($pdo, 'currency_settings', 'margin_percent')) {
            $pdo->exec('ALTER TABLE currency_settings ADD COLUMN margin_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00 AFTER irt_to_irr_multiplier');
        }
        if (!dbColumnExists($pdo, 'currency_settings', 'cache_ttl_seconds')) {
            $pdo->exec('ALTER TABLE currency_settings ADD COLUMN cache_ttl_seconds SMALLINT UNSIGNED NOT NULL DEFAULT 60 AFTER margin_percent');
        }
        if (!dbColumnExists($pdo, 'currency_settings', 'live_source')) {
            $pdo->exec("ALTER TABLE currency_settings ADD COLUMN live_source VARCHAR(64) NOT NULL DEFAULT 'live_feed' AFTER cache_ttl_seconds");
        }
        if (!dbColumnExists($pdo, 'currency_settings', 'live_fetched_at')) {
            $pdo->exec('ALTER TABLE currency_settings ADD COLUMN live_fetched_at DATETIME DEFAULT NULL AFTER live_source');
        }

        // Ensure default singleton currency_settings row exists
        $pdo->exec(
            "INSERT IGNORE INTO currency_settings (
                id, base_currency, rate_mode, usd_to_irt_rate, usd_to_try_rate, try_to_irt_rate,
                irt_to_irr_multiplier, margin_percent, cache_ttl_seconds, live_source,
                pricing_note_fa, pricing_note_tr, pricing_note_en, updated_by
             ) VALUES (
                1, 'IRT', 'live', 298000.00, 38.0000, 7842.11, 10, 0.00, 60, 'live_feed',
                'قیمت‌ها به‌صورت لحظه‌ای از نرخ روز ارز (دلار و لیر) محاسبه شده و در فاکتور نهایی تثبیت می‌شوند.',
                'USD ve TRY fiyatları güncel canlı döviz kuru üzerinden anlık hesaplanır ve siparişte sabitlenir.',
                'USD and TRY prices recalculate dynamically from live exchange rates and lock at checkout.',
                'system'
             )"
        );
    } catch (Throwable $e) {
        error_log('[RENOARMAN ensureDatabaseSchema migrate] ' . $e->getMessage());
    }

    // Seed empty tables only when AUTO_SEED_ENABLED is true (never overwrites existing data)
    if (getServerEnvBool('AUTO_SEED_ENABLED', true)) {
        seedInitialCatalogIfEmpty($pdo);
    }

    // Backfill relational foreign keys & ensure indexes exist on upgraded databases
    try {
        $pdo->exec(
            "UPDATE parts p
             INNER JOIN categories c ON c.slug = p.category
             SET p.category_id = c.id
             WHERE p.category_id IS NULL OR p.category_id = 0"
        );
        $pdo->exec(
            "UPDATE parts p
             INNER JOIN vehicles v ON v.slug = SUBSTRING_INDEX(p.renault_model, ',', 1)
             SET p.vehicle_id = v.id
             WHERE p.vehicle_id IS NULL AND p.renault_model <> ''"
        );

        // Ensure fallback category_id if any legacy orphan exists
        $orphanCount = (int) $pdo->query('SELECT COUNT(*) FROM parts WHERE category_id IS NULL OR category_id = 0')->fetchColumn();
        if ($orphanCount > 0) {
            $firstCatId = (int) $pdo->query('SELECT id FROM categories ORDER BY sort_order ASC, id ASC LIMIT 1')->fetchColumn();
            if ($firstCatId > 0) {
                $fixStmt = $pdo->prepare('UPDATE parts SET category_id = :cid WHERE category_id IS NULL OR category_id = 0');
                $fixStmt->bindValue(':cid', $firstCatId, PDO::PARAM_INT);
                $fixStmt->execute();
            }
        }

        if (!dbConstraintOrIndexExists($pdo, 'parts', 'idx_parts_vehicle_id')) {
            $pdo->exec('ALTER TABLE parts ADD KEY idx_parts_vehicle_id (vehicle_id)');
        }
        if (!dbConstraintOrIndexExists($pdo, 'parts', 'idx_parts_category_id')) {
            $pdo->exec('ALTER TABLE parts ADD KEY idx_parts_category_id (category_id)');
        }
        if (!dbConstraintOrIndexExists($pdo, 'parts', 'idx_parts_oem_code')) {
            $pdo->exec('ALTER TABLE parts ADD KEY idx_parts_oem_code (oem_code)');
        }
        if (!dbConstraintOrIndexExists($pdo, 'parts', 'idx_parts_active_id')) {
            $pdo->exec('ALTER TABLE parts ADD KEY idx_parts_active_id (is_active, id)');
        }
        if (!dbConstraintOrIndexExists($pdo, 'parts', 'fk_parts_vehicle')) {
            $pdo->exec('ALTER TABLE parts ADD CONSTRAINT fk_parts_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE SET NULL ON UPDATE CASCADE');
        }
        if (!dbConstraintOrIndexExists($pdo, 'parts', 'fk_parts_category')) {
            $pdo->exec('ALTER TABLE parts MODIFY COLUMN category_id BIGINT UNSIGNED NOT NULL');
            $pdo->exec('ALTER TABLE parts ADD CONSTRAINT fk_parts_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT ON UPDATE CASCADE');
        }
    } catch (Throwable $e) {
        error_log('[RENOARMAN ensureDatabaseSchema fk] ' . $e->getMessage());
    }
}

/**
 * Seeds vehicles, categories, and starter parts ONLY when each respective table
 * is completely empty so live admin edits and deletions are never overwritten.
 */
function seedInitialCatalogIfEmpty(PDO $pdo): void
{
    try {
        runInTransaction($pdo, static function (PDO $tx): void {
            $vehicleCount = (int) $tx->query('SELECT COUNT(*) FROM vehicles')->fetchColumn();
            if ($vehicleCount === 0) {
                $vStmt = $tx->prepare(
                'INSERT IGNORE INTO vehicles (
                    slug, name_fa, name_tr, name_en, short_name_fa, short_name_tr, short_name_en,
                    year_range, engine_summary, image_path, sort_order, is_active
                 ) VALUES (
                    :slug, :name_fa, :name_tr, :name_en, :short_fa, :short_tr, :short_en,
                    :years, :engine, :img, :sort, 1
                 )'
            );
            $vehicles = [
                ['l90', 'لوازم یدکی رنو ال 90', 'Renault L90 Yedek Parça', 'Renault L90 Spare Parts', 'رنو ال 90', 'Renault L90', 'Renault L90', '2007–2024', 'K4M 1.6 16V · JH3 / DP2', '/assets/renault/car_renault_l90.webp', 1],
                ['sandero', 'لوازم یدکی رنو ساندرو', 'Renault Sandero Yedek Parça', 'Renault Sandero Spare Parts', 'رنو ساندرو', 'Renault Sandero', 'Renault Sandero', '2015–2025', 'K4M 1.6 16V · H4M · DP2', '/assets/renault/car_renault_sandero.webp', 2],
                ['megane', 'لوازم یدکی رنو مگان', 'Renault Megane Yedek Parça', 'Renault Megane Spare Parts', 'رنو مگان', 'Renault Megane', 'Renault Megane', '2006–2025', 'K4M 1.6 · F4R 2.0 16V', '/assets/renault/car_renault_megane.webp', 3],
                ['stepway', 'لوازم یدکی رنو استپوی', 'Renault Sandero Stepway Yedek Parça', 'Renault Stepway Spare Parts', 'رنو استپوی', 'Renault Stepway', 'Renault Stepway', '2016–2025', 'K4M 1.6 16V · AL4 / JH3', '/assets/renault/car_renault_stepway.webp', 4],
                ['talisman', 'لوازم یدکی رنو تالیسمان', 'Renault Talisman Yedek Parça', 'Renault Talisman Spare Parts', 'رنو تالیسمان', 'Renault Talisman', 'Renault Talisman', '2016–2024', 'M5Mt 1.6 TCe · 7DCT300', '/assets/renault/car_renault_talisman.webp', 5],
                ['duster', 'لوازم یدکی رنو داستر', 'Renault Duster Yedek Parça', 'Renault Duster Spare Parts', 'رنو داستر', 'Renault Duster', 'Renault Duster', '2012–2025', 'F4R 2.0 4WD · K4M 1.6', '/assets/renault/car_renault_duster.webp', 6],
                ['koleos', 'لوازم یدکی رنو کولئوس', 'Renault Koleos Yedek Parça', 'Renault Koleos Spare Parts', 'رنو کولئوس', 'Renault Koleos', 'Renault Koleos', '2014–2025', '2TR 2.5L 16V · X-Tronic', '/assets/renault/car_renault_koleos.webp', 7],
                ['symbol', 'لوازم یدکی رنو سیمبل', 'Renault Symbol Yedek Parça', 'Renault Symbol Spare Parts', 'رنو سیمبل', 'Renault Symbol', 'Renault Symbol', '2013–2024', 'K4M 1.6 16V · 1.5 dCi', '/assets/renault/car_renault_symbol.webp', 8],
                ['fluence', 'لوازم یدکی رنو فلوئنس', 'Renault Fluence Yedek Parça', 'Renault Fluence Spare Parts', 'رنو فلوئنس', 'Renault Fluence', 'Renault Fluence', '2010–2022', 'M4R 2.0 16V · CVT / MT', '/assets/renault/car_renault_fluence.webp', 9],
                ['safrane', 'لوازم یدکی رنو سفران', 'Renault Safrane Yedek Parça', 'Renault Safrane Spare Parts', 'رنو سفران', 'Renault Safrane', 'Renault Safrane', '2009–2018', '2ZV 2.5 V6 · M4R 2.0', '/assets/renault/car_renault_safrane.webp', 10],
                ['scala', 'لوازم یدکی رنو اسکالا', 'Renault Scala Yedek Parça', 'Renault Scala Spare Parts', 'رنو اسکالا', 'Renault Scala', 'Renault Scala', '2013–2019', 'M4R 2.0 16V · K4M 1.6', '/assets/renault/car_renault_scala.webp', 11],
                ['captur', 'لوازم یدکی رنو کپچر', 'Renault Captur Yedek Parça', 'Renault Captur Spare Parts', 'رنو کپچر', 'Renault Captur', 'Renault Captur', '2015–2025', 'H5Ft 1.2 TCe · DC4 EDC', '/assets/renault/car_renault_captur.webp', 12],
            ];
            foreach ($vehicles as $row) {
                $vStmt->execute([
                    ':slug' => $row[0],
                    ':name_fa' => $row[1],
                    ':name_tr' => $row[2],
                    ':name_en' => $row[3],
                    ':short_fa' => $row[4],
                    ':short_tr' => $row[5],
                    ':short_en' => $row[6],
                    ':years' => $row[7],
                    ':engine' => $row[8],
                    ':img' => $row[9],
                    ':sort' => $row[10],
                ]);
            }
        }

        $catCount = (int) $tx->query('SELECT COUNT(*) FROM categories')->fetchColumn();
        if ($catCount === 0) {
            $cStmt = $tx->prepare(
                'INSERT IGNORE INTO categories (
                    slug, name_fa, name_tr, name_en, description_fa, description_tr, description_en,
                    image_path, accent_icon, sort_order, is_active
                 ) VALUES (
                    :slug, :fa, :tr, :en, :dfa, :dtr, :den, :img, :icon, :sort, 1
                 )'
            );
            $defaults = [
                ['filters', 'سیستم تهویه', 'Klima ve Filtreler', 'HVAC & Filters', 'فیلتر روغن، فیلتر هوا، فیلتر کابین و قطعات تهویه مطبوع اصلی رنو', 'Orijinal Renault yağ, hava, polen filtreleri ve klima parçaları', 'Genuine Renault oil, air, cabin filters and climate control components', '/assets/renault/cat_cooling.webp', 'filters', 1],
                ['transmission', 'گیربکس', 'Şanzıman', 'Gearbox', 'کیت کلاچ، گیربکس اتوماتیک EDC، بلبرینگ و قطعات انتقال قدرت', 'EDC çift kavrama seti, baskı balata ve şanzıman aktarma parçaları', 'EDC dual-clutch packs, clutch kits, actuators and drivetrain components', '/assets/renault/cat_gearbox.webp', 'clutch', 2],
                ['body', 'بدنه و کابین', 'Kaporta ve Kabin', 'Body & Cabin', 'چراغ جلو، آینه بغل، سپر، جلوپنجره و تزئینات بدنه اصلی رنو', 'Orijinal far, yan ayna, tampon ve kaporta trim parçaları', 'Headlamps, power mirrors, bumpers and exterior cabin trims', '/assets/renault/cat_body.webp', 'radiator', 3],
                ['engine', 'موتوری', 'Motor Parçaları', 'Engine Parts', 'کیت تسمه تایم، واترپمپ، واشر سرسیلندر و قطعات داخلی موتور K4M و F4R', 'Triger seti, devirdaim, conta ve K4M/F4R motor mekanik parçaları', 'Timing belt kits, water pumps, gaskets and core Renault engine components', '/assets/renault/cat_engine.webp', 'timing', 4],
                ['ignition', 'برقی', 'Elektrik ve Ateşleme', 'Electrical', 'شمع ایریدیوم، کوئل، سنسورها، دینام و قطعات الکترونیکی خودروهای رنو', 'İridyum buji, ateşleme bobini, sensörler ve elektrik aksamı', 'Laser iridium spark plugs, ignition coils, sensors and alternators', '/assets/renault/cat_electrical.webp', 'ignition', 5],
                ['suspension', 'جلوبندی', 'Ön Takım', 'Suspension', 'کمک‌فنر، طبق، سیبک، میل موجگیر و قطعات سیستم تعلیق و فرمان', 'Gazlı amortisör, salıncak, rotil ve süspansiyon ön takım parçaları', 'Gas shock absorbers, control arms, ball joints and steering linkage', '/assets/renault/cat_suspension.webp', 'suspension', 6],
                ['brakes', 'سیستم ترمز', 'Fren Sistemi', 'Brake System', 'دیسک ترمز، لنت جلو و عقب، بوستر و قطعات ایمنی ترمز اصلی رنو', 'Havalandırmalı fren diski, ön/arka balata ve fren hidrolik parçaları', 'Ventilated brake rotors, ceramic brake pads and hydraulic safety parts', '/assets/renault/cat_brakes.webp', 'brakes', 7],
            ];
            foreach ($defaults as $row) {
                $cStmt->execute([
                    ':slug' => $row[0],
                    ':fa' => $row[1],
                    ':tr' => $row[2],
                    ':en' => $row[3],
                    ':dfa' => $row[4],
                    ':dtr' => $row[5],
                    ':den' => $row[6],
                    ':img' => $row[7],
                    ':icon' => $row[8],
                    ':sort' => $row[9],
                ]);
            }
        }

        $partCount = (int) $tx->query('SELECT COUNT(*) FROM parts')->fetchColumn();
        if ($partCount === 0) {
            $vMap = [];
            foreach ($tx->query('SELECT id, slug FROM vehicles')->fetchAll() as $vRow) {
                $vMap[(string) $vRow['slug']] = (int) $vRow['id'];
            }
            $cMap = [];
            foreach ($tx->query('SELECT id, slug FROM categories')->fetchAll() as $cRow) {
                $cMap[(string) $cRow['slug']] = (int) $cRow['id'];
            }
            $fallbackCatId = !empty($cMap) ? (int) reset($cMap) : 0;

            if ($fallbackCatId > 0) {
                $pStmt = $tx->prepare(
                    'INSERT IGNORE INTO parts (
                        vehicle_id, category_id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                        name_fa, name_tr, name_en, description_fa, description_tr, description_en,
                        origin_fa, origin_tr, origin_en, specs_json, price, price_toman, price_try,
                        is_call_for_price, stock_qty, featured_priority, image_path, svg_diagram_type, is_featured, is_active
                     ) VALUES (
                        :vehicle_id, :category_id, :slug, :oem_code, :xref, :category, :models, :engines,
                        :name_fa, :name_tr, :name_en, :desc_fa, :desc_tr, :desc_en,
                        :origin_fa, :origin_tr, :origin_en, :specs_json, :price, :price_toman, :price_try,
                        0, :stock_qty, :priority, :image_path, :diagram, 1, 1
                     )'
                );

                $starterParts = [
                    ['megane', 'ignition', 'ren-8200568671', '8200568671', '7700875000,2244800Q0A,224018760R', 'megane,l90,sandero,stepway,symbol,duster,fluence,scala', 'K4M 1.6 16V,F4R 2.0 16V,M4R 2.0 16V', 'شمع رنو مگان', 'Renault Megane Orijinal İridyum Ateşleme Bujisi', 'Genuine Renault Megane Laser Iridium Spark Plug', 'شمع ایریدیوم سوزنی و کوئل جرقه‌زنی دقیق فابریک موتور K4M و F4R رنو مگان، ال ۹۰، ساندرو، استپوی و سیمبل.', 'Yüksek ısıya dayanıklı orijinal lazer iridyum Renault Megane ateşleme bujisi.', 'High-output laser iridium spark plug engineered for Renault Megane, L90, Sandero, Stepway, and Symbol engines.', 'اصلی فرانسه (Renault / NGK OEM)', 'Orijinal Fransa (Mais / NGK)', 'Made in France (Renault / NGK OEM)', '[{"label":{"fa":"فاصله دهانه شمع","tr":"Buji Tırnak Aralığı","en":"Electrode Gap"},"value":"0.9 mm Iridium-Platinum"}]', '18.00', 1170000, '621.00', 38, 190, '/assets/renault/prod_megane_sparkplug.webp', 'ignition'],
                    ['megane', 'body', 'ren-963010191r', '963010191R', '963020183R,7701477251', 'megane,fluence,scala,symbol,safrane', 'K4M 1.6 16V,F4R 2.0 16V', 'آینه بغل مگان', 'Renault Megane Elektrikli Isıtmalı Yan Ayna Komple', 'Renault Megane Heated Power Side Wing Mirror Assembly', 'آینه بغل کامل برقی رنو مگان، فلوئنس و اسکالا با گرم‌کن شیشه ضدبخار و سنسور دمای محیط.', 'Elektrikli ayarlanabilir, ısıtmalı camlı orijinal Renault Megane komple yan ayna.', 'Complete electric side mirror assembly for Renault Megane, Fluence, and Scala featuring heated glass.', 'اصلی فرانسه / ترکیه (Renault Mais)', 'Orijinal Mais Üretimi', 'Renault Mais OEM Genuine', '[{"label":{"fa":"مکانیزم تنظیم","tr":"Ayar Mekanizması","en":"Adjustment"},"value":"Electric Motor + Heated Glass"}]', '68.00', 4420000, '2346.00', 16, 180, '/assets/renault/prod_megane_mirror.webp', 'alternator'],
                    ['sandero', 'filters', 'ren-152089599r', '152089599R', '8200768913,165467674R', 'sandero,stepway,l90,symbol,megane,duster,captur,koleos', 'K4M 1.6 16V,H4M 1.6 SCe', 'فیلتر روغن ساندرو', 'Renault Sandero / Stepway Orijinal Çekvalfli Yağ Filtresi', 'Genuine Renault Sandero & Stepway Spin-On Oil Filter', 'فیلتر روغن سوپاپ‌دار اصلی رنو ساندرو، استپوی، ال ۹۰ و سیمبل ساخت Purflux فرانسه.', 'Çekvalfli orijinal Purflux / Mais yağ filtresi; Sandero, Stepway ve L90 motorlar için.', 'Anti-drainback genuine Purflux spin-on oil filter for Renault Sandero, Stepway, L90, and Megane.', 'اصلی فرانسه (Purflux / Renault OEM)', 'Fransa Orijinal (Purflux / Mais)', 'Made in France (Purflux OEM)', '[{"label":{"fa":"رزوه فیلتر روغن","tr":"Yağ Filtresi Diş","en":"Thread"},"value":"M20 x 1.5"}]', '14.00', 910000, '483.00', 64, 170, '/assets/renault/prod_sandero_filter.webp', 'filters'],
                    ['l90', 'brakes', 'ren-402060010r', '402060010R', '410607115R,402064151R', 'l90,sandero,stepway,symbol,megane,talisman,koleos,safrane', 'K4M 1.6 16V,M5Mt 1.6 TCe', 'دیسک ترمز ال ۹۰', 'Renault L90 / Symbol Ön Havalandırmalı Fren Diski', 'Ventilated Front Brake Rotor Disc (Renault L90 & Sandero)', 'دیسک ترمز جلو خنک‌شونده آلیاژ کربن بالا ضد تاب‌برداشتن مخصوص رنو ال ۹۰ و ساندرو.', 'Yüksek karbonlu çift katmanlı orijinal Renault ön havalandırmalı fren diski.', 'High-carbon ventilated front brake rotor disc engineered for zero thermal warping.', 'اصلی فرانسه (Renault Genuine)', 'Avrupa OEM (Mais Spec)', 'EU OEM Spec (France / Spain)', '[{"label":{"fa":"قطر دیسک","tr":"Disk Çapı","en":"Rotor Diameter"},"value":"280–296 mm Ventilated"}]', '88.00', 5720000, '3036.00', 24, 160, '/assets/renault/prod_l90_disc.webp', 'brakes'],
                    ['l90', 'suspension', 'ren-543020058r', '543020058R', '543024726R,8200811407', 'l90,sandero,stepway,duster,symbol,koleos,captur', 'K4M 1.6 16V,F4R 2.0 16V', 'کمک فنر جلو ال ۹۰', 'Renault L90 / Stepway & Duster Gazlı Ön Amortisör', 'Front Gas-Pressurized Shock Absorber Strut (L90 & Duster)', 'کمک‌فنر جلو گازی-روغنی فشار قوی اصلی تندر ۹۰، ساندرو، استپوی و داستر.', 'Ağır yol koşullarına dayanıklı gazlı ön amortisör; L90, Stepway ve Duster uyumlu.', 'Heavy-duty nitrogen gas-charged twin-tube front shock absorber strut.', 'اصلی فرانسه / رومانی (Renault OEM)', 'Orijinal Mais / Monroe OEM', 'Renault OEM Genuine', '[{"label":{"fa":"نوع عملکرد","tr":"Amortisör Tipi","en":"Damping"},"value":"Twin-Tube Gas Pressurized"}]', '74.00', 4810000, '2553.00', 19, 150, '/assets/renault/prod_l90_shock.webp', 'suspension'],
                    ['megane', 'body', 'ren-260109807r', '260109807R', '260605636R,7701063218', 'megane,talisman,fluence,safrane,scala,koleos,captur', 'K4M 1.6 16V,F4R 2.0 16V', 'چراغ جلو رنو مگان', 'Renault Megane Mercekli Komple Ön Far Lambası', 'Renault Megane Projector Headlamp Assembly (OEM Valeo)', 'چراغ جلو کامل لنزدار فابریک رنو مگان و فلوئنس با طلق پلی‌کربنات ضد زردشدگی.', 'UV korumalı polikarbonat camlı orijinal Valeo Renault Megane ön far.', 'Genuine Valeo optical projector headlight assembly with UV-coated polycarbonate lens.', 'اصلی فرانسه (Valeo Original)', 'Fransa Orijinal (Valeo / Mais)', 'Made in France (Valeo OEM)', '[{"label":{"fa":"سیستم اپتیکال","tr":"Optik Sistem","en":"Optics"},"value":"Ellipsoidal Projector + LED DRL"}]', '112.00', 7280000, '3864.00', 14, 140, '/assets/renault/prod_megane_headlight.webp', 'alternator'],
                    ['l90', 'engine', 'ren-130c17529r', '130C17529R', '7701477023,130C13191R', 'l90,sandero,stepway,megane,duster,symbol,fluence,scala', 'K4M 1.6 16V,F4R 2.0 16V', 'کیت کامل تسمه تایم و واترپمپ اصلی رنو', 'Orijinal Renault Triger Kayışı ve Devirdaim Pompası Seti', 'Genuine Renault OEM Timing Belt & Water Pump Kit', 'شامل تسمه تایم ۱۳۲ دندانه تفلون، هرزگردهای فولادی و واترپمپ اصلی موتور K4M.', '132 dişli güçlendirilmiş triger kayışı ve K4M motor uyumlu orijinal su pompası seti.', 'Includes 132-tooth reinforced PTFE timing belt, tensioner pulleys, and water pump.', 'اصلی فرانسه (Renault Genuine Parts)', 'Fransa Üretimi (Mais Orijinal)', 'Made in France (Renault Genuine)', '[{"label":{"fa":"تعداد دندانه","tr":"Diş Sayısı","en":"Teeth"},"value":"132 Teeth / 27.0 mm"}]', '138.00', 8970000, '4761.00', 24, 130, '/assets/renault/prod_timing_belt.webp', 'timing'],
                    ['talisman', 'transmission', 'ren-302057505r', '302057505R', '7701479062,306206219R', 'talisman,captur,megane,koleos,fluence,safrane,scala', 'DC4 6DCT250 EDC,DW5 7DCT300 EDC', 'کیت کلاچ دوبل و گیربکس اتوماتیک EDC رنو', 'Renault EDC Otomatik Şanzıman Çift Kavrama ve Rulman Seti', 'EDC Dual-Clutch Pack & Transmission Actuator Kit', 'مجموعه کلاچ خشک دوبل ۶ و ۷ سرعته اتوماتیک گیربکس تالیسمان، کپچر، مگان و کولئوس.', 'EDC 6 ve 7 ileri çift kavramalı şanzımanlar için komple kavrama seti.', 'Complete dry dual-clutch drum assembly with engagement forks and actuator bearings.', 'اصلی آلمان / فرانسه (LuK / Renault OEM)', 'Almanya Üretimi (LuK / Mais)', 'Made in Germany (LuK / Renault OEM)', '[{"label":{"fa":"سازگاری گیربکس","tr":"Uyumlu Şanzıman","en":"Transmission"},"value":"Renault EDC DC4 / DW5"}]', '495.00', 32175000, '17077.50', 9, 120, '/assets/renault/prod_edc_clutch.webp', 'clutch'],
                    ['l90', 'filters', 'ren-214100063r', '214100063R', '8200735039,214104318R', 'l90,sandero,stepway,duster,symbol,talisman,koleos,fluence,safrane,scala,captur', 'K4M 1.6 16V,F4R 2.0 16V', 'پنل کنترل تهویه و رادیاتور کولر اصلی رنو', 'Renault Dijital Klima Kontrol Paneli ve Soğutma Radyatörü', 'Renault Digital Climate Control A/C Module & Condenser', 'مجموعه پنل دیجیتال سیستم تهویه مطبوع و رادیاتور خنک‌کننده آلومینیومی فابریک رنو.', 'Sıcak iklim koşulları için güçlendirilmiş dijital klima kontrol ünitesi ve radyatör.', 'OEM digital climate control unit and high-efficiency brazed aluminum A/C condenser.', 'اصلی فرانسه / ترکیه (Valeo OEM)', 'Bursa Valeo / Mais Orijinal', 'Made in France / Turkey (Valeo OEM)', '[{"label":{"fa":"استاندارد گاز مبرد","tr":"Soğutucu Gaz","en":"Refrigerant"},"value":"R134a / R1234yf"}]', '98.00', 6370000, '3381.00', 22, 110, '/assets/renault/prod_ac_radiator.webp', 'radiator'],
                ];

                foreach ($starterParts as $sp) {
                    $pStmt->execute([
                        ':vehicle_id' => $vMap[$sp[0]] ?? null,
                        ':category_id' => $cMap[$sp[1]] ?? $fallbackCatId,
                        ':slug' => $sp[2],
                        ':oem_code' => $sp[3],
                        ':xref' => $sp[4],
                        ':category' => $sp[1],
                        ':models' => $sp[5],
                        ':engines' => $sp[6],
                        ':name_fa' => $sp[7],
                        ':name_tr' => $sp[8],
                        ':name_en' => $sp[9],
                        ':desc_fa' => $sp[10],
                        ':desc_tr' => $sp[11],
                        ':desc_en' => $sp[12],
                        ':origin_fa' => $sp[13],
                        ':origin_tr' => $sp[14],
                        ':origin_en' => $sp[15],
                        ':specs_json' => $sp[16],
                        ':price' => $sp[17],
                        ':price_toman' => $sp[18],
                        ':price_try' => $sp[19],
                        ':stock_qty' => $sp[20],
                        ':priority' => $sp[21],
                        ':image_path' => $sp[22],
                        ':diagram' => $sp[23],
                    ]);
                }
            }
        }
        });
    } catch (Throwable $e) {
        error_log('[RENOARMAN seedInitialCatalogIfEmpty] ' . $e->getMessage());
    }
}

/**
 * Idempotently upgrades pre-existing `admin_users` tables on all MySQL 5.6/5.7/8.x
 * and MariaDB 10.x/11.x hosts without using MySQL 8-only SQL functions like REGEXP_REPLACE.
 * Each ALTER TABLE runs in its own isolated try/catch so one already-applied or
 * legacy edge case can never block adding username, session_version, or lockout columns.
 */
function ensureAdminAuthColumns(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;

    try {
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS admin_users (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                username VARCHAR(64) NOT NULL,
                email VARCHAR(191) NOT NULL,
                full_name VARCHAR(120) NOT NULL DEFAULT 'RENOARMAN Admin',
                password_hash VARCHAR(255) NOT NULL,
                session_version INT UNSIGNED NOT NULL DEFAULT 1,
                failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0,
                locked_until DATETIME NULL DEFAULT NULL,
                last_login_at TIMESTAMP NULL DEFAULT NULL,
                password_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uniq_admin_users_username (username),
                UNIQUE KEY uniq_admin_users_email (email)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        );
    } catch (Throwable $e) {
        error_log('[RENOARMAN ensureAdminAuthColumns create] ' . $e->getMessage());
    }

    $columnMigrations = [
        ['username', "ALTER TABLE admin_users ADD COLUMN username VARCHAR(64) NOT NULL DEFAULT '' AFTER id"],
        ['session_version', 'ALTER TABLE admin_users ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 1 AFTER password_hash'],
        ['failed_login_attempts', 'ALTER TABLE admin_users ADD COLUMN failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0 AFTER session_version'],
        ['locked_until', 'ALTER TABLE admin_users ADD COLUMN locked_until DATETIME NULL DEFAULT NULL AFTER failed_login_attempts'],
        ['last_login_at', 'ALTER TABLE admin_users ADD COLUMN last_login_at TIMESTAMP NULL DEFAULT NULL AFTER locked_until'],
        ['password_updated_at', 'ALTER TABLE admin_users ADD COLUMN password_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER last_login_at'],
    ];

    foreach ($columnMigrations as [$colName, $alterSql]) {
        try {
            if (!dbColumnExists($pdo, 'admin_users', $colName)) {
                $pdo->exec($alterSql);
            }
        } catch (Throwable $e) {
            error_log('[RENOARMAN ensureAdminAuthColumns ' . $colName . '] ' . $e->getMessage());
        }
    }

    // Pure PHP backfill for any legacy admin_users rows with empty username (compatible with MySQL 5.6+ & MariaDB)
    try {
        $rows = $pdo->query("SELECT id, email, username FROM admin_users WHERE username = '' OR username IS NULL")->fetchAll();
        if (is_array($rows) && count($rows) > 0) {
            $used = [];
            $existingRows = $pdo->query("SELECT username FROM admin_users WHERE username <> '' AND username IS NOT NULL")->fetchAll();
            foreach ($existingRows as $er) {
                $used[strtolower((string) ($er['username'] ?? ''))] = true;
            }
            $upd = $pdo->prepare('UPDATE admin_users SET username = :uname WHERE id = :id');
            foreach ($rows as $r) {
                $id = (int) ($r['id'] ?? 0);
                $email = strtolower(trim((string) ($r['email'] ?? '')));
                $localPart = explode('@', $email)[0] ?? '';
                $base = preg_replace('/[^a-z0-9._-]+/', '', strtolower($localPart)) ?: 'admin';
                $base = ltrim($base, '._-') ?: 'admin';
                if (strlen($base) < 3) {
                    $base = 'admin';
                }
                $candidate = substr($base, 0, 56);
                if (isset($used[$candidate])) {
                    $candidate = substr($base, 0, 50) . '_' . max(1, $id);
                }
                $used[$candidate] = true;
                $upd->execute([':uname' => $candidate, ':id' => $id]);
            }
        }
    } catch (Throwable $e) {
        error_log('[RENOARMAN ensureAdminAuthColumns backfill] ' . $e->getMessage());
    }

    try {
        if (!dbConstraintOrIndexExists($pdo, 'admin_users', 'uniq_admin_users_username')) {
            $pdo->exec('ALTER TABLE admin_users ADD UNIQUE KEY uniq_admin_users_username (username)');
        }
    } catch (Throwable $e) {
        error_log('[RENOARMAN ensureAdminAuthColumns uniq_username] ' . $e->getMessage());
    }
}

/**
 * Backward-compatible alias called across all /api/* and /api/admin/* endpoints.
 */
function ensureAdminSchema(PDO $pdo): void
{
    ensureDatabaseSchema($pdo);
    ensureAdminAuthColumns($pdo);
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
 * application/x-www-form-urlencoded for PUT/DELETE).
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

    if (str_starts_with($path, '/') && !str_starts_with($path, '//')) {
        if (!preg_match('/^\/[A-Za-z0-9_\/-]+\.webp$/i', $path)) {
            return false;
        }
        return $path;
    }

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
    return hash('sha256', __FILE__ . '|' . getServerEnv('DB_USER', 'renoarman') . '|' . php_uname('n'));
}

const RENOARMAN_ADMIN_SESSION_COOKIE = 'renoarman_admin_session';
const RENOARMAN_ADMIN_MAX_FAILED_ATTEMPTS = 5;
const RENOARMAN_ADMIN_LOCKOUT_SECONDS = 900; // 15 minutes

function normalizeAdminUsername(mixed $value): string
{
    $raw = is_string($value) ? trim(strtolower($value)) : '';
    $raw = preg_replace('/[\x00-\x1F\x7F]/u', '', $raw) ?? '';
    return mb_substr($raw, 0, 64, 'UTF-8');
}

function validateAdminUsername(string $username, string $lang): ?string
{
    if ($username === '' || strlen($username) < 3 || strlen($username) > 64) {
        return trMsg(
            $lang,
            'نام کاربری مدیر باید بین ۳ تا ۶۴ کاراکتر باشد.',
            'Yönetici kullanıcı adı 3 ile 64 karakter arasında olmalıdır.',
            'Admin username must be between 3 and 64 characters.'
        );
    }
    if (!preg_match('/^[a-z0-9][a-z0-9._-]{2,63}$/', $username)) {
        return trMsg(
            $lang,
            'نام کاربری مدیر فقط می‌تواند شامل حروف کوچک انگلیسی، اعداد، نقطه، خط تیره و زیرخط باشد.',
            'Kullanıcı adı yalnızca küçük harf, rakam, nokta, tire ve alt çizgi içerebilir.',
            'Username may only contain lowercase letters, digits, dots, hyphens, and underscores.'
        );
    }
    return null;
}

function isHttpsRequest(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') {
        return true;
    }
    return ((int) ($_SERVER['SERVER_PORT'] ?? 0)) === 443;
}

function getClientIpAddress(): string
{
    $remote = trim((string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'));
    return substr(preg_replace('/[^0-9a-fA-F:.,]/', '', $remote) ?? '0.0.0.0', 0, 64);
}

function deriveAdminCsrfToken(string $sessionToken): string
{
    return hash_hmac('sha256', 'renoarman-admin-csrf:' . $sessionToken, getSigningSecret());
}

function setAdminSessionCookie(string $sessionToken, int $ttlSeconds = 86400): void
{
    if (headers_sent()) {
        return;
    }
    setcookie(RENOARMAN_ADMIN_SESSION_COOKIE, $sessionToken, [
        'expires' => time() + max(300, $ttlSeconds),
        'path' => '/',
        'secure' => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function clearAdminSessionCookie(): void
{
    if (headers_sent()) {
        return;
    }
    setcookie(RENOARMAN_ADMIN_SESSION_COOKIE, '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function getAdminRateLimitFilePath(string $bucketKey): string
{
    $candidates = [];
    $sysTmp = @sys_get_temp_dir();
    if (is_string($sysTmp) && $sysTmp !== '') {
        $candidates[] = rtrim($sysTmp, '/\\') . DIRECTORY_SEPARATOR . 'renoarman_admin_ratelimit';
    }
    $candidates[] = __DIR__ . DIRECTORY_SEPARATOR . '.cache' . DIRECTORY_SEPARATOR . 'ratelimit';

    foreach ($candidates as $dir) {
        if (!@is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        if (@is_dir($dir) && @is_writable($dir)) {
            return $dir . DIRECTORY_SEPARATOR . hash('sha256', $bucketKey) . '.json';
        }
    }
    return '';
}

function checkAdminLoginRateLimit(string $identifier, string $lang): void
{
    $ip = getClientIpAddress();
    $buckets = ['ip:' . $ip];
    if ($identifier !== '') {
        $buckets[] = 'id:' . strtolower($identifier) . '|' . $ip;
    }
    $now = time();
    foreach ($buckets as $bucket) {
        $path = getAdminRateLimitFilePath($bucket);
        if ($path === '' || !@is_file($path)) {
            continue;
        }
        $raw = @file_get_contents($path);
        $data = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($data)) {
            continue;
        }
        $lockedUntil = (int) ($data['locked_until'] ?? 0);
        if ($lockedUntil > $now) {
            $retrySec = max(1, $lockedUntil - $now);
            $retryMin = (int) ceil($retrySec / 60);
            if (!headers_sent()) {
                header('Retry-After: ' . $retrySec);
            }
            sendJson([
                'ok' => false,
                'success' => false,
                'retry_after_seconds' => $retrySec,
                'error' => trMsg(
                    $lang,
                    'تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً ' . $retryMin . ' دقیقه دیگر دوباره تلاش کنید.',
                    'Çok fazla başarısız giriş denemesi. Lütfen ' . $retryMin . ' dakika sonra tekrar deneyin.',
                    'Too many failed login attempts. Please wait ' . $retryMin . ' minute(s) before trying again.'
                ),
            ], 429);
        }
    }
}

function recordAdminLoginFailure(string $identifier): void
{
    $ip = getClientIpAddress();
    $buckets = ['ip:' . $ip];
    if ($identifier !== '') {
        $buckets[] = 'id:' . strtolower($identifier) . '|' . $ip;
    }
    $now = time();
    foreach ($buckets as $bucket) {
        $path = getAdminRateLimitFilePath($bucket);
        if ($path === '') {
            continue;
        }
        $data = ['attempts' => 0, 'window_start' => $now, 'locked_until' => 0];
        if (@is_file($path)) {
            $raw = @file_get_contents($path);
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            if (is_array($decoded)) {
                $data = array_merge($data, $decoded);
            }
        }
        if (($now - (int) $data['window_start']) > RENOARMAN_ADMIN_LOCKOUT_SECONDS) {
            $data['attempts'] = 0;
            $data['window_start'] = $now;
            $data['locked_until'] = 0;
        }
        $data['attempts'] = (int) $data['attempts'] + 1;
        if ($data['attempts'] >= RENOARMAN_ADMIN_MAX_FAILED_ATTEMPTS) {
            $data['locked_until'] = $now + RENOARMAN_ADMIN_LOCKOUT_SECONDS;
        }
        @file_put_contents($path, (string) json_encode($data), LOCK_EX);
    }
}

function clearAdminLoginFailures(string $identifier): void
{
    $ip = getClientIpAddress();
    $buckets = ['ip:' . $ip];
    if ($identifier !== '') {
        $buckets[] = 'id:' . strtolower($identifier) . '|' . $ip;
    }
    foreach ($buckets as $bucket) {
        $path = getAdminRateLimitFilePath($bucket);
        if ($path !== '' && @is_file($path)) {
            @unlink($path);
        }
    }
}

function issueAuthToken(
    int $userId,
    string $email,
    string $role = 'customer',
    string $username = '',
    int $sessionVersion = 1
): string {
    $normalizedRole = $role === 'admin' ? 'admin' : 'customer';
    $payload = [
        'sub' => $userId,
        'email' => strtolower($email),
        'role' => $normalizedRole,
        'iat' => time(),
        'exp' => time() + ($normalizedRole === 'admin' ? 86400 : 86400 * 7),
    ];
    if ($normalizedRole === 'admin') {
        $payload['uname'] = normalizeAdminUsername($username !== '' ? $username : explode('@', strtolower($email))[0]);
        $payload['sv'] = max(1, $sessionVersion);
        try {
            $payload['jti'] = bin2hex(random_bytes(8));
        } catch (Throwable $e) {
            $payload['jti'] = substr(hash('sha256', uniqid((string) mt_rand(), true)), 0, 16);
        }
    }
    $b64 = rtrim(strtr(base64_encode((string) json_encode($payload)), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $b64, getSigningSecret());
    return $b64 . '.' . $sig;
}

function verifyRawSignedToken(string $rawToken): ?array
{
    $trimmed = trim($rawToken);
    if (!preg_match('/^([A-Za-z0-9\-_]+\.[a-f0-9]{64})$/i', $trimmed)) {
        return null;
    }
    [$b64, $sig] = explode('.', $trimmed, 2);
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
    if ($sub <= 0 && !($sub === 0 && $role === 'admin')) {
        return null;
    }

    $data['_token'] = $trimmed;
    return $data;
}

function verifyAuthToken(): ?array
{
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (preg_match('/^Bearer\s+([A-Za-z0-9\-_]+\.[a-f0-9]{64})$/i', trim($authHeader), $matches)) {
        $data = verifyRawSignedToken($matches[1]);
        if ($data !== null) {
            $data['_via_cookie'] = false;
            return $data;
        }
    }

    $cookieToken = $_COOKIE[RENOARMAN_ADMIN_SESSION_COOKIE] ?? '';
    if (is_string($cookieToken) && $cookieToken !== '') {
        $data = verifyRawSignedToken($cookieToken);
        if ($data !== null && ($data['role'] ?? '') === 'admin') {
            $data['_via_cookie'] = true;
            return $data;
        }
    }

    return null;
}

function isSameOriginAdminRequest(): bool
{
    $host = strtolower(trim((string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? ($_SERVER['HTTP_HOST'] ?? ''))));
    if ($host === '') {
        return false;
    }
    $origin = trim((string) ($_SERVER['HTTP_ORIGIN'] ?? ''));
    if ($origin !== '') {
        $parsedHost = strtolower((string) parse_url($origin, PHP_URL_HOST));
        $parsedPort = parse_url($origin, PHP_URL_PORT);
        $originHostPort = $parsedPort ? ($parsedHost . ':' . $parsedPort) : $parsedHost;
        $allowedOrigin = getServerEnv('ALLOWED_ORIGIN', '');
        if ($allowedOrigin !== '' && $origin === $allowedOrigin) {
            return true;
        }
        return $originHostPort === $host || $parsedHost === preg_replace('/:\d+$/', '', $host);
    }
    $referer = trim((string) ($_SERVER['HTTP_REFERER'] ?? ''));
    if ($referer !== '') {
        $refHost = strtolower((string) parse_url($referer, PHP_URL_HOST));
        return $refHost === preg_replace('/:\d+$/', '', $host);
    }
    return false;
}

function verifyAdminCsrfForMutation(array $claims, string $lang): void
{
    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }

    $rawToken = (string) ($claims['_token'] ?? '');
    $expectedCsrf = $rawToken !== '' ? deriveAdminCsrfToken($rawToken) : '';
    $providedCsrf = trim((string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''));

    if ($providedCsrf !== '' && $expectedCsrf !== '') {
        if (hash_equals($expectedCsrf, $providedCsrf)) {
            return;
        }
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'توکن امنیتی CSRF نامعتبر است. لطفاً صفحه را تازه‌سازی کنید.',
                'Geçersiz CSRF güvenlik belirteci. Lütfen sayfayı yenileyin.',
                'Invalid CSRF security token. Please refresh and try again.'
            ),
        ], 403);
    }

    // If authenticated via cookie without an explicit X-CSRF-Token header, require both
    // custom X-Requested-With header AND matching same-origin Origin/Referer.
    if (!empty($claims['_via_cookie'])) {
        $xrw = strtolower(trim((string) ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '')));
        if ($xrw === 'xmlhttprequest' && isSameOriginAdminRequest()) {
            return;
        }
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'درخواست فاقد تاییدیه امنیتی CSRF معتبر است.',
                'İstek geçerli CSRF doğrulamasından geçemedi.',
                'CSRF verification failed for cookie-authenticated admin request.'
            ),
        ], 403);
    }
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

function requireAdminUser(PDO $pdo, string $lang): array
{
    $claims = verifyAuthToken();
    if (!$claims) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'احراز هویت مدیر انجام نشده است. لطفاً با نام کاربری و رمز عبور وارد پنل مدیریت شوید.',
                'Yönetici kimlik doğrulaması gerekli. Lütfen kullanıcı adı ve şifre ile giriş yapın.',
                'Admin authentication required. Please sign in with your admin username and password.'
            ),
        ], 401);
    }

    verifyAdminCsrfForMutation($claims, $lang);

    $sub = (int) $claims['sub'];
    $claimRole = (string) ($claims['role'] ?? 'customer');
    $claimEmail = strtolower((string) ($claims['email'] ?? ''));
    $claimUsername = normalizeAdminUsername($claims['uname'] ?? '');
    $claimSessionVersion = (int) ($claims['sv'] ?? 1);
    $rawToken = (string) ($claims['_token'] ?? '');
    $csrfToken = $rawToken !== '' ? deriveAdminCsrfToken($rawToken) : '';

    ensureDatabaseSchema($pdo);

    if ($sub === 0 && $claimRole === 'admin') {
        if (getServerEnv('ADMIN_PASSCODE', '') === '') {
            clearAdminSessionCookie();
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
            'username' => $claimUsername !== '' ? $claimUsername : 'admin',
            'email' => $claimEmail !== '' ? $claimEmail : 'admin@renoarman.com',
            'full_name' => 'RENOARMAN Admin',
            'role' => 'admin',
            'source' => 'passcode',
            'session_version' => 1,
            'csrf_token' => $csrfToken,
        ];
    }

    if ($claimRole === 'admin' && ($sub > 0 || $claimEmail !== '' || $claimUsername !== '')) {
        try {
            $adminRow = null;
            if ($sub > 0) {
                $adminStmt = $pdo->prepare(
                    'SELECT id, username, email, full_name, session_version, password_updated_at, last_login_at, created_at
                     FROM admin_users
                     WHERE id = :id
                     LIMIT 1'
                );
                $adminStmt->bindValue(':id', $sub, PDO::PARAM_INT);
                $adminStmt->execute();
                $adminRow = $adminStmt->fetch();
            }
            if (!$adminRow && $claimUsername !== '') {
                $adminStmt = $pdo->prepare(
                    'SELECT id, username, email, full_name, session_version, password_updated_at, last_login_at, created_at
                     FROM admin_users
                     WHERE username = :username
                     LIMIT 1'
                );
                $adminStmt->bindValue(':username', $claimUsername, PDO::PARAM_STR);
                $adminStmt->execute();
                $adminRow = $adminStmt->fetch();
            }
            if (!$adminRow && $claimEmail !== '') {
                $adminStmt = $pdo->prepare(
                    'SELECT id, username, email, full_name, session_version, password_updated_at, last_login_at, created_at
                     FROM admin_users
                     WHERE email = :email
                     LIMIT 1'
                );
                $adminStmt->bindValue(':email', $claimEmail, PDO::PARAM_STR);
                $adminStmt->execute();
                $adminRow = $adminStmt->fetch();
            }
            if ($adminRow) {
                $dbSessionVersion = max(1, (int) ($adminRow['session_version'] ?? 1));
                if ($claimSessionVersion !== $dbSessionVersion) {
                    clearAdminSessionCookie();
                    sendJson([
                        'ok' => false,
                        'success' => false,
                        'error' => trMsg(
                            $lang,
                            'نشست مدیریت شما منقضی یا لغو شده است. لطفاً دوباره وارد شوید.',
                            'Yönetici oturumunuz sonlandırıldı. Lütfen tekrar giriş yapın.',
                            'Your administrator session has been revoked or expired. Please sign in again.'
                        ),
                    ], 401);
                }
                return [
                    'id' => (int) $adminRow['id'],
                    'username' => (string) $adminRow['username'],
                    'email' => (string) $adminRow['email'],
                    'full_name' => (string) $adminRow['full_name'],
                    'role' => 'admin',
                    'source' => 'admin_users',
                    'session_version' => $dbSessionVersion,
                    'csrf_token' => $csrfToken,
                    'password_updated_at' => (string) ($adminRow['password_updated_at'] ?? ''),
                    'last_login_at' => (string) ($adminRow['last_login_at'] ?? ''),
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
        clearAdminSessionCookie();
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

    $user['username'] = normalizeAdminUsername(explode('@', strtolower((string) $user['email']))[0]);
    $user['source'] = 'users';
    $user['session_version'] = 1;
    $user['csrf_token'] = $csrfToken;
    return $user;
}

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

/**
 * Fetches the authoritative tri-currency exchange rates (USD -> IRT, IRR, TRY)
 * from MySQL `currency_settings` (singleton row id=1), falling back safely to defaults.
 *
 * @return array{
 *   base_currency: string,
 *   usd_to_irt: float,
 *   usd_to_irr: float,
 *   usd_to_try: float,
 *   irt_to_irr: int,
 *   pricing_note: array{fa: string, tr: string, en: string},
 *   updated_by: string,
 *   updated_at: string
 * }
 */
function getCurrencySettings(PDO $pdo): array
{
    ensureDatabaseSchema($pdo);

    $defaultUsdToIrt = 298000.0;
    $defaultUsdToTry = 38.0;
    $defaultTryToIrt = round($defaultUsdToIrt / $defaultUsdToTry, 2);

    $defaults = [
        'base_currency' => 'IRT',
        'rate_mode' => 'live',
        'usd_to_irt' => $defaultUsdToIrt,
        'usd_to_irr' => round($defaultUsdToIrt * 10, 2),
        'usd_to_try' => $defaultUsdToTry,
        'try_to_irt' => $defaultTryToIrt,
        'try_to_irr' => round($defaultTryToIrt * 10, 2),
        'irt_to_irr' => 10,
        'margin_percent' => 0.0,
        'cache_ttl_seconds' => 60,
        'source' => 'live_feed',
        'fetched_at' => gmdate('c'),
        'pricing_note' => [
            'fa' => 'قیمت‌ها به‌صورت لحظه‌ای از نرخ روز ارز (دلار و لیر) محاسبه شده و در فاکتور نهایی تثبیت می‌شوند.',
            'tr' => 'USD ve TRY fiyatları güncel canlı döviz kuru üzerinden anlık hesaplanır ve siparişte sabitlenir.',
            'en' => 'USD and TRY prices recalculate dynamically from live exchange rates and lock at checkout.',
        ],
        'updated_by' => 'system',
        'updated_at' => gmdate('c'),
    ];

    try {
        $stmt = $pdo->query(
            'SELECT base_currency, rate_mode, usd_to_irt_rate, usd_to_try_rate, try_to_irt_rate,
                    irt_to_irr_multiplier, margin_percent, cache_ttl_seconds, live_source, live_fetched_at,
                    pricing_note_fa, pricing_note_tr, pricing_note_en, updated_by, updated_at
             FROM currency_settings
             WHERE id = 1
             LIMIT 1'
        );
        $row = $stmt ? $stmt->fetch() : false;
        if (is_array($row)) {
            $usdToIrt = max(1000.0, (float) ($row['usd_to_irt_rate'] ?? $defaultUsdToIrt));
            $usdToTry = max(0.01, (float) ($row['usd_to_try_rate'] ?? $defaultUsdToTry));
            $tryToIrtRaw = (float) ($row['try_to_irt_rate'] ?? 0);
            $tryToIrt = $tryToIrtRaw > 1.0 ? round($tryToIrtRaw, 2) : round($usdToIrt / $usdToTry, 2);
            $irtToIrr = max(1, (int) ($row['irt_to_irr_multiplier'] ?? 10));
            $marginPercent = max(-25.0, min(50.0, round((float) ($row['margin_percent'] ?? 0.0), 2)));
            $cacheTtl = max(30, min(120, (int) ($row['cache_ttl_seconds'] ?? 60)));
            $rateMode = ((string) ($row['rate_mode'] ?? 'live')) === 'manual' ? 'manual' : 'live';

            return [
                'base_currency' => in_array((string) ($row['base_currency'] ?? 'IRT'), ['USD', 'IRT', 'TRY'], true)
                    ? (string) $row['base_currency']
                    : 'IRT',
                'rate_mode' => $rateMode,
                'usd_to_irt' => round($usdToIrt, 2),
                'usd_to_irr' => round($usdToIrt * $irtToIrr, 2),
                'usd_to_try' => round($usdToTry, 4),
                'try_to_irt' => $tryToIrt,
                'try_to_irr' => round($tryToIrt * $irtToIrr, 2),
                'irt_to_irr' => $irtToIrr,
                'margin_percent' => $marginPercent,
                'cache_ttl_seconds' => $cacheTtl,
                'source' => (string) ($row['live_source'] ?: ($rateMode === 'manual' ? 'manual_admin' : 'live_feed')),
                'fetched_at' => (string) ($row['live_fetched_at'] ?: ($row['updated_at'] ?: gmdate('c'))),
                'pricing_note' => [
                    'fa' => (string) ($row['pricing_note_fa'] ?: $defaults['pricing_note']['fa']),
                    'tr' => (string) ($row['pricing_note_tr'] ?: $defaults['pricing_note']['tr']),
                    'en' => (string) ($row['pricing_note_en'] ?: $defaults['pricing_note']['en']),
                ],
                'updated_by' => (string) ($row['updated_by'] ?: 'system'),
                'updated_at' => (string) ($row['updated_at'] ?: gmdate('c')),
            ];
        }
    } catch (Throwable $e) {
        error_log('[RENOARMAN getCurrencySettings] ' . $e->getMessage());
    }

    return $defaults;
}

/**
 * Record an atomic tri-currency price change audit entry inside `part_price_history`.
 */
function recordPartPriceHistory(
    PDO $pdo,
    int $partId,
    float $oldPrice,
    float $newPrice,
    ?int $oldPriceToman,
    ?int $newPriceToman,
    string $changedBy,
    string $reason = '',
    ?float $oldPriceTry = null,
    ?float $newPriceTry = null,
    string $oemCode = '',
    bool $oldCallForPrice = false,
    bool $newCallForPrice = false,
    string $currencyContext = 'USD'
): void {
    $stmt = $pdo->prepare(
        'INSERT INTO part_price_history (
            part_id, oem_code, old_price, new_price,
            old_price_toman, new_price_toman,
            old_price_try, new_price_try,
            old_call_for_price, new_call_for_price,
            currency_context, changed_by, change_reason
         ) VALUES (
            :part_id, :oem_code, :old_price, :new_price,
            :old_price_toman, :new_price_toman,
            :old_price_try, :new_price_try,
            :old_call_for_price, :new_call_for_price,
            :currency_context, :changed_by, :change_reason
         )'
    );
    $stmt->bindValue(':part_id', $partId, PDO::PARAM_INT);
    $stmt->bindValue(':oem_code', substr(trim($oemCode), 0, 64), PDO::PARAM_STR);
    $stmt->bindValue(':old_price', number_format(max(0.0, $oldPrice), 2, '.', ''), PDO::PARAM_STR);
    $stmt->bindValue(':new_price', number_format(max(0.0, $newPrice), 2, '.', ''), PDO::PARAM_STR);
    if ($oldPriceToman === null) {
        $stmt->bindValue(':old_price_toman', null, PDO::PARAM_NULL);
    } else {
        $stmt->bindValue(':old_price_toman', max(0, $oldPriceToman), PDO::PARAM_INT);
    }
    if ($newPriceToman === null) {
        $stmt->bindValue(':new_price_toman', null, PDO::PARAM_NULL);
    } else {
        $stmt->bindValue(':new_price_toman', max(0, $newPriceToman), PDO::PARAM_INT);
    }
    if ($oldPriceTry === null) {
        $stmt->bindValue(':old_price_try', null, PDO::PARAM_NULL);
    } else {
        $stmt->bindValue(':old_price_try', number_format(max(0.0, $oldPriceTry), 2, '.', ''), PDO::PARAM_STR);
    }
    if ($newPriceTry === null) {
        $stmt->bindValue(':new_price_try', null, PDO::PARAM_NULL);
    } else {
        $stmt->bindValue(':new_price_try', number_format(max(0.0, $newPriceTry), 2, '.', ''), PDO::PARAM_STR);
    }
    $stmt->bindValue(':old_call_for_price', $oldCallForPrice ? 1 : 0, PDO::PARAM_INT);
    $stmt->bindValue(':new_call_for_price', $newCallForPrice ? 1 : 0, PDO::PARAM_INT);
    $stmt->bindValue(':currency_context', substr(strtoupper(trim($currencyContext)) ?: 'USD', 0, 32), PDO::PARAM_STR);
    $stmt->bindValue(':changed_by', substr(trim($changedBy) !== '' ? trim($changedBy) : 'admin@renoarman.com', 0, 191), PDO::PARAM_STR);
    $stmt->bindValue(':change_reason', substr(trim($reason), 0, 255), PDO::PARAM_STR);
    $stmt->execute();
}

/**
 * Safely logs any PDO/server exception on the server and returns a clean,
 * trilingual JSON error without ever leaking raw SQL statements or stack traces.
 * Maps MySQL integrity constraint errors (SQLSTATE 23000: 1062 duplicate,
 * 1451 parent FK in use, 1452 missing referenced FK parent) to accurate HTTP codes.
 */
function sendSafeDatabaseExceptionResponse(
    Throwable $e,
    string $lang,
    string $logTag,
    string $fallbackFa,
    string $fallbackTr,
    string $fallbackEn
): never {
    error_log('[' . $logTag . '] ' . $e->getMessage());

    if ($e instanceof PDOException) {
        $sqlState = (string) $e->getCode();
        $driverCode = isset($e->errorInfo[1]) ? (int) $e->errorInfo[1] : 0;

        if ($sqlState === '23000') {
            if ($driverCode === 1062) {
                sendJson([
                    'ok' => false,
                    'success' => false,
                    'error' => trMsg(
                        $lang,
                        'رکوردی با این شناسه یکتا قبلاً ثبت شده است. لطفاً مقدار دیگری انتخاب کنید.',
                        'Bu benzersiz değerle bir kayıt zaten mevcut. Lütfen farklı bir değer giriniz.',
                        'A record with this unique identifier already exists. Please choose a different value.'
                    ),
                ], 409);
            }
            if ($driverCode === 1451) {
                sendJson([
                    'ok' => false,
                    'success' => false,
                    'error' => trMsg(
                        $lang,
                        'امکان حذف این مورد وجود ندارد زیرا رکوردهای مرتبطی به آن وابسته هستند.',
                        'İlişkili kayıtlar bulunduğu için bu öğe silinemez.',
                        'Cannot delete this item because related records still reference it.'
                    ),
                ], 409);
            }
            if ($driverCode === 1452) {
                sendJson([
                    'ok' => false,
                    'success' => false,
                    'error' => trMsg(
                        $lang,
                        'ارجاع مرتبط (مدل خودرو، دسته‌بندی یا سفارش) در پایگاه داده یافت نشد.',
                        'İlişkili referans (araç, kategori veya sipariş) veritabanında bulunamadı.',
                        'A referenced parent record (vehicle, category, or order) does not exist.'
                    ),
                ], 422);
            }
        }
    }

    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, $fallbackFa, $fallbackTr, $fallbackEn),
    ], 500);
}
