<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Complete Password Reset Endpoint
 * Route: POST /api/auth/reset-password.php
 *
 * Verifies the SHA-256 hashed reset token and expiry inside a PDO transaction,
 * updates users.password_hash via password_hash(..., PASSWORD_DEFAULT), and
 * invalidates all active reset tokens for that user atomically.
 */

require_once __DIR__ . '/../db.php';

$input = readJsonInput();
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
$rawToken = normalizeTextInput($input['reset_token'] ?? ($input['token'] ?? ''), 128);
$newPassword = is_string($input['new_password'] ?? null)
    ? $input['new_password']
    : (is_string($input['password'] ?? null) ? $input['password'] : '');

if (validateEmailField($email, $lang) !== null || $rawToken === '') {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'آدرس ایمیل معتبر و توکن بازیابی الزامی است.',
            'Geçerli e-posta adresi ve sıfırlama kodu zorunludur.',
            'A valid email address and password reset token are required.'
        ),
    ], 422);
}

if (($pwdErr = validatePasswordStrength($newPassword, $lang)) !== null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => $pwdErr,
    ], 422);
}

try {
    $pdo = getDbConnection();
    $tokenHash = hash('sha256', $rawToken);

    $pdo->beginTransaction();

    $stmt = $pdo->prepare(
        'SELECT id, user_id, token_hash
         FROM password_resets
         WHERE email = :email
           AND token_hash = :token_hash
           AND used_at IS NULL
           AND expires_at >= NOW()
         LIMIT 1
         FOR UPDATE'
    );
    $stmt->bindValue(':email', $email, PDO::PARAM_STR);
    $stmt->bindValue(':token_hash', $tokenHash, PDO::PARAM_STR);
    $stmt->execute();
    $resetRow = $stmt->fetch();

    if (!$resetRow || !hash_equals((string) $resetRow['token_hash'], $tokenHash)) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'کد بازیابی نامعتبر یا منقضی شده است. لطفاً مجدداً درخواست کد بازیابی دهید.',
                'Sıfırlama kodu geçersiz veya süresi dolmuş. Lütfen yeni bir kod isteyin.',
                'Invalid or expired password reset token. Please request a new reset token.'
            ),
        ], 400);
    }

    $userId = (int) $resetRow['user_id'];
    $newPasswordHash = password_hash($newPassword, PASSWORD_DEFAULT);

    $updUser = $pdo->prepare(
        'UPDATE users
         SET password_hash = :password_hash
         WHERE id = :user_id'
    );
    $updUser->bindValue(':password_hash', $newPasswordHash, PDO::PARAM_STR);
    $updUser->bindValue(':user_id', $userId, PDO::PARAM_INT);
    $updUser->execute();

    $invalidate = $pdo->prepare(
        'UPDATE password_resets
         SET used_at = NOW()
         WHERE user_id = :user_id AND used_at IS NULL'
    );
    $invalidate->bindValue(':user_id', $userId, PDO::PARAM_INT);
    $invalidate->execute();

    $pdo->commit();

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'پسوورد حساب شما با موفقیت تغییر یافت. اکنون می‌توانید با ایمیل و پسوورد جدید وارد شوید.',
            'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.',
            'Your password has been updated successfully. You may now sign in with your new password.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/auth/reset-password.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در بروزرسانی پسوورد. لطفاً مجدداً تلاش کنید.',
            'Şifre güncellenirken sunucu hatası oluştu.',
            'Unable to reset password right now. Please try again.'
        ),
    ], 500);
}
