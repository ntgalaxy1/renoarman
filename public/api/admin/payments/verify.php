<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Payment Verification & Order Finalization Endpoint
 * Route: POST /api/admin/payments/verify.php
 *
 * Inside a single PDO transaction:
 * - Updates `payments.status` to `approved` or `rejected` with verifier metadata.
 * - On `approved`, automatically finalizes the linked order (`orders.status = 'confirmed'`)
 *   so it is immediately Ready to Ship (`نهایی‌شده و آماده ارسال`).
 */

require_once __DIR__ . '/../../db.php';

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

$paymentId = parsePositiveIntId($input['payment_id'] ?? ($input['id'] ?? null));
$action = strtolower(normalizeTextInput($input['action'] ?? ($input['status'] ?? ''), 24));
$notes = normalizeTextInput($input['notes'] ?? '', 500);

if ($paymentId === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'شناسه معتبر پرداخت الزامی است.', 'Geçerli bir ödeme kimliği zorunludur.', 'Valid payment_id is required.'),
    ], 400);
}

$targetStatus = match ($action) {
    'approve', 'approved' => 'approved',
    'reject', 'rejected' => 'rejected',
    default => null,
};

if ($targetStatus === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'عملیات تایید یا رد پرداخت نامعتبر است.', 'Ödeme onay/ret işlemi geçersiz.', 'Action must be approve or reject.'),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);
    $adminEmail = (string) ($admin['email'] ?? 'admin@renoarman.com');

    $pdo->beginTransaction();

    $lockStmt = $pdo->prepare(
        'SELECT id, order_id, reference_code, amount_toman, amount_usd, status
         FROM payments
         WHERE id = :id
         FOR UPDATE'
    );
    $lockStmt->bindValue(':id', $paymentId, PDO::PARAM_INT);
    $lockStmt->execute();
    $payment = $lockStmt->fetch();

    if (!$payment) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg($lang, 'رکورد پرداخت یافت نشد.', 'Ödeme kaydı bulunamadı.', 'Payment record not found.'),
        ], 404);
    }

    $nowUtc = gmdate('Y-m-d H:i:s');
    $updPay = $pdo->prepare(
        'UPDATE payments
         SET status = :status, verified_by = :verified_by, verified_at = :verified_at, notes = :notes
         WHERE id = :id'
    );
    $updPay->execute([
        ':status' => $targetStatus,
        ':verified_by' => $adminEmail,
        ':verified_at' => $nowUtc,
        ':notes' => $notes,
        ':id' => $paymentId,
    ]);

    $linkedOrderId = (int) $payment['order_id'];
    $newOrderStatus = null;

    if ($linkedOrderId > 0) {
        $orderStmt = $pdo->prepare('SELECT id, order_code, status FROM orders WHERE id = :oid FOR UPDATE');
        $orderStmt->bindValue(':oid', $linkedOrderId, PDO::PARAM_INT);
        $orderStmt->execute();
        $orderRow = $orderStmt->fetch();

        if ($orderRow) {
            if ($targetStatus === 'approved' && in_array((string) $orderRow['status'], ['pending', 'paid'], true)) {
                $newOrderStatus = 'confirmed';
                $updOrd = $pdo->prepare('UPDATE orders SET status = :st WHERE id = :oid');
                $updOrd->execute([':st' => $newOrderStatus, ':oid' => $linkedOrderId]);
            } else {
                $newOrderStatus = (string) $orderRow['status'];
            }
        }
    }

    $pdo->commit();

    recordAdminLog(
        $pdo,
        $adminEmail,
        'payment_' . $targetStatus,
        'payment',
        (string) $paymentId,
        sprintf(
            'Payment %s (%s) marked %s%s',
            (string) $payment['reference_code'],
            number_format((int) $payment['amount_toman']) . ' Toman',
            $targetStatus,
            $newOrderStatus ? (' -> Order #' . $linkedOrderId . ' ' . $newOrderStatus) : ''
        )
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => $targetStatus === 'approved'
            ? trMsg($lang, 'پرداخت تایید و سفارش مرتبط نهایی و آماده ارسال شد.', 'Ödeme onaylandı ve ilgili sipariş sevkiyata hazır hale getirildi.', 'Payment approved and linked order finalized as Confirmed / Ready to Ship.')
            : trMsg($lang, 'پرداخت رد شد و وضعیت در سیستم ثبت گردید.', 'Ödeme reddedildi ve sisteme kaydedildi.', 'Payment rejected and logged.'),
        'payment' => [
            'id' => $paymentId,
            'order_id' => $linkedOrderId,
            'status' => $targetStatus,
            'verified_by' => $adminEmail,
            'verified_at' => $nowUtc,
            'notes' => $notes,
            'order_status' => $newOrderStatus,
        ],
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/payments/verify.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در تایید پرداخت.', 'Ödeme doğrulamasında sunucu hatası.', 'Server error while verifying payment.'),
    ], 500);
}
