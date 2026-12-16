<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Atomic Order Placement Endpoint
 * Route: POST /api/orders/create.php
 *
 * Validates authenticated customer, cart items, shipping address/mobile, and
 * delivery/payment selection; recalculates all prices and totals authoritatively
 * from MySQL `parts`; verifies and decrements inventory inside a PDO transaction.
 */

require_once __DIR__ . '/../db.php';

$input = readJsonInput();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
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

$rawItems = $input['items'] ?? [];
if (!is_array($rawItems) || empty($rawItems)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'سبد خرید شما خالی است. حداقل یک قطعه اضافه کنید.',
            'Alışveriş sepetiniz boş. En az bir parça ekleyiniz.',
            'Your shopping cart is empty. Add at least one spare part.'
        ),
    ], 422);
}

// Aggregate and validate cart quantities (1..99 per part) to prevent duplicate-line stock bypass
$aggregatedCart = [];
foreach ($rawItems as $cartRow) {
    if (!is_array($cartRow)) {
        continue;
    }
    $partId = normalizeTextInput($cartRow['part_id'] ?? ($cartRow['partId'] ?? ''), 64);
    $qtyRaw = filter_var($cartRow['quantity'] ?? 0, FILTER_VALIDATE_INT);
    if ($partId === '' || $qtyRaw === false || (int) $qtyRaw < 1 || (int) $qtyRaw > 99) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'شناسه یا تعداد یکی از قطعات سبد خرید نامعتبر است.',
                'Sepetteki parçalardan birinin kodu veya adedi geçersiz.',
                'One of the cart items has an invalid part ID or quantity.'
            ),
        ], 422);
    }
    $aggregatedCart[$partId] = min(99, ($aggregatedCart[$partId] ?? 0) + (int) $qtyRaw);
}

if (empty($aggregatedCart) || count($aggregatedCart) > 50) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'تعداد اقلام سبد خرید نامعتبر است.',
            'Sepetteki ürün sayısı geçersiz.',
            'Invalid number of cart items.'
        ),
    ], 422);
}

$rawDeliveryMethod = strtolower(normalizeTextInput($input['delivery_method'] ?? ($input['deliveryMethod'] ?? 'standard'), 32));
$deliveryMethod = in_array($rawDeliveryMethod, ['standard', 'express'], true)
    ? $rawDeliveryMethod
    : 'standard';

$rawPaymentMethod = strtolower(normalizeTextInput($input['payment_method'] ?? ($input['paymentMethod'] ?? 'online'), 32));
$paymentMethod = in_array($rawPaymentMethod, ['online', 'cod', 'bank_transfer'], true)
    ? $rawPaymentMethod
    : 'online';

try {
    $pdo = getDbConnection();
    ensureAdminSchema($pdo);
    $user = requireAuthenticatedUser($pdo, $lang);
    $userId = (int) $user['id'];

    $submittedAddress = normalizeTextInput($input['delivery_address'] ?? ($input['deliveryAddress'] ?? ''), 500);
    $finalAddress = $submittedAddress !== '' ? $submittedAddress : (string) $user['full_address'];
    if (($addrErr = validateAddressField($finalAddress, $lang)) !== null) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => $addrErr,
        ], 422);
    }

    $submittedMobile = normalizeMobileInput($input['contact_mobile'] ?? ($input['customer_mobile'] ?? ''));
    $finalMobile = $submittedMobile !== '' ? $submittedMobile : (string) $user['mobile'];
    if (($mobErr = validateMobileField($finalMobile, $lang)) !== null) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => $mobErr,
        ], 422);
    }

    $pdo->beginTransaction();

    $partByIdStmt = $pdo->prepare(
        'SELECT id, slug, oem_code, name_fa, name_tr, name_en, price, stock_qty
         FROM parts
         WHERE id = :id AND is_active = 1
         FOR UPDATE'
    );
    $partBySlugStmt = $pdo->prepare(
        'SELECT id, slug, oem_code, name_fa, name_tr, name_en, price, stock_qty
         FROM parts
         WHERE slug = :slug AND is_active = 1
         FOR UPDATE'
    );
    // Unique placeholders (:qty_deduct and :qty_check) required for native PDO prepares
    $stockStmt = $pdo->prepare(
        'UPDATE parts
         SET stock_qty = stock_qty - :qty_deduct
         WHERE id = :id AND stock_qty >= :qty_check'
    );

    $subtotal = 0.0;
    $resolvedItems = [];

    foreach ($aggregatedCart as $partKey => $qty) {
        $numericPartId = parsePositiveIntId($partKey);
        if ($numericPartId !== null) {
            $partByIdStmt->bindValue(':id', $numericPartId, PDO::PARAM_INT);
            $partByIdStmt->execute();
            $part = $partByIdStmt->fetch();
        } else {
            $partBySlugStmt->bindValue(':slug', $partKey, PDO::PARAM_STR);
            $partBySlugStmt->execute();
            $part = $partBySlugStmt->fetch();
        }

        if (!$part) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'یکی از قطعات انتخابی در کاتالوگ موجود نیست.',
                    'Seçilen parçalardan biri katalogda bulunamadı.',
                    'One of the selected spare parts no longer exists in the catalog.'
                ),
            ], 404);
        }

        $resolvedPartDbId = (int) $part['id'];
        $resolvedPartSlug = !empty($part['slug']) ? (string) $part['slug'] : (string) $resolvedPartDbId;

        if ((int) $part['stock_qty'] < $qty) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'موجودی یکی از قطعات انتخابی در انبار کافی نیست.',
                    'Seçilen parçalardan birinin stok miktarı yetersiz.',
                    'Insufficient warehouse stock for one of the requested parts.'
                ),
            ], 409);
        }

        $stockStmt->bindValue(':qty_deduct', $qty, PDO::PARAM_INT);
        $stockStmt->bindValue(':id', $resolvedPartDbId, PDO::PARAM_INT);
        $stockStmt->bindValue(':qty_check', $qty, PDO::PARAM_INT);
        $stockStmt->execute();

        if ($stockStmt->rowCount() !== 1) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'تغییر همزمان موجودی انبار رخ داد. لطفاً مجدداً تلاش کنید.',
                    'Stok güncellemesi sırasında çakışma oluştu. Lütfen tekrar deneyin.',
                    'Concurrent inventory update detected. Please try again.'
                ),
            ], 409);
        }

        // Authoritative price taken strictly from MySQL `parts` table
        $unitPrice = round((float) $part['price'], 2);
        $lineTotal = round($unitPrice * $qty, 2);
        $subtotal = round($subtotal + $lineTotal, 2);

        $resolvedItems[] = [
            'part_db_id' => $resolvedPartDbId,
            'part_id' => $resolvedPartSlug,
            'oem_code' => (string) $part['oem_code'],
            'title' => [
                'fa' => (string) $part['name_fa'],
                'tr' => (string) $part['name_tr'],
                'en' => (string) $part['name_en'],
            ],
            'unit_price' => $unitPrice,
            'line_total' => $lineTotal,
            'quantity' => $qty,
        ];
    }

    // Authoritative server-side shipping calculation
    if ($deliveryMethod === 'express') {
        $shipping = $subtotal >= 250.0 ? 0.0 : 18.0;
    } else {
        $shipping = $subtotal >= 150.0 ? 0.0 : 12.0;
    }
    $totalAmount = round($subtotal + $shipping, 2);
    $orderNumber = 'RNP-' . random_int(100000, 999999);

    $orderStmt = $pdo->prepare(
        'INSERT INTO orders (
            order_code, user_id, customer_email, customer_name, customer_mobile,
            delivery_address, delivery_method, payment_method,
            subtotal, shipping, total, status, created_at
         ) VALUES (
            :order_code, :user_id, :customer_email, :customer_name, :customer_mobile,
            :delivery_address, :delivery_method, :payment_method,
            :subtotal, :shipping, :total, :status, NOW()
         )'
    );
    $orderStmt->bindValue(':order_code', $orderNumber, PDO::PARAM_STR);
    $orderStmt->bindValue(':user_id', $userId, PDO::PARAM_INT);
    $orderStmt->bindValue(':customer_email', (string) $user['email'], PDO::PARAM_STR);
    $orderStmt->bindValue(':customer_name', (string) $user['full_name'], PDO::PARAM_STR);
    $orderStmt->bindValue(':customer_mobile', $finalMobile, PDO::PARAM_STR);
    $orderStmt->bindValue(':delivery_address', $finalAddress, PDO::PARAM_STR);
    $orderStmt->bindValue(':delivery_method', $deliveryMethod, PDO::PARAM_STR);
    $orderStmt->bindValue(':payment_method', $paymentMethod, PDO::PARAM_STR);
    $orderStmt->bindValue(':subtotal', number_format($subtotal, 2, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':shipping', number_format($shipping, 2, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':total', number_format($totalAmount, 2, '.', ''), PDO::PARAM_STR);
    $initialOrderStatus = $paymentMethod === 'online' ? 'paid' : 'pending';
    $orderStmt->bindValue(':status', $initialOrderStatus, PDO::PARAM_STR);
    $orderStmt->execute();

    $orderDbId = (int) $pdo->lastInsertId();

    $itemStmt = $pdo->prepare(
        'INSERT INTO order_items (
            order_id, part_db_id, part_id, oem_code, title_fa, title_tr, title_en,
            unit_price, line_total, quantity
         ) VALUES (
            :order_id, :part_db_id, :part_id, :oem_code, :title_fa, :title_tr, :title_en,
            :unit_price, :line_total, :quantity
         )'
    );

    foreach ($resolvedItems as $line) {
        $itemStmt->bindValue(':order_id', $orderDbId, PDO::PARAM_INT);
        $itemStmt->bindValue(':part_db_id', $line['part_db_id'], PDO::PARAM_INT);
        $itemStmt->bindValue(':part_id', $line['part_id'], PDO::PARAM_STR);
        $itemStmt->bindValue(':oem_code', $line['oem_code'], PDO::PARAM_STR);
        $itemStmt->bindValue(':title_fa', $line['title']['fa'], PDO::PARAM_STR);
        $itemStmt->bindValue(':title_tr', $line['title']['tr'], PDO::PARAM_STR);
        $itemStmt->bindValue(':title_en', $line['title']['en'], PDO::PARAM_STR);
        $itemStmt->bindValue(':unit_price', number_format($line['unit_price'], 2, '.', ''), PDO::PARAM_STR);
        $itemStmt->bindValue(':line_total', number_format($line['line_total'], 2, '.', ''), PDO::PARAM_STR);
        $itemStmt->bindValue(':quantity', $line['quantity'], PDO::PARAM_INT);
        $itemStmt->execute();
    }

    // Keep user's default shipping address/mobile synchronized if updated during checkout
    if ($finalAddress !== (string) $user['full_address'] || $finalMobile !== (string) $user['mobile']) {
        $syncStmt = $pdo->prepare(
            'UPDATE users
             SET full_address = :full_address,
                 mobile = :mobile
             WHERE id = :id'
        );
        $syncStmt->bindValue(':full_address', $finalAddress, PDO::PARAM_STR);
        $syncStmt->bindValue(':mobile', $finalMobile, PDO::PARAM_STR);
        $syncStmt->bindValue(':id', $userId, PDO::PARAM_INT);
        $syncStmt->execute();
    }

    // Record payment transaction for Admin Payments Verification Ledger
    $mappedPayMethod = match ($paymentMethod) {
        'bank_transfer' => 'card_to_card',
        'cod' => 'cod',
        default => 'online_gateway',
    };
    $payRef = 'PAY-' . gmdate('Ymd') . '-' . random_int(100000, 999999);
    $payTracking = 'TRK-' . random_int(10000000, 99999999);
    $amountToman = (int) round($totalAmount * 65000);
    $payStmt = $pdo->prepare(
        'INSERT INTO payments (
            order_id, user_id, reference_code, tracking_code,
            amount_toman, amount_usd, payment_method,
            payer_name, payer_mobile, payer_email, status
         ) VALUES (
            :order_id, :user_id, :reference_code, :tracking_code,
            :amount_toman, :amount_usd, :payment_method,
            :payer_name, :payer_mobile, :payer_email, :status
         )'
    );
    $payStmt->execute([
        ':order_id' => $orderDbId,
        ':user_id' => $userId,
        ':reference_code' => $payRef,
        ':tracking_code' => $payTracking,
        ':amount_toman' => $amountToman,
        ':amount_usd' => number_format($totalAmount, 2, '.', ''),
        ':payment_method' => $mappedPayMethod,
        ':payer_name' => (string) $user['full_name'],
        ':payer_mobile' => $finalMobile,
        ':payer_email' => (string) $user['email'],
        ':status' => 'pending',
    ]);

    $pdo->commit();

    $createdAt = gmdate('c');
    $orderPayload = [
        'order_id' => $orderDbId,
        'order_number' => $orderNumber,
        'status' => $initialOrderStatus,
        'customer_email' => (string) $user['email'],
        'customer_name' => (string) $user['full_name'],
        'customer_mobile' => $finalMobile,
        'delivery_address' => $finalAddress,
        'delivery_method' => $deliveryMethod,
        'payment_method' => $paymentMethod,
        'subtotal' => $subtotal,
        'shipping' => $shipping,
        'total_amount' => $totalAmount,
        'items' => $resolvedItems,
        'created_at' => $createdAt,
    ];

    sendJson([
        'ok' => true,
        'success' => true,
        'order' => $orderPayload,
    ], 201);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/orders/create.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در ثبت نهایی سفارش. لطفاً مجدداً تلاش کنید.',
            'Sipariş oluşturulurken sunucu hatası oluştu. Lütfen tekrar deneyin.',
            'Unable to place order right now. Please try again.'
        ),
    ], 500);
}
