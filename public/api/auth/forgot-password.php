<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$input = readJsonInput();
$lang = getActiveLang($input);
$email = strtolower(trim((string) ($input['email'] ?? '')));

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'لطفاً آدرس ایمیل ثبت‌شده خود را به درستی وارد کنید.',
            'Lütfen kayıtlı e-posta adresinizi doğru giriniz.',
            'Please enter a valid registered email address.'
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare('SELECT id, full_name, email FROM users WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user) {
        sendJson([
            'ok' => false,
            'error' => trMsg(
                $lang,
                'حساب کاربری با این آدرس ایمیل یافت نشد.',
                'Bu e-posta adresine ait kayıtlı bir müşteri hesabı bulunamadı.',
                'No registered customer account found with this email address.'
            ),
        ], 404);
    }

    // Generate 6-character uppercase alphanumeric recovery code
    $rawToken = strtoupper(bin2hex(random_bytes(3)));
    $hashedToken = password_hash($rawToken, PASSWORD_DEFAULT);

    $upd = $pdo->prepare(
        'UPDATE users
         SET reset_token = :token,
             reset_expires_at = DATE_ADD(NOW(), INTERVAL 15 MINUTE)
         WHERE id = :id'
    );
    $upd->execute([
        ':token' => $hashedToken,
        ':id' => (int) $user['id'],
    ]);

    // Dispatch recovery email via cPanel mail() / configured SMTP
    $fromEmail = getenv('SMTP_FROM') ?: 'no-reply@renoparts.example.com';
    $subject = 'RenoParts Direct - Password Reset Code';
    $body = sprintf(
        "Hello %s,\n\nYour RenoParts Direct password recovery code is: %s\nThis code expires in 15 minutes.\n",
        (string) $user['full_name'],
        $rawToken
    );
    @mail($email, $subject, $body, 'From: ' . $fromEmail . "\r\nContent-Type: text/plain; charset=UTF-8");

    sendJson([
        'ok' => true,
        'message' => trMsg(
            $lang,
            'کد بازیابی پسوورد به ایمیل شما ارسال شد.',
            'Şifre sıfırlama kodu e-posta adresinize gönderildi.',
            'Password reset token has been sent to your registered email address.'
        ),
    ]);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطا در ارسال کد بازیابی پسوورد.',
            'Şifre sıfırlama işlemi sırasında hata oluştu.',
            'Server error while initiating password recovery.'
        ),
    ], 500);
}
