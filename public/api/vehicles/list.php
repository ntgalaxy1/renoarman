<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Public Storefront Active Vehicles Endpoint
 * Route: GET /api/vehicles/list.php
 *
 * Returns active Renault vehicle models from MySQL `vehicles` table ordered by
 * `sort_order ASC, id ASC` so admin edits reflect immediately on the storefront.
 */

require_once __DIR__ . '/../db.php';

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
    ensureDatabaseSchema($pdo);

    $hasPagination = isset($_GET['page']) || isset($_GET['limit']) || isset($_GET['per_page']);
    if ($hasPagination) {
        $pagination = parsePaginationParams($_GET, 24, 100);
        $totalItems = (int) $pdo->query('SELECT COUNT(*) FROM vehicles WHERE is_active = 1')->fetchColumn();
        $stmt = $pdo->prepare(
            'SELECT id, slug, name_fa, name_tr, name_en,
                    short_name_fa, short_name_tr, short_name_en,
                    year_range, engine_summary, image_path, sort_order, is_active,
                    created_at, updated_at
             FROM vehicles
             WHERE is_active = 1
             ORDER BY sort_order ASC, id ASC
             LIMIT :limit OFFSET :offset'
        );
        $stmt->bindValue(':limit', $pagination['per_page'], PDO::PARAM_INT);
        $stmt->bindValue(':offset', $pagination['offset'], PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll();
    } else {
        $stmt = $pdo->prepare(
            'SELECT id, slug, name_fa, name_tr, name_en,
                    short_name_fa, short_name_tr, short_name_en,
                    year_range, engine_summary, image_path, sort_order, is_active,
                    created_at, updated_at
             FROM vehicles
             WHERE is_active = 1
             ORDER BY sort_order ASC, id ASC'
        );
        $stmt->execute();
        $rows = $stmt->fetchAll();
        $totalItems = count($rows);
        $pagination = null;
    }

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
            'created_at' => (string) ($row['created_at'] ?? ''),
            'updated_at' => (string) ($row['updated_at'] ?? ''),
        ];
    }, $rows);

    header('Cache-Control: public, max-age=60, stale-while-revalidate=120');

    $response = [
        'ok' => true,
        'success' => true,
        'lang' => $lang,
        'vehicles' => $vehicles,
    ];
    if ($pagination !== null) {
        $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $pagination['per_page']) : 0;
        $response['pagination'] = [
            'total_items' => $totalItems,
            'total_pages' => $totalPages,
            'current_page' => $pagination['page'],
            'per_page' => $pagination['per_page'],
            'has_next_page' => $totalPages > 0 && $pagination['page'] < $totalPages,
            'has_prev_page' => $totalPages > 0 && $pagination['page'] > 1,
        ];
    }

    sendJson($response, 200);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/vehicles/list.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطا در دریافت فهرست خودروهای رنو.', 'Renault araç listesi yüklenemedi.', 'Unable to load Renault vehicle models.'),
    ], 500);
}
