<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Logout & Session Revocation Endpoint
 * Route: POST /api/admin/auth/logout.php
 *
 * Invalidates the active administrator session server-side by incrementing
 * `admin_users.session_version`, records an audit log entry, and clears the
 * HttpOnly/Secure/SameSite=Lax session cookie.
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'متد درخواست مجاز نیست.',
            'İstek yöntemi desteklenmiyor.',
            'Method Not Allowed.'
        ),
    ], 405);
}

try {
    $claims = verifyAuthToken();
    if ($claims && (($claims['role'] ?? '') === 'admin')) {
        verifyAdminCsrfForMutation($claims, $lang);

        $sub = (int) ($claims['sub'] ?? 0);
        $email = strtolower((string) ($claims['email'] ?? 'admin@renoarman.com'));

        $pdo = getDbConnection();
        ensureAdminSchema($pdo);

        if ($sub > 0) {
            $pdo->beginTransaction();
            $upd = $pdo->prepare(
                'UPDATE admin_users
                 SET session_version = session_version + 1
                 WHERE id = :id'
            );
            $upd->bindValue(':id', $sub, PDO::PARAM_INT);
            $upd->execute();

            recordAdminLog(
                $pdo,
                $email !== '' ? $email : 'admin@renoarman.com',
                'admin_logout',
                'auth',
                (string) $sub,
                'Admin signed out and revoked active session'
            );
            $pdo->commit();
        } else {
            recordAdminLog($pdo, $email !== '' ? $email : 'admin@renoarman.com', 'admin_logout', 'auth', '0', 'Admin signed out');
        }
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[RENOARMAN api/admin/auth/logout.php] ' . $e->getMessage());
}

clearAdminSessionCookie();

sendJson([
    'ok' => true,
    'success' => true,
    'message' => trMsg(
        $lang,
        'خروج امن از پنل مدیریت انجام شد و نشست شما لغو گردید.',
        'Yönetici panelinden güvenli çıkış yapıldı ve oturum sonlandırıldı.',
        'Signed out securely and revoked active admin session.'
    ),
], 200);
