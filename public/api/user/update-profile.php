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
        'شماره موبایل معتبر وارد کنید.',
        'Geçerli bir cep telefonu numarası giriniz.',
        'Enter a valid mobile number (10–15 digits).'
    );
}

if (mb_strlen($fullAddress) < 12) {
    $fieldErrors['fullAddress'] = trMsg(
        $lang,
        'لطفاً آدرس کامل پستی را حداقل در ۱۲ کاراکتر وارد کنید.',
        'Lütfen tam teslimat adresinizi giriniz (en az 12 karakter).',
        'Please enter your complete delivery address (minimum 12 characters).'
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
    $user = requireAuthenticatedUser($pdo, $lang);

    $stmt = $pdo->prepare(
        'UPDATE users
         SET full_name = :full_name,
             mobile = :mobile,
             full_address = :full_address
         WHERE id = :id'
    );
    $stmt->execute([
        ':full_name' => $fullName,
        ':mobile' => $mobile,
        ':full_address' => $fullAddress,
        ':id' => (int) $user['id'],
    ]);

    sendJson([
        'ok' => true,
        'user' => [
            'id' => (string) $user['id'],
            'fullName' => $fullName,
            'mobileNumber' => $mobile,
            'fullAddress' => $fullAddress,
            'email' => (string) $user['email'],
            'createdAt' => (string) $user['created_at'],
        ],
    ]);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطا در بروزرسانی پروفایل مشتری.',
            'Profil güncellenirken hata oluştu.',
            'Error updating customer profile.'
        ),
    ], 500);
}
