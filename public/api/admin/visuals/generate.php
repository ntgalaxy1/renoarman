<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Auto-Generate Dark-Studio WebP Visual Endpoint
 * Route: POST /api/admin/visuals/generate.php
 *
 * Delegates directly to `/api/admin/media/auto-webp.php` so legacy callers
 * automatically store generated `.webp` assets under `/uploads/webp/{vehicles|categories|parts}/`.
 */

require __DIR__ . '/../media/auto-webp.php';
