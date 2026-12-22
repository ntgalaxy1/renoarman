<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Shared Admin Parts Validation, FK Resolution & Formatting Helpers
 */

require_once __DIR__ . '/../../parts/query_helpers.php';

const RENOARMAN_ALLOWED_DIAGRAMS = [
    'timing',
    'brakes',
    'suspension',
    'filters',
    'ignition',
    'clutch',
    'turbo',
    'radiator',
    'alternator',
];

/**
 * Normalizes and validates one or more Renault models (CSV string or array)
 * supporting both the 12 starter models and any dynamic admin-added vehicles.
 *
 * @return array{ok: bool, models: list<string>, csv: string, error?: string}
 */
function parseAdminRenaultModels(mixed $raw, string $lang): array
{
    $candidates = [];
    if (is_array($raw)) {
        foreach ($raw as $entry) {
            if (is_scalar($entry)) {
                $candidates[] = (string) $entry;
            }
        }
    } elseif (is_scalar($raw)) {
        $candidates = explode(',', (string) $raw);
    }

    $resolved = [];
    foreach ($candidates as $item) {
        $trimmed = trim($item);
        if ($trimmed === '') {
            continue;
        }
        $normalized = normalizeRenaultModelFilter($trimmed);
        if (!is_string($normalized)) {
            return [
                'ok' => false,
                'models' => [],
                'csv' => '',
                'error' => trMsg(
                    $lang,
                    'شناسه مدل خودروی رنو نامعتبر است.',
                    'Geçersiz Renault araç modeli slug değeri.',
                    'Invalid Renault vehicle model slug.'
                ),
            ];
        }
        if (!in_array($normalized, $resolved, true)) {
            $resolved[] = $normalized;
        }
    }

    if (empty($resolved)) {
        return [
            'ok' => false,
            'models' => [],
            'csv' => '',
            'error' => trMsg(
                $lang,
                'انتخاب حداقل یک مدل خودروی رنو الزامی است.',
                'En az bir uyumlu Renault modeli seçilmelidir.',
                'At least one compatible Renault model is required.'
            ),
        ];
    }

    return [
        'ok' => true,
        'models' => $resolved,
        'csv' => implode(',', $resolved),
    ];
}

function parseNonNegativeDecimal(mixed $raw): ?float
{
    if (is_int($raw) || is_float($raw)) {
        $val = (float) $raw;
        return (is_finite($val) && $val >= 0 && $val <= 999999999999.99) ? round($val, 2) : null;
    }
    if (!is_scalar($raw)) {
        return null;
    }
    $clean = trim(normalizeDigitsToAscii((string) $raw));
    if ($clean === '' || !preg_match('/^[0-9]+(\.[0-9]{1,2})?$/', $clean)) {
        return null;
    }
    $val = (float) $clean;
    return (is_finite($val) && $val >= 0 && $val <= 999999999999.99) ? round($val, 2) : null;
}

function parseNonNegativeInt(mixed $raw, int $max = 1000000000): ?int
{
    if (is_int($raw)) {
        return ($raw >= 0 && $raw <= $max) ? $raw : null;
    }
    if (!is_scalar($raw)) {
        return null;
    }
    $clean = trim(normalizeDigitsToAscii((string) $raw));
    if ($clean === '' || !preg_match('/^[0-9]+$/', $clean)) {
        return null;
    }
    $filtered = filter_var($clean, FILTER_VALIDATE_INT);
    if ($filtered === false || (int) $filtered < 0 || (int) $filtered > $max) {
        return null;
    }
    return (int) $filtered;
}

function normalizeOemCodeInput(mixed $raw): string
{
    $clean = strtoupper(normalizeDigitsToAscii(normalizeTextInput($raw, 64)));
    $clean = preg_replace('/\s+/', '', $clean) ?? $clean;
    return $clean;
}

function buildPartSlugFromOem(string $oemCode): string
{
    $base = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $oemCode) ?? '');
    $base = trim($base, '-');
    if ($base === '') {
        $base = bin2hex(random_bytes(4));
    }
    $slug = 'ren-' . $base;
    return substr($slug, 0, 76);
}

function normalizeCsvStringInput(mixed $raw, int $maxLen = 255): string
{
    if (is_array($raw)) {
        $items = [];
        foreach ($raw as $entry) {
            if (is_scalar($entry)) {
                $v = normalizeTextInput($entry, 64);
                if ($v !== '') {
                    $items[] = $v;
                }
            }
        }
        return substr(implode(',', $items), 0, $maxLen);
    }
    if (!is_scalar($raw)) {
        return '';
    }
    $parts = array_map(
        static fn (string $v): string => normalizeTextInput($v, 64),
        explode(',', (string) $raw)
    );
    $clean = array_values(array_filter($parts, static fn (string $v): bool => $v !== ''));
    return substr(implode(',', $clean), 0, $maxLen);
}

function normalizeSpecsJsonInput(mixed $raw): string
{
    if (is_string($raw) && trim($raw) !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            $raw = $decoded;
        }
    }
    if (!is_array($raw)) {
        return '[]';
    }
    $cleanSpecs = [];
    foreach (array_slice($raw, 0, 20) as $spec) {
        if (!is_array($spec)) {
            continue;
        }
        $val = normalizeTextInput($spec['value'] ?? '', 180);
        $rawLabel = $spec['label'] ?? '';
        if (is_array($rawLabel)) {
            $labelFa = normalizeTextInput($rawLabel['fa'] ?? '', 120);
            $labelTr = normalizeTextInput($rawLabel['tr'] ?? $labelFa, 120);
            $labelEn = normalizeTextInput($rawLabel['en'] ?? $labelFa, 120);
            if ($labelFa !== '' || $val !== '') {
                $cleanSpecs[] = [
                    'label' => ['fa' => $labelFa, 'tr' => $labelTr, 'en' => $labelEn],
                    'value' => $val,
                ];
            }
        } else {
            $label = normalizeTextInput($rawLabel, 120);
            if ($label !== '' || $val !== '') {
                $cleanSpecs[] = [
                    'label' => ['fa' => $label, 'tr' => $label, 'en' => $label],
                    'value' => $val,
                ];
            }
        }
    }
    return (string) json_encode($cleanSpecs, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

/**
 * Resolves a valid MySQL `categories` row by `category_id` or `category` slug.
 *
 * @return array{id: int, slug: string}|null
 */
function resolveCategoryFk(PDO $pdo, ?int $categoryId, ?string $categorySlug): ?array
{
    if ($categoryId !== null && $categoryId > 0) {
        $stmt = $pdo->prepare('SELECT id, slug FROM categories WHERE id = :id LIMIT 1');
        $stmt->bindValue(':id', $categoryId, PDO::PARAM_INT);
        $stmt->execute();
        $row = $stmt->fetch();
        if ($row) {
            return ['id' => (int) $row['id'], 'slug' => (string) $row['slug']];
        }
    }
    if ($categorySlug !== null && $categorySlug !== '') {
        $stmt = $pdo->prepare('SELECT id, slug FROM categories WHERE slug = :slug LIMIT 1');
        $stmt->bindValue(':slug', $categorySlug, PDO::PARAM_STR);
        $stmt->execute();
        $row = $stmt->fetch();
        if ($row) {
            return ['id' => (int) $row['id'], 'slug' => (string) $row['slug']];
        }
    }
    return null;
}

/**
 * Resolves an optional MySQL `vehicles.id` FK by explicit `vehicle_id` or primary model slug.
 */
function resolveVehicleFk(PDO $pdo, ?int $vehicleId, array $modelSlugs): ?int
{
    if ($vehicleId !== null && $vehicleId > 0) {
        $stmt = $pdo->prepare('SELECT id FROM vehicles WHERE id = :id LIMIT 1');
        $stmt->bindValue(':id', $vehicleId, PDO::PARAM_INT);
        $stmt->execute();
        $found = $stmt->fetchColumn();
        if ($found !== false) {
            return (int) $found;
        }
    }

    if (!empty($modelSlugs)) {
        $stmt = $pdo->prepare('SELECT id FROM vehicles WHERE slug = :slug LIMIT 1');
        foreach ($modelSlugs as $slug) {
            $stmt->bindValue(':slug', $slug, PDO::PARAM_STR);
            $stmt->execute();
            $found = $stmt->fetchColumn();
            if ($found !== false) {
                return (int) $found;
            }
        }
    }

    return null;
}

/**
 * Formats a complete trilingual MySQL `parts` row for `/admin` responses.
 */
function formatAdminPartRow(array $row): array
{
    $specsDecoded = [];
    if (!empty($row['specs_json'])) {
        $parsed = json_decode((string) $row['specs_json'], true);
        if (is_array($parsed)) {
            $specsDecoded = $parsed;
        }
    }

    $models = splitCsvColumn(isset($row['renault_model']) ? (string) $row['renault_model'] : null);
    $priceToman = $row['price_toman'] !== null ? (int) $row['price_toman'] : null;
    $priceTry = isset($row['price_try']) && $row['price_try'] !== null ? (float) $row['price_try'] : null;
    $img = !empty($row['image_path']) ? (string) $row['image_path'] : null;
    $descFa = (string) ($row['description_fa'] ?? '');
    $descTr = (string) ($row['description_tr'] ?? '');
    $descEn = (string) ($row['description_en'] ?? '');
    $stockQty = (int) ($row['stock_qty'] ?? 0);

    return [
        'id' => (int) $row['id'],
        'db_id' => (int) $row['id'],
        'vehicle_id' => $row['vehicle_id'] !== null ? (int) $row['vehicle_id'] : null,
        'category_id' => (int) ($row['category_id'] ?? 0),
        'slug' => (string) $row['slug'],
        'oem_code' => (string) $row['oem_code'],
        'cross_ref_codes' => splitCsvColumn(isset($row['cross_ref_codes']) ? (string) $row['cross_ref_codes'] : null),
        'category' => (string) $row['category'],
        'renault_model' => (string) $row['renault_model'],
        'compatible_models' => $models,
        'engine_codes' => splitCsvColumn(isset($row['engine_codes']) ? (string) $row['engine_codes'] : null),
        'name_fa' => (string) $row['name_fa'],
        'name_tr' => (string) $row['name_tr'],
        'name_en' => (string) $row['name_en'],
        'name' => [
            'fa' => (string) $row['name_fa'],
            'tr' => (string) $row['name_tr'],
            'en' => (string) $row['name_en'],
        ],
        'description_fa' => $descFa,
        'description_tr' => $descTr,
        'description_en' => $descEn,
        'desc_fa' => $descFa,
        'desc_tr' => $descTr,
        'desc_en' => $descEn,
        'short_desc' => [
            'fa' => $descFa,
            'tr' => $descTr,
            'en' => $descEn,
        ],
        'origin_fa' => (string) $row['origin_fa'],
        'origin_tr' => (string) $row['origin_tr'],
        'origin_en' => (string) $row['origin_en'],
        'origin' => [
            'fa' => (string) $row['origin_fa'],
            'tr' => (string) $row['origin_tr'],
            'en' => (string) $row['origin_en'],
        ],
        'specs' => $specsDecoded,
        'price' => (float) $row['price'],
        'price_usd' => (float) $row['price'],
        'price_toman' => $priceToman,
        'price_try' => $priceTry,
        'is_call_for_price' => (int) ($row['is_call_for_price'] ?? 0) === 1,
        'call_for_price' => (int) ($row['is_call_for_price'] ?? 0) === 1,
        'stock_qty' => $stockQty,
        'stock_count' => $stockQty,
        'featured_priority' => (int) ($row['featured_priority'] ?? 100),
        'is_featured' => (int) ($row['is_featured'] ?? 0) === 1,
        'image_path' => $img,
        'image_webp' => $img,
        'image_url' => $img,
        'svg_diagram_type' => (string) ($row['svg_diagram_type'] ?: 'timing'),
        'is_active' => (int) ($row['is_active'] ?? 1) === 1,
        'category_is_active' => !array_key_exists('category_is_active', $row) || ((int) $row['category_is_active'] === 1),
        'parent_category_is_active' => !array_key_exists('parent_category_is_active', $row) || $row['parent_category_is_active'] === null || ((int) $row['parent_category_is_active'] === 1),
        'vehicle_is_active' => !array_key_exists('vehicle_is_active', $row) || $row['vehicle_is_active'] === null || ((int) $row['vehicle_is_active'] === 1),
        'hidden_via_category' => (
            (array_key_exists('category_is_active', $row) && (int) $row['category_is_active'] !== 1)
            || (array_key_exists('parent_category_is_active', $row) && $row['parent_category_is_active'] !== null && (int) $row['parent_category_is_active'] !== 1)
        ),
        'hidden_via_vehicle' => (
            (array_key_exists('vehicle_is_active', $row) && $row['vehicle_is_active'] !== null && (int) $row['vehicle_is_active'] !== 1)
            || ((int) ($row['mapped_vehicles_total'] ?? 0) > 0 && (int) ($row['mapped_vehicles_active'] ?? 0) === 0)
        ),
        'effective_is_active' => (
            ((int) ($row['is_active'] ?? 1) === 1)
            && (!array_key_exists('category_is_active', $row) || (int) $row['category_is_active'] === 1)
            && (!array_key_exists('parent_category_is_active', $row) || $row['parent_category_is_active'] === null || (int) $row['parent_category_is_active'] === 1)
            && (!array_key_exists('vehicle_is_active', $row) || $row['vehicle_is_active'] === null || (int) $row['vehicle_is_active'] === 1)
            && !((int) ($row['mapped_vehicles_total'] ?? 0) > 0 && (int) ($row['mapped_vehicles_active'] ?? 0) === 0)
        ),
        'created_at' => (string) ($row['created_at'] ?? ''),
        'updated_at' => (string) ($row['updated_at'] ?? ''),
    ];
}

/**
 * Validates all required fields for creating a new spare part.
 *
 * @return array{ok: bool, data?: array<string, mixed>, fieldErrors?: array<string, string>, error?: string}
 */
function validateAdminCreatePartPayload(array $input, string $lang): array
{
    $fieldErrors = [];

    $nameFa = normalizeTextInput($input['name_fa'] ?? '', 220);
    $nameTr = normalizeTextInput($input['name_tr'] ?? '', 220);
    $nameEn = normalizeTextInput($input['name_en'] ?? '', 220);
    $oemCode = normalizeOemCodeInput($input['oem_code'] ?? ($input['oemCode'] ?? ''));

    if ($nameFa === '' || (function_exists('mb_strlen') ? mb_strlen($nameFa, 'UTF-8') : strlen($nameFa)) < 2) {
        $fieldErrors['name_fa'] = trMsg($lang, 'نام فارسی قطعه الزامی است.', 'Farsça parça adı zorunludur.', 'Persian part name (name_fa) is required.');
    }
    if ($nameTr === '' || (function_exists('mb_strlen') ? mb_strlen($nameTr, 'UTF-8') : strlen($nameTr)) < 2) {
        $fieldErrors['name_tr'] = trMsg($lang, 'نام ترکی قطعه الزامی است.', 'Türkçe parça adı zorunludur.', 'Turkish part name (name_tr) is required.');
    }
    if ($nameEn === '' || strlen($nameEn) < 2) {
        $fieldErrors['name_en'] = trMsg($lang, 'نام انگلیسی قطعه الزامی است.', 'İngilizce parça adı zorunludur.', 'English part name (name_en) is required.');
    }
    if ($oemCode === '' || !preg_match('/^[A-Z0-9][A-Z0-9\-_\/]{2,63}$/', $oemCode)) {
        $fieldErrors['oem_code'] = trMsg(
            $lang,
            'کد فنی (OEM) معتبر وارد کنید (حداقل ۳ کاراکتر انگلیسی/عدد).',
            'Geçerli bir OEM parça kodu giriniz (en az 3 karakter).',
            'Valid OEM code is required (3–64 alphanumeric/hyphen characters).'
        );
    }

    $modelsRes = parseAdminRenaultModels($input['renault_model'] ?? ($input['compatible_models'] ?? ''), $lang);
    if (!$modelsRes['ok']) {
        $fieldErrors['renault_model'] = (string) $modelsRes['error'];
    }

    $categoryIdInput = parsePositiveIntId($input['category_id'] ?? null);
    $rawCategory = normalizeTextInput($input['category'] ?? '', 120);
    $category = normalizePartCategoryFilter($rawCategory);
    if ($categoryIdInput === null && !is_string($category)) {
        $fieldErrors['category'] = trMsg(
            $lang,
            'دسته‌بندی قطعه معتبر نیست.',
            'Geçersiz parça kategorisi.',
            'Valid spare part category is required.'
        );
    }

    $price = parseNonNegativeDecimal($input['price'] ?? ($input['price_usd'] ?? null));
    if ($price === null) {
        $fieldErrors['price'] = trMsg(
            $lang,
            'قیمت قطعه باید یک عدد غیرمنفی معتبر باشد.',
            'Parça fiyatı geçerli ve negatif olmayan bir sayı olmalıdır.',
            'Price must be a valid non-negative decimal amount.'
        );
    }

    $rawPriceToman = $input['price_toman'] ?? null;
    $priceToman = null;
    if ($rawPriceToman !== null && $rawPriceToman !== '') {
        $priceToman = parseNonNegativeInt($rawPriceToman, 999999999999);
        if ($priceToman === null) {
            $fieldErrors['price_toman'] = trMsg(
                $lang,
                'قیمت تومان باید عدد صحیح غیرمنفی باشد.',
                'Toman fiyatı negatif olmayan tam sayı olmalıdır.',
                'price_toman must be a non-negative integer.'
            );
        }
    }

    $rawPriceTry = $input['price_try'] ?? null;
    $priceTry = null;
    if ($rawPriceTry !== null && $rawPriceTry !== '') {
        $priceTry = parseNonNegativeDecimal($rawPriceTry);
        if ($priceTry === null) {
            $fieldErrors['price_try'] = trMsg(
                $lang,
                'قیمت لیر ترکیه باید عدد غیرمنفی معتبر باشد.',
                'TL fiyatı geçerli ve negatif olmayan bir sayı olmalıdır.',
                'price_try must be a non-negative decimal amount.'
            );
        }
    }

    $stockQty = parseNonNegativeInt($input['stock_qty'] ?? ($input['stock'] ?? ($input['stock_count'] ?? null)), 1000000);
    if ($stockQty === null) {
        $fieldErrors['stock_qty'] = trMsg(
            $lang,
            'موجودی انبار باید عدد صحیح غیرمنفی (۰ یا بیشتر) باشد.',
            'Stok adedi negatif olmayan bir tam sayı (0 veya üzeri) olmalıdır.',
            'stock_qty must be a non-negative integer (0 or greater).'
        );
    }

    $imagePath = sanitizeWebpImagePath($input['image_path'] ?? ($input['image_webp'] ?? ($input['image_url'] ?? null)));
    if ($imagePath === false) {
        $fieldErrors['image_path'] = trMsg(
            $lang,
            'مسیر تصویر باید یک فایل WebP معتبر باشد (مثال: /assets/renault/part.webp).',
            'Görsel yolu geçerli bir WebP dosyası olmalıdır (örn: /assets/renault/part.webp).',
            'image_path must be a safe relative or HTTPS .webp image path.'
        );
    }

    if (!empty($fieldErrors)) {
        return [
            'ok' => false,
            'fieldErrors' => $fieldErrors,
            'error' => (string) reset($fieldErrors),
        ];
    }

    $descFa = normalizeTextInput($input['description_fa'] ?? ($input['desc_fa'] ?? ''), 2000);
    $descTr = normalizeTextInput($input['description_tr'] ?? ($input['desc_tr'] ?? ''), 2000);
    $descEn = normalizeTextInput($input['description_en'] ?? ($input['desc_en'] ?? ''), 2000);

    $originFa = normalizeTextInput($input['origin_fa'] ?? 'اصلی فرانسه (Renault Genuine)', 160);
    $originTr = normalizeTextInput($input['origin_tr'] ?? 'Orijinal Fransa (Mais OEM)', 160);
    $originEn = normalizeTextInput($input['origin_en'] ?? 'Renault Genuine OEM', 160);

    $diagram = strtolower(normalizeTextInput($input['svg_diagram_type'] ?? 'timing', 32));
    if (!in_array($diagram, RENOARMAN_ALLOWED_DIAGRAMS, true)) {
        $diagram = 'timing';
    }

    $featuredPriority = parseNonNegativeInt($input['featured_priority'] ?? 100, 65000) ?? 100;
    $isFeatured = array_key_exists('is_featured', $input) ? (filter_var($input['is_featured'], FILTER_VALIDATE_BOOL) ? 1 : 0) : 0;
    $isActive = array_key_exists('is_active', $input) ? (filter_var($input['is_active'], FILTER_VALIDATE_BOOL) ? 1 : 0) : 1;
    $rawCallForPrice = $input['is_call_for_price'] ?? ($input['call_for_price'] ?? false);
    $isCallForPrice = filter_var($rawCallForPrice, FILTER_VALIDATE_BOOL) ? 1 : 0;
    $autoGenerateImage = filter_var($input['auto_generate_image'] ?? false, FILTER_VALIDATE_BOOL);

    return [
        'ok' => true,
        'data' => [
            'vehicle_id' => parsePositiveIntId($input['vehicle_id'] ?? null),
            'category_id' => $categoryIdInput,
            'slug' => buildPartSlugFromOem($oemCode),
            'oem_code' => $oemCode,
            'cross_ref_codes' => normalizeCsvStringInput($input['cross_ref_codes'] ?? ''),
            'category' => is_string($category) ? $category : '',
            'models_list' => $modelsRes['models'],
            'renault_model' => $modelsRes['csv'],
            'engine_codes' => normalizeCsvStringInput($input['engine_codes'] ?? ''),
            'name_fa' => $nameFa,
            'name_tr' => $nameTr,
            'name_en' => $nameEn,
            'description_fa' => $descFa,
            'description_tr' => $descTr,
            'description_en' => $descEn,
            'origin_fa' => $originFa,
            'origin_tr' => $originTr,
            'origin_en' => $originEn,
            'specs_json' => normalizeSpecsJsonInput($input['specs'] ?? ($input['specs_json'] ?? [])),
            'price' => $price,
            'price_toman' => $priceToman,
            'price_try' => $priceTry,
            'is_call_for_price' => $isCallForPrice,
            'stock_qty' => $stockQty,
            'featured_priority' => $featuredPriority,
            'image_path' => is_string($imagePath) ? $imagePath : null,
            'auto_generate_image' => $autoGenerateImage,
            'svg_diagram_type' => $diagram,
            'is_featured' => $isFeatured,
            'is_active' => $isActive,
        ],
    ];
}
