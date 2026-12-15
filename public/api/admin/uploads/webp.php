<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Safe WebP Image Upload Endpoint
 * Route: POST /api/admin/uploads/webp.php
 *
 * Accepts either multipart/form-data (`file` or `image`) or JSON base64 (`data_url`),
 * enforces strict admin auth, <= 2MB size limit, exact RIFF....WEBP magic bytes,
 * randomized filename, and strict directory confinement inside /assets/renault/uploads/.
 */

require_once __DIR__ . '/../../db.php';

$lang = getActiveLang($_POST ?: $_GET);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);

    $maxBytes = 2 * 1024 * 1024; // 2 MB
    $binary = null;
    $prefix = 'img';

    if (!empty($_FILES)) {
        $file = $_FILES['file'] ?? ($_FILES['image'] ?? null);
        if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'آپلود فایل تصویر ناموفق بود.', 'Görsel yükleme başarısız.', 'Image upload failed.'),
            ], 400);
        }
        $size = (int) ($file['size'] ?? 0);
        if ($size <= 12 || $size > $maxBytes) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'حجم تصویر WebP باید حداکثر ۲ مگابایت باشد.', 'WebP görsel boyutu en fazla 2 MB olmalıdır.', 'WebP image must be 2 MB or smaller.'),
            ], 422);
        }
        $tmpName = (string) ($file['tmp_name'] ?? '');
        if ($tmpName === '' || !is_uploaded_file($tmpName)) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'فایل آپلودشده معتبر نیست.', 'Geçersiz yüklenen dosya.', 'Invalid uploaded file.'),
            ], 400);
        }
        $binary = @file_get_contents($tmpName);
        $rawKind = strtolower(normalizeTextInput($_POST['kind'] ?? 'img', 24));
        if (in_array($rawKind, ['part', 'category', 'receipt'], true)) {
            $prefix = $rawKind;
        }
    } else {
        $input = readRequestPayload();
        $lang = getActiveLang($input);
        $dataUrl = is_string($input['data_url'] ?? null) ? trim($input['data_url']) : '';
        if (!preg_match('/^data:image\/webp;base64,([A-Za-z0-9+\/=]+)$/', $dataUrl, $matches)) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'فقط فرمت تصویر بهینه WebP مجاز است.', 'Yalnızca optimize WebP görsel formatı kabul edilir.', 'Only WebP images are accepted.'),
            ], 422);
        }
        $decoded = base64_decode($matches[1], true);
        if (!is_string($decoded) || strlen($decoded) <= 12 || strlen($decoded) > $maxBytes) {
            sendJson([
                'ok' => false,
                'success' => false,
                'error' => trMsg($lang, 'حجم یا محتوای تصویر WebP نامعتبر است (حداکثر ۲ مگابایت).', 'WebP görsel içeriği veya boyutu geçersiz (maks. 2 MB).', 'Invalid WebP payload or size exceeds 2 MB.'),
            ], 422);
        }
        $binary = $decoded;
        $rawKind = strtolower(normalizeTextInput($input['kind'] ?? 'img', 24));
        if (in_array($rawKind, ['part', 'category', 'receipt'], true)) {
            $prefix = $rawKind;
        }
    }

    // Strict WebP magic-byte verification: "RIFF" + 4-byte size + "WEBP"
    if (!is_string($binary) || strlen($binary) < 16 || substr($binary, 0, 4) !== 'RIFF' || substr($binary, 8, 4) !== 'WEBP') {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg($lang, 'ساختار فایل انتخابی WebP معتبر نیست.', 'Seçilen dosya geçerli bir WebP görseli değil.', 'File failed WebP magic-byte verification.'),
        ], 422);
    }

    $publicRoot = realpath(dirname(__DIR__, 2));
    if ($publicRoot === false) {
        throw new RuntimeException('Unable to resolve public web root.');
    }

    $uploadDir = $publicRoot . '/assets/renault/uploads';
    if (!is_dir($uploadDir) && !@mkdir($uploadDir, 0755, true)) {
        throw new RuntimeException('Unable to create uploads directory.');
    }

    $realUploadDir = realpath($uploadDir);
    if ($realUploadDir === false || !str_starts_with($realUploadDir, $publicRoot)) {
        throw new RuntimeException('Upload directory path confinement check failed.');
    }

    $filename = sprintf('%s_%s_%s.webp', $prefix, gmdate('YmdHis'), bin2hex(random_bytes(6)));
    $targetPath = $realUploadDir . '/' . $filename;

    if (@file_put_contents($targetPath, $binary, LOCK_EX) === false) {
        throw new RuntimeException('Failed to write uploaded WebP file.');
    }
    @chmod($targetPath, 0644);

    $relativeUrl = '/assets/renault/uploads/' . $filename;
    recordAdminLog(
        $pdo,
        (string) ($admin['email'] ?? 'admin@renoarman.com'),
        'webp_upload',
        $prefix,
        $filename,
        sprintf('Uploaded WebP asset %s (%d bytes)', $relativeUrl, strlen($binary))
    );

    sendJson([
        'ok' => true,
        'success' => true,
        'url' => $relativeUrl,
        'image_webp' => $relativeUrl,
        'bytes' => strlen($binary),
    ], 201);
} catch (Throwable $e) {
    error_log('[RENOARMAN api/admin/uploads/webp.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'خطای سرور در ذخیره تصویر WebP.', 'WebP görsel kaydedilirken sunucu hatası.', 'Server error while saving WebP image.'),
    ], 500);
}
