<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Category Create / Update / Reorder Endpoint
 * Route: POST /api/admin/categories/save.php
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson(['ok' => false, 'success' => false, 'error' => 'Method Not Allowed'], 405);
}

$dbId = parsePositiveIntId($input['db_id'] ?? ($input['id'] ?? null));
$rawSlug = strtolower(normalizeTextInput($input['slug'] ?? '', 64));
$slug = preg_replace('/[^a-z0-9_-]+/', '-', $rawSlug) ?? '';
$slug = trim($slug, '-');

$nameFa = normalizeTextInput($input['name_fa'] ?? '', 160);
$nameTr = normalizeTextInput($input['name_tr'] ?? '', 160);
$nameEn = normalizeTextInput($input['name_en'] ?? '', 160);

if ($slug === '' && $nameEn !== '') {
    $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $nameEn) ?? '');
    $slug = trim($slug, '-');
}
if ($slug === '' || $slug === 'all' || !preg_match('/^[a-z0-9][a-z0-9_-]{1,62}$/', $slug)) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'شناسه انگلیسی دسته‌بندی (slug) معتبر وارد کنید (حروف کوچک و خط تیره).',
            'Geçerli bir kategori kısa adı (slug) giriniz (küçük harf ve tire).',
            'Please enter a valid lowercase category slug (e.g. electrical-sensors).'
        ),
    ], 422);
}

if ($nameFa === '' || $nameEn === '') {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'نام فارسی و انگلیسی دسته‌بندی الزامی است.',
            'Farsça ve İngilizce kategori adı zorunludur.',
            'Persian and English category names are required.'
        ),
    ], 422);
}
if ($nameTr === '') {
    $nameTr = $nameEn;
}

$imageWebp = sanitizeWebpImagePath($input['image_webp'] ?? ($input['image_url'] ?? null));
if ($imageWebp === false) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'مسیر تصویر دسته‌بندی باید فایل معتبر WebP باشد.',
            'Kategori görseli geçerli bir WebP yolu olmalıdır.',
            'Category image must be a valid WebP path or HTTPS URL.'
        ),
    ], 422);
}

$allowedIcons = ['timing', 'brakes', 'suspension', 'filters', 'ignition', 'clutch', 'turbo', 'radiator', 'alternator', 'engine'];
$accentIcon = strtolower(normalizeTextInput($input['accent_icon'] ?? 'engine', 40));
if (!in_array($accentIcon, $allowedIcons, true)) {
    $accentIcon = 'engine';
}

$sortOrderRaw = filter_var($input['sort_order'] ?? 10, FILTER_VALIDATE_INT);
$sortOrder = ($sortOrderRaw !== false && (int) $sortOrderRaw >= 0) ? min(9999, (int) $sortOrderRaw) : 10;
$isActive = !isset($input['is_active']) || filter_var($input['is_active'], FILTER_VALIDATE_BOOLEAN);

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    if ($dbId !== null) {
        $stmt = $pdo->prepare(
            'UPDATE categories
             SET slug = :slug, name_fa = :fa, name_tr = :tr, name_en = :en,
                 image_webp = :img, accent_icon = :icon, sort_order = :sort, is_active = :active
             WHERE id = :id'
        );
        $stmt->execute([
            ':slug' => $slug,
            ':fa' => $nameFa,
            ':tr' => $nameTr,
            ':en' => $nameEn,
            ':img' => $imageWebp,
            ':icon' => $accentIcon,
            ':sort' => $sortOrder,
            ':active' => $isActive ? 1 : 0,
            ':id' => $dbId,
        ]);
        $savedId = $dbId;
        $action = 'update_category';
    } else {
        $stmt = $pdo->prepare(
            'INSERT INTO categories (slug, name_fa, name_tr, name_en, image_webp, accent_icon, sort_order, is_active)
             VALUES (:slug, :fa, :tr, :en, :img, :icon, :sort, :active)
             ON DUPLICATE KEY UPDATE
               name_fa = VALUES(name_fa),
               name_tr = VALUES(name_tr),
               name_en = VALUES(name_en),
               image_webp = VALUES(image_webp),
               accent_icon = VALUES(accent_icon),
               sort_order = VALUES(sort_order),
               is_active = VALUES(is_active)'
        );
        $stmt->execute([
            ':slug' => $slug,
            ':fa' => $nameFa,
            ':tr' => $nameTr,
            ':en' => $nameEn,
            ':img' => $imageWebp,
            ':icon' => $accentIcon,
            ':sort' => $sortOrder,
            ':active' => $isActive ? 1 : 0,
        ]);
        $savedId = (int) $pdo->lastInsertId();
        if ($savedId <= 0) {
            $idStmt = $pdo->prepare('SELECT id FROM categories WHERE slug = :slug LIMIT 1');
            $idStmt->execute([':slug' => $slug]);
            $savedId = (int) $idStmt->fetchColumn();
        }
        $action = 'create_category';
    }

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        $action,
        'category',
        $slug,
        "Saved category {$nameFa} ({$slug})"
    );

    $pdo->commit();

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'دسته‌بندی با موفقیت ذخیره شد و در فروشگاه اعمال گردید.',
            'Kategori başarıyla kaydedildi ve mağazada güncellendi.',
            'Category saved and synced with the storefront.'
        ),
        'category' => [
            'db_id' => $savedId,
            'id' => $slug,
            'slug' => $slug,
            'name' => ['fa' => $nameFa, 'tr' => $nameTr, 'en' => $nameEn],
            'image_url' => $imageWebp,
            'accent_icon' => $accentIcon,
            'sort_order' => $sortOrder,
            'is_active' => $isActive,
        ],
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/categories/save.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ذخیره دسته‌بندی.',
            'Kategori kaydedilirken sunucu hatası oluştu.',
            'Server error while saving category.'
        ),
    ], 500);
}
