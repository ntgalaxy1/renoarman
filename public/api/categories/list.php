<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Public Active Categories List Endpoint
 * Route: GET /api/categories/list.php
 */

require_once __DIR__ . '/../db.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET, OPTIONS');
    sendJson(['ok' => false, 'success' => false, 'error' => 'Method Not Allowed'], 405);
}

try {
    $pdo = getDbConnection();
    ensureAdminSchema($pdo);

    $stmt = $pdo->query(
        'SELECT id, slug, name_fa, name_tr, name_en, image_webp, accent_icon, sort_order, is_active
         FROM categories
         WHERE is_active = 1
         ORDER BY sort_order ASC, id ASC'
    );
    $categories = [];
    foreach ($stmt->fetchAll() as $row) {
        $categories[] = [
            'db_id' => (int) $row['id'],
            'id' => (string) $row['slug'],
            'slug' => (string) $row['slug'],
            'name' => [
                'fa' => (string) $row['name_fa'],
                'tr' => (string) $row['name_tr'],
                'en' => (string) $row['name_en'],
            ],
            'image_url' => $row['image_webp'] !== null && $row['image_webp'] !== '' ? (string) $row['image_webp'] : null,
            'accent_icon' => (string) ($row['accent_icon'] ?: 'engine'),
            'sort_order' => (int) $row['sort_order'],
            'is_active' => (bool) $row['is_active'],
        ];
    }

    header('Cache-Control: public, max-age=30, stale-while-revalidate=60');
    sendJson(['ok' => true, 'success' => true, 'categories' => $categories], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/categories/list.php] ' . $e->getMessage());
    sendJson(['ok' => false, 'success' => false, 'error' => 'Unable to load categories.'], 500);
}
