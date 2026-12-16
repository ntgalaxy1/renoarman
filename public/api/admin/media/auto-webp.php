<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Automatic WebP Media & Upload Endpoint
 * Route: POST /api/admin/media/auto-webp.php
 *
 * Protected by requireAdminUser($pdo, $lang).
 * Handles both:
 *   A) Admin image uploads (JPEG, PNG, or WebP via multipart/form-data OR JSON `data_url`):
 *      validates magic bytes & size (<= 5 MB), converts/compresses to an optimized `.webp`
 *      saved under `/uploads/webp/{vehicles|categories|parts}/`.
 *   B) Automatic Dark-Studio WebP Visual generation (`mode: "generate"` or no file provided):
 *      generates a clean, watermark-free, matte-black (#0D0D0D) + metallic-gold (#F7C300)
 *      studio `.webp` under `/uploads/webp/{vehicles|categories|parts}/`.
 */

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/webp_storage.php';

$isMultipart = !empty($_FILES) || str_contains(strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? '')), 'multipart/form-data');
$input = $isMultipart ? $_POST : readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

$kind = normalizeWebpMediaKind(normalizeTextInput($input['kind'] ?? ($input['entity_type'] ?? 'part'), 24));
$slug = sanitizeWebpFilenameSlug(
    normalizeTextInput($input['slug'] ?? ($input['oem_code'] ?? ($input['label'] ?? $kind)), 100),
    $kind
);
$label = normalizeTextInput($input['label'] ?? ($input['name_en'] ?? ($input['name_fa'] ?? $slug)), 160);
$subtitle = normalizeTextInput($input['subtitle'] ?? ($input['year_range'] ?? ''), 120);
$mode = strtolower(normalizeTextInput($input['mode'] ?? '', 24));

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    // 1. Check multipart file upload (`file` or `image`)
    $uploadedFile = null;
    if (isset($_FILES['file']) && is_array($_FILES['file']) && (int) ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $uploadedFile = $_FILES['file'];
    } elseif (isset($_FILES['image']) && is_array($_FILES['image']) && (int) ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $uploadedFile = $_FILES['image'];
    }

    if ($uploadedFile !== null) {
        if ((int) ($uploadedFile['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK || empty($uploadedFile['tmp_name'])) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'خطا در دریافت فایل تصویری. لطفاً دوباره تلاش کنید.',
                    'Görsel dosyası alınamadı. Lütfen tekrar deneyin.',
                    'Image upload failed. Please try again.'
                ),
            ], 422);
        }

        $binary = @file_get_contents((string) $uploadedFile['tmp_name']);
        if ($binary === false) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'خواندن فایل آپلودشده ناموفق بود.', 'Yüklenen dosya okunamadı.', 'Could not read uploaded file.'),
            ], 422);
        }

        $converted = convertBinaryImageToWebp($binary, $kind, $slug);
        if (!$converted['ok']) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'فایل باید تصویر معتبر JPEG، PNG یا WebP (حداکثر ۵ مگابایت) باشد.',
                    'Dosya geçerli bir JPEG, PNG veya WebP görseli olmalıdır (maks. 5 MB).',
                    (string) ($converted['error'] ?? 'Invalid image upload.')
                ),
            ], 422);
        }

        $savedPath = (string) $converted['path'];
        recordAdminLog(
            $pdo,
            (string) ($admin['email'] ?? 'admin@renoarman.com'),
            'media_upload_webp',
            $kind,
            $slug,
            sprintf('Uploaded %s and stored optimized WebP: %s', (string) ($converted['format_in'] ?? 'image'), $savedPath)
        );

        sendJson([
            'ok' => true,
            'success' => true,
            'mode' => 'uploaded_converted',
            'kind' => $kind,
            'folder' => (string) ($converted['folder'] ?? '/uploads/webp/' . resolveWebpStorageSubdir($kind)),
            'url' => $savedPath,
            'image_path' => $savedPath,
            'image_webp' => $savedPath,
            'format_in' => (string) ($converted['format_in'] ?? 'webp'),
            'converted' => !empty($converted['converted']),
            'bytes' => (int) ($converted['bytes'] ?? 0),
            'message' => trMsg(
                $lang,
                'تصویر با موفقیت به فرمت سبک WebP تبدیل و ذخیره شد.',
                'Görsel hafif WebP formatına dönüştürülerek kaydedildi.',
                'Image converted and saved as lightweight WebP.'
            ),
        ], 201);
    }

    // 2. Check JSON base64 data URL (`data_url` or `image_data_url`)
    $rawDataUrl = $input['data_url'] ?? ($input['image_data_url'] ?? null);
    if (is_string($rawDataUrl) && trim($rawDataUrl) !== '' && $mode !== 'generate') {
        $decoded = decodeImageDataUrl($rawDataUrl);
        if (!$decoded['ok']) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg(
                    $lang,
                    'فرمت تصویر نامعتبر است. فقط JPEG، PNG یا WebP مجاز است.',
                    'Geçersiz görsel formatı. Yalnızca JPEG, PNG veya WebP desteklenir.',
                    (string) ($decoded['error'] ?? 'Invalid image data URL.')
                ),
            ], 422);
        }

        $converted = convertBinaryImageToWebp((string) $decoded['binary'], $kind, $slug);
        if (!$converted['ok']) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => (string) ($converted['error'] ?? 'Failed to convert image to WebP.'),
            ], 422);
        }

        $savedPath = (string) $converted['path'];
        recordAdminLog(
            $pdo,
            (string) ($admin['email'] ?? 'admin@renoarman.com'),
            'media_upload_webp',
            $kind,
            $slug,
            sprintf('Converted base64 %s to WebP: %s', (string) ($converted['format_in'] ?? 'image'), $savedPath)
        );

        sendJson([
            'ok' => true,
            'success' => true,
            'mode' => 'uploaded_converted',
            'kind' => $kind,
            'folder' => (string) ($converted['folder'] ?? '/uploads/webp/' . resolveWebpStorageSubdir($kind)),
            'url' => $savedPath,
            'image_path' => $savedPath,
            'image_webp' => $savedPath,
            'format_in' => (string) ($converted['format_in'] ?? 'webp'),
            'converted' => !empty($converted['converted']),
            'bytes' => (int) ($converted['bytes'] ?? 0),
            'message' => trMsg(
                $lang,
                'تصویر با موفقیت به فرمت سبک WebP تبدیل و ذخیره شد.',
                'Görsel hafif WebP formatına dönüştürülerek kaydedildi.',
                'Image converted and saved as lightweight WebP.'
            ),
        ], 201);
    }

    // 3. Automatic Dark-Studio Matching WebP Visual generation
    $generated = generateDarkStudioWebpDetailed($kind, $slug, $label, $subtitle);
    $savedPath = (string) $generated['path'];

    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'media_auto_webp_generate',
        $kind,
        $slug,
        sprintf('Generated dark-studio WebP (%s): %s', (string) $generated['archetype'], $savedPath)
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'mode' => 'generated',
        'kind' => $kind,
        'archetype' => (string) $generated['archetype'],
        'folder' => (string) $generated['folder'],
        'url' => $savedPath,
        'image_path' => $savedPath,
        'image_webp' => $savedPath,
        'bytes' => (int) $generated['bytes'],
        'message' => trMsg(
            $lang,
            'تصویر استودیویی WebP هماهنگ با فروشگاه با موفقیت تولید و ذخیره شد.',
            'Mağaza temasına uyumlu koyu stüdyo WebP görseli oluşturuldu ve kaydedildi.',
            'Matching dark-studio WebP visual generated and saved.'
        ),
    ], 201);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/admin/media/auto-webp.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در پردازش یا تولید تصویر WebP.',
            'WebP görseli işlenirken veya oluşturulurken sunucu hatası.',
            'Server error while generating or converting WebP visual.'
        ),
    ], 500);
}
