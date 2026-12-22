<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Parts Catalog List Endpoint
 * Route: GET /api/admin/parts/list.php
 *
 * Returns full trilingual part records with relational `vehicle_id` and
 * `category_id` FKs and safe LIMIT/OFFSET pagination for the /admin manager.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/helpers.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET, OPTIONS');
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

$pagination = parsePaginationParams($_GET, 25, 100);
$includeInactive = in_array(strtolower((string) ($_GET['include_inactive'] ?? '0')), ['1', 'true', 'yes'], true);
$q = normalizeTextInput($_GET['q'] ?? '', 120);
$categoryFilter = normalizePartCategoryFilter(normalizeTextInput($_GET['category'] ?? '', 120));
$categoryIdFilter = parsePositiveIntId($_GET['category_id'] ?? null);
$modelFilter = normalizeRenaultModelFilter(normalizeTextInput($_GET['model'] ?? '', 100));
$vehicleIdFilter = parsePositiveIntId($_GET['vehicle_id'] ?? null);

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $clauses = [];
    $strBindings = [];
    $intBindings = [];

    if (!$includeInactive) {
        $clauses[] = 'p.is_active = 1';
    }

    if ($categoryIdFilter !== null) {
        $clauses[] = 'p.category_id = :cat_id_filter';
        $intBindings[':cat_id_filter'] = $categoryIdFilter;
    } elseif (is_string($categoryFilter)) {
        $clauses[] = '(c.slug = :cat_filter_c OR p.category = :cat_filter_p)';
        $strBindings[':cat_filter_c'] = $categoryFilter;
        $strBindings[':cat_filter_p'] = $categoryFilter;
    }

    if ($vehicleIdFilter !== null) {
        $clauses[] = 'p.vehicle_id = :veh_id_filter';
        $intBindings[':veh_id_filter'] = $vehicleIdFilter;
    } elseif (is_string($modelFilter)) {
        $clauses[] = '(v.slug = :model_filter_v OR FIND_IN_SET(:model_filter_csv, p.renault_model) > 0)';
        $strBindings[':model_filter_v'] = $modelFilter;
        $strBindings[':model_filter_csv'] = $modelFilter;
    }

    if ($q !== '') {
        $like = '%' . escapeSqlLikeTerm($q) . '%';
        $clauses[] = "(p.oem_code LIKE :q_oem ESCAPE '!' OR p.name_fa LIKE :q_fa ESCAPE '!' OR p.name_tr LIKE :q_tr ESCAPE '!' OR p.name_en LIKE :q_en ESCAPE '!' OR p.renault_model LIKE :q_model ESCAPE '!')";
        $strBindings[':q_oem'] = $like;
        $strBindings[':q_fa'] = $like;
        $strBindings[':q_tr'] = $like;
        $strBindings[':q_en'] = $like;
        $strBindings[':q_model'] = $like;
    }

    $whereSql = !empty($clauses) ? implode(' AND ', $clauses) : '1 = 1';
    $joinSql = 'FROM parts p
                INNER JOIN categories c ON c.id = p.category_id
                LEFT JOIN categories cp ON cp.id = c.parent_id
                LEFT JOIN vehicles v ON v.id = p.vehicle_id';

    $countStmt = $pdo->prepare("SELECT COUNT(*) {$joinSql} WHERE {$whereSql}");
    foreach ($strBindings as $ph => $val) {
        $countStmt->bindValue($ph, $val, PDO::PARAM_STR);
    }
    foreach ($intBindings as $ph => $val) {
        $countStmt->bindValue($ph, $val, PDO::PARAM_INT);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $items = [];
    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $stmt = $pdo->prepare(
            "SELECT p.id, p.vehicle_id, p.category_id, p.slug, p.oem_code, p.cross_ref_codes,
                    COALESCE(c.slug, p.category) AS category, p.renault_model, p.engine_codes,
                    p.name_fa, p.name_tr, p.name_en,
                    p.description_fa, p.description_tr, p.description_en,
                    p.origin_fa, p.origin_tr, p.origin_en, p.specs_json,
                    p.price, p.price_toman, p.price_try, p.is_call_for_price, p.stock_qty,
                    p.featured_priority, p.image_path, p.svg_diagram_type,
                    p.is_featured, p.is_active, p.created_at, p.updated_at,
                    c.is_active AS category_is_active,
                    cp.is_active AS parent_category_is_active,
                    v.is_active AS vehicle_is_active,
                    (SELECT COUNT(*) FROM vehicles vx WHERE FIND_IN_SET(vx.slug, p.renault_model) > 0) AS mapped_vehicles_total,
                    (SELECT COUNT(*) FROM vehicles va WHERE va.is_active = 1 AND FIND_IN_SET(va.slug, p.renault_model) > 0) AS mapped_vehicles_active
             {$joinSql}
             WHERE {$whereSql}
             ORDER BY p.is_active DESC, p.is_featured DESC, p.featured_priority DESC, p.id DESC
             LIMIT :limit OFFSET :offset"
        );
        foreach ($strBindings as $ph => $val) {
            $stmt->bindValue($ph, $val, PDO::PARAM_STR);
        }
        foreach ($intBindings as $ph => $val) {
            $stmt->bindValue($ph, $val, PDO::PARAM_INT);
        }
        $stmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $stmt->execute();

        foreach ($stmt->fetchAll() as $row) {
            $items[] = formatAdminPartRow($row);
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'items' => $items,
        'pagination' => [
            'total_items' => $totalItems,
            'total_pages' => $totalPages,
            'current_page' => $pagination['page'],
            'per_page' => $pagination['per_page'],
            'has_next_page' => $totalPages > 0 && $pagination['page'] < $totalPages,
            'has_prev_page' => $totalPages > 0 && $pagination['page'] > 1,
        ],
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/admin/parts/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در دریافت فهرست قطعات مدیریت.',
            'Yönetici parça kataloğu yüklenirken hata oluştu.',
            'Unable to load admin spare parts catalog right now.'
        ),
    ], 500);
}
