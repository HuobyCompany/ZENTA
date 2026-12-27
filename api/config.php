<?php
/**
 * Ormawa 2.0 - Backend Configuration & MySQL Database Connection
 */
declare(strict_types=1);

// Helper global pembaca konfigurasi dari api/env.php maupun environment server
function appEnv(string $key, mixed $default = null): mixed {
    static $localEnv = null;
    if ($localEnv === null) {
        $localEnv = file_exists(__DIR__ . '/env.php') ? require __DIR__ . '/env.php' : [];
        if (!is_array($localEnv)) {
            $localEnv = [];
        }
    }
    if (array_key_exists($key, $localEnv)) {
        return $localEnv[$key];
    }
    $val = getenv($key);
    return $val !== false ? $val : $default;
}
$env = static fn(string $key, mixed $default = null) => appEnv($key, $default);

// Error Handling: Sembunyikan pesan galat dari browser pada mode produksi (OWASP Recommendation)
if (((string)appEnv('ORMAWA_ENV', 'production')) !== 'development') {
    error_reporting(0);
    ini_set('display_errors', '0');
    ini_set('log_errors', '1');
} else {
    error_reporting(E_ALL);
    ini_set('display_errors', '1');
}

// Set header JSON, Security & CORS
if (php_sapi_name() !== 'cli') {
    header('Content-Type: application/json; charset=UTF-8');
    
    // Security Headers (OWASP Recommended)
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    $serverHostOnly = explode(':', $_SERVER['HTTP_HOST'] ?? '')[0];
    $isLocalhost = in_array($serverHostOnly, ['localhost', '127.0.0.1'], true);
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    if (!$isLocalhost && $isHttps) {
        header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    }
    header("Content-Security-Policy: default-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://fonts.googleapis.com https://fonts.gstatic.com https://app.midtrans.com https://app.sandbox.midtrans.com https://api.midtrans.com https://api.sandbox.midtrans.com data: blob:;");

    // Dynamic & Safe CORS Configuration
    $httpOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $serverHost = $_SERVER['HTTP_HOST'] ?? '';
    $allowedOriginsEnv = (string)appEnv('ORMAWA_ALLOWED_ORIGINS', '');
    $allowedOrigins = $allowedOriginsEnv ? array_filter(array_map('trim', explode(',', $allowedOriginsEnv))) : [];
    $isDevEnv = ((string)appEnv('ORMAWA_ENV', 'production')) === 'development';

    if ($httpOrigin) {
        $originHost = parse_url($httpOrigin, PHP_URL_HOST);
        $serverHostOnly = explode(':', $serverHost)[0];
        $isAllowedLocalOrigin = ($isDevEnv || $isLocalhost) && in_array($originHost, ['localhost', '127.0.0.1'], true);

        // Allow same-host origin, explicitly configured allowed origins, or localhost in dev/local mode
        if ($originHost === $serverHostOnly || $isAllowedLocalOrigin || in_array($httpOrigin, $allowedOrigins, true)) {
            header("Access-Control-Allow-Origin: {$httpOrigin}");
            header('Access-Control-Allow-Credentials: true');
        } else {
            // Block unlisted cross-origin requests
            header('Access-Control-Allow-Origin: null');
        }
    } else {
        // Direct local or same-origin request without Origin header (restricted to same host)
        $proto = $isHttps ? 'https' : 'http';
        $sameOrigin = $serverHost ? "{$proto}://{$serverHost}" : 'null';
        header("Access-Control-Allow-Origin: {$sameOrigin}");
    }

    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token, X-HTTP-Method-Override, X-Requested-With');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(200);
        exit;
    }
}

// Konfigurasi Database MySQL
define('DB_HOST', (string)$env('ORMAWA_DB_HOST', '127.0.0.1'));
define('DB_PORT', (string)$env('ORMAWA_DB_PORT', '3306'));
define('DB_NAME', (string)$env('ORMAWA_DB_NAME', 'ormawa2'));
define('DB_USER', (string)$env('ORMAWA_DB_USER', 'root'));
define('DB_PASS', (string)$env('ORMAWA_DB_PASS', ''));

define('UPLOAD_DIR', dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads');

function getDb(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $dsn = "mysql:host=" . DB_HOST . ";port=" . DB_PORT . ";dbname=" . DB_NAME . ";charset=utf8mb4";
        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_TIMEOUT            => 5,
        ];
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    }
    return $pdo;
}

function jsonResponse(mixed $data, int $statusCode = 200): void {
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonError(string $message, int $statusCode = 400, array $extra = []): void {
    jsonResponse(array_merge(['error' => true, 'message' => $message], $extra), $statusCode);
}

function getJsonInput(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}
