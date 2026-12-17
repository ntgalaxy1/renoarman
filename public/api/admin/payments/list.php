<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Payments & Transactions Ledger Endpoint
 * Route: GET /api/admin/payments/list.php
 *
 * Returns paginated customer payments joined with linked order codes and payer details,
 * plus aggregate verified revenue and pending verification counts.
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

$rawStatus = strtolower(normalizeTextInput($_GET['status'] ?? '', 24));
$statusFilter = null;
if ($rawStatus !== '' && $rawStatus !== 'all') {
    if (!in_array($rawStatus, RENOARMAN_PAYMENT_STATUSES, true)) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg($lang, 'فیلتر وضعیت پرداخت نامعتبر است.', 'Ödeme durumu filtresi geçersiz.', 'Invalid payment status filter.'),
        ], 400);
    }
    $statusFilter = $rawStatus;
}

$q = normalizeTextInput($_GET['q'] ?? '', 120);
$pagination = parsePaginationParams($_GET, 20, 100);

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $clauses = [];
    $bindings = [];
    if ($statusFilter !== null) {
        $clauses[] = 'p.status = :status_filter';
        $bindings[':status_filter'] = $statusFilter;
    }
    if ($q !== '') {
        $like = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $q) . '%';
        $clauses[] = "(p.reference_code LIKE :q_ref ESCAPE '!' OR p.tracking_code LIKE :q_trk ESCAPE '!' OR p.payer_name LIKE :q_name ESCAPE '!' OR p.payer_mobile LIKE :q_mob ESCAPE '!' OR p.payer_email LIKE :q_mail ESCAPE '!' OR COALESCE(o.order_code, '') LIKE :q_ord ESCAPE '!')";
        $bindings[':q_ref'] = $like;
        $bindings[':q_trk'] = $like;
        $bindings[':q_name'] = $like;
        $bindings[':q_mob'] = $like;
        $bindings[':q_mail'] = $like;
        $bindings[':q_ord'] = $like;
    }
    $whereSql = !empty($clauses) ? implode(' AND ', $clauses) : '1 = 1';

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM payments p LEFT JOIN orders o ON o.id = p.order_id WHERE {$whereSql}");
    foreach ($bindings as $ph => $val) {
        $countStmt->bindValue($ph, $val, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $summaryRow = $pdo->query(
        "SELECT
            COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_toman ELSE 0 END), 0) AS verified_toman,
            COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_irr ELSE 0 END), 0) AS verified_irr,
            COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_usd ELSE 0 END), 0) AS verified_usd,
            COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_try ELSE 0 END), 0) AS verified_try,
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
            SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_count
         FROM payments"
    )->fetch() ?: [];

    $payments = [];
    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $stmt = $pdo->prepare(
            "SELECT
                p.id,
                p.order_id,
                COALESCE(o.order_code, CONCAT('RN-', p.order_id)) AS order_number,
                COALESCE(o.status, 'pending') AS order_status,
                p.user_id,
                p.reference_code,
                p.tracking_code,
                p.currency_code,
                p.amount_toman,
                p.amount_irr,
                p.amount_usd,
                p.amount_try,
                p.payment_method,
                p.receipt_url,
                COALESCE(NULLIF(p.payer_name, ''), o.customer_name, '') AS payer_name,
                COALESCE(NULLIF(p.payer_mobile, ''), o.customer_mobile, '') AS payer_mobile,
                COALESCE(NULLIF(p.payer_email, ''), o.customer_email, '') AS payer_email,
                p.status,
                p.verified_by,
                p.verified_at,
                p.notes,
                p.created_at,
                p.updated_at
             FROM payments p
             LEFT JOIN orders o ON o.id = p.order_id
             WHERE {$whereSql}
             ORDER BY FIELD(p.status, 'pending', 'approved', 'rejected'), p.created_at DESC, p.id DESC
             LIMIT :limit OFFSET :offset"
        );
        foreach ($bindings as $ph => $val) {
            $stmt->bindValue($ph, $val, PDO::PARAM_STR);
        }
        $stmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $stmt->execute();

        foreach ($stmt->fetchAll() as $row) {
            $amtToman = (int) $row['amount_toman'];
            $amtIrr = (int) ($row['amount_irr'] ?: ($amtToman * 10));
            $amtUsd = (float) $row['amount_usd'];
            $amtTry = (float) ($row['amount_try'] ?: round($amtUsd * 34.5, 2));

            $payments[] = [
                'id' => (int) $row['id'],
                'order_id' => (int) $row['order_id'],
                'order_number' => (string) $row['order_number'],
                'order_status' => (string) $row['order_status'],
                'user_id' => $row['user_id'] !== null ? (int) $row['user_id'] : null,
                'reference_code' => (string) $row['reference_code'],
                'tracking_code' => (string) $row['tracking_code'],
                'currency_code' => (string) ($row['currency_code'] ?: 'IRT'),
                'amount_toman' => $amtToman,
                'amount_irr' => $amtIrr,
                'amount_usd' => $amtUsd,
                'amount_try' => $amtTry,
                'payment_method' => (string) $row['payment_method'],
                'receipt_url' => !empty($row['receipt_url']) ? (string) $row['receipt_url'] : null,
                'payer_name' => (string) $row['payer_name'],
                'payer_mobile' => (string) $row['payer_mobile'],
                'payer_email' => (string) $row['payer_email'],
                'status' => (string) $row['status'],
                'verified_by' => !empty($row['verified_by']) ? (string) $row['verified_by'] : null,
                'verified_at' => !empty($row['verified_at']) ? (string) $row['verified_at'] : null,
                'notes' => (string) ($row['notes'] ?? ''),
                'created_at' => (string) $row['created_at'],
                'updated_at' => (string) $row['updated_at'],
            ];
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'payments' => $payments,
        'summary' => [
            'verified_revenue_toman' => (int) ($summaryRow['verified_toman'] ?? 0),
            'verified_revenue_irr' => (int) ($summaryRow['verified_irr'] ?? 0),
            'verified_revenue_usd' => (float) ($summaryRow['verified_usd'] ?? 0),
            'verified_revenue_try' => (float) ($summaryRow['verified_try'] ?? 0),
            'pending_count' => (int) ($summaryRow['pending_count'] ?? 0),
            'approved_count' => (int) ($summaryRow['approved_count'] ?? 0),
        ],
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
    error_log('[RENOARMAN api/admin/payments/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در دریافت فهرست پرداخت‌ها.', 'Ödeme listesi yüklenirken sunucu hatası.', 'Unable to load payments ledger.'),
    ], 500);
}
