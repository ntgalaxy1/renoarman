<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Part Price History Audit Endpoint
 * Route: GET /api/admin/parts/price-history.php
 *
 * Protected by requireAdminUser(). Returns paginated price change history
 * from `part_price_history` joined with `parts` for transparent tri-currency
 * pricing audits across USD, IRT/IRR, and TRY.
 */

require_once __DIR__ . '/../../db.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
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

$pagination = parsePaginationParams($_GET, 30, 100);
$partIdFilter = parsePositiveIntId($_GET['part_id'] ?? null);

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $whereSql = $partIdFilter !== null ? 'WHERE h.part_id = :part_id' : 'WHERE 1 = 1';

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM part_price_history h {$whereSql}");
    if ($partIdFilter !== null) {
        $countStmt->bindValue(':part_id', $partIdFilter, PDO::PARAM_INT);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $history = [];
    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $stmt = $pdo->prepare(
            "SELECT h.id, h.part_id, h.oem_code,
                    h.old_price, h.new_price,
                    h.old_price_toman, h.new_price_toman,
                    h.old_price_try, h.new_price_try,
                    h.old_call_for_price, h.new_call_for_price,
                    h.currency_context, h.change_reason, h.changed_by, h.created_at,
                    p.name_fa, p.name_tr, p.name_en
             FROM part_price_history h
             LEFT JOIN parts p ON p.id = h.part_id
             {$whereSql}
             ORDER BY h.id DESC
             LIMIT :limit OFFSET :offset"
        );
        if ($partIdFilter !== null) {
            $stmt->bindValue(':part_id', $partIdFilter, PDO::PARAM_INT);
        }
        $stmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $stmt->execute();

        foreach ($stmt->fetchAll() as $row) {
            $history[] = [
                'id' => (int) $row['id'],
                'part_id' => (int) $row['part_id'],
                'oem_code' => (string) $row['oem_code'],
                'part_name' => [
                    'fa' => (string) ($row['name_fa'] ?? $row['oem_code']),
                    'tr' => (string) ($row['name_tr'] ?? $row['oem_code']),
                    'en' => (string) ($row['name_en'] ?? $row['oem_code']),
                ],
                'old_price_usd' => (float) $row['old_price'],
                'new_price_usd' => (float) $row['new_price'],
                'old_price_toman' => $row['old_price_toman'] !== null ? (int) $row['old_price_toman'] : null,
                'new_price_toman' => $row['new_price_toman'] !== null ? (int) $row['new_price_toman'] : null,
                'old_price_try' => $row['old_price_try'] !== null ? (float) $row['old_price_try'] : null,
                'new_price_try' => $row['new_price_try'] !== null ? (float) $row['new_price_try'] : null,
                'old_call_for_price' => (bool) ((int) ($row['old_call_for_price'] ?? 0) === 1),
                'new_call_for_price' => (bool) ((int) ($row['new_call_for_price'] ?? 0) === 1),
                'currency_context' => (string) ($row['currency_context'] ?? 'USD'),
                'change_reason' => (string) ($row['change_reason'] ?? ''),
                'changed_by' => (string) ($row['changed_by'] ?? ''),
                'created_at' => (string) ($row['created_at'] ?? ''),
            ];
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'history' => $history,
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
    error_log('[RENOARMAN api/admin/parts/price-history.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطا در دریافت تاریخچه تغییرات قیمت.',
            'Fiyat geçmişi yüklenirken hata oluştu.',
            'Unable to load price change history right now.'
        ),
    ], 500);
}
