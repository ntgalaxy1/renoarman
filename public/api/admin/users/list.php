<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Registered Users Directory Endpoint
 * Route: GET /api/admin/users/list.php
 *
 * Returns searchable, paginated customer records with order count and secure
 * password status/timestamp (never exposes raw password hashes or plaintext).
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

$search = normalizeTextInput($_GET['q'] ?? '', 120);
$pagination = parsePaginationParams($_GET, 20, 100);

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $whereParts = ['1 = 1'];
    $bindings = [];

    if ($search !== '') {
        $whereParts[] = '(u.full_name LIKE :q1 OR u.email LIKE :q2 OR u.mobile LIKE :q3 OR u.full_address LIKE :q4)';
        $like = '%' . $search . '%';
        $bindings[':q1'] = $like;
        $bindings[':q2'] = $like;
        $bindings[':q3'] = $like;
        $bindings[':q4'] = $like;
    }

    $whereSql = implode(' AND ', $whereParts);

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM users u WHERE {$whereSql}");
    foreach ($bindings as $k => $v) {
        $countStmt->bindValue($k, $v, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();
    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;

    $users = [];
    if ($totalItems > 0 && $pagination['offset'] < $totalItems) {
        $stmt = $pdo->prepare(
            "SELECT
                u.id,
                u.full_name,
                u.mobile,
                u.full_address,
                u.email,
                u.role,
                (CASE WHEN u.password_hash IS NOT NULL AND u.password_hash <> '' THEN 'hashed_secure' ELSE 'reset_required' END) AS password_status,
                COALESCE(u.password_updated_at, u.updated_at, u.created_at) AS password_updated_at,
                u.created_at,
                u.updated_at,
                COUNT(o.id) AS orders_count,
                COALESCE(SUM(o.total), 0) AS total_spent_usd
             FROM users u
             LEFT JOIN orders o ON o.user_id = u.id
             WHERE {$whereSql}
             GROUP BY u.id
             ORDER BY u.created_at DESC, u.id DESC
             LIMIT :limit OFFSET :offset"
        );
        foreach ($bindings as $k => $v) {
            $stmt->bindValue($k, $v, PDO::PARAM_STR);
        }
        $stmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $stmt->execute();

        foreach ($stmt->fetchAll() as $row) {
            $users[] = [
                'id' => (string) $row['id'],
                'full_name' => (string) $row['full_name'],
                'mobile' => (string) $row['mobile'],
                'full_address' => (string) $row['full_address'],
                'email' => (string) $row['email'],
                'role' => (string) ($row['role'] === 'admin' ? 'admin' : 'customer'),
                'password_status' => (string) $row['password_status'],
                'password_updated_at' => (string) $row['password_updated_at'],
                'orders_count' => (int) $row['orders_count'],
                'total_spent_usd' => (float) $row['total_spent_usd'],
                'created_at' => (string) $row['created_at'],
                'updated_at' => (string) ($row['updated_at'] ?? $row['created_at']),
            ];
        }
    }

    sendJson([
        'ok' => true,
        'success' => true,
        'users' => $users,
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
    error_log('[RENOARMAN api/admin/users/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در دریافت فهرست کاربران.',
            'Kayıtlı kullanıcılar yüklenirken sunucu hatası oluştu.',
            'Unable to load registered users right now.'
        ),
    ], 500);
}
