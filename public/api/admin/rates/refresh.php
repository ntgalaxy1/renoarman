<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Force-Refresh Live Exchange Rates Endpoint
 * Route: POST /api/admin/rates/refresh.php
 *
 * Protected by requireAdminUser(). Clears the short-TTL cache, fetches fresh live
 * USD/TRY (and optional configured HTTPS USD/IRT feed), persists refreshed rates
 * into MySQL `currency_settings` inside a transaction, and logs the action.
 */

require_once __DIR__ . '/../../rates_service.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (!in_array(($_SERVER['REQUEST_METHOD'] ?? ''), ['POST', 'GET'], true)) {
    header('Allow: POST, GET, OPTIONS');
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
    $admin = requireAdminUser($pdo, $lang);
    $adminEmail = (string) ($admin['email'] ?? 'admin@renoarman.com');

    clearLiveRatesCache();
    $existing = getCurrencySettings($pdo);
    $external = fetchExternalLiveMarketRates();

    $usdToIrt = $external['usd_to_irt'] !== null
        ? $external['usd_to_irt']
        : round(max(1000.0, (float) $existing['usd_to_irt']), 2);
    $usdToTry = $external['usd_to_try'] !== null
        ? $external['usd_to_try']
        : round(max(0.01, (float) $existing['usd_to_try']), 4);
    $tryToIrt = round($usdToIrt / $usdToTry, 2);
    $sourceLabel = $external['source'] !== '' ? ('live:' . $external['source']) : 'mysql_fallback';

    $pdo->beginTransaction();
    $stmt = $pdo->prepare(
        'UPDATE currency_settings
         SET rate_mode = \'live\',
             usd_to_irt_rate = :usd_to_irt,
             usd_to_try_rate = :usd_to_try,
             try_to_irt_rate = :try_to_irt,
             live_source = :source,
             live_fetched_at = UTC_TIMESTAMP(),
             updated_by = :updated_by,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = 1'
    );
    $stmt->execute([
        ':usd_to_irt' => number_format($usdToIrt, 2, '.', ''),
        ':usd_to_try' => number_format($usdToTry, 4, '.', ''),
        ':try_to_irt' => number_format($tryToIrt, 2, '.', ''),
        ':source' => substr($sourceLabel, 0, 64),
        ':updated_by' => $adminEmail,
    ]);

    recordAdminLog(
        $pdo,
        $adminEmail,
        'currency_rates_refresh',
        'currency',
        '1',
        sprintf(
            'Refreshed live FX [%s]: 1 USD = %.0f IRT | 1 TRY = %.2f IRT | 1 USD = %.4f TRY',
            $sourceLabel,
            $usdToIrt,
            $tryToIrt,
            $usdToTry
        )
    );
    $pdo->commit();
    clearLiveRatesCache();

    $fresh = getLiveExchangeRates($pdo, false, true);

    header('Cache-Control: no-store');
    sendJson([
        'ok' => true,
        'success' => true,
        'message' => $external['source'] !== ''
            ? trMsg(
                $lang,
                'نرخ لحظه‌ای ارز با موفقیت از سرور بین‌المللی بروزرسانی شد.',
                'Canlı döviz kurları uluslararası kur kaynağından başarıyla güncellendi.',
                'Live exchange rates refreshed from international FX feed.'
            )
            : trMsg(
                $lang,
                'سرویس نرخ زنده در دسترس نبود؛ آخرین نرخ ذخیره‌شده فعال ماند.',
                'Canlı kur kaynağına ulaşılamadı; kayıtlı mağaza kurları korundu.',
                'Live FX feed unreachable; retained persisted store rates safely.'
            ),
        'rates' => $fresh,
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendSafeDatabaseExceptionResponse(
        $e,
        $lang,
        'RENOARMAN api/admin/rates/refresh.php',
        'خطا در بروزرسانی لحظه‌ای نرخ ارز.',
        'Canlı döviz kurları yenilenirken hata oluştu.',
        'Unable to refresh live exchange rates right now.'
    );
}
