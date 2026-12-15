<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Shared Admin Parts Validation, Normalization & Formatting Helpers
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
 * Normalizes and validates one or more Renault models (CSV string or array) against
 * the 12 canonical Renault model slugs.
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
                    'مدل خودروی رنو نامعتبر است. فقط یکی از ۱۲ مدل پشتیبانی‌شده مجاز است.',
                    'Geçersiz Renault modeli. Yalnızca desteklenen 12 Renault modeli kabul edilir.',
                    'Invalid Renault vehicle model. Select from the 12 supported Renault models.'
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

/**
 * Normalizes a non-negative decimal price (USD) or returns null if invalid.
 */
function parseNonNegativeDecimal(mixed $raw): ?float
{
    if (is_int($raw) || is_float($raw)) {
        $val = (float) $raw;
        return (is_finite($val) && $val >= 0 && $val <= 9999999.99) ? round($val, 2) : null;
    }
    if (!is_scalar($raw)) {
        return null;
    }
    $clean = trim(normalizeDigitsToAscii((string) $raw));
    if ($clean === '' || !preg_match('/^[0-9]+(\.[0-9]{1,2})?$/', $clean)) {
        return null;
    }
    $val = (float) $clean;
    return (is_finite($val) && $val >= 0 && $val <= 9999999.99) ? round($val, 2) : null;
}

/**
 * Normalizes a non-negative integer (>= 0) or returns null if invalid.
 */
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

/**
 * Normalizes OEM code (uppercase ASCII letters/digits/dashes, 3-64 chars).
 */
function normalizeOemCodeInput(mixed $raw): string
{
    $clean = strtoupper(normalizeDigitsToAscii(normalizeTextInput($raw, 64)));
    $clean = preg_replace('/\s+/', '', $clean) ?? $clean;
    return $clean;
}

/**
 * Generates a clean deterministic URL slug from an OEM code (e.g., "ren-8200568671").
 */
function buildPartSlugFromOem(string $oemCode): string
{
    $base = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $oemCode) ?? '');
    $base = trim($base, '-');
    if ($base === '') {
        $base = bin2hex(random_bytes(4));
    }
    $slug = 'ren-' . $base;
    return substr($slug, 0, 60);
}

/**
 * Normalizes optional CSV list fields (cross_ref_codes / engine_codes) into clean CSV.
 */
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

/**
 * Normalizes optional specs payload into valid JSON string for MySQL JSON column.
 */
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

    return [
        'id' => (int) $row['id'],
        'db_id' => (int) $row['id'],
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
        'desc_fa' => (string) $row['desc_fa'],
        'desc_tr' => (string) $row['desc_tr'],
        'desc_en' => (string) $row['desc_en'],
        'short_desc' => [
            'fa' => (string) $row['desc_fa'],
            'tr' => (string) $row['desc_tr'],
            'en' => (string) $row['desc_en'],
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
        'is_call_for_price' => (int) ($row['is_call_for_price'] ?? 0) === 1,
        'call_for_price' => (int) ($row['is_call_for_price'] ?? 0) === 1,
        'stock_qty' => (int) $row['stock'],
        'stock_count' => (int) $row['stock'],
        'featured_priority' => (int) ($row['featured_priority'] ?? 100),
        'image_webp' => !empty($row['image_webp']) ? (string) $row['image_webp'] : null,
        'image_url' => !empty($row['image_webp']) ? (string) $row['image_webp'] : null,
        'svg_diagram_type' => (string) ($row['svg_diagram_type'] ?: 'timing'),
        'is_active' => (int) ($row['is_active'] ?? 1) === 1,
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

    $rawCategory = normalizeTextInput($input['category'] ?? '', 64);
    $category = normalizePartCategoryFilter($rawCategory);
    if (!is_string($category)) {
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

    $stockQty = parseNonNegativeInt($input['stock_qty'] ?? ($input['stock'] ?? ($input['stock_count'] ?? null)), 1000000);
    if ($stockQty === null) {
        $fieldErrors['stock_qty'] = trMsg(
            $lang,
            'موجودی انبار باید عدد صحیح غیرمنفی (۰ یا بیشتر) باشد.',
            'Stok adedi negatif olmayan bir tam sayı (0 veya üzeri) olmalıdır.',
            'stock_qty must be a non-negative integer (0 or greater).'
        );
    }

    $imageWebp = sanitizeWebpImagePath($input['image_webp'] ?? ($input['image_url'] ?? null));
    if ($imageWebp === false) {
        $fieldErrors['image_webp'] = trMsg(
            $lang,
            'مسیر تصویر باید یک فایل WebP معتبر باشد (مثال: /assets/renault/part.webp).',
            'Görsel yolu geçerli bir WebP dosyası olmalıdır (örn: /assets/renault/part.webp).',
            'image_webp must be a safe relative or HTTPS .webp image path.'
        );
    }

    if (!empty($fieldErrors)) {
        return [
            'ok' => false,
            'fieldErrors' => $fieldErrors,
            'error' => (string) reset($fieldErrors),
        ];
    }

    $descFa = normalizeTextInput($input['desc_fa'] ?? '', 2000);
    $descTr = normalizeTextInput($input['desc_tr'] ?? '', 2000);
    $descEn = normalizeTextInput($input['desc_en'] ?? '', 2000);

    $originFa = normalizeTextInput($input['origin_fa'] ?? 'اصلی فرانسه (Renault Genuine)', 160);
    $originTr = normalizeTextInput($input['origin_tr'] ?? 'Orijinal Fransa (Mais OEM)', 160);
    $originEn = normalizeTextInput($input['origin_en'] ?? 'Renault Genuine OEM', 160);

    $diagram = strtolower(normalizeTextInput($input['svg_diagram_type'] ?? 'timing', 32));
    if (!in_array($diagram, RENOARMAN_ALLOWED_DIAGRAMS, true)) {
        $diagram = 'timing';
    }

    $featuredPriority = parseNonNegativeInt($input['featured_priority'] ?? 100, 65000) ?? 100;
    $isActive = array_key_exists('is_active', $input) ? (filter_var($input['is_active'], FILTER_VALIDATE_BOOL) ? 1 : 0) : 1;
    $rawCallForPrice = $input['is_call_for_price'] ?? ($input['call_for_price'] ?? false);
    $isCallForPrice = filter_var($rawCallForPrice, FILTER_VALIDATE_BOOL) ? 1 : 0;

    return [
        'ok' => true,
        'data' => [
            'slug' => buildPartSlugFromOem($oemCode),
            'oem_code' => $oemCode,
            'cross_ref_codes' => normalizeCsvStringInput($input['cross_ref_codes'] ?? ''),
            'category' => (string) $category,
            'renault_model' => $modelsRes['csv'],
            'engine_codes' => normalizeCsvStringInput($input['engine_codes'] ?? ''),
            'name_fa' => $nameFa,
            'name_tr' => $nameTr,
            'name_en' => $nameEn,
            'desc_fa' => $descFa,
            'desc_tr' => $descTr,
            'desc_en' => $descEn,
            'origin_fa' => $originFa,
            'origin_tr' => $originTr,
            'origin_en' => $originEn,
            'specs_json' => normalizeSpecsJsonInput($input['specs'] ?? ($input['specs_json'] ?? [])),
            'price' => $price,
            'price_toman' => $priceToman,
            'is_call_for_price' => $isCallForPrice,
            'stock' => $stockQty,
            'featured_priority' => $featuredPriority,
            'image_webp' => is_string($imageWebp) ? $imageWebp : null,
            'svg_diagram_type' => $diagram,
            'is_active' => $isActive,
        ],
    ];
}
