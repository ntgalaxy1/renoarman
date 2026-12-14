<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Customer Login Endpoint
 * Route: POST /api/auth/login.php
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
$password = is_string($input['password'] ?? null) ? $input['password'] : '';

if (validateEmailField($email, $lang) !== null || $password === '' || strlen($password) > 128) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'لطفاً ایمیل معتبر (نام کاربری) و پسوورد خود را وارد کنید.',
            'Lütfen geçerli e-posta adresinizi ve şifrenizi giriniz.',
            'Please enter your registered email username and password.'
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
                'ایمیل (نام کاربری) یا پسوورد وارد شده صحیح نیست.',
                'E-posta (kullanıcı adı) veya şifre hatalı.',
                'Invalid email username or password.'
            ),
        ], 401);
    }

    // Transparently upgrade password digest if PHP default algorithm/cost improves
    if (password_needs_rehash((string) $user['password_hash'], PASSWORD_DEFAULT)) {
        $rehash = password_hash($password, PASSWORD_DEFAULT);
        $rehashStmt = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id');
        $rehashStmt->bindValue(':hash', $rehash, PDO::PARAM_STR);
        $rehashStmt->bindValue(':id', (int) $user['id'], PDO::PARAM_INT);
        $rehashStmt->execute();
    }

    $resolvedRole = (($user['role'] ?? 'customer') === 'admin' || isEmailConfiguredAdmin((string) $user['email']))
        ? 'admin'
        : 'customer';
    $user['role'] = $resolvedRole;
    $token = issueAuthToken((int) $user['id'], (string) $user['email'], $resolvedRole);

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $token,
        'user' => formatPublicUser($user),
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/auth/login.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در ارتباط با پایگاه داده. لطفاً دوباره تلاش کنید.',
            'Veritabanı bağlantı hatası. Lütfen tekrar deneyin.',
            'Unable to sign in right now. Please try again shortly.'
        ),
    ], 500);
}
