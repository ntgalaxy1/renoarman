<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — One-Time First-Run Admin Account Claim / Bootstrap
 * Route: POST /api/admin/auth/setup.php
 *
 * Atomically creates the initial hashed `admin_users` record ONLY when:
 *   1) No `ADMIN_PASSCODE` env secret is configured, AND
 *   2) Zero rows exist in `admin_users`, AND
 *   3) Zero users have `role = 'admin'`.
 * Locks itself permanently once claimed.
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

if (getServerEnv('ADMIN_PASSCODE', '') !== '') {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'راه‌اندازی اولیه غیرفعال است؛ رمز عبور مدیریت از طریق سرور تنظیم شده است.',
            'İlk kurulum kilitli; yönetici erişim kodu sunucuda tanımlı.',
            'Initial setup is locked because server administrator credentials are already configured.'
        ),
    ], 403);
}

$email = normalizeEmailInput($input['email'] ?? '');
$fullName = normalizeTextInput($input['full_name'] ?? 'RENOARMAN Admin', 120);
$password = is_string($input['password'] ?? null) ? $input['password'] : '';
$confirmPassword = is_string($input['confirm_password'] ?? null) ? $input['confirm_password'] : '';

$emailErr = validateEmailField($email, $lang);
if ($emailErr !== null) {
    sendJson(['ok' => false, 'success' => false, 'error' => $emailErr], 422);
}

$passErr = validatePasswordStrength($password, $lang);
if ($passErr !== null) {
    sendJson(['ok' => false, 'success' => false, 'error' => $passErr], 422);
}

if ($confirmPassword !== '' && !hash_equals($password, $confirmPassword)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'رمز عبور جدید و تکرار آن یکسان نیستند.',
            'Şifre ve şifre tekrarı eşleşmiyor.',
            'Password and confirmation do not match.'
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    ensureAdminSchema($pdo);

    $pdo->beginTransaction();

    $adminCount = (int) $pdo->query('SELECT COUNT(*) FROM admin_users FOR UPDATE')->fetchColumn();
    $roleAdminCount = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
    if ($adminCount > 0 || $roleAdminCount > 0) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'حساب مدیر قبلاً ثبت شده است. لطفاً وارد شوید.',
                'Yönetici hesabı zaten oluşturulmuş. Lütfen giriş yapın.',
                'An administrator account has already been initialized. Please sign in.'
            ),
        ], 409);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $stmt = $pdo->prepare(
        'INSERT INTO admin_users (email, full_name, password_hash, password_updated_at)
         VALUES (:email, :full_name, :password_hash, CURRENT_TIMESTAMP)'
    );
    $stmt->execute([
        ':email' => $email,
        ':full_name' => $fullName !== '' ? $fullName : 'RENOARMAN Admin',
        ':password_hash' => $hash,
    ]);
    $adminId = (int) $pdo->lastInsertId();

    recordAdminLog($pdo, $email, 'admin_setup', 'auth', (string) $adminId, 'Initial administrator account claimed');
    $pdo->commit();

    $token = issueAuthToken($adminId, $email, 'admin');

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $token,
        'message' => trMsg(
            $lang,
            'حساب مدیریت با موفقیت ایجاد و فعال شد.',
            'Yönetici hesabı başarıyla oluşturuldu.',
            'Administrator account created successfully.'
        ),
        'admin' => [
            'id' => $adminId,
            'email' => $email,
            'full_name' => $fullName !== '' ? $fullName : 'RENOARMAN Admin',
            'role' => 'admin',
        ],
    ], 201);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/auth/setup.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ایجاد حساب مدیریت.',
            'Yönetici hesabı oluşturulurken sunucu hatası oluştu.',
            'Server error while initializing administrator account.'
        ),
    ], 500);
}
