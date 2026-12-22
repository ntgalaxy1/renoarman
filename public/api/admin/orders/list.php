<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Orders List Endpoint
 * Route: GET /api/admin/orders/list.php
 *
 * Returns paginated customer orders (with optional status filter), customer
 * contact/address summary, and batched order_items lookup (zero N+1 queries).
 */

require_once __DIR__ . '/../../db.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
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

$rawStatus = strtolower(normalizeTextInput($_GET['status'] ?? '', 32));
$statusFilter = null;
if ($rawStatus !== '' && $rawStatus !== 'all') {
    if (!in_array($rawStatus, RENOARMAN_ORDER_STATUSES, true)) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'فیلتر وضعیت سفارش نامعتبر است.',
                'Sipariş durumu filtresi geçersiz.',
                'Invalid order status filter.'
            ),
        ], 400);
    }
    $statusFilter = $rawStatus;
}

$pagination = parsePaginationParams($_GET, 20, 50);
$q = normalizeTextInput($_GET['q'] ?? '', 120);

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $clauses = [];
    $bindings = [];
    if ($statusFilter !== null) {
        $clauses[] = 'o.status = :status_filter';
        $bindings[':status_filter'] = $statusFilter;
    }
    if ($q !== '') {
        $like = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $q) . '%';
        $clauses[] = "(o.order_code LIKE :q_code ESCAPE '!' OR o.customer_name LIKE :q_name ESCAPE '!' OR o.customer_mobile LIKE :q_mob ESCAPE '!' OR o.customer_email LIKE :q_mail ESCAPE '!' OR COALESCE(o.tracking_code, '') LIKE :q_track ESCAPE '!')";
        $bindings[':q_code'] = $like;
        $bindings[':q_name'] = $like;
        $bindings[':q_mob'] = $like;
        $bindings[':q_mail'] = $like;
        $bindings[':q_track'] = $like;
    }
    $whereSql = !empty($clauses) ? implode(' AND ', $clauses) : '1 = 1';

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM orders o WHERE {$whereSql}");
    foreach ($bindings as $ph => $val) {
        $countStmt->bindValue($ph, $val, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $orders = [];

    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $orderStmt = $pdo->prepare(
            "SELECT
                o.id,
                o.order_code,
                o.user_id,
                COALESCE(NULLIF(o.customer_email, ''), u.email) AS customer_email,
                COALESCE(NULLIF(o.customer_name, ''), u.full_name) AS customer_name,
                COALESCE(NULLIF(o.customer_mobile, ''), u.mobile) AS customer_mobile,
                o.delivery_address,
                o.delivery_method,
                o.payment_method,
                o.currency_code,
                o.exchange_rate_irt,
                o.exchange_rate_try,
                o.exchange_rate_try_irt,
                o.rate_source,
                o.tracking_code,
                o.subtotal,
                o.shipping,
                o.total,
                o.subtotal_irt,
                o.shipping_irt,
                o.total_irt,
                o.total_irr,
                o.total_try,
                o.status,
                o.created_at,
                o.updated_at
             FROM orders o
             LEFT JOIN users u ON u.id = o.user_id
             WHERE {$whereSql}
             ORDER BY o.created_at DESC, o.id DESC
             LIMIT :limit OFFSET :offset"
        );
        foreach ($bindings as $ph => $val) {
            $orderStmt->bindValue($ph, $val, PDO::PARAM_STR);
        }
        $orderStmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $orderStmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $orderStmt->execute();
        $orderRows = $orderStmt->fetchAll();

        $orderIds = array_map(static fn (array $r): int => (int) $r['id'], $orderRows);
        $itemsByOrderId = [];

        if (!empty($orderIds)) {
            $placeholders = [];
            foreach ($orderIds as $idx => $oid) {
                $placeholders[':oid_' . $idx] = $oid;
            }
            $inSql = implode(', ', array_keys($placeholders));
            $itemStmt = $pdo->prepare(
                "SELECT order_id, part_db_id, part_id, oem_code, title_fa, title_tr, title_en,
                        unit_price, line_total, unit_price_irt, unit_price_try, line_total_irt, line_total_try, quantity
                 FROM order_items
                 WHERE order_id IN ({$inSql})
                 ORDER BY id ASC"
            );
            foreach ($placeholders as $ph => $oid) {
                $itemStmt->bindValue($ph, $oid, PDO::PARAM_INT);
            }
            $itemStmt->execute();

            foreach ($itemStmt->fetchAll() as $itemRow) {
                $oid = (int) $itemRow['order_id'];
                $unitPrice = (float) $itemRow['unit_price'];
                $qty = (int) $itemRow['quantity'];
                $lineTotal = (float) ($itemRow['line_total'] > 0 ? $itemRow['line_total'] : ($unitPrice * $qty));

                $itemsByOrderId[$oid][] = [
                    'part_db_id' => $itemRow['part_db_id'] !== null ? (int) $itemRow['part_db_id'] : null,
                    'part_id' => (string) $itemRow['part_id'],
                    'oem_code' => (string) $itemRow['oem_code'],
                    'title' => [
                        'fa' => (string) $itemRow['title_fa'],
                        'tr' => (string) $itemRow['title_tr'],
                        'en' => (string) $itemRow['title_en'],
                    ],
                    'unit_price' => $unitPrice,
                    'line_total' => $lineTotal,
                    'unit_price_irt' => (int) ($itemRow['unit_price_irt'] ?? 0),
                    'unit_price_try' => (float) ($itemRow['unit_price_try'] ?? 0),
                    'line_total_irt' => (int) ($itemRow['line_total_irt'] ?? 0),
                    'line_total_try' => (float) ($itemRow['line_total_try'] ?? 0),
                    'quantity' => $qty,
                ];
            }
        }

        foreach ($orderRows as $row) {
            $oid = (int) $row['id'];
            $rateIrt = (float) ($row['exchange_rate_irt'] ?: 298000);
            $rateTry = (float) ($row['exchange_rate_try'] ?: 38.0);
            $rateTryIrt = (float) ($row['exchange_rate_try_irt'] ?: round($rateIrt / max(0.01, $rateTry), 2));
            $totalUsd = (float) $row['total'];
            $totalIrt = (int) ($row['total_irt'] ?: round($totalUsd * $rateIrt));
            $totalIrr = (int) ($row['total_irr'] ?: ($totalIrt * 10));
            $totalTry = (float) ($row['total_try'] ?: round($totalUsd * $rateTry, 2));

            $orders[] = [
                'order_id' => $oid,
                'order_number' => (string) $row['order_code'],
                'user_id' => (int) $row['user_id'],
                'status' => (string) $row['status'],
                'customer_email' => (string) $row['customer_email'],
                'customer_name' => (string) $row['customer_name'],
                'customer_mobile' => (string) $row['customer_mobile'],
                'delivery_address' => (string) $row['delivery_address'],
                'delivery_method' => (string) ($row['delivery_method'] ?: 'standard'),
                'payment_method' => (string) ($row['payment_method'] ?: 'online'),
                'currency_code' => (string) ($row['currency_code'] ?: 'IRT'),
                'exchange_rate_irt' => $rateIrt,
                'exchange_rate_try' => $rateTry,
                'exchange_rate_try_irt' => $rateTryIrt,
                'rate_source' => (string) ($row['rate_source'] ?: 'live_feed'),
                'tracking_code' => (string) ($row['tracking_code'] ?? ''),
                'subtotal' => (float) $row['subtotal'],
                'shipping' => (float) $row['shipping'],
                'total_amount' => $totalUsd,
                'subtotal_irt' => (int) ($row['subtotal_irt'] ?: round(((float) $row['subtotal']) * $rateIrt)),
                'shipping_irt' => (int) ($row['shipping_irt'] ?: round(((float) $row['shipping']) * $rateIrt)),
                'total_irt' => $totalIrt,
                'total_irr' => $totalIrr,
                'total_try' => $totalTry,
                'items' => $itemsByOrderId[$oid] ?? [],
                'created_at' => (string) $row['created_at'],
                'updated_at' => (string) $row['updated_at'],
            ];
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'orders' => $orders,
        'allowed_statuses' => RENOARMAN_ORDER_STATUSES,
        'pagination' => [
            'total_items' => $totalItems,
            'total_pages' => $totalPages,
            'current_page' => $pagination['page'],
            'per_page' => $pagination['per_page'],
            'has_next_page' => $totalPages > 0 && $pagination['page'] < $totalPages,
            'has_prev_page' => $totalPages > 0 && $pagination['page'] > 1,
        ],
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/admin/orders/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در دریافت فهرست سفارشات.',
            'Sipariş listesi yüklenirken sunucu hatası oluştu.',
            'Unable to load customer orders right now.'
        ),
    ], 500);
}
