<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Activity Audit Logs Endpoint
 * Route: GET /api/admin/logs/list.php
 */

require_once __DIR__ . '/../../db.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

$entityFilter = strtolower(normalizeTextInput($_GET['entity_type'] ?? '', 48));
$pagination = parsePaginationParams($_GET, 30, 100);

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $whereSql = ($entityFilter !== '' && $entityFilter !== 'all') ? 'entity_type = :entity_type' : '1 = 1';

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM admin_logs WHERE {$whereSql}");
    if ($whereSql !== '1 = 1') {
        $countStmt->bindValue(':entity_type', $entityFilter, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $logs = [];
    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $stmt = $pdo->prepare(
            "SELECT id, admin_email, action, entity_type, entity_id, summary, ip_address, created_at
             FROM admin_logs
             WHERE {$whereSql}
             ORDER BY created_at DESC, id DESC
             LIMIT :limit OFFSET :offset"
        );
        if ($whereSql !== '1 = 1') {
            $stmt->bindValue(':entity_type', $entityFilter, PDO::PARAM_STR);
        }
        $stmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $stmt->execute();

        foreach ($stmt->fetchAll() as $row) {
            $logs[] = [
                'id' => (int) $row['id'],
                'admin_email' => (string) $row['admin_email'],
                'action' => (string) $row['action'],
                'entity_type' => (string) $row['entity_type'],
                'entity_id' => (string) $row['entity_id'],
                'summary' => (string) $row['summary'],
                'ip_address' => (string) $row['ip_address'],
                'created_at' => (string) $row['created_at'],
            ];
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'logs' => $logs,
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
    error_log('[RENOARMAN api/admin/logs/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در دریافت گزارش فعالیت‌های مدیریت.', 'Yönetici kayıtları yüklenemedi.', 'Unable to load admin audit logs.'),
    ], 500);
}
