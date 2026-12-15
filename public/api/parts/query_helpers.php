<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Renault Spare Parts PDO Query Helpers
 *
 * Implements strict query parameter validation, model/category normalization
 * across all 12 supported Renault models, safe LIKE wildcard escaping,
 * unique named PDO placeholders (compatible with ATTR_EMULATE_PREPARES=false),
 * and standard MySQL LIMIT / OFFSET pagination with matching COUNT(*) queries.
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

/**
 * Normalizes a string scalar from $_GET safely (rejecting arrays/control chars).
 */
function readScalarQueryParam(array $query, string $key): string
{
    if (!array_key_exists($key, $query) || is_array($query[$key])) {
        return '';
    }
    $raw = trim((string) $query[$key]);
    // Strip ASCII control characters while preserving UTF-8 Persian & Turkish text
    $cleaned = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $raw);
    return $cleaned === null ? '' : trim($cleaned);
}

/**
 * Normalizes Persian/Arabic digits to ASCII digits and collapses whitespace.
 */
function normalizeLookupSlug(string $value): string
{
    $persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    $asciiDigits   = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

    $normalized = str_replace($persianDigits, $asciiDigits, trim($value));
    $normalized = function_exists('mb_strtolower')
        ? mb_strtolower($normalized, 'UTF-8')
        : strtolower($normalized);

    $normalized = preg_replace('/\s+/u', ' ', $normalized) ?? $normalized;
    // Strip leading brand words like "renault " or "رنو "
    $normalized = preg_replace('/^(renault|رنو)\s+/u', '', $normalized) ?? $normalized;
    return trim($normalized);
}

/**
 * Resolves a model query parameter into one of the 12 canonical Renault model slugs.
 * Returns null for empty/"all", canonical slug if valid, or false if unknown.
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
    return false;
}

/**
 * Resolves a category query parameter into a canonical category ENUM value.
 * Returns null for empty/"all", canonical category if valid, or false if unknown.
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
    if (preg_match('/^[a-z0-9][a-z0-9_-]{1,62}$/', $slug)) {
        return $slug;
    }
    return false;
}

/**
 * Parses a positive integer query parameter with lower/upper clamping and safe default.
 */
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
 * Parses and validates all GET /api/parts/list.php query parameters.
 *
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

    $impossibleFilter = ($modelResult === false || $categoryResult === false);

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
        'category' => is_string($categoryResult) ? $categoryResult : null,
        'q' => $q,
        'q_model_alias' => $qModelAlias,
        'in_stock' => $inStock,
        'sort' => $sort,
        'page' => $page,
        'per_page' => $perPage,
        'impossible_filter' => $impossibleFilter,
    ];
}

/**
 * Escapes MySQL LIKE wildcard characters (!, %, _) safely using ESCAPE '!'
 * so matching works identically regardless of MySQL NO_BACKSLASH_ESCAPES mode.
 */
function escapeSqlLikeTerm(string $term): string
{
    return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $term);
}

/**
 * Builds parameterized SQL WHERE clause with unique named placeholders so native
 * MySQL prepared statements (PDO::ATTR_EMULATE_PREPARES => false) execute reliably.
 *
 * @return array{sql: string, bindings: array<string, string>}
 */
function buildPartsWhereClause(array $filters): array
{
    $clauses = ['p.is_active = 1'];
    $bindings = [];

    if ($filters['model'] !== null) {
        $clauses[] = 'FIND_IN_SET(:filter_model, p.renault_model) > 0';
        $bindings[':filter_model'] = $filters['model'];
    }

    if ($filters['category'] !== null) {
        $clauses[] = 'p.category = :filter_category';
        $bindings[':filter_category'] = $filters['category'];
    }

    if ($filters['in_stock'] === true) {
        $clauses[] = 'p.stock > 0';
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
            "p.desc_fa LIKE :q_desc_fa ESCAPE '!'",
            "p.desc_tr LIKE :q_desc_tr ESCAPE '!'",
            "p.desc_en LIKE :q_desc_en ESCAPE '!'",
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
    ];
}

/**
 * Returns a strict allowlisted deterministic ORDER BY clause (never interpolates user input).
 */
function resolvePartsOrderBySql(string $sort): string
{
    return match ($sort) {
        'price-asc' => 'p.price ASC, p.id DESC',
        'price-desc' => 'p.price DESC, p.id DESC',
        'stock' => 'p.stock DESC, p.featured_priority DESC, p.id DESC',
        'newest' => 'p.created_at DESC, p.id DESC',
        default => 'p.featured_priority DESC, p.created_at DESC, p.id DESC',
    };
}

/**
 * Returns strictly allowlisted localized column names for the active language.
 *
 * @param 'fa'|'tr'|'en' $lang
 * @return array{name: string, desc: string, origin: string}
 */
function resolveLocalizedPartColumns(string $lang): array
{
    return match ($lang) {
        'tr' => ['name' => 'p.name_tr', 'desc' => 'p.desc_tr', 'origin' => 'p.origin_tr'],
        'en' => ['name' => 'p.name_en', 'desc' => 'p.desc_en', 'origin' => 'p.origin_en'],
        default => ['name' => 'p.name_fa', 'desc' => 'p.desc_fa', 'origin' => 'p.origin_fa'],
    };
}

/**
 * Splits a comma-separated column into a clean non-empty string array.
 *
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
 * Projects a part's JSON specs array into compact localized label/value objects.
 *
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
 * Maps a raw MySQL row into a compact, localized JSON item for low-bandwidth transfer.
 *
 * @param 'fa'|'tr'|'en' $lang
 */
function formatLocalizedPartRow(array $row, string $lang): array
{
    $priceToman = $row['price_toman'] !== null ? (int) $row['price_toman'] : null;
    $dbId = (int) $row['id'];
    $slug = !empty($row['slug']) ? (string) $row['slug'] : (string) $dbId;

    return [
        'db_id' => $dbId,
        'id' => $slug,
        'slug' => $slug,
        'oem_code' => (string) $row['oem_code'],
        'cross_ref_codes' => splitCsvColumn(isset($row['cross_ref_codes']) ? (string) $row['cross_ref_codes'] : null),
        'category' => (string) $row['category'],
        'compatible_models' => splitCsvColumn(isset($row['renault_model']) ? (string) $row['renault_model'] : null),
        'engine_codes' => splitCsvColumn(isset($row['engine_codes']) ? (string) $row['engine_codes'] : null),
        'name' => (string) ($row['localized_name'] ?? ''),
        'short_desc' => (string) ($row['localized_desc'] ?? ''),
        'origin' => (string) ($row['localized_origin'] ?? ''),
        'specs' => projectLocalizedSpecs(isset($row['specs_json']) ? (string) $row['specs_json'] : null, $lang),
        'price_usd' => (float) $row['price'],
        'price_toman' => $priceToman,
        'is_call_for_price' => !empty($row['is_call_for_price']),
        'call_for_price' => !empty($row['is_call_for_price']),
        'stock_count' => (int) $row['stock'],
        'stock_qty' => (int) $row['stock'],
        'image_url' => !empty($row['image_webp']) ? (string) $row['image_webp'] : null,
        'svg_diagram_type' => (string) ($row['svg_diagram_type'] ?: 'timing'),
        'is_active' => isset($row['is_active']) ? ((int) $row['is_active'] === 1) : true,
        'created_at' => isset($row['created_at']) ? (string) $row['created_at'] : null,
    ];
}

/**
 * Executes the matching COUNT(*) query and LIMIT/OFFSET paginated SELECT query
 * using PDO prepared statements with explicit PDO::PARAM_INT limit/offset bindings.
 */
function fetchPaginatedParts(PDO $pdo, array $filters): array
{
    if (function_exists('ensureAdminSchema')) {
        ensureAdminSchema($pdo);
    }
    $lang = $filters['lang'];
    $page = $filters['page'];
    $perPage = $filters['per_page'];

    // Fast path for unknown model/category filters without hitting MySQL unnecessarily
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

    // 1. Matching COUNT(*) query using the exact same WHERE filters & bindings
    $countSql = 'SELECT COUNT(*) FROM parts p WHERE ' . $whereSql;
    $countStmt = $pdo->prepare($countSql);
    foreach ($bindings as $placeholder => $value) {
        $countStmt->bindValue($placeholder, $value, PDO::PARAM_STR);
    }
    $countStmt->execute();
    $totalItems = (int) $countStmt->fetchColumn();

    $totalPages = $totalItems > 0 ? (int) ceil($totalItems / $perPage) : 0;
    $offset = ($page - 1) * $perPage;

    // 2. Fetch compact localized slice with strict LIMIT :limit OFFSET :offset
    $items = [];
    if ($totalItems > 0 && $offset < $totalItems) {
        $cols = resolveLocalizedPartColumns($lang);
        $orderBySql = resolvePartsOrderBySql($filters['sort']);

        $dataSql = sprintf(
            'SELECT
                p.id,
                p.slug,
                p.oem_code,
                p.cross_ref_codes,
                p.category,
                p.renault_model,
                p.engine_codes,
                %s AS localized_name,
                %s AS localized_desc,
                %s AS localized_origin,
                p.specs_json,
                p.price,
                p.price_toman,
                p.is_call_for_price,
                p.stock,
                p.image_webp,
                p.svg_diagram_type,
                p.is_active,
                p.created_at
             FROM parts p
             WHERE %s
             ORDER BY %s
             LIMIT :limit OFFSET :offset',
            $cols['name'],
            $cols['desc'],
            $cols['origin'],
            $whereSql,
            $orderBySql
        );

        $dataStmt = $pdo->prepare($dataSql);
        foreach ($bindings as $placeholder => $value) {
            $dataStmt->bindValue($placeholder, $value, PDO::PARAM_STR);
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
