<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Public Tri-Currency Exchange Rates Endpoint
 * Route: GET /api/currency/rates.php
 *
 * Returns transparent base-currency (USD) conversion rates for Iranian Toman (IRT),
 * Iranian Rial (IRR = IRT × 10), and Turkish Lira (TRY), plus localized pricing notes.
 */

require_once __DIR__ . '/../db.php';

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
    $rates = getCurrencySettings($pdo);

    sendJson([
        'ok' => true,
        'success' => true,
        'rates' => [
            'base_currency' => $rates['base_currency'],
            'usd_to_irt' => (float) $rates['usd_to_irt_rate'],
            'usd_to_irr' => (float) $rates['usd_to_irt_rate'] * (int) $rates['irt_to_irr_multiplier'],
            'usd_to_try' => (float) $rates['usd_to_try_rate'],
            'irt_to_irr' => (int) $rates['irt_to_irr_multiplier'],
            'pricing_note' => [
                'fa' => (string) $rates['pricing_note_fa'],
                'tr' => (string) $rates['pricing_note_tr'],
                'en' => (string) $rates['pricing_note_en'],
            ],
            'updated_by' => (string) ($rates['updated_by'] ?? ''),
            'updated_at' => (string) ($rates['updated_at'] ?? ''),
        ],
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/currency/rates.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در دریافت نرخ ارز فروشگاه.',
            'Döviz kurları yüklenirken hata oluştu.',
            'Unable to load store currency rates right now.'
        ),
    ], 500);
}
