<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Password Change Endpoint
 * Route: POST /api/admin/auth/change-password.php
 *
 * Requires valid admin session + CSRF verification, verifies current password,
 * validates new password strength & confirmation match, updates `password_hash`
 * with `password_hash(..., PASSWORD_DEFAULT)` atomically in MySQL, increments
 * `session_version` to revoke older sessions, logs to `admin_logs`, and refreshes
 * the HttpOnly/Secure/SameSite=Lax cookie + Bearer/CSRF tokens.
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

$currentPassword = is_string($input['current_password'] ?? null) ? $input['current_password'] : '';
$newPassword = is_string($input['new_password'] ?? null) ? $input['new_password'] : '';
$confirmPassword = is_string($input['confirm_password'] ?? null) ? $input['confirm_password'] : '';

if ($currentPassword === '' || strlen($currentPassword) > 128) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'وارد کردن رمز عبور فعلی الزامی است.',
            'Mevcut şifrenizi girmeniz zorunludur.',
            'Current password is required.'
        ),
    ], 422);
}

$passErr = validatePasswordStrength($newPassword, $lang);
if ($passErr !== null) {
    sendJson(['ok' => false, 'success' => false, 'error' => $passErr], 422);
}

if (!hash_equals($newPassword, $confirmPassword)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'رمز عبور جدید و تکرار آن مطابقت ندارند.',
            'Yeni şifre ile şifre onayı eşleşmiyor.',
            'New password and confirmation do not match.'
        ),
    ], 422);
}

if (hash_equals($currentPassword, $newPassword)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.',
            'Yeni şifre mevcut şifreden farklı olmalıdır.',
            'New password must be different from your current password.'
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);
    $adminId = (int) ($admin['id'] ?? 0);
    $adminUsername = normalizeAdminUsername($admin['username'] ?? 'admin');
    $adminEmail = strtolower((string) ($admin['email'] ?? 'admin@renoarman.com'));
    $adminSource = (string) ($admin['source'] ?? 'users');

    $pdo->beginTransaction();

    $verified = false;
    $existingAdminRow = null;

    if ($adminId > 0) {
        $adminStmt = $pdo->prepare(
            'SELECT id, username, email, full_name, password_hash, session_version
             FROM admin_users
             WHERE id = :id
             LIMIT 1 FOR UPDATE'
        );
        $adminStmt->execute([':id' => $adminId]);
        $existingAdminRow = $adminStmt->fetch();
    }
    if (!$existingAdminRow) {
        $adminStmt = $pdo->prepare(
            'SELECT id, username, email, full_name, password_hash, session_version
             FROM admin_users
             WHERE email = :email OR username = :username
             LIMIT 1 FOR UPDATE'
        );
        $adminStmt->execute([':email' => $adminEmail, ':username' => $adminUsername]);
        $existingAdminRow = $adminStmt->fetch();
    }

    if ($existingAdminRow && password_verify($currentPassword, (string) $existingAdminRow['password_hash'])) {
        $verified = true;
    } elseif ($adminSource === 'passcode') {
        $expectedPasscode = getServerEnv('ADMIN_PASSCODE', '');
        if ($expectedPasscode !== '' && hash_equals($expectedPasscode, $currentPassword)) {
            $verified = true;
        }
    } else {
        $userStmt = $pdo->prepare('SELECT id, password_hash FROM users WHERE email = :email LIMIT 1 FOR UPDATE');
        $userStmt->execute([':email' => $adminEmail]);
        $userRow = $userStmt->fetch();
        if ($userRow && password_verify($currentPassword, (string) $userRow['password_hash'])) {
            $verified = true;
        }
    }

    if (!$verified) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'رمز عبور فعلی واردشده صحیح نیست.',
                'Girilen mevcut şifre hatalı.',
                'Current password is incorrect.'
            ),
        ], 401);
    }

    $newHash = password_hash($newPassword, PASSWORD_DEFAULT);

    if ($existingAdminRow) {
        $nextSessionVersion = max(1, (int) ($existingAdminRow['session_version'] ?? 1)) + 1;
        $upd = $pdo->prepare(
            'UPDATE admin_users
             SET password_hash = :hash,
                 session_version = :sv,
                 failed_login_attempts = 0,
                 locked_until = NULL,
                 password_updated_at = CURRENT_TIMESTAMP
             WHERE id = :id'
        );
        $upd->execute([
            ':hash' => $newHash,
            ':sv' => $nextSessionVersion,
            ':id' => (int) $existingAdminRow['id'],
        ]);
        $targetAdminId = (int) $existingAdminRow['id'];
        $targetUsername = (string) $existingAdminRow['username'];
        $targetEmail = (string) $existingAdminRow['email'];
    } else {
        $nextSessionVersion = 1;
        $targetUsername = $adminUsername !== '' ? $adminUsername : 'admin';
        $targetEmail = $adminEmail;
        $ins = $pdo->prepare(
            'INSERT INTO admin_users (username, email, full_name, password_hash, session_version, password_updated_at)
             VALUES (:username, :email, :full_name, :hash, 1, CURRENT_TIMESTAMP)'
        );
        $ins->execute([
            ':username' => $targetUsername,
            ':email' => $targetEmail,
            ':full_name' => (string) ($admin['full_name'] ?? 'RENOARMAN Admin'),
            ':hash' => $newHash,
        ]);
        $targetAdminId = (int) $pdo->lastInsertId();
    }

    // Keep matching users.password_hash synchronized if admin also has a users row
    $syncUserStmt = $pdo->prepare(
        'UPDATE users
         SET password_hash = :hash, password_updated_at = CURRENT_TIMESTAMP
         WHERE email = :email'
    );
    $syncUserStmt->execute([':hash' => $newHash, ':email' => $targetEmail]);

    recordAdminLog(
        $pdo,
        $targetEmail,
        'change_admin_password',
        'auth',
        (string) $targetAdminId,
        'Admin password changed, hashed, and older sessions revoked'
    );
    $pdo->commit();

    $freshToken = issueAuthToken($targetAdminId, $targetEmail, 'admin', $targetUsername, $nextSessionVersion);
    $freshCsrf = deriveAdminCsrfToken($freshToken);
    setAdminSessionCookie($freshToken, 86400);

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $freshToken,
        'csrf_token' => $freshCsrf,
        'password_updated_at' => gmdate('c'),
        'message' => trMsg(
            $lang,
            'رمز عبور پنل مدیریت با موفقیت تغییر یافت و نشست‌های قبلی لغو شدند.',
            'Yönetici paneli şifresi başarıyla güncellendi ve eski oturumlar sonlandırıldı.',
            'Admin password updated successfully and older sessions have been invalidated.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($e instanceof PDOException) {
        sendSafeDatabaseExceptionResponse($e, $lang, 'api/admin/auth/change-password.php');
    }
    error_log('[RENOARMAN api/admin/auth/change-password.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در تغییر رمز عبور مدیریت.',
            'Yönetici şifresi değiştirilirken sunucu hatası oluştu.',
            'Server error while changing admin password.'
        ),
    ], 500);
}
