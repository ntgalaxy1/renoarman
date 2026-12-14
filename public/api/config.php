<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Backward-compatible API Configuration Bridge
 * Delegates directly to api/db.php so all legacy and new endpoints share one
 * unified PDO connection, env loader, CORS policy, and auth helper layer.
 */
require_once __DIR__ . '/db.php';
