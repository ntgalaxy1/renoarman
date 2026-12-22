<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Ultra-Light Public Live Exchange Rates Endpoint
 * Route: GET /api/rates.php
 *
 * Serves a tiny JSON payload (~300 bytes) with only base (IRT), rates (USD, TRY, IRR, USD_TRY),
 * updated_at, source, ttl, and version/hash. Supports:
 *   - HTTP ETag / If-None-Match -> 304 Not Modified (0 bytes body when unchanged)
 *   - Cache-Control: public, max-age=60..120, stale-while-revalidate=..., stale-if-error=3600
 *   - Gzip compression (plus Brotli/Deflate via Apache/LiteSpeed .htaccess)
 *   - Optional throttled manual refresh via `?refresh=1`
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

/**
 * Compares client If-None-Match header (single or comma-separated weak/strong ETags)
 * against the current rate ETag cleanly.
 */
function matchesIfNoneMatch(string $etag): bool
{
    $headerVal = (string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '');
    if ($headerVal === '' && function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                if (strtolower((string) $k) === 'if-none-match') {
                    $headerVal = (string) $v;
                    break;
                }
            }
        }
    }
    if ($headerVal === '') {
        return false;
    }

    $normalizedCurrent = preg_replace('/^W\//i', '', trim($etag)) ?? trim($etag);
    foreach (explode(',', $headerVal) as $candidate) {
        $clean = trim($candidate);
        if ($clean === '*') {
            return true;
        }
        $normalizedCandidate = preg_replace('/^W\//i', '', $clean) ?? $clean;
        if ($normalizedCandidate === $normalizedCurrent) {
            return true;
        }
    }
    return false;
}

try {
    $pdo = getDbConnection();
    $rates = getLiveExchangeRates($pdo, $forceRefresh, false);
    $compact = buildCompactPublicRatesPayload($rates);

    $ttl = max(60, min(120, (int) ($compact['ttl'] ?? 90)));
    $swr = $ttl * 2;
    $etag = '"fx-' . (string) $compact['version'] . '"';

    header('ETag: ' . $etag);
    header('Vary: Accept-Encoding');
    header(
        $forceRefresh
            ? 'Cache-Control: no-cache, max-age=0, must-revalidate'
            : sprintf('Cache-Control: public, max-age=%d, stale-while-revalidate=%d, stale-if-error=3600', $ttl, $swr)
    );
    header('X-Rates-Version: ' . (string) $compact['version']);

    // Conditional GET -> 304 Not Modified (0 bytes body when rates unchanged)
    if (!$forceRefresh && matchesIfNoneMatch($etag)) {
        http_response_code(304);
        exit;
    }

    $json = (string) json_encode($compact, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $acceptEncoding = strtolower((string) ($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''));
    $zlibAuto = (string) ini_get('zlib.output_compression');

    if (
        str_contains($acceptEncoding, 'gzip')
        && function_exists('gzencode')
        && $zlibAuto !== '1'
        && strtolower($zlibAuto) !== 'on'
    ) {
        $compressed = gzencode($json, 6);
        if (is_string($compressed)) {
            header('Content-Encoding: gzip');
            header('Content-Length: ' . (string) strlen($compressed));
            http_response_code(200);
            echo $compressed;
            exit;
        }
    }

    header('Content-Length: ' . (string) strlen($json));
    http_response_code(200);
    echo $json;
    exit;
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
