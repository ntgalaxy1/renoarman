<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$input = readJsonInput();
$lang = getActiveLang($input);

$deliveryAddress = trim((string) ($input['delivery_address'] ?? ''));
$items = $input['items'] ?? [];

if (!is_array($items) || empty($items)) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'سبد خرید شما خالی است.',
            'Alışveriş sepetiniz boş.',
            'Your shopping cart is empty.'
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $user = requireAuthenticatedUser($pdo, $lang);

    $finalAddress = $deliveryAddress !== '' ? $deliveryAddress : (string) $user['full_address'];
    if (mb_strlen($finalAddress) < 12) {
        sendJson([
            'ok' => false,
            'error' => trMsg(
                $lang,
                'لطفاً آدرس کامل تحویل سفارش را وارد کنید.',
                'Lütfen tam teslimat adresini giriniz.',
                'Please provide a complete delivery address.'
            ),
        ], 422);
    }

    $pdo->beginTransaction();

    $subtotal = 0.0;
    $resolvedItems = [];
    $partStmt = $pdo->prepare('SELECT id, oem_code, name_fa, name_tr, name_en, price, stock FROM parts WHERE id = :id FOR UPDATE');
    $stockStmt = $pdo->prepare('UPDATE parts SET stock = stock - :qty WHERE id = :id AND stock >= :qty');

    foreach ($items as $cartItem) {
        $partId = trim((string) ($cartItem['partId'] ?? ''));
        $qty = max(1, (int) ($cartItem['quantity'] ?? 1));

        $partStmt->execute([':id' => $partId]);
        $part = $partStmt->fetch();
        if (!$part || (int) $part['stock'] < $qty) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'error' => trMsg(
                    $lang,
                    'موجودی یکی از قطعات انتخابی در انبار کافی نیست.',
                    'Seçilen parçalardan birinin stok miktarı yetersiz.',
                    'Insufficient warehouse stock for one of the requested parts.'
                ),
            ], 409);
        }

        $stockStmt->execute([':qty' => $qty, ':id' => $partId]);
        $unitPrice = (float) $part['price'];
        $subtotal += $unitPrice * $qty;

        $resolvedItems[] = [
            'partId' => (string) $part['id'],
            'oemCode' => (string) $part['oem_code'],
            'title' => [
                'fa' => (string) $part['name_fa'],
                'tr' => (string) $part['name_tr'],
                'en' => (string) $part['name_en'],
            ],
            'unitPriceUsd' => $unitPrice,
            'quantity' => $qty,
        ];
    }

    $shipping = $subtotal >= 150.0 ? 0.0 : 12.0;
    $total = $subtotal + $shipping;
    $orderCode = 'RNP-' . random_int(100000, 999999);

    $orderStmt = $pdo->prepare(
        'INSERT INTO orders (
            order_code, user_id, customer_email, customer_name, customer_mobile,
            delivery_address, subtotal, shipping, total, status, created_at
         ) VALUES (
            :order_code, :user_id, :customer_email, :customer_name, :customer_mobile,
            :delivery_address, :subtotal, :shipping, :total, "confirmed", NOW()
         )'
    );
    $orderStmt->execute([
        ':order_code' => $orderCode,
        ':user_id' => (int) $user['id'],
        ':customer_email' => (string) $user['email'],
        ':customer_name' => (string) $user['full_name'],
        ':customer_mobile' => (string) $user['mobile'],
        ':delivery_address' => $finalAddress,
        ':subtotal' => $subtotal,
        ':shipping' => $shipping,
        ':total' => $total,
    ]);

    $orderDbId = (int) $pdo->lastInsertId();

    $itemStmt = $pdo->prepare(
        'INSERT INTO order_items (
            order_id, part_id, oem_code, title_fa, title_tr, title_en, unit_price, quantity
         ) VALUES (
            :order_id, :part_id, :oem_code, :title_fa, :title_tr, :title_en, :unit_price, :quantity
         )'
    );

    foreach ($resolvedItems as $line) {
        $itemStmt->execute([
            ':order_id' => $orderDbId,
            ':part_id' => $line['partId'],
            ':oem_code' => $line['oemCode'],
            ':title_fa' => $line['title']['fa'],
            ':title_tr' => $line['title']['tr'],
            ':title_en' => $line['title']['en'],
            ':unit_price' => $line['unitPriceUsd'],
            ':quantity' => $line['quantity'],
        ]);
    }

    // Keep user's default delivery address in sync if updated during checkout
    if ($finalAddress !== (string) $user['full_address']) {
        $addrUpd = $pdo->prepare('UPDATE users SET full_address = :addr WHERE id = :id');
        $addrUpd->execute([':addr' => $finalAddress, ':id' => (int) $user['id']]);
    }

    $pdo->commit();

    sendJson([
        'ok' => true,
        'order' => [
            'orderId' => $orderCode,
            'customerEmail' => (string) $user['email'],
            'customerName' => (string) $user['full_name'],
            'customerMobile' => (string) $user['mobile'],
            'deliveryAddress' => $finalAddress,
            'items' => $resolvedItems,
            'subtotalUsd' => $subtotal,
            'shippingUsd' => $shipping,
            'totalUsd' => $total,
            'createdAt' => gmdate('c'),
            'status' => 'confirmed',
        ],
    ], 201);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطا در ثبت سفارش.',
            'Sipariş oluşturulurken sunucu hatası oluştu.',
            'Server error while creating order.'
        ),
    ], 500);
}
