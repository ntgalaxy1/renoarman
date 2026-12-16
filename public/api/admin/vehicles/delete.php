<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Delete Renault Vehicle Model Endpoint
 * Route: DELETE / POST /api/admin/vehicles/delete.php
 *
 * Deletes a vehicle record inside a PDO transaction. Thanks to
 * `FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL`,
 * linked spare parts remain intact with `vehicle_id = NULL`.
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (!in_array(($_SERVER['REQUEST_METHOD'] ?? ''), ['DELETE', 'POST'], true)) {
    header('Allow: DELETE, POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

$id = parsePositiveIntId($input['id'] ?? ($_GET['id'] ?? null));
$slug = strtolower(normalizeTextInput($input['slug'] ?? ($_GET['slug'] ?? ''), 100));

if ($id === null && $slug === '') {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'شناسه مدل خودرو الزامی است.', 'Araç kimliği zorunludur.', 'Vehicle ID or slug is required.'),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    if ($id !== null) {
        $find = $pdo->prepare('SELECT id, slug, name_fa, name_en FROM vehicles WHERE id = :id LIMIT 1 FOR UPDATE');
        $find->bindValue(':id', $id, PDO::PARAM_INT);
    } else {
        $find = $pdo->prepare('SELECT id, slug, name_fa, name_en FROM vehicles WHERE slug = :slug LIMIT 1 FOR UPDATE');
        $find->bindValue(':slug', $slug, PDO::PARAM_STR);
    }
    $find->execute();
    $target = $find->fetch();

    if (!$target) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg($lang, 'مدل خودروی موردنظر یافت نشد.', 'Araç modeli bulunamadı.', 'Vehicle model not found.'),
        ], 404);
    }

    // Remove deleted slug from parts.renault_model CSV while preserving other compatible models
    $targetSlug = (string) $target['slug'];
    $linkedParts = $pdo->prepare('SELECT id, renault_model FROM parts WHERE FIND_IN_SET(:slug, renault_model) > 0 FOR UPDATE');
    $linkedParts->execute([':slug' => $targetSlug]);
    $updPart = $pdo->prepare('UPDATE parts SET renault_model = :csv WHERE id = :pid');
    foreach ($linkedParts->fetchAll() as $row) {
        $remaining = array_values(array_filter(
            array_map('trim', explode(',', (string) $row['renault_model'])),
            static fn (string $s): bool => $s !== '' && $s !== $targetSlug
        ));
        $updPart->execute([
            ':csv' => implode(',', $remaining),
            ':pid' => (int) $row['id'],
        ]);
    }

    // FK fk_parts_vehicle ON DELETE SET NULL clears parts.vehicle_id automatically
    $del = $pdo->prepare('DELETE FROM vehicles WHERE id = :id');
    $del->bindValue(':id', (int) $target['id'], PDO::PARAM_INT);
    $del->execute();

    $pdo->commit();

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'vehicle_delete',
        'vehicle',
        (string) $target['id'],
        sprintf('Deleted vehicle "%s" (%s)', (string) $target['name_en'], $targetSlug)
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'deleted_id' => (int) $target['id'],
        'deleted_slug' => $targetSlug,
        'message' => trMsg(
            $lang,
            'مدل خودرو با موفقیت حذف شد.',
            'Araç modeli başarıyla silindi.',
            'Vehicle model deleted successfully.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/vehicles/delete.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در حذف مدل خودرو.', 'Araç modeli silinirken sunucu hatası.', 'Server error while deleting vehicle model.'),
    ], 500);
}
