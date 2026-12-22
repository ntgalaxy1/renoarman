<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Username & Password Authentication Endpoint
 * Routes:
 *   GET  /api/admin/auth/login.php  -> checks setup status & active admin session (HttpOnly cookie or Bearer)
 *   POST /api/admin/auth/login.php  -> verifies username + password (or server ADMIN_PASSCODE), enforces
 *                                      brute-force rate limiting / lockout, sets HttpOnly/Secure/SameSite=Lax
 *                                      session cookie, and returns signed token + CSRF token.
 */

require_once __DIR__ . '/../../db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$input = $method === 'POST' ? readRequestPayload() : $_GET;
$lang = getActiveLang($input);

if ($method === 'GET') {
    try {
        try {
            $pdo = getDbConnection();
        } catch (PDOException $connErr) {
            error_log('[RENOARMAN api/admin/auth/login.php GET DB] ' . $connErr->getMessage());
            sendJson([
                'ok' => false,
                'success' => false,
                'db_error' => true,
                'error' => trMsg(
                    $lang,
                    'اتصال به دیتابیس MySQL برقرار نشد. لطفاً تنظیمات DB_HOST، DB_NAME، DB_USER و DB_PASS را در فایل .env هاست بررسی کنید.',
                    'MySQL veritabanı bağlantısı kurulamadı. Lütfen sunucudaki .env dosyasında DB_HOST, DB_NAME, DB_USER ve DB_PASS ayarlarını kontrol edin.',
                    'Unable to connect to MySQL. Please verify DB_HOST, DB_NAME, DB_USER, and DB_PASS in your server .env file.'
                ),
            ], 503);
        }

        ensureAdminSchema($pdo);

        $hasPasscode = getServerEnv('ADMIN_PASSCODE', '') !== '';
        $adminUsersCount = (int) $pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
        $roleAdminCount = 0;
        try {
            $roleAdminCount = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
        } catch (Throwable $e) {
            $roleAdminCount = 0;
        }
        $needsSetup = !$hasPasscode && $adminUsersCount === 0 && $roleAdminCount === 0;

        $authenticated = false;
        $activeAdmin = null;
        $csrfToken = '';

        $claims = verifyAuthToken();
        if ($claims && (($claims['role'] ?? '') === 'admin')) {
            $sub = (int) ($claims['sub'] ?? 0);
            $claimSv = (int) ($claims['sv'] ?? 1);
            $rawToken = (string) ($claims['_token'] ?? '');

            if ($sub === 0 && $hasPasscode) {
                $authenticated = true;
                $csrfToken = $rawToken !== '' ? deriveAdminCsrfToken($rawToken) : '';
                $activeAdmin = [
                    'id' => 0,
                    'username' => normalizeAdminUsername($claims['uname'] ?? 'admin'),
                    'email' => strtolower((string) ($claims['email'] ?? 'admin@renoarman.com')),
                    'full_name' => 'RENOARMAN Admin',
                    'role' => 'admin',
                ];
            } elseif ($sub > 0) {
                $stmt = $pdo->prepare(
                    'SELECT id, username, email, full_name, session_version, password_updated_at, last_login_at
                     FROM admin_users
                     WHERE id = :id
                     LIMIT 1'
                );
                $stmt->bindValue(':id', $sub, PDO::PARAM_INT);
                $stmt->execute();
                $row = $stmt->fetch();
                if ($row && max(1, (int) ($row['session_version'] ?? 1)) === $claimSv) {
                    $authenticated = true;
                    $csrfToken = $rawToken !== '' ? deriveAdminCsrfToken($rawToken) : '';
                    $activeAdmin = [
                        'id' => (int) $row['id'],
                        'username' => (string) $row['username'],
                        'email' => (string) $row['email'],
                        'full_name' => (string) $row['full_name'],
                        'role' => 'admin',
                        'password_updated_at' => (string) ($row['password_updated_at'] ?? ''),
                        'last_login_at' => (string) ($row['last_login_at'] ?? ''),
                    ];
                } else {
                    $uStmt = $pdo->prepare(
                        'SELECT id, full_name, email, role, created_at
                         FROM users
                         WHERE id = :id
                         LIMIT 1'
                    );
                    $uStmt->bindValue(':id', $sub, PDO::PARAM_INT);
                    $uStmt->execute();
                    $uRow = $uStmt->fetch();
                    if ($uRow && (($uRow['role'] ?? '') === 'admin' || isEmailConfiguredAdmin((string) $uRow['email']))) {
                        $authenticated = true;
                        $csrfToken = $rawToken !== '' ? deriveAdminCsrfToken($rawToken) : '';
                        $activeAdmin = [
                            'id' => (int) $uRow['id'],
                            'username' => normalizeAdminUsername(explode('@', strtolower((string) $uRow['email']))[0]),
                            'email' => (string) $uRow['email'],
                            'full_name' => (string) $uRow['full_name'],
                            'role' => 'admin',
                        ];
                    }
                }
            }
        }

        sendJson([
            'ok' => true,
            'success' => true,
            'needs_setup' => $needsSetup,
            'passcode_enabled' => $hasPasscode,
            'has_passcode_env' => $hasPasscode,
            'authenticated' => $authenticated,
            'csrf_token' => $authenticated ? $csrfToken : null,
            'admin' => $activeAdmin,
        ], 200);
    } catch (Throwable $e) {
        error_log('[RENOARMAN api/admin/auth/login.php GET] ' . $e->getMessage());
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'خطا در بررسی وضعیت پنل مدیریت.',
                'Yönetici paneli durumu kontrol edilirken hata oluştu.',
                'Unable to check admin panel status right now.'
            ),
        ], 500);
    }
}

if ($method !== 'POST') {
    header('Allow: GET, POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست.',
            'İstek yöntemi desteklenmiyor.',
            'Method Not Allowed.'
        ),
    ], 405);
}

$rawIdentifier = is_string($input['username'] ?? null)
    ? trim($input['username'])
    : (is_string($input['email'] ?? null) ? trim($input['email']) : '');
$identifier = strtolower($rawIdentifier);
$password = is_string($input['password'] ?? null) ? $input['password'] : '';
$passcode = is_string($input['passcode'] ?? null) ? $input['passcode'] : '';

// Enforce IP & username brute-force rate-limit BEFORE verifying credentials
checkAdminLoginRateLimit($identifier !== '' ? $identifier : 'passcode', $lang);

// Mode A: Optional server-configured ADMIN_PASSCODE sign-in (strictly server-side env, never hardcoded)
if ($passcode !== '' && $identifier === '') {
    $expectedPasscode = getServerEnv('ADMIN_PASSCODE', '');
    if ($expectedPasscode === '' || strlen($passcode) > 128 || !hash_equals($expectedPasscode, $passcode)) {
        recordAdminLoginFailure('passcode');
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'کد عبور مدیریت نامعتبر است.',
                'Yönetici erişim kodu geçersiz.',
                'Invalid administrator passcode.'
            ),
        ], 401);
    }

    clearAdminLoginFailures('passcode');
    try {
        $pdo = getDbConnection();
        ensureAdminSchema($pdo);
        recordAdminLog($pdo, 'admin@renoarman.com', 'admin_login', 'auth', '0', 'Admin passcode login');
    } catch (Throwable $e) {
        // Non-blocking audit log on passcode sign-in
    }

    $token = issueAuthToken(0, 'admin@renoarman.com', 'admin', 'admin', 1);
    $csrfToken = deriveAdminCsrfToken($token);
    setAdminSessionCookie($token, 86400);

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $token,
        'csrf_token' => $csrfToken,
        'admin' => [
            'id' => 0,
            'username' => 'admin',
            'email' => 'admin@renoarman.com',
            'full_name' => 'RENOARMAN Admin',
            'role' => 'admin',
        ],
    ], 200);
}

if ($identifier === '' || strlen($identifier) > 191 || $password === '' || strlen($password) > 128) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'لطفاً نام کاربری (یا ایمیل) و رمز عبور مدیریت را وارد کنید.',
            'Lütfen yönetici kullanıcı adınızı (veya e-postanızı) ve şifrenizi giriniz.',
            'Please enter your administrator username (or email) and password.'
        ),
    ], 422);
}

try {
    try {
        $pdo = getDbConnection();
    } catch (PDOException $connErr) {
        error_log('[RENOARMAN api/admin/auth/login.php POST DB] ' . $connErr->getMessage());
        sendJson([
            'ok' => false,
            'success' => false,
            'db_error' => true,
            'error' => trMsg(
                $lang,
                'اتصال به دیتابیس MySQL برقرار نشد. لطفاً تنظیمات DB_HOST، DB_NAME، DB_USER و DB_PASS را در فایل .env هاست بررسی کنید.',
                'MySQL veritabanı bağlantısı kurulamadı. Lütfen sunucudaki .env dosyasında DB_HOST, DB_NAME, DB_USER ve DB_PASS ayarlarını kontrol edin.',
                'Unable to connect to MySQL. Please verify DB_HOST, DB_NAME, DB_USER, and DB_PASS in your server .env file.'
            ),
        ], 503);
    }

    ensureAdminSchema($pdo);

    // Mode B1: Dedicated `admin_users` table (primary Username + Password authentication)
    $adminStmt = $pdo->prepare(
        'SELECT id, username, email, full_name, password_hash, session_version,
                failed_login_attempts, locked_until, password_updated_at, last_login_at, created_at
         FROM admin_users
         WHERE username = :uname OR email = :email
         LIMIT 1'
    );
    $adminStmt->bindValue(':uname', $identifier, PDO::PARAM_STR);
    $adminStmt->bindValue(':email', $identifier, PDO::PARAM_STR);
    $adminStmt->execute();
    $adminUser = $adminStmt->fetch();

    if ($adminUser) {
        $lockedUntilRaw = $adminUser['locked_until'] ?? null;
        if (is_string($lockedUntilRaw) && $lockedUntilRaw !== '') {
            $lockedTs = strtotime($lockedUntilRaw . ' UTC');
            if ($lockedTs !== false && $lockedTs > time()) {
                $retrySec = max(1, $lockedTs - time());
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
                        'حساب مدیریت به دلیل تلاش‌های ناموفق متعدد موقتاً قفل شده است. لطفاً ' . $retryMin . ' دقیقه دیگر تلاش کنید.',
                        'Çok fazla başarısız deneme nedeniyle hesap geçici olarak kilitlendi. Lütfen ' . $retryMin . ' dakika sonra tekrar deneyin.',
                        'This admin account is temporarily locked due to repeated failed attempts. Try again in ' . $retryMin . ' minute(s).'
                    ),
                ], 429);
            }
        }

        if (!password_verify($password, (string) $adminUser['password_hash'])) {
            $nextAttempts = ((int) ($adminUser['failed_login_attempts'] ?? 0)) + 1;
            $shouldLock = $nextAttempts >= RENOARMAN_ADMIN_MAX_FAILED_ATTEMPTS;
            $failUpd = $pdo->prepare(
                'UPDATE admin_users
                 SET failed_login_attempts = :attempts,
                     locked_until = CASE WHEN :should_lock = 1 THEN DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) ELSE NULL END
                 WHERE id = :id'
            );
            $failUpd->execute([
                ':attempts' => $nextAttempts,
                ':should_lock' => $shouldLock ? 1 : 0,
                ':id' => (int) $adminUser['id'],
            ]);
            recordAdminLoginFailure($identifier);

            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'نام کاربری یا رمز عبور مدیریت صحیح نیست.',
                    'Yönetici kullanıcı adı veya şifre hatalı.',
                    'Invalid administrator username or password.'
                ),
            ], 401);
        }

        $pdo->beginTransaction();
        if (password_needs_rehash((string) $adminUser['password_hash'], PASSWORD_DEFAULT)) {
            $rehash = password_hash($password, PASSWORD_DEFAULT);
            $upd = $pdo->prepare(
                'UPDATE admin_users
                 SET password_hash = :hash, failed_login_attempts = 0, locked_until = NULL, last_login_at = CURRENT_TIMESTAMP
                 WHERE id = :id'
            );
            $upd->execute([':hash' => $rehash, ':id' => (int) $adminUser['id']]);
        } else {
            $upd = $pdo->prepare(
                'UPDATE admin_users
                 SET failed_login_attempts = 0, locked_until = NULL, last_login_at = CURRENT_TIMESTAMP
                 WHERE id = :id'
            );
            $upd->execute([':id' => (int) $adminUser['id']]);
        }

        $username = (string) $adminUser['username'];
        $adminEmail = (string) $adminUser['email'];
        $sessionVersion = max(1, (int) ($adminUser['session_version'] ?? 1));

        recordAdminLog(
            $pdo,
            $adminEmail,
            'admin_login',
            'auth',
            (string) $adminUser['id'],
            'Admin signed in (' . $username . ')'
        );
        $pdo->commit();

        clearAdminLoginFailures($identifier);

        $token = issueAuthToken((int) $adminUser['id'], $adminEmail, 'admin', $username, $sessionVersion);
        $csrfToken = deriveAdminCsrfToken($token);
        setAdminSessionCookie($token, 86400);

        sendJson([
            'ok' => true,
            'success' => true,
            'token' => $token,
            'csrf_token' => $csrfToken,
            'admin' => [
                'id' => (int) $adminUser['id'],
                'username' => $username,
                'email' => $adminEmail,
                'full_name' => (string) $adminUser['full_name'],
                'role' => 'admin',
                'password_updated_at' => (string) ($adminUser['password_updated_at'] ?? ''),
                'last_login_at' => gmdate('c'),
            ],
        ], 200);
    }

    // Mode B2: Fallback to `users` table with role='admin' or server ADMIN_EMAILS
    $stmt = $pdo->prepare(
        'SELECT id, full_name, mobile, full_address, email, password_hash, role, created_at
         FROM users
         WHERE email = :email
         LIMIT 1'
    );
    $stmt->bindValue(':email', $identifier, PDO::PARAM_STR);
    $stmt->execute();
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string) $user['password_hash'])) {
        recordAdminLoginFailure($identifier);
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'نام کاربری یا رمز عبور مدیریت صحیح نیست.',
                'Yönetici kullanıcı adı veya şifre hatalı.',
                'Invalid administrator username or password.'
            ),
        ], 401);
    }

    $isAdmin = (($user['role'] ?? 'customer') === 'admin') || isEmailConfiguredAdmin((string) $user['email']);
    if (!$isAdmin) {
        recordAdminLoginFailure($identifier);
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'این حساب کاربری فاقد سطح دسترسی مدیریت است.',
                'Bu kullanıcı hesabında yönetici yetkisi bulunmuyor.',
                'This account does not have administrator privileges.'
            ),
        ], 403);
    }

    if (password_needs_rehash((string) $user['password_hash'], PASSWORD_DEFAULT)) {
        $rehash = password_hash($password, PASSWORD_DEFAULT);
        $rehashStmt = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id');
        $rehashStmt->execute([':hash' => $rehash, ':id' => (int) $user['id']]);
    }

    clearAdminLoginFailures($identifier);
    $derivedUsername = normalizeAdminUsername(explode('@', strtolower((string) $user['email']))[0]);
    $user['role'] = 'admin';
    recordAdminLog($pdo, (string) $user['email'], 'admin_login', 'auth', (string) $user['id'], 'Admin signed in via users table');

    $token = issueAuthToken((int) $user['id'], (string) $user['email'], 'admin', $derivedUsername, 1);
    $csrfToken = deriveAdminCsrfToken($token);
    setAdminSessionCookie($token, 86400);

    $publicUser = formatPublicUser($user);
    $publicUser['username'] = $derivedUsername;

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $token,
        'csrf_token' => $csrfToken,
        'admin' => $publicUser,
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/auth/login.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در احراز هویت مدیر. لطفاً مجدداً تلاش کنید.',
            'Yönetici kimlik doğrulaması sırasında sunucu hatası oluştu.',
            'Unable to verify administrator credentials right now.'
        ),
    ], 500);
}
