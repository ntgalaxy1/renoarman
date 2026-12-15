<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Update Spare Part Endpoint
 * Route: POST or PUT /api/admin/parts/update.php
 *
 * Requires a valid positive integer `id` (400 if invalid, 404 if not found),
 * validates every supplied field (names, OEM code, canonical Renault models,
 * category, non-negative price, integer stock_qty, safe WebP image, is_active),
 * commits automatically in MySQL, and returns the updated record.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/helpers.php';

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? ''));
$input = readRequestPayload();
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

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $pdo->beginTransaction();

    $existingStmt = $pdo->prepare(
        'SELECT id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                name_fa, name_tr, name_en, desc_fa, desc_tr, desc_en,
                origin_fa, origin_tr, origin_en, specs_json,
                price, price_toman, is_call_for_price, stock, featured_priority, image_webp,
                svg_diagram_type, is_active, created_at, updated_at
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

    if (array_key_exists('renault_model', $input) || array_key_exists('compatible_models', $input)) {
        $modelsRes = parseAdminRenaultModels($input['renault_model'] ?? ($input['compatible_models'] ?? ''), $lang);
        if (!$modelsRes['ok']) {
            $fieldErrors['renault_model'] = (string) $modelsRes['error'];
        } else {
            $updates['renault_model'] = [$modelsRes['csv'], PDO::PARAM_STR];
        }
    }

    if (array_key_exists('category', $input)) {
        $cat = normalizePartCategoryFilter(normalizeTextInput($input['category'], 64));
        if (!is_string($cat)) {
            $fieldErrors['category'] = trMsg($lang, 'دسته‌بندی قطعه معتبر نیست.', 'Geçersiz parça kategorisi.', 'Invalid spare part category.');
        } else {
            $updates['category'] = [$cat, PDO::PARAM_STR];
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

    if (array_key_exists('stock_qty', $input) || array_key_exists('stock', $input) || array_key_exists('stock_count', $input)) {
        $stockQty = parseNonNegativeInt($input['stock_qty'] ?? ($input['stock'] ?? ($input['stock_count'] ?? null)), 1000000);
        if ($stockQty === null) {
            $fieldErrors['stock_qty'] = trMsg($lang, 'موجودی انبار باید عدد صحیح غیرمنفی باشد.', 'Stok adedi negatif olmayan tam sayı olmalıdır.', 'stock_qty must be a non-negative integer.');
        } else {
            $updates['stock'] = [$stockQty, PDO::PARAM_INT];
        }
    }

    if (array_key_exists('desc_fa', $input)) {
        $updates['desc_fa'] = [normalizeTextInput($input['desc_fa'], 2000), PDO::PARAM_STR];
    }
    if (array_key_exists('desc_tr', $input)) {
        $updates['desc_tr'] = [normalizeTextInput($input['desc_tr'], 2000), PDO::PARAM_STR];
    }
    if (array_key_exists('desc_en', $input)) {
        $updates['desc_en'] = [normalizeTextInput($input['desc_en'], 2000), PDO::PARAM_STR];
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
    if (array_key_exists('image_webp', $input) || array_key_exists('image_url', $input)) {
        $img = sanitizeWebpImagePath($input['image_webp'] ?? ($input['image_url'] ?? null));
        if ($img === false) {
            $fieldErrors['image_webp'] = trMsg(
                $lang,
                'مسیر تصویر باید یک فایل WebP معتبر باشد.',
                'Görsel yolu geçerli bir WebP dosyası olmalıdır.',
                'image_webp must be a safe relative or HTTPS .webp path.'
            );
        } elseif ($img === null) {
            $updates['image_webp'] = [null, PDO::PARAM_NULL];
        } else {
            $updates['image_webp'] = [$img, PDO::PARAM_STR];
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

    // Check duplicate OEM conflict against other parts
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

    // Build strictly allowlisted SET clause using static column keys from $updates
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
        'SELECT id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                name_fa, name_tr, name_en, desc_fa, desc_tr, desc_en,
                origin_fa, origin_tr, origin_en, specs_json,
                price, price_toman, is_call_for_price, stock, featured_priority, image_webp,
                svg_diagram_type, is_active, created_at, updated_at
         FROM parts
         WHERE id = :id
         LIMIT 1'
    );
    $reloadStmt->bindValue(':id', $partId, PDO::PARAM_INT);
    $reloadStmt->execute();
    $updatedRow = $reloadStmt->fetch();

    $pdo->commit();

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
    if ($e->getCode() === '23000') {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'کد فنی (OEM) تکراری است.',
                'OEM parça kodu başka bir ürünle çakışıyor.',
                'Duplicate OEM code conflict.'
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
