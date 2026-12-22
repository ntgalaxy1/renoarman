<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Public Live Exchange Rates Endpoint
 * Route: GET /api/rates.php
 *
 * Serves short-TTL cached live exchange rates for IRT/IRR, USD, and TRY,
 * recalculating TRY/IRT cross-rate dynamically whenever USD/IRT or USD/TRY updates.
 * Supports optional throttled manual refresh via `?refresh=1`.
 */

require_once __DIR__ . '/rates_service.php';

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

$forceRefresh = isset($_GET['refresh']) && in_array((string) $_GET['refresh'], ['1', 'true', 'yes'], true);

try {
    $pdo = getDbConnection();
    $rates = getLiveExchangeRates($pdo, $forceRefresh, false);

    header('Cache-Control: public, max-age=' . (int) ($rates['cache_ttl_seconds'] ?? 60));

    sendJson([
        'ok' => true,
        'success' => true,
        'rates' => $rates,
    ], 200);
} catch (Throwable $e) {
    sendSafeDatabaseExceptionResponse(
        $e,
        $lang,
        'RENOARMAN api/rates.php',
        'خطا در دریافت نرخ لحظه‌ای ارز.',
        'Canlı döviz kurları yüklenirken hata oluştu.',
        'Unable to load live exchange rates right now.'
    );
}
