<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Create Spare Part Endpoint
 * Route: POST /api/admin/parts/create.php
 *
 * Validates admin authorization, resolves `category_id` & optional `vehicle_id` FKs,
 * converts uploaded JPEG/PNG/WebP or automatically generates a matching dark-studio
 * `.webp` visual under `/uploads/webp/parts/`, persists to MySQL inside a PDO
 * transaction, and cleans up newly written `.webp` files if the DB insert fails.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/../media/webp_storage.php';

$isMultipart = !empty($_FILES) || str_contains(strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? '')), 'multipart/form-data');
$input = $isMultipart ? $_POST : readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست. از POST استفاده کنید.',
            'İstek yöntemi desteklenmiyor. POST kullanınız.',
            'Method Not Allowed. Use POST.'
        ),
    ], 405);
}

$newlyCreatedWebpPath = null;

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $validation = validateAdminCreatePartPayload($input, $lang);
    if (!$validation['ok']) {
        sendJson([
            'ok' => false,
            'success' => false,
            'fieldErrors' => $validation['fieldErrors'] ?? [],
            'error' => (string) ($validation['error'] ?? 'Validation failed.'),
        ], 422);
    }

    $data = $validation['data'];

    $pdo->beginTransaction();

    // Resolve strict FK to `categories`
    $resolvedCategory = resolveCategoryFk($pdo, $data['category_id'], $data['category']);
    if ($resolvedCategory === null) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'fieldErrors' => [
                'category' => trMsg(
                    $lang,
                    'دسته‌بندی انتخاب‌شده در جدول categories وجود ندارد.',
                    'Seçilen kategori veritabanında bulunamadı.',
                    'Selected category does not exist in categories table.'
                ),
            ],
            'error' => trMsg(
                $lang,
                'دسته‌بندی انتخاب‌شده در پایگاه داده یافت نشد.',
                'Seçilen kategori veritabanında bulunamadı.',
                'Selected category does not exist.'
            ),
        ], 422);
    }

    // Resolve optional FK to `vehicles`
    $resolvedVehicleId = resolveVehicleFk($pdo, $data['vehicle_id'], $data['models_list']);

    // Prevent duplicate OEM codes cleanly before creating any media file or inserting
    $dupStmt = $pdo->prepare('SELECT id FROM parts WHERE oem_code = :oem_code LIMIT 1');
    $dupStmt->bindValue(':oem_code', $data['oem_code'], PDO::PARAM_STR);
    $dupStmt->execute();
    if ($dupStmt->fetch()) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'fieldErrors' => [
                'oem_code' => trMsg(
                    $lang,
                    'قطعه با این کد فنی (OEM) قبلاً در سیستم ثبت شده است.',
                    'Bu OEM parça koduna sahip bir ürün zaten kayıtlı.',
                    'A spare part with this OEM code already exists.'
                ),
            ],
            'error' => trMsg(
                $lang,
                'قطعه با این کد فنی (OEM) قبلاً در سیستم ثبت شده است.',
                'Bu OEM parça koduna sahip bir ürün zaten kayıtlı.',
                'A spare part with this OEM code already exists.'
            ),
        ], 409);
    }

    // Ensure unique slug if a collision exists
    $slug = (string) $data['slug'];
    $slugCheckStmt = $pdo->prepare('SELECT id FROM parts WHERE slug = :slug LIMIT 1');
    $slugCheckStmt->bindValue(':slug', $slug, PDO::PARAM_STR);
    $slugCheckStmt->execute();
    if ($slugCheckStmt->fetch()) {
        $slug = substr($slug, 0, 52) . '-' . bin2hex(random_bytes(3));
    }

    // Convert uploaded JPEG/PNG/WebP OR automatically generate dark-studio `.webp`
    $mediaRes = resolveAdminItemWebpAsset(
        'part',
        $input,
        $data['image_path'],
        $slug,
        (string) $data['name_en'],
        (string) $resolvedCategory['slug'] . ' ' . (string) $data['oem_code'],
        true
    );
    if (!$mediaRes['ok']) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'fieldErrors' => [
                'image_path' => (string) ($mediaRes['error'] ?? 'Invalid image upload.'),
            ],
            'error' => trMsg(
                $lang,
                'پردازش تصویر قطعه ناموفق بود. لطفاً تصویر معتبر JPEG، PNG یا WebP انتخاب کنید.',
                'Parça görseli işlenemedi. Geçerli JPEG, PNG veya WebP seçin.',
                (string) ($mediaRes['error'] ?? 'Failed to process part WebP image.')
            ),
        ], 422);
    }

    $imagePath = $mediaRes['image_path'];
    $newlyCreatedWebpPath = $mediaRes['newly_created_file'];

    $insertStmt = $pdo->prepare(
        'INSERT INTO parts (
            vehicle_id, category_id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
            name_fa, name_tr, name_en, description_fa, description_tr, description_en,
            origin_fa, origin_tr, origin_en, specs_json,
            price, price_toman, price_try, is_call_for_price, stock_qty, featured_priority,
            image_path, svg_diagram_type, is_featured, is_active
         ) VALUES (
            :vehicle_id, :category_id, :slug, :oem_code, :cross_ref_codes, :category, :renault_model, :engine_codes,
            :name_fa, :name_tr, :name_en, :description_fa, :description_tr, :description_en,
            :origin_fa, :origin_tr, :origin_en, :specs_json,
            :price, :price_toman, :price_try, :is_call_for_price, :stock_qty, :featured_priority,
            :image_path, :svg_diagram_type, :is_featured, :is_active
         )'
    );

    if ($resolvedVehicleId === null) {
        $insertStmt->bindValue(':vehicle_id', null, PDO::PARAM_NULL);
    } else {
        $insertStmt->bindValue(':vehicle_id', $resolvedVehicleId, PDO::PARAM_INT);
    }
    $insertStmt->bindValue(':category_id', $resolvedCategory['id'], PDO::PARAM_INT);
    $insertStmt->bindValue(':slug', $slug, PDO::PARAM_STR);
    $insertStmt->bindValue(':oem_code', $data['oem_code'], PDO::PARAM_STR);
    $insertStmt->bindValue(':cross_ref_codes', $data['cross_ref_codes'], PDO::PARAM_STR);
    $insertStmt->bindValue(':category', $resolvedCategory['slug'], PDO::PARAM_STR);
    $insertStmt->bindValue(':renault_model', $data['renault_model'], PDO::PARAM_STR);
    $insertStmt->bindValue(':engine_codes', $data['engine_codes'], PDO::PARAM_STR);
    $insertStmt->bindValue(':name_fa', $data['name_fa'], PDO::PARAM_STR);
    $insertStmt->bindValue(':name_tr', $data['name_tr'], PDO::PARAM_STR);
    $insertStmt->bindValue(':name_en', $data['name_en'], PDO::PARAM_STR);
    $insertStmt->bindValue(':description_fa', $data['description_fa'], PDO::PARAM_STR);
    $insertStmt->bindValue(':description_tr', $data['description_tr'], PDO::PARAM_STR);
    $insertStmt->bindValue(':description_en', $data['description_en'], PDO::PARAM_STR);
    $insertStmt->bindValue(':origin_fa', $data['origin_fa'], PDO::PARAM_STR);
    $insertStmt->bindValue(':origin_tr', $data['origin_tr'], PDO::PARAM_STR);
    $insertStmt->bindValue(':origin_en', $data['origin_en'], PDO::PARAM_STR);
    $insertStmt->bindValue(':specs_json', $data['specs_json'], PDO::PARAM_STR);
    $insertStmt->bindValue(':price', number_format((float) $data['price'], 2, '.', ''), PDO::PARAM_STR);
    if ($data['price_toman'] === null) {
        $insertStmt->bindValue(':price_toman', null, PDO::PARAM_NULL);
    } else {
        $insertStmt->bindValue(':price_toman', (int) $data['price_toman'], PDO::PARAM_INT);
    }
    if ($data['price_try'] === null) {
        $insertStmt->bindValue(':price_try', null, PDO::PARAM_NULL);
    } else {
        $insertStmt->bindValue(':price_try', number_format((float) $data['price_try'], 2, '.', ''), PDO::PARAM_STR);
    }
    $insertStmt->bindValue(':is_call_for_price', (int) ($data['is_call_for_price'] ?? 0), PDO::PARAM_INT);
    $insertStmt->bindValue(':stock_qty', (int) $data['stock_qty'], PDO::PARAM_INT);
    $insertStmt->bindValue(':featured_priority', (int) $data['featured_priority'], PDO::PARAM_INT);
    if ($imagePath === null) {
        $insertStmt->bindValue(':image_path', null, PDO::PARAM_NULL);
    } else {
        $insertStmt->bindValue(':image_path', $imagePath, PDO::PARAM_STR);
    }
    $insertStmt->bindValue(':svg_diagram_type', $data['svg_diagram_type'], PDO::PARAM_STR);
    $insertStmt->bindValue(':is_featured', (int) ($data['is_featured'] ?? 0), PDO::PARAM_INT);
    $insertStmt->bindValue(':is_active', (int) $data['is_active'], PDO::PARAM_INT);
    $insertStmt->execute();

    $createdId = (int) $pdo->lastInsertId();

    $fetchStmt = $pdo->prepare(
        'SELECT id, vehicle_id, category_id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                name_fa, name_tr, name_en, description_fa, description_tr, description_en,
                origin_fa, origin_tr, origin_en, specs_json,
                price, price_toman, price_try, is_call_for_price, stock_qty, featured_priority, image_path,
                svg_diagram_type, is_featured, is_active, created_at, updated_at
         FROM parts
         WHERE id = :id
         LIMIT 1'
    );
    $fetchStmt->bindValue(':id', $createdId, PDO::PARAM_INT);
    $fetchStmt->execute();
    $createdRow = $fetchStmt->fetch();

    $pdo->commit();
    // Transaction succeeded — retain newly created WebP file.
    $newlyCreatedWebpPath = null;

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'part_create',
        'part',
        (string) $createdId,
        sprintf('Created part %s (%s)', (string) $data['oem_code'], (string) $data['name_en'])
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'قطعه جدید با موفقیت در پایگاه داده ثبت شد.',
            'Yeni yedek parça veritabanına başarıyla kaydedildi.',
            'Spare part created and saved to MySQL successfully.'
        ),
        'part' => $createdRow ? formatAdminPartRow($createdRow) : ['id' => $createdId],
    ], 201);
} catch (PDOException $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($newlyCreatedWebpPath !== null) {
        cleanupManagedWebpFile($newlyCreatedWebpPath);
    }
    if ($e->getCode() === '23000') {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'کد فنی (OEM) تکراری است یا ارتباط کلید خارجی معتبر نیست.',
                'OEM parça kodu zaten kullanılıyor veya ilişkili kategori/araç geçersiz.',
                'Duplicate OEM code or invalid relational reference.'
            ),
        ], 409);
    }
    error_log('[RENOARMAN api/admin/parts/create.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ثبت قطعه جدید.',
            'Yeni parça eklenirken sunucu hatası oluştu.',
            'Server error while creating spare part.'
        ),
    ], 500);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($newlyCreatedWebpPath !== null) {
        cleanupManagedWebpFile($newlyCreatedWebpPath);
    }
    error_log('[RENOARMAN api/admin/parts/create.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ثبت قطعه جدید.',
            'Yeni parça eklenirken sunucu hatası oluştu.',
            'Server error while creating spare part.'
        ),
    ], 500);
}
