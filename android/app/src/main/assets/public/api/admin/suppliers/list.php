<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Supplier Applications List Endpoint
 * Route: GET /api/admin/suppliers/list.php
 *
 * Fetches supplier applications from MySQL `supplier_applications` ordered
 * newest-first (`id DESC, created_at DESC`) with safe pagination and optional
 * status filter.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../parts/query_helpers.php';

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

$rawStatus = strtolower(normalizeTextInput($_GET['status'] ?? '', 32));
$statusFilter = null;
if ($rawStatus !== '' && $rawStatus !== 'all') {
    if (!in_array($rawStatus, RENOARMAN_SUPPLIER_STATUSES, true)) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'فیلتر وضعیت درخواست تامین‌کننده نامعتبر است.',
                'Tedarikçi başvuru durumu filtresi geçersiz.',
                'Invalid supplier application status filter.'
            ),
        ], 400);
    }
    $statusFilter = $rawStatus;
}

$pagination = parsePaginationParams($_GET, 20, 50);

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $whereSql = $statusFilter !== null ? 'status = :status_filter' : '1 = 1';

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM supplier_applications WHERE {$whereSql}");
    if ($statusFilter !== null) {
        $countStmt->bindValue(':status_filter', $statusFilter, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $suppliers = [];

    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $stmt = $pdo->prepare(
            "SELECT id, reference_code, company_name, contact_person, mobile, email,
                    city, part_categories, notes, status, created_at, updated_at
             FROM supplier_applications
             WHERE {$whereSql}
             ORDER BY id DESC, created_at DESC
             LIMIT :limit OFFSET :offset"
        );
        if ($statusFilter !== null) {
            $stmt->bindValue(':status_filter', $statusFilter, PDO::PARAM_STR);
        }
        $stmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $stmt->execute();

        foreach ($stmt->fetchAll() as $row) {
            $suppliers[] = [
                'id' => (int) $row['id'],
                'reference_code' => (string) $row['reference_code'],
                'company_name' => (string) $row['company_name'],
                'contact_person' => (string) $row['contact_person'],
                'mobile' => (string) $row['mobile'],
                'email' => (string) $row['email'],
                'city' => (string) $row['city'],
                'part_categories' => splitCsvColumn(isset($row['part_categories']) ? (string) $row['part_categories'] : null),
                'notes' => (string) ($row['notes'] ?? ''),
                'status' => (string) $row['status'],
                'created_at' => (string) $row['created_at'],
                'updated_at' => (string) $row['updated_at'],
            ];
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'suppliers' => $suppliers,
        'allowed_statuses' => RENOARMAN_SUPPLIER_STATUSES,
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
    error_log('[RENOARMAN api/admin/suppliers/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در دریافت فهرست درخواست‌های تامین‌کنندگان.',
            'Tedarikçi başvuruları yüklenirken sunucu hatası oluştu.',
            'Unable to load supplier applications right now.'
        ),
    ], 500);
}
