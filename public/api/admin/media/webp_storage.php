<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Structured WebP Media Storage, Upload Conversion &
 * Cohesive Dark-Studio Generator (PHP 8+ GD)
 *
 * Responsibilities:
 *   1. Enforce structured storage under:
 *      - /uploads/webp/vehicles/
 *      - /uploads/webp/categories/
 *      - /uploads/webp/parts/
 *   2. Validate JPEG, PNG, and WebP uploads via strict magic bytes & size limits,
 *      then convert and compress them cleanly into lightweight `.webp` files.
 *   3. Generate cohesive dark matte black (#0D0D0D) + metallic gold-yellow (#F7C300)
 *      studio `.webp` artwork tailored to `vehicle`, `category`, or `part` with
 *      zero watermarks, zero clutter, and zero extra overlaid text.
 *   4. Confine all filesystem writes and rollback deletions strictly inside
 *      `/uploads/webp/{vehicles|categories|parts}/` using realpath() checks.
 */

const RENOARMAN_MAX_RAW_UPLOAD_BYTES = 5242880; // 5 MB raw JPEG/PNG/WebP limit
const RENOARMAN_MAX_IMAGE_DIMENSION = 6000;
const RENOARMAN_MAX_IMAGE_PIXELS = 25000000;

/**
 * Normalize media entity kind to one of: vehicle | category | part.
 */
function normalizeWebpMediaKind(string $kind): string
{
    $k = strtolower(trim($kind));
    if (in_array($k, ['vehicle', 'vehicles', 'car', 'model'], true)) {
        return 'vehicle';
    }
    if (in_array($k, ['category', 'categories', 'section'], true)) {
        return 'category';
    }
    return 'part';
}

/**
 * Map normalized kind to structured storage subdirectory name.
 */
function resolveWebpStorageSubdir(string $kind): string
{
    $normalized = normalizeWebpMediaKind($kind);
    return match ($normalized) {
        'vehicle' => 'vehicles',
        'category' => 'categories',
        default => 'parts',
    };
}

/**
 * Sanitize a slug fragment for safe `.webp` filenames.
 */
function sanitizeWebpFilenameSlug(string $value, string $fallback = 'item'): string
{
    $clean = strtolower(trim($value));
    $clean = (string) preg_replace('/[^a-z0-9_-]+/', '-', $clean);
    $clean = trim($clean, '-_');
    if ($clean === '') {
        $clean = $fallback;
    }
    return substr($clean, 0, 56);
}

/**
 * Resolve and confine the writable `/uploads/webp/{subdir}` directory.
 *
 * @return array{publicRoot: string, managedRoot: string, dirPath: string, relativeBase: string, subdir: string}|null
 */
function resolveConfinedWebpDir(string $kind): ?array
{
    $subdir = resolveWebpStorageSubdir($kind);
    $publicRoot = realpath(dirname(__DIR__, 3));
    if ($publicRoot === false || !is_dir($publicRoot)) {
        return null;
    }

    $publicPrefix = rtrim($publicRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    $uploadsWebpRoot = $publicRoot . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'webp';
    $targetDir = $uploadsWebpRoot . DIRECTORY_SEPARATOR . $subdir;

    if (!is_dir($targetDir)) {
        if (!@mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
            return null;
        }
    }

    $realManagedRoot = realpath($uploadsWebpRoot);
    $realTargetDir = realpath($targetDir);
    if ($realManagedRoot === false || $realTargetDir === false) {
        return null;
    }

    if (!str_starts_with($realManagedRoot, $publicPrefix)) {
        return null;
    }

    $managedPrefix = rtrim($realManagedRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    if (!str_starts_with($realTargetDir, $managedPrefix)) {
        return null;
    }

    return [
        'publicRoot' => $publicRoot,
        'managedRoot' => $realManagedRoot,
        'dirPath' => $realTargetDir,
        'relativeBase' => '/uploads/webp/' . $subdir,
        'subdir' => $subdir,
    ];
}

/**
 * Check whether a relative path points to a managed `.webp` file inside `/uploads/webp/`.
 */
function isManagedWebpRelativePath(?string $relativePath): bool
{
    if (!is_string($relativePath) || $relativePath === '') {
        return false;
    }
    return (bool) preg_match(
        '/^\/uploads\/webp\/(vehicles|categories|parts)\/[a-z0-9][a-z0-9_-]{1,120}\.webp$/i',
        $relativePath
    );
}

/**
 * Safely delete a newly created `.webp` file strictly confined under `/uploads/webp/`.
 * Used for atomic rollback cleanup whenever a database INSERT/UPDATE fails.
 */
function cleanupManagedWebpFile(?string $relativePath): bool
{
    if (!isManagedWebpRelativePath($relativePath)) {
        return false;
    }

    $publicRoot = realpath(dirname(__DIR__, 3));
    if ($publicRoot === false) {
        return false;
    }

    $managedRoot = realpath($publicRoot . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'webp');
    if ($managedRoot === false) {
        return false;
    }

    $candidate = $publicRoot . str_replace('/', DIRECTORY_SEPARATOR, (string) $relativePath);
    $realTarget = realpath($candidate);
    if ($realTarget === false || !is_file($realTarget)) {
        return false;
    }

    $managedPrefix = rtrim($managedRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    if (!str_starts_with($realTarget, $managedPrefix)) {
        return false;
    }

    return @unlink($realTarget);
}

/**
 * Inspect strict binary magic bytes to verify JPEG, PNG, or WebP format.
 */
function detectImageFormatFromBytes(string $binary): ?string
{
    $len = strlen($binary);
    if ($len < 12) {
        return null;
    }
    if (substr($binary, 0, 4) === 'RIFF' && substr($binary, 8, 4) === 'WEBP') {
        return 'webp';
    }
    if (substr($binary, 0, 3) === "\xFF\xD8\xFF") {
        return 'jpeg';
    }
    if (substr($binary, 0, 8) === "\x89PNG\r\n\x1A\n") {
        return 'png';
    }
    return null;
}

/**
 * Decode a base64 `data:image/(webp|jpeg|jpg|png);base64,...` string safely.
 *
 * @return array{ok: bool, binary?: string, format?: string, error?: string}
 */
function decodeImageDataUrl(string $dataUrl): array
{
    $trimmed = trim($dataUrl);
    if (!preg_match('/^data:image\/(webp|jpeg|jpg|png);base64,([A-Za-z0-9+\/\r\n=]+)$/i', $trimmed, $m)) {
        return ['ok' => false, 'error' => 'Invalid image data URL. Only JPEG, PNG, and WebP are accepted.'];
    }

    $rawBase64 = preg_replace('/\s+/', '', $m[2]) ?? '';
    // Pre-check approximate decoded length to reject oversized payloads early
    if (strlen($rawBase64) > (int) ceil(RENOARMAN_MAX_RAW_UPLOAD_BYTES * 1.4)) {
        return ['ok' => false, 'error' => 'Image payload exceeds 5 MB maximum upload limit.'];
    }

    $binary = base64_decode($rawBase64, true);
    if ($binary === false || strlen($binary) < 32) {
        return ['ok' => false, 'error' => 'Corrupted or empty base64 image payload.'];
    }

    if (strlen($binary) > RENOARMAN_MAX_RAW_UPLOAD_BYTES) {
        return ['ok' => false, 'error' => 'Image file exceeds 5 MB maximum upload limit.'];
    }

    $format = detectImageFormatFromBytes($binary);
    if ($format === null) {
        return ['ok' => false, 'error' => 'File signature does not match a valid JPEG, PNG, or WebP image.'];
    }

    return ['ok' => true, 'binary' => $binary, 'format' => $format];
}

/**
 * Convert and optimize any validated JPEG, PNG, or WebP binary into a lightweight
 * `.webp` file stored inside `/uploads/webp/{vehicles|categories|parts}/`.
 *
 * @return array{ok: bool, path?: string, folder?: string, bytes?: int, format_in?: string, converted?: bool, generated_file?: bool, error?: string}
 */
function convertBinaryImageToWebp(string $binary, string $kind, string $slugHint = '', int $quality = 82): array
{
    $normalizedKind = normalizeWebpMediaKind($kind);
    $rawSize = strlen($binary);
    if ($rawSize < 32) {
        return ['ok' => false, 'error' => 'Image file is empty or too small.'];
    }
    if ($rawSize > RENOARMAN_MAX_RAW_UPLOAD_BYTES) {
        return ['ok' => false, 'error' => 'Image exceeds 5 MB maximum upload size.'];
    }

    $formatIn = detectImageFormatFromBytes($binary);
    if ($formatIn === null) {
        return ['ok' => false, 'error' => 'Unsupported image signature. Only JPEG, PNG, and WebP files are allowed.'];
    }

    $dirInfo = resolveConfinedWebpDir($normalizedKind);
    if ($dirInfo === null) {
        return ['ok' => false, 'error' => 'Storage directory /uploads/webp/ is not writable.'];
    }

    $safeSlug = sanitizeWebpFilenameSlug($slugHint !== '' ? $slugHint : $normalizedKind, $normalizedKind);
    $uniqueSuffix = bin2hex(random_bytes(5));
    $filename = $normalizedKind . '_' . $safeSlug . '_' . $uniqueSuffix . '.webp';
    $targetPath = $dirInfo['dirPath'] . DIRECTORY_SEPARATOR . $filename;
    $relativePath = $dirInfo['relativeBase'] . '/' . $filename;

    $gdReady = extension_loaded('gd')
        && function_exists('imagecreatefromstring')
        && function_exists('imagewebp');

    if ($gdReady) {
        $sizeInfo = @getimagesizefromstring($binary);
        if ($sizeInfo === false || empty($sizeInfo[0]) || empty($sizeInfo[1])) {
            return ['ok' => false, 'error' => 'Unable to read image dimensions. File may be corrupted.'];
        }

        $srcW = (int) $sizeInfo[0];
        $srcH = (int) $sizeInfo[1];
        if (
            $srcW <= 0 || $srcH <= 0
            || $srcW > RENOARMAN_MAX_IMAGE_DIMENSION
            || $srcH > RENOARMAN_MAX_IMAGE_DIMENSION
            || ($srcW * $srcH) > RENOARMAN_MAX_IMAGE_PIXELS
        ) {
            return ['ok' => false, 'error' => 'Image dimensions exceed safe processing bounds.'];
        }

        $srcImg = @imagecreatefromstring($binary);
        if ($srcImg === false) {
            // If PHP GD was compiled without WebP decode support while input is valid WebP,
            // allow clean verified WebP passthrough under 2.5 MB.
            if ($formatIn === 'webp' && $rawSize <= 2621440) {
                if (@file_put_contents($targetPath, $binary) === false) {
                    return ['ok' => false, 'error' => 'Failed to save WebP asset to storage.'];
                }
                @chmod($targetPath, 0644);
                return [
                    'ok' => true,
                    'path' => $relativePath,
                    'folder' => $dirInfo['relativeBase'],
                    'bytes' => $rawSize,
                    'format_in' => $formatIn,
                    'converted' => false,
                    'generated_file' => true,
                ];
            }
            return ['ok' => false, 'error' => 'Failed to decode uploaded image for WebP conversion.'];
        }

        $maxW = $normalizedKind === 'vehicle' ? 1024 : 960;
        $maxH = $normalizedKind === 'vehicle' ? 768 : 960;
        $scale = min(1.0, $maxW / $srcW, $maxH / $srcH);
        $dstW = max(1, (int) round($srcW * $scale));
        $dstH = max(1, (int) round($srcH * $scale));

        $dstImg = imagecreatetruecolor($dstW, $dstH);
        if ($dstImg === false) {
            imagedestroy($srcImg);
            return ['ok' => false, 'error' => 'Unable to allocate canvas for WebP conversion.'];
        }

        imagealphablending($dstImg, false);
        imagesavealpha($dstImg, true);
        $transparent = imagecolorallocatealpha($dstImg, 13, 13, 13, 127);
        imagefilledrectangle($dstImg, 0, 0, $dstW, $dstH, $transparent);
        imagecopyresampled($dstImg, $srcImg, 0, 0, 0, 0, $dstW, $dstH, $srcW, $srcH);

        $clampedQuality = max(60, min(92, $quality));
        $saved = @imagewebp($dstImg, $targetPath, $clampedQuality);
        imagedestroy($srcImg);
        imagedestroy($dstImg);

        if (!$saved || !is_file($targetPath)) {
            @unlink($targetPath);
            return ['ok' => false, 'error' => 'Failed to encode optimized WebP output file.'];
        }

        @chmod($targetPath, 0644);
        $writtenBytes = (int) (@filesize($targetPath) ?: 0);
        if ($writtenBytes < 16) {
            @unlink($targetPath);
            return ['ok' => false, 'error' => 'Generated WebP output was empty.'];
        }

        return [
            'ok' => true,
            'path' => $relativePath,
            'folder' => $dirInfo['relativeBase'],
            'bytes' => $writtenBytes,
            'format_in' => $formatIn,
            'converted' => true,
            'generated_file' => true,
        ];
    }

    // Fallback when GD WebP encoding is unavailable on the server:
    // accept verified native WebP passthrough (<= 2.5 MB), reject unconverted JPEG/PNG.
    if ($formatIn === 'webp' && $rawSize <= 2621440) {
        if (@file_put_contents($targetPath, $binary) === false) {
            return ['ok' => false, 'error' => 'Failed to write WebP image to storage.'];
        }
        @chmod($targetPath, 0644);
        return [
            'ok' => true,
            'path' => $relativePath,
            'folder' => $dirInfo['relativeBase'],
            'bytes' => $rawSize,
            'format_in' => 'webp',
            'converted' => false,
            'generated_file' => true,
        ];
    }

    return [
        'ok' => false,
        'error' => 'Server PHP GD WebP encoder is unavailable for JPEG/PNG conversion. Please upload a .webp file or enable PHP GD WebP.',
    ];
}

/**
 * Determine the visual archetype from entity kind + slug/title hints.
 */
function detectStudioArchetypePhp(string $kind, string $slug, string $label = ''): string
{
    $normalizedKind = normalizeWebpMediaKind($kind);
    $haystack = strtolower($slug . ' ' . $label);

    if ($normalizedKind === 'vehicle') {
        if (preg_match('/(duster|koleos|kaptur|captur|kadjar|arkana|austral|suv|stepway|crossover)/', $haystack)) {
            return 'suv';
        }
        if (preg_match('/(clio|sandero|twingo|zoe|hatch|compact|megane-rs)/', $haystack)) {
            return 'hatchback';
        }
        return 'sedan';
    }

    if (preg_match('/(brake|disc|pad|rotor|caliper|ترمز|لنت|دیسک|fren)/u', $haystack)) {
        return 'brakes';
    }
    if (preg_match('/(susp|strut|shock|arm|steer|جلوبندی|تعلیق|کمک|طبق|süspansiyon)/u', $haystack)) {
        return 'suspension';
    }
    if (preg_match('/(cool|hvac|radiator|thermostat|water|خنک|رادیاتور|تهویه|soğutma)/u', $haystack)) {
        return 'cooling';
    }
    if (preg_match('/(electr|sensor|coil|spark|alternator|battery|برق|سنسور|کوئل|شمع|elektrik)/u', $haystack)) {
        return 'electrical';
    }
    if (preg_match('/(filter|oil|service|فیلتر|روغن|سرویس|filtre)/u', $haystack)) {
        return 'filters';
    }
    if (preg_match('/(body|light|lamp|bumper|mirror|بدنه|چراغ|سپر|آینه|kaporta|far)/u', $haystack)) {
        return 'body';
    }
    if (preg_match('/(clutch|gear|trans|flywheel|گیربکس|کلاچ|دیسک و صفحه|debriyaj)/u', $haystack)) {
        return 'transmission';
    }
    return 'engine';
}

/**
 * Fallback static preset when GD WebP is unavailable on a restricted host.
 */
function resolveStudioFallbackPresetPhp(string $kind, string $slug, string $label = ''): string
{
    $normalizedKind = normalizeWebpMediaKind($kind);
    $archetype = detectStudioArchetypePhp($normalizedKind, $slug, $label);

    if ($normalizedKind === 'vehicle') {
        $known = [
            'l90' => '/assets/renault/l90.webp',
            'logan' => '/assets/renault/l90.webp',
            'sandero' => '/assets/renault/sandero.webp',
            'stepway' => '/assets/renault/stepway.webp',
            'megane' => '/assets/renault/megane.webp',
            'duster' => '/assets/renault/duster.webp',
            'koleos' => '/assets/renault/koleos.webp',
            'talisman' => '/assets/renault/talisman.webp',
            'symbol' => '/assets/renault/symbol.webp',
            'fluence' => '/assets/renault/fluence.webp',
            'kaptur' => '/assets/renault/kaptur.webp',
            'scala' => '/assets/renault/scala.webp',
            'clio' => '/assets/renault/clio.webp',
        ];
        foreach ($known as $key => $preset) {
            if (str_contains(strtolower($slug), $key)) {
                return $preset;
            }
        }
        return match ($archetype) {
            'suv' => '/assets/renault/duster.webp',
            'hatchback' => '/assets/renault/sandero.webp',
            default => '/assets/renault/talisman.webp',
        };
    }

    return match ($archetype) {
        'brakes' => '/assets/renault/cat_brakes.webp',
        'suspension' => '/assets/renault/cat_suspension.webp',
        'cooling' => '/assets/renault/cat_cooling.webp',
        'electrical' => '/assets/renault/cat_electrical.webp',
        'filters' => '/assets/renault/cat_filters.webp',
        'body' => '/assets/renault/cat_body.webp',
        'transmission' => '/assets/renault/cat_transmission.webp',
        default => '/assets/renault/cat_engine.webp',
    };
}

/**
 * Draw a sleek dark-studio automotive vehicle silhouette with metallic gold
 * rim accents, silver specular edges, and zero overlaid text or watermarks.
 *
 * @param \GdImage $im
 */
function renderStudioVehicleArtwork($im, int $w, int $h, string $archetype, array $palette): void
{
    $gold = $palette['gold'];
    $amber = $palette['amber'];
    $steel = $palette['steel'];
    $silver = $palette['silver'];
    $white = $palette['white'];
    $bodyFill = $palette['bodyFill'];
    $bodyMid = $palette['bodyMid'];
    $tireDark = $palette['tireDark'];
    $rimInner = $palette['rimInner'];

    $groundY = (int) round($h * 0.72);

    // Subtle soft ground shadow under wheelbase
    imagefilledellipse($im, (int) round($w * 0.5), $groundY + 12, (int) round($w * 0.72), 28, $palette['shadow']);
    imagefilledellipse($im, (int) round($w * 0.5), $groundY + 10, (int) round($w * 0.56), 14, $palette['amberGlow']);

    // Build sleek automotive profile polygon tailored to suv / hatchback / sedan
    if ($archetype === 'suv') {
        $bodyPoly = [
            (int) round($w * 0.14), $groundY - 12,
            (int) round($w * 0.16), $groundY - 82,
            (int) round($w * 0.27), $groundY - 118,
            (int) round($w * 0.36), $groundY - 180,
            (int) round($w * 0.72), $groundY - 178,
            (int) round($w * 0.84), $groundY - 116,
            (int) round($w * 0.86), $groundY - 12,
        ];
        $roofLine = [
            [(int) round($w * 0.27), $groundY - 118],
            [(int) round($w * 0.36), $groundY - 180],
            [(int) round($w * 0.72), $groundY - 178],
            [(int) round($w * 0.84), $groundY - 116],
        ];
        $windowPoly = [
            (int) round($w * 0.31), $groundY - 116,
            (int) round($w * 0.38), $groundY - 166,
            (int) round($w * 0.69), $groundY - 165,
            (int) round($w * 0.78), $groundY - 116,
        ];
    } elseif ($archetype === 'hatchback') {
        $bodyPoly = [
            (int) round($w * 0.16), $groundY - 10,
            (int) round($w * 0.18), $groundY - 76,
            (int) round($w * 0.31), $groundY - 110,
            (int) round($w * 0.42), $groundY - 164,
            (int) round($w * 0.69), $groundY - 160,
            (int) round($w * 0.82), $groundY - 96,
            (int) round($w * 0.84), $groundY - 10,
        ];
        $roofLine = [
            [(int) round($w * 0.31), $groundY - 110],
            [(int) round($w * 0.42), $groundY - 164],
            [(int) round($w * 0.69), $groundY - 160],
            [(int) round($w * 0.82), $groundY - 96],
        ];
        $windowPoly = [
            (int) round($w * 0.34), $groundY - 108,
            (int) round($w * 0.43), $groundY - 150,
            (int) round($w * 0.67), $groundY - 148,
            (int) round($w * 0.75), $groundY - 108,
        ];
    } else {
        $bodyPoly = [
            (int) round($w * 0.11), $groundY - 10,
            (int) round($w * 0.14), $groundY - 70,
            (int) round($w * 0.30), $groundY - 104,
            (int) round($w * 0.43), $groundY - 154,
            (int) round($w * 0.66), $groundY - 152,
            (int) round($w * 0.78), $groundY - 104,
            (int) round($w * 0.89), $groundY - 82,
            (int) round($w * 0.88), $groundY - 10,
        ];
        $roofLine = [
            [(int) round($w * 0.30), $groundY - 104],
            [(int) round($w * 0.43), $groundY - 154],
            [(int) round($w * 0.66), $groundY - 152],
            [(int) round($w * 0.78), $groundY - 104],
        ];
        $windowPoly = [
            (int) round($w * 0.34), $groundY - 102,
            (int) round($w * 0.44), $groundY - 142,
            (int) round($w * 0.64), $groundY - 141,
            (int) round($w * 0.73), $groundY - 102,
        ];
    }

    // Matte sculpted body + glasshouse
    imagefilledpolygon($im, $bodyPoly, $bodyFill);
    imagefilledpolygon($im, $windowPoly, $palette['glass']);

    // Directional studio shoulder highlight across vehicle side
    imagesetthickness($im, 3);
    imageline($im, (int) round($w * 0.18), $groundY - 76, (int) round($w * 0.84), $groundY - 82, $steel);
    imagesetthickness($im, 2);
    imageline($im, (int) round($w * 0.22), $groundY - 79, (int) round($w * 0.78), $groundY - 85, $silver);

    // Metallic gold studio rim-light tracing the roofline
    imagesetthickness($im, 3);
    for ($i = 0; $i < count($roofLine) - 1; $i++) {
        imageline($im, $roofLine[$i][0], $roofLine[$i][1], $roofLine[$i + 1][0], $roofLine[$i + 1][1], $gold);
        imageline($im, $roofLine[$i][0], $roofLine[$i][1] - 2, $roofLine[$i + 1][0], $roofLine[$i + 1][1] - 2, $white);
    }

    // Gold side rocker accent trim
    imagesetthickness($im, 4);
    imageline($im, (int) round($w * 0.33), $groundY - 18, (int) round($w * 0.67), $groundY - 18, $amber);
    imagesetthickness($im, 2);
    imageline($im, (int) round($w * 0.35), $groundY - 20, (int) round($w * 0.65), $groundY - 20, $gold);

    // Crisp LED headlamp signature & rear light bar
    imagefilledrectangle($im, (int) round($w * 0.145), $groundY - 74, (int) round($w * 0.205), $groundY - 63, $white);
    imagefilledrectangle($im, (int) round($w * 0.155), $groundY - 62, (int) round($w * 0.215), $groundY - 58, $gold);
    imagefilledrectangle($im, (int) round($w * 0.81), $groundY - 78, (int) round($w * 0.865), $groundY - 68, $amber);

    // Dual precision alloy wheels with metallic spokes & gold brake calipers
    $wheelCenters = [(int) round($w * 0.28), (int) round($w * 0.72)];
    $wheelR = $archetype === 'suv' ? 54 : 48;
    foreach ($wheelCenters as $wx) {
        // Wheel arch cutout
        imagefilledellipse($im, $wx, $groundY - 6, ($wheelR + 12) * 2, ($wheelR + 12) * 2, $palette['bg']);
        // Tire
        imagefilledellipse($im, $wx, $groundY - 4, $wheelR * 2, $wheelR * 2, $tireDark);
        // Brushed alloy rim outer ring
        imagefilledellipse($im, $wx, $groundY - 4, (int) round($wheelR * 1.44), (int) round($wheelR * 1.44), $bodyMid);
        imageellipse($im, $wx, $groundY - 4, (int) round($wheelR * 1.44), (int) round($wheelR * 1.44), $silver);
        imagefilledellipse($im, $wx, $groundY - 4, (int) round($wheelR * 1.24), (int) round($wheelR * 1.24), $rimInner);
        // Gold performance brake caliper
        imagefilledarc($im, $wx, $groundY - 4, (int) round($wheelR * 1.05), (int) round($wheelR * 1.05), 315, 45, $gold, IMG_ARC_PIE);
        // 5-spoke metallic star
        imagesetthickness($im, 3);
        for ($s = 0; $s < 5; $s++) {
            $ang = deg2rad($s * 72 - 18);
            $sx = $wx + (int) round(cos($ang) * ($wheelR * 0.68));
            $sy = ($groundY - 4) + (int) round(sin($ang) * ($wheelR * 0.68));
            imageline($im, $wx, $groundY - 4, $sx, $sy, $silver);
        }
        // Center hubcap with gold ring
        imagefilledellipse($im, $wx, $groundY - 4, 22, 22, $bodyFill);
        imageellipse($im, $wx, $groundY - 4, 22, 22, $gold);
        imagefilledellipse($im, $wx, $groundY - 4, 8, 8, $gold);
    }
    imagesetthickness($im, 1);
}

/**
 * Draw a crisp dark-studio automotive component visual tailored to archetype,
 * with metallic highlights, brushed steel surfaces, gold accents, and ZERO text.
 *
 * @param \GdImage $im
 */
function renderStudioMechanicalArtwork($im, int $w, int $h, string $archetype, array $palette): void
{
    $cx = (int) round($w * 0.5);
    $cy = (int) round($h * 0.5);
    $gold = $palette['gold'];
    $amber = $palette['amber'];
    $steel = $palette['steel'];
    $silver = $palette['silver'];
    $white = $palette['white'];
    $bodyFill = $palette['bodyFill'];
    $bodyMid = $palette['bodyMid'];
    $bg = $palette['bg'];

    // Soft matte studio pedestal reflection underneath centerpiece
    imagefilledellipse($im, $cx, (int) round($h * 0.80), (int) round($w * 0.58), 32, $palette['shadow']);
    imagefilledellipse($im, $cx, (int) round($h * 0.80), (int) round($w * 0.42), 12, $palette['amberGlow']);

    if ($archetype === 'brakes') {
        // Drilled ventilated brake disc rotor + metallic gold 4-piston caliper
        imagefilledellipse($im, $cx, $cy, 336, 336, $bodyMid);
        imageellipse($im, $cx, $cy, 336, 336, $silver);
        imageellipse($im, $cx, $cy, 326, 326, $white);
        imagefilledellipse($im, $cx, $cy, 304, 304, $steel);
        imageellipse($im, $cx, $cy, 260, 260, $bodyMid);
        imageellipse($im, $cx, $cy, 215, 215, $bodyMid);

        // Cross-drilled ventilation holes
        for ($a = 0; $a < 360; $a += 30) {
            $rad = deg2rad($a);
            foreach ([108, 128, 146] as $idx => $dist) {
                $radOff = $rad + ($idx * 0.09);
                $hx = $cx + (int) round(cos($radOff) * $dist);
                $hy = $cy + (int) round(sin($radOff) * $dist);
                imagefilledellipse($im, $hx, $hy, 8, 8, $bg);
            }
        }

        // Rotor center hat + 5 lug holes
        imagefilledellipse($im, $cx, $cy, 152, 152, $bodyFill);
        imageellipse($im, $cx, $cy, 152, 152, $gold);
        imagefilledellipse($im, $cx, $cy, 62, 62, $bg);
        imageellipse($im, $cx, $cy, 62, 62, $silver);
        for ($l = 0; $l < 5; $l++) {
            $rad = deg2rad($l * 72);
            imagefilledellipse(
                $im,
                $cx + (int) round(cos($rad) * 52),
                $cy + (int) round(sin($rad) * 52),
                14,
                14,
                $bg
            );
            imageellipse(
                $im,
                $cx + (int) round(cos($rad) * 52),
                $cy + (int) round(sin($rad) * 52),
                14,
                14,
                $steel
            );
        }

        // Metallic gold caliper gripping right side
        $caliper = [
            $cx + 88, $cy - 134,
            $cx + 158, $cy - 94,
            $cx + 178, $cy - 12,
            $cx + 162, $cy + 88,
            $cx + 96, $cy + 128,
            $cx + 68, $cy + 84,
            $cx + 92, $cy + 14,
            $cx + 86, $cy - 76,
        ];
        imagefilledpolygon($im, $caliper, $gold);
        imagepolygon($im, $caliper, $white);
        imagesetthickness($im, 3);
        imageline($im, $cx + 114, $cy - 92, $cx + 148, $cy - 4, $amber);
        imageline($im, $cx + 148, $cy - 4, $cx + 118, $cy + 92, $amber);
        imagesetthickness($im, 1);
        return;
    }

    if ($archetype === 'suspension') {
        // Heavy-duty coilover strut with chrome rod + gold anodized collars
        $rodTop = $cy - 172;
        $rodBot = $cy + 172;
        // Upper mount & gold anodized top hat
        imagefilledrectangle($im, $cx - 64, $rodTop, $cx + 64, $rodTop + 26, $gold);
        imagefilledrectangle($im, $cx - 56, $rodTop + 26, $cx + 56, $rodTop + 42, $amber);
        // Chrome piston rod
        imagefilledrectangle($im, $cx - 16, $rodTop + 42, $cx + 16, $cy - 10, $silver);
        imagefilledrectangle($im, $cx - 8, $rodTop + 42, $cx - 2, $cy - 10, $white);
        // Lower damper body
        imagefilledrectangle($im, $cx - 34, $cy - 12, $cx + 34, $rodBot - 24, $bodyMid);
        imagerectangle($im, $cx - 34, $cy - 12, $cx + 34, $rodBot - 24, $steel);
        // Gold locking collars
        imagefilledrectangle($im, $cx - 48, $cy + 58, $cx + 48, $cy + 78, $gold);
        imagefilledrectangle($im, $cx - 46, $cy + 82, $cx + 46, $cy + 96, $amber);
        // Helical coil spring loops
        imagesetthickness($im, 10);
        for ($i = 0; $i < 6; $i++) {
            $y1 = $rodTop + 56 + ($i * 34);
            imageline($im, $cx - 72, $y1, $cx + 72, $y1 + 22, $steel);
            imagesetthickness($im, 3);
            imageline($im, $cx - 68, $y1 - 3, $cx + 68, $y1 + 19, $white);
            imagesetthickness($im, 10);
        }
        // Bottom mounting eyelet
        imagesetthickness($im, 1);
        imagefilledellipse($im, $cx, $rodBot - 8, 56, 56, $bodyFill);
        imageellipse($im, $cx, $rodBot - 8, 56, 56, $gold);
        imagefilledellipse($im, $cx, $rodBot - 8, 22, 22, $bg);
        return;
    }

    if ($archetype === 'cooling') {
        // Multi-fin aluminum radiator assembly with brushed tanks & gold fittings
        imagefilledrectangle($im, $cx - 178, $cy - 134, $cx + 178, $cy + 134, $bodyFill);
        imagerectangle($im, $cx - 178, $cy - 134, $cx + 178, $cy + 134, $silver);
        // Top & bottom collector tanks
        imagefilledrectangle($im, $cx - 184, $cy - 148, $cx + 184, $cy - 116, $bodyMid);
        imagefilledrectangle($im, $cx - 184, $cy + 116, $cx + 184, $cy + 148, $bodyMid);
        imagerectangle($im, $cx - 184, $cy - 148, $cx + 184, $cy - 116, $gold);
        imagerectangle($im, $cx - 184, $cy + 116, $cx + 184, $cy + 148, $steel);
        // Horizontal precision cooling fins
        imagesetthickness($im, 2);
        for ($y = $cy - 104; $y <= $cy + 104; $y += 12) {
            imageline($im, $cx - 166, $y, $cx + 166, $y, $steel);
            if ((($y - $cy) % 24) === 0) {
                imageline($im, $cx - 160, $y - 1, $cx + 160, $y - 1, $silver);
            }
        }
        // Vertical core channels
        for ($x = $cx - 120; $x <= $cx + 120; $x += 60) {
            imageline($im, $x, $cy - 114, $x, $cy + 114, $bodyFill);
        }
        // Gold pressure cap & hose necks
        imagesetthickness($im, 1);
        imagefilledrectangle($im, $cx + 96, $cy - 172, $cx + 150, $cy - 148, $gold);
        imagefilledrectangle($im, $cx - 150, $cy - 166, $cx - 108, $cy - 148, $silver);
        imagefilledrectangle($im, $cx + 108, $cy + 148, $cx + 150, $cy + 166, $amber);
        return;
    }

    if ($archetype === 'electrical') {
        // Precision ignition / sensor module with gold terminal pins & crisp specular bevel
        imagefilledrectangle($im, $cx - 110, $cy - 140, $cx + 110, $cy + 110, $bodyFill);
        imagerectangle($im, $cx - 110, $cy - 140, $cx + 110, $cy + 110, $steel);
        // Top connector collar
        imagefilledrectangle($im, $cx - 72, $cy - 176, $cx + 72, $cy - 134, $bodyMid);
        imagerectangle($im, $cx - 72, $cy - 176, $cx + 72, $cy - 134, $gold);
        // 3 gold precision pins
        foreach ([$cx - 32, $cx, $cx + 32] as $px) {
            imagefilledrectangle($im, $px - 7, $cy - 166, $px + 7, $cy - 142, $gold);
            imagefilledrectangle($im, $px - 3, $cy - 164, $px + 1, $cy - 144, $white);
        }
        // Center pulse emblem / copper coil rings
        imagefilledellipse($im, $cx, $cy - 12, 138, 138, $bodyMid);
        imageellipse($im, $cx, $cy - 12, 138, 138, $gold);
        imageellipse($im, $cx, $cy - 12, 108, 108, $silver);
        // Metallic lightning bolt icon inside core (geometric, no text)
        $bolt = [
            $cx + 12, $cy - 54,
            $cx - 28, $cy - 4,
            $cx + 2, $cy - 4,
            $cx - 14, $cy + 36,
            $cx + 32, $cy - 18,
            $cx + 2, $cy - 18,
        ];
        imagefilledpolygon($im, $bolt, $gold);
        // Lower spark boot
        imagefilledrectangle($im, $cx - 36, $cy + 110, $cx + 36, $cy + 172, $bodyMid);
        imagerectangle($im, $cx - 36, $cy + 110, $cx + 36, $cy + 172, $silver);
        imagefilledrectangle($im, $cx - 26, $cy + 148, $cx + 26, $cy + 160, $amber);
        return;
    }

    if ($archetype === 'filters') {
        // Precision pleated canister filter with gold sealing ring
        imagefilledrectangle($im, $cx - 116, $cy - 118, $cx + 116, $cy + 122, $bodyFill);
        imagefilledellipse($im, $cx, $cy - 118, 232, 62, $bodyMid);
        imagefilledellipse($im, $cx, $cy + 122, 232, 62, $bodyFill);
        // Gold top flange & gasket
        imageellipse($im, $cx, $cy - 118, 232, 62, $gold);
        imageellipse($im, $cx, $cy - 118, 180, 44, $amber);
        imagefilledellipse($im, $cx, $cy - 118, 92, 24, $bg);
        imageellipse($im, $cx, $cy - 118, 92, 24, $silver);
        // Vertical pleated media ribs
        imagesetthickness($im, 3);
        for ($x = $cx - 102; $x <= $cx + 102; $x += 17) {
            imageline($im, $x, $cy - 92, $x, $cy + 118, $steel);
            imageline($im, $x + 4, $cy - 92, $x + 4, $cy + 118, $bodyMid);
        }
        // Metallic gold center band
        imagesetthickness($im, 1);
        imagefilledrectangle($im, $cx - 116, $cy - 12, $cx + 116, $cy + 14, $gold);
        imagefilledrectangle($im, $cx - 116, $cy + 6, $cx + 116, $cy + 14, $amber);
        imageellipse($im, $cx, $cy + 122, 232, 62, $silver);
        return;
    }

    if ($archetype === 'body') {
        // Sculpted modern automotive LED headlamp housing
        $housing = [
            $cx - 186, $cy + 46,
            $cx - 146, $cy - 68,
            $cx + 76, $cy - 112,
            $cx + 190, $cy - 44,
            $cx + 162, $cy + 74,
            $cx - 72, $cy + 96,
        ];
        imagefilledpolygon($im, $housing, $bodyFill);
        imagepolygon($im, $housing, $silver);
        // Dual projector lenses
        imagefilledellipse($im, $cx - 48, $cy - 8, 96, 96, $bodyMid);
        imageellipse($im, $cx - 48, $cy - 8, 96, 96, $white);
        imagefilledellipse($im, $cx - 48, $cy - 8, 52, 52, $palette['glass']);
        imagefilledellipse($im, $cx + 74, $cy - 22, 82, 82, $bodyMid);
        imageellipse($im, $cx + 74, $cy - 22, 82, 82, $silver);
        imagefilledellipse($im, $cx + 74, $cy - 22, 42, 42, $palette['glass']);
        // C-shaped white DRL + metallic gold signal blade
        imagesetthickness($im, 6);
        imageline($im, $cx - 144, $cy + 36, $cx - 64, $cy + 68, $white);
        imageline($im, $cx - 64, $cy + 68, $cx + 132, $cy + 44, $gold);
        imageline($im, $cx + 132, $cy + 44, $cx + 168, $cy - 28, $gold);
        imagesetthickness($im, 2);
        imageline($im, $cx - 134, $cy - 54, $cx + 72, $cy - 96, $gold);
        imagesetthickness($im, 1);
        return;
    }

    // Default: Engine / Timing / Transmission precision machined gear & pulley assembly
    $outerR = 158;
    // Gear teeth around perimeter
    for ($t = 0; $t < 24; $t++) {
        $ang = deg2rad($t * 15);
        $tx = $cx + (int) round(cos($ang) * ($outerR + 8));
        $ty = $cy + (int) round(sin($ang) * ($outerR + 8));
        imagefilledellipse($im, $tx, $ty, 22, 22, $gold);
    }
    imagefilledellipse($im, $cx, $cy, $outerR * 2, $outerR * 2, $bodyMid);
    imageellipse($im, $cx, $cy, $outerR * 2, $outerR * 2, $white);
    imagefilledellipse($im, $cx, $cy, 260, 260, $bodyFill);
    imageellipse($im, $cx, $cy, 260, 260, $gold);

    // Lightening cutouts / radial precision spokes
    for ($k = 0; $k < 6; $k++) {
        $ang = deg2rad($k * 60);
        $hx = $cx + (int) round(cos($ang) * 84);
        $hy = $cy + (int) round(sin($ang) * 84);
        imagefilledellipse($im, $hx, $hy, 44, 44, $bg);
        imageellipse($im, $hx, $hy, 44, 44, $steel);
    }

    // Center machined spline hub
    imagefilledellipse($im, $cx, $cy, 108, 108, $steel);
    imageellipse($im, $cx, $cy, 108, 108, $white);
    imagefilledellipse($im, $cx, $cy, 72, 72, $bodyFill);
    imageellipse($im, $cx, $cy, 72, 72, $gold);
    imagefilledellipse($im, $cx, $cy, 36, 36, $bg);
    imageellipse($im, $cx, $cy, 36, 36, $silver);
}

/**
 * Generate a cohesive, watermark-free, text-free dark-studio `.webp` asset saved
 * under `/uploads/webp/{vehicles|categories|parts}/`.
 *
 * @return array{ok: bool, path: string, folder: string, archetype: string, bytes: int, generated_file: bool}
 */
function generateDarkStudioWebpDetailed(
    string $kind,
    string $slug,
    string $label = '',
    string $subtitle = ''
): array {
    $normalizedKind = normalizeWebpMediaKind($kind);
    $safeSlug = sanitizeWebpFilenameSlug($slug !== '' ? $slug : $label, $normalizedKind);
    $archetype = detectStudioArchetypePhp($normalizedKind, $safeSlug, $label . ' ' . $subtitle);
    $fallback = resolveStudioFallbackPresetPhp($normalizedKind, $safeSlug, $label . ' ' . $subtitle);

    if (!extension_loaded('gd') || !function_exists('imagecreatetruecolor') || !function_exists('imagewebp')) {
        return [
            'ok' => true,
            'path' => $fallback,
            'folder' => '/assets/renault',
            'archetype' => $archetype,
            'bytes' => 0,
            'generated_file' => false,
        ];
    }

    $dirInfo = resolveConfinedWebpDir($normalizedKind);
    if ($dirInfo === null) {
        return [
            'ok' => true,
            'path' => $fallback,
            'folder' => '/assets/renault',
            'archetype' => $archetype,
            'bytes' => 0,
            'generated_file' => false,
        ];
    }

    $w = $normalizedKind === 'vehicle' ? 768 : 640;
    $h = $normalizedKind === 'vehicle' ? 512 : 640;

    $im = @imagecreatetruecolor($w, $h);
    if ($im === false) {
        return [
            'ok' => true,
            'path' => $fallback,
            'folder' => '/assets/renault',
            'archetype' => $archetype,
            'bytes' => 0,
            'generated_file' => false,
        ];
    }

    if (function_exists('imageantialias')) {
        @imageantialias($im, true);
    }

    $palette = [
        'bg' => imagecolorallocate($im, 13, 13, 13),            // #0D0D0D matte studio black
        'shadow' => imagecolorallocate($im, 8, 8, 8),
        'amberGlow' => imagecolorallocate($im, 48, 34, 6),      // subtle #C98A00 glow tint
        'bodyFill' => imagecolorallocate($im, 26, 26, 28),      // matte graphite
        'bodyMid' => imagecolorallocate($im, 54, 56, 60),       // dark brushed metal
        'glass' => imagecolorallocate($im, 18, 20, 24),         // tinted studio glass
        'tireDark' => imagecolorallocate($im, 16, 16, 18),
        'rimInner' => imagecolorallocate($im, 20, 20, 22),
        'steel' => imagecolorallocate($im, 138, 140, 145),      // brushed steel midtone
        'silver' => imagecolorallocate($im, 184, 184, 184),     // #B8B8B8 silver highlight
        'white' => imagecolorallocate($im, 255, 255, 255),      // #FFFFFF crisp specular
        'gold' => imagecolorallocate($im, 247, 195, 0),         // #F7C300 metallic gold
        'amber' => imagecolorallocate($im, 201, 138, 0),        // #C98A00 amber shadow
    ];

    // Matte black studio base
    imagefilledrectangle($im, 0, 0, $w, $h, $palette['bg']);

    // Soft overhead directional studio spotlight falloff (concentric ellipses)
    $cx = (int) round($w * 0.5);
    $spotY = (int) round($h * 0.36);
    for ($step = 18; $step >= 1; $step--) {
        $ratio = $step / 18;
        $rVal = (int) round(13 + (1 - $ratio) * 28);
        $gVal = (int) round(13 + (1 - $ratio) * 23);
        $bVal = (int) round(13 + (1 - $ratio) * 10);
        $spotColor = imagecolorallocate($im, $rVal, $gVal, $bVal);
        imagefilledellipse(
            $im,
            $cx,
            $spotY,
            (int) round($w * (0.28 + $ratio * 0.72)),
            (int) round($h * (0.22 + $ratio * 0.62)),
            $spotColor
        );
    }

    // Subtle studio floor horizon line (clean, no grid clutter)
    $horizonY = $normalizedKind === 'vehicle' ? (int) round($h * 0.72) : (int) round($h * 0.80);
    $floorColor = imagecolorallocate($im, 18, 18, 19);
    imagefilledrectangle($im, 0, $horizonY, $w, $h, $floorColor);
    $horizonLine = imagecolorallocate($im, 42, 36, 20);
    imageline($im, (int) round($w * 0.12), $horizonY, (int) round($w * 0.88), $horizonY, $horizonLine);

    if ($normalizedKind === 'vehicle') {
        renderStudioVehicleArtwork($im, $w, $h, $archetype, $palette);
    } else {
        renderStudioMechanicalArtwork($im, $w, $h, $archetype, $palette);
    }

    $uniqueSuffix = bin2hex(random_bytes(4));
    $filename = $normalizedKind . '_' . $safeSlug . '_' . $uniqueSuffix . '.webp';
    $targetPath = $dirInfo['dirPath'] . DIRECTORY_SEPARATOR . $filename;
    $relativePath = $dirInfo['relativeBase'] . '/' . $filename;

    $ok = @imagewebp($im, $targetPath, 84);
    imagedestroy($im);

    if (!$ok || !is_file($targetPath)) {
        @unlink($targetPath);
        return [
            'ok' => true,
            'path' => $fallback,
            'folder' => '/assets/renault',
            'archetype' => $archetype,
            'bytes' => 0,
            'generated_file' => false,
        ];
    }

    @chmod($targetPath, 0644);
    $bytes = (int) (@filesize($targetPath) ?: 0);

    return [
        'ok' => true,
        'path' => $relativePath,
        'folder' => $dirInfo['relativeBase'],
        'archetype' => $archetype,
        'bytes' => $bytes,
        'generated_file' => true,
    ];
}

/**
 * Helper to resolve an incoming media upload (multipart $_FILES or JSON `image_data_url`)
 * OR automatic dark-studio WebP generation inside CRUD save endpoints.
 *
 * Returns `newly_created_file` so the caller can invoke `cleanupManagedWebpFile()` if
 * the subsequent MySQL INSERT/UPDATE fails or rolls back.
 *
 * @param array<string, mixed> $input
 * @return array{ok: bool, image_path: ?string, newly_created_file: ?string, error?: string}
 */
function resolveAdminItemWebpAsset(
    string $kind,
    array $input,
    ?string $currentImagePath,
    string $slug,
    string $label,
    string $subtitle,
    bool $autoGenerateWhenBlank = true
): array {
    $normalizedKind = normalizeWebpMediaKind($kind);

    // 1. Check multipart file upload (`file` or `image`)
    $fileField = null;
    if (isset($_FILES['file']) && is_array($_FILES['file']) && (int) ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $fileField = $_FILES['file'];
    } elseif (isset($_FILES['image']) && is_array($_FILES['image']) && (int) ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $fileField = $_FILES['image'];
    }

    if ($fileField !== null) {
        if ((int) ($fileField['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK || empty($fileField['tmp_name'])) {
            return ['ok' => false, 'image_path' => null, 'newly_created_file' => null, 'error' => 'Image upload failed.'];
        }
        $binary = @file_get_contents((string) $fileField['tmp_name']);
        if ($binary === false) {
            return ['ok' => false, 'image_path' => null, 'newly_created_file' => null, 'error' => 'Unable to read uploaded image file.'];
        }
        $converted = convertBinaryImageToWebp($binary, $normalizedKind, $slug);
        if (!$converted['ok']) {
            return [
                'ok' => false,
                'image_path' => null,
                'newly_created_file' => null,
                'error' => (string) ($converted['error'] ?? 'Failed to convert image to WebP.'),
            ];
        }
        return [
            'ok' => true,
            'image_path' => (string) $converted['path'],
            'newly_created_file' => !empty($converted['generated_file']) ? (string) $converted['path'] : null,
        ];
    }

    // 2. Check inline base64 data URL (`image_data_url` or `data_url`)
    $rawDataUrl = $input['image_data_url'] ?? ($input['data_url'] ?? null);
    if (is_string($rawDataUrl) && trim($rawDataUrl) !== '') {
        $decoded = decodeImageDataUrl($rawDataUrl);
        if (!$decoded['ok']) {
            return [
                'ok' => false,
                'image_path' => null,
                'newly_created_file' => null,
                'error' => (string) ($decoded['error'] ?? 'Invalid image data URL.'),
            ];
        }
        $converted = convertBinaryImageToWebp((string) $decoded['binary'], $normalizedKind, $slug);
        if (!$converted['ok']) {
            return [
                'ok' => false,
                'image_path' => null,
                'newly_created_file' => null,
                'error' => (string) ($converted['error'] ?? 'Failed to convert uploaded image to WebP.'),
            ];
        }
        return [
            'ok' => true,
            'image_path' => (string) $converted['path'],
            'newly_created_file' => !empty($converted['generated_file']) ? (string) $converted['path'] : null,
        ];
    }

    // 3. Auto-generate cohesive dark-studio WebP when requested or when blank on creation
    $autoGenerate = filter_var($input['auto_generate_image'] ?? false, FILTER_VALIDATE_BOOL);
    if ($autoGenerate || ($autoGenerateWhenBlank && ($currentImagePath === null || $currentImagePath === ''))) {
        $generated = generateDarkStudioWebpDetailed($normalizedKind, $slug, $label, $subtitle);
        return [
            'ok' => true,
            'image_path' => (string) $generated['path'],
            'newly_created_file' => !empty($generated['generated_file']) ? (string) $generated['path'] : null,
        ];
    }

    return [
        'ok' => true,
        'image_path' => $currentImagePath,
        'newly_created_file' => null,
    ];
}
