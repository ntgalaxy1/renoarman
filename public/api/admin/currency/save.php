<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Tri-Currency Exchange Rate Settings Endpoint
 * Route: POST /api/admin/currency/save.php
 *
 * Protected by requireAdminUser(). Atomically updates `currency_settings`
 * inside a PDO transaction and records an audit entry in `admin_logs`.
 */

require_once __DIR__ . '/../../db.php';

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

if ($usdToIrt < 1000 || $usdToIrt > 50000000) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'نرخ تبدیل دلار به تومان باید عددی معتبر و مثبت باشد.',
            'USD / IRT (Toman) kuru geçerli bir pozitif değer olmalıdır.',
            'USD to IRT (Toman) exchange rate must be a valid positive number.'
        ),
    ], 422);
}

if ($usdToTry < 1 || $usdToTry > 10000) {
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

$noteFa = normalizeTextInput($input['pricing_note_fa'] ?? '', 255);
$noteTr = normalizeTextInput($input['pricing_note_tr'] ?? '', 255);
$noteEn = normalizeTextInput($input['pricing_note_en'] ?? '', 255);

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);
    $adminEmail = (string) ($admin['email'] ?? 'admin@renoarman.com');

    $pdo->beginTransaction();

    $existing = getCurrencySettings($pdo);
    $finalNoteFa = $noteFa !== '' ? $noteFa : (string) $existing['pricing_note_fa'];
    $finalNoteTr = $noteTr !== '' ? $noteTr : (string) $existing['pricing_note_tr'];
    $finalNoteEn = $noteEn !== '' ? $noteEn : (string) $existing['pricing_note_en'];

    $stmt = $pdo->prepare(
        'INSERT INTO currency_settings
            (id, base_currency, usd_to_irt_rate, usd_to_try_rate, irt_to_irr_multiplier, pricing_note_fa, pricing_note_tr, pricing_note_en, updated_by)
         VALUES
            (1, :base_currency, :usd_to_irt, :usd_to_try, 10, :note_fa, :note_tr, :note_en, :updated_by)
         ON DUPLICATE KEY UPDATE
            usd_to_irt_rate = VALUES(usd_to_irt_rate),
            usd_to_try_rate = VALUES(usd_to_try_rate),
            pricing_note_fa = VALUES(pricing_note_fa),
            pricing_note_tr = VALUES(pricing_note_tr),
            pricing_note_en = VALUES(pricing_note_en),
            updated_by = VALUES(updated_by),
            updated_at = CURRENT_TIMESTAMP'
    );
    $stmt->execute([
        ':base_currency' => 'USD',
        ':usd_to_irt' => $usdToIrt,
        ':usd_to_try' => $usdToTry,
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
        sprintf('Updated exchange rates: 1 USD = %.0f IRT (%.0f IRR) | %.4f TRY', $usdToIrt, $usdToIrt * 10, $usdToTry)
    );

    $pdo->commit();

    $fresh = getCurrencySettings($pdo);

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'نرخ‌های ارز (تومان/ریال، دلار و لیر) با موفقیت در پایگاه‌داده ذخیره شد.',
            'Döviz kurları (IRT/IRR, USD, TRY) başarıyla güncellendi.',
            'Tri-currency exchange rates (IRT/IRR, USD, TRY) saved to MySQL.'
        ),
        'rates' => [
            'base_currency' => $fresh['base_currency'],
            'usd_to_irt' => (float) $fresh['usd_to_irt_rate'],
            'usd_to_irr' => (float) $fresh['usd_to_irt_rate'] * (int) $fresh['irt_to_irr_multiplier'],
            'usd_to_try' => (float) $fresh['usd_to_try_rate'],
            'irt_to_irr' => (int) $fresh['irt_to_irr_multiplier'],
            'pricing_note' => [
                'fa' => (string) $fresh['pricing_note_fa'],
                'tr' => (string) $fresh['pricing_note_tr'],
                'en' => (string) $fresh['pricing_note_en'],
            ],
            'updated_by' => (string) ($fresh['updated_by'] ?? ''),
            'updated_at' => (string) ($fresh['updated_at'] ?? ''),
        ],
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/currency/save.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در ذخیره نرخ ارز.',
            'Döviz kurları kaydedilirken hata oluştu.',
            'Unable to save exchange rates right now.'
        ),
    ], 500);
}
