<?php
declare(strict_types=1);

/**
 * POST / PATCH / PUT /api/admin/categories/toggle-active.php
 * Temporarily disables (hides) or re-enables a spare-part category in an
 * atomic PDO transaction without mutating child parts.is_active.
 *
 * When categories.is_active = 0:
 *   - The category (and any child subcategory referencing it via parent_id) is
 *     excluded from public storefront selectors and APIs.
 *   - All descendant spare parts are automatically hidden from storefront
 *     catalog queries, search results, and checkout validation while keeping
 *     their individual parts.is_active flags untouched for instant restore.
 *   - Historical orders, order_items, and invoices remain intact.
 */

require_once __DIR__ . '/../../db.php';

handleCors('POST, PATCH, PUT, OPTIONS');

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if (!in_array($method, ['POST', 'PATCH', 'PUT'], true)) {
    sendJson(['ok' => false, 'success' => false, 'error' => 'Method not allowed.'], 405);
}

$input = readRequestPayload();
$lang = normalizeLanguage((string) ($input['lang'] ?? ($_GET['lang'] ?? 'fa')));

$pdo = getDbConnection();
$admin = requireAdminUser($pdo, $lang);

$id = isset($input['id']) ? (int) $input['id'] : 0;
if ($id <= 0) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => $lang === 'fa'
            ? 'شناسه دسته‌بندی نامعتبر است.'
            : ($lang === 'tr' ? 'Geçersiz kategori kimliği.' : 'Invalid category ID.'),
    ], 422);
}

$hasExplicitState = array_key_exists('is_active', $input) && $input['is_active'] !== null && $input['is_active'] !== '';
$explicitActive = 1;
if ($hasExplicitState) {
    $rawState = $input['is_active'];
    if (is_bool($rawState)) {
        $explicitActive = $rawState ? 1 : 0;
    } elseif (is_int($rawState) || is_numeric($rawState)) {
        $explicitActive = ((int) $rawState) === 1 ? 1 : 0;
    } elseif (is_string($rawState)) {
        $normalized = strtolower(trim($rawState));
        $explicitActive = in_array($normalized, ['1', 'true', 'yes', 'active', 'on'], true) ? 1 : 0;
    } else {
        $explicitActive = !empty($rawState) ? 1 : 0;
    }
}

try {
    $pdo->beginTransaction();

    $lockStmt = $pdo->prepare(
        'SELECT id, parent_id, slug, name_fa, name_tr, name_en, description_fa, description_tr, description_en,
                image_path, accent_icon, sort_order, is_active, created_at, updated_at
         FROM categories
         WHERE id = :id
         LIMIT 1
         FOR UPDATE'
    );
    $lockStmt->execute([':id' => $id]);
    $row = $lockStmt->fetch();

    if (!$row) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => $lang === 'fa'
                ? 'دسته‌بندی مورد نظر یافت نشد.'
                : ($lang === 'tr' ? 'Kategori bulunamadı.' : 'Category not found.'),
        ], 404);
    }

    $previousActive = ((int) ($row['is_active'] ?? 1)) === 1 ? 1 : 0;
    $nextActive = $hasExplicitState ? $explicitActive : ($previousActive === 1 ? 0 : 1);

    $updateStmt = $pdo->prepare(
        'UPDATE categories
         SET is_active = :is_active
         WHERE id = :id'
    );
    $updateStmt->execute([
        ':is_active' => $nextActive,
        ':id' => $id,
    ]);

    $countStmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM parts p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.is_active = 1
           AND (p.category_id = :cid OR c.parent_id = :cpid)'
    );
    $countStmt->execute([
        ':cid' => $id,
        ':cpid' => $id,
    ]);
    $affectedPartsCount = (int) $countStmt->fetchColumn();

    $totalLinkedStmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM parts p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.category_id = :cid OR c.parent_id = :cpid'
    );
    $totalLinkedStmt->execute([
        ':cid' => $id,
        ':cpid' => $id,
    ]);
    $totalLinkedCount = (int) $totalLinkedStmt->fetchColumn();

    $auditAction = $nextActive === 1 ? 'category_enable' : 'category_disable';
    $auditSummary = sprintf(
        'Toggled category %s (%s) is_active: %d -> %d (cascading active parts: %d)',
        (string) ($row['name_en'] ?: $row['slug']),
        (string) $row['slug'],
        $previousActive,
        $nextActive,
        $affectedPartsCount
    );
    recordAdminLog($pdo, $admin['email'], $auditAction, 'category', (string) $row['slug'], $auditSummary);

    $fetchStmt = $pdo->prepare(
        'SELECT id, parent_id, slug, name_fa, name_tr, name_en, description_fa, description_tr, description_en,
                image_path, accent_icon, sort_order, is_active, created_at, updated_at
         FROM categories
         WHERE id = :id
         LIMIT 1'
    );
    $fetchStmt->execute([':id' => $id]);
    $updatedRow = $fetchStmt->fetch() ?: $row;

    $pdo->commit();

    $imgPath = $updatedRow['image_path'] !== null ? (string) $updatedRow['image_path'] : null;
    $categoryPayload = [
        'id' => (int) $updatedRow['id'],
        'parent_id' => $updatedRow['parent_id'] !== null ? (int) $updatedRow['parent_id'] : null,
        'slug' => (string) $updatedRow['slug'],
        'name_fa' => (string) $updatedRow['name_fa'],
        'name_tr' => (string) $updatedRow['name_tr'],
        'name_en' => (string) $updatedRow['name_en'],
        'description_fa' => (string) ($updatedRow['description_fa'] ?? ''),
        'description_tr' => (string) ($updatedRow['description_tr'] ?? ''),
        'description_en' => (string) ($updatedRow['description_en'] ?? ''),
        'name' => [
            'fa' => (string) $updatedRow['name_fa'],
            'tr' => (string) $updatedRow['name_tr'],
            'en' => (string) $updatedRow['name_en'],
        ],
        'description' => [
            'fa' => (string) ($updatedRow['description_fa'] ?? ''),
            'tr' => (string) ($updatedRow['description_tr'] ?? ''),
            'en' => (string) ($updatedRow['description_en'] ?? ''),
        ],
        'image_path' => $imgPath,
        'image_webp' => $imgPath,
        'accent_icon' => (string) $updatedRow['accent_icon'],
        'sort_order' => (int) $updatedRow['sort_order'],
        'is_active' => ((int) $updatedRow['is_active']) === 1,
        'parts_count' => $totalLinkedCount,
        'created_at' => (string) $updatedRow['created_at'],
        'updated_at' => (string) $updatedRow['updated_at'],
    ];

    $message = $nextActive === 1
        ? ($lang === 'fa'
            ? sprintf('دسته‌بندی «%s» مجدداً فعال شد و قطعات فعال زیرمجموعه در فروشگاه نمایش داده می‌شوند.', (string) $updatedRow['name_fa'])
            : ($lang === 'tr'
                ? sprintf('"%s" kategorisi yeniden aktifleştirildi ve altındaki aktif parçalar mağazada görünür oldu.', (string) $updatedRow['name_tr'])
                : sprintf('Category "%s" re-enabled and active child parts are visible on the storefront.', (string) $updatedRow['name_en'])))
        : ($lang === 'fa'
            ? sprintf('دسته‌بندی «%s» به‌صورت موقت غیرفعال شد و %d قطعه زیرمجموعه از فروشگاه مخفی گردید.', (string) $updatedRow['name_fa'], $affectedPartsCount)
            : ($lang === 'tr'
                ? sprintf('"%s" kategorisi geçici olarak gizlendi ve %d alt parça mağazadan gizlendi.', (string) $updatedRow['name_tr'], $affectedPartsCount)
                : sprintf('Category "%s" temporarily disabled; %d child active part(s) hidden on storefront.', (string) $updatedRow['name_en'], $affectedPartsCount)));

    sendJson([
        'ok' => true,
        'success' => true,
        'category' => $categoryPayload,
        'previous_is_active' => $previousActive === 1,
        'is_active' => $nextActive === 1,
        'affected_parts_count' => $affectedPartsCount,
        'message' => $message,
    ], 200);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendSafeDatabaseExceptionResponse($e, $lang, 'admin_category_toggle_active');
}
