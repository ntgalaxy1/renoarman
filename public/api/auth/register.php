<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Customer Registration Endpoint
 * Route: POST /api/auth/register.php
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

$fullName = normalizeTextInput($input['full_name'] ?? ($input['fullName'] ?? ''), 120);
$mobile = normalizeMobileInput($input['mobile'] ?? ($input['mobileNumber'] ?? ''));
$fullAddress = normalizeTextInput($input['full_address'] ?? ($input['fullAddress'] ?? ''), 500);
$email = normalizeEmailInput($input['email'] ?? '');
$password = is_string($input['password'] ?? null) ? $input['password'] : '';

$fieldErrors = [];

if (($err = validateFullNameField($fullName, $lang)) !== null) {
    $fieldErrors['fullName'] = $err;
}
if (($err = validateMobileField($mobile, $lang)) !== null) {
    $fieldErrors['mobileNumber'] = $err;
}
if (($err = validateAddressField($fullAddress, $lang)) !== null) {
    $fieldErrors['fullAddress'] = $err;
}
if (($err = validateEmailField($email, $lang)) !== null) {
    $fieldErrors['email'] = $err;
}
if (($err = validatePasswordStrength($password, $lang)) !== null) {
    $fieldErrors['password'] = $err;
}

if (!empty($fieldErrors)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'fieldErrors' => $fieldErrors,
        'error' => (string) reset($fieldErrors),
    ], 422);
}

try {
    $pdo = getDbConnection();

    $checkStmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
    $checkStmt->bindValue(':email', $email, PDO::PARAM_STR);
    $checkStmt->execute();

    if ($checkStmt->fetch()) {
        sendJson([
            'ok' => false,
            'success' => false,
            'fieldErrors' => [
                'email' => trMsg(
                    $lang,
                    'این آدرس ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود استفاده کنید.',
                    'Bu e-posta adresi zaten kayıtlı. Lütfen giriş sekmesini kullanın.',
                    'This email address is already registered. Please sign in instead.'
                ),
            ],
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
    $insertStmt->bindValue(':full_name', $fullName, PDO::PARAM_STR);
    $insertStmt->bindValue(':mobile', $mobile, PDO::PARAM_STR);
    $insertStmt->bindValue(':full_address', $fullAddress, PDO::PARAM_STR);
    $insertStmt->bindValue(':email', $email, PDO::PARAM_STR);
    $insertStmt->bindValue(':password_hash', $passwordHash, PDO::PARAM_STR);
    $insertStmt->execute();

    $userId = (int) $pdo->lastInsertId();
    $token = issueAuthToken($userId, $email);

    $userRecord = formatPublicUser([
        'id' => $userId,
        'full_name' => $fullName,
        'mobile' => $mobile,
        'full_address' => $fullAddress,
        'email' => $email,
        'created_at' => gmdate('c'),
    ]);

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $token,
        'user' => $userRecord,
    ], 201);
} catch (PDOException $e) {
    // Handle concurrent duplicate email insert safely via SQLSTATE 23000
    if ($e->getCode() === '23000') {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'این آدرس ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود استفاده کنید.',
                'Bu e-posta adresi zaten kayıtlı. Lütfen giriş sekmesini kullanın.',
                'This email address is already registered. Please sign in instead.'
            ),
        ], 409);
    }
    error_log('[RENOARMAN api/auth/register.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ثبت‌نام مشتری. لطفاً مجدداً تلاش کنید.',
            'Kayıt sırasında sunucu hatası oluştu. Lütfen tekrar deneyin.',
            'Server error while registering customer account.'
        ),
    ], 500);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/auth/register.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ثبت‌نام مشتری.',
            'Kayıt sırasında sunucu hatası oluştu.',
            'Server error while registering customer account.'
        ),
    ], 500);
}
