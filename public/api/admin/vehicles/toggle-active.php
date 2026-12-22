<?php
declare(strict_types=1);

/**
 * POST / PATCH / PUT /api/admin/vehicles/toggle-active.php
 * Temporarily disables (hides) or re-enables a Renault vehicle model in an
 * atomic PDO transaction without mutating child parts.is_active.
 *
 * When vehicles.is_active = 0:
 *   - The vehicle is excluded from public storefront selectors and APIs.
 *   - All descendant/scoped spare parts are automatically hidden from storefront
 *     catalog queries, search results, and checkout validation while preserving
 *     their individual parts.is_active flags for instant reversible restore.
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
            ? 'شناسه خودرو نامعتبر است.'
            : ($lang === 'tr' ? 'Geçersiz araç kimliği.' : 'Invalid vehicle ID.'),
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
        'SELECT id, slug, name_fa, name_tr, name_en, short_name_fa, short_name_tr, short_name_en,
                year_range, engine_summary, image_path, sort_order, is_active, created_at, updated_at
         FROM vehicles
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
                ? 'مدل خودرو مورد نظر یافت نشد.'
                : ($lang === 'tr' ? 'Araç modeli bulunamadı.' : 'Vehicle model not found.'),
        ], 404);
    }

    $previousActive = ((int) ($row['is_active'] ?? 1)) === 1 ? 1 : 0;
    $nextActive = $hasExplicitState ? $explicitActive : ($previousActive === 1 ? 0 : 1);

    $updateStmt = $pdo->prepare(
        'UPDATE vehicles
         SET is_active = :is_active
         WHERE id = :id'
    );
    $updateStmt->execute([
        ':is_active' => $nextActive,
        ':id' => $id,
    ]);

    $countStmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM parts
         WHERE is_active = 1
           AND (
             vehicle_id = :vid
             OR (
               vehicle_id IS NULL
               AND renault_model <> \'\'
               AND FIND_IN_SET(:slug_exact, renault_model) > 0
             )
           )'
    );
    $countStmt->execute([
        ':vid' => $id,
        ':slug_exact' => (string) $row['slug'],
    ]);
    $affectedPartsCount = (int) $countStmt->fetchColumn();

    $totalLinkedStmt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM parts
         WHERE vehicle_id = :vid OR FIND_IN_SET(:slug, renault_model) > 0'
    );
    $totalLinkedStmt->execute([
        ':vid' => $id,
        ':slug' => (string) $row['slug'],
    ]);
    $totalLinkedCount = (int) $totalLinkedStmt->fetchColumn();

    $auditAction = $nextActive === 1 ? 'vehicle_enable' : 'vehicle_disable';
    $auditSummary = sprintf(
        'Toggled vehicle %s (%s) is_active: %d -> %d (cascading active parts: %d)',
        (string) ($row['name_en'] ?: $row['slug']),
        (string) $row['slug'],
        $previousActive,
        $nextActive,
        $affectedPartsCount
    );
    recordAdminLog($pdo, $admin['email'], $auditAction, 'vehicle', (string) $row['slug'], $auditSummary);

    $fetchStmt = $pdo->prepare(
        'SELECT id, slug, name_fa, name_tr, name_en, short_name_fa, short_name_tr, short_name_en,
                year_range, engine_summary, image_path, sort_order, is_active, created_at, updated_at
         FROM vehicles
         WHERE id = :id
         LIMIT 1'
    );
    $fetchStmt->execute([':id' => $id]);
    $updatedRow = $fetchStmt->fetch() ?: $row;

    $pdo->commit();

    $vehiclePayload = [
        'id' => (int) $updatedRow['id'],
        'slug' => (string) $updatedRow['slug'],
        'name_fa' => (string) $updatedRow['name_fa'],
        'name_tr' => (string) $updatedRow['name_tr'],
        'name_en' => (string) $updatedRow['name_en'],
        'short_name_fa' => (string) $updatedRow['short_name_fa'],
        'short_name_tr' => (string) $updatedRow['short_name_tr'],
        'short_name_en' => (string) $updatedRow['short_name_en'],
        'name' => [
            'fa' => (string) $updatedRow['name_fa'],
            'tr' => (string) $updatedRow['name_tr'],
            'en' => (string) $updatedRow['name_en'],
        ],
        'short_name' => [
            'fa' => (string) $updatedRow['short_name_fa'],
            'tr' => (string) $updatedRow['short_name_tr'],
            'en' => (string) $updatedRow['short_name_en'],
        ],
        'year_range' => (string) $updatedRow['year_range'],
        'engine_summary' => (string) $updatedRow['engine_summary'],
        'image_path' => $updatedRow['image_path'] !== null ? (string) $updatedRow['image_path'] : null,
        'sort_order' => (int) $updatedRow['sort_order'],
        'is_active' => ((int) $updatedRow['is_active']) === 1,
        'parts_count' => $totalLinkedCount,
        'created_at' => (string) $updatedRow['created_at'],
        'updated_at' => (string) $updatedRow['updated_at'],
    ];

    $message = $nextActive === 1
        ? ($lang === 'fa'
            ? sprintf('خودرو «%s» مجدداً فعال شد و قطعات فعال مرتبط در فروشگاه نمایش داده می‌شوند.', (string) $updatedRow['name_fa'])
            : ($lang === 'tr'
                ? sprintf('"%s" aracı yeniden aktifleştirildi ve ilgili aktif parçalar mağazada görünür oldu.', (string) $updatedRow['name_tr'])
                : sprintf('Vehicle "%s" re-enabled and linked active parts are visible on the storefront.', (string) $updatedRow['name_en'])))
        : ($lang === 'fa'
            ? sprintf('خودرو «%s» به‌صورت موقت غیرفعال شد و %d قطعه مرتبط از فروشگاه مخفی گردید.', (string) $updatedRow['name_fa'], $affectedPartsCount)
            : ($lang === 'tr'
                ? sprintf('"%s" aracı geçici olarak gizlendi ve %d ilişkili parça mağazadan gizlendi.', (string) $updatedRow['name_tr'], $affectedPartsCount)
                : sprintf('Vehicle "%s" temporarily disabled; %d linked active part(s) hidden on storefront.', (string) $updatedRow['name_en'], $affectedPartsCount)));

    sendJson([
        'ok' => true,
        'success' => true,
        'vehicle' => $vehiclePayload,
        'previous_is_active' => $previousActive === 1,
        'is_active' => $nextActive === 1,
        'affected_parts_count' => $affectedPartsCount,
        'message' => $message,
    ], 200);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendSafeDatabaseExceptionResponse($e, $lang, 'admin_vehicle_toggle_active');
}
