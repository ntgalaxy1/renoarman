<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Backward-Compatible Studio Generator Wrapper
 * Delegates all dark-studio WebP generation and storage confinement to
 * `/api/admin/media/webp_storage.php`.
 */

require_once __DIR__ . '/../media/webp_storage.php';

/**
 * Backward-compatible string-returning helper that generates a cohesive
 * dark-studio WebP asset inside `/uploads/webp/{vehicles|categories|parts}/`.
 */
function generateDarkStudioWebpAsset(
    string $kind,
    string $slug,
    string $label = '',
    string $subtitle = ''
): string {
    $result = generateDarkStudioWebpDetailed($kind, $slug, $label, $subtitle);
    return (string) $result['path'];
}
