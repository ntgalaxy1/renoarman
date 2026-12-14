<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Paginated Spare Parts Catalog Endpoint
 *
 * Route:
 *   GET /api/parts/list.php
 *
 * Supported Query Parameters:
 *   - lang:     fa | tr | en (default: fa)
 *   - model:    optional Renault model slug/name (12 supported models or "all")
 *   - category: optional category filter (engine, brakes, suspension, filters,
 *               ignition, transmission, body, or "all")
 *   - q:        optional search term (localized name/description, OEM, cross-ref,
 *               engine code, or Renault model)
 *   - in_stock: optional boolean ("1" | "true")
 *   - sort:     featured | price-asc | price-desc | stock | newest
 *   - page:     positive integer >= 1 (default: 1)
 *   - limit / per_page: positive integer clamped to 1..50 (default: 12)
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/query_helpers.php';

$filters = parsePartsListRequest($_GET);
$lang = $filters['lang'];

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET, OPTIONS');
    sendJson([
        'success' => false,
        'lang' => $lang,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست. فقط درخواست GET پشتیبانی می‌شود.',
            'İstek yöntemi desteklenmiyor. Yalnızca GET istekleri kabul edilir.',
            'Method not allowed. Only GET requests are supported.'
        ),
    ], 405);
}

try {
    $pdo = getDbConnection();
    $payload = fetchPaginatedParts($pdo, $filters);

    // Lightweight HTTP cache header to minimize repeat bandwidth on mobile/desktop
    header('Cache-Control: public, max-age=60, stale-while-revalidate=120');

    sendJson($payload, 200);
} catch (Throwable $e) {
    // Log diagnostic details internally without ever exposing SQL or stack traces to clients
    error_log('[RENOARMAN api/parts/list.php] ' . $e->getMessage());

    sendJson([
        'success' => false,
        'lang' => $lang,
        'error' => trMsg(
            $lang,
            'خطا در بارگذاری کاتالوگ قطعات یدکی رنو. لطفاً چند لحظه بعد دوباره تلاش کنید.',
            'Renault yedek parça kataloğu yüklenirken bir hata oluştu. Lütfen tekrar deneyin.',
            'Unable to load the Renault spare parts catalog right now. Please try again shortly.'
        ),
    ], 500);
}
