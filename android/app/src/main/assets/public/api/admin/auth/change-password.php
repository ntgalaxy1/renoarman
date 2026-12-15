<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Password Change Endpoint
 * Route: POST /api/admin/auth/change-password.php
 *
 * Requires valid admin Bearer session, verifies current password, validates new
 * password strength & confirmation match, hashes via password_hash(..., PASSWORD_DEFAULT),
 * persists automatically to MySQL (`admin_users` / `users`), logs action, and
 * returns a refreshed session token.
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
    $adminEmail = strtolower((string) ($admin['email'] ?? 'admin@renoarman.com'));
    $adminSource = (string) ($admin['source'] ?? 'users');

    $pdo->beginTransaction();

    // Verify current password against the active admin credential source
    $verified = false;
    $existingAdminRow = null;

    $adminStmt = $pdo->prepare('SELECT id, email, full_name, password_hash FROM admin_users WHERE email = :email LIMIT 1 FOR UPDATE');
    $adminStmt->execute([':email' => $adminEmail]);
    $existingAdminRow = $adminStmt->fetch();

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
        $upd = $pdo->prepare(
            'UPDATE admin_users
             SET password_hash = :hash, password_updated_at = CURRENT_TIMESTAMP
             WHERE id = :id'
        );
        $upd->execute([':hash' => $newHash, ':id' => (int) $existingAdminRow['id']]);
        $targetAdminId = (int) $existingAdminRow['id'];
    } else {
        $ins = $pdo->prepare(
            'INSERT INTO admin_users (email, full_name, password_hash, password_updated_at)
             VALUES (:email, :full_name, :hash, CURRENT_TIMESTAMP)'
        );
        $ins->execute([
            ':email' => $adminEmail,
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
    $syncUserStmt->execute([':hash' => $newHash, ':email' => $adminEmail]);

    recordAdminLog($pdo, $adminEmail, 'change_admin_password', 'auth', (string) $targetAdminId, 'Admin password changed and hashed');
    $pdo->commit();

    $freshToken = issueAuthToken($targetAdminId, $adminEmail, 'admin');

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $freshToken,
        'password_updated_at' => gmdate('c'),
        'message' => trMsg(
            $lang,
            'رمز عبور پنل مدیریت با موفقیت تغییر یافت و نشست شما به‌روزرسانی شد.',
            'Yönetici paneli şifresi başarıyla güncellendi ve oturumunuz yenilendi.',
            'Admin password updated successfully and your session has been refreshed.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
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
