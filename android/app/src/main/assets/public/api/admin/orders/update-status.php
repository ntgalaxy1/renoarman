<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Order Status Update Endpoint
 * Route: POST /api/admin/orders/update-status.php
 *
 * Validates admin authorization, positive integer `order_id`, and allowlisted
 * `status` (`pending`, `confirmed`, `preparing`, `processing`, `shipped`,
 * `delivered`, `cancelled`), persists automatically to MySQL inside a transaction,
 * and returns the updated order state.
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست. از POST استفاده کنید.',
            'İstek yöntemi desteklenmiyor. POST kullanınız.',
            'Method Not Allowed. Use POST.'
        ),
    ], 405);
}

$orderId = parsePositiveIntId($input['order_id'] ?? ($input['id'] ?? null));
if ($orderId === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'شناسه عددی معتبر سفارش (order_id) الزامی است.',
            'Geçerli bir pozitif tam sayı sipariş kimliği (order_id) zorunludur.',
            'A valid positive integer order_id is required.'
        ),
    ], 400);
}

$newStatus = strtolower(normalizeTextInput($input['status'] ?? '', 32));
if (!in_array($newStatus, RENOARMAN_ORDER_STATUSES, true)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'وضعیت سفارش انتخاب‌شده مجاز نیست.',
            'Seçilen sipariş durumu geçersiz.',
            'Invalid order status value. Allowed statuses: ' . implode(', ', RENOARMAN_ORDER_STATUSES)
        ),
    ], 422);
}

$hasTrackingCode = array_key_exists('tracking_code', $input) || array_key_exists('trackingCode', $input);
$trackingCode = $hasTrackingCode
    ? normalizeTextInput($input['tracking_code'] ?? ($input['trackingCode'] ?? ''), 80)
    : null;

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    $checkStmt = $pdo->prepare(
        'SELECT id, order_code, status, tracking_code, updated_at
         FROM orders
         WHERE id = :id
         FOR UPDATE'
    );
    $checkStmt->bindValue(':id', $orderId, PDO::PARAM_INT);
    $checkStmt->execute();
    $order = $checkStmt->fetch();

    if (!$order) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'سفارش مورد نظر در پایگاه داده یافت نشد.',
                'Belirtilen sipariş veritabanında bulunamadı.',
                'Order not found.'
            ),
        ], 404);
    }

    $previousStatus = (string) $order['status'];

    if ($hasTrackingCode) {
        $updateStmt = $pdo->prepare(
            'UPDATE orders
             SET status = :status, tracking_code = :tracking_code
             WHERE id = :id'
        );
        $updateStmt->bindValue(':status', $newStatus, PDO::PARAM_STR);
        if ($trackingCode === '' || $trackingCode === null) {
            $updateStmt->bindValue(':tracking_code', null, PDO::PARAM_NULL);
        } else {
            $updateStmt->bindValue(':tracking_code', $trackingCode, PDO::PARAM_STR);
        }
        $updateStmt->bindValue(':id', $orderId, PDO::PARAM_INT);
        $updateStmt->execute();
    } else {
        $updateStmt = $pdo->prepare(
            'UPDATE orders
             SET status = :status
             WHERE id = :id'
        );
        $updateStmt->bindValue(':status', $newStatus, PDO::PARAM_STR);
        $updateStmt->bindValue(':id', $orderId, PDO::PARAM_INT);
        $updateStmt->execute();
    }

    $reloadStmt = $pdo->prepare(
        'SELECT id, order_code, status, tracking_code, created_at, updated_at
         FROM orders
         WHERE id = :id
         LIMIT 1'
    );
    $reloadStmt->bindValue(':id', $orderId, PDO::PARAM_INT);
    $reloadStmt->execute();
    $updated = $reloadStmt->fetch();

    $pdo->commit();

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'order_status_update',
        'order',
        (string) $orderId,
        sprintf(
            'Order %s status %s -> %s%s',
            (string) ($updated['order_code'] ?? $order['order_code']),
            $previousStatus,
            $newStatus,
            !empty($updated['tracking_code']) ? (' (Tracking: ' . $updated['tracking_code'] . ')') : ''
        )
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'وضعیت سفارش و کد رهگیری با موفقیت به‌روزرسانی شد.',
            'Sipariş durumu ve kargo takip kodu başarıyla güncellendi.',
            'Order status and tracking code updated successfully.'
        ),
        'order' => [
            'order_id' => (int) ($updated['id'] ?? $orderId),
            'order_number' => (string) ($updated['order_code'] ?? $order['order_code']),
            'previous_status' => $previousStatus,
            'status' => (string) ($updated['status'] ?? $newStatus),
            'tracking_code' => (string) ($updated['tracking_code'] ?? ''),
            'created_at' => (string) ($updated['created_at'] ?? ''),
            'updated_at' => (string) ($updated['updated_at'] ?? gmdate('c')),
        ],
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/orders/update-status.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در به‌روزرسانی وضعیت سفارش.',
            'Sipariş durumu güncellenirken sunucu hatası oluştu.',
            'Server error while updating order status.'
        ),
    ], 500);
}
