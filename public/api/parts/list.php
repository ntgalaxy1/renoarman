<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    sendJson(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$lang = getActiveLang($_GET);
$model = trim((string) ($_GET['model'] ?? 'all'));
$category = trim((string) ($_GET['category'] ?? 'all'));
$query = trim((string) ($_GET['q'] ?? ''));
$inStock = ($_GET['in_stock'] ?? '') === '1' || ($_GET['in_stock'] ?? '') === 'true';
$sort = trim((string) ($_GET['sort'] ?? 'featured'));

try {
    $pdo = getDbConnection();

    $sql = 'SELECT * FROM parts WHERE 1=1';
    $params = [];

    if ($model !== '' && $model !== 'all') {
        $sql .= ' AND FIND_IN_SET(:model, renault_model) > 0';
        $params[':model'] = $model;
    }

    if ($category !== '' && $category !== 'all') {
        $sql .= ' AND category = :category';
        $params[':category'] = $category;
    }

    if ($inStock) {
        $sql .= ' AND stock > 0';
    }

    if ($query !== '') {
        $sql .= ' AND (
            oem_code LIKE :q
            OR cross_ref_codes LIKE :q
            OR engine_codes LIKE :q
            OR renault_model LIKE :q
            OR name_fa LIKE :q
            OR name_tr LIKE :q
            OR name_en LIKE :q
            OR desc_fa LIKE :q
            OR desc_tr LIKE :q
            OR desc_en LIKE :q
        )';
        $params[':q'] = '%' . $query . '%';
    }

    if ($sort === 'price-asc') {
        $sql .= ' ORDER BY price ASC';
    } elseif ($sort === 'price-desc') {
        $sql .= ' ORDER BY price DESC';
    } elseif ($sort === 'stock') {
        $sql .= ' ORDER BY stock DESC';
    } else {
        $sql .= ' ORDER BY created_at ASC';
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $parts = array_map(static function (array $row): array {
        $specs = json_decode((string) ($row['specs_json'] ?? '[]'), true);
        return [
            'id' => (string) $row['id'],
            'oemCode' => (string) $row['oem_code'],
            'crossRefCodes' => array_values(array_filter(explode(',', (string) $row['cross_ref_codes']))),
            'category' => (string) $row['category'],
            'compatibleModels' => array_values(array_filter(explode(',', (string) $row['renault_model']))),
            'engineCodes' => array_values(array_filter(explode(',', (string) $row['engine_codes']))),
            'name' => [
                'fa' => (string) $row['name_fa'],
                'tr' => (string) $row['name_tr'],
                'en' => (string) $row['name_en'],
            ],
            'shortDesc' => [
                'fa' => (string) $row['desc_fa'],
                'tr' => (string) $row['desc_tr'],
                'en' => (string) $row['desc_en'],
            ],
            'origin' => [
                'fa' => (string) $row['origin_fa'],
                'tr' => (string) $row['origin_tr'],
                'en' => (string) $row['origin_en'],
            ],
            'specs' => is_array($specs) ? $specs : [],
            'priceUsd' => (float) $row['price'],
            'stockCount' => (int) $row['stock'],
            'imageUrl' => $row['image_webp'] ?: null,
            'svgDiagramType' => (string) ($row['svg_type'] ?: 'timing'),
        ];
    }, $rows);

    sendJson([
        'ok' => true,
        'lang' => $lang,
        'count' => count($parts),
        'parts' => $parts,
    ]);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => trMsg(
            $lang,
            'خطا در دریافت لیست قطعات رنو.',
            'Yedek parça listesi alınırken hata oluştu.',
            'Error loading Renault spare parts catalog.'
        ),
    ], 500);
}
