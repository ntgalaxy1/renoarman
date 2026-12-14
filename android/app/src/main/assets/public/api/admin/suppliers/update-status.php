<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Supplier Application Status Update Endpoint
 * Route: POST /api/admin/suppliers/update-status.php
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
            'متد درخواست مجاز نیست.',
            'İstek yöntemi desteklenmiyor.',
            'Method Not Allowed.'
        ),
    ], 405);
}

$supplierId = parsePositiveIntId($input['supplier_id'] ?? ($input['id'] ?? null));
if ($supplierId === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'شناسه عددی معتبر درخواست تامین‌کننده الزامی است.',
            'Geçerli bir pozitif tam sayı tedarikçi başvuru kimliği zorunludur.',
            'A valid positive integer supplier application id is required.'
        ),
    ], 400);
}

$newStatus = strtolower(normalizeTextInput($input['status'] ?? '', 32));
if (!in_array($newStatus, RENOARMAN_SUPPLIER_STATUSES, true)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'وضعیت انتخاب‌شده برای تامین‌کننده معتبر نیست.',
            'Seçilen tedarikçi durumu geçersiz.',
            'Invalid supplier status. Allowed: ' . implode(', ', RENOARMAN_SUPPLIER_STATUSES)
        ),
    ], 422);
}

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    $checkStmt = $pdo->prepare('SELECT id, reference_code, status FROM supplier_applications WHERE id = :id FOR UPDATE');
    $checkStmt->bindValue(':id', $supplierId, PDO::PARAM_INT);
    $checkStmt->execute();
    $existing = $checkStmt->fetch();

    if (!$existing) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'درخواست تامین‌کننده مورد نظر یافت نشد.',
                'Belirtilen tedarikçi başvurusu bulunamadı.',
                'Supplier application not found.'
            ),
        ], 404);
    }

    $updStmt = $pdo->prepare('UPDATE supplier_applications SET status = :status WHERE id = :id');
    $updStmt->bindValue(':status', $newStatus, PDO::PARAM_STR);
    $updStmt->bindValue(':id', $supplierId, PDO::PARAM_INT);
    $updStmt->execute();

    $pdo->commit();

    sendJson([
        'ok' => true,
        'success' => true,
        'supplier' => [
            'id' => $supplierId,
            'reference_code' => (string) $existing['reference_code'],
            'status' => $newStatus,
        ],
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/suppliers/update-status.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در به‌روزرسانی وضعیت تامین‌کننده.',
            'Tedarikçi durumu güncellenirken sunucu hatası oluştu.',
            'Server error while updating supplier status.'
        ),
    ], 500);
}
