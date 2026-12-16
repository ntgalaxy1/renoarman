<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Delete / Soft-Deactivate Spare Part Endpoint
 * Route: POST or DELETE /api/admin/parts/delete.php
 *
 * Requires a valid positive integer `id` (400 if invalid, 404 if not found).
 * Inside a PDO transaction: checks `order_items` references; if the part is
 * referenced by existing orders, cleanly soft-deactivates it (`is_active = 0`)
 * to preserve historical order integrity; otherwise hard-deletes the row.
 */

require_once __DIR__ . '/../../db.php';

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? ''));
$input = readRequestPayload();
$lang = getActiveLang($input);

if (!in_array($method, ['POST', 'DELETE'], true)) {
    header('Allow: POST, DELETE, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست. از POST یا DELETE استفاده کنید.',
            'İstek yöntemi desteklenmiyor. POST veya DELETE kullanınız.',
            'Method Not Allowed. Use POST or DELETE.'
        ),
    ], 405);
}

$partId = parsePositiveIntId($input['id'] ?? ($_GET['id'] ?? null));
if ($partId === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'شناسه عددی معتبر قطعه (id) الزامی است.',
            'Geçerli bir pozitif tam sayı parça kimliği (id) zorunludur.',
            'A valid positive integer part id is required.'
        ),
    ], 400);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    $partStmt = $pdo->prepare(
        'SELECT id, slug, oem_code, is_active
         FROM parts
         WHERE id = :id
         FOR UPDATE'
    );
    $partStmt->bindValue(':id', $partId, PDO::PARAM_INT);
    $partStmt->execute();
    $part = $partStmt->fetch();

    if (!$part) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'قطعه مورد نظر در پایگاه داده یافت نشد.',
                'Silinecek yedek parça veritabanında bulunamadı.',
                'Spare part not found.'
            ),
        ], 404);
    }

    // Check historical order references by either numeric FK or string slug
    $refStmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM order_items
         WHERE part_db_id = :part_db_id OR part_id = :part_slug'
    );
    $refStmt->bindValue(':part_db_id', $partId, PDO::PARAM_INT);
    $refStmt->bindValue(':part_slug', (string) $part['slug'], PDO::PARAM_STR);
    $refStmt->execute();
    $orderRefCount = (int) $refStmt->fetchColumn();

    if ($orderRefCount > 0) {
        $deactivateStmt = $pdo->prepare('UPDATE parts SET is_active = 0 WHERE id = :id');
        $deactivateStmt->bindValue(':id', $partId, PDO::PARAM_INT);
        $deactivateStmt->execute();
        $pdo->commit();

        recordAdminLog(
            $pdo,
            (string) ($admin['email'] ?? 'admin@renoarman.com'),
            'part_deactivate',
            'part',
            (string) $partId,
            sprintf('Deactivated part %s (referenced in %d order items)', (string) $part['oem_code'], $orderRefCount)
        );

        sendJson([
            'ok' => true,
            'success' => true,
            'mode' => 'deactivated',
            'deleted_id' => $partId,
            'slug' => (string) $part['slug'],
            'oem_code' => (string) $part['oem_code'],
            'referenced_orders_count' => $orderRefCount,
            'message' => trMsg(
                $lang,
                'این قطعه در سوابق سفارشات ثبت شده است؛ بنابراین برای حفظ تاریخچه سفارش‌ها غیرفعال شد.',
                'Bu parça mevcut siparişlerde yer aldığı için geçmiş kayıtları korumak amacıyla pasif duruma alındı.',
                'Part is referenced by existing orders and has been safely deactivated to preserve order history.'
            ),
        ], 200);
    }

    $deleteStmt = $pdo->prepare('DELETE FROM parts WHERE id = :id');
    $deleteStmt->bindValue(':id', $partId, PDO::PARAM_INT);
    $deleteStmt->execute();
    $pdo->commit();

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'part_delete',
        'part',
        (string) $partId,
        sprintf('Deleted part %s', (string) $part['oem_code'])
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'mode' => 'deleted',
        'deleted_id' => $partId,
        'slug' => (string) $part['slug'],
        'oem_code' => (string) $part['oem_code'],
        'referenced_orders_count' => 0,
        'message' => trMsg(
            $lang,
            'قطعه با موفقیت از پایگاه داده حذف شد.',
            'Yedek parça veritabanından başarıyla silindi.',
            'Spare part deleted permanently from MySQL.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/parts/delete.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در حذف قطعه.',
            'Parça silinirken sunucu hatası oluştu.',
            'Server error while deleting spare part.'
        ),
    ], 500);
}
