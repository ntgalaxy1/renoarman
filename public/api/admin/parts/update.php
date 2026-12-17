<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Update Spare Part Endpoint
 * Route: POST or PUT /api/admin/parts/update.php
 *
 * Updates spare part fields with relational `vehicle_id` / `category_id` FK
 * resolution, optional JPEG/PNG/WebP upload conversion or automatic dark-studio
 * `.webp` generation under `/uploads/webp/parts/`, atomic PDO transaction
 * persistence, and rollback file cleanup on DB failure.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/../media/webp_storage.php';

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? ''));
$isMultipart = !empty($_FILES) || str_contains(strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? '')), 'multipart/form-data');
$input = $isMultipart ? $_POST : readRequestPayload();
$lang = getActiveLang($input);

if (!in_array($method, ['POST', 'PUT'], true)) {
    header('Allow: POST, PUT, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست. از POST یا PUT استفاده کنید.',
            'İstek yöntemi desteklenmiyor. POST veya PUT kullanınız.',
            'Method Not Allowed. Use POST or PUT.'
        ),
    ], 405);
}

$partId = parsePositiveIntId($input['id'] ?? ($_GET['id'] ?? null));
if ($partId === null) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'شناسه عددی معتبر قطعه (id) الزامی است.',
            'Geçerli bir pozitif tam sayı parça kimliği (id) zorunludur.',
            'A valid positive integer part id is required.'
        ),
    ], 400);
}

$newlyCreatedWebpPath = null;

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    $existingStmt = $pdo->prepare(
        'SELECT id, vehicle_id, category_id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                name_fa, name_tr, name_en, description_fa, description_tr, description_en,
                origin_fa, origin_tr, origin_en, specs_json,
                price, price_toman, price_try, is_call_for_price, stock_qty, featured_priority, image_path,
                svg_diagram_type, is_featured, is_active, created_at, updated_at
         FROM parts
         WHERE id = :id
         FOR UPDATE'
    );
    $existingStmt->bindValue(':id', $partId, PDO::PARAM_INT);
    $existingStmt->execute();
    $existing = $existingStmt->fetch();

    if (!$existing) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'قطعه مورد نظر در پایگاه داده یافت نشد.',
                'Belirtilen yedek parça veritabanında bulunamadı.',
                'Spare part not found.'
            ),
        ], 404);
    }

    $fieldErrors = [];
    $updates = [];

    if (array_key_exists('name_fa', $input)) {
        $val = normalizeTextInput($input['name_fa'], 220);
        if ($val === '' || (function_exists('mb_strlen') ? mb_strlen($val, 'UTF-8') : strlen($val)) < 2) {
            $fieldErrors['name_fa'] = trMsg($lang, 'نام فارسی قطعه معتبر نیست.', 'Farsça parça adı geçersiz.', 'name_fa must be at least 2 characters.');
        } else {
            $updates['name_fa'] = [$val, PDO::PARAM_STR];
        }
    }

    if (array_key_exists('name_tr', $input)) {
        $val = normalizeTextInput($input['name_tr'], 220);
        if ($val === '' || (function_exists('mb_strlen') ? mb_strlen($val, 'UTF-8') : strlen($val)) < 2) {
            $fieldErrors['name_tr'] = trMsg($lang, 'نام ترکی قطعه معتبر نیست.', 'Türkçe parça adı geçersiz.', 'name_tr must be at least 2 characters.');
        } else {
            $updates['name_tr'] = [$val, PDO::PARAM_STR];
        }
    }

    if (array_key_exists('name_en', $input)) {
        $val = normalizeTextInput($input['name_en'], 220);
        if ($val === '' || strlen($val) < 2) {
            $fieldErrors['name_en'] = trMsg($lang, 'نام انگلیسی قطعه معتبر نیست.', 'İngilizce parça adı geçersiz.', 'name_en must be at least 2 characters.');
        } else {
            $updates['name_en'] = [$val, PDO::PARAM_STR];
        }
    }

    if (array_key_exists('oem_code', $input) || array_key_exists('oemCode', $input)) {
        $oemCode = normalizeOemCodeInput($input['oem_code'] ?? ($input['oemCode'] ?? ''));
        if ($oemCode === '' || !preg_match('/^[A-Z0-9][A-Z0-9\-_\/]{2,63}$/', $oemCode)) {
            $fieldErrors['oem_code'] = trMsg($lang, 'کد فنی (OEM) معتبر نیست.', 'OEM parça kodu geçersiz.', 'oem_code must be 3–64 alphanumeric/hyphen characters.');
        } else {
            $updates['oem_code'] = [$oemCode, PDO::PARAM_STR];
        }
    }

    $parsedModelsList = null;
    if (array_key_exists('renault_model', $input) || array_key_exists('compatible_models', $input)) {
        $modelsRes = parseAdminRenaultModels($input['renault_model'] ?? ($input['compatible_models'] ?? ''), $lang);
        if (!$modelsRes['ok']) {
            $fieldErrors['renault_model'] = (string) $modelsRes['error'];
        } else {
            $updates['renault_model'] = [$modelsRes['csv'], PDO::PARAM_STR];
            $parsedModelsList = $modelsRes['models'];
        }
    }

    if (array_key_exists('vehicle_id', $input) || $parsedModelsList !== null) {
        $explicitVehicleId = parsePositiveIntId($input['vehicle_id'] ?? null);
        $modelsForLookup = $parsedModelsList ?? splitCsvColumn((string) $existing['renault_model']);
        $resolvedVehicleId = resolveVehicleFk($pdo, $explicitVehicleId, $modelsForLookup);
        if ($resolvedVehicleId === null) {
            $updates['vehicle_id'] = [null, PDO::PARAM_NULL];
        } else {
            $updates['vehicle_id'] = [$resolvedVehicleId, PDO::PARAM_INT];
        }
    }

    if (array_key_exists('category_id', $input) || array_key_exists('category', $input)) {
        $catIdInput = parsePositiveIntId($input['category_id'] ?? null);
        $catSlugInput = array_key_exists('category', $input)
            ? normalizePartCategoryFilter(normalizeTextInput($input['category'], 120))
            : null;
        $resolvedCategory = resolveCategoryFk($pdo, $catIdInput, is_string($catSlugInput) ? $catSlugInput : null);
        if ($resolvedCategory === null) {
            $fieldErrors['category'] = trMsg($lang, 'دسته‌بندی قطعه معتبر نیست.', 'Geçersiz parça kategorisi.', 'Invalid spare part category.');
        } else {
            $updates['category_id'] = [$resolvedCategory['id'], PDO::PARAM_INT];
            $updates['category'] = [$resolvedCategory['slug'], PDO::PARAM_STR];
        }
    }

    if (array_key_exists('price', $input) || array_key_exists('price_usd', $input)) {
        $price = parseNonNegativeDecimal($input['price'] ?? ($input['price_usd'] ?? null));
        if ($price === null) {
            $fieldErrors['price'] = trMsg($lang, 'قیمت قطعه باید عدد غیرمنفی باشد.', 'Fiyat negatif olmayan geçerli bir sayı olmalıdır.', 'price must be a non-negative decimal.');
        } else {
            $updates['price'] = [number_format($price, 2, '.', ''), PDO::PARAM_STR];
        }
    }

    if (array_key_exists('price_toman', $input)) {
        if ($input['price_toman'] === null || $input['price_toman'] === '') {
            $updates['price_toman'] = [null, PDO::PARAM_NULL];
        } else {
            $priceToman = parseNonNegativeInt($input['price_toman'], 999999999999);
            if ($priceToman === null) {
                $fieldErrors['price_toman'] = trMsg($lang, 'قیمت تومان نامعتبر است.', 'Toman fiyatı geçersiz.', 'price_toman must be a non-negative integer.');
            } else {
                $updates['price_toman'] = [$priceToman, PDO::PARAM_INT];
            }
        }
    }

    if (array_key_exists('price_try', $input)) {
        if ($input['price_try'] === null || $input['price_try'] === '') {
            $updates['price_try'] = [null, PDO::PARAM_NULL];
        } else {
            $priceTry = parseNonNegativeDecimal($input['price_try']);
            if ($priceTry === null) {
                $fieldErrors['price_try'] = trMsg($lang, 'قیمت لیر ترکیه نامعتبر است.', 'TL fiyatı geçersiz.', 'price_try must be a non-negative decimal.');
            } else {
                $updates['price_try'] = [number_format($priceTry, 2, '.', ''), PDO::PARAM_STR];
            }
        }
    }

    if (array_key_exists('stock_qty', $input) || array_key_exists('stock', $input) || array_key_exists('stock_count', $input)) {
        $stockQty = parseNonNegativeInt($input['stock_qty'] ?? ($input['stock'] ?? ($input['stock_count'] ?? null)), 1000000);
        if ($stockQty === null) {
            $fieldErrors['stock_qty'] = trMsg($lang, 'موجودی انبار باید عدد صحیح غیرمنفی باشد.', 'Stok adedi negatif olmayan tam sayı olmalıdır.', 'stock_qty must be a non-negative integer.');
        } else {
            $updates['stock_qty'] = [$stockQty, PDO::PARAM_INT];
        }
    }

    if (array_key_exists('description_fa', $input) || array_key_exists('desc_fa', $input)) {
        $updates['description_fa'] = [normalizeTextInput($input['description_fa'] ?? ($input['desc_fa'] ?? ''), 2000), PDO::PARAM_STR];
    }
    if (array_key_exists('description_tr', $input) || array_key_exists('desc_tr', $input)) {
        $updates['description_tr'] = [normalizeTextInput($input['description_tr'] ?? ($input['desc_tr'] ?? ''), 2000), PDO::PARAM_STR];
    }
    if (array_key_exists('description_en', $input) || array_key_exists('desc_en', $input)) {
        $updates['description_en'] = [normalizeTextInput($input['description_en'] ?? ($input['desc_en'] ?? ''), 2000), PDO::PARAM_STR];
    }
    if (array_key_exists('origin_fa', $input)) {
        $updates['origin_fa'] = [normalizeTextInput($input['origin_fa'], 160), PDO::PARAM_STR];
    }
    if (array_key_exists('origin_tr', $input)) {
        $updates['origin_tr'] = [normalizeTextInput($input['origin_tr'], 160), PDO::PARAM_STR];
    }
    if (array_key_exists('origin_en', $input)) {
        $updates['origin_en'] = [normalizeTextInput($input['origin_en'], 160), PDO::PARAM_STR];
    }
    if (array_key_exists('cross_ref_codes', $input)) {
        $updates['cross_ref_codes'] = [normalizeCsvStringInput($input['cross_ref_codes']), PDO::PARAM_STR];
    }
    if (array_key_exists('engine_codes', $input)) {
        $updates['engine_codes'] = [normalizeCsvStringInput($input['engine_codes']), PDO::PARAM_STR];
    }
    if (array_key_exists('specs', $input) || array_key_exists('specs_json', $input)) {
        $updates['specs_json'] = [normalizeSpecsJsonInput($input['specs'] ?? ($input['specs_json'] ?? [])), PDO::PARAM_STR];
    }

    $hasInlineUpload = (!empty($_FILES['file']) && (int) ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE)
        || (!empty($_FILES['image']) && (int) ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE)
        || (isset($input['image_data_url']) && is_string($input['image_data_url']) && trim($input['image_data_url']) !== '')
        || (isset($input['data_url']) && is_string($input['data_url']) && trim($input['data_url']) !== '');
    $autoGenerateImage = filter_var($input['auto_generate_image'] ?? false, FILTER_VALIDATE_BOOL);

    if (!$hasInlineUpload && !$autoGenerateImage && (array_key_exists('image_path', $input) || array_key_exists('image_webp', $input) || array_key_exists('image_url', $input))) {
        $img = sanitizeWebpImagePath($input['image_path'] ?? ($input['image_webp'] ?? ($input['image_url'] ?? null)));
        if ($img === false) {
            $fieldErrors['image_path'] = trMsg(
                $lang,
                'مسیر تصویر باید یک فایل WebP معتبر باشد.',
                'Görsel yolu geçerli bir WebP dosyası olmalıdır.',
                'image_path must be a safe relative or HTTPS .webp path.'
            );
        } elseif ($img === null) {
            $updates['image_path'] = [null, PDO::PARAM_NULL];
        } else {
            $updates['image_path'] = [$img, PDO::PARAM_STR];
        }
    }

    if (array_key_exists('svg_diagram_type', $input)) {
        $diagram = strtolower(normalizeTextInput($input['svg_diagram_type'], 32));
        if (in_array($diagram, RENOARMAN_ALLOWED_DIAGRAMS, true)) {
            $updates['svg_diagram_type'] = [$diagram, PDO::PARAM_STR];
        }
    }
    if (array_key_exists('featured_priority', $input)) {
        $prio = parseNonNegativeInt($input['featured_priority'], 65000);
        if ($prio !== null) {
            $updates['featured_priority'] = [$prio, PDO::PARAM_INT];
        }
    }
    if (array_key_exists('is_featured', $input)) {
        $isFeat = filter_var($input['is_featured'], FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);
        if ($isFeat === null) {
            $fieldErrors['is_featured'] = trMsg($lang, 'وضعیت ویژه بودن نامعتبر است.', 'Öne çıkarma durumu geçersiz.', 'is_featured must be a boolean.');
        } else {
            $updates['is_featured'] = [$isFeat ? 1 : 0, PDO::PARAM_INT];
        }
    }
    if (array_key_exists('is_active', $input)) {
        $isActive = filter_var($input['is_active'], FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);
        if ($isActive === null) {
            $fieldErrors['is_active'] = trMsg($lang, 'وضعیت فعال‌بودن نامعتبر است.', 'Aktiflik durumu geçersiz.', 'is_active must be a boolean.');
        } else {
            $updates['is_active'] = [$isActive ? 1 : 0, PDO::PARAM_INT];
        }
    }
    if (array_key_exists('is_call_for_price', $input) || array_key_exists('call_for_price', $input)) {
        $rawCfp = array_key_exists('is_call_for_price', $input) ? $input['is_call_for_price'] : $input['call_for_price'];
        $cfp = filter_var($rawCfp, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);
        if ($cfp === null) {
            $fieldErrors['is_call_for_price'] = trMsg($lang, 'وضعیت استعلام لحظه‌ای نامعتبر است.', 'Fiyat sor durumu geçersiz.', 'is_call_for_price must be a boolean.');
        } else {
            $updates['is_call_for_price'] = [$cfp ? 1 : 0, PDO::PARAM_INT];
        }
    }

    if (!empty($fieldErrors)) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'fieldErrors' => $fieldErrors,
            'error' => (string) reset($fieldErrors),
        ], 422);
    }

    // Check duplicate OEM conflict BEFORE writing any new media file to disk
    if (isset($updates['oem_code']) && $updates['oem_code'][0] !== (string) $existing['oem_code']) {
        $dupStmt = $pdo->prepare('SELECT id FROM parts WHERE oem_code = :oem_code AND id <> :self_id LIMIT 1');
        $dupStmt->bindValue(':oem_code', (string) $updates['oem_code'][0], PDO::PARAM_STR);
        $dupStmt->bindValue(':self_id', $partId, PDO::PARAM_INT);
        $dupStmt->execute();
        if ($dupStmt->fetch()) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'fieldErrors' => [
                    'oem_code' => trMsg(
                        $lang,
                        'این کد فنی (OEM) به قطعه دیگری اختصاص دارد.',
                        'Bu OEM parça kodu başka bir ürüne ait.',
                        'This OEM code is already assigned to another part.'
                    ),
                ],
                'error' => trMsg(
                    $lang,
                    'این کد فنی (OEM) به قطعه دیگری اختصاص دارد.',
                    'Bu OEM parça kodu başka bir ürüne ait.',
                    'This OEM code is already assigned to another part.'
                ),
            ], 409);
        }
    }

    // Handle inline JPEG/PNG/WebP upload conversion or auto dark-studio WebP generation
    if ($hasInlineUpload || $autoGenerateImage) {
        $genTitle = isset($updates['name_en']) ? (string) $updates['name_en'][0] : (string) $existing['name_en'];
        $genCat = isset($updates['category']) ? (string) $updates['category'][0] : (string) $existing['category'];
        $genOem = isset($updates['oem_code']) ? (string) $updates['oem_code'][0] : (string) $existing['oem_code'];
        $mediaRes = resolveAdminItemWebpAsset(
            'part',
            $input,
            !empty($existing['image_path']) ? (string) $existing['image_path'] : null,
            (string) $existing['slug'],
            $genTitle,
            $genCat . ' ' . $genOem,
            false
        );
        if (!$mediaRes['ok']) {
            $pdo->rollBack();
            sendJson([
                'ok' => false,
                'success' => false,
                'fieldErrors' => ['image_path' => (string) ($mediaRes['error'] ?? 'Image processing failed.')],
                'error' => trMsg(
                    $lang,
                    'پردازش تصویر قطعه ناموفق بود.',
                    'Parça görseli işlenemedi.',
                    (string) ($mediaRes['error'] ?? 'Failed to process part WebP image.')
                ),
            ], 422);
        }
        if ($mediaRes['image_path'] !== null) {
            $updates['image_path'] = [$mediaRes['image_path'], PDO::PARAM_STR];
        }
        $newlyCreatedWebpPath = $mediaRes['newly_created_file'];
    }

    if (empty($updates)) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'حداقل یک فیلد معتبر برای ویرایش ارسال کنید.',
                'Güncelleme için en az bir geçerli alan gönderiniz.',
                'Provide at least one valid field to update.'
            ),
        ], 400);
    }

    $setClauses = [];
    foreach (array_keys($updates) as $col) {
        $setClauses[] = "{$col} = :upd_{$col}";
    }

    $updateSql = 'UPDATE parts SET ' . implode(', ', $setClauses) . ' WHERE id = :target_id';
    $updateStmt = $pdo->prepare($updateSql);
    foreach ($updates as $col => [$val, $paramType]) {
        $updateStmt->bindValue(':upd_' . $col, $val, $paramType);
    }
    $updateStmt->bindValue(':target_id', $partId, PDO::PARAM_INT);
    $updateStmt->execute();

    $reloadStmt = $pdo->prepare(
        'SELECT id, vehicle_id, category_id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                name_fa, name_tr, name_en, description_fa, description_tr, description_en,
                origin_fa, origin_tr, origin_en, specs_json,
                price, price_toman, price_try, is_call_for_price, stock_qty, featured_priority, image_path,
                svg_diagram_type, is_featured, is_active, created_at, updated_at
         FROM parts
         WHERE id = :id
         LIMIT 1'
    );
    $reloadStmt->bindValue(':id', $partId, PDO::PARAM_INT);
    $reloadStmt->execute();
    $updatedRow = $reloadStmt->fetch();

    if ($updatedRow && (isset($updates['price']) || isset($updates['price_toman']) || isset($updates['price_try']) || isset($updates['is_call_for_price']))) {
        $oldP = (float) ($existing['price'] ?? 0);
        $newP = (float) ($updatedRow['price'] ?? $oldP);
        $oldPt = isset($existing['price_toman']) && $existing['price_toman'] !== null ? (int) $existing['price_toman'] : null;
        $newPt = isset($updatedRow['price_toman']) && $updatedRow['price_toman'] !== null ? (int) $updatedRow['price_toman'] : null;
        $oldPtry = isset($existing['price_try']) && $existing['price_try'] !== null ? (float) $existing['price_try'] : null;
        $newPtry = isset($updatedRow['price_try']) && $updatedRow['price_try'] !== null ? (float) $updatedRow['price_try'] : null;
        $oldCfp = (int) ($existing['is_call_for_price'] ?? 0) === 1;
        $newCfp = (int) ($updatedRow['is_call_for_price'] ?? 0) === 1;
        if ($oldP !== $newP || $oldPt !== $newPt || $oldPtry !== $newPtry || $oldCfp !== $newCfp) {
            recordPartPriceHistory(
                $pdo,
                $partId,
                $oldP,
                $newP,
                $oldPt,
                $newPt,
                (string) ($admin['email'] ?? 'admin@renoarman.com'),
                'admin_part_update',
                $oldPtry,
                $newPtry,
                (string) ($updatedRow['oem_code'] ?? $existing['oem_code'] ?? ''),
                $oldCfp,
                $newCfp,
                'TRI'
            );
        }
    }

    $pdo->commit();
    // Transaction succeeded — retain newly created WebP file.
    $newlyCreatedWebpPath = null;

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'part_update',
        'part',
        (string) $partId,
        sprintf('Updated part #%d fields: %s', $partId, implode(', ', array_keys($updates)))
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'message' => trMsg(
            $lang,
            'تغییرات قطعه با موفقیت ذخیره شد.',
            'Parça bilgileri başarıyla güncellendi.',
            'Spare part updated successfully.'
        ),
        'part' => $updatedRow ? formatAdminPartRow($updatedRow) : formatAdminPartRow($existing),
    ], 200);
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
                'کد فنی (OEM) تکراری است یا کلید خارجی نامعتبر است.',
                'OEM parça kodu çakışıyor veya ilişkili kayıt geçersiz.',
                'Duplicate OEM code or foreign key constraint conflict.'
            ),
        ], 409);
    }
    error_log('[RENOARMAN api/admin/parts/update.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ویرایش قطعه.',
            'Parça güncellenirken sunucu hatası oluştu.',
            'Server error while updating spare part.'
        ),
    ], 500);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($newlyCreatedWebpPath !== null) {
        cleanupManagedWebpFile($newlyCreatedWebpPath);
    }
    error_log('[RENOARMAN api/admin/parts/update.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در ویرایش قطعه.',
            'Parça güncellenirken sunucu hatası oluştu.',
            'Server error while updating spare part.'
        ),
    ], 500);
}
