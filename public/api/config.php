<?php
declare(strict_types=1);

/**
 * RenoParts Direct — Production PHP 8+ & MySQL PDO Configuration
 * Designed for cPanel Hosting with strict prepared statements, CORS control,
 * HMAC-SHA256 stateless Bearer tokens, and trilingual (fa / tr / en) error responses.
 */

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$allowedOrigin = getenv('ALLOWED_ORIGIN') ?: '';
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($allowedOrigin !== '' && $requestOrigin === $allowedOrigin) {
    header('Access-Control-Allow-Origin: ' . $allowedOrigin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function getDbConnection(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = getenv('DB_HOST') ?: 'localhost';
    $port = getenv('DB_PORT') ?: '3306';
    $dbName = getenv('DB_NAME') ?: 'renoparts_db';
    $dbUser = getenv('DB_USER') ?: 'renoparts_user';
    $dbPass = getenv('DB_PASS') ?: '';

    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $dbName);
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

function readJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getActiveLang(array $input = []): string
{
    $lang = $input['lang'] ?? ($_GET['lang'] ?? 'fa');
    return in_array($lang, ['fa', 'tr', 'en'], true) ? $lang : 'fa';
}

function trMsg(string $lang, string $fa, string $tr, string $en): string
{
    if ($lang === 'fa') return $fa;
    if ($lang === 'tr') return $tr;
    return $en;
}

function sendJson(array $payload, int $statusCode = 200): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getSigningSecret(): string
{
    $envSecret = getenv('APP_TOKEN_SECRET');
    if (is_string($envSecret) && strlen($envSecret) >= 32) {
        return $envSecret;
    }
    // Deterministic per-host runtime secret fallback if environment secret is not yet set in cPanel
    return hash('sha256', __FILE__ . '|' . (getenv('DB_USER') ?: 'renoparts') . '|' . php_uname('n'));
}

function issueAuthToken(int $userId, string $email): string
{
    $payload = [
        'sub' => $userId,
        'email' => strtolower($email),
        'exp' => time() + (86400 * 7),
    ];
    $b64 = rtrim(strtr(base64_encode(json_encode($payload)), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $b64, getSigningSecret());
    return $b64 . '.' . $sig;
}

function verifyAuthToken(): ?array
{
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (!preg_match('/^Bearer\s+([A-Za-z0-9\-_]+\.[a-f0-9]{64})$/i', trim($authHeader), $matches)) {
        return null;
    }

    [$b64, $sig] = explode('.', $matches[1], 2);
    $expected = hash_hmac('sha256', $b64, getSigningSecret());
    if (!hash_equals($expected, $sig)) {
        return null;
    }

    $json = base64_decode(strtr($b64, '-_', '+/'), true);
    if (!$json) {
        return null;
    }

    $data = json_decode($json, true);
    if (!is_array($data) || empty($data['sub']) || empty($data['exp']) || $data['exp'] < time()) {
        return null;
    }

    return $data;
}

function requireAuthenticatedUser(PDO $pdo, string $lang): array
{
    $claims = verifyAuthToken();
    if (!$claims) {
        sendJson([
            'ok' => false,
            'error' => trMsg(
                $lang,
                'نشست کاربری شما منقضی شده است. لطفاً دوباره وارد شوید.',
                'Oturumunuz sona erdi. Lütfen tekrar giriş yapın.',
                'Your session has expired. Please sign in again.'
            ),
        ], 401);
    }

    $stmt = $pdo->prepare('SELECT id, full_name, mobile, full_address, email, created_at FROM users WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => (int) $claims['sub']]);
    $user = $stmt->fetch();

    if (!$user) {
        sendJson([
            'ok' => false,
            'error' => trMsg(
                $lang,
                'حساب کاربری معتبر یافت نشد.',
                'Geçerli müşteri hesabı bulunamadı.',
                'Authenticated customer account not found.'
            ),
        ], 401);
    }

    return $user;
}
