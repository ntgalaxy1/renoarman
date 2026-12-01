<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$input = readJsonInput();
$lang = getActiveLang($input);

$email = strtolower(trim((string) ($input['email'] ?? '')));
$resetToken = strtoupper(trim((string) ($input['reset_token'] ?? '')));
$newPassword = (string) ($input['new_password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $resetToken === '') {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'ایمیل و کد بازیابی الزامی است.',
            'E-posta adresi ve sıfırlama kodu zorunludur.',
            'Registered email and reset token are required.'
        ),
    ], 422);
}

if (strlen($newPassword) < 8 || !preg_match('/[A-Za-z]/', $newPassword) || !preg_match('/[0-9]/', $newPassword)) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'پسوورد جدید باید حداقل ۸ کاراکتر و شامل حرف و عدد باشد.',
            'Yeni şifre en az 8 karakter olmalı, harf ve rakam içermelidir.',
            'New password must be at least 8 characters with at least one letter and one number.'
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        'SELECT id, reset_token, reset_expires_at
         FROM users
         WHERE email = :email
           AND reset_token IS NOT NULL
           AND reset_expires_at >= NOW()
         LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($resetToken, (string) $user['reset_token'])) {
        sendJson([
            'ok' => false,
            'error' => trMsg(
                $lang,
                'کد بازیابی نامعتبر یا منقضی شده است.',
                'Sıfırlama kodu geçersiz veya süresi dolmuş.',
                'Invalid or expired password reset token.'
            ),
        ], 400);
    }

    $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
    $upd = $pdo->prepare(
        'UPDATE users
         SET password_hash = :hash,
             reset_token = NULL,
             reset_expires_at = NULL
         WHERE id = :id'
    );
    $upd->execute([
        ':hash' => $newHash,
        ':id' => (int) $user['id'],
    ]);

    sendJson([
        'ok' => true,
        'message' => trMsg(
            $lang,
            'پسوورد حساب شما با موفقیت تغییر یافت. اکنون می‌توانید وارد شوید.',
            'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.',
            'Your password has been reset. You may now sign in with your Email and new password.'
        ),
    ]);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطا در بروزرسانی پسوورد.',
            'Şifre güncellenirken sunucu hatası oluştu.',
            'Server error while resetting password.'
        ),
    ], 500);
}
