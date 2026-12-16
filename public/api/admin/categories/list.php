<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Categories List Endpoint
 * Route: GET /api/admin/categories/list.php
 */

require_once __DIR__ . '/../../db.php';

$lang = getActiveLang($_GET);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

try {
    $pdo = getDbConnection();
    requireAdminUser($pdo, $lang);

    $stmt = $pdo->query(
        'SELECT c.id, c.slug, c.name_fa, c.name_tr, c.name_en,
                c.description_fa, c.description_tr, c.description_en,
                c.image_path, c.accent_icon, c.sort_order, c.is_active,
                c.created_at, c.updated_at,
                (SELECT COUNT(*) FROM parts p WHERE (p.category_id = c.id OR p.category = c.slug) AND p.is_active = 1) AS parts_count
         FROM categories c
         ORDER BY c.sort_order ASC, c.id ASC'
    );
    $rows = $stmt->fetchAll();

    $categories = array_map(static function (array $row): array {
        $img = $row['image_path'] !== null && $row['image_path'] !== '' ? (string) $row['image_path'] : null;
        return [
            'id' => (int) $row['id'],
            'slug' => (string) $row['slug'],
            'name_fa' => (string) $row['name_fa'],
            'name_tr' => (string) $row['name_tr'],
            'name_en' => (string) $row['name_en'],
            'name' => [
                'fa' => (string) $row['name_fa'],
                'tr' => (string) $row['name_tr'],
                'en' => (string) $row['name_en'],
            ],
            'description_fa' => (string) ($row['description_fa'] ?? ''),
            'description_tr' => (string) ($row['description_tr'] ?? ''),
            'description_en' => (string) ($row['description_en'] ?? ''),
            'description' => [
                'fa' => (string) ($row['description_fa'] ?? ''),
                'tr' => (string) ($row['description_tr'] ?? ''),
                'en' => (string) ($row['description_en'] ?? ''),
            ],
            'image_path' => $img,
            'image_webp' => $img,
            'image_url' => $img,
            'accent_icon' => (string) ($row['accent_icon'] ?: 'timing'),
            'sort_order' => (int) $row['sort_order'],
            'is_active' => (int) $row['is_active'] === 1,
            'parts_count' => (int) ($row['parts_count'] ?? 0),
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
        ];
    }, $rows);

    sendJson([
        'ok' => true,
        'success' => true,
        'categories' => $categories,
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/admin/categories/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در دریافت دسته‌بندی‌ها.', 'Kategoriler yüklenirken sunucu hatası.', 'Server error while loading categories.'),
    ], 500);
}
