<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Get Live Exchange Rates Endpoint
 * Route: GET /api/admin/rates/get.php
 *
 * Protected by requireAdminUser(). Returns authoritative persisted settings
 * plus live exchange rate snapshot.
 */

require_once __DIR__ . '/../../rates_service.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET, OPTIONS');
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
    requireAdminUser($pdo, $lang);

    $forceRefresh = isset($_GET['refresh']) && in_array((string) $_GET['refresh'], ['1', 'true', 'yes'], true);
    $rates = getLiveExchangeRates($pdo, $forceRefresh, true);

    sendJson([
        'ok' => true,
        'success' => true,
        'rates' => $rates,
    ], 200);
} catch (Throwable $e) {
    sendSafeDatabaseExceptionResponse(
        $e,
        $lang,
        'RENOARMAN api/admin/rates/get.php',
        'خطا در دریافت تنظیمات نرخ ارز.',
        'Döviz kuru ayarları yüklenirken hata oluştu.',
        'Unable to load admin exchange rate settings.'
    );
}
