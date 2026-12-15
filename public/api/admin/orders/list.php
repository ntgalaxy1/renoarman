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
                o.tracking_code,
                o.subtotal,
                o.shipping,
                o.total,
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
                        unit_price, line_total, quantity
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
                    'quantity' => $qty,
                ];
            }
        }

        foreach ($orderRows as $row) {
            $oid = (int) $row['id'];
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
                'tracking_code' => (string) ($row['tracking_code'] ?? ''),
                'subtotal' => (float) $row['subtotal'],
                'shipping' => (float) $row['shipping'],
                'total_amount' => (float) $row['total'],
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
