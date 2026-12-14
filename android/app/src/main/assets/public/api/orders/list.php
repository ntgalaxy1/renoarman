<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Authenticated Customer Order History Endpoint
 * Route: GET /api/orders/list.php
 *
 * Returns only the authenticated user's persisted orders from MySQL with
 * batched order_items lookup (zero N+1 queries) and safe LIMIT/OFFSET pagination.
 */

require_once __DIR__ . '/../db.php';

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

$pageRaw = filter_var($_GET['page'] ?? 1, FILTER_VALIDATE_INT);
$page = ($pageRaw !== false && (int) $pageRaw >= 1) ? (int) $pageRaw : 1;

$limitRaw = filter_var($_GET['limit'] ?? ($_GET['per_page'] ?? 20), FILTER_VALIDATE_INT);
$perPage = ($limitRaw !== false) ? max(1, min(50, (int) $limitRaw)) : 20;

try {
    $pdo = getDbConnection();
    $user = requireAuthenticatedUser($pdo, $lang);
    $userId = (int) $user['id'];

    $countStmt = $pdo->prepare('SELECT COUNT(*) FROM orders WHERE user_id = :user_id');
    $countStmt->bindValue(':user_id', $userId, PDO::PARAM_INT);
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();

    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $perPage) : 0;
    $offset = ($page - 1) * $perPage;

    $orders = [];

    if ($totalItems > 0 && $offset < $totalItems) {
        $orderStmt = $pdo->prepare(
            'SELECT id, order_code, customer_email, customer_name, customer_mobile,
                    delivery_address, delivery_method, payment_method,
                    subtotal, shipping, total, status, created_at
             FROM orders
             WHERE user_id = :user_id
             ORDER BY created_at DESC, id DESC
             LIMIT :limit OFFSET :offset'
        );
        $orderStmt->bindValue(':user_id', $userId, PDO::PARAM_INT);
        $orderStmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $orderStmt->bindValue(':offset', $offset, PDO::PARAM_INT);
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
                "SELECT order_id, part_id, oem_code, title_fa, title_tr, title_en,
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
                'status' => (string) $row['status'],
                'customer_email' => (string) $row['customer_email'],
                'customer_name' => (string) $row['customer_name'],
                'customer_mobile' => (string) $row['customer_mobile'],
                'delivery_address' => (string) $row['delivery_address'],
                'delivery_method' => (string) ($row['delivery_method'] ?: 'standard'),
                'payment_method' => (string) ($row['payment_method'] ?: 'online'),
                'subtotal' => (float) $row['subtotal'],
                'shipping' => (float) $row['shipping'],
                'total_amount' => (float) $row['total'],
                'items' => $itemsByOrderId[$oid] ?? [],
                'created_at' => (string) $row['created_at'],
            ];
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'orders' => $orders,
        'pagination' => [
            'total_items' => $totalItems,
            'total_pages' => $totalPages,
            'current_page' => $page,
            'per_page' => $perPage,
            'has_next_page' => $totalPages > 0 && $page < $totalPages,
            'has_prev_page' => $totalPages > 0 && $page > 1,
        ],
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/orders/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در دریافت سوابق سفارش.',
            'Sipariş geçmişi alınırken hata oluştu.',
            'Unable to load customer order history right now.'
        ),
    ], 500);
}
