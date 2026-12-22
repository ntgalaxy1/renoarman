<?php
declare(strict_types=1);

/**
 * RENOARMAN (رنوآرمان) — Admin Display Name & Username Profile Management Endpoint
 * Route: POST /api/admin/auth/profile.php
 *
 * Allows an authenticated administrator to safely update their display name
 * (`full_name`) and/or unique `username` inside an atomic MySQL PDO transaction,
 * enforcing uniqueness validation, incrementing `session_version` so stale session
 * claims cannot persist, recording an `admin_logs` audit entry, and rotating the
 * HttpOnly/Secure/SameSite=Lax session cookie + CSRF token.
 */

require_once __DIR__ . '/../../db.php';

$input = readRequestPayload();
$lang = getActiveLang($input);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg($lang, 'متد درخواست مجاز نیست.', 'İstek yöntemi desteklenmiyor.', 'Method Not Allowed.'),
    ], 405);
}

$fullName = normalizeTextInput($input['full_name'] ?? '', 120);
$rawUsername = is_string($input['username'] ?? null) ? $input['username'] : '';
$username = normalizeAdminUsername($rawUsername);

if (mb_strlen($fullName, 'UTF-8') < 2 || mb_strlen($fullName, 'UTF-8') > 120) {
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'نام نمایشی مدیر باید بین ۲ تا ۱۲۰ کاراکتر باشد.',
            'Yönetici görünen adı 2 ile 120 karakter arasında olmalıdır.',
            'Admin display name must be between 2 and 120 characters.'
        ),
    ], 422);
}

$usernameErr = validateAdminUsername($username, $lang);
if ($usernameErr !== null) {
    sendJson(['ok' => false, 'success' => false, 'error' => $usernameErr], 422);
}

try {
    $pdo = getDbConnection();
    $admin = requireAdminUser($pdo, $lang);
    $adminId = (int) ($admin['id'] ?? 0);
    $adminEmail = strtolower((string) ($admin['email'] ?? 'admin@renoarman.com'));

    if (($admin['source'] ?? '') !== 'admin_users' || $adminId <= 0) {
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'برای ویرایش نام کاربری، ابتدا با حساب مدیریت ثبت‌شده در دیتابیس وارد شوید یا رمز عبور جدید تعیین کنید.',
                'Kullanıcı adını değiştirmek için veritabanında kayıtlı yönetici hesabı ile giriş yapın.',
                'Sign in with a database-backed admin account (or set a new password first) to update your username.'
            ),
        ], 422);
    }

    $pdo->beginTransaction();

    $rowStmt = $pdo->prepare(
        'SELECT id, username, email, full_name, session_version, password_updated_at
         FROM admin_users
         WHERE id = :id
         LIMIT 1 FOR UPDATE'
    );
    $rowStmt->bindValue(':id', $adminId, PDO::PARAM_INT);
    $rowStmt->execute();
    $existing = $rowStmt->fetch();

    if (!$existing) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'حساب مدیر یافت نشد.',
                'Yönetici hesabı bulunamadı.',
                'Administrator account not found.'
            ),
        ], 404);
    }

    $dupStmt = $pdo->prepare(
        'SELECT id FROM admin_users WHERE username = :username AND id <> :id LIMIT 1'
    );
    $dupStmt->execute([':username' => $username, ':id' => $adminId]);
    if ($dupStmt->fetch()) {
        $pdo->rollBack();
        sendJson([
            'ok' => false,
            'success' => false,
            'error' => trMsg(
                $lang,
                'این نام کاربری قبلاً برای مدیر دیگری ثبت شده است.',
                'Bu kullanıcı adı zaten başka bir yönetici tarafından kullanılıyor.',
                'This username is already taken by another administrator.'
            ),
        ], 409);
    }

    $nextSessionVersion = max(1, (int) ($existing['session_version'] ?? 1)) + 1;
    $upd = $pdo->prepare(
        'UPDATE admin_users
         SET username = :username,
             full_name = :full_name,
             session_version = :sv
         WHERE id = :id'
    );
    $upd->execute([
        ':username' => $username,
        ':full_name' => $fullName,
        ':sv' => $nextSessionVersion,
        ':id' => $adminId,
    ]);

    recordAdminLog(
        $pdo,
        (string) $existing['email'],
        'update_admin_profile',
        'auth',
        (string) $adminId,
        'Updated admin profile: username=' . $username . ', full_name=' . $fullName
    );
    $pdo->commit();

    $freshToken = issueAuthToken($adminId, (string) $existing['email'], 'admin', $username, $nextSessionVersion);
    $freshCsrf = deriveAdminCsrfToken($freshToken);
    setAdminSessionCookie($freshToken, 86400);

    sendJson([
        'ok' => true,
        'success' => true,
        'token' => $freshToken,
        'csrf_token' => $freshCsrf,
        'admin' => [
            'id' => $adminId,
            'username' => $username,
            'email' => (string) $existing['email'],
            'full_name' => $fullName,
            'role' => 'admin',
            'password_updated_at' => (string) ($existing['password_updated_at'] ?? ''),
        ],
        'message' => trMsg(
            $lang,
            'نام نمایشی و نام کاربری مدیریت با موفقیت به‌روزرسانی شد.',
            'Yönetici profili ve kullanıcı adı başarıyla güncellendi.',
            'Administrator display name and username updated successfully.'
        ),
    ], 200);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($e instanceof PDOException) {
        sendSafeDatabaseExceptionResponse($e, $lang, 'api/admin/auth/profile.php');
    }
    error_log('[RENOARMAN api/admin/auth/profile.php] ' . $e->getMessage());
    sendJson([
        'ok' => false,
        'success' => false,
        'error' => trMsg(
            $lang,
            'خطای سرور در به‌روزرسانی پروفایل مدیریت.',
            'Yönetici profili güncellenirken sunucu hatası oluştu.',
            'Server error while updating administrator profile.'
        ),
    ], 500);
}
