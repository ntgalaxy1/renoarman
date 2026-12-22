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

require_once __DIR__ . '/../rates_service.php';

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

$rawCurrencyCode = strtoupper(normalizeTextInput($input['currency_code'] ?? ($input['currencyCode'] ?? 'IRT'), 8));
$currencyCode = in_array($rawCurrencyCode, ['IRT', 'IRR', 'USD', 'TRY'], true)
    ? $rawCurrencyCode
    : 'IRT';

try {
    $pdo = getDbConnection();
    ensureAdminSchema($pdo);
    $rates = getLiveExchangeRates($pdo, false, false);
    $usdToIrt = max(1000.0, (float) $rates['usd_to_irt']);
    $usdToTry = max(0.01, (float) $rates['usd_to_try']);
    $tryToIrt = max(1.0, (float) ($rates['try_to_irt'] ?? ($usdToIrt / $usdToTry)));
    $irtToIrr = max(1, (int) $rates['irt_to_irr']);
    $rateSource = substr((string) ($rates['source'] ?? 'live_feed'), 0, 64);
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
        'SELECT p.id, p.slug, p.oem_code, p.name_fa, p.name_tr, p.name_en,
                p.price, p.price_toman, p.price_try, p.is_call_for_price, p.stock_qty,
                p.is_active, p.vehicle_id, p.renault_model,
                c.is_active AS category_is_active,
                cp.is_active AS parent_category_is_active,
                v.is_active AS vehicle_is_active,
                (SELECT COUNT(*) FROM vehicles vx WHERE FIND_IN_SET(vx.slug, p.renault_model) > 0) AS mapped_vehicles_total,
                (SELECT COUNT(*) FROM vehicles va WHERE va.is_active = 1 AND FIND_IN_SET(va.slug, p.renault_model) > 0) AS mapped_vehicles_active
         FROM parts p
         INNER JOIN categories c ON c.id = p.category_id
         LEFT JOIN categories cp ON cp.id = c.parent_id
         LEFT JOIN vehicles v ON v.id = p.vehicle_id
         WHERE p.id = :id
         FOR UPDATE'
    );
    $partBySlugStmt = $pdo->prepare(
        'SELECT p.id, p.slug, p.oem_code, p.name_fa, p.name_tr, p.name_en,
                p.price, p.price_toman, p.price_try, p.is_call_for_price, p.stock_qty,
                p.is_active, p.vehicle_id, p.renault_model,
                c.is_active AS category_is_active,
                cp.is_active AS parent_category_is_active,
                v.is_active AS vehicle_is_active,
                (SELECT COUNT(*) FROM vehicles vx WHERE FIND_IN_SET(vx.slug, p.renault_model) > 0) AS mapped_vehicles_total,
                (SELECT COUNT(*) FROM vehicles va WHERE va.is_active = 1 AND FIND_IN_SET(va.slug, p.renault_model) > 0) AS mapped_vehicles_active
         FROM parts p
         INNER JOIN categories c ON c.id = p.category_id
         LEFT JOIN categories cp ON cp.id = c.parent_id
         LEFT JOIN vehicles v ON v.id = p.vehicle_id
         WHERE p.slug = :slug
         FOR UPDATE'
    );
    // Unique placeholders (:qty_deduct and :qty_check) required for native PDO prepares
    $stockStmt = $pdo->prepare(
        'UPDATE parts
         SET stock_qty = stock_qty - :qty_deduct
         WHERE id = :id AND stock_qty >= :qty_check'
    );

    $subtotal = 0.0;
    $subtotalIrt = 0;
    $subtotalTry = 0.0;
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

        $isPartActive = ((int) ($part['is_active'] ?? 1)) === 1;
        $isCatActive = ((int) ($part['category_is_active'] ?? 1)) === 1
            && ($part['parent_category_is_active'] === null || ((int) $part['parent_category_is_active']) === 1);
        $isVehicleActive = ($part['vehicle_id'] === null || $part['vehicle_is_active'] === null || ((int) $part['vehicle_is_active']) === 1)
            && !(((int) ($part['mapped_vehicles_total'] ?? 0)) > 0 && ((int) ($part['mapped_vehicles_active'] ?? 0)) === 0);

        if (!$isPartActive || !$isCatActive || !$isVehicleActive) {
            $pdo->rollBack();
            $oemLabel = (string) ($part['oem_code'] ?? $partKey);
            $reasonMsg = !$isCatActive
                ? trMsg(
                    $lang,
                    sprintf('قطعه %s به دلیل غیرفعال بودن موقت دسته‌بندی آن در دسترس نیست. لطفاً پیش از ثبت سفارش آن را از سبد خرید حذف کنید.', $oemLabel),
                    sprintf('%s kodlu parça, bağlı olduğu kategori geçici olarak gizlendiği için sipariş edilemez. Lütfen sepetten çıkarın.', $oemLabel),
                    sprintf('Part %s is temporarily unavailable because its category is disabled. Please remove it from your cart before checkout.', $oemLabel)
                )
                : (!$isVehicleActive
                    ? trMsg(
                        $lang,
                        sprintf('قطعه %s به دلیل غیرفعال بودن موقت مدل خودروی مرتبط در دسترس نیست. لطفاً پیش از ثبت سفارش آن را از سبد خرید حذف کنید.', $oemLabel),
                        sprintf('%s kodlu parça, bağlı olduğu araç modeli geçici olarak gizlendiği için sipariş edilemez. Lütfen sepetten çıkarın.', $oemLabel),
                        sprintf('Part %s is temporarily unavailable because its vehicle model is disabled. Please remove it from your cart before checkout.', $oemLabel)
                    )
                    : trMsg(
                        $lang,
                        sprintf('قطعه %s در حال حاضر غیرفعال و ناموجود است. لطفاً آن را از سبد خرید حذف کنید.', $oemLabel),
                        sprintf('%s kodlu parça şu anda pasif durumda. Lütfen sepetten çıkarın.', $oemLabel),
                        sprintf('Part %s is currently disabled and unavailable. Please remove it from your cart before checkout.', $oemLabel)
                    ));
            sendJson([
                'ok' => false,
                'success' => false,
                'unavailable_part_id' => (string) $partKey,
                'unavailable_oem_code' => $oemLabel,
                'error' => $reasonMsg,
            ], 409);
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

        if ((int) ($part['is_call_for_price'] ?? 0) === 1) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'یکی از قطعات انتخابی نیازمند استعلام قیمت لحظه‌ای است و امکان ثبت آنلاین مستقیم ندارد.',
                    'Seçilen parçalardan biri fiyat sorgusu gerektiriyor ve doğrudan çevrimiçi sipariş verilemez.',
                    'One of the selected parts requires a live price quote before checkout.'
                ),
            ], 422);
        }

        // Authoritative live-rate tri-currency prices calculated from MySQL `parts` + live `rates`
        $resolvedUnit = resolveLivePartPricesServer($part, $rates);
        $unitPrice = $resolvedUnit['usd'];
        $unitPriceIrt = $resolvedUnit['irt'];
        $unitPriceTry = $resolvedUnit['try_amount'];

        $lineTotal = round($unitPrice * $qty, 2);
        $lineTotalIrt = $unitPriceIrt * $qty;
        $lineTotalTry = round($unitPriceTry * $qty, 2);

        $subtotal = round($subtotal + $lineTotal, 2);
        $subtotalIrt += $lineTotalIrt;
        $subtotalTry = round($subtotalTry + $lineTotalTry, 2);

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
            'unit_price_irt' => $unitPriceIrt,
            'unit_price_try' => $unitPriceTry,
            'line_total_irt' => $lineTotalIrt,
            'line_total_try' => $lineTotalTry,
            'quantity' => $qty,
        ];
    }

    // Authoritative server-side shipping calculation across USD, IRT, IRR, and TRY
    if ($deliveryMethod === 'express') {
        $shipping = $subtotal >= 250.0 ? 0.0 : 18.0;
    } else {
        $shipping = $subtotal >= 150.0 ? 0.0 : 12.0;
    }
    $shippingIrt = (int) round($shipping * $usdToIrt);
    $shippingTry = round($shipping * $usdToTry, 2);

    $totalAmount = round($subtotal + $shipping, 2);
    $totalIrt = $subtotalIrt + $shippingIrt;
    $totalIrr = $totalIrt * $irtToIrr;
    $totalTry = round($subtotalTry + $shippingTry, 2);
    $orderNumber = 'RNP-' . random_int(100000, 999999);

    $orderStmt = $pdo->prepare(
        'INSERT INTO orders (
            order_code, user_id, customer_email, customer_name, customer_mobile,
            delivery_address, delivery_method, payment_method,
            currency_code, exchange_rate_irt, exchange_rate_try, exchange_rate_try_irt, rate_source,
            subtotal, shipping, total,
            subtotal_irt, shipping_irt, total_irt, total_irr, total_try,
            status, created_at
         ) VALUES (
            :order_code, :user_id, :customer_email, :customer_name, :customer_mobile,
            :delivery_address, :delivery_method, :payment_method,
            :currency_code, :exchange_rate_irt, :exchange_rate_try, :exchange_rate_try_irt, :rate_source,
            :subtotal, :shipping, :total,
            :subtotal_irt, :shipping_irt, :total_irt, :total_irr, :total_try,
            :status, NOW()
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
    $orderStmt->bindValue(':currency_code', $currencyCode, PDO::PARAM_STR);
    $orderStmt->bindValue(':exchange_rate_irt', number_format($usdToIrt, 2, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':exchange_rate_try', number_format($usdToTry, 4, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':exchange_rate_try_irt', number_format($tryToIrt, 2, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':rate_source', $rateSource, PDO::PARAM_STR);
    $orderStmt->bindValue(':subtotal', number_format($subtotal, 2, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':shipping', number_format($shipping, 2, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':total', number_format($totalAmount, 2, '.', ''), PDO::PARAM_STR);
    $orderStmt->bindValue(':subtotal_irt', $subtotalIrt, PDO::PARAM_INT);
    $orderStmt->bindValue(':shipping_irt', $shippingIrt, PDO::PARAM_INT);
    $orderStmt->bindValue(':total_irt', $totalIrt, PDO::PARAM_INT);
    $orderStmt->bindValue(':total_irr', $totalIrr, PDO::PARAM_INT);
    $orderStmt->bindValue(':total_try', number_format($totalTry, 2, '.', ''), PDO::PARAM_STR);
    $initialOrderStatus = $paymentMethod === 'online' ? 'paid' : 'pending';
    $orderStmt->bindValue(':status', $initialOrderStatus, PDO::PARAM_STR);
    $orderStmt->execute();

    $orderDbId = (int) $pdo->lastInsertId();

    $itemStmt = $pdo->prepare(
        'INSERT INTO order_items (
            order_id, part_db_id, part_id, oem_code, title_fa, title_tr, title_en,
            unit_price, line_total, unit_price_irt, unit_price_try, line_total_irt, line_total_try, quantity
         ) VALUES (
            :order_id, :part_db_id, :part_id, :oem_code, :title_fa, :title_tr, :title_en,
            :unit_price, :line_total, :unit_price_irt, :unit_price_try, :line_total_irt, :line_total_try, :quantity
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
        $itemStmt->bindValue(':unit_price_irt', (int) $line['unit_price_irt'], PDO::PARAM_INT);
        $itemStmt->bindValue(':unit_price_try', number_format($line['unit_price_try'], 2, '.', ''), PDO::PARAM_STR);
        $itemStmt->bindValue(':line_total_irt', (int) $line['line_total_irt'], PDO::PARAM_INT);
        $itemStmt->bindValue(':line_total_try', number_format($line['line_total_try'], 2, '.', ''), PDO::PARAM_STR);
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
    $payStmt = $pdo->prepare(
        'INSERT INTO payments (
            order_id, user_id, reference_code, tracking_code,
            currency_code, amount_toman, amount_irr, amount_usd, amount_try, payment_method,
            payer_name, payer_mobile, payer_email, status
         ) VALUES (
            :order_id, :user_id, :reference_code, :tracking_code,
            :currency_code, :amount_toman, :amount_irr, :amount_usd, :amount_try, :payment_method,
            :payer_name, :payer_mobile, :payer_email, :status
         )'
    );
    $payStmt->execute([
        ':order_id' => $orderDbId,
        ':user_id' => $userId,
        ':reference_code' => $payRef,
        ':tracking_code' => $payTracking,
        ':currency_code' => $currencyCode,
        ':amount_toman' => $totalIrt,
        ':amount_irr' => $totalIrr,
        ':amount_usd' => number_format($totalAmount, 2, '.', ''),
        ':amount_try' => number_format($totalTry, 2, '.', ''),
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
        'currency_code' => $currencyCode,
        'exchange_rate_irt' => $usdToIrt,
        'exchange_rate_try' => $usdToTry,
        'exchange_rate_try_irt' => $tryToIrt,
        'rate_source' => $rateSource,
        'subtotal' => $subtotal,
        'shipping' => $shipping,
        'total_amount' => $totalAmount,
        'subtotal_irt' => $subtotalIrt,
        'shipping_irt' => $shippingIrt,
        'total_irt' => $totalIrt,
        'total_irr' => $totalIrr,
        'total_try' => $totalTry,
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
    sendSafeDatabaseExceptionResponse(
        $e,
        $lang,
        'RENOARMAN api/orders/create.php',
        'خطا در ثبت نهایی سفارش. لطفاً مجدداً تلاش کنید.',
        'Sipariş oluşturulurken sunucu hatası oluştu. Lütfen tekrar deneyin.',
        'Unable to place order right now. Please try again.'
    );
}
