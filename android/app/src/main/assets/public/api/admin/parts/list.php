<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Parts Catalog List Endpoint
 * Route: GET /api/admin/parts/list.php
 *
 * Returns full trilingual part records (including inactive items when requested)
 * with safe LIMIT/OFFSET pagination for the /admin catalog manager.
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
$categoryFilter = normalizePartCategoryFilter(normalizeTextInput($_GET['category'] ?? '', 64));
$modelFilter = normalizeRenaultModelFilter(normalizeTextInput($_GET['model'] ?? '', 40));

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $clauses = [];
    $bindings = [];

    if (!$includeInactive) {
        $clauses[] = 'is_active = 1';
    }

    if (is_string($categoryFilter)) {
        $clauses[] = 'category = :cat_filter';
        $bindings[':cat_filter'] = $categoryFilter;
    }

    if (is_string($modelFilter)) {
        $clauses[] = 'FIND_IN_SET(:model_filter, renault_model) > 0';
        $bindings[':model_filter'] = $modelFilter;
    }

    if ($q !== '') {
        $like = '%' . escapeSqlLikeTerm($q) . '%';
        $clauses[] = "(oem_code LIKE :q_oem ESCAPE '!' OR name_fa LIKE :q_fa ESCAPE '!' OR name_tr LIKE :q_tr ESCAPE '!' OR name_en LIKE :q_en ESCAPE '!' OR renault_model LIKE :q_model ESCAPE '!')";
        $bindings[':q_oem'] = $like;
        $bindings[':q_fa'] = $like;
        $bindings[':q_tr'] = $like;
        $bindings[':q_en'] = $like;
        $bindings[':q_model'] = $like;
    }

    $whereSql = !empty($clauses) ? implode(' AND ', $clauses) : '1 = 1';

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM parts WHERE {$whereSql}");
    foreach ($bindings as $ph => $val) {
        $countStmt->bindValue($ph, $val, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $items = [];
    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $stmt = $pdo->prepare(
            "SELECT id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                    name_fa, name_tr, name_en, desc_fa, desc_tr, desc_en,
                    origin_fa, origin_tr, origin_en, specs_json,
                    price, price_toman, is_call_for_price, stock, featured_priority, image_webp,
                    svg_diagram_type, is_active, created_at, updated_at
             FROM parts
             WHERE {$whereSql}
             ORDER BY is_active DESC, featured_priority DESC, id DESC
             LIMIT :limit OFFSET :offset"
        );
        foreach ($bindings as $ph => $val) {
            $stmt->bindValue($ph, $val, PDO::PARAM_STR);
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
