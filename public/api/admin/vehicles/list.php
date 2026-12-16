<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Vehicles List Endpoint
 * Route: GET /api/admin/vehicles/list.php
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
        'SELECT v.id, v.slug, v.name_fa, v.name_tr, v.name_en,
                v.short_name_fa, v.short_name_tr, v.short_name_en,
                v.year_range, v.engine_summary, v.image_path, v.sort_order, v.is_active,
                v.created_at, v.updated_at,
                (SELECT COUNT(*) FROM parts p
                 WHERE p.is_active = 1
                   AND (p.vehicle_id = v.id OR FIND_IN_SET(v.slug, p.renault_model) > 0)) AS parts_count
         FROM vehicles v
         ORDER BY v.sort_order ASC, v.id ASC'
    );
    $rows = $stmt->fetchAll();

    $vehicles = array_map(static function (array $row): array {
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
            'short_name_fa' => (string) ($row['short_name_fa'] ?: $row['name_fa']),
            'short_name_tr' => (string) ($row['short_name_tr'] ?: $row['name_tr']),
            'short_name_en' => (string) ($row['short_name_en'] ?: $row['name_en']),
            'short_name' => [
                'fa' => (string) ($row['short_name_fa'] ?: $row['name_fa']),
                'tr' => (string) ($row['short_name_tr'] ?: $row['name_tr']),
                'en' => (string) ($row['short_name_en'] ?: $row['name_en']),
            ],
            'year_range' => (string) $row['year_range'],
            'engine_summary' => (string) $row['engine_summary'],
            'image_path' => $img,
            'image_url' => $img,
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
        'vehicles' => $vehicles,
    ], 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/admin/vehicles/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در دریافت لیست خودروها.', 'Araç listesi yüklenirken sunucu hatası.', 'Server error while loading vehicles.'),
    ], 500);
}
