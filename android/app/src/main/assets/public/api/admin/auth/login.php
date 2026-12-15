<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Authentication & Setup Status Endpoint
 * Routes:
 *   GET  /api/admin/auth/login.php  -> returns whether first-run admin setup is required
 *   POST /api/admin/auth/login.php  -> verifies admin credentials and issues signed Bearer token
 */

require_once __DIR__ . '/../../db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$input = $method === 'POST' ? readRequestPayload() : $_GET;
$lang = getActiveLang($input);

if ($method === 'GET') {
    try {
        $pdo = getDbConnection();
        ensureAdminSchema($pdo);

        $hasPasscode = getServerEnv('ADMIN_PASSCODE', '') !== '';
        $adminUsersCount = (int) $pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
        $roleAdminCount = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
        $needsSetup = !$hasPasscode && $adminUsersCount === 0 && $roleAdminCount === 0;

        sendJson([
            'ok' => true,
            'success' => true,
            'needs_setup' => $needsSetup,
            'passcode_enabled' => $hasPasscode,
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

$email = normalizeEmailInput($input['email'] ?? '');
$password = is_string($input['password'] ?? null) ? $input['password'] : '';
$passcode = is_string($input['passcode'] ?? null) ? $input['passcode'] : '';

// Mode A: Server-configured ADMIN_PASSCODE sign-in (strictly server-side env, never hardcoded)
if ($passcode !== '' && $email === '') {
    $expectedPasscode = getServerEnv('ADMIN_PASSCODE', '');
    if ($expectedPasscode === '' || strlen($passcode) > 128 || !hash_equals($expectedPasscode, $passcode)) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'رمز عبور مدیریت نامعتبر است.',
                'Yönetici erişim kodu geçersiz.',
                'Invalid administrator passcode.'
            ),
        ], 401);
    }

    try {
        $pdo = getDbConnection();
        ensureAdminSchema($pdo);
        recordAdminLog($pdo, 'admin@renoarman.com', 'admin_login', 'auth', '0', 'Admin passcode login');
    } catch (Throwable $e) {
        // Non-blocking audit log on passcode sign-in
    }

    $token = issueAuthToken(0, 'admin@renoarman.com', 'admin');
    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $token,
        'admin' => [
            'id' => 0,
            'email' => 'admin@renoarman.com',
            'full_name' => 'RENOARMAN Admin',
            'role' => 'admin',
        ],
    ], 200);
}

if (validateEmailField($email, $lang) !== null || $password === '' || strlen($password) > 128) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'لطفاً ایمیل و رمز عبور حساب مدیریت را وارد کنید.',
            'Lütfen yönetici e-posta adresinizi ve şifrenizi giriniz.',
            'Please enter your administrator email and password.'
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    ensureAdminSchema($pdo);

    // Mode B1: Dedicated `admin_users` table (primary admin authentication)
    $adminStmt = $pdo->prepare(
        'SELECT id, email, full_name, password_hash, password_updated_at, created_at
         FROM admin_users
         WHERE email = :email
         LIMIT 1'
    );
    $adminStmt->bindValue(':email', $email, PDO::PARAM_STR);
    $adminStmt->execute();
    $adminUser = $adminStmt->fetch();

    if ($adminUser) {
        if (!password_verify($password, (string) $adminUser['password_hash'])) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'ایمیل یا رمز عبور مدیریت صحیح نیست.',
                    'Yönetici e-posta adresi veya şifre hatalı.',
                    'Invalid administrator email or password.'
                ),
            ], 401);
        }

        if (password_needs_rehash((string) $adminUser['password_hash'], PASSWORD_DEFAULT)) {
            $rehash = password_hash($password, PASSWORD_DEFAULT);
            $upd = $pdo->prepare('UPDATE admin_users SET password_hash = :hash WHERE id = :id');
            $upd->execute([':hash' => $rehash, ':id' => (int) $adminUser['id']]);
        }

        recordAdminLog($pdo, (string) $adminUser['email'], 'admin_login', 'auth', (string) $adminUser['id'], 'Admin signed in');
        $token = issueAuthToken((int) $adminUser['id'], (string) $adminUser['email'], 'admin');

        sendJson([
            'ok' => true,
            'success' => true,
            'token' => $token,
            'admin' => [
                'id' => (int) $adminUser['id'],
                'email' => (string) $adminUser['email'],
                'full_name' => (string) $adminUser['full_name'],
                'role' => 'admin',
                'password_updated_at' => (string) ($adminUser['password_updated_at'] ?? ''),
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
    $stmt->bindValue(':email', $email, PDO::PARAM_STR);
    $stmt->execute();
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string) $user['password_hash'])) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'ایمیل یا رمز عبور مدیریت صحیح نیست.',
                'Yönetici e-posta adresi veya şifre hatalı.',
                'Invalid administrator email or password.'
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

    $user['role'] = 'admin';
    recordAdminLog($pdo, (string) $user['email'], 'admin_login', 'auth', (string) $user['id'], 'Admin signed in via users table');
    $token = issueAuthToken((int) $user['id'], (string) $user['email'], 'admin');

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $token,
        'admin' => formatPublicUser($user),
    ], 200);
} catch (Throwable $e) {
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
