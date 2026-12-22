<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Live Exchange Rate Engine & Server Pricing Helper
 *
 * Fetches real-time USD/TRY (and optional configured HTTPS IRT feed) from strictly
 * allowlisted HTTPS providers with short-TTL caching (30–120s, default 60s), safe
 * SSRF validation, graceful fallback to persisted MySQL rates, and authoritative
 * server-side price conversion matching the storefront logic.
 */

require_once __DIR__ . '/db.php';

const RENOARMAN_RATES_CACHE_FILE = 'renoarman_live_rates_cache_v1.json';
const RENOARMAN_PUBLIC_REFRESH_COOLDOWN_SEC = 15;

function getLiveRatesCachePath(): string
{
    return rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . RENOARMAN_RATES_CACHE_FILE;
}

function clearLiveRatesCache(): void
{
    $path = getLiveRatesCachePath();
    if (is_file($path)) {
        @unlink($path);
    }
}

/**
 * Validates that an external feed URL is strictly HTTPS and does not resolve
 * to a loopback, link-local, or private/reserved IP address (SSRF protection).
 */
function isSafePublicHttpsUrl(string $url): bool
{
    $parsed = parse_url($url);
    if (!is_array($parsed)) {
        return false;
    }
    $scheme = strtolower((string) ($parsed['scheme'] ?? ''));
    $host = strtolower((string) ($parsed['host'] ?? ''));
    if ($scheme !== 'https' || $host === '' || $host === 'localhost') {
        return false;
    }
    $ip = gethostbyname($host);
    if (!filter_var($ip, FILTER_VALIDATE_IP)) {
        return false;
    }
    return filter_var(
        $ip,
        FILTER_VALIDATE_IP,
        FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
    ) !== false;
}

/**
 * Performs a bounded HTTPS GET request returning decoded JSON array or null.
 * Never accepts user-supplied URLs — callers must pass allowlisted URLs only.
 *
 * @return array<string, mixed>|null
 */
function fetchAllowlistedJson(string $url, int $timeoutSec = 4): ?array
{
    if (!isSafePublicHttpsUrl($url)) {
        return null;
    }

    $body = null;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => $timeoutSec,
                CURLOPT_CONNECTTIMEOUT => 3,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2,
                CURLOPT_HTTPHEADER => [
                    'Accept: application/json',
                    'User-Agent: RenoarmanFXEngine/1.0 (+https://renoarman.ir)',
                ],
            ]);
            $res = curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if (is_string($res) && $code >= 200 && $code < 300) {
                $body = $res;
            }
        }
    } elseif (ini_get('allow_url_fopen')) {
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'timeout' => $timeoutSec,
                'follow_location' => 0,
                'header' => "Accept: application/json\r\nUser-Agent: RenoarmanFXEngine/1.0\r\n",
            ],
            'ssl' => [
                'verify_peer' => true,
                'verify_peer_name' => true,
            ],
        ]);
        $res = @file_get_contents($url, false, $ctx);
        if (is_string($res)) {
            $body = $res;
        }
    }

    if (!is_string($body) || $body === '') {
        return null;
    }

    $decoded = json_decode($body, true);
    return is_array($decoded) ? $decoded : null;
}

/**
 * Fetches live USD/TRY from hardcoded public HTTPS exchange-rate providers
 * (primary: open.er-api.com, secondary: api.frankfurter.app), plus optional
 * server-configured HTTPS USD/IRT feed if `LIVE_IRT_RATE_FEED_URL` is set in `.env`.
 *
 * @return array{usd_to_try: float|null, usd_to_irt: float|null, source: string}
 */
function fetchExternalLiveMarketRates(): array
{
    $liveUsdToTry = null;
    $liveUsdToIrt = null;
    $source = '';

    // 1. Primary allowlisted provider for USD/TRY
    $erData = fetchAllowlistedJson('https://open.er-api.com/v6/latest/USD', 4);
    if (is_array($erData) && isset($erData['rates']['TRY']) && is_numeric($erData['rates']['TRY'])) {
        $tryRate = (float) $erData['rates']['TRY'];
        if ($tryRate >= 5.0 && $tryRate <= 500.0) {
            $liveUsdToTry = round($tryRate, 4);
            $source = 'open.er-api.com';
        }
    }

    // 2. Fallback allowlisted provider for USD/TRY
    if ($liveUsdToTry === null) {
        $frankData = fetchAllowlistedJson('https://api.frankfurter.app/latest?from=USD&to=TRY', 4);
        if (is_array($frankData) && isset($frankData['rates']['TRY']) && is_numeric($frankData['rates']['TRY'])) {
            $tryRate = (float) $frankData['rates']['TRY'];
            if ($tryRate >= 5.0 && $tryRate <= 500.0) {
                $liveUsdToTry = round($tryRate, 4);
                $source = 'frankfurter.app';
            }
        }
    }

    // 3. Optional server-configured HTTPS USD/IRT feed (strictly server env, SSRF-checked)
    $envIrtFeed = getServerEnv('LIVE_IRT_RATE_FEED_URL', '');
    if ($envIrtFeed !== '' && isSafePublicHttpsUrl($envIrtFeed)) {
        $irtData = fetchAllowlistedJson($envIrtFeed, 4);
        if (is_array($irtData)) {
            $candidate = $irtData['usd_to_irt']
                ?? ($irtData['rates']['IRT'] ?? ($irtData['usd']['value'] ?? null));
            if (is_numeric($candidate)) {
                $val = (float) $candidate;
                // Accept sane Toman market band (10,000 .. 5,000,000 IRT per USD)
                if ($val >= 10000.0 && $val <= 5000000.0) {
                    $liveUsdToIrt = round($val, 2);
                    $source = $source !== '' ? ($source . '+irt_feed') : 'irt_feed';
                }
            }
        }
    }

    return [
        'usd_to_try' => $liveUsdToTry,
        'usd_to_irt' => $liveUsdToIrt,
        'source' => $source,
    ];
}

/**
 * Returns authoritative live exchange rates with short-TTL caching (30–120s).
 * In `manual` mode, strictly respects admin-configured MySQL rates without external calls.
 * In `live` mode, combines live USD/TRY (and optional live USD/IRT feed) with active
 * `usd_to_irt` and recomputes `try_to_irt = usd_to_irt / usd_to_try` in real time.
 *
 * @return array<string, mixed>
 */
function getLiveExchangeRates(PDO $pdo, bool $forceRefresh = false, bool $isAdmin = false): array
{
    $dbRates = getCurrencySettings($pdo);
    $rateMode = ($dbRates['rate_mode'] ?? 'live') === 'manual' ? 'manual' : 'live';
    $ttl = max(30, min(120, (int) ($dbRates['cache_ttl_seconds'] ?? 90)));

    if ($rateMode === 'manual') {
        $usdToIrt = round(max(1000.0, (float) $dbRates['usd_to_irt']), 2);
        $usdToTry = round(max(0.01, (float) $dbRates['usd_to_try']), 4);
        $tryToIrt = round($usdToIrt / $usdToTry, 2);
        $irtToIrr = max(1, (int) ($dbRates['irt_to_irr'] ?? 10));

        $manualResult = [
            'base_currency' => $dbRates['base_currency'],
            'rate_mode' => 'manual',
            'usd_to_irt' => $usdToIrt,
            'usd_to_irr' => round($usdToIrt * $irtToIrr, 2),
            'usd_to_try' => $usdToTry,
            'try_to_irt' => $tryToIrt,
            'try_to_irr' => round($tryToIrt * $irtToIrr, 2),
            'irt_to_irr' => $irtToIrr,
            'margin_percent' => round((float) ($dbRates['margin_percent'] ?? 0.0), 2),
            'cache_ttl_seconds' => $ttl,
            'source' => 'manual_admin',
            'cached' => false,
            'fetched_at' => (string) ($dbRates['updated_at'] ?: gmdate('c')),
            'pricing_note' => $dbRates['pricing_note'],
            'updated_by' => (string) ($dbRates['updated_by'] ?? 'admin'),
            'updated_at' => (string) ($dbRates['updated_at'] ?? gmdate('c')),
        ];
        $hash = computeRatesVersionHash($manualResult);
        $manualResult['version'] = $hash;
        $manualResult['hash'] = $hash;
        return $manualResult;
    }

    $cachePath = getLiveRatesCachePath();
    $now = time();
    $cachedPayload = null;

    if (is_file($cachePath)) {
        $rawCache = @file_get_contents($cachePath);
        if (is_string($rawCache) && $rawCache !== '') {
            $parsed = json_decode($rawCache, true);
            if (is_array($parsed) && isset($parsed['fetched_unix'])) {
                $cachedPayload = $parsed;
            }
        }
    }

    $cacheAge = $cachedPayload !== null ? ($now - (int) $cachedPayload['fetched_unix']) : PHP_INT_MAX;
    $canRefreshPublic = !$forceRefresh || $isAdmin || $cacheAge >= RENOARMAN_PUBLIC_REFRESH_COOLDOWN_SEC;

    if (
        $cachedPayload !== null
        && !$forceRefresh
        && $cacheAge < $ttl
        && (string) ($cachedPayload['db_updated_at'] ?? '') === (string) ($dbRates['updated_at'] ?? '')
    ) {
        $cachedPayload['cached'] = true;
        unset($cachedPayload['fetched_unix'], $cachedPayload['db_updated_at']);
        $hash = computeRatesVersionHash($cachedPayload);
        $cachedPayload['version'] = $hash;
        $cachedPayload['hash'] = $hash;
        return $cachedPayload;
    }

    $external = ($canRefreshPublic) ? fetchExternalLiveMarketRates() : ['usd_to_try' => null, 'usd_to_irt' => null, 'source' => ''];

    $usdToIrt = $external['usd_to_irt'] !== null
        ? $external['usd_to_irt']
        : round(max(1000.0, (float) $dbRates['usd_to_irt']), 2);
    $usdToTry = $external['usd_to_try'] !== null
        ? $external['usd_to_try']
        : round(max(0.01, (float) $dbRates['usd_to_try']), 4);
    $tryToIrt = round($usdToIrt / $usdToTry, 2);
    $irtToIrr = max(1, (int) ($dbRates['irt_to_irr'] ?? 10));
    $fetchedAtIso = gmdate('c');
    $sourceLabel = $external['source'] !== ''
        ? ('live:' . $external['source'])
        : 'mysql_fallback';

    // Persist refreshed live values cleanly back to currency_settings when live feed succeeded
    if ($external['source'] !== '') {
        try {
            $syncStmt = $pdo->prepare(
                'UPDATE currency_settings
                 SET usd_to_irt_rate = :usd_to_irt,
                     usd_to_try_rate = :usd_to_try,
                     try_to_irt_rate = :try_to_irt,
                     live_source = :source,
                     live_fetched_at = UTC_TIMESTAMP()
                 WHERE id = 1 AND rate_mode = \'live\''
            );
            $syncStmt->execute([
                ':usd_to_irt' => number_format($usdToIrt, 2, '.', ''),
                ':usd_to_try' => number_format($usdToTry, 4, '.', ''),
                ':try_to_irt' => number_format($tryToIrt, 2, '.', ''),
                ':source' => substr($sourceLabel, 0, 64),
            ]);
        } catch (Throwable $e) {
            error_log('[RENOARMAN getLiveExchangeRates sync] ' . $e->getMessage());
        }
    }

    $result = [
        'base_currency' => $dbRates['base_currency'],
        'rate_mode' => 'live',
        'usd_to_irt' => $usdToIrt,
        'usd_to_irr' => round($usdToIrt * $irtToIrr, 2),
        'usd_to_try' => $usdToTry,
        'try_to_irt' => $tryToIrt,
        'try_to_irr' => round($tryToIrt * $irtToIrr, 2),
        'irt_to_irr' => $irtToIrr,
        'margin_percent' => round((float) ($dbRates['margin_percent'] ?? 0.0), 2),
        'cache_ttl_seconds' => $ttl,
        'source' => $sourceLabel,
        'cached' => false,
        'fetched_at' => $fetchedAtIso,
        'pricing_note' => $dbRates['pricing_note'],
        'updated_by' => (string) ($dbRates['updated_by'] ?? 'system'),
        'updated_at' => (string) ($dbRates['updated_at'] ?? $fetchedAtIso),
    ];
    $hash = computeRatesVersionHash($result);
    $result['version'] = $hash;
    $result['hash'] = $hash;

    $toCache = $result;
    $toCache['fetched_unix'] = $now;
    $toCache['db_updated_at'] = (string) ($dbRates['updated_at'] ?? '');
    @file_put_contents($cachePath, (string) json_encode($toCache, JSON_UNESCAPED_UNICODE), LOCK_EX);

    return $result;
}

/**
 * Computes a short deterministic version hash over the effective FX rate tuple
 * so HTTP ETag / If-None-Match (304 Not Modified) only invalidates when rates change.
 *
 * @param array<string, mixed> $rates
 */
function computeRatesVersionHash(array $rates): string
{
    $material = implode('|', [
        strtoupper((string) ($rates['base_currency'] ?? 'IRT')),
        (string) ($rates['rate_mode'] ?? 'live'),
        number_format((float) ($rates['usd_to_irt'] ?? 298000.0), 2, '.', ''),
        number_format((float) ($rates['usd_to_try'] ?? 38.0), 4, '.', ''),
        number_format((float) ($rates['try_to_irt'] ?? 7842.11), 2, '.', ''),
        (string) max(1, (int) ($rates['irt_to_irr'] ?? 10)),
        number_format((float) ($rates['margin_percent'] ?? 0.0), 2, '.', ''),
        (string) ($rates['source'] ?? 'live_feed'),
    ]);
    return substr(hash('sha256', $material), 0, 16);
}

/**
 * Builds the ultra-light public JSON payload (~300 bytes) for GET /api/rates.php
 * containing only base, rates (USD, TRY, IRR, USD_TRY), mode, margin, ttl,
 * updated_at, source, and version/hash.
 *
 * @param array<string, mixed> $rates
 * @return array<string, mixed>
 */
function buildCompactPublicRatesPayload(array $rates): array
{
    $base = strtoupper((string) ($rates['base_currency'] ?? 'IRT'));
    if ($base !== 'USD') {
        $base = 'IRT';
    }
    $usdToIrt = round(max(1000.0, (float) ($rates['usd_to_irt'] ?? 298000.0)), 2);
    $usdToTry = round(max(0.01, (float) ($rates['usd_to_try'] ?? 38.0)), 4);
    $tryToIrt = round(max(1.0, (float) ($rates['try_to_irt'] ?? ($usdToIrt / $usdToTry))), 2);
    $irtToIrr = max(1, (int) ($rates['irt_to_irr'] ?? 10));
    $ttl = max(60, min(120, (int) ($rates['cache_ttl_seconds'] ?? 90)));
    $hash = (string) ($rates['version'] ?? computeRatesVersionHash($rates));
    $updatedAt = (string) ($rates['fetched_at'] ?? ($rates['updated_at'] ?? gmdate('c')));

    return [
        'ok' => true,
        'base' => $base,
        'mode' => (($rates['rate_mode'] ?? 'live') === 'manual') ? 'manual' : 'live',
        'rates' => [
            'USD' => $usdToIrt,
            'TRY' => $tryToIrt,
            'IRR' => $irtToIrr,
            'USD_TRY' => $usdToTry,
        ],
        'margin' => round((float) ($rates['margin_percent'] ?? 0.0), 2),
        'ttl' => $ttl,
        'updated_at' => $updatedAt,
        'source' => (string) ($rates['source'] ?? 'live_feed'),
        'version' => $hash,
        'hash' => $hash,
    ];
}

/**
 * Authoritative live-rate price resolver for a single spare part row.
 * Mirrors `resolvePartPrices` in TypeScript (`src/utils/currencyLogic.ts`) to the exact cent/kuruş/Toman.
 *
 * - When `base_currency === 'IRT'` (default): Toman (`price_toman`) is the reference price;
 *   USD and TRY recalculate dynamically from live `usd_to_irt` and `try_to_irt = usd_to_irt / usd_to_try`.
 * - When `base_currency === 'USD'`: USD (`price`) is the reference price;
 *   IRT/IRR and TRY recalculate dynamically from live `usd_to_irt` and `usd_to_try`.
 *
 * @param array<string, mixed> $partRow
 * @param array<string, mixed> $rates
 * @return array{usd: float, irt: int, irr: int, try_amount: float}
 */
function resolveLivePartPricesServer(array $partRow, array $rates): array
{
    $usdToIrt = max(1000.0, (float) ($rates['usd_to_irt'] ?? 298000.0));
    $usdToTry = max(0.01, (float) ($rates['usd_to_try'] ?? 38.0));
    $tryToIrt = max(1.0, (float) ($rates['try_to_irt'] ?? ($usdToIrt / $usdToTry)));
    $irtToIrr = max(1, (int) ($rates['irt_to_irr'] ?? 10));
    $marginPercent = (float) ($rates['margin_percent'] ?? 0.0);
    $marginFactor = max(0.5, 1.0 + ($marginPercent / 100.0));
    $baseCurrency = strtoupper((string) ($rates['base_currency'] ?? 'IRT'));

    $storedUsd = max(0.0, (float) ($partRow['price'] ?? 0.0));
    $storedToman = isset($partRow['price_toman']) && $partRow['price_toman'] !== null
        ? max(0, (int) $partRow['price_toman'])
        : 0;

    if ($baseCurrency === 'USD') {
        $usd = round($storedUsd, 2);
        $irt = (int) round($usd * $usdToIrt * $marginFactor);
        $irr = $irt * $irtToIrr;
        $tryAmount = round($usd * $usdToTry * $marginFactor, 2);
    } else {
        // IRT base mode: Toman is the reference; USD and TRY recalculate dynamically from live rates
        $irt = $storedToman > 0 ? $storedToman : (int) round($storedUsd * $usdToIrt);
        $irr = $irt * $irtToIrr;
        $usd = round(($irt / $usdToIrt) * $marginFactor, 2);
        $tryAmount = round(($irt / $tryToIrt) * $marginFactor, 2);
    }

    return [
        'usd' => $usd,
        'irt' => $irt,
        'irr' => $irr,
        'try_amount' => $tryAmount,
    ];
}
