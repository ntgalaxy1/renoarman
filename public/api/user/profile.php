<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$lang = getActiveLang($_GET);

try {
    $pdo = getDbConnection();
    $user = requireAuthenticatedUser($pdo, $lang);

    sendJson([
        'ok' => true,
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
            'خطا در دریافت اطلاعات پروفایل.',
            'Profil bilgileri alınırken hata oluştu.',
            'Failed to load customer profile.'
        ),
    ], 500);
}
