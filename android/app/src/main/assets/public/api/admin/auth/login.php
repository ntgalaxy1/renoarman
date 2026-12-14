<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Authentication Endpoint
 * Route: POST /api/admin/auth/login.php
 *
 * Issues an HMAC-SHA256 signed admin Bearer token via either:
 * 1) Registered MySQL `users` email + password where `role = 'admin'` or
 *    the email is listed in server-only `ADMIN_EMAILS`, OR
 * 2) Server-only `ADMIN_PASSCODE` (verified with constant-time `hash_equals`).
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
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

// Mode B: Database user email + password with admin role check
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
        $rehashStmt->bindValue(':hash', $rehash, PDO::PARAM_STR);
        $rehashStmt->bindValue(':id', (int) $user['id'], PDO::PARAM_INT);
        $rehashStmt->execute();
    }

    $user['role'] = 'admin';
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
