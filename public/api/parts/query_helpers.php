<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Renault Spare Parts PDO Query Helpers
 *
 * Implements strict query parameter validation, dynamic vehicle/category slug
 * normalization, safe LIKE wildcard escaping, unique named PDO placeholders
 * (compatible with ATTR_EMULATE_PREPARES=false), relational JOINs to `vehicles`
 * and `categories`, and standard MySQL LIMIT / OFFSET pagination.
 */

const RENOARMAN_SUPPORTED_LANGS = ['fa', 'tr', 'en'];

const RENOARMAN_ALLOWED_MODELS = [
    'l90',
    'sandero',
    'megane',
    'stepway',
    'talisman',
    'duster',
    'koleos',
    'symbol',
    'fluence',
    'safrane',
    'scala',
    'captur',
];

const RENOARMAN_MODEL_ALIASES = [
    'l90' => 'l90',
    'l-90' => 'l90',
    'l 90' => 'l90',
    'logan' => 'l90',
    't90' => 'l90',
    'tondar90' => 'l90',
    'tondar-90' => 'l90',
    'tondar 90' => 'l90',
    'ال90' => 'l90',
    'ال 90' => 'l90',
    'ال۹۰' => 'l90',
    'ال ۹۰' => 'l90',
    'تندر90' => 'l90',
    'تندر 90' => 'l90',
    'تندر۹۰' => 'l90',
    'تندر ۹۰' => 'l90',

    'sandero' => 'sandero',
    'ساندرو' => 'sandero',

    'megane' => 'megane',
    'megan' => 'megane',
    'مگان' => 'megane',

    'stepway' => 'stepway',
    'sandero-stepway' => 'stepway',
    'sandero_stepway' => 'stepway',
    'sandero stepway' => 'stepway',
    'استپوی' => 'stepway',
    'استپ وی' => 'stepway',
    'استپ‌وی' => 'stepway',
    'ساندرو استپوی' => 'stepway',

    'talisman' => 'talisman',
    'تالیسمان' => 'talisman',

    'duster' => 'duster',
    'داستر' => 'duster',

    'koleos' => 'koleos',
    'کولئوس' => 'koleos',
    'کولیوس' => 'koleos',

    'symbol' => 'symbol',
    'سیمبل' => 'symbol',

    'fluence' => 'fluence',
    'فلوئنس' => 'fluence',

    'safrane' => 'safrane',
    'سفران' => 'safrane',

    'scala' => 'scala',
    'اسکالا' => 'scala',

    'captur' => 'captur',
    'کپچر' => 'captur',
];

const RENOARMAN_ALLOWED_CATEGORIES = [
    'engine',
    'brakes',
    'suspension',
    'filters',
    'ignition',
    'transmission',
    'body',
];

const RENOARMAN_CATEGORY_ALIASES = [
    'engine' => 'engine',
    'motor' => 'engine',
    'brakes' => 'brakes',
    'brake' => 'brakes',
    'suspension' => 'suspension',
    'filters' => 'filters',
    'filter' => 'filters',
    'cooling' => 'filters',
    'ac' => 'filters',
    'ignition' => 'ignition',
    'electrical' => 'ignition',
    'transmission' => 'transmission',
    'gearbox' => 'transmission',
    'body' => 'body',
    'cabin' => 'body',
];

const RENOARMAN_ALLOWED_SORTS = [
    'featured',
    'price-asc',
    'price-desc',
    'stock',
    'newest',
];

const RENOARMAN_DEFAULT_PER_PAGE = 12;
const RENOARMAN_MIN_PER_PAGE = 1;
const RENOARMAN_MAX_PER_PAGE = 50;
const RENOARMAN_MAX_SEARCH_LENGTH = 120;

function readScalarQueryParam(array $query, string $key): string
{
    if (!array_key_exists($key, $query) || is_array($query[$key])) {
        return '';
    }
    $raw = trim((string) $query[$key]);
    $cleaned = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $raw);
    return $cleaned === null ? '' : trim($cleaned);
}

function normalizeLookupSlug(string $value): string
{
    $persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    $asciiDigits   = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

    $normalized = str_replace($persianDigits, $asciiDigits, trim($value));
    $normalized = function_exists('mb_strtolower')
        ? mb_strtolower($normalized, 'UTF-8')
        : strtolower($normalized);

    $normalized = preg_replace('/\s+/u', ' ', $normalized) ?? $normalized;
    $normalized = preg_replace('/^(renault|رنو)\s+/u', '', $normalized) ?? $normalized;
    return trim($normalized);
}

/**
 * Resolves a vehicle model query parameter into a canonical or admin-created
 * vehicle slug. Returns null for empty/"all", slug if valid, or false if invalid.
 */
function normalizeRenaultModelFilter(string $rawModel): string|false|null
{
    if ($rawModel === '') {
        return null;
    }
    $slug = normalizeLookupSlug($rawModel);
    if ($slug === '' || $slug === 'all') {
        return null;
    }
    if (in_array($slug, RENOARMAN_ALLOWED_MODELS, true)) {
        return $slug;
    }
    if (isset(RENOARMAN_MODEL_ALIASES[$slug])) {
        return RENOARMAN_MODEL_ALIASES[$slug];
    }
    if (preg_match('/^[a-z0-9][a-z0-9_-]{1,98}$/', $slug)) {
        return $slug;
    }
    return false;
}

/**
 * Resolves a category query parameter into a canonical or admin-created category slug.
 */
function normalizePartCategoryFilter(string $rawCategory): string|false|null
{
    if ($rawCategory === '') {
        return null;
    }
    $slug = normalizeLookupSlug($rawCategory);
    if ($slug === '' || $slug === 'all') {
        return null;
    }
    if (in_array($slug, RENOARMAN_ALLOWED_CATEGORIES, true)) {
        return $slug;
    }
    if (isset(RENOARMAN_CATEGORY_ALIASES[$slug])) {
        return RENOARMAN_CATEGORY_ALIASES[$slug];
    }
    if (preg_match('/^[a-z0-9][a-z0-9_-]{1,118}$/', $slug)) {
        return $slug;
    }
    return false;
}

function parseClampedPositiveInt(array $query, array $keys, int $default, int $min, int $max): int
{
    foreach ($keys as $key) {
        $raw = readScalarQueryParam($query, $key);
        if ($raw === '') {
            continue;
        }
        $filtered = filter_var($raw, FILTER_VALIDATE_INT);
        if ($filtered === false) {
            return $default;
        }
        return max($min, min($max, (int) $filtered));
    }
    return $default;
}

/**
 * @return array{
 *   lang: 'fa'|'tr'|'en',
 *   model: ?string,
 *   category: ?string,
 *   q: string,
 *   q_model_alias: ?string,
 *   in_stock: bool,
 *   sort: string,
 *   page: int,
 *   per_page: int,
 *   impossible_filter: bool
 * }
 */
function parsePartsListRequest(array $query): array
{
    $rawLang = strtolower(readScalarQueryParam($query, 'lang'));
    /** @var 'fa'|'tr'|'en' $lang */
    $lang = in_array($rawLang, RENOARMAN_SUPPORTED_LANGS, true) ? $rawLang : 'fa';

    $modelResult = normalizeRenaultModelFilter(readScalarQueryParam($query, 'model'));
    $categoryResult = normalizePartCategoryFilter(readScalarQueryParam($query, 'category'));
    $vehicleIdRaw = readScalarQueryParam($query, 'vehicle_id');
    $categoryIdRaw = readScalarQueryParam($query, 'category_id');
    $vehicleId = $vehicleIdRaw !== '' ? filter_var($vehicleIdRaw, FILTER_VALIDATE_INT) : null;
    $categoryId = $categoryIdRaw !== '' ? filter_var($categoryIdRaw, FILTER_VALIDATE_INT) : null;

    $impossibleFilter = (
        $modelResult === false ||
        $categoryResult === false ||
        ($vehicleIdRaw !== '' && ($vehicleId === false || (int) $vehicleId <= 0)) ||
        ($categoryIdRaw !== '' && ($categoryId === false || (int) $categoryId <= 0))
    );

    $rawQ = readScalarQueryParam($query, 'q');
    $q = preg_replace('/\s+/u', ' ', $rawQ) ?? $rawQ;
    if (function_exists('mb_substr')) {
        $q = mb_substr($q, 0, RENOARMAN_MAX_SEARCH_LENGTH, 'UTF-8');
    } else {
        $q = substr($q, 0, RENOARMAN_MAX_SEARCH_LENGTH);
    }

    $qModelAlias = null;
    if ($q !== '') {
        $aliasCandidate = normalizeRenaultModelFilter($q);
        if (is_string($aliasCandidate)) {
            $qModelAlias = $aliasCandidate;
        }
    }

    $rawInStock = strtolower(readScalarQueryParam($query, 'in_stock'));
    $inStock = in_array($rawInStock, ['1', 'true', 'yes'], true);

    $rawSort = strtolower(readScalarQueryParam($query, 'sort'));
    $sort = in_array($rawSort, RENOARMAN_ALLOWED_SORTS, true) ? $rawSort : 'featured';

    $page = parseClampedPositiveInt($query, ['page'], 1, 1, 100000);
    $perPage = parseClampedPositiveInt(
        $query,
        ['limit', 'per_page'],
        RENOARMAN_DEFAULT_PER_PAGE,
        RENOARMAN_MIN_PER_PAGE,
        RENOARMAN_MAX_PER_PAGE
    );

    return [
        'lang' => $lang,
        'model' => is_string($modelResult) ? $modelResult : null,
        'vehicle_id' => is_int($vehicleId) && $vehicleId > 0 ? $vehicleId : null,
        'category' => is_string($categoryResult) ? $categoryResult : null,
        'category_id' => is_int($categoryId) && $categoryId > 0 ? $categoryId : null,
        'q' => $q,
        'q_model_alias' => $qModelAlias,
        'in_stock' => $inStock,
        'sort' => $sort,
        'page' => $page,
        'per_page' => $perPage,
        'impossible_filter' => $impossibleFilter,
    ];
}

function escapeSqlLikeTerm(string $term): string
{
    return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $term);
}

/**
 * @return array{sql: string, bindings: array<string, string>}
 */
function buildPartsWhereClause(array $filters): array
{
    $clauses = [
        'p.is_active = 1',
        'c.is_active = 1',
        '(c.parent_id IS NULL OR cp.is_active = 1)',
        '(p.vehicle_id IS NULL OR v.is_active = 1)',
        "(p.renault_model = '' OR NOT EXISTS (SELECT 1 FROM vehicles vx WHERE FIND_IN_SET(vx.slug, p.renault_model) > 0) OR EXISTS (SELECT 1 FROM vehicles va WHERE va.is_active = 1 AND FIND_IN_SET(va.slug, p.renault_model) > 0))",
    ];
    $bindings = [];
    $intBindings = [];

    if (!empty($filters['vehicle_id'])) {
        $clauses[] = 'p.vehicle_id = :filter_vehicle_id';
        $clauses[] = 'v.is_active = 1';
        $intBindings[':filter_vehicle_id'] = (int) $filters['vehicle_id'];
    } elseif ($filters['model'] !== null) {
        $clauses[] = '(FIND_IN_SET(:filter_model_csv, p.renault_model) > 0 OR v.slug = :filter_model_slug)';
        $clauses[] = 'NOT EXISTS (SELECT 1 FROM vehicles vfi WHERE vfi.slug = :filter_model_inactive AND vfi.is_active = 0)';
        $bindings[':filter_model_csv'] = $filters['model'];
        $bindings[':filter_model_slug'] = $filters['model'];
        $bindings[':filter_model_inactive'] = $filters['model'];
    }

    if (!empty($filters['category_id'])) {
        $clauses[] = 'p.category_id = :filter_category_id';
        $intBindings[':filter_category_id'] = (int) $filters['category_id'];
    } elseif ($filters['category'] !== null) {
        $clauses[] = '(c.slug = :filter_category_rel OR p.category = :filter_category_slug)';
        $bindings[':filter_category_rel'] = $filters['category'];
        $bindings[':filter_category_slug'] = $filters['category'];
    }

    if ($filters['in_stock'] === true) {
        $clauses[] = 'p.stock_qty > 0';
    }

    if ($filters['q'] !== '') {
        $likeValue = '%' . escapeSqlLikeTerm($filters['q']) . '%';
        $searchConditions = [
            "p.oem_code LIKE :q_oem ESCAPE '!'",
            "p.cross_ref_codes LIKE :q_xref ESCAPE '!'",
            "p.engine_codes LIKE :q_engine ESCAPE '!'",
            "p.renault_model LIKE :q_model ESCAPE '!'",
            "p.name_fa LIKE :q_name_fa ESCAPE '!'",
            "p.name_tr LIKE :q_name_tr ESCAPE '!'",
            "p.name_en LIKE :q_name_en ESCAPE '!'",
            "p.description_fa LIKE :q_desc_fa ESCAPE '!'",
            "p.description_tr LIKE :q_desc_tr ESCAPE '!'",
            "p.description_en LIKE :q_desc_en ESCAPE '!'",
        ];

        $bindings[':q_oem'] = $likeValue;
        $bindings[':q_xref'] = $likeValue;
        $bindings[':q_engine'] = $likeValue;
        $bindings[':q_model'] = $likeValue;
        $bindings[':q_name_fa'] = $likeValue;
        $bindings[':q_name_tr'] = $likeValue;
        $bindings[':q_name_en'] = $likeValue;
        $bindings[':q_desc_fa'] = $likeValue;
        $bindings[':q_desc_tr'] = $likeValue;
        $bindings[':q_desc_en'] = $likeValue;

        if ($filters['q_model_alias'] !== null) {
            $searchConditions[] = 'FIND_IN_SET(:q_alias_model, p.renault_model) > 0';
            $bindings[':q_alias_model'] = $filters['q_model_alias'];
        }

        $clauses[] = '(' . implode(' OR ', $searchConditions) . ')';
    }

    return [
        'sql' => implode(' AND ', $clauses),
        'bindings' => $bindings,
        'int_bindings' => $intBindings,
    ];
}

function resolvePartsOrderBySql(string $sort): string
{
    return match ($sort) {
        'price-asc' => 'p.price ASC, p.id DESC',
        'price-desc' => 'p.price DESC, p.id DESC',
        'stock' => 'p.stock_qty DESC, p.is_featured DESC, p.featured_priority DESC, p.id DESC',
        'newest' => 'p.created_at DESC, p.id DESC',
        default => 'p.is_featured DESC, p.featured_priority DESC, p.created_at DESC, p.id DESC',
    };
}

/**
 * @param 'fa'|'tr'|'en' $lang
 * @return array{name: string, desc: string, origin: string}
 */
function resolveLocalizedPartColumns(string $lang): array
{
    return match ($lang) {
        'tr' => ['name' => 'p.name_tr', 'desc' => 'p.description_tr', 'origin' => 'p.origin_tr'],
        'en' => ['name' => 'p.name_en', 'desc' => 'p.description_en', 'origin' => 'p.origin_en'],
        default => ['name' => 'p.name_fa', 'desc' => 'p.description_fa', 'origin' => 'p.origin_fa'],
    };
}

/**
 * @return list<string>
 */
function splitCsvColumn(?string $raw): array
{
    if ($raw === null || trim($raw) === '') {
        return [];
    }
    $parts = array_map('trim', explode(',', $raw));
    return array_values(array_filter($parts, static fn (string $v): bool => $v !== ''));
}

/**
 * @param 'fa'|'tr'|'en' $lang
 * @return list<array{label: string, value: string}>
 */
function projectLocalizedSpecs(?string $specsJson, string $lang): array
{
    if ($specsJson === null || $specsJson === '') {
        return [];
    }
    $decoded = json_decode($specsJson, true);
    if (!is_array($decoded)) {
        return [];
    }

    $result = [];
    foreach ($decoded as $spec) {
        if (!is_array($spec)) {
            continue;
        }
        $rawLabel = $spec['label'] ?? '';
        if (is_array($rawLabel)) {
            $label = (string) ($rawLabel[$lang] ?? $rawLabel['en'] ?? $rawLabel['fa'] ?? '');
        } else {
            $label = (string) $rawLabel;
        }
        $value = isset($spec['value']) ? (string) $spec['value'] : '';
        if ($label !== '' || $value !== '') {
            $result[] = [
                'label' => $label,
                'value' => $value,
            ];
        }
    }

    return $result;
}

/**
 * @param 'fa'|'tr'|'en' $lang
 */
function formatLocalizedPartRow(array $row, string $lang): array
{
    $priceToman = $row['price_toman'] !== null ? (int) $row['price_toman'] : null;
    $priceTry = isset($row['price_try']) && $row['price_try'] !== null ? (float) $row['price_try'] : null;
    $dbId = (int) $row['id'];
    $slug = !empty($row['slug']) ? (string) $row['slug'] : (string) $dbId;
    $img = !empty($row['image_path']) ? (string) $row['image_path'] : null;
    $stockQty = (int) ($row['stock_qty'] ?? 0);
    $categorySlug = !empty($row['category_slug']) ? (string) $row['category_slug'] : (string) $row['category'];
    $vehicleSlug = !empty($row['vehicle_slug']) ? (string) $row['vehicle_slug'] : null;

    return [
        'db_id' => $dbId,
        'id' => $slug,
        'slug' => $slug,
        'vehicle_id' => $row['vehicle_id'] !== null ? (int) $row['vehicle_id'] : null,
        'vehicle_slug' => $vehicleSlug,
        'category_id' => (int) ($row['category_id'] ?? 0),
        'oem_code' => (string) $row['oem_code'],
        'cross_ref_codes' => splitCsvColumn(isset($row['cross_ref_codes']) ? (string) $row['cross_ref_codes'] : null),
        'category' => $categorySlug,
        'compatible_models' => splitCsvColumn(isset($row['renault_model']) ? (string) $row['renault_model'] : null),
        'engine_codes' => splitCsvColumn(isset($row['engine_codes']) ? (string) $row['engine_codes'] : null),
        'name' => (string) ($row['localized_name'] ?? ''),
        'short_desc' => (string) ($row['localized_desc'] ?? ''),
        'description' => (string) ($row['localized_desc'] ?? ''),
        'origin' => (string) ($row['localized_origin'] ?? ''),
        'specs' => projectLocalizedSpecs(isset($row['specs_json']) ? (string) $row['specs_json'] : null, $lang),
        'price' => (float) $row['price'],
        'price_usd' => (float) $row['price'],
        'price_toman' => $priceToman,
        'price_try' => $priceTry,
        'is_call_for_price' => !empty($row['is_call_for_price']),
        'call_for_price' => !empty($row['is_call_for_price']),
        'stock_count' => $stockQty,
        'stock_qty' => $stockQty,
        'image_path' => $img,
        'image_webp' => $img,
        'image_url' => $img,
        'svg_diagram_type' => (string) ($row['svg_diagram_type'] ?: 'timing'),
        'is_featured' => (int) ($row['is_featured'] ?? 0) === 1,
        'is_active' => isset($row['is_active']) ? ((int) $row['is_active'] === 1) : true,
        'created_at' => isset($row['created_at']) ? (string) $row['created_at'] : null,
    ];
}

function fetchPaginatedParts(PDO $pdo, array $filters): array
{
    if (function_exists('ensureDatabaseSchema')) {
        ensureDatabaseSchema($pdo);
    }
    $lang = $filters['lang'];
    $page = $filters['page'];
    $perPage = $filters['per_page'];

    if ($filters['impossible_filter'] === true) {
        return [
            'success' => true,
            'lang' => $lang,
            'items' => [],
            'pagination' => [
                'total_items' => 0,
                'total_pages' => 0,
                'current_page' => $page,
                'per_page' => $perPage,
                'has_next_page' => false,
                'has_prev_page' => false,
            ],
        ];
    }

    $where = buildPartsWhereClause($filters);
    $whereSql = $where['sql'];
    $bindings = $where['bindings'];
    $intBindings = $where['int_bindings'] ?? [];

    $fromSql = 'FROM parts p
                INNER JOIN categories c ON c.id = p.category_id
                LEFT JOIN categories cp ON cp.id = c.parent_id
                LEFT JOIN vehicles v ON v.id = p.vehicle_id';

    $countSql = "SELECT COUNT(*) {$fromSql} WHERE {$whereSql}";
    $countStmt = $pdo->prepare($countSql);
    foreach ($bindings as $placeholder => $value) {
        $countStmt->bindValue($placeholder, $value, PDO::PARAM_STR);
    }
    foreach ($intBindings as $placeholder => $value) {
        $countStmt->bindValue($placeholder, $value, PDO::PARAM_INT);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();

    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $perPage) : 0;
    $offset = ($page - 1) * $perPage;

    $items = [];
    if ($totalItems > 0 && $offset < $totalItems) {
        $cols = resolveLocalizedPartColumns($lang);
        $orderBySql = resolvePartsOrderBySql($filters['sort']);

        $dataSql = sprintf(
            'SELECT
                p.id,
                p.vehicle_id,
                p.category_id,
                p.slug,
                p.oem_code,
                p.cross_ref_codes,
                p.category,
                c.slug AS category_slug,
                v.slug AS vehicle_slug,
                p.renault_model,
                p.engine_codes,
                %s AS localized_name,
                %s AS localized_desc,
                %s AS localized_origin,
                p.specs_json,
                p.price,
                p.price_toman,
                p.price_try,
                p.is_call_for_price,
                p.stock_qty,
                p.image_path,
                p.svg_diagram_type,
                p.is_featured,
                p.is_active,
                p.created_at
             %s
             WHERE %s
             ORDER BY %s
             LIMIT :limit OFFSET :offset',
            $cols['name'],
            $cols['desc'],
            $cols['origin'],
            $fromSql,
            $whereSql,
            $orderBySql
        );

        $dataStmt = $pdo->prepare($dataSql);
        foreach ($bindings as $placeholder => $value) {
            $dataStmt->bindValue($placeholder, $value, PDO::PARAM_STR);
        }
        foreach ($intBindings as $placeholder => $value) {
            $dataStmt->bindValue($placeholder, $value, PDO::PARAM_INT);
        }
        $dataStmt->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $dataStmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $dataStmt->execute();

        $rows = $dataStmt->fetchAll();
        foreach ($rows as $row) {
            $items[] = formatLocalizedPartRow($row, $lang);
        }
    }

    return [
        'success' => true,
        'lang' => $lang,
        'items' => $items,
        'pagination' => [
            'total_items' => $totalItems,
            'total_pages' => $totalPages,
            'current_page' => $page,
            'per_page' => $perPage,
            'has_next_page' => $totalPages > 0 && $page < $totalPages,
            'has_prev_page' => $totalPages > 0 && $page > 1,
        ],
    ];
}
