<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$input = readJsonInput();
$lang = getActiveLang($input);

$email = strtolower(trim((string) ($input['email'] ?? '')));
$password = (string) ($input['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'لطفاً ایمیل (نام کاربری) و پسوورد خود را وارد کنید.',
            'Lütfen e-posta adresinizi ve şifrenizi giriniz.',
            'Please enter your registered email username and password.'
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        'SELECT id, full_name, mobile, full_address, email, password_hash, created_at
         FROM users WHERE email = :email LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string) $user['password_hash'])) {
        sendJson([
            'ok' => false,
            'error' => trMsg(
                $lang,
                'ایمیل (نام کاربری) یا پسوورد وارد شده صحیح نیست.',
                'E-posta (kullanıcı adı) veya şifre hatalı.',
                'Invalid email username or password.'
            ),
        ], 401);
    }

    $token = issueAuthToken((int) $user['id'], (string) $user['email']);

    sendJson([
        'ok' => true,
        'token' => $token,
        'user' => [
            'id' => (string) $user['id'],
            'fullName' => (string) $user['full_name'],
            'mobileNumber' => (string) $user['mobile'],
            'fullAddress' => (string) $user['full_address'],
            'email' => (string) $user['email'],
            'createdAt' => (string) $user['created_at'],
        ],
    ]);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطا در ارتباط با پایگاه داده.',
            'Veritabanı bağlantı hatası.',
            'Database error during authentication.'
        ),
    ], 500);
}
