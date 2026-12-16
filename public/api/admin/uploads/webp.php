<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Image Upload -> Optimized WebP Endpoint
 * Route: POST /api/admin/uploads/webp.php
 *
 * Delegates directly to `/api/admin/media/auto-webp.php`, validating JPEG, PNG,
 * and WebP uploads via magic bytes and storing lightweight `.webp` outputs under
 * `/uploads/webp/{vehicles|categories|parts}/`.
 */

require __DIR__ . '/../media/auto-webp.php';
