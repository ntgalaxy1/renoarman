<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Customer Password Reset Endpoint
 * Route: POST /api/admin/users/reset-password.php
 *
 * Allows an authenticated admin to set a new temporary password for a customer.
 * Stores strictly password_hash(..., PASSWORD_DEFAULT) in MySQL, updates
 * password_updated_at, and records an audit log entry.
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

$userId = parsePositiveIntId($input['user_id'] ?? ($input['id'] ?? null));
$newPassword = is_string($input['new_password'] ?? null) ? $input['new_password'] : '';

if ($userId === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'شناسه معتبر کاربر الزامی است.', 'Geçerli kullanıcı kimliği zorunludur.', 'Valid user_id is required.'),
    ], 422);
}

$passErr = validatePasswordStrength($newPassword, $lang);
if ($passErr !== null) {
    sendJson(['ok' => false, 'success' => false, 'error' => $passErr], 422);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    $checkStmt = $pdo->prepare('SELECT id, email, full_name FROM users WHERE id = :id LIMIT 1 FOR UPDATE');
    $checkStmt->execute([':id' => $userId]);
    $user = $checkStmt->fetch();

    if (!$user) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg($lang, 'کاربر مورد نظر یافت نشد.', 'Kullanıcı bulunamadı.', 'Customer account not found.'),
        ], 404);
    }

    $hash = password_hash($newPassword, PASSWORD_DEFAULT);
    $updStmt = $pdo->prepare(
        'UPDATE users
         SET password_hash = :hash, password_updated_at = CURRENT_TIMESTAMP
         WHERE id = :id'
    );
    $updStmt->execute([':hash' => $hash, ':id' => $userId]);

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'reset_user_password',
        'user',
        (string) $userId,
        'Admin reset password for ' . (string) $user['email']
    );

    $pdo->commit();

    sendJson([
        'ok' => true,
        'success' => true,
        'user_id' => (string) $userId,
        'password_status' => 'hashed_secure',
        'password_updated_at' => gmdate('c'),
        'message' => trMsg(
            $lang,
            'رمز عبور موقت جدید با موفقیت به صورت امن (هش‌شده) ثبت شد.',
            'Yeni geçici şifre güvenli (hashlenmiş) olarak kaydedildi.',
            'New temporary password has been hashed and saved.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/users/reset-password.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در بازنشانی رمز عبور کاربر.',
            'Kullanıcı şifresi sıfırlanırken sunucu hatası oluştu.',
            'Server error while resetting customer password.'
        ),
    ], 500);
}
