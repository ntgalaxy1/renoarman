<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Save Live / Manual Exchange Rate Settings Endpoint
 * Route: POST /api/admin/rates/save.php
 *
 * Protected by requireAdminUser(). Atomically updates `currency_settings` inside a
 * PDO transaction (including `base_currency`, `rate_mode`, `usd_to_irt_rate`,
 * `usd_to_try_rate`, `try_to_irt_rate`, `margin_percent`, `cache_ttl_seconds`,
 * and trilingual pricing notes), clears the short-TTL live rate cache, and
 * records an audit entry in `admin_logs`.
 */

require_once __DIR__ . '/../../rates_service.php';

$input = readRequestPayload();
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

$usdToIrt = isset($input['usd_to_irt']) && is_numeric($input['usd_to_irt'])
    ? round((float) $input['usd_to_irt'], 2)
    : -1.0;
$usdToTry = isset($input['usd_to_try']) && is_numeric($input['usd_to_try'])
    ? round((float) $input['usd_to_try'], 4)
    : -1.0;

if ($usdToIrt < 1000.0 || $usdToIrt > 50000000.0) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'نرخ تبدیل دلار به تومان باید عددی معتبر و مثبت باشد (مثلاً 298000).',
            'USD / IRT (Toman) kuru geçerli bir pozitif değer olmalıdır (ör. 298000).',
            'USD to IRT (Toman) exchange rate must be a valid positive number (e.g. 298000).'
        ),
    ], 422);
}

if ($usdToTry < 1.0 || $usdToTry > 10000.0) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'نرخ تبدیل دلار به لیر ترکیه باید عددی معتبر و مثبت باشد.',
            'USD / TRY kuru geçerli bir pozitif değer olmalıdır.',
            'USD to TRY exchange rate must be a valid positive number.'
        ),
    ], 422);
}

$rawBase = strtoupper(normalizeTextInput($input['base_currency'] ?? 'IRT', 8));
$baseCurrency = in_array($rawBase, ['IRT', 'USD'], true) ? $rawBase : 'IRT';

$rawMode = strtolower(normalizeTextInput($input['rate_mode'] ?? 'live', 16));
$rateMode = $rawMode === 'manual' ? 'manual' : 'live';

$marginPercent = isset($input['margin_percent']) && is_numeric($input['margin_percent'])
    ? max(-25.0, min(50.0, round((float) $input['margin_percent'], 2)))
    : 0.0;

$cacheTtl = isset($input['cache_ttl_seconds']) && is_numeric($input['cache_ttl_seconds'])
    ? max(60, min(120, (int) $input['cache_ttl_seconds']))
    : 90;

$tryToIrt = round($usdToIrt / $usdToTry, 2);
$noteFa = normalizeTextInput($input['pricing_note_fa'] ?? '', 255);
$noteTr = normalizeTextInput($input['pricing_note_tr'] ?? '', 255);
$noteEn = normalizeTextInput($input['pricing_note_en'] ?? '', 255);

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);
    $adminEmail = (string) ($admin['email'] ?? 'admin@renoarman.com');

    $pdo->beginTransaction();

    $existing = getCurrencySettings($pdo);
    $finalNoteFa = $noteFa !== '' ? $noteFa : (string) ($existing['pricing_note']['fa'] ?? '');
    $finalNoteTr = $noteTr !== '' ? $noteTr : (string) ($existing['pricing_note']['tr'] ?? '');
    $finalNoteEn = $noteEn !== '' ? $noteEn : (string) ($existing['pricing_note']['en'] ?? '');
    $liveSource = $rateMode === 'manual' ? 'manual_admin' : 'live_feed';

    $stmt = $pdo->prepare(
        'INSERT INTO currency_settings (
            id, base_currency, rate_mode, usd_to_irt_rate, usd_to_try_rate, try_to_irt_rate,
            irt_to_irr_multiplier, margin_percent, cache_ttl_seconds, live_source, live_fetched_at,
            pricing_note_fa, pricing_note_tr, pricing_note_en, updated_by
         ) VALUES (
            1, :base_currency, :rate_mode, :usd_to_irt, :usd_to_try, :try_to_irt,
            10, :margin_percent, :cache_ttl, :live_source, UTC_TIMESTAMP(),
            :note_fa, :note_tr, :note_en, :updated_by
         )
         ON DUPLICATE KEY UPDATE
            base_currency = VALUES(base_currency),
            rate_mode = VALUES(rate_mode),
            usd_to_irt_rate = VALUES(usd_to_irt_rate),
            usd_to_try_rate = VALUES(usd_to_try_rate),
            try_to_irt_rate = VALUES(try_to_irt_rate),
            margin_percent = VALUES(margin_percent),
            cache_ttl_seconds = VALUES(cache_ttl_seconds),
            live_source = VALUES(live_source),
            live_fetched_at = UTC_TIMESTAMP(),
            pricing_note_fa = VALUES(pricing_note_fa),
            pricing_note_tr = VALUES(pricing_note_tr),
            pricing_note_en = VALUES(pricing_note_en),
            updated_by = VALUES(updated_by),
            updated_at = CURRENT_TIMESTAMP'
    );
    $stmt->execute([
        ':base_currency' => $baseCurrency,
        ':rate_mode' => $rateMode,
        ':usd_to_irt' => number_format($usdToIrt, 2, '.', ''),
        ':usd_to_try' => number_format($usdToTry, 4, '.', ''),
        ':try_to_irt' => number_format($tryToIrt, 2, '.', ''),
        ':margin_percent' => number_format($marginPercent, 2, '.', ''),
        ':cache_ttl' => $cacheTtl,
        ':live_source' => $liveSource,
        ':note_fa' => $finalNoteFa,
        ':note_tr' => $finalNoteTr,
        ':note_en' => $finalNoteEn,
        ':updated_by' => $adminEmail,
    ]);

    recordAdminLog(
        $pdo,
        $adminEmail,
        'currency_rates_update',
        'currency',
        '1',
        sprintf(
            'Saved FX [%s/%s]: 1 USD = %.0f IRT | 1 TRY = %.2f IRT | 1 USD = %.4f TRY | Margin %.2f%%',
            $baseCurrency,
            $rateMode,
            $usdToIrt,
            $tryToIrt,
            $usdToTry,
            $marginPercent
        )
    );

    $pdo->commit();
    clearLiveRatesCache();

    $fresh = getCurrencySettings($pdo);
    $hash = computeRatesVersionHash($fresh);
    $fresh['version'] = $hash;
    $fresh['hash'] = $hash;

    header('Cache-Control: no-store');
    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'نرخ‌های ارز (دلار، لیر و تومان/ریال) ذخیره شد و قیمت‌ها به‌صورت لحظه‌ای بازمحاسبه شدند.',
            'Döviz kurları (USD, TRY, IRT/IRR) kaydedildi ve tüm fiyatlar anlık güncellendi.',
            'Exchange rates (USD, TRY, IRT/IRR) saved and all prices recalculated in real time.'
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
        'RENOARMAN api/admin/rates/save.php',
        'خطا در ذخیره نرخ ارز.',
        'Döviz kurları kaydedilirken hata oluştu.',
        'Unable to save exchange rates right now.'
    );
}
