<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$input = readJsonInput();
$lang = getActiveLang($input);

$fullName = trim((string) ($input['full_name'] ?? ''));
$mobile = trim((string) ($input['mobile'] ?? ''));
$fullAddress = trim((string) ($input['full_address'] ?? ''));
$email = strtolower(trim((string) ($input['email'] ?? '')));
$password = (string) ($input['password'] ?? '');

$fieldErrors = [];

$nameWords = preg_split('/\s+/u', $fullName, -1, PREG_SPLIT_NO_EMPTY);
if (mb_strlen($fullName) < 4 || count($nameWords ?: []) < 2) {
    $fieldErrors['fullName'] = trMsg(
        $lang,
        'لطفاً اسم و فامیل کامل خود را (حداقل دو بخش) وارد کنید.',
        'Lütfen adınızı ve soyadınızı eksiksiz giriniz (en az iki kelime).',
        'Please enter your full first and last name (at least two words).'
    );
}

$cleanMobile = preg_replace('/[\s\-()]/', '', $mobile);
if (!preg_match('/^\+?[0-9]{10,15}$/', (string) $cleanMobile)) {
    $fieldErrors['mobileNumber'] = trMsg(
        $lang,
        'شماره موبایل معتبر وارد کنید (مثال: +989123456789 یا 09123456789).',
        'Geçerli bir cep telefonu numarası giriniz (Örn: +905321234567).',
        'Enter a valid mobile number with country or area code (10–15 digits).'
    );
}

if (mb_strlen($fullAddress) < 12) {
    $fieldErrors['fullAddress'] = trMsg(
        $lang,
        'لطفاً آدرس کامل پستی (شهر، خیابان، پلاک و واحد) را حداقل در ۱۲ کاراکتر وارد کنید.',
        'Lütfen mahalle, cadde, bina/daire ve ilçe/il bilgilerini içeren tam adresinizi giriniz (en az 12 karakter).',
        'Please enter your complete street, building/unit, and city address (minimum 12 characters).'
    );
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $fieldErrors['email'] = trMsg(
        $lang,
        'لطفاً یک آدرس ایمیل معتبر برای نام کاربری ورود وارد کنید.',
        'Lütfen giriş kullanıcı adınız için geçerli bir e-posta adresi giriniz.',
        'Please enter a valid email address to use as your login username.'
    );
}

if (strlen($password) < 8 || !preg_match('/[A-Za-z]/', $password) || !preg_match('/[0-9]/', $password)) {
    $fieldErrors['password'] = trMsg(
        $lang,
        'پسوورد باید حداقل ۸ کاراکتر و شامل حداقل یک حرف انگلیسی و یک عدد باشد.',
        'Şifre en az 8 karakter olmalı, en az bir harf ve bir rakam içermelidir.',
        'Password must be at least 8 characters and include at least one letter and one number.'
    );
}

if (!empty($fieldErrors)) {
    sendJson([
        'ok' => false,
        'fieldErrors' => $fieldErrors,
        'error' => reset($fieldErrors),
    ], 422);
}

try {
    $pdo = getDbConnection();

    $checkStmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
    $checkStmt->execute([':email' => $email]);
    if ($checkStmt->fetch()) {
        sendJson([
            'ok' => false,
            'error' => trMsg(
                $lang,
                'این آدرس ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود استفاده کنید.',
                'Bu e-posta adresi zaten kayıtlı. Lütfen giriş sekmesini kullanın.',
                'This email address is already registered. Please sign in instead.'
            ),
        ], 409);
    }

    $passwordHash = password_hash($password, PASSWORD_DEFAULT);

    $insertStmt = $pdo->prepare(
        'INSERT INTO users (full_name, mobile, full_address, email, password_hash, created_at)
         VALUES (:full_name, :mobile, :full_address, :email, :password_hash, NOW())'
    );
    $insertStmt->execute([
        ':full_name' => $fullName,
        ':mobile' => $mobile,
        ':full_address' => $fullAddress,
        ':email' => $email,
        ':password_hash' => $passwordHash,
    ]);

    $userId = (int) $pdo->lastInsertId();
    $token = issueAuthToken($userId, $email);

    sendJson([
        'ok' => true,
        'token' => $token,
        'user' => [
            'id' => (string) $userId,
            'fullName' => $fullName,
            'mobileNumber' => $mobile,
            'fullAddress' => $fullAddress,
            'email' => $email,
            'createdAt' => gmdate('c'),
        ],
    ], 201);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ثبت‌نام مشتری.',
            'Kayıt sırasında sunucu hatası oluştu.',
            'Server error while registering customer account.'
        ),
    ], 500);
}
