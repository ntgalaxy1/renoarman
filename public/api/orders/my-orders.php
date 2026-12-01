<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$lang = getActiveLang($_GET);

try {
    $pdo = getDbConnection();
    $user = requireAuthenticatedUser($pdo, $lang);

    $stmt = $pdo->prepare(
        'SELECT id, order_code, customer_email, customer_name, customer_mobile,
                delivery_address, subtotal, shipping, total, status, created_at
         FROM orders
         WHERE user_id = :user_id
         ORDER BY created_at DESC'
    );
    $stmt->execute([':user_id' => (int) $user['id']]);
    $orderRows = $stmt->fetchAll();

    $itemStmt = $pdo->prepare(
        'SELECT part_id, oem_code, title_fa, title_tr, title_en, unit_price, quantity
         FROM order_items
         WHERE order_id = :order_id'
    );

    $orders = [];
    foreach ($orderRows as $row) {
        $itemStmt->execute([':order_id' => (int) $row['id']]);
        $items = array_map(static function (array $item): array {
            return [
                'partId' => (string) $item['part_id'],
                'oemCode' => (string) $item['oem_code'],
                'title' => [
                    'fa' => (string) $item['title_fa'],
                    'tr' => (string) $item['title_tr'],
                    'en' => (string) $item['title_en'],
                ],
                'unitPriceUsd' => (float) $item['unit_price'],
                'quantity' => (int) $item['quantity'],
            ];
        }, $itemStmt->fetchAll());

        $orders[] = [
            'orderId' => (string) $row['order_code'],
            'customerEmail' => (string) $row['customer_email'],
            'customerName' => (string) $row['customer_name'],
            'customerMobile' => (string) $row['customer_mobile'],
            'deliveryAddress' => (string) $row['delivery_address'],
            'items' => $items,
            'subtotalUsd' => (float) $row['subtotal'],
            'shippingUsd' => (float) $row['shipping'],
            'totalUsd' => (float) $row['total'],
            'createdAt' => (string) $row['created_at'],
            'status' => (string) $row['status'],
        ];
    }

    sendJson([
        'ok' => true,
        'orders' => $orders,
    ]);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطا در دریافت سوابق سفارش.',
            'Sipariş geçmişi alınırken hata oluştu.',
            'Failed to load customer order history.'
        ),
    ], 500);
}
