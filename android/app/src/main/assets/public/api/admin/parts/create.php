<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Create Spare Part Endpoint
 * Route: POST /api/admin/parts/create.php
 *
 * Validates admin authorization, required trilingual part fields, OEM code,
 * canonical Renault model(s), category, non-negative price & integer stock_qty,
 * optional localized descriptions, and safe WebP image path; persists to MySQL
 * inside a PDO transaction and returns HTTP 201 with the created record.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/helpers.php';

$input = readRequestPayload();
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

    // Prevent duplicate OEM codes cleanly before insert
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

    $insertStmt = $pdo->prepare(
        'INSERT INTO parts (
            slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
            name_fa, name_tr, name_en, desc_fa, desc_tr, desc_en,
            origin_fa, origin_tr, origin_en, specs_json,
            price, price_toman, is_call_for_price, stock, featured_priority, image_webp, svg_diagram_type, is_active
         ) VALUES (
            :slug, :oem_code, :cross_ref_codes, :category, :renault_model, :engine_codes,
            :name_fa, :name_tr, :name_en, :desc_fa, :desc_tr, :desc_en,
            :origin_fa, :origin_tr, :origin_en, :specs_json,
            :price, :price_toman, :is_call_for_price, :stock, :featured_priority, :image_webp, :svg_diagram_type, :is_active
         )'
    );

    $insertStmt->bindValue(':slug', $slug, PDO::PARAM_STR);
    $insertStmt->bindValue(':oem_code', $data['oem_code'], PDO::PARAM_STR);
    $insertStmt->bindValue(':cross_ref_codes', $data['cross_ref_codes'], PDO::PARAM_STR);
    $insertStmt->bindValue(':category', $data['category'], PDO::PARAM_STR);
    $insertStmt->bindValue(':renault_model', $data['renault_model'], PDO::PARAM_STR);
    $insertStmt->bindValue(':engine_codes', $data['engine_codes'], PDO::PARAM_STR);
    $insertStmt->bindValue(':name_fa', $data['name_fa'], PDO::PARAM_STR);
    $insertStmt->bindValue(':name_tr', $data['name_tr'], PDO::PARAM_STR);
    $insertStmt->bindValue(':name_en', $data['name_en'], PDO::PARAM_STR);
    $insertStmt->bindValue(':desc_fa', $data['desc_fa'], PDO::PARAM_STR);
    $insertStmt->bindValue(':desc_tr', $data['desc_tr'], PDO::PARAM_STR);
    $insertStmt->bindValue(':desc_en', $data['desc_en'], PDO::PARAM_STR);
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
    $insertStmt->bindValue(':is_call_for_price', (int) ($data['is_call_for_price'] ?? 0), PDO::PARAM_INT);
    $insertStmt->bindValue(':stock', (int) $data['stock'], PDO::PARAM_INT);
    $insertStmt->bindValue(':featured_priority', (int) $data['featured_priority'], PDO::PARAM_INT);
    if ($data['image_webp'] === null) {
        $insertStmt->bindValue(':image_webp', null, PDO::PARAM_NULL);
    } else {
        $insertStmt->bindValue(':image_webp', $data['image_webp'], PDO::PARAM_STR);
    }
    $insertStmt->bindValue(':svg_diagram_type', $data['svg_diagram_type'], PDO::PARAM_STR);
    $insertStmt->bindValue(':is_active', (int) $data['is_active'], PDO::PARAM_INT);
    $insertStmt->execute();

    $createdId = (int) $pdo->lastInsertId();

    $fetchStmt = $pdo->prepare(
        'SELECT id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
                name_fa, name_tr, name_en, desc_fa, desc_tr, desc_en,
                origin_fa, origin_tr, origin_en, specs_json,
                price, price_toman, is_call_for_price, stock, featured_priority, image_webp,
                svg_diagram_type, is_active, created_at, updated_at
         FROM parts
         WHERE id = :id
         LIMIT 1'
    );
    $fetchStmt->bindValue(':id', $createdId, PDO::PARAM_INT);
    $fetchStmt->execute();
    $createdRow = $fetchStmt->fetch();

    $pdo->commit();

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
    if ($e->getCode() === '23000') {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'کد فنی (OEM) یا شناسه قطعه تکراری است.',
                'OEM parça kodu veya ürün tanımlayıcısı zaten kullanılıyor.',
                'Duplicate OEM code or part identifier.'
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
