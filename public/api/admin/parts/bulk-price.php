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
            $prevStmt = $pdo->prepare('SELECT price, price_toman FROM parts WHERE id = :id LIMIT 1 FOR UPDATE');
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

            if ($prevRow && (isset($binds[':price']) || isset($binds[':price_toman']) || in_array('price_toman = NULL', $sets, true))) {
                $oldP = (float) ($prevRow['price'] ?? 0);
                $newP = isset($binds[':price']) ? (float) $binds[':price'][0] : $oldP;
                $oldPt = isset($prevRow['price_toman']) && $prevRow['price_toman'] !== null ? (int) $prevRow['price_toman'] : null;
                $newPt = in_array('price_toman = NULL', $sets, true)
                    ? null
                    : (isset($binds[':price_toman']) ? (int) $binds[':price_toman'][0] : $oldPt);
                if ($oldP !== $newP || $oldPt !== $newPt) {
                    recordPartPriceHistory(
                        $pdo,
                        $id,
                        $oldP,
                        $newP,
                        $oldPt,
                        $newPt,
                        (string) ($admin['email'] ?? 'admin@renoarman.com'),
                        'admin_bulk_price_batch'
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
        $tomanRate = parseNonNegativeInt($input['toman_rate'] ?? 65000, 10000000) ?? 65000;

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
        $updateJoinSql = 'UPDATE parts p
                          INNER JOIN categories c ON c.id = p.category_id
                          LEFT JOIN vehicles v ON v.id = p.vehicle_id';

        if ($adjustmentType === 'call_for_price') {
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
                if ($numeric < -90 || $numeric > 500) {
                    $pdo->rollBack();
                    sendJson([
                        'ok' => false,
                        'success' => false,
                        'error' => trMsg($lang, 'درصد تغییر قیمت باید بین -۹۰٪ تا +۵۰۰٪ باشد.', 'Yüzde değişimi -%90 ile +%500 arasında olmalıdır.', 'Percentage adjustment must be between -90% and +500%.'),
                    ], 422);
                }
                $factor = round(1 + ($numeric / 100), 6);
                // Compute price_toman BEFORE mutating p.price (MySQL evaluates SET left-to-right)
                $stmt = $pdo->prepare(
                    "{$updateJoinSql}
                     SET p.price_toman = CASE
                             WHEN p.price_toman IS NOT NULL THEN ROUND(GREATEST(0, p.price_toman * :factor_toman))
                             ELSE ROUND(GREATEST(0, p.price * :factor_toman_fallback * :rate))
                         END,
                         p.price = ROUND(GREATEST(0, p.price * :factor_usd), 2)
                     WHERE {$whereSql}"
                );
                $stmt->bindValue(':factor_toman', (string) $factor, PDO::PARAM_STR);
                $stmt->bindValue(':factor_toman_fallback', (string) $factor, PDO::PARAM_STR);
                $stmt->bindValue(':rate', $tomanRate, PDO::PARAM_INT);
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
                $deltaToman = (int) round($numeric);
                $deltaUsd = round($deltaToman / max(1, $tomanRate), 2);
                $stmt = $pdo->prepare(
                    "{$updateJoinSql}
                     SET p.price_toman = GREATEST(0, COALESCE(p.price_toman, ROUND(p.price * :rate)) + :delta_toman),
                         p.price = ROUND(GREATEST(0, p.price + :delta_usd), 2)
                     WHERE {$whereSql}"
                );
                $stmt->bindValue(':rate', $tomanRate, PDO::PARAM_INT);
                $stmt->bindValue(':delta_toman', $deltaToman, PDO::PARAM_INT);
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
                // fixed_usd: compute price_toman BEFORE mutating p.price (MySQL evaluates SET left-to-right)
                $deltaUsd = round($numeric, 2);
                $deltaToman = (int) round($deltaUsd * $tomanRate);
                $stmt = $pdo->prepare(
                    "{$updateJoinSql}
                     SET p.price_toman = CASE
                             WHEN p.price_toman IS NOT NULL THEN GREATEST(0, p.price_toman + :delta_toman)
                             ELSE GREATEST(0, ROUND((p.price + :delta_usd_t) * :rate))
                         END,
                         p.price = ROUND(GREATEST(0, p.price + :delta_usd), 2)
                     WHERE {$whereSql}"
                );
                $stmt->bindValue(':delta_toman', $deltaToman, PDO::PARAM_INT);
                $stmt->bindValue(':delta_usd_t', number_format($deltaUsd, 2, '.', ''), PDO::PARAM_STR);
                $stmt->bindValue(':rate', $tomanRate, PDO::PARAM_INT);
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
