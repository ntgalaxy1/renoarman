<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Create / Update Renault Vehicle Model Endpoint
 * Route: POST /api/admin/vehicles/save.php
 *
 * Persists vehicle records in MySQL `vehicles` inside a PDO transaction.
 * Supports:
 *   - Uploaded JPEG/PNG/WebP (multipart `file`/`image` or JSON `image_data_url`) -> converted to `.webp`
 *   - Automatic cohesive dark-studio `.webp` generation under `/uploads/webp/vehicles/`
 *   - Atomic rollback cleanup via `cleanupManagedWebpFile()` if DB write fails.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../media/webp_storage.php';

$isMultipart = !empty($_FILES) || str_contains(strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? '')), 'multipart/form-data');
$input = $isMultipart ? $_POST : readRequestPayload();
$lang = getActiveLang($input);

if (!in_array(($_SERVER['REQUEST_METHOD'] ?? ''), ['POST', 'PUT'], true)) {
    header('Allow: POST, PUT, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

$id = parsePositiveIntId($input['id'] ?? null);
$rawSlug = strtolower(normalizeDigitsToAscii(normalizeTextInput($input['slug'] ?? '', 100)));
$slug = trim((string) preg_replace('/[^a-z0-9_-]+/', '-', $rawSlug), '-_');

$nameFa = normalizeTextInput($input['name_fa'] ?? '', 160);
$nameTr = normalizeTextInput($input['name_tr'] ?? '', 160);
$nameEn = normalizeTextInput($input['name_en'] ?? '', 160);
$shortNameFa = normalizeTextInput($input['short_name_fa'] ?? '', 100);
$shortNameTr = normalizeTextInput($input['short_name_tr'] ?? '', 100);
$shortNameEn = normalizeTextInput($input['short_name_en'] ?? '', 100);
$yearRange = normalizeTextInput($input['year_range'] ?? ($input['years'] ?? ''), 40);
$engineSummary = normalizeTextInput($input['engine_summary'] ?? '', 160);

if ($slug === '' && $nameEn !== '') {
    $slug = trim((string) preg_replace('/[^a-z0-9_-]+/', '-', strtolower($nameEn)), '-_');
    $slug = substr($slug, 0, 98);
}

if ($slug === '' || $slug === 'all' || !preg_match('/^[a-z0-9][a-z0-9_-]{1,98}$/', $slug)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'شناسه انگلیسی (Slug) خودرو معتبر نیست (فقط حروف کوچک انگلیسی، عدد و خط تیره).',
            'Araç slug değeri geçersiz (yalnızca küçük harf, rakam ve tire).',
            'Invalid vehicle slug. Use 2–99 lowercase letters, digits, hyphens, or underscores.'
        ),
    ], 422);
}

if ($nameFa === '' || (function_exists('mb_strlen') ? mb_strlen($nameFa, 'UTF-8') : strlen($nameFa)) < 2) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'نام فارسی خودرو الزامی است.', 'Farsça araç adı zorunludur.', 'Persian vehicle name (name_fa) is required.'),
    ], 422);
}

if ($nameTr === '') {
    $nameTr = $nameEn !== '' ? $nameEn : $nameFa;
}
if ($nameEn === '') {
    $nameEn = $nameTr !== '' ? $nameTr : $nameFa;
}
if ($shortNameFa === '') {
    $shortNameFa = $nameFa;
}
if ($shortNameTr === '') {
    $shortNameTr = $nameTr;
}
if ($shortNameEn === '') {
    $shortNameEn = $nameEn;
}

$rawImage = $input['image_path'] ?? ($input['image_url'] ?? ($input['image_webp'] ?? null));
$imagePath = sanitizeWebpImagePath($rawImage);
if ($imagePath === false) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'مسیر تصویر خودرو باید فایل WebP معتبر باشد.', 'Araç görseli geçerli bir WebP dosyası olmalıdır.', 'Vehicle image must be a valid WebP path.'),
    ], 422);
}

$sortOrder = filter_var($input['sort_order'] ?? 20, FILTER_VALIDATE_INT);
$sortOrder = $sortOrder !== false ? max(0, min(9999, (int) $sortOrder)) : 20;
$isActive = array_key_exists('is_active', $input)
    ? (filter_var($input['is_active'], FILTER_VALIDATE_BOOL) ? 1 : 0)
    : 1;

$newlyCreatedWebpPath = null;

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    $existing = null;
    if ($id !== null) {
        $checkStmt = $pdo->prepare('SELECT id, slug, image_path FROM vehicles WHERE id = :id LIMIT 1 FOR UPDATE');
        $checkStmt->bindValue(':id', $id, PDO::PARAM_INT);
        $checkStmt->execute();
        $existing = $checkStmt->fetch();

        if (!$existing) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'خودرو موردنظر یافت نشد.', 'Araç bulunamadı.', 'Vehicle model not found.'),
            ], 404);
        }

        $dupStmt = $pdo->prepare('SELECT id FROM vehicles WHERE slug = :slug AND id <> :id LIMIT 1');
        $dupStmt->execute([':slug' => $slug, ':id' => $id]);
        if ($dupStmt->fetch()) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'خودرویی با این شناسه قبلاً ثبت شده است.', 'Bu slug ile başka bir araç kayıtlı.', 'Another vehicle already uses this slug.'),
            ], 409);
        }
    } else {
        $dupStmt = $pdo->prepare('SELECT id FROM vehicles WHERE slug = :slug LIMIT 1');
        $dupStmt->execute([':slug' => $slug]);
        if ($dupStmt->fetch()) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'خودرویی با این شناسه قبلاً ثبت شده است.', 'Bu slug ile bir araç zaten kayıtlı.', 'A vehicle with this slug already exists.'),
            ], 409);
        }
    }

    // Resolve uploaded image (JPEG/PNG/WebP -> WebP) OR automatic dark-studio WebP
    // strictly AFTER admin auth and duplicate slug validation.
    $mediaRes = resolveAdminItemWebpAsset(
        'vehicle',
        $input,
        $imagePath,
        $slug,
        $nameEn,
        $yearRange !== '' ? $yearRange : $slug,
        true
    );
    if (!$mediaRes['ok']) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'پردازش تصویر خودرو ناموفق بود. لطفاً تصویر معتبر JPEG، PNG یا WebP انتخاب کنید.',
                'Araç görseli işlenemedi. Geçerli JPEG, PNG veya WebP seçin.',
                (string) ($mediaRes['error'] ?? 'Failed to process vehicle WebP image.')
            ),
        ], 422);
    }

    $imagePath = $mediaRes['image_path'];
    $newlyCreatedWebpPath = $mediaRes['newly_created_file'];

    if ($id !== null) {
        $upd = $pdo->prepare(
            'UPDATE vehicles
             SET slug = :slug,
                 name_fa = :fa,
                 name_tr = :tr,
                 name_en = :en,
                 short_name_fa = :sfa,
                 short_name_tr = :str,
                 short_name_en = :sen,
                 year_range = :years,
                 engine_summary = :engine,
                 image_path = :img,
                 sort_order = :sort,
                 is_active = :active
             WHERE id = :id'
        );
        $upd->execute([
            ':slug' => $slug,
            ':fa' => $nameFa,
            ':tr' => $nameTr,
            ':en' => $nameEn,
            ':sfa' => $shortNameFa,
            ':str' => $shortNameTr,
            ':sen' => $shortNameEn,
            ':years' => $yearRange,
            ':engine' => $engineSummary,
            ':img' => $imagePath,
            ':sort' => $sortOrder,
            ':active' => $isActive,
            ':id' => $id,
        ]);

        // Keep renault_model CSV synchronized when vehicle slug is renamed
        $oldSlug = (string) ($existing['slug'] ?? '');
        if ($oldSlug !== '' && $oldSlug !== $slug) {
            $syncParts = $pdo->prepare(
                "SELECT id, renault_model FROM parts WHERE FIND_IN_SET(:old_slug, renault_model) > 0 FOR UPDATE"
            );
            $syncParts->execute([':old_slug' => $oldSlug]);
            $updatePartCsv = $pdo->prepare('UPDATE parts SET renault_model = :csv WHERE id = :pid');
            foreach ($syncParts->fetchAll() as $pRow) {
                $slugs = array_values(array_filter(array_map('trim', explode(',', (string) $pRow['renault_model']))));
                $mapped = array_values(array_unique(array_map(
                    static fn (string $s): string => $s === $oldSlug ? $slug : $s,
                    $slugs
                )));
                $updatePartCsv->execute([':csv' => implode(',', $mapped), ':pid' => (int) $pRow['id']]);
            }
        }

        $savedId = $id;
        $action = 'vehicle_update';
    } else {
        $ins = $pdo->prepare(
            'INSERT INTO vehicles (
                slug, name_fa, name_tr, name_en,
                short_name_fa, short_name_tr, short_name_en,
                year_range, engine_summary, image_path, sort_order, is_active
             ) VALUES (
                :slug, :fa, :tr, :en,
                :sfa, :str, :sen,
                :years, :engine, :img, :sort, :active
             )'
        );
        $ins->execute([
            ':slug' => $slug,
            ':fa' => $nameFa,
            ':tr' => $nameTr,
            ':en' => $nameEn,
            ':sfa' => $shortNameFa,
            ':str' => $shortNameTr,
            ':sen' => $shortNameEn,
            ':years' => $yearRange,
            ':engine' => $engineSummary,
            ':img' => $imagePath,
            ':sort' => $sortOrder,
            ':active' => $isActive,
        ]);
        $savedId = (int) $pdo->lastInsertId();
        $action = 'vehicle_create';
    }

    $fetchStmt = $pdo->prepare('SELECT * FROM vehicles WHERE id = :id LIMIT 1');
    $fetchStmt->bindValue(':id', $savedId, PDO::PARAM_INT);
    $fetchStmt->execute();
    $saved = $fetchStmt->fetch();

    $pdo->commit();
    // Transaction succeeded — keep the newly generated/converted WebP file.
    $newlyCreatedWebpPath = null;

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        $action,
        'vehicle',
        (string) $savedId,
        sprintf('%s vehicle "%s" (%s)', $action === 'vehicle_create' ? 'Created' : 'Updated', $nameEn, $slug)
    );

    $savedImg = !empty($saved['image_path']) ? (string) $saved['image_path'] : null;

    sendJson([
        'ok' => true,
        'success' => true,
        'vehicle' => [
            'id' => (int) $saved['id'],
            'slug' => (string) $saved['slug'],
            'name_fa' => (string) $saved['name_fa'],
            'name_tr' => (string) $saved['name_tr'],
            'name_en' => (string) $saved['name_en'],
            'name' => [
                'fa' => (string) $saved['name_fa'],
                'tr' => (string) $saved['name_tr'],
                'en' => (string) $saved['name_en'],
            ],
            'short_name_fa' => (string) ($saved['short_name_fa'] ?: $saved['name_fa']),
            'short_name_tr' => (string) ($saved['short_name_tr'] ?: $saved['name_tr']),
            'short_name_en' => (string) ($saved['short_name_en'] ?: $saved['name_en']),
            'short_name' => [
                'fa' => (string) ($saved['short_name_fa'] ?: $saved['name_fa']),
                'tr' => (string) ($saved['short_name_tr'] ?: $saved['name_tr']),
                'en' => (string) ($saved['short_name_en'] ?: $saved['name_en']),
            ],
            'year_range' => (string) $saved['year_range'],
            'engine_summary' => (string) $saved['engine_summary'],
            'image_path' => $savedImg,
            'image_url' => $savedImg,
            'sort_order' => (int) $saved['sort_order'],
            'is_active' => (int) $saved['is_active'] === 1,
            'created_at' => (string) $saved['created_at'],
            'updated_at' => (string) $saved['updated_at'],
        ],
        'message' => trMsg(
            $lang,
            'مدل خودرو با موفقیت در پایگاه داده ذخیره و در فروشگاه اعمال شد.',
            'Araç modeli veritabanına kaydedildi ve mağazaya yansıtıldı.',
            'Vehicle model saved to MySQL and synced with storefront.'
        ),
    ], $id !== null ? 200 : 201);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($newlyCreatedWebpPath !== null) {
        cleanupManagedWebpFile($newlyCreatedWebpPath);
    }
    error_log('[RENOARMAN api/admin/vehicles/save.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در ذخیره مدل خودرو.', 'Araç modeli kaydedilirken sunucu hatası.', 'Server error while saving vehicle model.'),
    ], 500);
}
