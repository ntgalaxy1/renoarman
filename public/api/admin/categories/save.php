<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Create / Update Category Endpoint
 * Route: POST /api/admin/categories/save.php
 *
 * Persists trilingual categories in MySQL inside a PDO transaction.
 * Supports:
 *   - Uploaded JPEG/PNG/WebP (multipart `file`/`image` or JSON `image_data_url`) -> converted to `.webp`
 *   - Automatic cohesive dark-studio `.webp` generation under `/uploads/webp/categories/`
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
$rawSlug = strtolower(normalizeDigitsToAscii(normalizeTextInput($input['slug'] ?? '', 120)));
$slug = trim((string) preg_replace('/[^a-z0-9_-]+/', '-', $rawSlug), '-_');
$nameFa = normalizeTextInput($input['name_fa'] ?? '', 160);
$nameTr = normalizeTextInput($input['name_tr'] ?? '', 160);
$nameEn = normalizeTextInput($input['name_en'] ?? '', 160);
$descFa = normalizeTextInput($input['description_fa'] ?? ($input['desc_fa'] ?? ''), 1000);
$descTr = normalizeTextInput($input['description_tr'] ?? ($input['desc_tr'] ?? ''), 1000);
$descEn = normalizeTextInput($input['description_en'] ?? ($input['desc_en'] ?? ''), 1000);

if ($slug === '' && $nameEn !== '') {
    $slug = trim((string) preg_replace('/[^a-z0-9_-]+/', '-', strtolower($nameEn)), '-_');
    $slug = substr($slug, 0, 118);
}

if ($slug === '' || $slug === 'all' || !preg_match('/^[a-z0-9][a-z0-9_-]{1,118}$/', $slug)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'شناسه انگلیسی (Slug) دسته‌بندی معتبر نیست (فقط حروف کوچک انگلیسی، عدد و خط تیره).',
            'Kategori slug değeri geçersiz (yalnızca küçük harf, rakam ve tire).',
            'Invalid category slug. Use 2–119 lowercase letters, digits, hyphens, or underscores.'
        ),
    ], 422);
}

if ($nameFa === '' || (function_exists('mb_strlen') ? mb_strlen($nameFa, 'UTF-8') : strlen($nameFa)) < 2) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'نام فارسی دسته‌بندی الزامی است.', 'Farsça kategori adı zorunludur.', 'Persian category name (name_fa) is required.'),
    ], 422);
}

if ($nameTr === '') {
    $nameTr = $nameEn !== '' ? $nameEn : $nameFa;
}
if ($nameEn === '') {
    $nameEn = $nameTr !== '' ? $nameTr : $nameFa;
}

$rawImage = $input['image_path'] ?? ($input['image_webp'] ?? ($input['image_url'] ?? null));
$imagePath = sanitizeWebpImagePath($rawImage);
if ($imagePath === false) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'مسیر تصویر دسته‌بندی باید فایل WebP معتبر باشد.', 'Kategori görseli geçerli bir WebP dosyası olmalıdır.', 'Category image must be a valid WebP path.'),
    ], 422);
}

$allowedIcons = ['timing', 'brakes', 'suspension', 'filters', 'ignition', 'clutch', 'turbo', 'radiator', 'alternator'];
$accentIcon = strtolower(normalizeTextInput($input['accent_icon'] ?? 'timing', 40));
if (!in_array($accentIcon, $allowedIcons, true)) {
    $accentIcon = 'timing';
}

$sortOrder = filter_var($input['sort_order'] ?? 10, FILTER_VALIDATE_INT);
$sortOrder = $sortOrder !== false ? max(0, min(9999, (int) $sortOrder)) : 10;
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
        $checkStmt = $pdo->prepare('SELECT id, slug, image_path FROM categories WHERE id = :id LIMIT 1 FOR UPDATE');
        $checkStmt->bindValue(':id', $id, PDO::PARAM_INT);
        $checkStmt->execute();
        $existing = $checkStmt->fetch();
        if (!$existing) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'دسته‌بندی موردنظر یافت نشد.', 'Kategori bulunamadı.', 'Category not found.'),
            ], 404);
        }

        $dupStmt = $pdo->prepare('SELECT id FROM categories WHERE slug = :slug AND id <> :id LIMIT 1');
        $dupStmt->execute([':slug' => $slug, ':id' => $id]);
        if ($dupStmt->fetch()) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'دسته‌بندی دیگری با این شناسه قبلاً ثبت شده است.', 'Bu slug başka bir kategori tarafından kullanılıyor.', 'Another category already uses this slug.'),
            ], 409);
        }
    } else {
        $dupStmt = $pdo->prepare('SELECT id FROM categories WHERE slug = :slug LIMIT 1');
        $dupStmt->execute([':slug' => $slug]);
        if ($dupStmt->fetch()) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'دسته‌بندی با این شناسه قبلاً ثبت شده است.', 'Bu slug ile bir kategori zaten mevcut.', 'A category with this slug already exists.'),
            ], 409);
        }
    }

    // Generate or convert WebP strictly AFTER admin auth and duplicate checks.
    $mediaRes = resolveAdminItemWebpAsset(
        'category',
        $input,
        $imagePath,
        $slug,
        $nameEn,
        $nameEn,
        true
    );
    if (!$mediaRes['ok']) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'پردازش تصویر دسته‌بندی ناموفق بود. لطفاً تصویر معتبر JPEG، PNG یا WebP انتخاب کنید.',
                'Kategori görseli işlenemedi. Geçerli JPEG, PNG veya WebP seçin.',
                (string) ($mediaRes['error'] ?? 'Failed to process category WebP image.')
            ),
        ], 422);
    }

    $imagePath = $mediaRes['image_path'];
    $newlyCreatedWebpPath = $mediaRes['newly_created_file'];

    if ($id !== null) {
        $upd = $pdo->prepare(
            'UPDATE categories
             SET slug = :slug,
                 name_fa = :fa,
                 name_tr = :tr,
                 name_en = :en,
                 description_fa = :dfa,
                 description_tr = :dtr,
                 description_en = :den,
                 image_path = :img,
                 accent_icon = :icon,
                 sort_order = :sort,
                 is_active = :active
             WHERE id = :id'
        );
        $upd->execute([
            ':slug' => $slug,
            ':fa' => $nameFa,
            ':tr' => $nameTr,
            ':en' => $nameEn,
            ':dfa' => $descFa,
            ':dtr' => $descTr,
            ':den' => $descEn,
            ':img' => $imagePath,
            ':icon' => $accentIcon,
            ':sort' => $sortOrder,
            ':active' => $isActive,
            ':id' => $id,
        ]);

        // Keep denormalized parts.category slug synchronized with category_id FK
        if ((string) ($existing['slug'] ?? '') !== $slug) {
            $syncParts = $pdo->prepare('UPDATE parts SET category = :slug WHERE category_id = :cid');
            $syncParts->execute([':slug' => $slug, ':cid' => $id]);
        }

        $savedId = $id;
        $action = 'category_update';
    } else {
        $ins = $pdo->prepare(
            'INSERT INTO categories (
                slug, name_fa, name_tr, name_en,
                description_fa, description_tr, description_en,
                image_path, accent_icon, sort_order, is_active
             ) VALUES (
                :slug, :fa, :tr, :en,
                :dfa, :dtr, :den,
                :img, :icon, :sort, :active
             )'
        );
        $ins->execute([
            ':slug' => $slug,
            ':fa' => $nameFa,
            ':tr' => $nameTr,
            ':en' => $nameEn,
            ':dfa' => $descFa,
            ':dtr' => $descTr,
            ':den' => $descEn,
            ':img' => $imagePath,
            ':icon' => $accentIcon,
            ':sort' => $sortOrder,
            ':active' => $isActive,
        ]);
        $savedId = (int) $pdo->lastInsertId();
        $action = 'category_create';
    }

    $fetchStmt = $pdo->prepare('SELECT * FROM categories WHERE id = :id LIMIT 1');
    $fetchStmt->bindValue(':id', $savedId, PDO::PARAM_INT);
    $fetchStmt->execute();
    $saved = $fetchStmt->fetch();

    $pdo->commit();
    // Transaction succeeded — retain newly created WebP file.
    $newlyCreatedWebpPath = null;

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        $action,
        'category',
        (string) $savedId,
        sprintf('%s category "%s" (%s)', $action === 'category_create' ? 'Created' : 'Updated', $nameEn, $slug)
    );

    $savedImg = !empty($saved['image_path']) ? (string) $saved['image_path'] : null;

    sendJson([
        'ok' => true,
        'success' => true,
        'category' => [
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
            'description_fa' => (string) ($saved['description_fa'] ?? ''),
            'description_tr' => (string) ($saved['description_tr'] ?? ''),
            'description_en' => (string) ($saved['description_en'] ?? ''),
            'description' => [
                'fa' => (string) ($saved['description_fa'] ?? ''),
                'tr' => (string) ($saved['description_tr'] ?? ''),
                'en' => (string) ($saved['description_en'] ?? ''),
            ],
            'image_path' => $savedImg,
            'image_webp' => $savedImg,
            'image_url' => $savedImg,
            'accent_icon' => (string) ($saved['accent_icon'] ?: 'timing'),
            'sort_order' => (int) $saved['sort_order'],
            'is_active' => (int) $saved['is_active'] === 1,
        ],
        'message' => trMsg(
            $lang,
            'دسته‌بندی با موفقیت ذخیره و در فروشگاه اعمال شد.',
            'Kategori kaydedildi ve mağazaya yansıtıldı.',
            'Category saved and synced with the storefront.'
        ),
    ], $id !== null ? 200 : 201);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($newlyCreatedWebpPath !== null) {
        cleanupManagedWebpFile($newlyCreatedWebpPath);
    }
    error_log('[RENOARMAN api/admin/categories/save.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در ذخیره دسته‌بندی.', 'Kategori kaydedilirken sunucu hatası.', 'Server error while saving category.'),
    ], 500);
}
