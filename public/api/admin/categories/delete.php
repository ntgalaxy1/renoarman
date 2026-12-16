<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Delete Category Endpoint (FK-Safe)
 * Route: DELETE / POST /api/admin/categories/delete.php
 *
 * Respects `FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT`:
 * - If no spare parts reference the category -> hard-deletes inside a PDO transaction.
 * - If parts reference the category AND `reassign_to_category_id` is provided ->
 *   atomically reassigns those parts to the target category and deletes.
 * - If parts reference the category AND `deactivate_if_in_use` is true ->
 *   soft-deactivates (`is_active = 0`) cleanly.
 * - Otherwise returns HTTP 409 Conflict with linked parts count so relational
 *   integrity is never violated.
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
$slug = strtolower(normalizeTextInput($input['slug'] ?? ($_GET['slug'] ?? ''), 120));
$reassignToId = parsePositiveIntId($input['reassign_to_category_id'] ?? null);
$deactivateIfInUse = filter_var($input['deactivate_if_in_use'] ?? false, FILTER_VALIDATE_BOOL);

if ($id === null && $slug === '') {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'شناسه دسته‌بندی الزامی است.', 'Kategori kimliği zorunludur.', 'Category ID or slug is required.'),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    if ($id !== null) {
        $find = $pdo->prepare('SELECT id, slug, name_fa, name_en FROM categories WHERE id = :id LIMIT 1 FOR UPDATE');
        $find->bindValue(':id', $id, PDO::PARAM_INT);
    } else {
        $find = $pdo->prepare('SELECT id, slug, name_fa, name_en FROM categories WHERE slug = :slug LIMIT 1 FOR UPDATE');
        $find->bindValue(':slug', $slug, PDO::PARAM_STR);
    }
    $find->execute();
    $target = $find->fetch();

    if (!$target) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg($lang, 'دسته‌بندی موردنظر یافت نشد.', 'Kategori bulunamadı.', 'Category not found.'),
        ], 404);
    }

    $targetId = (int) $target['id'];

    $refStmt = $pdo->prepare('SELECT COUNT(*) FROM parts WHERE category_id = :cid');
    $refStmt->bindValue(':cid', $targetId, PDO::PARAM_INT);
    $refStmt->execute();
    $linkedPartsCount = (int) $refStmt->fetchColumn();

    if ($linkedPartsCount > 0) {
        if ($reassignToId !== null && $reassignToId !== $targetId) {
            $destStmt = $pdo->prepare('SELECT id, slug FROM categories WHERE id = :dest_id LIMIT 1 FOR UPDATE');
            $destStmt->bindValue(':dest_id', $reassignToId, PDO::PARAM_INT);
            $destStmt->execute();
            $destCat = $destStmt->fetch();
            if (!$destCat) {
                $pdo->rollBack();
                sendJson([
                    'ok' => false,
                    'success' => false,
                    'error' => trMsg($lang, 'دسته‌بندی مقصد برای انتقال قطعات یافت نشد.', 'Hedef kategori bulunamadı.', 'Reassignment target category not found.'),
                ], 404);
            }

            $moveStmt = $pdo->prepare('UPDATE parts SET category_id = :dest_id, category = :dest_slug WHERE category_id = :src_id');
            $moveStmt->execute([
                ':dest_id' => (int) $destCat['id'],
                ':dest_slug' => (string) $destCat['slug'],
                ':src_id' => $targetId,
            ]);
        } elseif ($deactivateIfInUse) {
            $deact = $pdo->prepare('UPDATE categories SET is_active = 0 WHERE id = :id');
            $deact->bindValue(':id', $targetId, PDO::PARAM_INT);
            $deact->execute();
            $pdo->commit();

            recordAdminLog(
                $pdo,
                (string) ($admin['email'] ?? 'admin@renoarman.com'),
                'category_deactivate',
                'category',
                (string) $targetId,
                sprintf('Deactivated category "%s" (%s) because %d parts reference it', (string) $target['name_en'], (string) $target['slug'], $linkedPartsCount)
            );

            sendJson([
                'ok' => true,
                'success' => true,
                'mode' => 'deactivated',
                'linked_parts_count' => $linkedPartsCount,
                'message' => trMsg(
                    $lang,
                    'به‌دلیل وجود قطعات متصل، این دسته‌بندی غیرفعال شد تا یکپارچگی پایگاه داده حفظ شود.',
                    'Bağlı parçalar bulunduğu için kategori pasif duruma alındı.',
                    'Category was deactivated instead of hard-deleted because linked spare parts reference it.'
                ),
            ], 200);
        } else {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'linked_parts_count' => $linkedPartsCount,
                'error' => trMsg(
                    $lang,
                    "امکان حذف این دسته‌بندی وجود ندارد زیرا {$linkedPartsCount} قطعه به آن متصل است. ابتدا قطعات را به دسته‌بندی دیگری منتقل کنید یا دسته‌بندی را غیرفعال نمایید.",
                    "Bu kategoriye bağlı {$linkedPartsCount} parça bulunduğu için silinemiyor. Önce parçaları başka kategoriye taşıyın veya kategoriyi pasif yapın.",
                    "Cannot delete this category while {$linkedPartsCount} spare part(s) reference it. Reassign those parts first or deactivate the category."
                ),
            ], 409);
        }
    }

    $del = $pdo->prepare('DELETE FROM categories WHERE id = :id');
    $del->bindValue(':id', $targetId, PDO::PARAM_INT);
    $del->execute();

    $pdo->commit();

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'category_delete',
        'category',
        (string) $targetId,
        sprintf('Deleted category "%s" (%s)', (string) $target['name_en'], (string) $target['slug'])
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'mode' => 'deleted',
        'deleted_id' => $targetId,
        'deleted_slug' => (string) $target['slug'],
        'message' => trMsg(
            $lang,
            'دسته‌بندی با موفقیت حذف شد.',
            'Kategori başarıyla silindi.',
            'Category deleted successfully.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/categories/delete.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در حذف دسته‌بندی.', 'Kategori silinirken sunucu hatası.', 'Server error while deleting category.'),
    ], 500);
}
