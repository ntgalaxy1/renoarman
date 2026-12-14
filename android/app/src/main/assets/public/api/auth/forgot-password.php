<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Forgot Password / Reset Token Request Endpoint
 * Route: POST /api/auth/forgot-password.php
 *
 * Generates a cryptographically secure random_bytes(32) reset token, stores
 * only its SHA-256 digest + 15-minute expiry in MySQL (`password_resets`),
 * dispatches recovery notification via SMTP_FROM, and returns a uniform
 * non-enumerating response regardless of account existence.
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
if (validateEmailField($email, $lang) !== null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'لطفاً یک آدرس ایمیل معتبر وارد کنید.',
            'Lütfen geçerli bir e-posta adresi giriniz.',
            'Please enter a valid email address.'
        ),
    ], 422);
}

$uniformSuccessMessage = trMsg(
    $lang,
    'اگر حساب کاربری با این ایمیل ثبت شده باشد، کد بازیابی رمز عبور (معتبر به مدت ۱۵ دقیقه) به ایمیل شما ارسال شد.',
    'Bu e-posta adresiyle kayıtlı bir hesap varsa, 15 dakika geçerli şifre sıfırlama kodu e-posta adresinize gönderildi.',
    'If an account exists for this email address, a time-limited password reset token (valid for 15 minutes) has been sent.'
);

try {
    $pdo = getDbConnection();

    $stmt = $pdo->prepare('SELECT id, full_name, email FROM users WHERE email = :email LIMIT 1');
    $stmt->bindValue(':email', $email, PDO::PARAM_STR);
    $stmt->execute();
    $user = $stmt->fetch();

    $previewToken = null;

    if ($user) {
        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $userId = (int) $user['id'];

        $pdo->beginTransaction();

        // Invalidate any previously issued unused reset tokens for this user
        $invalidateStmt = $pdo->prepare(
            'UPDATE password_resets
             SET used_at = NOW()
             WHERE user_id = :user_id AND used_at IS NULL'
        );
        $invalidateStmt->bindValue(':user_id', $userId, PDO::PARAM_INT);
        $invalidateStmt->execute();

        // Persist ONLY the SHA-256 hash and 15-minute expiration timestamp in MySQL
        $insertStmt = $pdo->prepare(
            'INSERT INTO password_resets (user_id, email, token_hash, expires_at, created_at)
             VALUES (:user_id, :email, :token_hash, DATE_ADD(NOW(), INTERVAL 15 MINUTE), NOW())'
        );
        $insertStmt->bindValue(':user_id', $userId, PDO::PARAM_INT);
        $insertStmt->bindValue(':email', (string) $user['email'], PDO::PARAM_STR);
        $insertStmt->bindValue(':token_hash', $tokenHash, PDO::PARAM_STR);
        $insertStmt->execute();

        $pdo->commit();

        $mailDispatched = dispatchPasswordResetEmail(
            (string) $user['email'],
            (string) $user['full_name'],
            $rawToken,
            $lang
        );

        // Expose preview token ONLY when server explicitly enables dev/preview mail mode
        if (!$mailDispatched && isPreviewMailMode()) {
            $previewToken = $rawToken;
        }
    }

    $response = [
        'ok' => true,
        'success' => true,
        'message' => $uniformSuccessMessage,
    ];
    if ($previewToken !== null) {
        $response['previewResetToken'] = $previewToken;
    }

    sendJson($response, 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/auth/forgot-password.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در ارسال درخواست بازیابی رمز عبور. لطفاً مجدداً تلاش کنید.',
            'Şifre sıfırlama isteği işlenirken hata oluştu.',
            'Unable to process password reset request right now.'
        ),
    ], 500);
}
