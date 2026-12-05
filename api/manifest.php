<?php
/**
 * Ormawa 2.0 - Dynamic PWA Manifest
 * Menghasilkan manifest.webmanifest dinamis berdasarkan data organisasi dari database.
 * Endpoint: /api/manifest.php
 */

header('Content-Type: application/manifest+json; charset=UTF-8');
header('Cache-Control: public, max-age=3600'); // cache 1 jam
header('X-Content-Type-Options: nosniff');

// Nilai default jika DB tidak tersedia atau org belum diatur
$defaults = [
    'name'             => 'Ormawa 2.0',
    'short_name'       => 'Ormawa',
    'description'      => 'Platform Organisasi Mahasiswa Mobile-First',
    'theme_color'      => '#2347E0',
    'background_color' => '#F6F7FB',
    'logo_url'         => null,
];

// Hitung base path aplikasi (1 level di atas /api/manifest.php) agar aman di root maupun subdirektori
$scriptDir = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/manifest.php'));
$appBase   = preg_replace('#/api/?$#', '', $scriptDir);
$basePath  = ($appBase === '' || $appBase === '/') ? '/' : rtrim($appBase, '/') . '/';

$org = $defaults;

try {
    require_once __DIR__ . '/config.php';
    $pdo    = getDb();
    $stmt   = $pdo->prepare('SELECT name, short_name, logo, primary_color, background_color FROM organizations WHERE status = "active" ORDER BY id ASC LIMIT 1');
    $stmt->execute();
    $row    = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($row) {
        $org['name']             = $row['name']             ?: $defaults['name'];
        $org['short_name']       = $row['short_name']       ?: $defaults['short_name'];
        $org['theme_color']      = $row['primary_color']    ?: $defaults['theme_color'];
        $org['background_color'] = $row['background_color'] ?? $defaults['background_color'];

        if (!empty($row['logo'])) {
            $org['logo_rel'] = ltrim($row['logo'], '/');
        }
    }
} catch (Throwable $e) {
    // Fallback ke default — tidak perlu log karena manifest diakses bahkan saat offline
}

// Bangun ikon: gunakan logo organisasi jika valid, selalu sertakan ikon default sebagai fallback
$icons = [];
if (!empty($org['logo_rel'])) {
    $logoFile = dirname(__DIR__) . '/' . $org['logo_rel'];
    $imgInfo  = is_file($logoFile) ? @getimagesize($logoFile) : false;
    if ($imgInfo && !empty($imgInfo[0]) && !empty($imgInfo[1]) && !empty($imgInfo['mime'])) {
        $icons[] = [
            'src'     => $basePath . $org['logo_rel'],
            'sizes'   => $imgInfo[0] . 'x' . $imgInfo[1],
            'type'    => $imgInfo['mime'],
            'purpose' => 'any'
        ];
    }
}
$icons[] = ['src' => $basePath . 'assets/icons/icon-192.png',          'sizes' => '192x192', 'type' => 'image/png',     'purpose' => 'any'];
$icons[] = ['src' => $basePath . 'assets/icons/icon-512.png',          'sizes' => '512x512', 'type' => 'image/png',     'purpose' => 'any'];
$icons[] = ['src' => $basePath . 'assets/icons/icon-512-maskable.png', 'sizes' => '512x512', 'type' => 'image/png',     'purpose' => 'maskable'];
$icons[] = ['src' => $basePath . 'assets/icons/app-icon.svg',          'sizes' => 'any',     'type' => 'image/svg+xml', 'purpose' => 'any'];

$manifest = [
    'name'             => $org['name'],
    'short_name'       => $org['short_name'],
    'description'      => $org['description'] ?? ($org['name'] . ' - Platform Organisasi Mahasiswa'),
    'id'               => $basePath,
    'start_url'        => $basePath,
    'scope'            => $basePath,
    'display'          => 'standalone',
    'background_color' => $org['background_color'],
    'theme_color'      => $org['theme_color'],
    'orientation'      => 'portrait',
    'lang'             => 'id',
    'icons'            => $icons,
    'screenshots'      => [],
];

echo json_encode($manifest, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
