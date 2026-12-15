<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Categories List Endpoint
 * Route: GET /api/admin/categories/list.php
 */

require_once __DIR__ . '/../../db.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET, OPTIONS');
    sendJson(['ok' => false, 'success' => false, 'error' => 'Method Not Allowed'], 405);
}

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $stmt = $pdo->query(
        'SELECT c.id, c.slug, c.name_fa, c.name_tr, c.name_en, c.image_webp, c.accent_icon,
                c.sort_order, c.is_active, c.created_at, c.updated_at,
                (SELECT COUNT(*) FROM parts p WHERE p.category = c.slug AND p.is_active = 1) AS parts_count
         FROM categories c
         ORDER BY c.sort_order ASC, c.id ASC'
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
            'parts_count' => (int) $row['parts_count'],
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
        ];
    }

    sendJson(['ok' => true, 'success' => true, 'categories' => $categories], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/admin/categories/list.php] ' . $e->getMessage());
    sendJson(['ok' => false, 'success' => false, 'error' => 'Unable to load admin categories.'], 500);
}
