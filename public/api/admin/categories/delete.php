<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Category Delete Endpoint
 * Route: POST / DELETE /api/admin/categories/delete.php
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);
$method = $_SERVER['REQUEST_METHOD'] ?? '';

if (!in_array($method, ['POST', 'DELETE'], true)) {
    header('Allow: POST, DELETE, OPTIONS');
    sendJson(['ok' => false, 'success' => false, 'error' => 'Method Not Allowed'], 405);
}

$slug = strtolower(normalizeTextInput($input['slug'] ?? ($input['id'] ?? ($_GET['slug'] ?? '')), 64));
$dbId = parsePositiveIntId($input['db_id'] ?? null);

if ($slug === '' && $dbId === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'شناسه دسته‌بندی الزامی است.', 'Kategori kimliği zorunludur.', 'Category identifier is required.'),
    ], 422);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    if ($dbId !== null) {
        $find = $pdo->prepare('SELECT id, slug, name_fa FROM categories WHERE id = :id LIMIT 1 FOR UPDATE');
        $find->execute([':id' => $dbId]);
    } else {
        $find = $pdo->prepare('SELECT id, slug, name_fa FROM categories WHERE slug = :slug LIMIT 1 FOR UPDATE');
        $find->execute([':slug' => $slug]);
    }
    $cat = $find->fetch();

    if (!$cat) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg($lang, 'دسته‌بندی مورد نظر یافت نشد.', 'Kategori bulunamadı.', 'Category not found.'),
        ], 404);
    }

    $del = $pdo->prepare('DELETE FROM categories WHERE id = :id');
    $del->execute([':id' => (int) $cat['id']]);

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'delete_category',
        'category',
        (string) $cat['slug'],
        'Deleted category ' . (string) $cat['name_fa'] . ' (' . (string) $cat['slug'] . ')'
    );

    $pdo->commit();

    sendJson([
        'ok' => true,
        'success' => true,
        'deleted_slug' => (string) $cat['slug'],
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
    sendJson(['ok' => false, 'success' => false, 'error' => 'Server error while deleting category.'], 500);
}
