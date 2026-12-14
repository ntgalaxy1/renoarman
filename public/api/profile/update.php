<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Authenticated Customer Profile Endpoint
 * Route: GET / POST /api/profile/update.php
 *
 * - GET:  Returns the authenticated customer's profile record.
 * - POST: Validates and persists full_name, mobile, and full_address in MySQL
 *         while keeping the email login username strictly read-only.
 */

require_once __DIR__ . '/../db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$input = $method === 'POST' ? readJsonInput() : $_GET;
$lang = getActiveLang(is_array($input) ? $input : []);

if ($method !== 'GET' && $method !== 'POST') {
    header('Allow: GET, POST, OPTIONS');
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

try {
    $pdo = getDbConnection();
    $user = requireAuthenticatedUser($pdo, $lang);

    if ($method === 'GET') {
        sendJson([
            'ok' => true,
            'success' => true,
            'user' => formatPublicUser($user),
        ], 200);
    }

    $fullName = normalizeTextInput($input['full_name'] ?? ($input['fullName'] ?? ''), 120);
    $mobile = normalizeMobileInput($input['mobile'] ?? ($input['mobileNumber'] ?? ''));
    $fullAddress = normalizeTextInput($input['full_address'] ?? ($input['fullAddress'] ?? ''), 500);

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

    if (!empty($fieldErrors)) {
        sendJson([
            'ok' => false,
            'success' => false,
            'fieldErrors' => $fieldErrors,
            'error' => (string) reset($fieldErrors),
        ], 422);
    }

    $userId = (int) $user['id'];
    $stmt = $pdo->prepare(
        'UPDATE users
         SET full_name = :full_name,
             mobile = :mobile,
             full_address = :full_address
         WHERE id = :id'
    );
    $stmt->bindValue(':full_name', $fullName, PDO::PARAM_STR);
    $stmt->bindValue(':mobile', $mobile, PDO::PARAM_STR);
    $stmt->bindValue(':full_address', $fullAddress, PDO::PARAM_STR);
    $stmt->bindValue(':id', $userId, PDO::PARAM_INT);
    $stmt->execute();

    $updatedUser = formatPublicUser([
        'id' => $userId,
        'full_name' => $fullName,
        'mobile' => $mobile,
        'full_address' => $fullAddress,
        'email' => (string) $user['email'],
        'created_at' => (string) $user['created_at'],
    ]);

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'اطلاعات پروفایل شما با موفقیت ذخیره شد.',
            'Profil bilgileriniz başarıyla güncellendi.',
            'Your profile has been updated successfully.'
        ),
        'user' => $updatedUser,
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/profile/update.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در بروزرسانی پروفایل مشتری.',
            'Profil güncellenirken hata oluştu.',
            'Unable to update customer profile right now.'
        ),
    ], 500);
}
