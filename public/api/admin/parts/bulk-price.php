<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Bulk & Inline Pricing Manager Endpoint
 * Route: POST /api/admin/parts/bulk-price.php
 *
 * Supports:
 * 1) `mode: "batch"` — update an array of individual part prices/stock/call_for_price flags.
 * 2) `mode: "rule"` — apply a percentage (+/- %) or fixed USD/Toman delta OR toggle
 *    `is_call_for_price` across optional `category` and/or `renault_model` filters.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/helpers.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $rates = getCurrencySettings($pdo);
    $mode = strtolower(normalizeTextInput($input['mode'] ?? 'rule', 24));
    $pdo->beginTransaction();

    $affected = 0;

    if ($mode === 'batch') {
        $items = $input['items'] ?? null;
        if (!is_array($items) || empty($items) || count($items) > 250) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'لیست اقلام قیمت‌گذاری معتبر نیست (حداکثر ۲۵۰ قلم).',
                    'Toplu fiyat listesi geçersiz (en fazla 250 ürün).',
                    'Provide a valid array of 1 to 250 pricing updates.'
                ),
            ], 422);
        }

        foreach ($items as $entry) {
            if (!is_array($entry)) {
                continue;
            }
            $id = parsePositiveIntId($entry['id'] ?? null);
            if ($id === null) {
                continue;
            }
            $sets = [];
            $binds = [];
            if (array_key_exists('price', $entry) || array_key_exists('price_usd', $entry)) {
                $p = parseNonNegativeDecimal($entry['price'] ?? ($entry['price_usd'] ?? null));
                if ($p !== null) {
                    $sets[] = 'price = :price';
                    $binds[':price'] = [number_format($p, 2, '.', ''), PDO::PARAM_STR];
                }
            }
            if (array_key_exists('price_toman', $entry)) {
                if ($entry['price_toman'] === null || $entry['price_toman'] === '') {
                    $sets[] = 'price_toman = NULL';
                } else {
                    $pt = parseNonNegativeInt($entry['price_toman'], 999999999999);
                    if ($pt !== null) {
                        $sets[] = 'price_toman = :price_toman';
                        $binds[':price_toman'] = [$pt, PDO::PARAM_INT];
                    }
                }
            }
            if (array_key_exists('price_try', $entry)) {
                if ($entry['price_try'] === null || $entry['price_try'] === '') {
                    $sets[] = 'price_try = NULL';
                } else {
                    $ptry = parseNonNegativeDecimal($entry['price_try']);
                    if ($ptry !== null) {
                        $sets[] = 'price_try = :price_try';
                        $binds[':price_try'] = [number_format($ptry, 2, '.', ''), PDO::PARAM_STR];
                    }
                }
            }
            if (array_key_exists('stock_qty', $entry) || array_key_exists('stock', $entry)) {
                $st = parseNonNegativeInt($entry['stock_qty'] ?? ($entry['stock'] ?? null), 1000000);
                if ($st !== null) {
                    $sets[] = 'stock_qty = :stock_qty';
                    $binds[':stock_qty'] = [$st, PDO::PARAM_INT];
                }
            }
            if (array_key_exists('is_call_for_price', $entry) || array_key_exists('call_for_price', $entry)) {
                $rawCfp = array_key_exists('is_call_for_price', $entry) ? $entry['is_call_for_price'] : $entry['call_for_price'];
                $sets[] = 'is_call_for_price = :cfp';
                $binds[':cfp'] = [filter_var($rawCfp, FILTER_VALIDATE_BOOL) ? 1 : 0, PDO::PARAM_INT];
            }

            if (empty($sets)) {
                continue;
            }
            $prevStmt = $pdo->prepare('SELECT oem_code, price, price_toman, price_try, is_call_for_price FROM parts WHERE id = :id LIMIT 1 FOR UPDATE');
            $prevStmt->bindValue(':id', $id, PDO::PARAM_INT);
            $prevStmt->execute();
            $prevRow = $prevStmt->fetch();

            $stmt = $pdo->prepare('UPDATE parts SET ' . implode(', ', $sets) . ' WHERE id = :id');
            foreach ($binds as $ph => [$val, $type]) {
                $stmt->bindValue($ph, $val, $type);
            }
            $stmt->bindValue(':id', $id, PDO::PARAM_INT);
            $stmt->execute();
            $rowAffected = $stmt->rowCount();
            $affected += $rowAffected;

            if ($prevRow && (
                isset($binds[':price']) ||
                isset($binds[':price_toman']) ||
                in_array('price_toman = NULL', $sets, true) ||
                isset($binds[':price_try']) ||
                in_array('price_try = NULL', $sets, true) ||
                isset($binds[':cfp'])
            )) {
                $oldP = (float) ($prevRow['price'] ?? 0);
                $newP = isset($binds[':price']) ? (float) $binds[':price'][0] : $oldP;
                $oldPt = isset($prevRow['price_toman']) && $prevRow['price_toman'] !== null ? (int) $prevRow['price_toman'] : null;
                $newPt = in_array('price_toman = NULL', $sets, true)
                    ? null
                    : (isset($binds[':price_toman']) ? (int) $binds[':price_toman'][0] : $oldPt);
                $oldPtry = isset($prevRow['price_try']) && $prevRow['price_try'] !== null ? (float) $prevRow['price_try'] : null;
                $newPtry = in_array('price_try = NULL', $sets, true)
                    ? null
                    : (isset($binds[':price_try']) ? (float) $binds[':price_try'][0] : $oldPtry);
                $oldCfp = (int) ($prevRow['is_call_for_price'] ?? 0) === 1;
                $newCfp = isset($binds[':cfp']) ? ((int) $binds[':cfp'][0] === 1) : $oldCfp;

                if ($oldP !== $newP || $oldPt !== $newPt || $oldPtry !== $newPtry || $oldCfp !== $newCfp) {
                    recordPartPriceHistory(
                        $pdo,
                        $id,
                        $oldP,
                        $newP,
                        $oldPt,
                        $newPt,
                        (string) ($admin['email'] ?? 'admin@renoarman.com'),
                        'admin_bulk_price_batch',
                        $oldPtry,
                        $newPtry,
                        (string) ($prevRow['oem_code'] ?? ''),
                        $oldCfp,
                        $newCfp,
                        'TRI'
                    );
                }
            }
        }

        $pdo->commit();
        recordAdminLog(
            $pdo,
            (string) ($admin['email'] ?? 'admin@renoarman.com'),
            'parts_bulk_price_batch',
            'part',
            'batch',
            sprintf('Updated %d part pricing records in batch mode', $affected)
        );
    } else {
        $categoryIdFilter = parsePositiveIntId($input['category_id'] ?? null);
        $categoryFilter = normalizePartCategoryFilter(normalizeTextInput($input['category'] ?? '', 120));
        $vehicleIdFilter = parsePositiveIntId($input['vehicle_id'] ?? null);
        $modelFilter = normalizeRenaultModelFilter(normalizeTextInput($input['renault_model'] ?? ($input['model'] ?? ''), 100));
        $adjustmentType = strtolower(normalizeTextInput($input['adjustment_type'] ?? 'percent', 24));
        $rawValue = $input['value'] ?? 0;
        $tomanRate = parseNonNegativeInt($input['toman_rate'] ?? (int) round((float) $rates['usd_to_irt']), 10000000) ?? (int) round((float) $rates['usd_to_irt']);
        $tryRate = parseNonNegativeDecimal($input['try_rate'] ?? (float) $rates['usd_to_try']) ?? (float) $rates['usd_to_try'];
        $tomanRate = max(1, $tomanRate);
        $tryRate = max(0.01, $tryRate);

        $whereClauses = ['p.is_active = 1'];
        $whereStrBindings = [];
        $whereIntBindings = [];

        if ($categoryIdFilter !== null) {
            $whereClauses[] = 'p.category_id = :cat_id_filter';
            $whereIntBindings[':cat_id_filter'] = $categoryIdFilter;
        } elseif (is_string($categoryFilter)) {
            $whereClauses[] = '(c.slug = :cat_filter_rel OR p.category = :cat_filter_slug)';
            $whereStrBindings[':cat_filter_rel'] = $categoryFilter;
            $whereStrBindings[':cat_filter_slug'] = $categoryFilter;
        }

        if ($vehicleIdFilter !== null) {
            $whereClauses[] = 'p.vehicle_id = :veh_id_filter';
            $whereIntBindings[':veh_id_filter'] = $vehicleIdFilter;
        } elseif (is_string($modelFilter)) {
            $whereClauses[] = '(v.slug = :model_filter_rel OR FIND_IN_SET(:model_filter_csv, p.renault_model) > 0)';
            $whereStrBindings[':model_filter_rel'] = $modelFilter;
            $whereStrBindings[':model_filter_csv'] = $modelFilter;
        }

        $whereSql = implode(' AND ', $whereClauses);
        $fromJoinSql = 'FROM parts p
                        INNER JOIN categories c ON c.id = p.category_id
                        LEFT JOIN vehicles v ON v.id = p.vehicle_id';
        $updateJoinSql = 'UPDATE parts p
                          INNER JOIN categories c ON c.id = p.category_id
                          LEFT JOIN vehicles v ON v.id = p.vehicle_id';

        // Snapshot affected parts before mutation for atomic part_price_history audit logging
        $snapStmt = $pdo->prepare(
            "SELECT p.id, p.oem_code, p.price, p.price_toman, p.price_try, p.is_call_for_price
             {$fromJoinSql}
             WHERE {$whereSql}
             FOR UPDATE"
        );
        foreach ($whereStrBindings as $ph => $val) {
            $snapStmt->bindValue($ph, $val, PDO::PARAM_STR);
        }
        foreach ($whereIntBindings as $ph => $val) {
            $snapStmt->bindValue($ph, $val, PDO::PARAM_INT);
        }
        $snapStmt->execute();
        $beforeMap = [];
        foreach ($snapStmt->fetchAll() as $row) {
            $beforeMap[(int) $row['id']] = $row;
        }

        $currencyContext = 'USD';

        if ($adjustmentType === 'call_for_price') {
            $currencyContext = 'CFP';
            $flag = filter_var($input['is_call_for_price'] ?? ($input['call_for_price'] ?? true), FILTER_VALIDATE_BOOL) ? 1 : 0;
            $stmt = $pdo->prepare("{$updateJoinSql} SET p.is_call_for_price = :flag WHERE {$whereSql}");
            $stmt->bindValue(':flag', $flag, PDO::PARAM_INT);
            foreach ($whereStrBindings as $ph => $val) {
                $stmt->bindValue($ph, $val, PDO::PARAM_STR);
            }
            foreach ($whereIntBindings as $ph => $val) {
                $stmt->bindValue($ph, $val, PDO::PARAM_INT);
            }
            $stmt->execute();
            $affected = $stmt->rowCount();
        } else {
            $numeric = is_numeric($rawValue) ? (float) $rawValue : null;
            if ($numeric === null || !is_finite($numeric)) {
                $pdo->rollBack();
                sendJson([
                    'ok' => false,
                    'success' => false,
                    'error' => trMsg($lang, 'مقدار تغییر قیمت معتبر نیست.', 'Fiyat değişim değeri geçersiz.', 'Invalid price adjustment value.'),
                ], 422);
            }

            if ($adjustmentType === 'percent') {
                $currencyContext = 'PCT';
                if ($numeric < -90 || $numeric > 500) {
                    $pdo->rollBack();
                    sendJson([
                        'ok' => false,
                        'success' => false,
                        'error' => trMsg($lang, 'درصد تغییر قیمت باید بین -۹۰٪ تا +۵۰۰٪ باشد.', 'Yüzde değişimi -%90 ile +%500 arasında olmalıdır.', 'Percentage adjustment must be between -90% and +500%.'),
                    ], 422);
                }
                $factor = round(1 + ($numeric / 100), 6);
                // Compute price_toman and price_try BEFORE mutating p.price (MySQL evaluates SET left-to-right)
                $stmt = $pdo->prepare(
                    "{$updateJoinSql}
                     SET p.price_toman = CASE
                             WHEN p.price_toman IS NOT NULL THEN ROUND(GREATEST(0, p.price_toman * :factor_toman))
                             ELSE ROUND(GREATEST(0, p.price * :factor_toman_fallback * :rate))
                         END,
                         p.price_try = CASE
                             WHEN p.price_try IS NOT NULL THEN ROUND(GREATEST(0, p.price_try * :factor_try), 2)
                             ELSE ROUND(GREATEST(0, p.price * :factor_try_fallback * :try_rate), 2)
                         END,
                         p.price = ROUND(GREATEST(0, p.price * :factor_usd), 2)
                     WHERE {$whereSql}"
                );
                $stmt->bindValue(':factor_toman', (string) $factor, PDO::PARAM_STR);
                $stmt->bindValue(':factor_toman_fallback', (string) $factor, PDO::PARAM_STR);
                $stmt->bindValue(':rate', $tomanRate, PDO::PARAM_INT);
                $stmt->bindValue(':factor_try', (string) $factor, PDO::PARAM_STR);
                $stmt->bindValue(':factor_try_fallback', (string) $factor, PDO::PARAM_STR);
                $stmt->bindValue(':try_rate', number_format($tryRate, 4, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':factor_usd', (string) $factor, PDO::PARAM_STR);
                foreach ($whereStrBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_STR);
                }
                foreach ($whereIntBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_INT);
                }
                $stmt->execute();
                $affected = $stmt->rowCount();
            } elseif ($adjustmentType === 'fixed_toman') {
                $currencyContext = 'IRT';
                $deltaToman = (int) round($numeric);
                $deltaUsd = round($deltaToman / $tomanRate, 2);
                $deltaTry = round($deltaUsd * $tryRate, 2);
                $stmt = $pdo->prepare(
                    "{$updateJoinSql}
                     SET p.price_toman = GREATEST(0, COALESCE(p.price_toman, ROUND(p.price * :rate)) + :delta_toman),
                         p.price_try = ROUND(GREATEST(0, COALESCE(p.price_try, ROUND(p.price * :try_rate, 2)) + :delta_try), 2),
                         p.price = ROUND(GREATEST(0, p.price + :delta_usd), 2)
                     WHERE {$whereSql}"
                );
                $stmt->bindValue(':rate', $tomanRate, PDO::PARAM_INT);
                $stmt->bindValue(':delta_toman', $deltaToman, PDO::PARAM_INT);
                $stmt->bindValue(':try_rate', number_format($tryRate, 4, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':delta_try', number_format($deltaTry, 2, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':delta_usd', number_format($deltaUsd, 2, '.', ''), PDO::PARAM_STR);
                foreach ($whereStrBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_STR);
                }
                foreach ($whereIntBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_INT);
                }
                $stmt->execute();
                $affected = $stmt->rowCount();
            } elseif ($adjustmentType === 'fixed_try') {
                $currencyContext = 'TRY';
                $deltaTry = round($numeric, 2);
                $deltaUsd = round($deltaTry / $tryRate, 2);
                $deltaToman = (int) round($deltaUsd * $tomanRate);
                $stmt = $pdo->prepare(
                    "{$updateJoinSql}
                     SET p.price_toman = GREATEST(0, COALESCE(p.price_toman, ROUND(p.price * :rate)) + :delta_toman),
                         p.price_try = ROUND(GREATEST(0, COALESCE(p.price_try, ROUND(p.price * :try_rate, 2)) + :delta_try), 2),
                         p.price = ROUND(GREATEST(0, p.price + :delta_usd), 2)
                     WHERE {$whereSql}"
                );
                $stmt->bindValue(':rate', $tomanRate, PDO::PARAM_INT);
                $stmt->bindValue(':delta_toman', $deltaToman, PDO::PARAM_INT);
                $stmt->bindValue(':try_rate', number_format($tryRate, 4, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':delta_try', number_format($deltaTry, 2, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':delta_usd', number_format($deltaUsd, 2, '.', ''), PDO::PARAM_STR);
                foreach ($whereStrBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_STR);
                }
                foreach ($whereIntBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_INT);
                }
                $stmt->execute();
                $affected = $stmt->rowCount();
            } else {
                // fixed_usd: compute price_toman and price_try BEFORE mutating p.price (MySQL evaluates SET left-to-right)
                $currencyContext = 'USD';
                $deltaUsd = round($numeric, 2);
                $deltaToman = (int) round($deltaUsd * $tomanRate);
                $deltaTry = round($deltaUsd * $tryRate, 2);
                $stmt = $pdo->prepare(
                    "{$updateJoinSql}
                     SET p.price_toman = CASE
                             WHEN p.price_toman IS NOT NULL THEN GREATEST(0, p.price_toman + :delta_toman)
                             ELSE GREATEST(0, ROUND((p.price + :delta_usd_t) * :rate))
                         END,
                         p.price_try = CASE
                             WHEN p.price_try IS NOT NULL THEN ROUND(GREATEST(0, p.price_try + :delta_try), 2)
                             ELSE ROUND(GREATEST(0, (p.price + :delta_usd_try) * :try_rate), 2)
                         END,
                         p.price = ROUND(GREATEST(0, p.price + :delta_usd), 2)
                     WHERE {$whereSql}"
                );
                $stmt->bindValue(':delta_toman', $deltaToman, PDO::PARAM_INT);
                $stmt->bindValue(':delta_usd_t', number_format($deltaUsd, 2, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':rate', $tomanRate, PDO::PARAM_INT);
                $stmt->bindValue(':delta_try', number_format($deltaTry, 2, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':delta_usd_try', number_format($deltaUsd, 2, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':try_rate', number_format($tryRate, 4, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':delta_usd', number_format($deltaUsd, 2, '.', ''), PDO::PARAM_STR);
                foreach ($whereStrBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_STR);
                }
                foreach ($whereIntBindings as $ph => $val) {
                    $stmt->bindValue($ph, $val, PDO::PARAM_INT);
                }
                $stmt->execute();
                $affected = $stmt->rowCount();
            }
        }

        // Persist atomic part_price_history rows for every modified part in the bulk rule
        if (!empty($beforeMap)) {
            $afterStmt = $pdo->prepare(
                "SELECT p.id, p.oem_code, p.price, p.price_toman, p.price_try, p.is_call_for_price
                 {$fromJoinSql}
                 WHERE {$whereSql}"
            );
            foreach ($whereStrBindings as $ph => $val) {
                $afterStmt->bindValue($ph, $val, PDO::PARAM_STR);
            }
            foreach ($whereIntBindings as $ph => $val) {
                $afterStmt->bindValue($ph, $val, PDO::PARAM_INT);
            }
            $afterStmt->execute();
            $reasonText = sprintf('bulk_%s:%s', $adjustmentType, (string) $rawValue);
            foreach ($afterStmt->fetchAll() as $afterRow) {
                $pid = (int) $afterRow['id'];
                if (!isset($beforeMap[$pid])) {
                    continue;
                }
                $prev = $beforeMap[$pid];
                $oldP = (float) ($prev['price'] ?? 0);
                $newP = (float) ($afterRow['price'] ?? 0);
                $oldPt = $prev['price_toman'] !== null ? (int) $prev['price_toman'] : null;
                $newPt = $afterRow['price_toman'] !== null ? (int) $afterRow['price_toman'] : null;
                $oldPtry = $prev['price_try'] !== null ? (float) $prev['price_try'] : null;
                $newPtry = $afterRow['price_try'] !== null ? (float) $afterRow['price_try'] : null;
                $oldCfp = (int) ($prev['is_call_for_price'] ?? 0) === 1;
                $newCfp = (int) ($afterRow['is_call_for_price'] ?? 0) === 1;
                if ($oldP !== $newP || $oldPt !== $newPt || $oldPtry !== $newPtry || $oldCfp !== $newCfp) {
                    recordPartPriceHistory(
                        $pdo,
                        $pid,
                        $oldP,
                        $newP,
                        $oldPt,
                        $newPt,
                        (string) ($admin['email'] ?? 'admin@renoarman.com'),
                        $reasonText,
                        $oldPtry,
                        $newPtry,
                        (string) ($afterRow['oem_code'] ?? ''),
                        $oldCfp,
                        $newCfp,
                        $currencyContext
                    );
                }
            }
        }

        $pdo->commit();
        recordAdminLog(
            $pdo,
            (string) ($admin['email'] ?? 'admin@renoarman.com'),
            'parts_bulk_price_rule',
            'part',
            (string) ($categoryFilter ?: ($categoryIdFilter !== null ? ('cat#' . $categoryIdFilter) : 'all')),
            sprintf('Bulk pricing (%s: %s) affected %d parts [model=%s]', $adjustmentType, (string) $rawValue, $affected, (string) ($modelFilter ?: ($vehicleIdFilter !== null ? ('veh#' . $vehicleIdFilter) : 'all')))
        );
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'affected_count' => $affected,
        'message' => trMsg(
            $lang,
            'تغییرات قیمت‌گذاری با موفقیت در پایگاه داده ذخیره شد.',
            'Toplu fiyat güncellemesi veritabanına başarıyla kaydedildi.',
            'Bulk pricing changes saved to MySQL successfully.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/parts/bulk-price.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در قیمت‌گذاری گروهی.', 'Toplu fiyat güncellemesinde sunucu hatası.', 'Server error during bulk pricing update.'),
    ], 500);
}
