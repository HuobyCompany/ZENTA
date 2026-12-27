<?php
/**
 * Ormawa 2.0 - Unified REST API Controller (MySQL Powered)
 */
declare(strict_types=1);
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/drivers/WaBusinessDriver.php';
require_once __DIR__ . '/drivers/GatewayDriver.php';

$pdo = getDb();
$action = $_GET['action'] ?? '';
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$input = getJsonInput();
if ($method === 'POST') {
    $override = $_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'] ?? $_GET['_method'] ?? $input['_method'] ?? '';
    $override = strtoupper(trim((string)$override));
    if (in_array($override, ['PUT', 'DELETE', 'PATCH'], true)) {
        $method = $override;
    }
}

// Helper normalisasi nomor telepon agar tidak berawalan 0 saat masuk database
function normalizePhoneNumber(?string $phone): string {
    $digits = preg_replace('/[^0-9]/', '', (string)$phone);
    return ltrim($digits, '0');
}

// Helper normalisasi nomor untuk link wa.me (format internasional 62xxx)
function normalizeWaPhone(?string $phone): string {
    $digits = preg_replace('/[^0-9]/', '', (string)$phone);
    if ($digits === '') return '';
    if (str_starts_with($digits, '62')) return $digits;
    if (str_starts_with($digits, '0')) return '62' . substr($digits, 1);
    return '62' . $digits;
}

// Rate limit sederhana berbasis file untuk endpoint publik (anti brute-force verifikasi 4 digit)
function rateLimitAllow(string $bucket, int $maxAttempts = 10, int $windowSeconds = 300): bool {
    $dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'ormawa_rl';
    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    // Housekeeping: ~2% request membersihkan file rate-limit yang sudah kedaluwarsa
    if (random_int(1, 50) === 1) {
        foreach ((array)@glob($dir . DIRECTORY_SEPARATOR . '*.json') as $old) {
            if (is_file($old) && filemtime($old) < time() - 3600) @unlink($old);
        }
    }
    $file = $dir . DIRECTORY_SEPARATOR . md5($bucket) . '.json';
    $now = time();
    $data = ['count' => 0, 'reset' => $now + $windowSeconds];
    if (is_file($file)) {
        $raw = @file_get_contents($file);
        $decoded = $raw ? json_decode($raw, true) : null;
        if (is_array($decoded) && (int)($decoded['reset'] ?? 0) > $now) {
            $data = $decoded;
        }
    }
    if ((int)$data['count'] >= $maxAttempts) return false;
    $data['count'] = (int)$data['count'] + 1;
    @file_put_contents($file, json_encode($data), LOCK_EX);
    return true;
}

function clientIp(): string {
    return (string)($_SERVER['REMOTE_ADDR'] ?? 'cli');
}

// Helper generate 20-digit pure numeric receipt number
function generateReceiptNo(int $orgId, PDO $pdo): string {
    $orgPart = str_pad((string)($orgId % 1000), 3, '0', STR_PAD_LEFT);
    $yearPart = date('Y');
    $mdPart = date('md');
    $hmPart = date('Hi');
    do {
        $randPart = str_pad((string)random_int(1, 99999), 5, '0', STR_PAD_LEFT);
        $no = $orgPart . $yearPart . $mdPart . $hmPart . $randPart;
        $chk1 = $pdo->prepare('SELECT id FROM orders WHERE receipt_no = ?');
        $chk1->execute([$no]);
        $chk2 = $pdo->prepare('SELECT id FROM billing_payments WHERE receipt_no = ?');
        $chk2->execute([$no]);
    } while ($chk1->fetch() || $chk2->fetch());
    return $no;
}

// Engine Recurring Billing Otomatis (1-12 bulan / 1-4 minggu)
// Wrapper dengan MySQL named lock: mencegah 2 request konkuren menjalankan
// proses tagihan berulang bersamaan dan membuat billing_items ganda
function processRecurringBilling(PDO $pdo, int $orgId): array {
    $lockName = 'ormawa_recurring_' . $orgId;
    $got = (int)$pdo->query('SELECT GET_LOCK(' . $pdo->quote($lockName) . ', 5)')->fetchColumn();
    if ($got !== 1) {
        return ['generated_count' => 0, 'skipped' => 'concurrent_run'];
    }
    try {
        return processRecurringBillingInner($pdo, $orgId);
    } finally {
        $pdo->query('SELECT RELEASE_LOCK(' . $pdo->quote($lockName) . ')');
    }
}

function processRecurringBillingInner(PDO $pdo, int $orgId): array {
    $today = date('Y-m-d');
    $st = $pdo->prepare('SELECT * FROM billing_schedules WHERE organization_id = ? AND is_active = 1 AND next_run_date <= ?');
    $st->execute([$orgId, $today]);
    $schedules = $st->fetchAll();
    
    $generatedCount = 0;
    
    foreach ($schedules as $sched) {
        $schedId = (int)$sched['id'];
        $amount = (float)$sched['amount'];
        $title = $sched['title'];
        $notes = $sched['notes'] ?: '';
        $typeId = $sched['billing_type_id'] ?: 1;
        $dueDays = (int)($sched['due_days_offset'] ?: 7);
        $dueDate = date('Y-m-d', strtotime("+{$dueDays} days"));
        
        // Ambil semua anggota aktif
        $memSt = $pdo->prepare('SELECT m.id, m.person_id, p.full_name, p.phone FROM members m LEFT JOIN persons p ON p.id = m.person_id WHERE m.organization_id = ? AND m.status = "active"');
        $memSt->execute([$orgId]);
        $activeMembers = $memSt->fetchAll();
        
        $cycleLabel = $title . ' (' . date('d M Y') . ')';
        
        foreach ($activeMembers as $m) {
            $memberId = (int)$m['id'];
            
            // Cek apakah sudah pernah dibuat tagihan dengan label yang sama hari ini untuk member ini (idempotent)
            $chk = $pdo->prepare('SELECT id FROM billing_items WHERE organization_id = ? AND member_id = ? AND label = ? LIMIT 1');
            $chk->execute([$orgId, $memberId, $cycleLabel]);
            if ($chk->fetch()) continue;
            
            $insItem = $pdo->prepare('
                INSERT INTO billing_items (organization_id, member_id, billing_type_id, label, amount, notes, due_date, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, "belum_bayar", NOW(), NOW())
            ');
            $insItem->execute([$orgId, $memberId, $typeId, $cycleLabel, $amount, $notes, $dueDate]);
            $newBillId = (int)$pdo->lastInsertId();
            $generatedCount++;
            
            // In-app notifikasi
            $pdo->prepare('
                INSERT INTO notifications (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type)
                VALUES (?, "member", ?, ?, ?, "payment", "billing", ?, "#/anggota/kas", 0, NOW(), "system")
            ')->execute([$orgId, $memberId, "Tagihan Kas Baru: {$cycleLabel}", "Tagihan iuran sebesar Rp " . number_format($amount, 0, ',', '.') . " telah diterbitkan. Jatuh tempo: {$dueDate}." . ($notes ? " Catatan: {$notes}" : ""), $newBillId]);
        }
        
        // Hitung next_run_date berikutnya dan pastikan maju melewati hari ini agar tidak memicu ulang di refresh berikutnya
        $unit = $sched['frequency_unit']; // 'minggu' or 'bulan'
        $interval = max(1, (int)$sched['frequency_interval']);
        $stepStr = $unit === 'minggu' ? "+{$interval} week" : "+{$interval} month";
        $nextRun = date('Y-m-d', strtotime("{$sched['next_run_date']} {$stepStr}"));
        $guard = 0;
        while (strtotime($nextRun) <= strtotime($today) && $guard < 60) {
            $nextRun = date('Y-m-d', strtotime("{$nextRun} {$stepStr}"));
            $guard++;
        }

        $up = $pdo->prepare('UPDATE billing_schedules SET last_generated_at = NOW(), next_run_date = ?, updated_at = NOW() WHERE id = ?');
        $up->execute([$nextRun, $schedId]);
    }
    
    return ['generated_count' => $generatedCount];
}

function sendWaBusinessNotification(array $org, string $to, string $message): array {
    return WaBusinessDriver::send($org, $to, $message);
}

// Helper deteksi HTTPS (termasuk di belakang Cloudflare / Reverse Proxy)
function isHttpsRequest(): bool {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') return true;
    if (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') return true;
    if (str_contains(strtolower((string)($_SERVER['HTTP_CF_VISITOR'] ?? '')), '"https"')) return true;
    return false;
}

// Helper cookie sesi HttpOnly + SameSite=Lax
function setAuthSessionCookie(string $cookieName, string $token, int $ttlSeconds): void {
    if (php_sapi_name() === 'cli') return;
    // Di host publik selalu Secure (HTTPS dipaksa .htaccess); di localhost ikuti deteksi HTTPS
    $hostOnly = explode(':', (string)($_SERVER['HTTP_HOST'] ?? ''))[0];
    $isLocal = in_array($hostOnly, ['localhost', '127.0.0.1'], true);
    setcookie($cookieName, $token, [
        'expires'  => time() + $ttlSeconds,
        'path'     => '/',
        'secure'   => $isLocal ? isHttpsRequest() : true,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function clearAuthSessionCookie(string $cookieName): void {
    if (php_sapi_name() === 'cli') return;
    setcookie($cookieName, '', [
        'expires'  => time() - 3600,
        'path'     => '/',
        'secure'   => isHttpsRequest(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

// Helper sanitasi sel CSV terhadap Formula Injection (CWE-1236)
function sanitizeCsvCell(mixed $val): string|int|float {
    if (is_int($val) || is_float($val)) return $val;
    $str = (string)$val;
    if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str)) {
        return "'" . $str;
    }
    return $str;
}

// Helper validasi path upload lokal (mencegah path traversal & injeksi URL eksternal)
function sanitizeLocalUploadPath(?string $path, array $allowedSubdirs = [], array $allowedSpecial = []): ?string {
    $path = trim((string)$path);
    if ($path === '') return null;
    if (in_array($path, $allowedSpecial, true)) return $path;
    if (str_contains($path, '..') || str_contains($path, '\\') || preg_match('/[\x00-\x1F]/', $path)) {
        return null;
    }
    $clean = ltrim($path, '/');
    if (!str_starts_with($clean, 'uploads/')) return null;
    if (!empty($allowedSubdirs)) {
        $parts = explode('/', $clean);
        if (count($parts) < 3 || !in_array($parts[1], $allowedSubdirs, true)) {
            return null;
        }
    }
    return $clean;
}

// Helper sinkronisasi manifest.webmanifest statis agar PWA bebas blokir anti-bot PHP di InfinityFree
function syncStaticManifest(PDO $pdo, int $orgId): void {
    try {
        $stmt = $pdo->prepare('SELECT name, short_name, logo, primary_color, background_color FROM organizations WHERE id = ? LIMIT 1');
        $stmt->execute([$orgId]);
        $row = $stmt->fetch();
        if (!$row) return;

        $icons = [];
        if (!empty($row['logo'])) {
            $relLogo = ltrim((string)$row['logo'], '/');
            $logoFile = dirname(__DIR__) . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relLogo);
            $imgInfo = is_file($logoFile) ? @getimagesize($logoFile) : false;
            if ($imgInfo && !empty($imgInfo[0]) && !empty($imgInfo[1]) && !empty($imgInfo['mime'])) {
                $icons[] = [
                    'src'     => $relLogo,
                    'sizes'   => $imgInfo[0] . 'x' . $imgInfo[1],
                    'type'    => $imgInfo['mime'],
                    'purpose' => 'any',
                ];
            }
        }
        $icons[] = ['src' => 'assets/icons/icon-192.png',          'sizes' => '192x192', 'type' => 'image/png',     'purpose' => 'any'];
        $icons[] = ['src' => 'assets/icons/icon-512.png',          'sizes' => '512x512', 'type' => 'image/png',     'purpose' => 'any'];
        $icons[] = ['src' => 'assets/icons/icon-512-maskable.png', 'sizes' => '512x512', 'type' => 'image/png',     'purpose' => 'maskable'];
        $icons[] = ['src' => 'assets/icons/app-icon.svg',          'sizes' => 'any',     'type' => 'image/svg+xml', 'purpose' => 'any'];

        $name = trim((string)($row['name'] ?? '')) ?: 'Ormawa 2.0';
        $shortName = trim((string)($row['short_name'] ?? '')) ?: 'Ormawa';
        $manifest = [
            'name'                        => $name,
            'short_name'                  => $shortName,
            'description'                 => $name . ' - Platform Organisasi Mahasiswa Mobile-First',
            'id'                          => './',
            'start_url'                   => './',
            'scope'                       => './',
            'display'                     => 'standalone',
            'background_color'            => $row['background_color'] ?: '#F6F7FB',
            'theme_color'                 => $row['primary_color'] ?: '#2347E0',
            'orientation'                 => 'portrait',
            'lang'                        => 'id',
            'prefer_related_applications' => false,
            'icons'                       => $icons,
        ];
        $target = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'manifest.webmanifest';
        @file_put_contents($target, json_encode($manifest, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
    } catch (Throwable $e) {
        // Jangan gagalkan request utama bila penulisan file statis gagal
    }
}

// Helper cek akses pesanan toko (anggota pemilik, admin produk, atau guest terverifikasi 4 digit HP)
function verifyOrderAccess(PDO $pdo, array $order, string $providedPhone = '', bool $usedOrderCode = false): void {
    $admin = getActiveAdmin($pdo);
    if ($admin) {
        $perms = getAdminPermissions($pdo, (int)$admin['id'], !empty($admin['is_super_admin']));
        if (in_array('produk', $perms, true) || in_array('kas', $perms, true)) {
            return;
        }
    }
    $member = getActiveMember($pdo);
    if ($member && !empty($order['member_id']) && (int)$order['member_id'] === (int)$member['id']) {
        return;
    }
    if (!empty($order['member_id'])) {
        jsonError('Akses ditolak: Anda tidak memiliki akses ke pesanan ini', 403);
    }
    if (!$usedOrderCode) {
        jsonError('Akses ditolak: Gunakan kode pesanan dan verifikasi nomor WhatsApp', 403);
    }
    if (!rateLimitAllow('orderverify:' . clientIp() . ':' . (int)$order['id'], 10, 300)) {
        jsonError('Terlalu banyak percobaan verifikasi. Silakan coba lagi beberapa menit.', 429);
    }
    $cleanInputPhone = preg_replace('/[^0-9]/', '', $providedPhone);
    $cleanBuyerPhone = preg_replace('/[^0-9]/', '', (string)($order['buyer_phone'] ?? ''));
    if ($cleanInputPhone === '' || $cleanBuyerPhone === '' || substr($cleanBuyerPhone, -4) !== substr($cleanInputPhone, -4)) {
        jsonError('Verifikasi 4 digit terakhir nomor WhatsApp pembeli diperlukan', 403);
    }
}

// Proyeksi kolom order yang aman diekspos ke endpoint publik (tanpa IP, gateway id, dsb.)
function publicOrderProjection(array $order): array {
    $allowed = [
        'id', 'member_id', 'order_code', 'buyer_name', 'buyer_email', 'buyer_phone',
        'shipping_address', 'notes', 'subtotal', 'total', 'payment_method', 'proof_path',
        'reject_reason', 'cancel_reason', 'shipping_note', 'status', 'receipt_no',
        'paid_at', 'shipped_at', 'completed_at', 'created_at', 'updated_at',
    ];
    $out = [];
    foreach ($allowed as $k) {
        if (array_key_exists($k, $order)) $out[$k] = $order[$k];
    }
    return $out;
}

// Helper token (Cookie HttpOnly utama, fallback Bearer/X-Auth-Token Header)
function getAuthToken(string $cookieName = ''): string {
    if ($cookieName !== '' && !empty($_COOKIE[$cookieName]) && is_string($_COOKIE[$cookieName])) {
        return trim($_COOKIE[$cookieName]);
    }
    $headers = function_exists('getallheaders') ? getallheaders() : [];
    $auth = $headers['Authorization'] ?? $headers['authorization'] ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? '');
    if (preg_match('/Bearer\s+(\S+)/', $auth, $m)) {
        return $m[1];
    }
    // Fallback untuk hosting yang memblokir header Authorization (InfinityFree, dll)
    $xAuth = $headers['X-Auth-Token'] ?? $headers['x-auth-token'] ?? ($_SERVER['HTTP_X_AUTH_TOKEN'] ?? '');
    if ($xAuth) {
        return $xAuth;
    }
    return '';
}

// Helper aman upload gambar base64 dengan verifikasi MIME binary sesungguhnya
function processBase64Upload(string $base64String, string $subDir, string $prefix): ?string {
    if (!str_starts_with($base64String, 'data:image/')) {
        return null;
    }
    $parts = explode(',', $base64String, 2);
    if (count($parts) !== 2) return null;
    $data = base64_decode($parts[1], true);
    if ($data === false || strlen($data) === 0) return null;

    // Proteksi batas ukuran file (maksimal 5MB)
    if (strlen($data) > 5 * 1024 * 1024) {
        return null;
    }

    // Validasi MIME type murni dari binary buffer
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $realMime = $finfo->buffer($data);
    $allowedMimes = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
    ];
    if (!isset($allowedMimes[$realMime])) {
        return null;
    }

    $ext = $allowedMimes[$realMime];
    $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . $subDir;
    if (!is_dir($targetDir)) {
        mkdir($targetDir, 0755, true);
    }
    $filename = $prefix . '_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    if (file_put_contents($targetDir . DIRECTORY_SEPARATOR . $filename, $data) === false) {
        return null;
    }
    return 'uploads/' . $subDir . '/' . $filename;
}

function processRegistrationUpload(string $inputData, string $originalName = ''): ?array {
    $data = '';
    if (str_contains($inputData, ';base64,')) {
        $parts = explode(';base64,', $inputData, 2);
        $data = base64_decode($parts[1], true);
    } else {
        $data = base64_decode($inputData, true);
    }
    if ($data === false || strlen($data) === 0) return null;

    // Batas file pendaftaran 10MB
    if (strlen($data) > 10 * 1024 * 1024) return null;

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $realMime = $finfo->buffer($data);

    $allowedMimes = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
        'application/pdf' => 'pdf',
        'application/msword' => 'doc',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
        'application/zip' => 'zip'
    ];

    if (!isset($allowedMimes[$realMime])) {
        return null;
    }
    $ext = $allowedMimes[$realMime];

    $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'registration';
    if (!is_dir($targetDir)) {
        mkdir($targetDir, 0755, true);
    }

    $safeBase = preg_replace('/[^a-zA-Z0-9_\-]/', '_', pathinfo($originalName, PATHINFO_FILENAME));
    if (!$safeBase) $safeBase = 'berkas';
    $filename = 'reg_' . substr($safeBase, 0, 20) . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;

    if (file_put_contents($targetDir . DIRECTORY_SEPARATOR . $filename, $data) === false) {
        return null;
    }

    return [
        'path' => 'uploads/registration/' . $filename,
        'name' => $originalName ?: $filename,
        'size' => strlen($data),
        'mime' => $realMime
    ];
}

function getActiveAdmin(PDO $pdo): ?array {
    $token = getAuthToken('ormawa_admin_token');
    if (!$token) return null;
    $stmt = $pdo->prepare('
        SELECT u.* FROM admin_users u 
        JOIN admin_sessions s ON s.admin_id = u.id 
        WHERE s.token = ? AND s.expires_at > NOW() AND u.is_active = 1
    ');
    $stmt->execute([$token]);
    $admin = $stmt->fetch();
    return $admin ?: null;
}

function getAdminPermissions(PDO $pdo, int $adminId, bool $isSuperAdmin): array {
    $stmt = $pdo->prepare('SELECT feature_key FROM admin_feature_permissions WHERE admin_id = ? AND can_view = 1');
    $stmt->execute([$adminId]);
    $perms = $stmt->fetchAll(PDO::FETCH_COLUMN) ?: [];
    // Kompatibilitas akun bawaan lama yang belum memiliki baris izin di admin_feature_permissions
    if (empty($perms) && $isSuperAdmin) {
        $chkAny = $pdo->prepare('SELECT 1 FROM admin_feature_permissions WHERE admin_id = ? LIMIT 1');
        $chkAny->execute([$adminId]);
        if (!$chkAny->fetchColumn()) {
            $allStmt = $pdo->query('SELECT feature_key FROM dashboard_features');
            return $allStmt->fetchAll(PDO::FETCH_COLUMN) ?: [];
        }
    }
    return $perms;
}

function requireAdminPermission(PDO $pdo, array $admin, string $featureKey): void {
    $perms = getAdminPermissions($pdo, (int)$admin['id'], !empty($admin['is_super_admin']));
    if (!in_array($featureKey, $perms, true)) {
        jsonError('Akses ditolak: Anda tidak memiliki izin untuk fitur ' . $featureKey, 403);
    }
}

// Cek izin can_edit untuk sebuah fitur (untuk aksi sensitif seperti descriptor biometrik)
function adminHasFeatureEdit(PDO $pdo, array $admin, string $featureKey): bool {
    $adminId = (int)$admin['id'];
    $st = $pdo->prepare('SELECT can_edit FROM admin_feature_permissions WHERE admin_id = ? AND feature_key = ? LIMIT 1');
    $st->execute([$adminId, $featureKey]);
    $v = $st->fetchColumn();
    if ($v !== false) return (int)$v === 1;
    // Super admin tanpa baris izin sama sekali dianggap punya semua izin (konsisten getAdminPermissions)
    if (!empty($admin['is_super_admin'])) {
        $chk = $pdo->prepare('SELECT 1 FROM admin_feature_permissions WHERE admin_id = ? LIMIT 1');
        $chk->execute([$adminId]);
        return !$chk->fetchColumn();
    }
    return false;
}

function countOtherActiveAdminManagers(PDO $pdo, int $orgId, int $excludeAdminId): int {
    $st = $pdo->prepare('
        SELECT COUNT(DISTINCT u.id)
        FROM admin_users u
        LEFT JOIN admin_feature_permissions p ON p.admin_id = u.id AND p.can_view = 1
        WHERE u.organization_id = ? AND u.id != ? AND u.is_active = 1
          AND (
            p.feature_key = "admin_users"
            OR (u.is_super_admin = 1 AND NOT EXISTS (SELECT 1 FROM admin_feature_permissions p2 WHERE p2.admin_id = u.id))
          )
    ');
    $st->execute([$orgId, $excludeAdminId]);
    return (int)$st->fetchColumn();
}

function getActiveMember(PDO $pdo): ?array {
    $token = getAuthToken('ormawa_member_token');
    if (!$token) return null;
    $stmt = $pdo->prepare('
        SELECT m.*, p.full_name as name, p.nim, p.email, p.phone, p.faculty_name as faculty, 
               p.prodi_name as major, p.photo_path as photo, p.batch_year as year,
               COALESCE(pa.position_label, pos.title, "Anggota") as jabatan,
               pa.position_id,
               sg.name as divisi,
               sg.id as group_id
        FROM members m
        JOIN member_sessions s ON s.member_id = m.id
        LEFT JOIN persons p ON p.id = m.person_id
        LEFT JOIN position_assignments pa ON pa.member_id = m.id AND pa.is_active = 1
        LEFT JOIN positions pos ON pos.id = pa.position_id
        LEFT JOIN structure_groups sg ON sg.id = pos.group_id
        WHERE s.id = ? AND s.expires_at > NOW() AND m.deleted_at IS NULL AND m.status = "active"
    ');
    $stmt->execute([$token]);
    $member = $stmt->fetch();
    return $member ?: null;
}

function notifyMember(
    PDO $pdo,
    int $orgId,
    int $memberId,
    string $title,
    string $body,
    string $type = 'info',
    string $entityType = 'general',
    ?int $entityId = null,
    string $actionUrl = '#',
    string $createdByType = 'system',
    ?int $createdById = null
): void {
    if ($orgId <= 0 || $memberId <= 0) return;
    $validTypes = ['info', 'warning', 'success', 'event', 'meeting', 'payment', 'announcement'];
    $validEntities = ['order', 'billing', 'event', 'announcement', 'profile', 'general'];
    $validCreators = ['system', 'admin'];
    if (!in_array($type, $validTypes, true)) $type = 'info';
    if (!in_array($entityType, $validEntities, true)) $entityType = 'general';
    if (!in_array($createdByType, $validCreators, true)) $createdByType = 'system';

    $pdo->prepare('
        INSERT INTO notifications
        (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
        VALUES (?, "member", ?, ?, ?, ?, ?, ?, ?, 0, NOW(), ?, ?)
    ')->execute([$orgId, $memberId, $title, $body, $type, $entityType, $entityId, $actionUrl, $createdByType, $createdById]);
}

function notifyActiveMembers(
    PDO $pdo,
    int $orgId,
    string $title,
    string $body,
    string $type = 'info',
    string $entityType = 'general',
    ?int $entityId = null,
    string $actionUrl = '#',
    string $createdByType = 'admin',
    ?int $createdById = null
): void {
    if ($orgId <= 0) return;
    $validTypes = ['info', 'warning', 'success', 'event', 'meeting', 'payment', 'announcement'];
    $validEntities = ['order', 'billing', 'event', 'announcement', 'profile', 'general'];
    $validCreators = ['system', 'admin'];
    if (!in_array($type, $validTypes, true)) $type = 'info';
    if (!in_array($entityType, $validEntities, true)) $entityType = 'general';
    if (!in_array($createdByType, $validCreators, true)) $createdByType = 'admin';

    $pdo->prepare('
        INSERT INTO notifications
        (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
        SELECT ?, "member", m.id, ?, ?, ?, ?, ?, ?, 0, NOW(), ?, ?
        FROM members m
        WHERE m.organization_id = ? AND m.status = "active" AND m.deleted_at IS NULL
    ')->execute([$orgId, $title, $body, $type, $entityType, $entityId, $actionUrl, $createdByType, $createdById, $orgId]);
}

function getActiveOrg(PDO $pdo): array {
    $stmt = $pdo->prepare('SELECT * FROM organizations WHERE status = "active" ORDER BY id ASC LIMIT 1');
    $stmt->execute();
    $org = $stmt->fetch();
    if (!$org) {
        $org = [
            'id' => 1,
            'name' => 'BEM Universitas Contoh',
            'short_name' => 'BEM',
            'slug' => 'bem-contoh',
            'description' => 'Badan Eksekutif Mahasiswa',
            'primary_color' => '#2347E0',
            'accent_color' => '#F59E0B',
            'background_color' => '#F6F7FB',
            'text_color' => '#0F1B3D',
            'labels' => '{}',
            'features' => '{"events":true,"structure":true,"gallery":true,"join":true,"about":true,"contact":true,"login":true}',
            'home_sections' => '["hero","stats","about_preview","events_upcoming","leadership_preview","gallery_preview","cta_join"]'
        ];
    }
    return $org;
}

function getOrgLabels(array $org): array {
    $raw = $org['labels'] ?? '{}';
    $labels = is_array($raw) ? $raw : (json_decode((string)$raw, true) ?: []);
    $level = (($labels['education_level'] ?? 'university') === 'school') ? 'school' : 'university';

    $defaults = $level === 'school' ? [
        'education_level' => 'school',
        'institution_label' => 'Sekolah',
        'student_id_label' => 'NIS',
        'student_id_full' => 'Nomor Induk Siswa (NIS / NISN)',
        'faculty_label' => 'Jurusan',
        'major_label' => 'Kelas',
        'member_type_label' => 'Siswa',
        'batch_label' => 'Tahun Masuk',
        'card_photo_label' => 'Kartu Pelajar',
        'org_type_label' => 'Organisasi Siswa'
    ] : [
        'education_level' => 'university',
        'institution_label' => 'Kampus',
        'student_id_label' => 'NIM',
        'student_id_full' => 'Nomor Induk Mahasiswa (NIM / NPM)',
        'faculty_label' => 'Fakultas',
        'major_label' => 'Program Studi',
        'member_type_label' => 'Mahasiswa',
        'batch_label' => 'Angkatan',
        'card_photo_label' => 'KTM',
        'org_type_label' => 'Organisasi Mahasiswa'
    ];

    foreach ($defaults as $k => $v) {
        if (!isset($labels[$k]) || trim((string)$labels[$k]) === '') {
            $labels[$k] = $v;
        }
    }
    return $labels;
}

function getOrgLabel(array $labels, string $key, string $fallback = ''): string {
    $val = $labels[$key] ?? '';
    return trim((string)$val) !== '' ? trim((string)$val) : $fallback;
}

try {
    switch ($action) {
        // ==========================================
        // 0. PUBLIC - ORGANIZATION DATA
        // ==========================================
        case 'organization':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            // Cek member atau admin session untuk menentukan apakah internal events boleh tampil
            $activeMember = getActiveMember($pdo);
            $activeAdmin = getActiveAdmin($pdo);
            $includeInternal = $activeMember || $activeAdmin;

            // Fetch active events (exclude internal unless member logged in)
            $evStmt = $pdo->prepare('
                SELECT e.*,
                       (SELECT COUNT(*) FROM event_participants ep
                        WHERE ep.event_id = e.id
                          AND ep.status != "ditolak"
                          AND ep.payment_status NOT IN ("ditolak", "dibatalkan")) as registered_count
                FROM events e
                WHERE e.organization_id = ? AND e.status != "draft" AND e.deleted_at IS NULL
                  ' . ($includeInternal ? '' : 'AND e.category_type != "internal"') . '
                ORDER BY e.event_date ASC
            ');
            $evStmt->execute([$orgId]);
            $events = $evStmt->fetchAll();
            foreach ($events as &$ev) {
                $ev['date'] = $ev['event_date'];
                $ev['startDate'] = $ev['event_date'];
                $ev['endDate'] = $ev['end_date'] ?: $ev['event_date'];
                $ev['time'] = $ev['start_time']
                    ? substr($ev['start_time'], 0, 5) . ($ev['end_time'] ? ' - ' . substr($ev['end_time'], 0, 5) : '')
                    : '';
                $ev['category'] = $ev['category_tag'] ?: 'Program Kerja';
                $ev['poster'] = $ev['poster_path'];
                $ev['sponsors'] = json_decode($ev['sponsor_logos'] ?: '[]', true);
                $ev['price'] = (float)($ev['price'] ?? 0);
                $ev['capacity'] = $ev['capacity'] !== null ? (int)$ev['capacity'] : null;
                $ev['registered_count'] = (int)($ev['registered_count'] ?? 0);
                $ev['require_approval'] = !empty($ev['require_approval']);
            }

            // Fetch active announcements
            $annStmt = $pdo->prepare('SELECT * FROM announcements WHERE organization_id = ? AND is_public = 1 ORDER BY created_at DESC');
            $annStmt->execute([$orgId]);
            $announcements = $annStmt->fetchAll();

            // Fetch published articles
            $artStmt = $pdo->prepare('SELECT * FROM articles WHERE organization_id = ? AND status = "published" ORDER BY created_at DESC, id DESC');
            $artStmt->execute([$orgId]);
            $rawArticles = $artStmt->fetchAll();
            $articles = array_map(function($a) use ($org) {
                $imgs = json_decode($a['images'] ?? '[]', true);
                if (!is_array($imgs)) $imgs = [];
                $caption = trim($a['caption'] ?? '');
                $paragraphs = array_values(array_filter(array_map('trim', preg_split('/\r?\n+/', $caption))));
                $summary = mb_strlen($caption) > 160 ? mb_substr($caption, 0, 157) . '...' : $caption;
                return [
                    'id' => (string)$a['id'],
                    'slug' => $a['slug'] ?? '',
                    'title' => $a['title'] ?? '',
                    'category' => !empty($a['tags']) ? (preg_split('/[\s,#]+/', trim($a['tags'], " \t\n\r\0\x0B,#"))[0] ?? 'Berita') : 'Berita',
                    'tags' => trim(preg_replace('/[\s,#]+/', ' ', $a['tags'] ?? '')),
                    'date' => !empty($a['created_at']) ? date('d M Y', strtotime($a['created_at'])) : '',
                    'publishedAt' => !empty($a['created_at']) ? date('d M Y, H:i', strtotime($a['created_at'])) . ' WIB' : 'Terbaru',
                    'summary' => $summary,
                    'content' => $caption,
                    'paragraphs' => $paragraphs,
                    'cover' => $imgs[0] ?? '',
                    'images' => $imgs,
                    'author' => $a['author_name'] ?: ($org['short_name'] ?? 'Redaksi'),
                    'publisher' => $org['short_name'] ?? 'Redaksi Ormawa',
                    'likesCount' => (int)($a['likes_count'] ?? 0)
                ];
            }, $rawArticles);

            // Fetch gallery albums with their photos
            $galStmt = $pdo->prepare('SELECT * FROM gallery_albums WHERE organization_id = ? AND is_public = 1 ORDER BY sort_order ASC, id DESC');
            $galStmt->execute([$orgId]);
            $gallery = $galStmt->fetchAll();
            $giStmt = $pdo->prepare('SELECT * FROM gallery_items WHERE album_id = ? ORDER BY sort_order ASC, id ASC');
            foreach ($gallery as &$alb) {
                $giStmt->execute([(int)$alb['id']]);
                $items = $giStmt->fetchAll();
                $alb['photos'] = array_map(function($it) {
                    return [
                        'id' => (string)$it['id'],
                        'url' => $it['file_path'],
                        'caption' => $it['caption'] ?: ''
                    ];
                }, $items);
                $alb['items'] = $alb['photos'];
            }
            unset($alb);

            // Fetch published products for store
            $prodStmt = $pdo->prepare('SELECT * FROM products WHERE organization_id = ? AND status = "published" ORDER BY sort_order ASC, id DESC');
            $prodStmt->execute([$orgId]);
            $products = $prodStmt->fetchAll();
            foreach ($products as &$p) {
                $p['price'] = (float)$p['price'];
                $p['stock'] = isset($p['stock']) ? (int)$p['stock'] : 99;
                $p['soldCount'] = (int)($p['sold_count'] ?? 0);
                $p['image_path'] = $p['image'] ?? '';
                $p['status'] = !empty($p['is_preorder']) ? 'Pre-Order' : 'Ready';
                $p['variations'] = json_decode($p['variations'] ?: '{}', true);
            }

            // Fetch public structure & periods
            $termStmt = $pdo->prepare('SELECT * FROM organization_terms WHERE organization_id = ? ORDER BY is_active DESC, id DESC');
            $termStmt->execute([$orgId]);
            $terms = $termStmt->fetchAll();

            $periods = [];
            foreach ($terms as $t) {
                $termId = (int)$t['id'];

                $groupStmt = $pdo->prepare('
                    SELECT * FROM structure_groups 
                    WHERE organization_id = ? AND (term_id = ? OR term_id IS NULL) AND is_public = 1
                    ORDER BY sort_order ASC, id ASC
                ');
                $groupStmt->execute([$orgId, $termId]);
                $groups = $groupStmt->fetchAll();

                $assignStmt = $pdo->prepare('
                    SELECT pa.id as assignment_id, pa.position_label, pa.position_id, pa.member_id,
                           pos.group_id, pos.title as pos_title, pos.level as pos_level,
                           p.id as person_id, p.full_name, p.nim, p.faculty_name, p.prodi_name, p.photo_path, p.phone
                    FROM position_assignments pa
                    JOIN positions pos ON pos.id = pa.position_id
                    LEFT JOIN members m ON m.id = pa.member_id
                    LEFT JOIN persons p ON p.id = COALESCE(pa.person_id, m.person_id)
                    WHERE pa.organization_id = ? AND pa.term_id = ? AND pa.is_active = 1 AND pa.is_public = 1
                    ORDER BY pos.sort_order ASC, pa.id ASC
                ');
                $assignStmt->execute([$orgId, $termId]);
                $assignments = $assignStmt->fetchAll();

                $groupMembers = [];
                foreach ($assignments as $a) {
                    $gid = (int)$a['group_id'];
                    if (!isset($groupMembers[$gid])) {
                        $groupMembers[$gid] = [];
                    }

                    $role = $a['position_label'] ?: $a['pos_title'];
                    $isCore = (
                        (int)$a['pos_level'] <= 1 ||
                        stripos($role, 'Presiden') !== false ||
                        stripos($role, 'Ketua') !== false ||
                        stripos($role, 'Sekretaris') !== false ||
                        stripos($role, 'Bendahara') !== false ||
                        stripos($role, 'Wakil') !== false
                    );

                    $groupMembers[$gid][] = [
                        'id' => (string)($a['member_id'] ?: $a['person_id'] ?: $a['assignment_id']),
                        'name' => $a['full_name'] ?: 'Anggota',
                        'role' => $role,
                        'avatar' => $a['photo_path'] ?: null,
                        'isCore' => (bool)$isCore,
                        'studyProgram' => $a['prodi_name'] ?: ($a['faculty_name'] ?: ''),
                        'faculty' => $a['faculty_name'] ?: '',
                        'nim' => $a['nim'] ?: '',
                        'bio' => '',
                        'contact' => [
                            'whatsapp' => '',
                            'instagram' => ''
                        ]
                    ];
                }

                $divisions = [];
                foreach ($groups as $g) {
                    $gid = (int)$g['id'];
                    $members = $groupMembers[$gid] ?? [];
                    if (!empty($members)) {
                        $divisions[] = [
                            'id' => (string)$g['id'],
                            'name' => $g['name'],
                            'description' => $g['description'] ?: '',
                            'members' => $members
                        ];
                    }
                }

                if (!empty($divisions)) {
                    $periods[] = [
                        'id' => $t['slug'] ?: (string)$t['id'],
                        'name' => $t['name'],
                        'cabinetName' => $org['short_name'] ? ($org['short_name'] . ' ' . $t['name']) : 'Struktur Organisasi',
                        'startDate' => $t['start_date'],
                        'endDate' => $t['end_date'],
                        'divisions' => $divisions
                    ];
                }
            }

            $features = is_string($org['features'] ?? null) ? json_decode($org['features'], true) : ($org['features'] ?? []);
            $homeSections = is_string($org['home_sections'] ?? null) ? json_decode($org['home_sections'], true) : ($org['home_sections'] ?? []);
            $labels = is_string($org['labels'] ?? null) ? json_decode($org['labels'], true) : ($org['labels'] ?? []);

            $orgData = [
                'meta' => [
                    'name' => $org['name'] ?? 'Organization',
                    'shortName' => $org['short_name'] ?? 'Org',
                    'logo' => $org['logo'] ?? '',
                    'banner' => $org['banner'] ?? '',
                    'heroImage' => $org['banner'] ?? '',
                    'campus' => $labels['campus'] ?? 'Kampus',
                    'tagline' => $labels['tagline'] ?? '',
                    'faculties' => $labels['faculties'] ?? [],
                    'majors' => $labels['majors'] ?? [],
                    'faculty_majors' => $labels['faculty_majors'] ?? [],
                    'description' => $org['description'] ?? '',
                    'about' => $org['about'] ?? '',
                    'vision' => $org['vision'] ?? '',
                    'mission' => $org['mission'] ?? '',
                    'email' => $org['email'] ?? '',
                    'phone' => $org['phone'] ?? '',
                    'whatsapp' => $org['whatsapp'] ?? '',
                    'address' => $org['address'] ?? '',
                    'instagram' => $org['instagram'] ?? '',
                    'facebook' => $org['facebook'] ?? '',
                    'youtube' => $org['youtube'] ?? '',
                    'tiktok' => $org['tiktok'] ?? '',
                    'linkedin' => $org['linkedin'] ?? '',
                    'website' => $org['website'] ?? ''
                ],
                'branding' => [
                    'primaryColor' => $org['primary_color'] ?? '#2347E0',
                    'secondaryColor' => $org['secondary_color'] ?? '#5e5ce6',
                    'accentColor' => $org['accent_color'] ?? '#FFC53D',
                    'backgroundColor' => $org['background_color'] ?? '#F6F7FB',
                    'headerColor' => $org['header_color'] ?? '#FFFFFF',
                    'footerColor' => $org['footer_color'] ?? '#FFFFFF',
                    'iconColor' => $org['icon_color'] ?? ($org['primary_color'] ?? '#2347E0'),
                    'textColor' => $org['text_color'] ?? '#0F1B3D',
                    'fontFamily' => $org['font_family'] ?? 'Plus Jakarta Sans',
                    'buttonEffect' => $labels['button_effect'] ?? 'ripple',
                    'logo' => $org['logo'] ?? '',
                    'banner' => $org['banner'] ?? ''
                ],
                'labels' => (object)($labels ?: []),
                'features' => $features ?: [
                    'events' => true,
                    'structure' => true,
                    'gallery' => true,
                    'join' => true,
                    'finance' => true,
                    'market' => true,
                    'articles' => true,
                    'letters' => true,
                    'about' => true,
                    'contact' => true,
                    'login' => true
                ],
                'homeSections' => $homeSections ?: ['hero', 'stats', 'about_preview', 'events_upcoming', 'leadership_preview', 'gallery_preview', 'cta_join'],
                'periods' => $periods,
                'events' => $events,
                'gallery' => $gallery,
                'announcements' => $announcements,
                'articles' => $articles,
                'products' => $products,
                'treasury' => [
                    'payment_mode' => $org['payment_mode'] ?? (!empty($org['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa'),
                    'payment_gateway_enabled' => (bool)($org['payment_gateway_enabled'] ?? false),
                    'payment_gateway_provider' => $org['payment_gateway_provider'] ?? 'midtrans',
                    'payment_gateway_client_key' => $org['payment_gateway_client_key'] ?? '',
                    'payment_gateway_mode' => $org['payment_gateway_mode'] ?? 'sandbox',
                    'wa_business_provider' => $org['wa_business_provider'] ?? 'fonnte',
                    'whatsapp_admin' => $org['whatsapp_admin'] ?: ($org['whatsapp'] ?? ''),
                    'manual_qris_image' => $org['manual_qris_image'] ?? '',
                    'bank_info' => $org['bank_info'] ?? ''
                ]
            ];

            // Cek status formulir pendaftaran mahasiswa aktif
            $regFormStmt = $pdo->prepare('SELECT id, title, is_open, closed_message FROM registration_forms WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
            $regFormStmt->execute([$orgId]);
            $regForm = $regFormStmt->fetch();

            $orgLabels = getOrgLabels($org);
            $orgData['recruitment'] = [
                'isOpen' => $regForm ? (bool)$regForm['is_open'] : true,
                'title' => $regForm['title'] ?? ('Formulir Pendaftaran ' . getOrgLabel($orgLabels, 'member_type_label', 'Mahasiswa') . ' Baru'),
                'closedMessage' => $regForm['closed_message'] ?? 'Pendaftaran saat ini telah ditutup oleh pengurus. Terima kasih atas partisipasi Anda.'
            ];

            // Saldo kas publik terverifikasi
            $pubBalStmt = $pdo->prepare('
                SELECT COALESCE(SUM(CASE WHEN transaction_type = "income" THEN amount ELSE -amount END), 0)
                FROM finances
                WHERE organization_id = ? AND status = "verified"
            ');
            $pubBalStmt->execute([$orgId]);
            $pubBalance = (float)$pubBalStmt->fetchColumn();
            $orgData['finance'] = [
                'enabled' => ($features['finance'] ?? true) !== false,
                'balance' => $pubBalance
            ];

            jsonResponse(['success' => true, 'organization' => $orgData]);
            break;

        case 'faculties':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            $fStmt = $pdo->prepare('SELECT id, name FROM faculties WHERE organization_id = ? ORDER BY id ASC');
            $fStmt->execute([$orgId]);
            $faculties = $fStmt->fetchAll();

            $pStmt = $pdo->prepare('SELECT id, faculty_id, name FROM study_programs WHERE organization_id = ? ORDER BY id ASC');
            $pStmt->execute([$orgId]);
            $allProdi = $pStmt->fetchAll();

            $prodiByFaculty = [];
            foreach ($allProdi as $p) {
                $fid = (int)$p['faculty_id'];
                if (!isset($prodiByFaculty[$fid])) $prodiByFaculty[$fid] = [];
                $prodiByFaculty[$fid][] = $p;
            }

            foreach ($faculties as &$f) {
                $f['prodi'] = $prodiByFaculty[(int)$f['id']] ?? [];
            }
            unset($f);

            jsonResponse([
                'success' => true,
                'faculties' => $faculties
            ]);
            break;

        case 'prodi':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            $pStmt = $pdo->prepare('
                SELECT sp.id, sp.faculty_id, f.name AS faculty_name, sp.name, sp.name AS prodi_name 
                FROM study_programs sp 
                JOIN faculties f ON f.id = sp.faculty_id 
                WHERE sp.organization_id = ? 
                ORDER BY sp.faculty_id ASC, sp.id ASC
            ');
            $pStmt->execute([$orgId]);
            $prodis = $pStmt->fetchAll();

            jsonResponse([
                'success' => true,
                'prodi' => $prodis
            ]);
            break;

        case 'admin-organization-update':
            if ($method !== 'POST' && $method !== 'PUT') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'admin_users');

            $orgId = (int)$admin['organization_id'];

            $name = trim($input['name'] ?? '');
            $shortName = trim($input['short_name'] ?? '');
            $logo = sanitizeLocalUploadPath($input['logo'] ?? '', ['branding', 'logos']) ?? '';
            $banner = sanitizeLocalUploadPath($input['banner'] ?? '', ['branding', 'banners']) ?? '';
            $description = trim($input['description'] ?? '');
            $about = trim($input['about'] ?? '');
            $vision = trim($input['vision'] ?? '');
            $mission = trim($input['mission'] ?? '');

            $currStmt = $pdo->prepare('SELECT primary_color, secondary_color, accent_color, background_color, header_color, footer_color, icon_color, text_color, font_family FROM organizations WHERE id = ?');
            $currStmt->execute([$orgId]);
            $currOrg = $currStmt->fetch() ?: [];

            $primaryColor = trim($input['primary_color'] ?? ($currOrg['primary_color'] ?? '#2347E0'));
            $secondaryColor = trim($input['secondary_color'] ?? ($currOrg['secondary_color'] ?? '#5e5ce6'));
            $accentColor = trim($input['accent_color'] ?? ($currOrg['accent_color'] ?? '#FFC53D'));
            $backgroundColor = trim($input['background_color'] ?? ($currOrg['background_color'] ?? '#F6F7FB'));
            $headerColor = trim($input['header_color'] ?? ($currOrg['header_color'] ?? '#FFFFFF'));
            $footerColor = trim($input['footer_color'] ?? ($currOrg['footer_color'] ?? '#FFFFFF'));
            $iconColor = trim($input['icon_color'] ?? ($currOrg['icon_color'] ?? $primaryColor));
            $textColor = trim($input['text_color'] ?? ($currOrg['text_color'] ?? '#0F1B3D'));
            $fontFamily = trim($input['font_family'] ?? ($currOrg['font_family'] ?? 'Plus Jakarta Sans'));

            $email = trim($input['email'] ?? '');
            $phone = normalizePhoneNumber($input['phone'] ?? '');
            $whatsapp = normalizePhoneNumber($input['whatsapp'] ?? '');
            $address = trim($input['address'] ?? '');
            $instagram = trim($input['instagram'] ?? '');
            $facebook = trim($input['facebook'] ?? '');
            $youtube = trim($input['youtube'] ?? '');
            $tiktok = trim($input['tiktok'] ?? '');
            $linkedin = trim($input['linkedin'] ?? '');
            $website = trim($input['website'] ?? '');

            $labels = is_array($input['labels'] ?? null) ? $input['labels'] : [];
            if (isset($input['campus'])) $labels['campus'] = trim($input['campus']);
            if (isset($input['tagline'])) $labels['tagline'] = trim($input['tagline']);

            $features = is_array($input['features'] ?? null) ? $input['features'] : [];

            if (!$name || !$shortName) {
                jsonError('Nama lengkap dan nama singkat organisasi wajib diisi');
            }

            $upStmt = $pdo->prepare('
                UPDATE organizations 
                SET name = ?, short_name = ?, logo = ?, banner = ?, description = ?, about = ?, vision = ?, mission = ?,
                    primary_color = ?, secondary_color = ?, accent_color = ?, background_color = ?, header_color = ?, footer_color = ?, icon_color = ?, text_color = ?, font_family = ?,
                    email = ?, phone = ?, whatsapp = ?, address = ?,
                    instagram = ?, facebook = ?, youtube = ?, tiktok = ?, linkedin = ?, website = ?,
                    labels = ?, features = ?
                WHERE id = ?
            ');
            $upStmt->execute([
                $name, $shortName, $logo, $banner, $description, $about, $vision, $mission,
                $primaryColor, $secondaryColor, $accentColor, $backgroundColor, $headerColor, $footerColor, $iconColor, $textColor, $fontFamily,
                $email, $phone, $whatsapp, $address,
                $instagram, $facebook, $youtube, $tiktok, $linkedin, $website,
                json_encode($labels, JSON_UNESCAPED_UNICODE),
                json_encode($features, JSON_UNESCAPED_UNICODE),
                $orgId
            ]);

            // Sinkronisasi tabel relasional faculties dan study_programs
            if (isset($labels['faculty_majors']) && is_array($labels['faculty_majors'])) {
                try {
                    $delProdi = $pdo->prepare('DELETE FROM study_programs WHERE organization_id = ?');
                    $delProdi->execute([$orgId]);
                    $delFac = $pdo->prepare('DELETE FROM faculties WHERE organization_id = ?');
                    $delFac->execute([$orgId]);

                    $insFac = $pdo->prepare('INSERT INTO faculties (organization_id, name) VALUES (?, ?)');
                    $insSp = $pdo->prepare('INSERT INTO study_programs (organization_id, faculty_id, name) VALUES (?, ?, ?)');

                    foreach ($labels['faculty_majors'] as $facName => $prodiList) {
                        $facName = trim((string)$facName);
                        if (!$facName) continue;
                        $insFac->execute([$orgId, $facName]);
                        $newFid = (int)$pdo->lastInsertId();

                        if (is_array($prodiList)) {
                            foreach ($prodiList as $pName) {
                                $pName = trim((string)$pName);
                                if ($pName) {
                                    $insSp->execute([$orgId, $newFid, $pName]);
                                }
                            }
                        }
                    }
                } catch (\Throwable $e) {
                    // Abaikan galat sinkronisasi jika tabel belum dimigrasi
                }
            }

            syncStaticManifest($pdo, $orgId);

            jsonResponse([
                'success' => true,
                'message' => 'Pengaturan organisasi berhasil disimpan!'
            ]);
            break;

        case 'admin-theme-update':
            if ($method !== 'POST' && $method !== 'PUT') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'admin_users');

            $orgId = (int)$admin['organization_id'];
            $isHex = static fn(string $v): bool => (bool)preg_match('/^#[0-9A-Fa-f]{6}$/', $v);

            $primaryColor = trim($input['primary_color'] ?? '#2347E0');
            $accentColor = trim($input['accent_color'] ?? '#FFC53D');
            $backgroundColor = trim($input['background_color'] ?? '#F6F7FB');
            $headerColor = trim($input['header_color'] ?? '#FFFFFF');
            $footerColor = trim($input['footer_color'] ?? '#FFFFFF');
            $iconColor = trim($input['icon_color'] ?? $primaryColor);
            $fontFamily = trim($input['font_family'] ?? 'Plus Jakarta Sans');
            $allowedBtnEffects = ['none', 'ripple', 'liquid', 'squishy', 'jelly', 'glow', 'magnetic'];
            $buttonEffect = trim((string)($input['button_effect'] ?? 'ripple'));
            if (!in_array($buttonEffect, $allowedBtnEffects, true)) {
                $buttonEffect = 'ripple';
            }

            foreach ([$primaryColor, $accentColor, $backgroundColor, $headerColor, $footerColor, $iconColor] as $hex) {
                if (!$isHex($hex)) {
                    jsonError('Format warna harus berupa kode hex 6 digit (contoh: #2347E0)');
                }
            }

            // Simpan button_effect ke dalam kolom JSON labels tanpa perlu migrasi tabel baru
            $lblStmt = $pdo->prepare('SELECT labels FROM organizations WHERE id = ? LIMIT 1');
            $lblStmt->execute([$orgId]);
            $existingLabels = json_decode((string)($lblStmt->fetchColumn() ?: '{}'), true);
            if (!is_array($existingLabels)) $existingLabels = [];
            $existingLabels['button_effect'] = $buttonEffect;

            $upTheme = $pdo->prepare('
                UPDATE organizations
                SET primary_color = ?, accent_color = ?, background_color = ?, header_color = ?, footer_color = ?, icon_color = ?, font_family = ?, labels = ?
                WHERE id = ?
            ');
            $upTheme->execute([$primaryColor, $accentColor, $backgroundColor, $headerColor, $footerColor, $iconColor, $fontFamily, json_encode($existingLabels, JSON_UNESCAPED_UNICODE), $orgId]);

            syncStaticManifest($pdo, $orgId);

            jsonResponse([
                'success' => true,
                'message' => 'Tema & tampilan berhasil disimpan!'
            ]);
            break;

        case 'admin-upload-branding':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'admin_users');

            if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
                jsonError('File tidak ditemukan atau terjadi kesalahan saat upload');
            }

            $file = $_FILES['file'];
            $maxBytes = 8 * 1024 * 1024; // 8MB limit
            if ($file['size'] > $maxBytes) {
                jsonError('Ukuran file maksimal 8MB');
            }

            $allowedMimes = [
                'image/jpeg' => 'jpg',
                'image/png'  => 'png',
                'image/webp' => 'webp',
                'image/gif'  => 'gif'
            ];

            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = $finfo->file($file['tmp_name']);
            if (!isset($allowedMimes[$mime])) {
                jsonError('Format gambar tidak didukung. Gunakan PNG, JPG, WebP, atau GIF.');
            }

            $ext = $allowedMimes[$mime];
            $type = ($_POST['type'] ?? '') === 'banner' ? 'banner' : 'logo';
            $filename = $type . '_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;

            $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'branding';
            if (!is_dir($targetDir)) {
                mkdir($targetDir, 0755, true);
            }

            $targetPath = $targetDir . DIRECTORY_SEPARATOR . $filename;
            if (!move_uploaded_file($file['tmp_name'], $targetPath)) {
                jsonError('Gagal menyimpan file ke server');
            }

            $webUrl = 'uploads/branding/' . $filename;

            // Automatically update organizations table if requested
            $autoSave = !empty($_POST['auto_save']);
            if ($autoSave) {
                $column = $type === 'banner' ? 'banner' : 'logo';
                $upStmt = $pdo->prepare("UPDATE organizations SET {$column} = ? WHERE id = ?");
                $upStmt->execute([$webUrl, (int)$admin['organization_id']]);
                syncStaticManifest($pdo, (int)$admin['organization_id']);
            }

            jsonResponse([
                'success' => true,
                'url' => $webUrl,
                'type' => $type,
                'message' => 'Upload ' . ($type === 'banner' ? 'Banner' : 'Logo') . ' berhasil!'
            ]);
            break;

        case 'admin-upload-qris':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
                jsonError('File gambar QRIS tidak ditemukan atau gagal diunggah');
            }
            $file = $_FILES['file'];
            if ($file['size'] > 5 * 1024 * 1024) {
                jsonError('Ukuran gambar QRIS maksimal 5MB');
            }
            $allowedMimes = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = $finfo->file($file['tmp_name']);
            if (!isset($allowedMimes[$mime])) {
                jsonError('Format gambar QRIS harus PNG, JPG, WebP, atau GIF');
            }
            $ext = $allowedMimes[$mime];
            $filename = 'qris_' . $orgId . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
            $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'payments';
            if (!is_dir($targetDir)) mkdir($targetDir, 0755, true);
            if (!move_uploaded_file($file['tmp_name'], $targetDir . DIRECTORY_SEPARATOR . $filename)) {
                jsonError('Gagal menyimpan file QRIS ke server');
            }
            $webUrl = 'uploads/payments/' . $filename;
            jsonResponse(['success' => true, 'url' => $webUrl, 'message' => 'Gambar QRIS berhasil diunggah']);
            break;

        // ==========================================
        // 1. ADMIN AUTHENTICATION
        // ==========================================
        case 'admin-login':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $identifier = trim($input['email'] ?? $input['identifier'] ?? '');
            $password = trim($input['password'] ?? '');

            if (!$identifier || !$password) {
                jsonError('Email atau Nomor Anggota dan kata sandi/PIN wajib diisi');
            }

            // Check login attempts (5 fails per identifier OR 20 fails per IP in 15 mins)
            $clientIp = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
            $checkStmt = $pdo->prepare('
                SELECT
                    SUM(CASE WHEN email = ? THEN 1 ELSE 0 END) as ident_fails,
                    SUM(CASE WHEN ip_address = ? THEN 1 ELSE 0 END) as ip_fails
                FROM admin_login_attempts
                WHERE (email = ? OR ip_address = ?) AND success = 0 AND attempted_at > DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            ');
            $checkStmt->execute([$identifier, $clientIp, $identifier, $clientIp]);
            $attRow = $checkStmt->fetch();
            $failedAttempts = (int)($attRow['ident_fails'] ?? 0);
            $ipFailedAttempts = (int)($attRow['ip_fails'] ?? 0);

            if ($failedAttempts >= 5 || $ipFailedAttempts >= 20) {
                jsonError('Terlalu banyak percobaan gagal. Akun dikunci sementara selama 15 menit.', 429);
            }

            $admin = null;
            $isCommitteeAdmin = false;
            $committeeData = null;

            if (str_contains($identifier, '@')) {
                // Login Admin Organisasi / Super Admin via Email
                $stmt = $pdo->prepare('SELECT * FROM admin_users WHERE email = ? AND is_active = 1');
                $stmt->execute([$identifier]);
                $admin = $stmt->fetch();

                if (!$admin || !password_verify($password, $admin['password_hash'])) {
                    $logStmt = $pdo->prepare('INSERT INTO admin_login_attempts (email, success, ip_address) VALUES (?, 0, ?)');
                    $logStmt->execute([$identifier, $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1']);
                    jsonError('Email atau kata sandi tidak valid', 401);
                }
            } else {
                // Login Admin Panitia Kegiatan via Nomor Anggota / NIM
                $cleanIdent = strtoupper($identifier);
                $stmt = $pdo->prepare('
                    SELECT m.*, p.full_name as name, p.email, p.phone
                    FROM members m
                    LEFT JOIN persons p ON p.id = m.person_id
                    WHERE (m.member_number = ? OR p.nim = ?) AND m.deleted_at IS NULL AND m.status = "active"
                    LIMIT 1
                ');
                $stmt->execute([$cleanIdent, $identifier]);
                $member = $stmt->fetch();

                if (!$member) {
                    $logStmt = $pdo->prepare('INSERT INTO admin_login_attempts (email, success, ip_address) VALUES (?, 0, ?)');
                    $logStmt->execute([$identifier, $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1']);
                    jsonError('Nomor anggota atau PIN tidak valid', 401);
                }

                // Cek apakah anggota ini ditugaskan sebagai admin kepanitiaan aktif
                $cmStmt = $pdo->prepare('
                    SELECT cm.*, ec.id as committee_id, ec.name as committee_name, e.id as event_id, e.title as event_title
                    FROM committee_members cm
                    JOIN event_committees ec ON ec.id = cm.committee_id
                    JOIN events e ON e.id = ec.event_id
                    WHERE cm.member_id = ? AND cm.is_committee_admin = 1
                    LIMIT 1
                ');
                $cmStmt->execute([$member['id']]);
                $committeeData = $cmStmt->fetch();

                if (!$committeeData) {
                    jsonError('Akun anggota ini bukan admin panitia kegiatan aktif.', 403);
                }

                $isCommitteeAdmin = true;

                // Cari record shadow di admin_users; bila sudah ada, password diverifikasi ke hash admin
                // (bukan PIN anggota) sehingga ganti password admin benar-benar efektif.
                $uStmt = $pdo->prepare('SELECT * FROM admin_users WHERE member_id = ? LIMIT 1');
                $uStmt->execute([$member['id']]);
                $admin = $uStmt->fetch();

                if ($admin) {
                    if (empty($admin['is_active']) || !password_verify($password, (string)$admin['password_hash'])) {
                        $logStmt = $pdo->prepare('INSERT INTO admin_login_attempts (email, success, ip_address) VALUES (?, 0, ?)');
                        $logStmt->execute([$identifier, $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1']);
                        jsonError('Nomor anggota atau kata sandi admin tidak valid', 401);
                    }
                    // Akun lama yang password admin-nya masih sama dengan PIN anggota → paksa ganti password
                    if (empty($admin['must_change_password']) && password_verify($password, (string)($member['pin_hash'] ?? ''))) {
                        $pdo->prepare('UPDATE admin_users SET must_change_password = 1 WHERE id = ?')->execute([$admin['id']]);
                        $admin['must_change_password'] = 1;
                    }
                    // Pastikan izin minimal terpasang
                    $pdo->prepare('
                        INSERT IGNORE INTO admin_feature_permissions (admin_id, feature_key, can_view, can_edit)
                        VALUES (?, "kegiatan", 1, 1), (?, "kepanitiaan", 1, 1)
                    ')->execute([$admin['id'], $admin['id']]);
                } else {
                    // Bootstrap pertama kali: kredensial = PIN anggota, lalu wajib ganti password (min 8)
                    if (!password_verify($password, (string)($member['pin_hash'] ?? ''))) {
                        $logStmt = $pdo->prepare('INSERT INTO admin_login_attempts (email, success, ip_address) VALUES (?, 0, ?)');
                        $logStmt->execute([$identifier, $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1']);
                        jsonError('Nomor anggota atau PIN tidak valid', 401);
                    }
                    $panitiaEmail = strtolower($member['member_number']) . '@panitia.local';
                    $memberOrgId = (int)($member['organization_id'] ?? 1);
                    $insStmt = $pdo->prepare('
                        INSERT INTO admin_users (organization_id, name, email, password_hash, is_super_admin, is_active, must_change_password, member_id)
                        VALUES (?, ?, ?, ?, 0, 1, 1, ?)
                    ');
                    $insStmt->execute([$memberOrgId, $member['name'] ?: 'Admin Panitia', $panitiaEmail, $member['pin_hash'], $member['id']]);
                    $adminId = (int)$pdo->lastInsertId();

                    // Berikan izin default untuk panitia: kegiatan & kepanitiaan
                    $permStmt = $pdo->prepare('
                        INSERT IGNORE INTO admin_feature_permissions (admin_id, feature_key, can_view, can_edit)
                        VALUES (?, "kegiatan", 1, 1), (?, "kepanitiaan", 1, 1)
                    ');
                    $permStmt->execute([$adminId, $adminId]);

                    $admin = [
                        'id' => $adminId,
                        'name' => $member['name'],
                        'email' => $panitiaEmail,
                        'is_super_admin' => 0,
                        'must_change_password' => 1,
                        'member_id' => $member['id']
                    ];
                }
            }

            // Clear attempts on success
            $pdo->prepare('DELETE FROM admin_login_attempts WHERE email = ?')->execute([$identifier]);

            // Create session token (24 hours expiry for security)
            $token = bin2hex(random_bytes(32));
            $expiresAt = date('Y-m-d H:i:s', strtotime('+24 hours'));
            $sessStmt = $pdo->prepare('
                INSERT INTO admin_sessions (token, admin_id, expires_at, ip_address, user_agent) 
                VALUES (?, ?, ?, ?, ?)
            ');
            $sessStmt->execute([$token, $admin['id'], $expiresAt, $_SERVER['REMOTE_ADDR'] ?? '', $_SERVER['HTTP_USER_AGENT'] ?? '']);
            $pdo->prepare('DELETE FROM admin_sessions WHERE expires_at <= NOW()')->execute();

            // Update last login
            $pdo->prepare('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?')->execute([$admin['id']]);

            setAuthSessionCookie('ormawa_admin_token', $token, 24 * 3600);

            $permissions = getAdminPermissions($pdo, (int)$admin['id'], (bool)$admin['is_super_admin']);

            jsonResponse([
                'success' => true,
                'user' => [
                    'id' => (int)$admin['id'],
                    'email' => $admin['email'],
                    'name' => $admin['name'],
                    'isSuperAdmin' => (bool)$admin['is_super_admin'],
                    'isCommitteeAdmin' => $isCommitteeAdmin,
                    'committeeRole' => $committeeData['role_label'] ?? null,
                    'committeeName' => $committeeData['committee_name'] ?? null,
                    'eventTitle' => $committeeData['event_title'] ?? null,
                    'eventId' => (int)($committeeData['event_id'] ?? 0),
                    'mustChangePassword' => (bool)($admin['must_change_password'] ?? 0),
                    'permissions' => $permissions
                ]
            ]);
            break;

        case 'admin-me':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);

            $permissions = getAdminPermissions($pdo, (int)$admin['id'], (bool)$admin['is_super_admin']);
            $isCommitteeAdmin = false;
            $committeeData = null;

            if (!empty($admin['member_id'])) {
                $cmStmt = $pdo->prepare('
                    SELECT cm.*, ec.id as committee_id, ec.name as committee_name, e.id as event_id, e.title as event_title
                    FROM committee_members cm
                    JOIN event_committees ec ON ec.id = cm.committee_id
                    JOIN events e ON e.id = ec.event_id
                    WHERE cm.member_id = ? AND cm.is_committee_admin = 1
                    LIMIT 1
                ');
                $cmStmt->execute([$admin['member_id']]);
                $committeeData = $cmStmt->fetch();
                if ($committeeData) $isCommitteeAdmin = true;
            }

            jsonResponse([
                'user' => [
                    'id' => (int)$admin['id'],
                    'email' => $admin['email'],
                    'name' => $admin['name'],
                    'isSuperAdmin' => (bool)$admin['is_super_admin'],
                    'isCommitteeAdmin' => $isCommitteeAdmin,
                    'committeeRole' => $committeeData['role_label'] ?? null,
                    'committeeName' => $committeeData['committee_name'] ?? null,
                    'eventTitle' => $committeeData['event_title'] ?? null,
                    'eventId' => (int)($committeeData['event_id'] ?? 0),
                    'mustChangePassword' => (bool)($admin['must_change_password'] ?? 0),
                    'permissions' => $permissions
                ]
            ]);
            break;

        case 'admin-change-password':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            $currentPassword = trim($input['current_password'] ?? '');
            if (empty($admin['must_change_password'])) {
                if (!$currentPassword || !password_verify($currentPassword, (string)$admin['password_hash'])) {
                    jsonError('Kata sandi saat ini tidak valid', 401);
                }
            }
            $newPassword = trim($input['password'] ?? '');
            if (strlen($newPassword) < 8) {
                jsonError('Kata sandi admin minimal 8 karakter');
            }
            $hash = password_hash($newPassword, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare('UPDATE admin_users SET password_hash = ?, must_change_password = 0 WHERE id = ?');
            $stmt->execute([$hash, $admin['id']]);
            $currToken = getAuthToken('ormawa_admin_token');
            $pdo->prepare('DELETE FROM admin_sessions WHERE admin_id = ? AND token != ?')->execute([$admin['id'], $currToken]);
            jsonResponse(['success' => true, 'message' => 'Kata sandi berhasil diperbarui']);
            break;

        case 'admin-logout':
            $token = getAuthToken('ormawa_admin_token');
            if ($token) {
                $pdo->prepare('DELETE FROM admin_sessions WHERE token = ?')->execute([$token]);
            }
            clearAuthSessionCookie('ormawa_admin_token');
            jsonResponse(['success' => true]);
            break;

        // ==========================================
        // 2. MEMBER AUTHENTICATION (NEW - API POWERED)
        // ==========================================
        case 'member-login':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgLabels = getOrgLabels($org);
            $idLabel = getOrgLabel($orgLabels, 'student_id_label', 'NIM');
            $identifier = trim($input['identifier'] ?? '');
            $pin = trim($input['pin'] ?? '');

            if (!$identifier || !$pin) {
                jsonError("Nomor Anggota / {$idLabel} / No HP dan PIN 6 digit wajib diisi");
            }

            // Rate limit terpisah: 5 percobaan per identifier atau 25 per IP dalam 15 menit (hindari lockout massal Wi-Fi kampus)
            $clientIp = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
            $checkStmt = $pdo->prepare('
                SELECT
                    SUM(CASE WHEN identifier = ? THEN 1 ELSE 0 END) as ident_fails,
                    SUM(CASE WHEN ip_address = ? THEN 1 ELSE 0 END) as ip_fails
                FROM member_login_attempts
                WHERE (identifier = ? OR ip_address = ?) AND success = 0 AND attempted_at > DATE_SUB(NOW(), INTERVAL 15 MINUTE)
            ');
            $checkStmt->execute([$identifier, $clientIp, $identifier, $clientIp]);
            $attRow = $checkStmt->fetch();
            if ((int)($attRow['ident_fails'] ?? 0) >= 5 || (int)($attRow['ip_fails'] ?? 0) >= 25) {
                jsonError('Terlalu banyak percobaan gagal. Silakan tunggu 15 menit.', 429);
            }

            // Cari member berdasarkan member_number, NIM, atau Phone (dukung format 08..., 8..., +628..., 628...)
            $cleanDigits = preg_replace('/\D/', '', $identifier);
            $normPhone = normalizePhoneNumber($identifier);
            $altPhone = str_starts_with($normPhone, '62') ? substr($normPhone, 2) : ('62' . $normPhone);
            $stmt = $pdo->prepare('
                SELECT m.*, p.full_name as name, p.nim, p.email, p.phone, p.faculty_name as faculty, 
                       p.prodi_name as major, p.photo_path as photo, p.batch_year as year,
                       pa.position_label as jabatan
                FROM members m
                LEFT JOIN persons p ON p.id = m.person_id
                LEFT JOIN position_assignments pa ON pa.member_id = m.id AND pa.is_active = 1
                WHERE (
                    m.member_number = ?
                    OR (p.nim IS NOT NULL AND p.nim != "" AND p.nim = ?)
                    OR (
                        ? != "" AND p.phone IS NOT NULL AND p.phone != ""
                        AND REPLACE(REPLACE(REPLACE(p.phone, "-", ""), " ", ""), "+", "") IN (?, ?, ?)
                    )
                )
                  AND m.deleted_at IS NULL
                  AND m.status = "active"
                LIMIT 1
            ');
            $stmt->execute([$identifier, $identifier, $cleanDigits, $cleanDigits, $normPhone, $altPhone]);
            $member = $stmt->fetch();

            if (!$member || !password_verify($pin, $member['pin_hash'] ?? '')) {
                $pdo->prepare('INSERT INTO member_login_attempts (identifier, ip_address, success) VALUES (?, ?, 0)')
                    ->execute([$identifier, $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1']);
                jsonError("Nomor Anggota, {$idLabel}, No. Telepon, atau PIN tidak valid", 401);
            }

            // Hapus log percobaan gagal
            $pdo->prepare('DELETE FROM member_login_attempts WHERE identifier = ?')->execute([$identifier]);

            // Buat token session anggota (7 hari)
            $sessionId = bin2hex(random_bytes(32));
            $expiresAt = date('Y-m-d H:i:s', strtotime('+7 days'));
            $sessStmt = $pdo->prepare('
                INSERT INTO member_sessions (id, member_id, expires_at, ip_address, user_agent) 
                VALUES (?, ?, ?, ?, ?)
            ');
            $sessStmt->execute([$sessionId, $member['id'], $expiresAt, $_SERVER['REMOTE_ADDR'] ?? '', $_SERVER['HTTP_USER_AGENT'] ?? '']);
            // Housekeeping sesi kedaluwarsa agar tabel tidak membengkak
            $pdo->prepare('DELETE FROM member_sessions WHERE expires_at <= NOW()')->execute();

            // Update last login
            $pdo->prepare('UPDATE members SET last_login_at = NOW() WHERE id = ?')->execute([$member['id']]);

            setAuthSessionCookie('ormawa_member_token', $sessionId, 7 * 24 * 3600);

            jsonResponse([
                'success' => true,
                'member' => [
                    'id' => $member['member_number'],
                    'dbId' => (int)$member['id'],
                    'name' => $member['name'] ?? 'Anggota',
                    'nim' => $member['nim'] ?? '',
                    'email' => $member['email'] ?? '',
                    'phone' => $member['phone'] ?? '',
                    'faculty' => $member['faculty'] ?? '',
                    'major' => $member['major'] ?? '',
                    'year' => (int)($member['year'] ?? 2023),
                    'status' => $member['status'] === 'active' ? 'Aktif' : ucfirst($member['status']),
                    'jabatan' => $member['jabatan'] ?? 'Anggota',
                    'photo' => $member['photo'] ?? '',
                    'isFirstLogin' => (bool)$member['is_first_login'],
                    'cardOrientation' => $member['card_orientation'] ?? 'horizontal'
                ]
            ]);
            break;

        case 'member-me':
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            // Hitung tagihan kas yang belum lunas untuk badge di Member Hub (Prepared Statement)
            $ubStmt = $pdo->prepare('SELECT count(*) FROM billing_items WHERE member_id = ? AND status IN ("belum_bayar", "menunggu", "unpaid", "sebagian", "lewat_jatuh_tempo")');
            $ubStmt->execute([$member['id']]);
            $unpaidBillsCount = (int)$ubStmt->fetchColumn();

            jsonResponse([
                'success' => true,
                'member' => [
                    'id' => $member['member_number'],
                    'dbId' => (int)$member['id'],
                    'name' => $member['name'] ?? 'Anggota',
                    'nim' => $member['nim'] ?? '',
                    'email' => $member['email'] ?? '',
                    'phone' => $member['phone'] ?? '',
                    'faculty' => $member['faculty'] ?? '',
                    'major' => $member['major'] ?? '',
                    'year' => (int)($member['year'] ?? 2023),
                    'status' => $member['status'] === 'active' ? 'Aktif' : ucfirst($member['status']),
                    'jabatan' => $member['jabatan'] ?: 'Anggota',
                    'divisi' => $member['divisi'] ?? '',
                    'position_id' => (int)($member['position_id'] ?? 0),
                    'group_id' => (int)($member['group_id'] ?? 0),
                    'unpaidBillsCount' => $unpaidBillsCount,
                    'photo' => $member['photo'] ?? '',
                    'isFirstLogin' => (bool)$member['is_first_login'],
                    'hasRfid' => !empty($member['rfid_tag']),
                    'rfidTagMasked' => !empty($member['rfid_tag']) ? (strlen($member['rfid_tag']) > 4 ? '••••' . substr($member['rfid_tag'], -4) : 'Terdaftar') : null,
                    'cardOrientation' => $member['card_orientation'] ?? 'horizontal'
                ]
            ]);
            break;

        case 'member-logout':
            $token = getAuthToken('ormawa_member_token');
            if ($token) {
                $pdo->prepare('DELETE FROM member_sessions WHERE id = ?')->execute([$token]);
            }
            clearAuthSessionCookie('ormawa_member_token');
            jsonResponse(['success' => true]);
            break;

        case 'member-register':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $orgLabels = getOrgLabels($org);
            $idLabel = getOrgLabel($orgLabels, 'student_id_label', 'NIM');

            $name = trim($input['name'] ?? '');
            $nim = trim($input['nim'] ?? '');
            $phone = normalizePhoneNumber($input['phone'] ?? '');
            $email = trim($input['email'] ?? '');
            $faculty = trim($input['faculty'] ?? '');
            $major = trim($input['major'] ?? '');
            $reason = trim($input['reason'] ?? $input['motivation'] ?? '');
            $pin = trim($input['pin'] ?? '');

            if (!$name) jsonError('Nama lengkap wajib diisi');
            if (!$nim) jsonError("{$idLabel} wajib diisi");
            if (!$phone) jsonError('Nomor WhatsApp wajib diisi');
            if (strlen($pin) < 6 || !preg_match('/^\d+$/', $pin)) jsonError('PIN pendaftaran harus 6 digit angka');

            // Cek apakah NIM/NIS sudah terdaftar di organisasi ini
            $chkNim = $pdo->prepare('
                SELECT m.id, m.status FROM members m 
                JOIN persons p ON p.id = m.person_id 
                WHERE p.nim = ? AND m.organization_id = ? AND m.deleted_at IS NULL
            ');
            $chkNim->execute([$nim, $orgId]);
            $existing = $chkNim->fetch();
            if ($existing) {
                if ($existing['status'] === 'active') {
                    jsonError("{$idLabel} ini sudah terdaftar sebagai anggota aktif. Silakan masuk menggunakan PIN Anda.", 400);
                } else if ($existing['status'] === 'pending') {
                    jsonError("Pendaftaran dengan {$idLabel} ini sudah pernah dikirim dan sedang menunggu konfirmasi pengurus.", 400);
                }
            }

            // Generate nomor urut anggota berikutnya
            $lastIdStmt = $pdo->prepare('SELECT member_number FROM members WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
            $lastIdStmt->execute([$orgId]);
            $lastNum = $lastIdStmt->fetchColumn() ?: 'M000';
            $nextNum = ((int)substr($lastNum, 1)) + 1;
            $newNumber = 'M' . str_pad((string)$nextNum, 3, '0', STR_PAD_LEFT);

            // Handle upload foto profil jika ada (dengan batas 5MB)
            $photoPath = $input['photo_path'] ?? null;
            $savedPhotoPath = null;
            if ($photoPath && str_starts_with($photoPath, 'data:image/')) {
                $savedPhotoPath = processBase64Upload($photoPath, 'members', 'reg_' . $newNumber);
            }

            // Simpan data person
            $insPerson = $pdo->prepare('
                INSERT INTO persons (organization_id, full_name, nim, phone, email, faculty_name, prodi_name, photo_path, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            ');
            $insPerson->execute([$orgId, $name, $nim, $phone, $email, $faculty, $major, $savedPhotoPath]);
            $personId = (int)$pdo->lastInsertId();

            // Simpan member dengan status 'pending' (menunggu persetujuan admin)
            $pinHash = password_hash($pin, PASSWORD_BCRYPT);
            $insMember = $pdo->prepare('
                INSERT INTO members (organization_id, person_id, member_number, pin_hash, status, is_first_login, reviewer_notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, "pending", 1, ?, NOW(), NOW())
            ');
            $insMember->execute([$orgId, $personId, $newNumber, $pinHash, $reason ? "Motivasi daftar: {$reason}" : null]);
            $newMemberId = (int)$pdo->lastInsertId();

            // Buat in-app notifikasi untuk semua admin aktif
            $pdo->prepare('
                INSERT INTO notifications (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type)
                VALUES (?, "all_admins", NULL, ?, ?, "announcement", "profile", ?, "#/admin/anggota", 0, NOW(), "system")
            ')->execute([
                $orgId,
                "Pendaftaran Baru: {$name}",
                "{$name} ({$nim} - {$major}) mengajukan pendaftaran anggota baru (Status: Menunggu Konfirmasi).",
                $newMemberId
            ]);

            jsonResponse([
                'success' => true,
                'message' => 'Pendaftaran anggota berhasil dikirim! Pengurus akan memverifikasi berkas Anda.',
                'member_number' => $newNumber
            ]);
            break;

        case 'registration-form':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            $fStmt = $pdo->prepare('SELECT * FROM registration_forms WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
            $fStmt->execute([$orgId]);
            $form = $fStmt->fetch();

            if (!$form) {
                $orgLabels = getOrgLabels($org);
                $isSchool = ($orgLabels['education_level'] ?? 'university') === 'school';
                $memberType = getOrgLabel($orgLabels, 'member_type_label', $isSchool ? 'Siswa' : 'Mahasiswa');
                $idFull = getOrgLabel($orgLabels, 'student_id_full', $isSchool ? 'Nomor Induk Siswa (NIS / NISN)' : 'Nomor Induk Mahasiswa (NIM / NPM)');
                $facultyLabel = getOrgLabel($orgLabels, 'faculty_label', $isSchool ? 'Jurusan' : 'Fakultas');
                $majorLabel = getOrgLabel($orgLabels, 'major_label', $isSchool ? 'Kelas' : 'Program Studi');
                $cardPhotoLabel = getOrgLabel($orgLabels, 'card_photo_label', $isSchool ? 'Kartu Pelajar' : 'KTM');
                $formTitle = "Formulir Pendaftaran {$memberType} Baru";

                // Inisialisasi formulir default dengan field wajib Nama Lengkap dan NIM/NIS
                $insF = $pdo->prepare('INSERT INTO registration_forms (organization_id, title, description, is_open, closed_message, require_pin, created_at, updated_at) VALUES (?, ?, "Silakan isi formulir pendaftaran ini dengan data yang benar dan lengkap.", 1, "Pendaftaran saat ini telah ditutup oleh pengurus. Terima kasih atas partisipasi Anda.", 1, NOW(), NOW())');
                $insF->execute([$orgId, $formTitle]);
                $formId = (int)$pdo->lastInsertId();

                $defaultFields = [
                    ['full_name', 'Nama Lengkap', 'Tuliskan nama lengkap sesuai identitas ' . strtolower($memberType), 'short_text', null, null, 1, 1, 1],
                    ['nim', $idFull, 'Tuliskan ' . strtolower($idFull) . ' yang aktif', 'short_text', null, null, 1, 1, 2],
                    ['phone', 'Nomor WhatsApp Aktif', 'Nomor aktif untuk keperluan konfirmasi dan grup koordinasi', 'short_text', null, null, 1, 0, 3],
                    ['email', "Alamat Email {$memberType} / Pribadi", 'Email aktif untuk menerima surat dan pengumuman', 'short_text', null, null, 0, 0, 4],
                    ['major', "{$majorLabel} / {$facultyLabel}", $isSchool ? 'Contoh: X RPL 1, XI IPA 2, dsb.' : 'Contoh: Sistem Informasi, Teknik Informatika, dsb.', 'short_text', null, null, 1, 0, 5],
                    ['photo_or_file', "Upload Berkas / Pas Foto / {$cardPhotoLabel}", "Unggah berkas foto {$cardPhotoLabel} atau pas foto formal untuk arsip organisasi", 'file_upload', null, json_encode(['allowed_types' => ['image', 'pdf'], 'max_size_mb' => 5]), 1, 0, 6],
                    ['reason', 'Alasan & Motivasi Bergabung', 'Tuliskan motivasi atau minat Anda bergabung dalam organisasi', 'paragraph', null, null, 0, 0, 7]
                ];
                $insField = $pdo->prepare('INSERT INTO registration_form_fields (form_id, field_key, label, description, field_type, options, file_config, is_required, is_system, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())');
                foreach ($defaultFields as $df) {
                    $insField->execute([$formId, $df[0], $df[1], $df[2], $df[3], $df[4], $df[5], $df[6], $df[7], $df[8]]);
                }

                $fStmt->execute([$orgId]);
                $form = $fStmt->fetch();
            }

            $formId = (int)$form['id'];
            $fldStmt = $pdo->prepare('SELECT * FROM registration_form_fields WHERE form_id = ? ORDER BY sort_order ASC, id ASC');
            $fldStmt->execute([$formId]);
            $fields = $fldStmt->fetchAll();
            foreach ($fields as &$f) {
                $f['options'] = $f['options'] ? json_decode($f['options'], true) : [];
                $f['file_config'] = $f['file_config'] ? json_decode($f['file_config'], true) : ['allowed_types' => ['image', 'pdf'], 'max_size_mb' => 5];
                $f['is_required'] = (bool)$f['is_required'];
                $f['is_system'] = (bool)$f['is_system'];
            }

            jsonResponse([
                'success' => true,
                'form' => [
                    'id' => (int)$form['id'],
                    'title' => $form['title'],
                    'description' => $form['description'],
                    'is_open' => (bool)$form['is_open'],
                    'closed_message' => $form['closed_message'],
                    'require_pin' => (bool)$form['require_pin'],
                    'header_image' => $form['header_image']
                ],
                'fields' => $fields
            ]);
            break;

        case 'admin-save-registration-form':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            $orgStmt = $pdo->prepare('SELECT labels FROM organizations WHERE id = ? LIMIT 1');
            $orgStmt->execute([$orgId]);
            $orgRow = $orgStmt->fetch() ?: ['labels' => '{}'];
            $orgLabels = getOrgLabels($orgRow);
            $isSchool = ($orgLabels['education_level'] ?? 'university') === 'school';
            $memberType = getOrgLabel($orgLabels, 'member_type_label', $isSchool ? 'Siswa' : 'Mahasiswa');
            $idFull = getOrgLabel($orgLabels, 'student_id_full', $isSchool ? 'Nomor Induk Siswa (NIS / NISN)' : 'Nomor Induk Mahasiswa (NIM / NPM)');

            $fStmt = $pdo->prepare('SELECT id FROM registration_forms WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
            $fStmt->execute([$orgId]);
            $form = $fStmt->fetch();

            $title = trim($input['title'] ?? "Formulir Pendaftaran {$memberType} Baru");
            $desc = trim($input['description'] ?? '');
            $isOpen = isset($input['is_open']) ? ($input['is_open'] ? 1 : 0) : 1;
            $closedMsg = trim($input['closed_message'] ?? 'Pendaftaran saat ini telah ditutup oleh pengurus. Terima kasih atas partisipasi Anda.');
            $requirePin = isset($input['require_pin']) ? ($input['require_pin'] ? 1 : 0) : 1;

            if ($form) {
                $formId = (int)$form['id'];
                $pdo->prepare('UPDATE registration_forms SET title = ?, description = ?, is_open = ?, closed_message = ?, require_pin = ?, updated_at = NOW() WHERE id = ?')
                    ->execute([$title, $desc, $isOpen, $closedMsg, $requirePin, $formId]);
            } else {
                $pdo->prepare('INSERT INTO registration_forms (organization_id, title, description, is_open, closed_message, require_pin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())')
                    ->execute([$orgId, $title, $desc, $isOpen, $closedMsg, $requirePin]);
                $formId = (int)$pdo->lastInsertId();
            }

            // Sinkronisasi daftar pertanyaan / fields
            $incomingFields = $input['fields'] ?? [];
            if (is_array($incomingFields) && !empty($incomingFields)) {
                $hasFullName = false;
                $hasNim = false;
                foreach ($incomingFields as $inf) {
                    if (($inf['field_key'] ?? '') === 'full_name') $hasFullName = true;
                    if (($inf['field_key'] ?? '') === 'nim') $hasNim = true;
                }

                $cleanFields = [];
                if (!$hasFullName) {
                    $cleanFields[] = [
                        'field_key' => 'full_name',
                        'label' => 'Nama Lengkap',
                        'description' => 'Tuliskan nama lengkap sesuai identitas ' . strtolower($memberType),
                        'field_type' => 'short_text',
                        'options' => null,
                        'file_config' => null,
                        'is_required' => 1,
                        'is_system' => 1,
                        'sort_order' => 1
                    ];
                }
                if (!$hasNim) {
                    $cleanFields[] = [
                        'field_key' => 'nim',
                        'label' => $idFull,
                        'description' => 'Tuliskan ' . strtolower($idFull) . ' yang aktif',
                        'field_type' => 'short_text',
                        'options' => null,
                        'file_config' => null,
                        'is_required' => 1,
                        'is_system' => 1,
                        'sort_order' => 2
                    ];
                }

                $orderIdx = count($cleanFields) + 1;
                foreach ($incomingFields as $inf) {
                    $key = trim($inf['field_key'] ?? '');
                    if (!$key) {
                        $key = 'q_' . time() . '_' . bin2hex(random_bytes(2));
                    }
                    $isSys = ($key === 'full_name' || $key === 'nim') ? 1 : (int)($inf['is_system'] ?? 0);
                    $isReq = $isSys ? 1 : (!empty($inf['is_required']) ? 1 : 0);
                    $opts = !empty($inf['options']) ? (is_string($inf['options']) ? $inf['options'] : json_encode($inf['options'], JSON_UNESCAPED_UNICODE)) : null;
                    $fCfg = !empty($inf['file_config']) ? (is_string($inf['file_config']) ? $inf['file_config'] : json_encode($inf['file_config'], JSON_UNESCAPED_UNICODE)) : null;

                    $cleanFields[] = [
                        'field_key' => $key,
                        'label' => trim($inf['label'] ?? 'Pertanyaan'),
                        'description' => trim($inf['description'] ?? ''),
                        'field_type' => in_array($inf['field_type'] ?? '', ['short_text', 'paragraph', 'multiple_choice', 'checkboxes', 'dropdown', 'file_upload', 'date', 'number']) ? $inf['field_type'] : 'short_text',
                        'options' => $opts,
                        'file_config' => $fCfg,
                        'is_required' => $isReq,
                        'is_system' => $isSys,
                        'sort_order' => (int)($inf['sort_order'] ?? $orderIdx++)
                    ];
                }

                $pdo->prepare('DELETE FROM registration_form_fields WHERE form_id = ?')->execute([$formId]);
                $insFld = $pdo->prepare('INSERT INTO registration_form_fields (form_id, field_key, label, description, field_type, options, file_config, is_required, is_system, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())');
                foreach ($cleanFields as $cf) {
                    $insFld->execute([$formId, $cf['field_key'], $cf['label'], $cf['description'], $cf['field_type'], $cf['options'], $cf['file_config'], $cf['is_required'], $cf['is_system'], $cf['sort_order']]);
                }
            }

            jsonResponse(['success' => true, 'message' => 'Formulir pendaftaran berhasil disimpan']);
            break;

        case 'admin-toggle-registration-status':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            $fStmt = $pdo->prepare('SELECT id FROM registration_forms WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
            $fStmt->execute([$orgId]);
            $form = $fStmt->fetch();
            if (!$form) {
                // Auto create form if not exists
                $pdo->prepare('INSERT INTO registration_forms (organization_id, title, description, is_open, closed_message, require_pin, created_at, updated_at) VALUES (?, "Formulir Pendaftaran Mahasiswa Baru", "Silakan isi formulir pendaftaran ini dengan data yang benar dan lengkap.", 1, "Pendaftaran saat ini telah ditutup oleh pengurus. Terima kasih atas partisipasi Anda.", 1, NOW(), NOW())')
                    ->execute([$orgId]);
                $form = ['id' => $pdo->lastInsertId()];
            }

            $isOpen = !empty($input['is_open']) ? 1 : 0;
            $closedMsg = trim($input['closed_message'] ?? '');

            if ($closedMsg) {
                $pdo->prepare('UPDATE registration_forms SET is_open = ?, closed_message = ?, updated_at = NOW() WHERE id = ?')
                    ->execute([$isOpen, $closedMsg, $form['id']]);
            } else {
                $pdo->prepare('UPDATE registration_forms SET is_open = ?, updated_at = NOW() WHERE id = ?')
                    ->execute([$isOpen, $form['id']]);
            }

            jsonResponse([
                'success' => true,
                'is_open' => (bool)$isOpen,
                'message' => $isOpen ? 'Pendaftaran berhasil DIBUKA (menerima tanggapan).' : 'Pendaftaran berhasil DITUTUP (tanggapan dinonaktifkan).'
            ]);
            break;

        case 'submit-registration':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            if (!rateLimitAllow('register:' . clientIp(), 8, 600)) {
                jsonError('Terlalu banyak percobaan pendaftaran. Silakan coba lagi nanti.', 429);
            }
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            $fStmt = $pdo->prepare('SELECT * FROM registration_forms WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
            $fStmt->execute([$orgId]);
            $form = $fStmt->fetch();
            if (!$form) jsonError('Formulir pendaftaran belum disiapkan.', 404);

            if ((int)$form['is_open'] === 0) {
                jsonError($form['closed_message'] ?: 'Pendaftaran saat ini telah ditutup oleh pengurus.', 403);
            }

            $answers = $input['answers'] ?? [];
            if (!is_array($answers)) $answers = [];

            // Ambil definisi fields
            $fldStmt = $pdo->prepare('SELECT * FROM registration_form_fields WHERE form_id = ? ORDER BY sort_order ASC');
            $fldStmt->execute([(int)$form['id']]);
            $fields = $fldStmt->fetchAll();

            $fullName = trim($answers['full_name'] ?? $input['full_name'] ?? $input['name'] ?? '');
            $nim = trim($answers['nim'] ?? $input['nim'] ?? '');
            $phone = normalizePhoneNumber($answers['phone'] ?? $input['phone'] ?? '');
            $email = trim($answers['email'] ?? $input['email'] ?? '');
            $pin = trim($input['pin'] ?? '');

            $orgLabels = getOrgLabels($org);
            $idLabel = getOrgLabel($orgLabels, 'student_id_label', 'NIM');
            $idFull = getOrgLabel($orgLabels, 'student_id_full', 'Nomor Induk Mahasiswa (NIM)');

            if (!$fullName) jsonError('Nama lengkap wajib diisi');
            if (!$nim) jsonError("{$idFull} wajib diisi");

            // Cek apakah NIM/NIS sudah terdaftar
            $chkNim = $pdo->prepare('SELECT id, status FROM registration_submissions WHERE organization_id = ? AND nim = ?');
            $chkNim->execute([$orgId, $nim]);
            $existing = $chkNim->fetch();
            if ($existing) {
                if ($existing['status'] === 'approved') {
                    jsonError("{$idLabel} ini sudah terdaftar dan diterima sebagai anggota.", 400);
                } else if ($existing['status'] === 'pending') {
                    jsonError("Pendaftaran dengan {$idLabel} ini sudah pernah dikirim dan sedang menunggu konfirmasi pengurus.", 400);
                }
            }

            // Cek juga duplikat NIM ke anggota yang sudah ada (mencegah identitas ganda)
            $chkMemNim = $pdo->prepare('
                SELECT m.id FROM members m
                JOIN persons p ON p.id = m.person_id
                WHERE m.organization_id = ? AND p.nim = ? AND m.deleted_at IS NULL
                LIMIT 1
            ');
            $chkMemNim->execute([$orgId, $nim]);
            if ($chkMemNim->fetch()) {
                jsonError("{$idLabel} ini sudah terdaftar sebagai anggota organisasi.", 400);
            }

            // Validasi field wajib lainnya
            foreach ($fields as $f) {
                if ($f['is_required'] && empty($f['is_system'])) {
                    $key = $f['field_key'];
                    $val = $answers[$key] ?? null;
                    if ($f['field_type'] === 'file_upload') {
                        if (empty($val) || (is_array($val) && empty($val['data']))) {
                            jsonError("Pertanyaan '{$f['label']}' wajib mengunggah file/foto.");
                        }
                    } else if (is_null($val) || (is_string($val) && trim($val) === '') || (is_array($val) && empty($val))) {
                        jsonError("Pertanyaan '{$f['label']}' wajib diisi.");
                    }
                }
            }

            // Simpan pendaftaran ke registration_submissions
            $insSub = $pdo->prepare('
                INSERT INTO registration_submissions (form_id, organization_id, full_name, nim, phone, email, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, "pending", NOW(), NOW())
            ');
            $insSub->execute([(int)$form['id'], $orgId, $fullName, $nim, $phone, $email]);
            $submissionId = (int)$pdo->lastInsertId();

            // Simpan setiap jawaban ke registration_submission_answers
            $insAns = $pdo->prepare('
                INSERT INTO registration_submission_answers (submission_id, field_id, field_key, answer_text, file_path, file_name, file_size, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
            ');

            $firstUploadedPhoto = null;
            foreach ($fields as $f) {
                $fId = (int)$f['id'];
                $key = $f['field_key'];
                $val = $answers[$key] ?? null;
                $ansText = null;
                $filePath = null;
                $fileName = null;
                $fileSize = null;

                if ($f['field_type'] === 'file_upload') {
                    if ($val) {
                        $fileData = is_array($val) ? ($val['data'] ?? '') : $val;
                        $origName = is_array($val) ? ($val['name'] ?? 'berkas') : 'berkas';
                        if ($fileData && str_contains($fileData, 'base64')) {
                            $uploaded = processRegistrationUpload($fileData, $origName);
                            if ($uploaded) {
                                $filePath = $uploaded['path'];
                                $fileName = $uploaded['name'];
                                $fileSize = $uploaded['size'];
                                $ansText = $uploaded['path'];
                                if (!$firstUploadedPhoto && str_starts_with($uploaded['mime'], 'image/')) {
                                    $firstUploadedPhoto = $uploaded['path'];
                                }
                            }
                        }
                    }
                } else if (is_array($val)) {
                    $ansText = json_encode($val, JSON_UNESCAPED_UNICODE);
                } else if (!is_null($val)) {
                    $ansText = trim((string)$val);
                }

                $insAns->execute([$submissionId, $fId, $key, $ansText, $filePath, $fileName, $fileSize]);
            }

            // Integrasi ke persons dan members
            $memberNumber = 'REG-' . str_pad((string)$submissionId, 4, '0', STR_PAD_LEFT);
            $major = $answers['major'] ?? $answers['prodi'] ?? '';
            $faculty = $answers['faculty'] ?? '';

            $insPerson = $pdo->prepare('
                INSERT INTO persons (organization_id, full_name, nim, phone, email, faculty_name, prodi_name, photo_path, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            ');
            $insPerson->execute([$orgId, $fullName, $nim, $phone, $email, $faculty, $major, $firstUploadedPhoto]);
            $personId = (int)$pdo->lastInsertId();

            if (!empty($form['require_pin']) && !preg_match('/^\d{6}$/', $pin)) {
                jsonError('PIN keamanan 6 digit angka wajib diisi');
            }
            $pinGenerated = !preg_match('/^\d{6}$/', $pin);
            $pinToUse = $pinGenerated ? (string)random_int(100000, 999999) : $pin;
            $pinHash = password_hash($pinToUse, PASSWORD_BCRYPT);
            $insMember = $pdo->prepare('
                INSERT INTO members (organization_id, person_id, member_number, pin_hash, status, is_first_login, reviewer_notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, "pending", 1, "Pendaftaran via Google Form Builder", NOW(), NOW())
            ');
            $insMember->execute([$orgId, $personId, $memberNumber, $pinHash]);
            $memberId = (int)$pdo->lastInsertId();

            $pdo->prepare('UPDATE registration_submissions SET member_id = ?, person_id = ? WHERE id = ?')
                ->execute([$memberId, $personId, $submissionId]);

            $memberTypeLower = strtolower(getOrgLabel($orgLabels, 'member_type_label', 'Mahasiswa'));
            // In-app notifikasi ke semua admin aktif
            $pdo->prepare('
                INSERT INTO notifications (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type)
                VALUES (?, "all_admins", NULL, ?, ?, "announcement", "profile", ?, "#/admin/form-pendaftaran", 0, NOW(), "system")
            ')->execute([
                $orgId,
                "Pendaftar Baru: {$fullName}",
                "{$fullName} ({$nim}) telah mengirimkan formulir pendaftaran {$memberTypeLower} baru.",
                $submissionId
            ]);

            jsonResponse([
                'success' => true,
                'message' => 'Tanggapan Anda telah direkam. Terima kasih telah mendaftar!',
                'reg_number' => $memberNumber,
                'submission_id' => $submissionId,
                // PIN dibuat server saat formulir tidak mewajibkan PIN — sampaikan sekali ke pendaftar
                'generated_pin' => $pinGenerated ? $pinToUse : null
            ]);
            break;

        case 'admin-registration-submissions':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            $fStmt = $pdo->prepare('SELECT id, is_open, title, closed_message FROM registration_forms WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
            $fStmt->execute([$orgId]);
            $form = $fStmt->fetch();

            $status = trim($_GET['status'] ?? 'all');
            $search = trim($_GET['search'] ?? '');

            $sql = '
                SELECT s.*, p.photo_path as person_photo, m.member_number
                FROM registration_submissions s
                LEFT JOIN persons p ON p.id = s.person_id
                LEFT JOIN members m ON m.id = s.member_id
                WHERE s.organization_id = ?
            ';
            $params = [$orgId];

            if ($status && $status !== 'all') {
                $sql .= ' AND s.status = ?';
                $params[] = $status;
            }

            if ($search) {
                $sql .= ' AND (s.full_name LIKE ? OR s.nim LIKE ? OR s.phone LIKE ? OR s.email LIKE ?)';
                $term = "%{$search}%";
                $params[] = $term;
                $params[] = $term;
                $params[] = $term;
                $params[] = $term;
            }

            $sql .= ' ORDER BY s.id DESC';

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $submissions = $stmt->fetchAll();

            if (!empty($submissions)) {
                $subIds = array_column($submissions, 'id');
                $placeholders = implode(',', array_fill(0, count($subIds), '?'));
                $ansStmt = $pdo->prepare("
                    SELECT a.*, f.label, f.field_type, f.field_key
                    FROM registration_submission_answers a
                    LEFT JOIN registration_form_fields f ON f.id = a.field_id
                    WHERE a.submission_id IN ({$placeholders})
                    ORDER BY a.submission_id, f.sort_order ASC
                ");
                $ansStmt->execute($subIds);
                $allAnswers = $ansStmt->fetchAll();

                $answersBySub = [];
                foreach ($allAnswers as $ans) {
                    $sid = (int)$ans['submission_id'];
                    if (!isset($answersBySub[$sid])) $answersBySub[$sid] = [];
                    $answersBySub[$sid][] = $ans;
                }

                foreach ($submissions as &$sub) {
                    $sid = (int)$sub['id'];
                    $sub['answers'] = $answersBySub[$sid] ?? [];
                }
            }

            jsonResponse([
                'success' => true,
                'is_open' => $form ? (bool)$form['is_open'] : true,
                'form_title' => $form['title'] ?? 'Formulir Pendaftaran',
                'closed_message' => $form['closed_message'] ?? '',
                'total' => count($submissions),
                'submissions' => $submissions
            ]);
            break;

        case 'admin-update-submission-status':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            $subId = (int)($input['submission_id'] ?? 0);
            $status = trim($input['status'] ?? 'pending');
            $notes = trim($input['notes'] ?? '');

            if (!in_array($status, ['pending', 'approved', 'rejected'])) {
                jsonError('Status tidak valid');
            }

            $stmt = $pdo->prepare('SELECT * FROM registration_submissions WHERE id = ? AND organization_id = ?');
            $stmt->execute([$subId, $orgId]);
            $sub = $stmt->fetch();
            if (!$sub) jsonError('Data pendaftaran tidak ditemukan', 404);

            $pdo->prepare('UPDATE registration_submissions SET status = ?, admin_notes = ?, updated_at = NOW() WHERE id = ?')
                ->execute([$status, $notes, $subId]);

            // Jika ada member_id, sinkronkan status akun anggotanya
            $generatedPinForAdmin = null;
            if (!empty($sub['member_id'])) {
                $memStatus = ($status === 'approved') ? 'active' : (($status === 'rejected') ? 'inactive' : 'pending');
                $pdo->prepare('UPDATE members SET status = ?, updated_at = NOW() WHERE id = ?')
                    ->execute([$memStatus, (int)$sub['member_id']]);
            } else if ($status === 'approved') {
                // Buat person & member baru secara otomatis jika pendaftaran disetujui
                $nim = $sub['nim'] ?? '';
                $fullName = $sub['full_name'] ?? 'Anggota';
                $phone = normalizePhoneNumber($sub['phone'] ?? '');
                $email = $sub['email'] ?? '';

                $pStmt = $pdo->prepare('SELECT id FROM persons WHERE organization_id = ? AND nim = ? LIMIT 1');
                $pStmt->execute([$orgId, $nim]);
                $existingPerson = $pStmt->fetch();
                $personId = $existingPerson ? (int)$existingPerson['id'] : 0;

                if (!$personId) {
                    $insPerson = $pdo->prepare('INSERT INTO persons (organization_id, full_name, nim, phone, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NOW(), NOW())');
                    $insPerson->execute([$orgId, $fullName, $nim, $phone, $email]);
                    $personId = (int)$pdo->lastInsertId();
                }

                $memberNumber = 'REG-' . str_pad((string)$subId, 4, '0', STR_PAD_LEFT);
                $randomPin = (string)random_int(100000, 999999);
                $generatedPinForAdmin = $randomPin; // sampaikan ke admin agar bisa diteruskan ke anggota baru
                $pinHash = password_hash($randomPin, PASSWORD_BCRYPT);
                $insMember = $pdo->prepare('INSERT INTO members (organization_id, person_id, member_number, pin_hash, status, is_first_login, reviewer_notes, created_at, updated_at) VALUES (?, ?, ?, ?, "active", 1, "Disetujui dari Pendaftaran", NOW(), NOW())');
                $insMember->execute([$orgId, $personId, $memberNumber, $pinHash]);
                $newMemberId = (int)$pdo->lastInsertId();

                $pdo->prepare('UPDATE registration_submissions SET member_id = ?, person_id = ? WHERE id = ?')
                    ->execute([$newMemberId, $personId, $subId]);
            }

            jsonResponse([
                'success' => true,
                'message' => 'Status pendaftaran berhasil diperbarui',
                // PIN awal anggota baru (hanya muncul sekali saat auto-create; admin wajib sampaikan ke anggota)
                'new_member_pin' => $generatedPinForAdmin
            ]);
            break;

        case 'admin-delete-submission':
            if ($method !== 'POST' && $method !== 'DELETE') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            $subId = (int)($input['submission_id'] ?? $_GET['id'] ?? 0);
            $stmt = $pdo->prepare('SELECT * FROM registration_submissions WHERE id = ? AND organization_id = ?');
            $stmt->execute([$subId, $orgId]);
            $sub = $stmt->fetch();
            if (!$sub) jsonError('Data tidak ditemukan', 404);

            // Hapus file-file yang diupload
            $ansFiles = $pdo->prepare('SELECT file_path FROM registration_submission_answers WHERE submission_id = ? AND file_path IS NOT NULL');
            $ansFiles->execute([$subId]);
            foreach ($ansFiles->fetchAll() as $row) {
                if ($row['file_path']) {
                    $realPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $row['file_path']);
                    if (is_file($realPath)) @unlink($realPath);
                }
            }

            $pdo->prepare('DELETE FROM registration_submission_answers WHERE submission_id = ?')->execute([$subId]);
            $pdo->prepare('DELETE FROM registration_submissions WHERE id = ?')->execute([$subId]);

            jsonResponse(['success' => true, 'message' => 'Data pendaftaran berhasil dihapus']);
            break;

        case 'admin-export-submissions-csv':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            $orgRowStmt = $pdo->prepare('SELECT labels FROM organizations WHERE id = ? LIMIT 1');
            $orgRowStmt->execute([$orgId]);
            $orgLabels = getOrgLabels($orgRowStmt->fetch() ?: ['labels' => '{}']);
            $idLabel = getOrgLabel($orgLabels, 'student_id_label', 'NIM');

            $subStmt = $pdo->prepare('SELECT * FROM registration_submissions WHERE organization_id = ? ORDER BY id ASC');
            $subStmt->execute([$orgId]);
            $submissions = $subStmt->fetchAll();

            $fldStmt = $pdo->prepare('SELECT f.* FROM registration_form_fields f JOIN registration_forms rf ON rf.id = f.form_id WHERE rf.organization_id = ? ORDER BY f.sort_order ASC');
            $fldStmt->execute([$orgId]);
            $fields = $fldStmt->fetchAll();

            header('Content-Type: text/csv; charset=UTF-8');
            header('Content-Disposition: attachment; filename="pendaftar_' . date('Y-m-d_His') . '.csv"');
            header('Pragma: no-cache');
            header('Expires: 0');

            $output = fopen('php://output', 'w');
            fprintf($output, chr(0xEF).chr(0xBB).chr(0xBF));

            $headers = ['No', 'ID Registrasi', 'Waktu Pendaftaran', $idLabel, 'Nama Lengkap', 'No. WhatsApp', 'Email', 'Status'];
            foreach ($fields as $f) {
                if ($f['field_key'] !== 'full_name' && $f['field_key'] !== 'nim' && $f['field_key'] !== 'phone' && $f['field_key'] !== 'email') {
                    $headers[] = $f['label'];
                }
            }
            fputcsv($output, $headers);

            $ansMapStmt = $pdo->prepare('SELECT field_id, answer_text, file_path FROM registration_submission_answers WHERE submission_id = ?');

            $no = 1;
            foreach ($submissions as $s) {
                $ansMapStmt->execute([(int)$s['id']]);
                $ansRows = $ansMapStmt->fetchAll();
                $fieldAnswers = [];
                foreach ($ansRows as $ar) {
                    $fieldAnswers[(int)$ar['field_id']] = $ar['file_path'] ?: $ar['answer_text'];
                }

                $row = [
                    $no++,
                    'REG-' . str_pad((string)$s['id'], 4, '0', STR_PAD_LEFT),
                    $s['created_at'],
                    $s['nim'],
                    $s['full_name'],
                    $s['phone'] ?: '-',
                    $s['email'] ?: '-',
                    strtoupper($s['status'])
                ];

                foreach ($fields as $f) {
                    if ($f['field_key'] !== 'full_name' && $f['field_key'] !== 'nim' && $f['field_key'] !== 'phone' && $f['field_key'] !== 'email') {
                        $row[] = $fieldAnswers[(int)$f['id']] ?? '-';
                    }
                }
                fputcsv($output, array_map('sanitizeCsvCell', $row));
            }
            fclose($output);
            exit;

        case 'member-change-pin':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            $currentPin = trim($input['current_pin'] ?? '');
            if (empty($member['is_first_login'])) {
                if (!$currentPin || !password_verify($currentPin, (string)($member['pin_hash'] ?? ''))) {
                    jsonError('PIN saat ini tidak valid', 401);
                }
            }

            $newPin = trim($input['pin'] ?? '');
            if (!preg_match('/^\d{6}$/', $newPin)) {
                jsonError('PIN baru harus 6 digit angka');
            }

            $hash = password_hash($newPin, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare('UPDATE members SET pin_hash = ?, is_first_login = 0 WHERE id = ?');
            $stmt->execute([$hash, $member['id']]);
            $currToken = getAuthToken('ormawa_member_token');
            $pdo->prepare('DELETE FROM member_sessions WHERE member_id = ? AND id != ?')->execute([$member['id'], $currToken]);

            notifyMember(
                $pdo,
                (int)$member['organization_id'],
                (int)$member['id'],
                'PIN Akun Diperbarui',
                'PIN keamanan akun anggota Anda baru saja diperbarui. Jika Anda tidak merasa melakukan perubahan ini, segera hubungi pengurus.',
                'info',
                'profile',
                (int)$member['id'],
                '#/anggota/pengaturan',
                'system'
            );

            jsonResponse(['success' => true, 'message' => 'PIN berhasil diperbarui']);
            break;

        case 'member-update-profile':
            if ($method !== 'PUT' && $method !== 'POST') jsonError('Method not allowed', 405);
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            $reqPhone = normalizePhoneNumber($input['phone'] ?? '');
            $reqEmail = trim($input['email'] ?? '');
            $reqName = trim($input['name'] ?? '');
            $reqNim = trim($input['nim'] ?? '');
            $reqFaculty = trim($input['faculty'] ?? '');
            $reqMajor = trim($input['major'] ?? '');
            $reqYear = !empty($input['year']) ? (int)$input['year'] : null;

            if (!$reqName && !$reqEmail && !$reqPhone && !$reqNim && !$reqFaculty && !$reqMajor && !$reqYear) {
                jsonError('Mohon isi minimal satu data yang ingin diubah');
            }

            // Data terkini anggota
            $currName = (string)($member['name'] ?? '');
            $currEmail = (string)($member['email'] ?? '');
            $currPhone = (string)($member['phone'] ?? '');
            $currNim = (string)($member['nim'] ?? '');
            $currFaculty = (string)($member['faculty'] ?? '');
            $currMajor = (string)($member['major'] ?? '');
            $currYear = !empty($member['year']) ? (int)$member['year'] : null;

            if (
                $reqName === $currName && $reqEmail === $currEmail && $reqPhone === $currPhone &&
                $reqNim === $currNim && $reqFaculty === $currFaculty && $reqMajor === $currMajor &&
                $reqYear === $currYear
            ) {
                jsonError('Data yang Anda masukkan sama dengan data saat ini');
            }

            // Cek apakah ada pengajuan yang masih berstatus 'menunggu'
            $chkStmt = $pdo->prepare('SELECT id FROM member_profile_requests WHERE member_id = ? AND status = "menunggu" LIMIT 1');
            $chkStmt->execute([$member['id']]);
            $existing = $chkStmt->fetch();

            if ($existing) {
                $upStmt = $pdo->prepare('
                    UPDATE member_profile_requests 
                    SET requested_name = ?, requested_email = ?, requested_phone = ?,
                        requested_nim = ?, requested_faculty = ?, requested_major = ?, requested_year = ?,
                        current_name = ?, current_email = ?, current_phone = ?,
                        current_nim = ?, current_faculty = ?, current_major = ?, current_year = ?,
                        updated_at = NOW()
                    WHERE id = ?
                ');
                $upStmt->execute([
                    $reqName, $reqEmail, $reqPhone, $reqNim, $reqFaculty, $reqMajor, $reqYear,
                    $currName, $currEmail, $currPhone, $currNim, $currFaculty, $currMajor, $currYear,
                    $existing['id']
                ]);
            } else {
                $insStmt = $pdo->prepare('
                    INSERT INTO member_profile_requests 
                    (member_id, requested_name, requested_email, requested_phone, requested_nim, requested_faculty, requested_major, requested_year,
                     current_name, current_email, current_phone, current_nim, current_faculty, current_major, current_year, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "menunggu")
                ');
                $insStmt->execute([
                    $member['id'], $reqName, $reqEmail, $reqPhone, $reqNim, $reqFaculty, $reqMajor, $reqYear,
                    $currName, $currEmail, $currPhone, $currNim, $currFaculty, $currMajor, $currYear
                ]);
            }

            jsonResponse([
                'success' => true,
                'message' => 'Permintaan perubahan data diri berhasil diajukan! Data akan otomatis diperbarui setelah disetujui (ACC) oleh Admin.'
            ]);
            break;

        case 'member-profile-request-status':
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            $stmt = $pdo->prepare('
                SELECT * FROM member_profile_requests 
                WHERE member_id = ? 
                ORDER BY id DESC LIMIT 1
            ');
            $stmt->execute([$member['id']]);
            $req = $stmt->fetch();

            jsonResponse(['success' => true, 'request' => $req ?: null]);
            break;

        case 'member-billing':
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            // Jalankan engine penagihan berkala jika ada jadwal yang jatuh tempo
            processRecurringBilling($pdo, (int)$member['organization_id']);

            $stmt = $pdo->prepare('
                SELECT bi.*, bt.name as billing_type_name, bt.period_type,
                       bp.id as payment_id, bp.status as payment_status, bp.paid_at, 
                       bp.receipt_no as payment_receipt_no, bp.proof_path,
                       bp.reject_note as payment_notes, bp.payment_method
                FROM billing_items bi
                LEFT JOIN billing_types bt ON bt.id = bi.billing_type_id
                LEFT JOIN billing_payments bp ON bp.billing_item_id = bi.id AND bp.status IN ("disetujui", "menunggu_konfirmasi")
                WHERE bi.member_id = ?
                ORDER BY bi.id DESC
            ');
            $stmt->execute([$member['id']]);
            $rawItems = $stmt->fetchAll();

            // Fetch organization treasury info
            $orgStmt = $pdo->prepare('SELECT name, short_name, whatsapp, whatsapp_admin, payment_mode, payment_gateway_enabled, payment_gateway_provider, payment_gateway_client_key, payment_gateway_mode, wa_business_provider, wa_business_sender, manual_qris_image, bank_info FROM organizations WHERE id = ?');
            $orgStmt->execute([$member['organization_id']]);
            $orgData = $orgStmt->fetch() ?: [];

            $dues = [];
            $unpaidCount = 0;
            $unpaidTotal = 0;
            $paidTotal = 0;

            foreach ($rawItems as $it) {
                $amount = (int)$it['amount'];
                $isPaid = $it['status'] === 'lunas';
                $isPending = $it['status'] === 'menunggu_konfirmasi' || ($it['payment_status'] ?? '') === 'menunggu_konfirmasi';

                if ($isPaid) {
                    $paidTotal += $amount;
                } else {
                    $unpaidCount++;
                    $unpaidTotal += $amount;
                }

                $rawReceipt = $it['payment_receipt_no'] ?: '';
                if (!$rawReceipt && $isPaid && !empty($it['payment_id'])) {
                    // Fallback generator if empty
                    $rawReceipt = generateReceiptNo((int)$member['organization_id'], $pdo);
                    $pdo->prepare('UPDATE billing_payments SET receipt_no = ? WHERE id = ?')->execute([$rawReceipt, $it['payment_id']]);
                }

                $dues[] = [
                    'id' => 'dues-' . $it['id'],
                    'dbId' => (int)$it['id'],
                    'title' => $it['label'],
                    'category' => $it['billing_type_name'] ?: 'Tagihan Organisasi',
                    'amount' => $amount,
                    'notes' => $it['notes'] ?: '',
                    'dueDate' => $it['due_date'] ? date('d M Y', strtotime($it['due_date'])) : '-',
                    'rawDueDate' => $it['due_date'],
                    'status' => $isPaid ? 'lunas' : ($isPending ? 'menunggu_konfirmasi' : 'menunggak'),
                    'paidAt' => $it['paid_at'] ? date('d M Y H:i', strtotime($it['paid_at'])) : null,
                    'proofPath' => $it['proof_path'] ?: null,
                    'paymentNotes' => $it['payment_notes'] ?: null,
                    'paymentMethod' => $it['payment_method'] ?: null,
                    'receiptNo' => $rawReceipt ?: null
                ];
            }

            jsonResponse([
                'success' => true,
                'dues' => $dues,
                'unpaidCount' => $unpaidCount,
                'unpaidTotal' => $unpaidTotal,
                'paidTotal' => $paidTotal,
                'hasUnpaid' => $unpaidCount > 0,
                'treasury' => [
                    'payment_mode' => $orgData['payment_mode'] ?? (!empty($orgData['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa'),
                    'payment_gateway_enabled' => (bool)($orgData['payment_gateway_enabled'] ?? false),
                    'payment_gateway_provider' => $orgData['payment_gateway_provider'] ?? 'midtrans',
                    'payment_gateway_client_key' => $orgData['payment_gateway_client_key'] ?? '',
                    'payment_gateway_mode' => $orgData['payment_gateway_mode'] ?? 'sandbox',
                    'wa_business_provider' => $orgData['wa_business_provider'] ?? 'fonnte',
                    'whatsapp_admin' => $orgData['whatsapp_admin'] ?: ($orgData['whatsapp'] ?? ''),
                    'manual_qris_image' => $orgData['manual_qris_image'] ?? '',
                    'bank_info' => $orgData['bank_info'] ?? ''
                ]
            ]);
            break;

        case 'member-submit-billing-payment':
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);
            $orgId = (int)$member['organization_id'];

            $billId = (int)($_POST['billing_item_id'] ?? $input['billing_item_id'] ?? 0);
            if (!$billId) jsonError('ID tagihan diperlukan');

            $billStmt = $pdo->prepare('
                SELECT bi.*, bt.name as billing_type_name 
                FROM billing_items bi
                LEFT JOIN billing_types bt ON bt.id = bi.billing_type_id
                WHERE bi.id = ? AND bi.member_id = ?
            ');
            $billStmt->execute([$billId, $member['id']]);
            $bill = $billStmt->fetch();
            if (!$bill) jsonError('Tagihan tidak ditemukan', 404);
            if ($bill['status'] === 'lunas') jsonError('Tagihan sudah lunas');
            if ($bill['status'] === 'menunggu_konfirmasi') jsonError('Bukti pembayaran sudah dikirim dan sedang menunggu verifikasi bendahara');

            // Mode WhatsApp Biasa: bukti bayar dikirim langsung ke chat pengurus, tanpa unggah di aplikasi
            $pmSt = $pdo->prepare('SELECT payment_mode, payment_gateway_enabled FROM organizations WHERE id = ?');
            $pmSt->execute([$orgId]);
            $pmRow = $pmSt->fetch() ?: [];
            $effMode = $pmRow['payment_mode'] ?? (!empty($pmRow['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa');
            if ($effMode === 'wa_biasa') {
                jsonError('Pada mode WhatsApp Biasa, kirim foto bukti transfer langsung ke chat WhatsApp pengurus. Unggahan bukti di aplikasi dinonaktifkan.', 403);
            }

            $proofPath = '';
            if (!empty($_FILES['proof_file']) && $_FILES['proof_file']['error'] === UPLOAD_ERR_OK) {
                $file = $_FILES['proof_file'];
                if ($file['size'] > 5 * 1024 * 1024) jsonError('Ukuran file bukti transfer maksimal 5MB');
                $finfo = new finfo(FILEINFO_MIME_TYPE);
                $mime = $finfo->file($file['tmp_name']);
                $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
                if (!isset($allowed[$mime])) jsonError('Format bukti transfer tidak didukung (harus JPG/PNG/WebP/PDF)');
                $ext = $allowed[$mime];
                $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'payments';
                if (!is_dir($targetDir)) mkdir($targetDir, 0755, true);
                $fname = 'proof_member_bill_' . $billId . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
                if (!move_uploaded_file($file['tmp_name'], $targetDir . DIRECTORY_SEPARATOR . $fname)) {
                    jsonError('Gagal mengunggah bukti transfer');
                }
                $proofPath = 'uploads/payments/' . $fname;
            } elseif (!empty($_POST['proof_path']) || !empty($input['proof_path'])) {
                $proofPath = sanitizeLocalUploadPath($_POST['proof_path'] ?? $input['proof_path'], ['payments']) ?? '';
            }

            if (!$proofPath) jsonError('Bukti transfer wajib dilampirkan');

            // Nominal selalu mengikuti tagihan agar pembukuan tidak bisa dimanipulasi klien
            $amountPaid = (float)$bill['amount'];
            $paymentMethod = trim($_POST['payment_method'] ?? $input['payment_method'] ?? 'Transfer Bank / QRIS');
            $notes = trim($_POST['notes'] ?? $input['notes'] ?? '');

            $pSt = $pdo->prepare('SELECT full_name FROM persons WHERE id = ?');
            $pSt->execute([$member['person_id']]);
            $memberName = $pSt->fetchColumn() ?: ('Anggota #' . $member['id']);

            $pdo->beginTransaction();
            try {
                // Re-check row status with lock to prevent race / double submit
                $lockSt = $pdo->prepare('SELECT status FROM billing_items WHERE id = ? FOR UPDATE');
                $lockSt->execute([$billId]);
                $currStatus = $lockSt->fetchColumn();
                if ($currStatus === 'lunas' || $currStatus === 'menunggu_konfirmasi') {
                    $pdo->rollBack();
                    jsonError('Tagihan ini sedang diproses atau sudah lunas.');
                }

                // 1. Insert billing_payments with status 'menunggu_konfirmasi'
                $insPay = $pdo->prepare('
                    INSERT INTO billing_payments 
                    (billing_item_id, member_id, amount_paid, payment_method, proof_path, status, paid_at, reject_note)
                    VALUES (?, ?, ?, ?, ?, "menunggu_konfirmasi", NOW(), ?)
                ');
                $insPay->execute([$billId, $member['id'], $amountPaid, $paymentMethod, $proofPath, $notes]);
                $paymentId = (int)$pdo->lastInsertId();

                // 2. Update status billing_items
                $pdo->prepare('UPDATE billing_items SET status = "menunggu_konfirmasi", updated_at = NOW() WHERE id = ?')->execute([$billId]);

                // 3. Catat ke finances dengan status 'pending'
                $catName = !empty($bill['billing_type_name']) ? $bill['billing_type_name'] : 'Iuran Anggota';
                $txTitle = $catName . ': ' . $bill['label'] . ' (' . $memberName . ')';
                $txDesc = 'Bukti pembayaran diunggah anggota. Menunggu konfirmasi bendahara.' . ($notes ? " Catatan: {$notes}" : "");

                $pdo->prepare('
                    INSERT INTO finances 
                    (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, billing_payment_id, status)
                    VALUES (?, "income", ?, ?, ?, CURDATE(), ?, ?, ?, "pending")
                ')->execute([$orgId, $txTitle, $catName, $amountPaid, $proofPath, $txDesc, $paymentId]);

                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            // 4. Notifikasi in-app ke all_admins
            $pdo->prepare('
                INSERT INTO notifications 
                (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type)
                VALUES (?, "all_admins", NULL, ?, ?, "payment", "billing", ?, "#/admin/kas", 0, NOW(), "system")
            ')->execute([
                $orgId,
                '💳 Bukti Bayar Tagihan Masuk: ' . $bill['label'],
                'Anggota ' . $memberName . ' telah mengunggah bukti transfer iuran sebesar Rp ' . number_format($amountPaid, 0, ',', '.') . '. Mohon segera verifikasi.',
                $billId
            ]);

            // 4b. Konfirmasi ke anggota bahwa bukti bayar terkirim
            notifyMember(
                $pdo,
                $orgId,
                (int)$member['id'],
                'Bukti Bayar Terkirim: ' . $bill['label'],
                'Bukti pembayaran sebesar Rp ' . number_format($amountPaid, 0, ',', '.') . ' telah dikirim dan sedang menunggu verifikasi bendahara.',
                'payment',
                'billing',
                $billId,
                '#/anggota/kas',
                'system'
            );

            // 5. Notifikasi WA ke admin jika mode WA Business aktif
            $orgSt = $pdo->prepare('SELECT * FROM organizations WHERE id = ?');
            $orgSt->execute([$orgId]);
            $org = $orgSt->fetch() ?: [];

            if (($org['payment_mode'] ?? '') === 'wa_business' && !empty($org['whatsapp_admin'])) {
                $waMsg = "🔔 *Bukti Pembayaran Tagihan Masuk!*\n\n"
                    . "Tagihan: " . $bill['label'] . "\n"
                    . "Anggota: " . $memberName . "\n"
                    . "Nominal: Rp " . number_format($amountPaid, 0, ',', '.') . "\n\n"
                    . "Silakan periksa di Admin Kas Ormawa 2.0 untuk memverifikasi.";
                sendWaBusinessNotification($org, $org['whatsapp_admin'], $waMsg);
            }

            jsonResponse([
                'success' => true,
                'message' => 'Bukti pembayaran berhasil dikirim! Menunggu konfirmasi dari bendahara.',
                'payment_id' => $paymentId,
                'proof_path' => $proofPath
            ]);
            break;

        case 'member-committees':
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            $stmt = $pdo->prepare('
                SELECT cm.*, ec.name as event_name, ec.event_id, cd.name as divisi_name
                FROM committee_members cm
                JOIN event_committees ec ON ec.id = cm.committee_id
                LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                WHERE cm.member_id = ?
                ORDER BY cm.id DESC
            ');
            $stmt->execute([$member['id']]);
            $rows = $stmt->fetchAll();

            $committees = [];
            foreach ($rows as $r) {
                $committees[] = [
                    'committeeId' => (int)$r['committee_id'],
                    'eventId' => (int)$r['event_id'],
                    'eventName' => $r['event_name'],
                    'role' => $r['role_label'],
                    'divisi' => $r['divisi_name'] ?: 'Panitia Inti',
                    'isAdmin' => (bool)$r['is_committee_admin']
                ];
            }

            jsonResponse(['success' => true, 'committees' => $committees]);
            break;

        case 'member-track-record':
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);
            $memberId = (int)$member['id'];

            // 1. Portofolio Proker (Kepanitiaan)
            $pStmt = $pdo->prepare('
                SELECT cm.id as committee_member_id, cm.role_label, 
                       COALESCE(cd.name, "Panitia Inti") as division_name,
                       COALESCE(e.title, ec.name, "Program Kerja") as event_title,
                       e.id as event_id, e.event_date as event_date, e.start_time as start_time, e.end_time as end_time, e.location,
                       e.status as event_status, e.deleted_at
                FROM committee_members cm
                JOIN event_committees ec ON ec.id = cm.committee_id
                LEFT JOIN events e ON e.id = ec.event_id
                LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                WHERE cm.member_id = ?
                ORDER BY COALESCE(e.event_date, cm.joined_at) DESC
            ');
            $pStmt->execute([$memberId]);
            $prokers = $pStmt->fetchAll();

            // 2. Riwayat Kehadiran (Attendance Logs)
            $aStmt = $pdo->prepare('
                SELECT eal.id as log_id, eal.status as attendance_status, eal.method as attendance_method,
                       eal.recorded_at, eal.recorded_role, eal.recorded_division,
                       COALESCE(e.title, eal.event_title_snapshot, "Kegiatan") as event_title,
                       COALESCE(e.event_date, eal.event_date_snapshot) as event_date,
                       COALESCE(e.start_time, NULL) as start_time,
                       COALESCE(e.end_time, NULL) as end_time,
                       COALESCE(e.location, "-") as location,
                       COALESCE(e.category_type, "kegiatan") as category_type,
                       e.deleted_at
                FROM event_attendance_logs eal
                LEFT JOIN events e ON e.id = eal.event_id
                WHERE eal.member_id = ?
                ORDER BY COALESCE(e.event_date, eal.recorded_at) DESC
            ');
            $aStmt->execute([$memberId]);
            $attendances = $aStmt->fetchAll();

            // Summary metrics (NO badges, NO percentage!)
            $totalProker = count($prokers);
            $totalHadir = 0;
            foreach ($attendances as $att) {
                if (($att['attendance_status'] ?? '') === 'hadir') {
                    $totalHadir++;
                }
            }

            jsonResponse([
                'success' => true,
                'prokers' => $prokers,
                'attendances' => $attendances,
                'summary' => [
                    'totalProker' => $totalProker,
                    'totalHadir' => $totalHadir,
                    'totalKegiatan' => count($attendances)
                ]
            ]);
            break;

        // ==========================================
        // 3. ADMIN DASHBOARD METRICS
        // ==========================================
        case 'admin-dashboard':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            $orgId = (int)$admin['organization_id'];

            // 1. Data Ringkasan Kas & Finansial Terintegrasi
            $balStmt = $pdo->prepare('
                SELECT COALESCE(SUM(CASE WHEN transaction_type = "income" THEN amount ELSE -amount END), 0)
                FROM finances 
                WHERE organization_id = ? AND status = "verified"
            ');
            $balStmt->execute([$orgId]);
            $totalBalance = (float)$balStmt->fetchColumn();

            $incMonthStmt = $pdo->prepare('
                SELECT COALESCE(SUM(amount), 0) 
                FROM finances 
                WHERE organization_id = ? AND transaction_type = "income" AND status = "verified"
                  AND YEAR(transaction_date) = YEAR(CURDATE()) AND MONTH(transaction_date) = MONTH(CURDATE())
            ');
            $incMonthStmt->execute([$orgId]);
            $incomeMonth = (float)$incMonthStmt->fetchColumn();

            $expMonthStmt = $pdo->prepare('
                SELECT COALESCE(SUM(amount), 0) 
                FROM finances 
                WHERE organization_id = ? AND transaction_type = "expense" AND status = "verified"
                  AND YEAR(transaction_date) = YEAR(CURDATE()) AND MONTH(transaction_date) = MONTH(CURDATE())
            ');
            $expMonthStmt->execute([$orgId]);
            $expenseMonth = (float)$expMonthStmt->fetchColumn();

            // 2. Data Piutang & Tagihan Iuran Anggota (Prepared Statements)
            $unpaidCntStmt = $pdo->prepare("SELECT count(*) FROM billing_items WHERE organization_id = ? AND status IN ('belum_bayar', 'menunggu', 'unpaid', 'sebagian', 'lewat_jatuh_tempo', 'menunggu_konfirmasi')");
            $unpaidCntStmt->execute([$orgId]);
            $unpaidBillsCount = (int)$unpaidCntStmt->fetchColumn();

            $unpaidAmtStmt = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) FROM billing_items WHERE organization_id = ? AND status IN ('belum_bayar', 'menunggu', 'unpaid', 'sebagian', 'lewat_jatuh_tempo', 'menunggu_konfirmasi')");
            $unpaidAmtStmt->execute([$orgId]);
            $unpaidBillsAmount = (float)$unpaidAmtStmt->fetchColumn();

            // 3. Data Toko / Merchandise (Prepared Statements)
            $ordCntStmt = $pdo->prepare("SELECT count(*) FROM orders WHERE organization_id = ? AND status IN ('menunggu', 'menunggu_verifikasi')");
            $ordCntStmt->execute([$orgId]);
            $storeOrdersCount = (int)$ordCntStmt->fetchColumn();

            $ordRevStmt = $pdo->prepare("
                SELECT COALESCE(SUM(total), 0) FROM orders 
                WHERE organization_id = ? AND status IN ('dibayar', 'diproses', 'dikirim', 'selesai')
                  AND YEAR(COALESCE(paid_at, created_at)) = YEAR(CURDATE()) 
                  AND MONTH(COALESCE(paid_at, created_at)) = MONTH(CURDATE())
            ");
            $ordRevStmt->execute([$orgId]);
            $storeRevenueMonth = (float)$ordRevStmt->fetchColumn();

            // 4. Antrean Persetujuan Pembayaran (Action Center)
            $pendingBillStmt = $pdo->prepare('
                SELECT bp.id as payment_id, bp.amount_paid, bp.paid_at, bp.payment_method, bp.proof_path,
                       bi.id as billing_item_id, bi.label as billing_label,
                       p.full_name as member_name, p.nim
                FROM billing_payments bp
                JOIN billing_items bi ON bi.id = bp.billing_item_id
                JOIN members m ON m.id = bp.member_id
                JOIN persons p ON p.id = m.person_id
                WHERE bi.organization_id = ? AND bp.status = "menunggu_konfirmasi"
                ORDER BY bp.paid_at DESC LIMIT 5
            ');
            $pendingBillStmt->execute([$orgId]);
            $pendingBills = $pendingBillStmt->fetchAll();

            $pendingOrderStmt = $pdo->prepare('
                SELECT id as order_id, order_code, buyer_name, buyer_phone, total, payment_method, proof_path, created_at
                FROM orders
                WHERE organization_id = ? AND status IN ("menunggu", "menunggu_verifikasi") AND proof_path IS NOT NULL AND proof_path != ""
                ORDER BY created_at DESC LIMIT 5
            ');
            $pendingOrderStmt->execute([$orgId]);
            $pendingOrders = $pendingOrderStmt->fetchAll();

            // 5. Rekapitulasi Realisasi Anggaran Program Kerja (Database Proker)
            $prokerStmt = $pdo->prepare('
                SELECT e.id as event_id, e.title, e.event_date, e.start_time, e.end_time, e.location, e.status as event_status,
                       COALESCE(SUM(CASE WHEN f.transaction_type = "income" AND f.status = "verified" THEN f.amount ELSE 0 END), 0) as total_income,
                       COALESCE(SUM(CASE WHEN f.transaction_type = "expense" AND f.status = "verified" THEN f.amount ELSE 0 END), 0) as total_expense
                FROM events e
                LEFT JOIN finances f ON f.event_id = e.id AND f.organization_id = e.organization_id
                WHERE e.organization_id = ? AND e.category_type = "proker" AND e.deleted_at IS NULL
                GROUP BY e.id
                ORDER BY e.event_date DESC LIMIT 6
            ');
            $prokerStmt->execute([$orgId]);
            $prokerBudgetsRaw = $prokerStmt->fetchAll();
            $prokerBudgets = array_map(function($p) {
                $inc = (float)$p['total_income'];
                $exp = (float)$p['total_expense'];
                return [
                    'event_id' => (int)$p['event_id'],
                    'title' => $p['title'],
                    'event_date' => $p['event_date'],
                    'start_time' => $p['start_time'] ?? null,
                    'end_time' => $p['end_time'] ?? null,
                    'location' => $p['location'],
                    'status' => $p['event_status'],
                    'total_income' => $inc,
                    'total_expense' => $exp,
                    'net_balance' => $inc - $exp
                ];
            }, $prokerBudgetsRaw);

            // 6. Counts Dasar (Prepared Statements)
            $cntMemStmt = $pdo->prepare("SELECT count(*) FROM members WHERE organization_id = ? AND deleted_at IS NULL");
            $cntMemStmt->execute([$orgId]);
            $totalMembers = (int)$cntMemStmt->fetchColumn();

            $cntActMemStmt = $pdo->prepare("SELECT count(*) FROM members WHERE organization_id = ? AND status = 'active' AND deleted_at IS NULL");
            $cntActMemStmt->execute([$orgId]);
            $activeMembers = (int)$cntActMemStmt->fetchColumn();

            $cntEvStmt = $pdo->prepare("SELECT count(*) FROM events WHERE organization_id = ? AND deleted_at IS NULL");
            $cntEvStmt->execute([$orgId]);
            $totalEvents = (int)$cntEvStmt->fetchColumn();

            $cntProkStmt = $pdo->prepare("SELECT count(*) FROM events WHERE organization_id = ? AND category_type = 'proker' AND deleted_at IS NULL");
            $cntProkStmt->execute([$orgId]);
            $totalProkers = (int)$cntProkStmt->fetchColumn();

            $cntAnnStmt = $pdo->prepare("SELECT count(*) FROM announcements WHERE organization_id = ?");
            $cntAnnStmt->execute([$orgId]);
            $totalAnnouncements = (int)$cntAnnStmt->fetchColumn();

            $reqCntStmt = $pdo->prepare("
                SELECT count(*) 
                FROM member_profile_requests r
                JOIN members m ON m.id = r.member_id
                WHERE r.status = 'menunggu' AND m.organization_id = ? AND m.deleted_at IS NULL
            ");
            $reqCntStmt->execute([$orgId]);
            $pendingProfileRequests = (int)$reqCntStmt->fetchColumn();

            $perms = getAdminPermissions($pdo, (int)$admin['id'], !empty($admin['is_super_admin']));
            $canKas = in_array('kas', $perms, true);
            $canProduk = in_array('produk', $perms, true);
            $canKegiatan = in_array('kegiatan', $perms, true) || in_array('kepanitiaan', $perms, true);
            $canAnggota = in_array('anggota', $perms, true) || in_array('verifikasi_profil', $perms, true);

            jsonResponse([
                'success' => true,
                'summary' => [
                    'balance' => $canKas ? $totalBalance : null,
                    'income_month' => $canKas ? $incomeMonth : null,
                    'expense_month' => $canKas ? $expenseMonth : null,
                    'unpaid_bills_count' => $canKas ? $unpaidBillsCount : 0,
                    'unpaid_bills_amount' => $canKas ? $unpaidBillsAmount : null,
                    'store_orders_count' => $canProduk ? $storeOrdersCount : 0,
                    'store_revenue_month' => $canProduk ? $storeRevenueMonth : null,
                    'total_prokers' => $canKegiatan ? $totalProkers : 0
                ],
                'pending_approvals' => [
                    'billing_payments' => $canKas ? $pendingBills : [],
                    'orders' => $canProduk ? $pendingOrders : [],
                    'total_pending' => ($canKas ? count($pendingBills) : 0) + ($canProduk ? count($pendingOrders) : 0)
                ],
                'proker_budgets' => ($canKas || $canKegiatan) ? $prokerBudgets : [],
                'counts' => [
                    'members' => $canAnggota ? $totalMembers : 0,
                    'activeMembers' => $canAnggota ? $activeMembers : 0,
                    'events' => $canKegiatan ? $totalEvents : 0,
                    'unpaidBills' => $canKas ? $unpaidBillsCount : 0,
                    'pendingPayments' => $canKas ? count($pendingBills) : 0,
                    'announcements' => $totalAnnouncements,
                    'pendingProfileRequests' => $canAnggota ? $pendingProfileRequests : 0
                ]
            ]);
            break;

        // ==========================================
        // 4. ADMIN MEMBERS MANAGEMENT
        // ==========================================
        case 'admin-members':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $stmt = $pdo->prepare('
                    SELECT m.id, m.member_number as id_label, m.status, m.is_first_login, m.rfid_tag,
                           p.full_name as name, p.nim, p.phone, p.email, p.faculty_name as faculty, p.prodi_name as major,
                           p.photo_path, p.face_enrolled_at,
                           COALESCE(pa.position_label, pos.title, "Anggota") as jabatan,
                           pa.position_id,
                           sg.name as divisi,
                           sg.id as group_id
                    FROM members m
                    LEFT JOIN persons p ON p.id = m.person_id
                    LEFT JOIN position_assignments pa ON pa.member_id = m.id AND pa.is_active = 1
                    LEFT JOIN positions pos ON pos.id = pa.position_id
                    LEFT JOIN structure_groups sg ON sg.id = pos.group_id
                    WHERE m.organization_id = ? AND m.deleted_at IS NULL
                    ORDER BY m.id ASC
                ');
                $stmt->execute([$orgId]);
                $members = $stmt->fetchAll();

                // Fetch billing items for all members in this organization
                $bStmt = $pdo->prepare('
                    SELECT bi.id, bi.member_id, bi.billing_type_id, bi.label, bi.amount, bi.due_date, bi.status,
                           bt.name as type_name
                    FROM billing_items bi
                    LEFT JOIN billing_types bt ON bt.id = bi.billing_type_id
                    WHERE bi.organization_id = ?
                    ORDER BY bi.due_date DESC, bi.id DESC
                ');
                $bStmt->execute([$orgId]);
                $allBills = $bStmt->fetchAll();

                $billsByMember = [];
                foreach ($allBills as $b) {
                    $mid = (int)$b['member_id'];
                    if (!isset($billsByMember[$mid])) {
                        $billsByMember[$mid] = [];
                    }
                    $billsByMember[$mid][] = [
                        'id' => (int)$b['id'],
                        'label' => $b['label'],
                        'type_name' => $b['type_name'] ?: 'Kas Organisasi',
                        'amount' => (float)$b['amount'],
                        'due_date' => $b['due_date'],
                        'status' => $b['status']
                    ];
                }

                foreach ($members as &$m) {
                    $mid = (int)$m['id'];
                    $mBills = $billsByMember[$mid] ?? [];
                    $totalUnpaid = 0.0;
                    $totalPaid = 0.0;
                    $unpaidCount = 0;
                    foreach ($mBills as $bill) {
                        if ($bill['status'] === 'lunas') {
                            $totalPaid += $bill['amount'];
                        } else {
                            $totalUnpaid += $bill['amount'];
                            $unpaidCount++;
                        }
                    }
                    $m['bills'] = $mBills;
                    $m['total_tagihan_belum_lunas'] = $totalUnpaid;
                    $m['total_tagihan_lunas'] = $totalPaid;
                    $m['unpaid_bills_count'] = $unpaidCount;
                    $m['total_bills_count'] = count($mBills);
                }

                jsonResponse(['members' => $members]);
            } elseif ($method === 'POST') {
                $name = trim($input['name'] ?? '');
                $nim = trim($input['nim'] ?? '');
                $phone = normalizePhoneNumber($input['phone'] ?? '');
                $email = trim($input['email'] ?? '');
                $faculty = trim($input['faculty'] ?? '');
                $major = trim($input['major'] ?? '');
                $jabatan = trim($input['jabatan'] ?? 'Anggota');
                $rfidTag = trim($input['rfid_tag'] ?? '');
                $cleanRfid = $rfidTag !== '' ? $rfidTag : null;
                if ($cleanRfid !== null) {
                    $chkRfid = $pdo->prepare('
                        SELECT member_number FROM members 
                        WHERE (rfid_tag = ? OR REPLACE(REPLACE(REPLACE(rfid_tag, ":", ""), "-", ""), " ", "") = REPLACE(REPLACE(REPLACE(?, ":", ""), "-", ""), " ", ""))
                          AND organization_id = ? AND deleted_at IS NULL
                    ');
                    $chkRfid->execute([$cleanRfid, $cleanRfid, $orgId]);
                    $dupMem = $chkRfid->fetchColumn();
                    if ($dupMem) {
                        jsonError('Kartu RFID/NFC ini sudah terdaftar pada anggota nomor: ' . $dupMem);
                    }
                }
                $pin = trim($input['pin'] ?? '');
                if (!$pin) {
                    $pin = (string)random_int(100000, 999999);
                } elseif (!preg_match('/^\d{6}$/', $pin)) {
                    jsonError('PIN anggota harus 6 digit angka');
                }

                if (!$name) jsonError('Nama anggota wajib diisi');

                // Generate member number
                $lastIdStmt = $pdo->prepare('SELECT member_number FROM members WHERE organization_id = ? ORDER BY id DESC LIMIT 1');
                $lastIdStmt->execute([$orgId]);
                $lastNum = $lastIdStmt->fetchColumn() ?: 'M000';
                $nextNum = ((int)substr($lastNum, 1)) + 1;
                $newNumber = 'M' . str_pad((string)$nextNum, 3, '0', STR_PAD_LEFT);

                // Handle photo upload securely
                $photoPath = $input['photo_path'] ?? null;
                $savedPhotoPath = null;
                if ($photoPath && str_starts_with($photoPath, 'data:image/')) {
                    $savedPhotoPath = processBase64Upload($photoPath, 'members', 'member_' . $newNumber);
                } elseif ($photoPath && !str_starts_with($photoPath, 'data:')) {
                    $savedPhotoPath = sanitizeLocalUploadPath($photoPath, ['members']);
                }

                // Insert person
                $pStmt = $pdo->prepare('
                    INSERT INTO persons (organization_id, full_name, nim, phone, email, faculty_name, prodi_name, photo_path) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ');
                $pStmt->execute([$orgId, $name, $nim, $phone, $email, $faculty, $major, $savedPhotoPath]);
                $personId = $pdo->lastInsertId();

                // Insert member
                $pinHash = password_hash($pin, PASSWORD_BCRYPT);
                $mStmt = $pdo->prepare('
                    INSERT INTO members (organization_id, person_id, member_number, pin_hash, status, is_first_login, rfid_tag)
                    VALUES (?, ?, ?, ?, "active", 1, ?)
                ');
                $mStmt->execute([$orgId, $personId, $newNumber, $pinHash, $cleanRfid]);
                $newMemberId = $pdo->lastInsertId();

                $positionId = (int)($input['position_id'] ?? 0);

                // Cari periode/term aktif
                $activeTermStmt = $pdo->prepare('SELECT id FROM organization_terms WHERE organization_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1');
                $activeTermStmt->execute([$orgId]);
                $activeTermId = (int)($activeTermStmt->fetchColumn() ?: 1);

                if ($positionId > 0) {
                    // Ambil title resmi jabatan (jangan nonaktifkan pemegang jabatan lain agar multi-anggota bisa memegang jabatan yang sama)
                    $posTitleStmt = $pdo->prepare('SELECT title FROM positions WHERE id = ?');
                    $posTitleStmt->execute([$positionId]);
                    $officialTitle = $posTitleStmt->fetchColumn() ?: $jabatan;

                    $pdo->prepare('
                        INSERT INTO position_assignments (organization_id, term_id, position_id, member_id, person_id, position_label, is_active)
                        VALUES (?, ?, ?, ?, ?, ?, 1)
                    ')->execute([$orgId, $activeTermId, $positionId, $newMemberId, $personId, $officialTitle]);
                } else {
                    // Jika tidak memilih jabatan terstruktur, cari jabatan default "Anggota" di term aktif atau jabatan pertama
                    $defPosStmt = $pdo->prepare('
                        SELECT p.id, p.title 
                        FROM positions p 
                        JOIN structure_groups sg ON sg.id = p.group_id 
                        WHERE sg.organization_id = ? AND (sg.term_id = ? OR sg.term_id IS NULL)
                        ORDER BY p.id ASC LIMIT 1
                    ');
                    $defPosStmt->execute([$orgId, $activeTermId]);
                    $defPos = $defPosStmt->fetch();
                    $fallbackPosId = $defPos ? (int)$defPos['id'] : 1;
                    $labelToUse = ($jabatan && $jabatan !== 'Anggota') ? $jabatan : 'Anggota';

                    $pdo->prepare('
                        INSERT INTO position_assignments (organization_id, term_id, position_id, member_id, person_id, position_label, is_active)
                        VALUES (?, ?, ?, ?, ?, ?, 1)
                    ')->execute([$orgId, $activeTermId, $fallbackPosId, $newMemberId, $personId, $labelToUse]);
                }

                jsonResponse(['success' => true, 'id' => $newNumber, 'message' => 'Anggota berhasil ditambahkan']);
            }
            break;

        case 'admin-member-update':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];
            $id = $input['id'] ?? '';
            if (!$id) jsonError('ID anggota diperlukan');

            // Find member with organization scope check (IDOR Protection)
            $mStmt = $pdo->prepare('SELECT * FROM members WHERE (id = ? OR member_number = ?) AND organization_id = ?');
            $mStmt->execute([$id, $id, $orgId]);
            $member = $mStmt->fetch();
            if (!$member) jsonError('Anggota tidak ditemukan');

            $status = $input['status'] ?? null;
            $name = $input['name'] ?? null;
            $phone = isset($input['phone']) ? normalizePhoneNumber((string)$input['phone']) : null;
            $email = $input['email'] ?? null;
            $nim = $input['nim'] ?? null;
            $faculty = $input['faculty'] ?? null;
            $major = $input['major'] ?? null;
            $photoPath = $input['photo_path'] ?? null;
            $jabatan = $input['jabatan'] ?? null;

            if ($status !== null) {
                $statusLower = strtolower(trim($status));
                if (in_array($statusLower, ['active', 'aktif'])) {
                    $dbStatus = 'active';
                } elseif (in_array($statusLower, ['pending', 'menunggu', 'menunggu_konfirmasi'])) {
                    $dbStatus = 'pending';
                } elseif (in_array($statusLower, ['rejected', 'ditolak'])) {
                    $dbStatus = 'rejected';
                } else {
                    $dbStatus = 'inactive';
                }
                $pdo->prepare('UPDATE members SET status = ?, reviewed_at = NOW(), reviewed_by = ? WHERE id = ? AND organization_id = ?')
                    ->execute([$dbStatus, $admin['id'], $member['id'], $orgId]);
            }
            if ($member['person_id']) {
                $fields = [];
                $params = [];
                if ($name !== null) { $fields[] = 'full_name = ?'; $params[] = $name; }
                if ($phone !== null) { $fields[] = 'phone = ?'; $params[] = $phone; }
                if ($email !== null) { $fields[] = 'email = ?'; $params[] = $email; }
                if ($nim !== null) { $fields[] = 'nim = ?'; $params[] = $nim; }
                if ($faculty !== null) { $fields[] = 'faculty_name = ?'; $params[] = $faculty; }
                if ($major !== null) { $fields[] = 'prodi_name = ?'; $params[] = $major; }
                if ($photoPath !== null) {
                    $savedPath = $photoPath;
                    // Jika base64 data URI, proses dengan validasi MIME binary yang aman
                    if (str_starts_with($photoPath, 'data:image/')) {
                        $processed = processBase64Upload($photoPath, 'members', 'member_' . $member['id']);
                        if ($processed) {
                            $savedPath = $processed;
                        }
                    }
                    $fields[] = 'photo_path = ?';
                    $params[] = $savedPath;
                }
                if (!empty($fields)) {
                    $params[] = $member['person_id'];
                    $pdo->prepare('UPDATE persons SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
                }
            }

            // Update Kartu RFID / NFC jika dikirim
            $rfidTag = isset($input['rfid_tag']) ? trim((string)$input['rfid_tag']) : null;
            if ($rfidTag !== null) {
                $cleanRfid = $rfidTag !== '' ? $rfidTag : null;
                if ($cleanRfid !== null) {
                    $chkRfid = $pdo->prepare('
                        SELECT member_number FROM members 
                        WHERE (rfid_tag = ? OR REPLACE(REPLACE(REPLACE(rfid_tag, ":", ""), "-", ""), " ", "") = REPLACE(REPLACE(REPLACE(?, ":", ""), "-", ""), " ", ""))
                          AND organization_id = ? AND id != ? AND deleted_at IS NULL
                    ');
                    $chkRfid->execute([$cleanRfid, $cleanRfid, $orgId, $member['id']]);
                    $dupMem = $chkRfid->fetchColumn();
                    if ($dupMem) {
                        jsonError('Kartu RFID/NFC ini sudah terdaftar pada anggota nomor: ' . $dupMem);
                    }
                }
                $pdo->prepare('UPDATE members SET rfid_tag = ? WHERE id = ?')->execute([$cleanRfid, $member['id']]);
            }
            $positionId = isset($input['position_id']) ? (int)$input['position_id'] : null;

            if ($jabatan !== null || $positionId !== null) {
                // Cari periode/term aktif
                $activeTermStmt = $pdo->prepare('SELECT id FROM organization_terms WHERE organization_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1');
                $activeTermStmt->execute([$orgId]);
                $activeTermId = (int)($activeTermStmt->fetchColumn() ?: 1);

                // Nonaktifkan assignment lama anggota ini pada periode aktif
                $pdo->prepare('UPDATE position_assignments SET is_active = 0 WHERE member_id = ? AND term_id = ? AND is_active = 1')
                    ->execute([$member['id'], $activeTermId]);

                if ($positionId && $positionId > 0) {
                    $posTitleStmt = $pdo->prepare('SELECT title FROM positions WHERE id = ?');
                    $posTitleStmt->execute([$positionId]);
                    $officialTitle = $posTitleStmt->fetchColumn() ?: ($jabatan ?: 'Anggota');

                    $pdo->prepare('
                        INSERT INTO position_assignments (organization_id, term_id, position_id, member_id, person_id, position_label, is_active)
                        VALUES (?, ?, ?, ?, ?, ?, 1)
                    ')->execute([$orgId, $activeTermId, $positionId, $member['id'], $member['person_id'], $officialTitle]);
                } else {
                    // Posisi default
                    $defPosStmt = $pdo->prepare('
                        SELECT p.id, p.title 
                        FROM positions p 
                        JOIN structure_groups sg ON sg.id = p.group_id 
                        WHERE sg.organization_id = ? AND (sg.term_id = ? OR sg.term_id IS NULL)
                        ORDER BY p.id ASC LIMIT 1
                    ');
                    $defPosStmt->execute([$orgId, $activeTermId]);
                    $defPos = $defPosStmt->fetch();
                    $fallbackPosId = $defPos ? (int)$defPos['id'] : 1;
                    $labelToUse = ($jabatan && $jabatan !== 'Anggota') ? $jabatan : 'Anggota';

                    $pdo->prepare('
                        INSERT INTO position_assignments (organization_id, term_id, position_id, member_id, person_id, position_label, is_active)
                        VALUES (?, ?, ?, ?, ?, ?, 1)
                    ')->execute([$orgId, $activeTermId, $fallbackPosId, $member['id'], $member['person_id'], $labelToUse]);
                }
            }

            if ($status !== null) {
                $statusLabels = [
                    'active' => ['Keanggotaan Diaktifkan', 'Akun keanggotaan Anda kini berstatus AKTIF. Anda dapat mengakses seluruh layanan anggota.', 'success'],
                    'pending' => ['Status Keanggotaan: Menunggu', 'Status akun keanggotaan Anda diubah menjadi Menunggu Konfirmasi.', 'info'],
                    'rejected' => ['Pendaftaran Keanggotaan Ditolak', 'Status pendaftaran/keanggotaan Anda ditolak oleh pengurus.', 'warning'],
                    'inactive' => ['Keanggotaan Dinonaktifkan', 'Status akun keanggotaan Anda saat ini dinonaktifkan oleh pengurus.', 'warning'],
                ];
                $stInfo = $statusLabels[$dbStatus] ?? ['Pembaruan Status Keanggotaan', 'Status keanggotaan Anda diperbarui menjadi: ' . $dbStatus, 'info'];
                notifyMember($pdo, $orgId, (int)$member['id'], $stInfo[0], $stInfo[1], $stInfo[2], 'profile', (int)$member['id'], '#/anggota', 'admin', (int)$admin['id']);
            }
            if ($jabatan !== null || $positionId !== null) {
                $posLabelNotif = $officialTitle ?? ($labelToUse ?? ($jabatan ?: 'Anggota'));
                notifyMember(
                    $pdo,
                    $orgId,
                    (int)$member['id'],
                    'Pembaruan Jabatan Organisasi',
                    'Jabatan/posisi Anda pada kepengurusan aktif kini tercatat sebagai: ' . $posLabelNotif . '.',
                    'info',
                    'profile',
                    (int)$member['id'],
                    '#/anggota',
                    'admin',
                    (int)$admin['id']
                );
            }

            jsonResponse(['success' => true, 'message' => 'Data anggota diperbarui']);
            break;

        case 'admin-member-reset-pin':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];
            $id = $input['id'] ?? '';
            $newPin = trim($input['pin'] ?? '');
            if (!$id) jsonError('ID anggota diperlukan');
            if (!$newPin) {
                $newPin = (string)random_int(100000, 999999);
            } elseif (!preg_match('/^\d{6}$/', $newPin)) {
                jsonError('PIN anggota harus 6 digit angka');
            }

            $hash = password_hash($newPin, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare('UPDATE members SET pin_hash = ?, is_first_login = 1 WHERE (id = ? OR member_number = ?) AND organization_id = ?');
            $stmt->execute([$hash, $id, $id, $orgId]);
            if ($stmt->rowCount() === 0) {
                jsonError('Anggota tidak ditemukan pada organisasi ini', 404);
            }
            $mIdStmt = $pdo->prepare('SELECT id FROM members WHERE (id = ? OR member_number = ?) AND organization_id = ? LIMIT 1');
            $mIdStmt->execute([$id, $id, $orgId]);
            $resetMemberId = (int)$mIdStmt->fetchColumn();
            if ($resetMemberId > 0) {
                $pdo->prepare('DELETE FROM member_sessions WHERE member_id = ?')->execute([$resetMemberId]);
                notifyMember(
                    $pdo,
                    $orgId,
                    $resetMemberId,
                    'PIN Akun Direset Pengurus',
                    'PIN akun anggota Anda telah direset oleh pengurus. Silakan segera ubah PIN Anda setelah masuk kembali.',
                    'warning',
                    'profile',
                    $resetMemberId,
                    '#/anggota/pengaturan',
                    'admin',
                    (int)$admin['id']
                );
            }
            jsonResponse(['success' => true, 'message' => 'PIN anggota direset ke ' . $newPin]);
            break;

        case 'admin-member-delete':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];
            $id = $input['id'] ?? $_GET['id'] ?? '';
            if (!$id) jsonError('ID anggota diperlukan');

            $mStmt = $pdo->prepare('
                SELECT m.*, p.full_name, p.photo_path
                FROM members m
                LEFT JOIN persons p ON p.id = m.person_id
                WHERE (m.id = ? OR m.member_number = ?) AND m.organization_id = ? AND m.deleted_at IS NULL
                LIMIT 1
            ');
            $mStmt->execute([$id, $id, $orgId]);
            $member = $mStmt->fetch();
            if (!$member) jsonError('Anggota tidak ditemukan', 404);

            $memberDbId = (int)$member['id'];
            $personId = $member['person_id'] ? (int)$member['person_id'] : null;
            $memberName = $member['full_name'] ?: ($member['member_number'] ?: 'Anggota');

            $pdo->beginTransaction();
            try {
                // 1. Putuskan sesi login aktif & relasi operasional
                $pdo->prepare('DELETE FROM member_sessions WHERE member_id = ?')->execute([$memberDbId]);
                $pdo->prepare('UPDATE position_assignments SET is_active = 0, member_id = NULL WHERE member_id = ? AND organization_id = ?')->execute([$memberDbId, $orgId]);
                $pdo->prepare('DELETE FROM committee_members WHERE member_id = ?')->execute([$memberDbId]);
                $pdo->prepare('DELETE FROM notifications WHERE organization_id = ? AND target_type = "member" AND target_id = ?')->execute([$orgId, $memberDbId]);
                $pdo->prepare('UPDATE admin_users SET member_id = NULL WHERE member_id = ? AND organization_id = ?')->execute([$memberDbId, $orgId]);

                try {
                    $pdo->prepare('DELETE FROM member_profile_requests WHERE member_id = ?')->execute([$memberDbId]);
                } catch (Throwable $e) {}
                try {
                    $pdo->prepare('UPDATE registration_submissions SET member_id = NULL WHERE member_id = ? AND organization_id = ?')->execute([$memberDbId, $orgId]);
                } catch (Throwable $e) {}

                // Hapus tagihan yang belum lunas & belum memiliki riwayat pembayaran
                $pdo->prepare('
                    DELETE bi FROM billing_items bi
                    LEFT JOIN billing_payments bp ON bp.billing_item_id = bi.id
                    WHERE bi.member_id = ? AND bi.organization_id = ? AND bi.status != "lunas" AND bp.id IS NULL
                ')->execute([$memberDbId, $orgId]);

                // 2. Cek apakah masih ada riwayat historis/transaksional yang harus dijaga
                $historyCount = 0;
                $countQueries = [
                    ['SELECT COUNT(*) FROM billing_items WHERE member_id = ? AND organization_id = ?', [$memberDbId, $orgId]],
                    ['SELECT COUNT(*) FROM billing_payments WHERE member_id = ?', [$memberDbId]],
                    ['SELECT COUNT(*) FROM event_attendance_logs WHERE member_id = ? AND organization_id = ?', [$memberDbId, $orgId]],
                    ['SELECT COUNT(*) FROM meeting_attendance WHERE member_id = ?', [$memberDbId]],
                    ['SELECT COUNT(*) FROM member_committee_history WHERE member_id = ?', [$memberDbId]],
                    ['SELECT COUNT(*) FROM event_participants WHERE member_id = ? AND organization_id = ?', [$memberDbId, $orgId]],
                    ['SELECT COUNT(*) FROM orders WHERE member_id = ? AND organization_id = ?', [$memberDbId, $orgId]],
                ];
                foreach ($countQueries as [$sql, $params]) {
                    $st = $pdo->prepare($sql);
                    $st->execute($params);
                    $historyCount += (int)$st->fetchColumn();
                }

                $isSoftDelete = $historyCount > 0;
                if ($isSoftDelete) {
                    // Soft delete agar riwayat kas, presensi, kepanitiaan, dan pesanan tidak korup
                    // Kosongkan rfid_tag & pin_hash agar kartu RFID bisa dipakai ulang dan akun tidak bisa diakses
                    $pdo->prepare('
                        UPDATE members
                        SET deleted_at = NOW(), status = "inactive", rfid_tag = NULL, pin_hash = NULL
                        WHERE id = ? AND organization_id = ?
                    ')->execute([$memberDbId, $orgId]);
                } else {
                    // Belum ada riwayat transaksi/presensi: Hard delete aman
                    $pdo->prepare('DELETE FROM members WHERE id = ? AND organization_id = ?')->execute([$memberDbId, $orgId]);

                    if ($personId) {
                        $refStmt = $pdo->prepare('
                            SELECT (
                                (SELECT COUNT(*) FROM members WHERE person_id = ?) +
                                (SELECT COUNT(*) FROM position_assignments WHERE person_id = ?)
                            ) as total_ref
                        ');
                        $refStmt->execute([$personId, $personId]);
                        $totalRef = (int)$refStmt->fetchColumn();
                        if ($totalRef === 0) {
                            try {
                                $pdo->prepare('UPDATE registration_submissions SET person_id = NULL WHERE person_id = ? AND organization_id = ?')->execute([$personId, $orgId]);
                            } catch (Throwable $e) {}
                            $pdo->prepare('DELETE FROM persons WHERE id = ? AND organization_id = ?')->execute([$personId, $orgId]);
                        }
                    }
                }

                $pdo->commit();

                jsonResponse([
                    'success' => true,
                    'isSoftDelete' => $isSoftDelete,
                    'message' => $isSoftDelete
                        ? "Anggota {$memberName} berhasil dihapus. Akses, jabatan, kepanitiaan, dan tagihan belum lunas telah dibersihkan, sementara {$historyCount} riwayat transaksi/presensi tetap diarsipkan."
                        : "Anggota {$memberName} dan seluruh data terkait berhasil dihapus permanen."
                ]);
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                error_log('[ORMAWA DELETE MEMBER] ' . $e->getMessage());
                $isDebug = ((string)appEnv('ORMAWA_DEBUG', 'false')) === 'true';
                jsonError($isDebug ? ('Gagal menghapus anggota: ' . $e->getMessage()) : 'Gagal menghapus data anggota. Silakan coba lagi.', 500);
            }
            break;

        case 'admin-export-members-csv':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'anggota');
            $orgId = (int)$admin['organization_id'];

            $stmt = $pdo->prepare('
                SELECT m.id, m.member_number, m.status, m.rfid_tag, m.card_orientation,
                       m.joined_at, m.last_login_at, m.created_at,
                       p.full_name, p.nim, p.phone, p.email, p.faculty_name, p.prodi_name,
                       p.batch_year, p.face_enrolled_at,
                       COALESCE(pa.position_label, pos.title, "Anggota") as jabatan,
                       sg.name as divisi,
                       (SELECT COUNT(*) FROM event_attendance_logs eal WHERE eal.member_id = m.id AND eal.organization_id = m.organization_id) as attendance_count
                FROM members m
                LEFT JOIN persons p ON p.id = m.person_id
                LEFT JOIN position_assignments pa ON pa.member_id = m.id AND pa.is_active = 1
                LEFT JOIN positions pos ON pos.id = pa.position_id
                LEFT JOIN structure_groups sg ON sg.id = pos.group_id
                WHERE m.organization_id = ? AND m.deleted_at IS NULL
                ORDER BY m.id ASC
            ');
            $stmt->execute([$orgId]);
            $members = $stmt->fetchAll();

            // Ambil ringkasan tagihan per anggota
            $bStmt = $pdo->prepare('
                SELECT member_id, amount, status
                FROM billing_items
                WHERE organization_id = ?
            ');
            $bStmt->execute([$orgId]);
            $billsByMember = [];
            foreach ($bStmt->fetchAll() as $b) {
                $mid = (int)$b['member_id'];
                if (!isset($billsByMember[$mid])) {
                    $billsByMember[$mid] = ['total' => 0, 'paid' => 0.0, 'unpaid' => 0.0, 'unpaid_count' => 0];
                }
                $billsByMember[$mid]['total']++;
                if ($b['status'] === 'lunas') {
                    $billsByMember[$mid]['paid'] += (float)$b['amount'];
                } else {
                    $billsByMember[$mid]['unpaid'] += (float)$b['amount'];
                    $billsByMember[$mid]['unpaid_count']++;
                }
            }

            $orgRowStmt = $pdo->prepare('SELECT labels FROM organizations WHERE id = ? LIMIT 1');
            $orgRowStmt->execute([$orgId]);
            $orgLabels = getOrgLabels($orgRowStmt->fetch() ?: ['labels' => '{}']);
            $idLabel = getOrgLabel($orgLabels, 'student_id_label', 'NIM');
            $facultyLabel = getOrgLabel($orgLabels, 'faculty_label', 'Fakultas');
            $majorLabel = getOrgLabel($orgLabels, 'major_label', 'Program Studi');
            $batchLabel = getOrgLabel($orgLabels, 'batch_label', 'Angkatan');

            header('Content-Type: text/csv; charset=UTF-8');
            header('Content-Disposition: attachment; filename="data_anggota_' . date('Y-m-d_His') . '.csv"');
            header('Pragma: no-cache');
            header('Expires: 0');

            $output = fopen('php://output', 'w');
            fprintf($output, chr(0xEF) . chr(0xBB) . chr(0xBF));

            fputcsv($output, [
                'No',
                'Nomor Anggota',
                'Nama Lengkap',
                $idLabel,
                'Status',
                'Jabatan',
                'Divisi',
                $facultyLabel,
                $majorLabel,
                $batchLabel,
                'No. WhatsApp',
                'Email',
                'Kartu RFID/NFC',
                'Wajah Terdaftar',
                'Jumlah Kehadiran',
                'Total Tagihan',
                'Tagihan Lunas (Rp)',
                'Tagihan Belum Lunas (Rp)',
                'Jumlah Belum Lunas',
                'Orientasi Kartu',
                'Tanggal Bergabung',
                'Terakhir Login'
            ]);

            $no = 1;
            foreach ($members as $m) {
                $mid = (int)$m['id'];
                $billInfo = $billsByMember[$mid] ?? ['total' => 0, 'paid' => 0, 'unpaid' => 0, 'unpaid_count' => 0];
                fputcsv($output, array_map('sanitizeCsvCell', [
                    $no++,
                    $m['member_number'] ?: '-',
                    $m['full_name'] ?: '-',
                    $m['nim'] ?: '-',
                    strtoupper($m['status'] ?: '-'),
                    $m['jabatan'] ?: 'Anggota',
                    $m['divisi'] ?: '-',
                    $m['faculty_name'] ?: '-',
                    $m['prodi_name'] ?: '-',
                    $m['batch_year'] ?: '-',
                    $m['phone'] ?: '-',
                    $m['email'] ?: '-',
                    $m['rfid_tag'] ?: '-',
                    $m['face_enrolled_at'] ? 'Ya' : 'Belum',
                    (int)$m['attendance_count'],
                    (int)$billInfo['total'],
                    (float)$billInfo['paid'],
                    (float)$billInfo['unpaid'],
                    (int)$billInfo['unpaid_count'],
                    $m['card_orientation'] ?: 'horizontal',
                    $m['joined_at'] ?: ($m['created_at'] ?: '-'),
                    $m['last_login_at'] ?: '-'
                ]));
            }

            fclose($output);
            exit;
            break;

        case 'admin-export-finances-csv':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            $fStmt = $pdo->prepare('
                SELECT f.id, f.title, f.transaction_type, f.amount, f.transaction_date,
                       f.category, f.description, f.status, f.receipt_number,
                       f.proof_path, f.created_at,
                       e.title as event_title,
                       p.full_name as created_by_name
                FROM finances f
                LEFT JOIN events e ON e.id = f.event_id
                LEFT JOIN admin_users au ON au.id = f.created_by
                LEFT JOIN persons p ON p.id = au.person_id
                WHERE f.organization_id = ?
                ORDER BY f.transaction_date DESC, f.id DESC
            ');
            $fStmt->execute([$orgId]);
            $finances = $fStmt->fetchAll();

            header('Content-Type: text/csv; charset=UTF-8');
            header('Content-Disposition: attachment; filename="keuangan_' . date('Y-m-d_His') . '.csv"');
            header('Pragma: no-cache');
            header('Expires: 0');

            $fout = fopen('php://output', 'w');
            fprintf($fout, chr(0xEF) . chr(0xBB) . chr(0xBF));

            fputcsv($fout, [
                'No',
                'No. Kwitansi',
                'Tanggal',
                'Judul Transaksi',
                'Kategori',
                'Jenis',
                'Nominal (Rp)',
                'Status',
                'Keterangan',
                'Kegiatan Terkait',
                'Dibuat Oleh',
                'Dibuat Pada'
            ]);

            $fno = 1;
            foreach ($finances as $f) {
                $receiptNo = $f['receipt_number'] ?: ('KW-' . date('Y', strtotime($f['transaction_date'] ?: $f['created_at'])) . str_pad((string)$f['id'], 5, '0', STR_PAD_LEFT));
                fputcsv($fout, array_map('sanitizeCsvCell', [
                    $fno++,
                    $receiptNo,
                    $f['transaction_date'] ?: '-',
                    $f['title'] ?: '-',
                    $f['category'] ?: '-',
                    $f['transaction_type'] === 'income' ? 'Kas Masuk' : 'Kas Keluar',
                    (float)($f['amount'] ?? 0),
                    $f['status'] === 'verified' ? 'Terverifikasi' : 'Pending',
                    $f['description'] ?: '-',
                    $f['event_title'] ?: '-',
                    $f['created_by_name'] ?: '-',
                    $f['created_at'] ?: '-'
                ]));
            }

            fclose($fout);
            exit;
            break;

        // ==========================================
        // 5. ADMIN EVENTS & SPONSORS
        // ==========================================
        case 'admin-events':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $stmt = $pdo->prepare('
                    SELECT e.*,
                           (SELECT COUNT(*) FROM event_participants ep
                            WHERE ep.event_id = e.id AND ep.status != "ditolak" AND ep.payment_status NOT IN ("ditolak","dibatalkan")) as registered_count,
                           (SELECT COUNT(*) FROM event_participants ep
                            WHERE ep.event_id = e.id AND ep.payment_status = "menunggu_verifikasi") as pending_verification_count,
                           (SELECT COALESCE(SUM(ep.amount), 0) FROM event_participants ep
                            WHERE ep.event_id = e.id AND ep.payment_status = "lunas") as ticket_revenue
                    FROM events e
                    WHERE e.organization_id = ? AND e.deleted_at IS NULL
                    ORDER BY e.id DESC
                ');
                $stmt->execute([$orgId]);
                $events = $stmt->fetchAll();
                foreach ($events as &$ev) {
                    $ev['sponsor_logos'] = json_decode($ev['sponsor_logos'] ?: '[]', true);
                    $ev['date'] = $ev['event_date'];
                    $ev['category_type'] = $ev['category_type'] ?? 'kegiatan';
                    $ev['registered_count'] = (int)($ev['registered_count'] ?? 0);
                    $ev['pending_verification_count'] = (int)($ev['pending_verification_count'] ?? 0);
                    $ev['ticket_revenue'] = (float)($ev['ticket_revenue'] ?? 0);
                }
                jsonResponse(['events' => $events]);
            } elseif ($method === 'POST') {
                $title = trim($input['title'] ?? '');
                if (!$title) jsonError('Judul kegiatan wajib diisi');
                $desc = trim($input['description'] ?? '');
                $location = trim($input['location'] ?? 'Kampus');
                $date = trim($input['date'] ?? date('Y-m-d'));
                $type = trim($input['type'] ?? 'gratis');
                $categoryType = trim($input['category_type'] ?? 'kegiatan');
                if (!in_array($categoryType, ['proker', 'kegiatan', 'internal'], true)) $categoryType = 'kegiatan';
                $price = (int)($input['price'] ?? 0);
                $capacity = isset($input['capacity']) && $input['capacity'] !== '' && (int)$input['capacity'] > 0 ? (int)$input['capacity'] : null;
                $requireApproval = !empty($input['require_approval']) ? 1 : 0;
                $regDeadline = !empty($input['registration_deadline']) ? trim((string)$input['registration_deadline']) : null;
                $status = trim($input['status'] ?? 'terbuka');
                $sponsors = is_array($input['sponsor_logos'] ?? null) ? json_encode($input['sponsor_logos']) : '[]';
                $slug = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $title), '-')) . '-' . time();

                $normalizeTime = function ($t) {
                    $t = trim((string)$t);
                    if ($t === '') return null;
                    return preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $t) ? $t . ':00' : null;
                };
                $startTime = $normalizeTime($input['start_time'] ?? '');
                $endTime = $normalizeTime($input['end_time'] ?? '');

                $stmt = $pdo->prepare('
                    INSERT INTO events 
                    (organization_id, title, slug, description, location, event_date, start_time, end_time, type, category_type, price, capacity, require_approval, registration_deadline, status, sponsor_logos, created_by) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ');
                $stmt->execute([$orgId, $title, $slug, $desc, $location, $date, $startTime, $endTime, $type, $categoryType, $price, $capacity, $requireApproval, $regDeadline, $status, $sponsors, $admin['id']]);
                $newEventId = $pdo->lastInsertId();

                // Jika proker, otomatis siapkan struktur panitia induk jika belum ada
                if ($categoryType === 'proker') {
                    $cStmt = $pdo->prepare('INSERT INTO event_committees (organization_id, event_id, name, created_by) VALUES (?, ?, ?, ?)');
                    $cStmt->execute([$orgId, $newEventId, "Panitia Pelaksana: $title", $admin['id']]);
                }

                if ($status === 'terbuka') {
                    $jenisLabel = $categoryType === 'proker' ? 'Program Kerja Baru' : 'Kegiatan Baru';
                    $jadwalText = $date . ($startTime ? ' ' . substr($startTime, 0, 5) . ($endTime ? ' - ' . substr($endTime, 0, 5) : '') : '');
                    notifyActiveMembers(
                        $pdo,
                        $orgId,
                        $jenisLabel . ': ' . $title,
                        'Jadwal: ' . $jadwalText . ' • Lokasi: ' . $location . '. Ketuk untuk melihat rincian kegiatan.',
                        'event',
                        'event',
                        (int)$newEventId,
                        '#/kegiatan/' . $newEventId,
                        'admin',
                        (int)$admin['id']
                    );
                }

                jsonResponse(['success' => true, 'id' => $newEventId, 'message' => ($categoryType === 'proker' ? 'Program Kerja' : 'Kegiatan') . ' berhasil dibuat']);
            }
            break;

        case 'admin-event-update':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];
            $id = (int)($input['id'] ?? 0);
            if (!$id) jsonError('ID kegiatan diperlukan');

            $title = $input['title'] ?? null;
            $location = $input['location'] ?? null;
            $date = $input['date'] ?? null;
            $desc = $input['description'] ?? null;
            $type = $input['type'] ?? null;
            $price = isset($input['price']) ? (int)$input['price'] : null;
            $categoryType = $input['category_type'] ?? null;
            $status = $input['status'] ?? null;
            $sponsors = isset($input['sponsor_logos']) ? json_encode($input['sponsor_logos']) : null;

            $normalizeTime = function ($t) {
                $t = trim((string)$t);
                if ($t === '') return null;
                return preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $t) ? $t . ':00' : null;
            };

            $fields = [];
            $params = [];
            if ($title !== null) { $fields[] = 'title = ?'; $params[] = $title; }
            if ($location !== null) { $fields[] = 'location = ?'; $params[] = $location; }
            if ($date !== null) { $fields[] = 'event_date = ?'; $params[] = $date; }
            if (array_key_exists('start_time', $input)) { $fields[] = 'start_time = ?'; $params[] = $normalizeTime($input['start_time']); }
            if (array_key_exists('end_time', $input)) { $fields[] = 'end_time = ?'; $params[] = $normalizeTime($input['end_time']); }
            if ($desc !== null) { $fields[] = 'description = ?'; $params[] = $desc; }
            if ($type !== null) { $fields[] = 'type = ?'; $params[] = $type; }
            if ($price !== null) { $fields[] = 'price = ?'; $params[] = $price; }
            if (array_key_exists('capacity', $input)) {
                $cap = $input['capacity'] !== '' && $input['capacity'] !== null && (int)$input['capacity'] > 0 ? (int)$input['capacity'] : null;
                $fields[] = 'capacity = ?';
                $params[] = $cap;
            }
            if (array_key_exists('require_approval', $input)) {
                $fields[] = 'require_approval = ?';
                $params[] = !empty($input['require_approval']) ? 1 : 0;
            }
            if (array_key_exists('registration_deadline', $input)) {
                $fields[] = 'registration_deadline = ?';
                $params[] = !empty($input['registration_deadline']) ? trim((string)$input['registration_deadline']) : null;
            }
            if ($categoryType !== null && in_array($categoryType, ['proker', 'kegiatan', 'internal'], true)) {
                $fields[] = 'category_type = ?';
                $params[] = $categoryType;
            }
            if ($status !== null) { $fields[] = 'status = ?'; $params[] = $status; }
            if ($sponsors !== null) { $fields[] = 'sponsor_logos = ?'; $params[] = $sponsors; }

            if (!empty($fields)) {
                $oldEvStmt = $pdo->prepare('SELECT title, event_date, location, status FROM events WHERE id = ? AND organization_id = ?');
                $oldEvStmt->execute([$id, $orgId]);
                $oldEv = $oldEvStmt->fetch();

                $params[] = $id;
                $params[] = $orgId;
                $pdo->prepare('UPDATE events SET ' . implode(', ', $fields) . ' WHERE id = ? AND organization_id = ?')->execute($params);

                if ($oldEv && (
                    ($date !== null && $date !== $oldEv['event_date']) ||
                    ($location !== null && $location !== $oldEv['location']) ||
                    ($status !== null && $status !== $oldEv['status'])
                )) {
                    $finalTitle = $title ?? $oldEv['title'];
                    $finalDate = $date ?? $oldEv['event_date'];
                    $finalLoc = $location ?? $oldEv['location'];
                    $finalStatus = $status ?? $oldEv['status'];
                    notifyActiveMembers(
                        $pdo,
                        $orgId,
                        'Pembaruan Kegiatan: ' . $finalTitle,
                        'Informasi kegiatan diperbarui. Jadwal: ' . $finalDate . ' • Lokasi: ' . $finalLoc . ' • Status: ' . $finalStatus . '.',
                        'event',
                        'event',
                        $id,
                        '#/kegiatan/' . $id,
                        'admin',
                        (int)$admin['id']
                    );
                }
            }

            // Jika judul diupdate dan proker, perbarui juga nama kepanitiaan
            if ($title !== null) {
                $pdo->prepare('UPDATE event_committees SET name = ? WHERE event_id = ? AND organization_id = ?')
                    ->execute(["Panitia Pelaksana: $title", $id, $orgId]);
            }

            // Sinkronkan snapshot riwayat presensi agar sesuai dengan judul / tanggal yang baru diperbarui
            if ($title !== null || $date !== null) {
                $snapFields = [];
                $snapParams = [];
                if ($title !== null) { $snapFields[] = 'event_title_snapshot = ?'; $snapParams[] = $title; }
                if ($date !== null) { $snapFields[] = 'event_date_snapshot = ?'; $snapParams[] = $date; }
                $snapParams[] = $id;
                $snapParams[] = $orgId;
                $pdo->prepare('UPDATE event_attendance_logs SET ' . implode(', ', $snapFields) . ' WHERE event_id = ? AND organization_id = ?')
                    ->execute($snapParams);
            }

            jsonResponse(['success' => true, 'message' => 'Kegiatan berhasil diperbarui']);
            break;

        case 'admin-event-committee':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            $perms = getAdminPermissions($pdo, (int)$admin['id'], !empty($admin['is_super_admin']));
            if (!in_array('kepanitiaan', $perms, true) && !in_array('kegiatan', $perms, true)) {
                jsonError('Akses ditolak: Anda tidak memiliki izin untuk fitur kepanitiaan', 403);
            }
            $orgId = (int)$admin['organization_id'];

            $eventId = (int)($_GET['event_id'] ?? $input['event_id'] ?? 0);
            if (!$eventId) jsonError('ID kegiatan diperlukan');

            // Cek kegiatan
            $evStmt = $pdo->prepare('SELECT id, title, category_type, status FROM events WHERE id = ? AND organization_id = ?');
            $evStmt->execute([$eventId, $orgId]);
            $event = $evStmt->fetch();
            if (!$event) jsonError('Kegiatan tidak ditemukan', 404);

            // Pastikan event_committees ada
            $cStmt = $pdo->prepare('SELECT * FROM event_committees WHERE event_id = ? AND organization_id = ?');
            $cStmt->execute([$eventId, $orgId]);
            $committee = $cStmt->fetch();
            if (!$committee) {
                $pdo->prepare('INSERT INTO event_committees (organization_id, event_id, name, created_by) VALUES (?, ?, ?, ?)')
                    ->execute([$orgId, $eventId, 'Panitia Pelaksana: ' . $event['title'], $admin['id']]);
                $committeeId = (int)$pdo->lastInsertId();
                $cStmt->execute([$eventId, $orgId]);
                $committee = $cStmt->fetch();
            } else {
                $committeeId = (int)$committee['id'];
            }

            if ($method === 'GET') {
                $divStmt = $pdo->prepare('SELECT * FROM committee_divisions WHERE committee_id = ? ORDER BY sort_order ASC, id ASC');
                $divStmt->execute([$committeeId]);
                $divisions = $divStmt->fetchAll();

                $cmStmt = $pdo->prepare('
                    SELECT cm.id as committee_member_id, cm.committee_id, cm.division_id, cm.member_id, cm.role_label, cm.is_committee_admin,
                           p.full_name as member_name, p.nim, p.photo_path,
                           cd.name as division_name
                    FROM committee_members cm
                    JOIN members m ON m.id = cm.member_id
                    JOIN persons p ON p.id = m.person_id
                    LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                    WHERE cm.committee_id = ?
                    ORDER BY cm.id ASC
                ');
                $cmStmt->execute([$committeeId]);
                $members = $cmStmt->fetchAll();

                $mStmt = $pdo->prepare('
                    SELECT m.id, p.full_name as name, p.nim, p.faculty_name as faculty, p.photo_path
                    FROM members m
                    JOIN persons p ON p.id = m.person_id
                    WHERE m.organization_id = ? AND m.deleted_at IS NULL AND m.status = "active"
                    ORDER BY p.full_name ASC
                ');
                $mStmt->execute([$orgId]);
                $availableMembers = $mStmt->fetchAll();

                jsonResponse([
                    'success' => true,
                    'committee' => $committee,
                    'divisions' => $divisions,
                    'members' => $members,
                    'available_members' => $availableMembers
                ]);
            } elseif ($method === 'POST') {
                $subAction = trim($input['sub_action'] ?? 'assign_member');

                if ($subAction === 'add_division') {
                    $divName = trim($input['name'] ?? '');
                    if (!$divName) jsonError('Nama seksi/divisi wajib diisi');
                    $order = (int)($input['sort_order'] ?? 0);
                    $insDiv = $pdo->prepare('INSERT INTO committee_divisions (committee_id, name, sort_order) VALUES (?, ?, ?)');
                    $insDiv->execute([$committeeId, $divName, $order]);
                    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Divisi kepanitiaan berhasil ditambahkan']);
                } elseif ($subAction === 'delete_division') {
                    $divId = (int)($input['division_id'] ?? 0);
                    $pdo->prepare('DELETE FROM committee_divisions WHERE id = ? AND committee_id = ?')->execute([$divId, $committeeId]);
                    jsonResponse(['success' => true, 'message' => 'Divisi kepanitiaan dihapus']);
                } elseif ($subAction === 'assign_member') {
                    $memberId = (int)($input['member_id'] ?? 0);
                    $roleLabel = trim($input['role_label'] ?? '');
                    $divId = !empty($input['division_id']) ? (int)$input['division_id'] : null;
                    $isAdmin = !empty($input['is_committee_admin']) ? 1 : 0;

                    if (!$memberId) jsonError('Pilih anggota terlebih dahulu');
                    if (!$roleLabel) jsonError('Jabatan kepanitiaan wajib diisi (mis: Ketua Pelaksana, Sie Acara)');

                    // Cek anggota milik organisasi
                    $mCheck = $pdo->prepare('SELECT id FROM members WHERE id = ? AND organization_id = ?');
                    $mCheck->execute([$memberId, $orgId]);
                    if (!$mCheck->fetchColumn()) jsonError('Anggota tidak valid');

                    $insCm = $pdo->prepare('
                        INSERT INTO committee_members (committee_id, division_id, member_id, role_label, is_committee_admin)
                        VALUES (?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE division_id = VALUES(division_id), role_label = VALUES(role_label), is_committee_admin = VALUES(is_committee_admin)
                    ');
                    $insCm->execute([$committeeId, $divId, $memberId, $roleLabel, $isAdmin]);

                    notifyMember(
                        $pdo,
                        $orgId,
                        $memberId,
                        'Penugasan Kepanitiaan: ' . $event['title'],
                        'Anda ditugaskan sebagai "' . $roleLabel . '" dalam kepanitiaan kegiatan "' . $event['title'] . '".',
                        'event',
                        'event',
                        $eventId,
                        '#/anggota/panitia',
                        'admin',
                        (int)$admin['id']
                    );

                    jsonResponse(['success' => true, 'message' => 'Anggota berhasil ditugaskan ke kepanitiaan']);
                } elseif ($subAction === 'remove_member') {
                    $cmId = (int)($input['committee_member_id'] ?? 0);
                    $memberId = (int)($input['member_id'] ?? 0);
                    if ($cmId && !$memberId) {
                        $rmStmt = $pdo->prepare('SELECT member_id FROM committee_members WHERE id = ? AND committee_id = ?');
                        $rmStmt->execute([$cmId, $committeeId]);
                        $memberId = (int)$rmStmt->fetchColumn();
                    }
                    if ($cmId) {
                        $pdo->prepare('DELETE FROM committee_members WHERE id = ? AND committee_id = ?')->execute([$cmId, $committeeId]);
                    } elseif ($memberId) {
                        $pdo->prepare('DELETE FROM committee_members WHERE member_id = ? AND committee_id = ?')->execute([$memberId, $committeeId]);
                    }
                    if ($memberId > 0) {
                        notifyMember(
                            $pdo,
                            $orgId,
                            $memberId,
                            'Perubahan Kepanitiaan: ' . $event['title'],
                            'Keanggotaan Anda pada kepanitiaan kegiatan "' . $event['title'] . '" telah diperbarui/dilepas oleh pengurus.',
                            'info',
                            'event',
                            $eventId,
                            '#/anggota/panitia',
                            'admin',
                            (int)$admin['id']
                        );
                    }
                    jsonResponse(['success' => true, 'message' => 'Anggota dilepas dari kepanitiaan']);
                } else {
                    jsonError('Sub-action tidak dikenal');
                }
            }
            break;

        case 'admin-event-delete':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];
            $id = (int)($input['id'] ?? $_GET['id'] ?? 0);
            if (!$id) jsonError('ID kegiatan diperlukan');

            // Cek apakah kegiatan ini sudah memiliki catatan absensi (Prepared Statement)
            $chkAtt = $pdo->prepare('SELECT count(*) FROM event_attendance_logs WHERE event_id = ? AND organization_id = ?');
            $chkAtt->execute([$id, $orgId]);
            $attCount = (int)$chkAtt->fetchColumn();

            if ($attCount > 0) {
                // SOFT DELETE: Tandai deleted_at agar riwayat absensi anggota tidak hilang / tidak korup
                $pdo->prepare('UPDATE events SET deleted_at = NOW(), status = "dibatalkan" WHERE id = ? AND organization_id = ?')
                    ->execute([$id, $orgId]);
                jsonResponse([
                    'success' => true, 
                    'isSoftDelete' => true,
                    'message' => "Kegiatan berhasil diarsipkan. Riwayat $attCount presensi anggota tetap tersimpan aman di rekam jejak."
                ]);
            } else {
                // Belum ada data absensi: Hard delete aman
                $pdo->prepare('DELETE FROM events WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                jsonResponse(['success' => true, 'isSoftDelete' => false, 'message' => 'Kegiatan berhasil dihapus']);
            }
            break;

        // ==========================================
        // 6. ANNOUNCEMENTS
        // ==========================================
        case 'announcements':
            $org = getActiveOrg($pdo);
            $stmt = $pdo->prepare('SELECT * FROM announcements WHERE organization_id = ? ORDER BY id DESC');
            $stmt->execute([$org['id']]);
            jsonResponse(['announcements' => $stmt->fetchAll()]);
            break;

        case 'admin-announcements':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'pengumuman');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $stmt = $pdo->prepare('SELECT * FROM announcements WHERE organization_id = ? ORDER BY created_at DESC');
                $stmt->execute([$orgId]);
                jsonResponse(['success' => true, 'announcements' => $stmt->fetchAll()]);
            } elseif ($method === 'POST') {
                $title = trim($input['title'] ?? '');
                $content = trim($input['content'] ?? '');
                $tag = trim($input['tag'] ?? 'Informasi');
                if (!$title || !$content) jsonError('Judul dan isi pengumuman wajib diisi');

                $stmt = $pdo->prepare('INSERT INTO announcements (organization_id, title, content, tag, created_by) VALUES (?, ?, ?, ?, ?)');
                $stmt->execute([$orgId, $title, $content, $tag, $admin['id']]);
                $annId = $pdo->lastInsertId();

                // Broadcast notification to active members
                $notifStmt = $pdo->prepare('
                    INSERT INTO notifications (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                    SELECT ?, "member", m.id, ?, ?, "announcement", "announcement", ?, "#/pengumuman", 0, NOW(), "admin", ?
                    FROM members m WHERE m.organization_id = ? AND m.status = "active"
                ');
                $notifStmt->execute([$orgId, '📢 ' . $title, substr(strip_tags($content), 0, 150), $annId, $admin['id'], $orgId]);

                jsonResponse(['success' => true, 'id' => $annId, 'message' => 'Pengumuman berhasil diterbitkan']);
            } elseif ($method === 'PUT') {
                $id = (int)($input['id'] ?? 0);
                $title = trim($input['title'] ?? '');
                $tag = trim($input['tag'] ?? 'Informasi');
                $content = trim($input['content'] ?? '');
                if (!$id || !$title) jsonError('Data tidak lengkap');

                $stmt = $pdo->prepare('UPDATE announcements SET title = ?, tag = ?, content = ? WHERE id = ? AND organization_id = ?');
                $stmt->execute([$title, $tag, $content, $id, $orgId]);

                notifyActiveMembers(
                    $pdo,
                    $orgId,
                    '📢 Pembaruan Pengumuman: ' . $title,
                    substr(strip_tags($content), 0, 150),
                    'announcement',
                    'announcement',
                    $id,
                    '#/pengumuman',
                    'admin',
                    (int)$admin['id']
                );

                jsonResponse(['success' => true]);
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? 0);
                if (!$id) jsonError('ID tidak ditemukan');
                $stmt = $pdo->prepare('DELETE FROM announcements WHERE id = ? AND organization_id = ?');
                $stmt->execute([$id, $orgId]);
                jsonResponse(['success' => true]);
            }
            break;

        // ==========================================
        // 7. KAS, TAGIHAN & TREASURY
        // ==========================================
        case 'admin-billing':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'PUT') {
                $billId = (int)($input['id'] ?? $_GET['id'] ?? 0);
                if (!$billId) jsonError('ID tagihan diperlukan');
                $chk = $pdo->prepare('SELECT * FROM billing_items WHERE id = ? AND organization_id = ?');
                $chk->execute([$billId, $orgId]);
                $billRow = $chk->fetch();
                if (!$billRow) jsonError('Tagihan tidak ditemukan', 404);
                if ($billRow['status'] === 'lunas') jsonError('Tagihan yang sudah lunas tidak dapat diedit');
                if ($billRow['status'] === 'menunggu_konfirmasi') jsonError('Tagihan sedang menunggu verifikasi pembayaran; verifikasi atau tolak bukti terlebih dahulu');

                $label = trim($input['label'] ?? $billRow['label']);
                $amount = isset($input['amount']) ? (float)$input['amount'] : (float)$billRow['amount'];
                $dueDate = trim($input['due_date'] ?? ($billRow['due_date'] ?: date('Y-m-d')));
                $notes = isset($input['notes']) ? trim((string)$input['notes']) : ($billRow['notes'] ?? '');
                if (!$label) jsonError('Nama/Label tagihan wajib diisi');
                if ($amount <= 0) jsonError('Nominal tagihan harus lebih dari 0');

                $pdo->prepare('UPDATE billing_items SET label = ?, amount = ?, due_date = ?, notes = ?, updated_at = NOW() WHERE id = ? AND organization_id = ?')
                    ->execute([$label, $amount, $dueDate, $notes, $billId, $orgId]);
                jsonResponse(['success' => true, 'message' => 'Tagihan berhasil diperbarui']);
            } elseif ($method === 'DELETE') {
                $billId = (int)($_GET['id'] ?? $input['id'] ?? 0);
                if (!$billId) jsonError('ID tagihan diperlukan');
                $chk = $pdo->prepare('SELECT * FROM billing_items WHERE id = ? AND organization_id = ?');
                $chk->execute([$billId, $orgId]);
                $billRow = $chk->fetch();
                if (!$billRow) jsonError('Tagihan tidak ditemukan', 404);
                if ($billRow['status'] === 'lunas') jsonError('Tagihan yang sudah lunas tidak dapat dihapus');

                $pdo->beginTransaction();
                try {
                    // Bersihkan finances pending & payments yang terkait tagihan belum lunas ini
                    $payIdsSt = $pdo->prepare('SELECT id FROM billing_payments WHERE billing_item_id = ?');
                    $payIdsSt->execute([$billId]);
                    $payIds = $payIdsSt->fetchAll(PDO::FETCH_COLUMN);
                    if (!empty($payIds)) {
                        $inPlaceholders = implode(',', array_fill(0, count($payIds), '?'));
                        $pdo->prepare("DELETE FROM finances WHERE billing_payment_id IN ({$inPlaceholders}) AND status = 'pending'")->execute($payIds);
                    }
                    $pdo->prepare('DELETE FROM billing_payments WHERE billing_item_id = ?')->execute([$billId]);
                    $pdo->prepare('DELETE FROM billing_items WHERE id = ? AND organization_id = ?')->execute([$billId, $orgId]);
                    $pdo->commit();
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $e;
                }
                jsonResponse(['success' => true, 'message' => 'Tagihan berhasil dihapus']);
            }

            // Jalankan engine penagihan berkala jika ada jadwal yang jatuh tempo
            processRecurringBilling($pdo, $orgId);

            $bills = $pdo->prepare('
                SELECT b.*, p.full_name as member_name, p.nim as member_nim, bt.name as billing_type_name, bt.period_type
                FROM billing_items b 
                JOIN members m ON m.id = b.member_id 
                LEFT JOIN persons p ON p.id = m.person_id
                LEFT JOIN billing_types bt ON bt.id = b.billing_type_id
                WHERE b.organization_id = ?
                ORDER BY b.id DESC
            ');
            $bills->execute([$orgId]);

            $payments = $pdo->prepare('
                SELECT bp.*, p.full_name as member_name, bi.label as bill_label, bi.notes as bill_notes, bt.name as billing_type_name
                FROM billing_payments bp 
                JOIN members m ON m.id = bp.member_id 
                LEFT JOIN persons p ON p.id = m.person_id
                JOIN billing_items bi ON bi.id = bp.billing_item_id 
                LEFT JOIN billing_types bt ON bt.id = bi.billing_type_id
                WHERE bi.organization_id = ?
                ORDER BY bp.id DESC
            ');
            $payments->execute([$orgId]);

            $btStmt = $pdo->prepare('SELECT * FROM billing_types WHERE organization_id = ? AND is_active = 1 ORDER BY id ASC');
            $btStmt->execute([$orgId]);
            $billingTypes = $btStmt->fetchAll();

            $schedStmt = $pdo->prepare('SELECT * FROM billing_schedules WHERE organization_id = ? ORDER BY id DESC');
            $schedStmt->execute([$orgId]);
            $schedules = $schedStmt->fetchAll();

            $mStmt = $pdo->prepare('
                SELECT m.id, p.full_name, p.nim, p.phone, pos.title as jabatan
                FROM members m 
                JOIN persons p ON p.id = m.person_id 
                LEFT JOIN position_assignments pa ON pa.member_id = m.id AND pa.is_active = 1
                LEFT JOIN positions pos ON pos.id = pa.position_id
                WHERE m.organization_id = ? AND m.status = "active" 
                ORDER BY p.full_name ASC
            ');
            $mStmt->execute([$orgId]);
            $membersList = $mStmt->fetchAll();

            $orgStmt = $pdo->prepare('SELECT payment_mode, payment_gateway_enabled, payment_gateway_provider, payment_gateway_server_key, payment_gateway_client_key, payment_gateway_mode, wa_business_provider, wa_business_api_key, wa_business_sender, whatsapp_admin, manual_qris_image, bank_info FROM organizations WHERE id = ?');
            $orgStmt->execute([$orgId]);
            $treasury = $orgStmt->fetch() ?: [];
            $hasGatewayKey = !empty($treasury['payment_gateway_server_key']);
            $hasWaKey = !empty($treasury['wa_business_api_key']);
            $treasury['payment_gateway_server_key'] = $hasGatewayKey ? '••••••••' : '';
            $treasury['wa_business_api_key'] = $hasWaKey ? '••••••••' : '';
            $treasury['has_gateway_server_key'] = $hasGatewayKey;
            $treasury['has_wa_api_key'] = $hasWaKey;

            jsonResponse([
                'bills' => $bills->fetchAll(), 
                'payments' => $payments->fetchAll(),
                'billing_types' => $billingTypes,
                'schedules' => $schedules,
                'members' => $membersList,
                'treasury' => $treasury
            ]);
            break;

        case 'admin-billing-create':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            $typeId = (int)($input['billing_type_id'] ?? 0);
            $label = trim($input['label'] ?? '');
            $notes = trim($input['notes'] ?? '');
            $amount = (float)($input['amount'] ?? 0);
            $dueDate = trim($input['due_date'] ?? date('Y-m-d', strtotime('+14 days')));
            $target = $input['target'] ?? 'all'; // 'all' or array of member IDs

            if (!$label) jsonError('Nama/Label tagihan wajib diisi');
            if ($amount <= 0) jsonError('Nominal tagihan harus lebih dari 0');

            // Find target members (validasi milik organisasi yang sama & aktif)
            $targetMemberIds = [];
            if ($target === 'all' || empty($target)) {
                $st = $pdo->prepare('SELECT id FROM members WHERE organization_id = ? AND status = "active" AND deleted_at IS NULL');
                $st->execute([$orgId]);
                $targetMemberIds = $st->fetchAll(PDO::FETCH_COLUMN);
            } elseif (is_array($target)) {
                $rawIds = array_values(array_filter(array_map('intval', $target), fn($id) => $id > 0));
                if (!empty($rawIds)) {
                    $ph = implode(',', array_fill(0, count($rawIds), '?'));
                    $st = $pdo->prepare("SELECT id FROM members WHERE organization_id = ? AND deleted_at IS NULL AND id IN ({$ph})");
                    $st->execute(array_merge([$orgId], $rawIds));
                    $targetMemberIds = $st->fetchAll(PDO::FETCH_COLUMN);
                }
            } else {
                $singleId = (int)$target;
                if ($singleId > 0) {
                    $st = $pdo->prepare('SELECT id FROM members WHERE organization_id = ? AND deleted_at IS NULL AND id = ?');
                    $st->execute([$orgId, $singleId]);
                    $targetMemberIds = $st->fetchAll(PDO::FETCH_COLUMN);
                }
            }

            if (empty($targetMemberIds)) {
                jsonError('Tidak ada anggota aktif yang menjadi target tagihan');
            }

            $insBill = $pdo->prepare('
                INSERT INTO billing_items (organization_id, member_id, billing_type_id, label, amount, notes, due_date, status, created_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, "belum_bayar", ?, NOW(), NOW())
            ');

            $insNotif = $pdo->prepare('
                INSERT INTO notifications (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                VALUES (?, "member", ?, ?, ?, "payment", "billing", ?, "#/anggota/kas", 0, NOW(), "admin", ?)
            ');

            $createdCount = 0;
            $pdo->beginTransaction();
            try {
                foreach ($targetMemberIds as $mId) {
                    if ($mId > 0) {
                        $insBill->execute([$orgId, $mId, $typeId ?: null, $label, $amount, $notes, $dueDate, $admin['id']]);
                        $newBillId = (int)$pdo->lastInsertId();
                        $notifBody = 'Tagihan baru "' . $label . '" sebesar Rp ' . number_format($amount, 0, ',', '.') . ' telah diterbitkan. Jatuh tempo: ' . date('d M Y', strtotime($dueDate)) . '.' . ($notes ? " Catatan: {$notes}" : "");
                        $insNotif->execute([$orgId, $mId, 'Tagihan Baru: ' . $label, $notifBody, $newBillId, $admin['id']]);
                        $createdCount++;
                    }
                }
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }

            jsonResponse(['success' => true, 'message' => "Berhasil menerbitkan tagihan untuk {$createdCount} anggota!"]);
            break;

        // MANAJEMEN JADWAL TAGIHAN OTOMATIS BERKALA (1-12 BULAN / 1-4 MINGGU)
        case 'admin-billing-schedules':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $st = $pdo->prepare('SELECT * FROM billing_schedules WHERE organization_id = ? ORDER BY id DESC');
                $st->execute([$orgId]);
                jsonResponse(['success' => true, 'schedules' => $st->fetchAll()]);
            } elseif ($method === 'POST') {
                $subAction = $input['sub_action'] ?? '';

                if ($subAction === 'trigger_now') {
                    // Manual trigger pembuatan tagihan saat ini juga untuk jadwal aktif
                    $today = date('Y-m-d');
                    $pdo->prepare('UPDATE billing_schedules SET next_run_date = ? WHERE organization_id = ? AND is_active = 1')->execute([$today, $orgId]);
                    $res = processRecurringBilling($pdo, $orgId);
                    jsonResponse(['success' => true, 'message' => 'Tagihan otomatis berhasil diproses! Dibuat ' . ($res['generated_count'] ?? 0) . ' tagihan anggota.']);
                }

                $title = trim($input['title'] ?? 'Iuran Kas Rutin');
                $amount = (float)($input['amount'] ?? 0);
                if (!$title) jsonError('Nama jadwal tagihan wajib diisi');
                if ($amount <= 0) jsonError('Nominal tagihan harus lebih dari 0');

                $notes = trim($input['notes'] ?? '');
                $typeId = (int)($input['billing_type_id'] ?? 1);
                $freqUnit = in_array($input['frequency_unit'] ?? '', ['minggu', 'bulan']) ? $input['frequency_unit'] : 'bulan';
                $freqInterval = max(1, (int)($input['frequency_interval'] ?? 1));
                if ($freqUnit === 'minggu') $freqInterval = min(4, $freqInterval);
                if ($freqUnit === 'bulan') $freqInterval = min(12, $freqInterval);

                $dayOfWeek = min(7, max(1, (int)($input['day_of_week'] ?? 1)));
                $dayOfMonth = min(28, max(1, (int)($input['day_of_month'] ?? 1)));
                $dueOffset = max(1, (int)($input['due_days_offset'] ?? 7));
                $isActive = !empty($input['is_active']) ? 1 : 0;

                // Hitung next_run_date sesuai hari/tanggal pilihan agar jadwal baru tidak langsung terbit di hari yang salah
                $explicitNext = trim($input['next_run_date'] ?? '');
                if ($explicitNext) {
                    $nextRunDate = $explicitNext;
                } elseif ($freqUnit === 'minggu') {
                    $dayNames = [1 => 'Monday', 2 => 'Tuesday', 3 => 'Wednesday', 4 => 'Thursday', 5 => 'Friday', 6 => 'Saturday', 7 => 'Sunday'];
                    $targetDay = $dayNames[$dayOfWeek] ?? 'Monday';
                    $todayDow = (int)date('N');
                    $nextRunDate = ($todayDow === $dayOfWeek) ? date('Y-m-d') : date('Y-m-d', strtotime("next {$targetDay}"));
                } else {
                    $todayDom = (int)date('j');
                    if ($dayOfMonth >= $todayDom) {
                        $nextRunDate = date('Y-m-') . str_pad((string)$dayOfMonth, 2, '0', STR_PAD_LEFT);
                    } else {
                        $nextRunDate = date('Y-m-', strtotime('first day of next month')) . str_pad((string)$dayOfMonth, 2, '0', STR_PAD_LEFT);
                    }
                }

                $schedId = (int)($input['id'] ?? 0);
                if ($schedId > 0) {
                    $up = $pdo->prepare('
                        UPDATE billing_schedules 
                        SET billing_type_id = ?, title = ?, amount = ?, notes = ?, frequency_unit = ?, frequency_interval = ?,
                            day_of_week = ?, day_of_month = ?, due_days_offset = ?, is_active = ?, next_run_date = ?, updated_at = NOW()
                        WHERE id = ? AND organization_id = ?
                    ');
                    $up->execute([$typeId, $title, $amount, $notes, $freqUnit, $freqInterval, $dayOfWeek, $dayOfMonth, $dueOffset, $isActive, $nextRunDate, $schedId, $orgId]);
                    jsonResponse(['success' => true, 'message' => 'Jadwal tagihan otomatis berhasil diperbarui! Jadwal berikutnya: ' . $nextRunDate]);
                } else {
                    $ins = $pdo->prepare('
                        INSERT INTO billing_schedules 
                        (organization_id, billing_type_id, title, amount, notes, frequency_unit, frequency_interval, day_of_week, day_of_month, due_days_offset, is_active, next_run_date, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
                    ');
                    $ins->execute([$orgId, $typeId, $title, $amount, $notes, $freqUnit, $freqInterval, $dayOfWeek, $dayOfMonth, $dueOffset, $isActive, $nextRunDate]);
                    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Jadwal tagihan otomatis berhasil dibuat! Jadwal berikutnya: ' . $nextRunDate]);
                }
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? 0);
                $pdo->prepare('DELETE FROM billing_schedules WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                jsonResponse(['success' => true, 'message' => 'Jadwal tagihan otomatis dihapus']);
            }
            break;

        case 'admin-billing-types':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $st = $pdo->prepare('SELECT * FROM billing_types WHERE organization_id = ? ORDER BY id ASC');
                $st->execute([$orgId]);
                jsonResponse(['success' => true, 'billing_types' => $st->fetchAll()]);
            } elseif ($method === 'POST') {
                $name = trim($input['name'] ?? '');
                $desc = trim($input['description'] ?? '');
                $defaultAmount = (float)($input['default_amount'] ?? 0);
                $period = trim($input['period_type'] ?? 'bebas');
                if (!$name) jsonError('Nama jenis tagihan wajib diisi');

                $ins = $pdo->prepare('INSERT INTO billing_types (organization_id, name, description, default_amount, period_type, is_mandatory, is_active) VALUES (?, ?, ?, ?, ?, 1, 1)');
                $ins->execute([$orgId, $name, $desc, $defaultAmount, $period]);
                jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Jenis tagihan berhasil ditambahkan']);
            }
            break;

        case 'admin-treasury-settings':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $st = $pdo->prepare('SELECT payment_mode, payment_gateway_enabled, payment_gateway_provider, payment_gateway_server_key, payment_gateway_client_key, payment_gateway_mode, wa_business_provider, wa_business_api_key, wa_business_sender, whatsapp_admin, manual_qris_image, bank_info FROM organizations WHERE id = ?');
                $st->execute([$orgId]);
                $settings = $st->fetch() ?: [];
                $hasGatewayKey = !empty($settings['payment_gateway_server_key']);
                $hasWaKey = !empty($settings['wa_business_api_key']);
                $settings['payment_gateway_server_key'] = $hasGatewayKey ? '••••••••' : '';
                $settings['wa_business_api_key'] = $hasWaKey ? '••••••••' : '';
                $settings['has_gateway_server_key'] = $hasGatewayKey;
                $settings['has_wa_api_key'] = $hasWaKey;
                jsonResponse(['success' => true, 'settings' => $settings]);
            } elseif ($method === 'POST' || $method === 'PUT') {
                $currSt = $pdo->prepare('SELECT payment_gateway_server_key, wa_business_api_key FROM organizations WHERE id = ?');
                $currSt->execute([$orgId]);
                $currSecrets = $currSt->fetch() ?: [];

                $paymentMode = trim($input['payment_mode'] ?? '');
                if (!in_array($paymentMode, ['wa_biasa', 'wa_business', 'gateway'], true)) {
                    $paymentMode = !empty($input['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa';
                }
                $enabled = ($paymentMode === 'gateway') ? 1 : 0;
                $provider = trim($input['payment_gateway_provider'] ?? 'midtrans');
                $rawServerKey = trim((string)($input['payment_gateway_server_key'] ?? ''));
                $serverKey = ($rawServerKey === '' || str_starts_with($rawServerKey, '••••'))
                    ? (string)($currSecrets['payment_gateway_server_key'] ?? '')
                    : $rawServerKey;
                $clientKey = trim($input['payment_gateway_client_key'] ?? '');
                $mode = ($input['payment_gateway_mode'] ?? 'sandbox') === 'production' ? 'production' : 'sandbox';
                $waProvider = trim($input['wa_business_provider'] ?? 'fonnte');
                $rawWaKey = trim((string)($input['wa_business_api_key'] ?? ''));
                $waApiKey = ($rawWaKey === '' || str_starts_with($rawWaKey, '••••'))
                    ? (string)($currSecrets['wa_business_api_key'] ?? '')
                    : $rawWaKey;
                $waSender = trim($input['wa_business_sender'] ?? '');
                $waAdmin = normalizeWaPhone($input['whatsapp_admin'] ?? '');
                $qrisImg = sanitizeLocalUploadPath($input['manual_qris_image'] ?? '', ['payments']) ?? '';
                $bankInfo = trim($input['bank_info'] ?? '');

                $up = $pdo->prepare('
                    UPDATE organizations 
                    SET payment_mode = ?, payment_gateway_enabled = ?, payment_gateway_provider = ?, payment_gateway_server_key = ?, 
                        payment_gateway_client_key = ?, payment_gateway_mode = ?, wa_business_provider = ?, 
                        wa_business_api_key = ?, wa_business_sender = ?, whatsapp_admin = ?, 
                        manual_qris_image = ?, bank_info = ?, updated_at = NOW()
                    WHERE id = ?
                ');
                $up->execute([$paymentMode, $enabled, $provider, $serverKey, $clientKey, $mode, $waProvider, $waApiKey, $waSender, $waAdmin, $qrisImg, $bankInfo, $orgId]);
                jsonResponse(['success' => true, 'message' => 'Pengaturan pembayaran berhasil diperbarui']);
            }
            break;

        // INI PENGURUS MEMASUKKAN BUKTI BAYAR TAGIHAN -> OTOMATIS TERKONFIRMASI LUNAS & MASUK BUKU KAS
        case 'admin-submit-billing-payment':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            $billId = (int)($_POST['billing_item_id'] ?? $input['billing_item_id'] ?? 0);
            if (!$billId) jsonError('ID tagihan diperlukan');

            $billStmt = $pdo->prepare('
                SELECT b.*, p.full_name as member_name, p.phone as member_phone, bt.name as billing_type_name
                FROM billing_items b
                JOIN members m ON m.id = b.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                LEFT JOIN billing_types bt ON bt.id = b.billing_type_id
                WHERE b.id = ? AND b.organization_id = ?
            ');
            $billStmt->execute([$billId, $orgId]);
            $bill = $billStmt->fetch();
            if (!$bill) jsonError('Tagihan tidak ditemukan', 404);
            if ($bill['status'] === 'lunas') {
                jsonError('Tagihan ini sudah berstatus lunas sebelumnya');
            }

            $paymentMethod = trim($_POST['payment_method'] ?? $input['payment_method'] ?? 'Transfer Bank / QRIS Manual');
            $isCashMethod = stripos($paymentMethod, 'tunai') !== false || stripos($paymentMethod, 'cash') !== false;

            $proofPath = '';
            // Upload proof file
            if (!empty($_FILES['proof_file']) && $_FILES['proof_file']['error'] === UPLOAD_ERR_OK) {
                $file = $_FILES['proof_file'];
                if ($file['size'] > 5 * 1024 * 1024) jsonError('Ukuran file bukti maksimal 5MB');
                $finfo = new finfo(FILEINFO_MIME_TYPE);
                $mime = $finfo->file($file['tmp_name']);
                $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
                if (!isset($allowed[$mime])) {
                    jsonError('Format bukti transfer tidak didukung (harus JPG/PNG/WebP/PDF)');
                }
                $ext = $allowed[$mime];
                $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'payments';
                if (!is_dir($targetDir)) mkdir($targetDir, 0755, true);
                $fname = 'proof_bill_' . $billId . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
                if (!move_uploaded_file($file['tmp_name'], $targetDir . DIRECTORY_SEPARATOR . $fname)) {
                    jsonError('Gagal mengunggah bukti pembayaran');
                }
                $proofPath = 'uploads/payments/' . $fname;
            } elseif (!empty($_POST['proof_path']) || !empty($input['proof_path'])) {
                $proofPath = sanitizeLocalUploadPath($_POST['proof_path'] ?? $input['proof_path'], ['payments']) ?? '';
            }

            if (!$proofPath && !$isCashMethod) {
                jsonError('Bukti pembayaran wajib dilampirkan untuk pembayaran non-tunai');
            }
            if (!$proofPath && $isCashMethod) {
                $proofPath = 'CASH_ADMIN';
            }

            $amountPaid = (float)($_POST['amount_paid'] ?? $input['amount_paid'] ?? $bill['amount']);
            if ($amountPaid <= 0) $amountPaid = (float)$bill['amount'];
            $paidAt = trim($_POST['paid_at'] ?? $input['paid_at'] ?? date('Y-m-d H:i:s'));
            $note = trim($_POST['note'] ?? $input['note'] ?? '');

            // Generate 20-digit pure numeric receipt number
            $receiptNo = generateReceiptNo($orgId, $pdo);

            $pdo->beginTransaction();
            try {
                $lockSt = $pdo->prepare('SELECT status FROM billing_items WHERE id = ? FOR UPDATE');
                $lockSt->execute([$billId]);
                if ($lockSt->fetchColumn() === 'lunas') {
                    $pdo->rollBack();
                    jsonError('Tagihan ini sudah berstatus lunas sebelumnya');
                }

                // Bersihkan pembayaran menunggu_konfirmasi lama agar tidak ada baris pending duplikat di finances
                $oldPendingSt = $pdo->prepare('SELECT id FROM billing_payments WHERE billing_item_id = ? AND status IN ("menunggu_konfirmasi", "menunggu")');
                $oldPendingSt->execute([$billId]);
                $oldIds = $oldPendingSt->fetchAll(PDO::FETCH_COLUMN);
                if (!empty($oldIds)) {
                    $ph = implode(',', array_fill(0, count($oldIds), '?'));
                    $pdo->prepare("DELETE FROM finances WHERE billing_payment_id IN ({$ph}) AND status = 'pending'")->execute($oldIds);
                    $pdo->prepare("UPDATE billing_payments SET status = 'ditolak', reject_note = 'Digantikan pencatatan langsung pengurus' WHERE id IN ({$ph})")->execute($oldIds);
                }

                // 1. Catat ke billing_payments dengan status 'disetujui' dan simpan receipt_no
                $insPay = $pdo->prepare('
                    INSERT INTO billing_payments 
                    (billing_item_id, member_id, amount_paid, payment_method, proof_path, receipt_no, status, paid_at, verified_by, verified_at, reject_note)
                    VALUES (?, ?, ?, ?, ?, ?, "disetujui", ?, ?, NOW(), ?)
                ');
                $insPay->execute([$billId, $bill['member_id'], $amountPaid, $paymentMethod, $proofPath, $receiptNo, $paidAt, $admin['id'], $note]);
                $paymentId = (int)$pdo->lastInsertId();

                // 2. Update status tagihan langsung LUNAS
                $pdo->prepare('UPDATE billing_items SET status = "lunas", updated_at = NOW() WHERE id = ?')->execute([$billId]);

                // 3. Otomatis catat ke Buku Kas (finances) dengan relasi billing_payment_id
                $catName = !empty($bill['billing_type_name']) ? $bill['billing_type_name'] : 'Iuran Anggota';
                $txTitle = $catName . ': ' . $bill['label'] . ' (' . ($bill['member_name'] ?: 'Anggota #' . $bill['member_id']) . ')';
                $txDesc = 'Pelunasan dicatat pengurus (' . $paymentMethod . '): ' . $bill['label'] . ($note ? " ($note)" : '') . " [Kwitansi: {$receiptNo}]";

                $insFin = $pdo->prepare('
                    INSERT INTO finances 
                    (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, billing_payment_id, status, created_by)
                    VALUES (?, "income", ?, ?, ?, ?, ?, ?, ?, "verified", ?)
                ');
                $insFin->execute([$orgId, $txTitle, $catName, $amountPaid, substr($paidAt, 0, 10), ($proofPath === 'CASH_ADMIN' ? null : $proofPath), $txDesc, $paymentId, $admin['id']]);

                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            // 4. Otomatis kirim notifikasi ke anggota
            $notifTitle = 'Pembayaran Lunas: ' . $bill['label'];
            $notifBody = 'Pembayaran ' . $catName . ' sebesar Rp ' . number_format($amountPaid, 0, ',', '.') . ' telah diverifikasi (No. Kwitansi: ' . $receiptNo . ').';
            $insNotif = $pdo->prepare('
                INSERT INTO notifications 
                (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                VALUES (?, "member", ?, ?, ?, "payment", "billing", ?, "#/anggota/kas", 0, NOW(), "admin", ?)
            ');
            $insNotif->execute([$orgId, $bill['member_id'], $notifTitle, $notifBody, $billId, $admin['id']]);

            // 5. Kirim notifikasi WA ke anggota jika mode WA Business aktif
            $orgSt = $pdo->prepare('SELECT * FROM organizations WHERE id = ?');
            $orgSt->execute([$orgId]);
            $org = $orgSt->fetch() ?: [];

            if (($org['payment_mode'] ?? '') === 'wa_business' && !empty($bill['member_phone'])) {
                $waMsg = "✅ *Pembayaran Tagihan Lunas!*\n\n"
                    . "Halo *" . ($bill['member_name'] ?: 'Anggota') . "*,\n"
                    . "Pembayaran tagihan *" . $bill['label'] . "* sebesar Rp " . number_format($amountPaid, 0, ',', '.') . " telah diverifikasi pengurus.\n\n"
                    . "🧾 *No. Kwitansi:* " . $receiptNo . "\n"
                    . "Status: LUNAS\n\n"
                    . "Anda dapat mengunduh kwitansi resmi dalam format PDF di portal anggota. Terima kasih! 🙏";
                sendWaBusinessNotification($org, $bill['member_phone'], $waMsg);
            }

            jsonResponse([
                'success' => true,
                'message' => 'Bukti pembayaran berhasil disimpan dan tagihan otomatis LUNAS!',
                'payment_id' => $paymentId,
                'receipt_no' => $receiptNo,
                'proof_path' => $proofPath
            ]);
            break;

        case 'admin-verify-payment':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];
            $paymentId = (int)($input['payment_id'] ?? 0);
            $actionType = $input['action_type'] ?? 'approve';
            $note = $input['note'] ?? '';
            if (!$paymentId) jsonError('ID pembayaran diperlukan');

            $pStmt = $pdo->prepare('
                SELECT bp.*, bi.organization_id, bi.label as bill_label, bi.member_id, 
                       p.full_name as member_name, p.phone as member_phone, bt.name as billing_type_name
                FROM billing_payments bp
                JOIN billing_items bi ON bi.id = bp.billing_item_id
                JOIN members m ON m.id = bp.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                LEFT JOIN billing_types bt ON bt.id = bi.billing_type_id
                WHERE bp.id = ?
            ');
            $pStmt->execute([$paymentId]);
            $payRow = $pStmt->fetch();
            if (!$payRow) jsonError('Data pembayaran tidak ditemukan', 404);
            // Pastikan pembayaran ini milik organisasi yang sama dengan admin
            if ((int)$payRow['organization_id'] !== $orgId) jsonError('Akses ditolak: pembayaran bukan milik organisasi ini', 403);
            if ($payRow['status'] !== 'menunggu_konfirmasi' && $payRow['status'] !== 'menunggu') {
                jsonError('Pembayaran ini sudah diverifikasi sebelumnya (status: ' . $payRow['status'] . ')');
            }

            $billId = (int)$payRow['billing_item_id'];
            $receiptNo = '';

            if ($actionType === 'approve') {
                $receiptNo = generateReceiptNo($orgId, $pdo);

                $pdo->beginTransaction();
                try {
                    $lockPay = $pdo->prepare('SELECT status FROM billing_payments WHERE id = ? FOR UPDATE');
                    $lockPay->execute([$paymentId]);
                    $currPaySt = $lockPay->fetchColumn();
                    if ($currPaySt !== 'menunggu_konfirmasi' && $currPaySt !== 'menunggu') {
                        $pdo->rollBack();
                        jsonError('Pembayaran ini sudah diverifikasi sebelumnya');
                    }

                    // Update billing_payments
                    $stmt = $pdo->prepare('
                        UPDATE billing_payments 
                        SET status = "disetujui", receipt_no = ?, verified_by = ?, verified_at = NOW(), reject_note = ? 
                        WHERE id = ?
                    ');
                    $stmt->execute([$receiptNo, $admin['id'], $note, $paymentId]);

                    // Update billing_items ke lunas
                    $pdo->prepare('UPDATE billing_items SET status = "lunas", updated_at = NOW() WHERE id = ?')->execute([$billId]);

                    // Update status di finances dari pending menjadi verified, atau buat jika belum ada
                    $upFin = $pdo->prepare('
                        UPDATE finances 
                        SET status = "verified", description = CONCAT(description, " [Kwitansi: ", ?, "]"), updated_at = NOW()
                        WHERE billing_payment_id = ?
                    ');
                    $upFin->execute([$receiptNo, $paymentId]);
                    if ($upFin->rowCount() === 0) {
                        $catName = !empty($payRow['billing_type_name']) ? $payRow['billing_type_name'] : 'Iuran Anggota';
                        $txTitle = $catName . ': ' . $payRow['bill_label'] . ' (' . ($payRow['member_name'] ?: 'Anggota #' . $payRow['member_id']) . ')';
                        $txDesc = 'Pembayaran disetujui pengurus [Kwitansi: ' . $receiptNo . ']';
                        $pdo->prepare('
                            INSERT INTO finances 
                            (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, billing_payment_id, status, created_by)
                            VALUES (?, "income", ?, ?, ?, CURDATE(), ?, ?, ?, "verified", ?)
                        ')->execute([$orgId, $txTitle, $catName, (float)$payRow['amount_paid'], $payRow['proof_path'], $txDesc, $paymentId, $admin['id']]);
                    }
                    $pdo->commit();
                } catch (Throwable $txErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $txErr;
                }

                // Notifikasi ke anggota
                $pdo->prepare('
                    INSERT INTO notifications 
                    (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                    VALUES (?, "member", ?, ?, ?, "payment", "billing", ?, "#/anggota/kas", 0, NOW(), "admin", ?)
                ')->execute([
                    $orgId,
                    $payRow['member_id'],
                    '✅ Pembayaran Disetujui: ' . $payRow['bill_label'],
                    'Bukti pembayaran Anda telah diverifikasi oleh pengurus (No. Kwitansi: ' . $receiptNo . '). Status: LUNAS.',
                    $billId,
                    $admin['id']
                ]);

                // Kirim WA Business jika aktif
                $orgSt = $pdo->prepare('SELECT * FROM organizations WHERE id = ?');
                $orgSt->execute([$orgId]);
                $org = $orgSt->fetch() ?: [];

                if (($org['payment_mode'] ?? '') === 'wa_business' && !empty($payRow['member_phone'])) {
                    $waMsg = "✅ *Pembayaran Tagihan Disetujui!*\n\n"
                        . "Halo *" . ($payRow['member_name'] ?: 'Anggota') . "*,\n"
                        . "Bukti transfer untuk tagihan *" . $payRow['bill_label'] . "* sebesar Rp " . number_format((float)$payRow['amount_paid'], 0, ',', '.') . " telah disetujui pengurus.\n\n"
                        . "🧾 *No. Kwitansi:* " . $receiptNo . "\n"
                        . "Status: LUNAS TERVERIFIKASI\n\n"
                        . "Terima kasih atas kontribusinya! 🙏";
                    sendWaBusinessNotification($org, $payRow['member_phone'], $waMsg);
                }

                jsonResponse(['success' => true, 'receipt_no' => $receiptNo, 'message' => 'Pembayaran berhasil disetujui dan kwitansi diterbitkan!']);
            } else {
                // Reject payment
                $pdo->beginTransaction();
                try {
                    $stmt = $pdo->prepare('
                        UPDATE billing_payments 
                        SET status = "ditolak", verified_by = ?, verified_at = NOW(), reject_note = ? 
                        WHERE id = ?
                    ');
                    $stmt->execute([$admin['id'], $note, $paymentId]);

                    // Kembalikan status billing_items ke belum_bayar
                    $pdo->prepare('UPDATE billing_items SET status = "belum_bayar", updated_at = NOW() WHERE id = ?')->execute([$billId]);

                    // Hapus pencatatan pending di finances
                    $pdo->prepare('DELETE FROM finances WHERE billing_payment_id = ? AND status = "pending"')->execute([$paymentId]);
                    $pdo->commit();
                } catch (Throwable $txErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $txErr;
                }

                // Notifikasi penolakan ke anggota
                $pdo->prepare('
                    INSERT INTO notifications 
                    (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                    VALUES (?, "member", ?, ?, ?, "payment", "billing", ?, "#/anggota/kas", 0, NOW(), "admin", ?)
                ')->execute([
                    $orgId,
                    $payRow['member_id'],
                    '❌ Bukti Pembayaran Ditolak: ' . $payRow['bill_label'],
                    'Bukti transfer yang Anda kirim belum dapat diverifikasi.' . ($note ? " Alasan: {$note}." : '') . ' Silakan unggah bukti yang sesuai.',
                    $billId,
                    $admin['id']
                ]);

                jsonResponse(['success' => true, 'message' => 'Pembayaran ditolak']);
            }
            break;

        // ==========================================
        // 7B. STORE / TOKO MERCHANDISE & ORDERS
        // ==========================================
        case 'admin-orders':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'produk');
            $orgId = (int)$admin['organization_id'];

            $st = $pdo->prepare('
                SELECT o.*, o.total as total_amount
                FROM orders o
                WHERE o.organization_id = ?
                ORDER BY o.id DESC
            ');
            $st->execute([$orgId]);
            $orders = $st->fetchAll();

            $itemStmt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
            foreach ($orders as &$ord) {
                $itemStmt->execute([$ord['id']]);
                $items = $itemStmt->fetchAll();
                foreach ($items as &$it) {
                    $it['unit_price'] = (float)$it['price'];
                    $it['variant_label'] = $it['options_selected'] ?? '';
                }
                $ord['items'] = $items;
            }

            jsonResponse(['success' => true, 'orders' => $orders]);
            break;

        case 'admin-order-status':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'produk');
            $orgId = (int)$admin['organization_id'];

            $orderId = (int)($input['order_id'] ?? 0);
            $newStatus = trim($input['status'] ?? '');
            $shippingNote = trim($input['shipping_note'] ?? '');
            $cancelReason = trim($input['cancel_reason'] ?? '');
            $valid = ['menunggu', 'menunggu_verifikasi', 'dibayar', 'diproses', 'dikirim', 'selesai', 'dibatalkan'];
            if (!$orderId || !in_array($newStatus, $valid, true)) {
                jsonError('Status pesanan tidak valid');
            }

            $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
            $ordStmt->execute([$orderId, $orgId]);
            $ordRow = $ordStmt->fetch();
            if (!$ordRow) jsonError('Pesanan tidak ditemukan', 404);

            $prevStatus = $ordRow['status'];
            if ($prevStatus === $newStatus) {
                jsonResponse(['success' => true, 'message' => "Status pesanan sudah {$newStatus}"]);
            }

            // State Machine Guard (Standar E-Commerce: tidak boleh lompat ke diproses/selesai sebelum dibayar)
            $allowedTransitions = [
                'menunggu' => ['dibatalkan'],
                'menunggu_verifikasi' => ['dibatalkan'],
                'dibayar' => ['diproses', 'dikirim', 'dibatalkan'],
                'diproses' => ['dikirim', 'selesai', 'dibatalkan'],
                'dikirim' => ['selesai'],
                'selesai' => [],
                'dibatalkan' => []
            ];
            $allowedNext = $allowedTransitions[$prevStatus] ?? [];
            if (!in_array($newStatus, $allowedNext, true)) {
                if (in_array($prevStatus, ['menunggu', 'menunggu_verifikasi'], true)) {
                    jsonError('Pesanan belum terkonfirmasi dibayar. Silakan verifikasi/input bukti pembayaran terlebih dahulu sebelum memproses atau menyelesaikan pesanan.', 400);
                }
                jsonError("Transisi status dari '{$prevStatus}' ke '{$newStatus}' tidak diizinkan.", 400);
            }

            $pdo->beginTransaction();
            try {
                // Kembalikan stok jika pesanan dibatalkan
                if ($newStatus === 'dibatalkan' && $prevStatus !== 'dibatalkan') {
                    $itSt = $pdo->prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?');
                    $itSt->execute([$orderId]);
                    $restoreSt = $pdo->prepare('UPDATE products SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL');
                    foreach ($itSt->fetchAll() as $it) {
                        $restoreSt->execute([(int)$it['qty'], (int)$it['product_id']]);
                    }
                    $pdo->prepare('DELETE FROM finances WHERE order_id = ? AND organization_id = ? AND status = "pending"')->execute([$orderId, $orgId]);
                }

                $setParts = ['status = ?', 'updated_at = NOW()'];
                $params = [$newStatus];

                if ($newStatus === 'dikirim') {
                    $setParts[] = 'shipped_at = COALESCE(shipped_at, NOW())';
                    if ($shippingNote !== '') {
                        $setParts[] = 'shipping_note = ?';
                        $params[] = $shippingNote;
                    }
                } elseif ($newStatus === 'selesai') {
                    $setParts[] = 'completed_at = COALESCE(completed_at, NOW())';
                } elseif ($newStatus === 'dibatalkan') {
                    $setParts[] = 'cancel_reason = ?';
                    $params[] = $cancelReason !== '' ? $cancelReason : 'Dibatalkan oleh pengurus';
                }

                $params[] = $orderId;
                $params[] = $orgId;
                $pdo->prepare('UPDATE orders SET ' . implode(', ', $setParts) . ' WHERE id = ? AND organization_id = ?')
                    ->execute($params);

                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            if ($ordRow && !empty($ordRow['member_id'])) {
                $ordCode = $ordRow['order_code'] ?: ('#' . $ordRow['id']);
                $statusTextMap = [
                    'diproses' => ['Pesanan Sedang Diproses: #' . $ordCode, 'Pesanan merchandise Anda sedang disiapkan/dikemas oleh pengurus.', 'info'],
                    'dikirim' => ['Pesanan Dikirim / Siap Diambil: #' . $ordCode, 'Pesanan merchandise Anda sudah dikirim atau siap diambil.' . ($shippingNote ? " Catatan: {$shippingNote}" : '') . ' Klik "Pesanan Diterima" setelah barang Anda terima.', 'success'],
                    'selesai' => ['Pesanan Selesai: #' . $ordCode, 'Pesanan merchandise Anda telah selesai. Terima kasih telah berbelanja!', 'success'],
                    'dibatalkan' => ['Pesanan Dibatalkan: #' . $ordCode, 'Pesanan merchandise Anda telah dibatalkan oleh pengurus.' . ($cancelReason ? " Alasan: {$cancelReason}" : ''), 'warning'],
                ];
                $stMeta = $statusTextMap[$newStatus] ?? ['Pembaruan Status Pesanan: #' . $ordCode, "Status pesanan Anda diperbarui menjadi: {$newStatus}.", 'info'];
                notifyMember($pdo, $orgId, (int)$ordRow['member_id'], $stMeta[0], $stMeta[1], $stMeta[2], 'order', $orderId, '#/order-status/' . $ordRow['order_code'], 'admin', (int)$admin['id']);
            }

            jsonResponse(['success' => true, 'message' => "Status pesanan berhasil diubah menjadi: {$newStatus}"]);
            break;

        // VERIFIKASI BUKTI PEMBAYARAN PEMBELI (TERIMA -> DIBAYAR, TOLAK -> MENUNGGU + ALASAN)
        case 'admin-verify-order-payment':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'produk');
            $orgId = (int)$admin['organization_id'];

            $orderId = (int)($input['order_id'] ?? 0);
            $decision = trim($input['decision'] ?? ''); // 'approve' | 'reject'
            $reason = trim($input['reason'] ?? '');

            if (!$orderId || !in_array($decision, ['approve', 'reject'], true)) {
                jsonError('Parameter verifikasi tidak valid');
            }

            $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
            $ordStmt->execute([$orderId, $orgId]);
            $order = $ordStmt->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);

            if (!in_array($order['status'], ['menunggu', 'menunggu_verifikasi'], true)) {
                jsonError('Pesanan ini tidak dalam status menunggu verifikasi (status saat ini: ' . $order['status'] . ')');
            }

            if ($decision === 'approve') {
                if (empty($order['proof_path'])) {
                    jsonError('Belum ada bukti pembayaran yang diunggah untuk pesanan ini');
                }
                $receiptNo = $order['receipt_no'] ?: generateReceiptNo($orgId, $pdo);

                $pdo->beginTransaction();
                try {
                    $lockOrd = $pdo->prepare('SELECT status FROM orders WHERE id = ? AND organization_id = ? FOR UPDATE');
                    $lockOrd->execute([$orderId, $orgId]);
                    $curr = $lockOrd->fetchColumn();
                    if (!in_array($curr, ['menunggu', 'menunggu_verifikasi'], true)) {
                        $pdo->rollBack();
                        jsonError('Pesanan sudah diproses sebelumnya');
                    }

                    $pdo->prepare('UPDATE orders SET status = "dibayar", receipt_no = ?, reject_reason = NULL, paid_at = COALESCE(paid_at, NOW()), verified_by = ?, updated_at = NOW() WHERE id = ?')
                        ->execute([$receiptNo, $admin['id'], $orderId]);

                    $txTitle = 'Penjualan Toko #' . ($order['order_code'] ?: $order['id']) . ' - ' . $order['buyer_name'];
                    $txDesc = 'Pembayaran pesanan toko terverifikasi [Kwitansi: ' . $receiptNo . ']';

                    $chkFin = $pdo->prepare('SELECT id FROM finances WHERE order_id = ? AND organization_id = ? LIMIT 1');
                    $chkFin->execute([$orderId, $orgId]);
                    $existingFin = $chkFin->fetch();

                    if ($existingFin) {
                        $pdo->prepare('UPDATE finances SET status = "verified", title = ?, description = ?, updated_at = NOW() WHERE id = ?')
                            ->execute([$txTitle, $txDesc, $existingFin['id']]);
                    } else {
                        $pdo->prepare('
                            INSERT INTO finances
                            (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, order_id, status, created_by)
                            VALUES (?, "income", ?, "Danus/Toko", ?, CURDATE(), ?, ?, ?, "verified", ?)
                        ')->execute([$orgId, $txTitle, $order['total'], $order['proof_path'], $txDesc, $orderId, $admin['id']]);
                    }
                    $pdo->commit();
                } catch (Throwable $txErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $txErr;
                }

                if (!empty($order['member_id'])) {
                    $ordCode = $order['order_code'] ?: ('#' . $order['id']);
                    notifyMember(
                        $pdo, $orgId, (int)$order['member_id'],
                        'Pembayaran Diterima: #' . $ordCode,
                        'Bukti pembayaran pesanan Anda sebesar Rp ' . number_format((float)$order['total'], 0, ',', '.') . ' telah diverifikasi (No. Kwitansi: ' . $receiptNo . '). Pesanan siap diproses pengurus.',
                        'success', 'order', $orderId, '#/order-status/' . $order['order_code'], 'admin', (int)$admin['id']
                    );
                }

                jsonResponse(['success' => true, 'message' => 'Pembayaran terkonfirmasi! Status kini DIBAYAR & siap diproses.', 'receipt_no' => $receiptNo]);
            } else {
                if ($reason === '') {
                    jsonError('Alasan penolakan bukti pembayaran wajib diisi');
                }
                $pdo->beginTransaction();
                try {
                    $pdo->prepare('UPDATE orders SET status = "menunggu", proof_path = NULL, reject_reason = ?, updated_at = NOW() WHERE id = ? AND organization_id = ?')
                        ->execute([$reason, $orderId, $orgId]);
                    $pdo->prepare('DELETE FROM finances WHERE order_id = ? AND organization_id = ? AND status = "pending"')
                        ->execute([$orderId, $orgId]);
                    $pdo->commit();
                } catch (Throwable $txErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $txErr;
                }

                if (!empty($order['member_id'])) {
                    $ordCode = $order['order_code'] ?: ('#' . $order['id']);
                    notifyMember(
                        $pdo, $orgId, (int)$order['member_id'],
                        'Bukti Pembayaran Ditolak: #' . $ordCode,
                        'Bukti transfer Anda ditolak dengan alasan: "' . $reason . '". Silakan unggah ulang bukti pembayaran yang valid.',
                        'warning', 'order', $orderId, '#/order-status/' . $order['order_code'], 'admin', (int)$admin['id']
                    );
                }

                jsonResponse(['success' => true, 'message' => 'Bukti pembayaran ditolak. Pembeli diminta mengunggah ulang bukti yang valid.']);
            }
            break;

        // INI PENGURUS MEMASUKKAN BUKTI BAYAR TOKO -> OTOMATIS TERKONFIRMASI DIBAYAR & MASUK BUKU KAS
        case 'admin-submit-order-payment':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'produk');
            $orgId = (int)$admin['organization_id'];

            $orderId = (int)($_POST['order_id'] ?? $input['order_id'] ?? 0);
            if (!$orderId) jsonError('ID pesanan diperlukan');

            $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
            $ordStmt->execute([$orderId, $orgId]);
            $order = $ordStmt->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);
            if (!in_array($order['status'], ['menunggu', 'menunggu_verifikasi'], true)) {
                jsonError('Pesanan ini tidak lagi menunggu pembayaran (status: ' . $order['status'] . ')');
            }

            $proofPath = '';
            if (!empty($_FILES['proof_file']) && $_FILES['proof_file']['error'] === UPLOAD_ERR_OK) {
                $file = $_FILES['proof_file'];
                if ($file['size'] > 5 * 1024 * 1024) jsonError('Ukuran file bukti maksimal 5MB');
                $finfo = new finfo(FILEINFO_MIME_TYPE);
                $mime = $finfo->file($file['tmp_name']);
                $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
                if (!isset($allowed[$mime])) {
                    jsonError('Format bukti transfer tidak didukung (harus JPG/PNG/WebP/PDF)');
                }
                $ext = $allowed[$mime];
                $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'payments';
                if (!is_dir($targetDir)) mkdir($targetDir, 0755, true);
                $fname = 'proof_order_' . $orderId . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
                if (!move_uploaded_file($file['tmp_name'], $targetDir . DIRECTORY_SEPARATOR . $fname)) {
                    jsonError('Gagal mengunggah bukti pembayaran pesanan');
                }
                $proofPath = 'uploads/payments/' . $fname;
            } elseif (!empty($_POST['proof_path']) || !empty($input['proof_path'])) {
                $proofPath = sanitizeLocalUploadPath($_POST['proof_path'] ?? $input['proof_path'], ['payments']) ?? '';
            }

            if (!$proofPath) {
                jsonError('Bukti pembayaran wajib dilampirkan');
            }

            $paymentMethod = trim($_POST['payment_method'] ?? $input['payment_method'] ?? 'Transfer Bank / QRIS Manual');
            $note = trim($_POST['note'] ?? $input['note'] ?? '');

            // 1. Generate Nomor Kwitansi 20 Digit Murni
            $receiptNo = generateReceiptNo($orgId, $pdo);

            $pdo->beginTransaction();
            try {
                $lockOrd = $pdo->prepare('SELECT status FROM orders WHERE id = ? AND organization_id = ? FOR UPDATE');
                $lockOrd->execute([$orderId, $orgId]);
                $currOrdSt = $lockOrd->fetchColumn();
                if (!in_array($currOrdSt, ['menunggu', 'menunggu_verifikasi'], true)) {
                    $pdo->rollBack();
                    jsonError('Pesanan ini sudah dikonfirmasi lunas atau dibatalkan sebelumnya');
                }

                // 2. Update pesanan jadi 'dibayar' dengan nomor kwitansi, verified_by & paid_at (siap diproses/dikirim)
                $pdo->prepare('UPDATE orders SET status = "dibayar", proof_path = ?, payment_method = ?, receipt_no = ?, reject_reason = NULL, paid_at = NOW(), verified_by = ?, updated_at = NOW() WHERE id = ?')
                    ->execute([$proofPath, $paymentMethod, $receiptNo, $admin['id'], $orderId]);

                // 3. Otomatis catat/update ke Buku Kas (finances)
                $txTitle = 'Penjualan Toko #' . ($order['order_code'] ?: $order['id']) . ' - ' . $order['buyer_name'];
                $txDesc = 'Pembayaran pesanan toko terkonfirmasi lunas [Kwitansi: ' . $receiptNo . ']' . ($note ? " ($note)" : '');

                $chkFin = $pdo->prepare('SELECT id FROM finances WHERE order_id = ? AND organization_id = ? LIMIT 1');
                $chkFin->execute([$orderId, $orgId]);
                $existingFin = $chkFin->fetch();

                if ($existingFin) {
                    $pdo->prepare('UPDATE finances SET status = "verified", proof_path = ?, title = ?, description = ?, updated_at = NOW() WHERE id = ?')
                        ->execute([$proofPath, $txTitle, $txDesc, $existingFin['id']]);
                } else {
                    $insFin = $pdo->prepare('
                        INSERT INTO finances 
                        (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, order_id, status, created_by)
                        VALUES (?, "income", ?, "Danus/Toko", ?, CURDATE(), ?, ?, ?, "verified", ?)
                    ');
                    $insFin->execute([$orgId, $txTitle, $order['total'], $proofPath, $txDesc, $orderId, $admin['id']]);
                }
                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            // 4. Notifikasi ke anggota jika ada akun
            if (!empty($order['member_id'])) {
                $notifTitle = 'Pembayaran Dikonfirmasi: #' . ($order['order_code'] ?: $order['id']);
                $notifBody = 'Bukti pembayaran pesanan sebesar Rp ' . number_format((float)$order['total'], 0, ',', '.') . ' telah diverifikasi (No. Kwitansi: ' . $receiptNo . '). Status pesanan kini DIBAYAR & siap diproses.';
                $insNotif = $pdo->prepare('
                    INSERT INTO notifications 
                    (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                    VALUES (?, "member", ?, ?, ?, "payment", "order", ?, ?, 0, NOW(), "admin", ?)
                ');
                $insNotif->execute([$orgId, $order['member_id'], $notifTitle, $notifBody, $orderId, '#/order-status/' . ($order['order_code'] ?: $order['id']), $admin['id']]);
            }

            // 5. Cek Mode Pembayaran untuk Konfirmasi ke Pembeli
            $orgStmt = $pdo->prepare('SELECT * FROM organizations WHERE id = ?');
            $orgStmt->execute([$orgId]);
            $org = $orgStmt->fetch() ?: [];

            $paymentMode = $org['payment_mode'] ?? 'wa_biasa';
            $guestWaUrl = null;

            if ($paymentMode === 'wa_business') {
                $waMsg = "✅ *Konfirmasi Pembayaran Lunas*\n\n"
                    . "Halo *" . $order['buyer_name'] . "*!\n"
                    . "Pesanan merchandise Anda *" . ($order['order_code'] ?: ('#' . $order['id'])) . "* telah diverifikasi dan *LUNAS*.\n\n"
                    . "🧾 *No. Kwitansi:* " . $receiptNo . "\n"
                    . "💰 *Total:* Rp " . number_format((float)$order['total'], 0, ',', '.') . "\n"
                    . "📦 *Status:* Siap Diproses / Disiapkan\n\n"
                    . "Terima kasih atas pembelian dan dukungan Anda untuk " . ($org['short_name'] ?: $org['name']) . "! 🙏";
                
                sendWaBusinessNotification($org, $order['buyer_phone'], $waMsg);
            } else {
                $buyerPhoneClean = normalizeWaPhone($order['buyer_phone']);
                $waMsg = "Konfirmasi Pembayaran Lunas\n\n"
                    . "Halo *" . $order['buyer_name'] . "*!\n"
                    . "Pesanan merchandise Anda *" . ($order['order_code'] ?: ('#' . $order['id'])) . "* telah kami verifikasi dan *LUNAS*.\n\n"
                    . "• No. Kwitansi: " . $receiptNo . "\n"
                    . "• Total: Rp " . number_format((float)$order['total'], 0, ',', '.') . "\n"
                    . "• Status: Sedang Dipersiapkan\n\n"
                    . "Terima kasih banyak atas dukungannya!";
                $guestWaUrl = "https://api.whatsapp.com/send?phone={$buyerPhoneClean}&text=" . rawurlencode($waMsg);
            }

            jsonResponse([
                'success' => true,
                'message' => 'Bukti pembayaran pesanan berhasil disimpan dan otomatis LUNAS!',
                'receipt_no' => $receiptNo,
                'guest_wa_url' => $guestWaUrl,
                'proof_path' => $proofPath
            ]);
            break;

        case 'admin-products':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'produk');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $st = $pdo->prepare('SELECT * FROM products WHERE organization_id = ? ORDER BY sort_order ASC, id DESC');
                $st->execute([$orgId]);
                $products = $st->fetchAll();
                foreach ($products as &$p) {
                    $p['price'] = (float)$p['price'];
                    $p['stock'] = isset($p['stock']) ? (int)$p['stock'] : 0;
                    $p['image_path'] = $p['image'] ?? '';
                    $p['ui_status'] = !empty($p['is_preorder']) ? 'preorder' : ($p['stock'] <= 0 ? 'habis' : 'ready');
                    $p['status'] = !empty($p['is_preorder']) ? 'Pre-Order' : ($p['stock'] <= 0 ? 'Habis' : 'Ready');
                    $p['variations'] = json_decode($p['variations'] ?: '{}', true);
                }
                jsonResponse(['success' => true, 'products' => $products]);
            } elseif ($method === 'POST') {
                $id = (int)($input['id'] ?? 0);
                $name = trim($input['name'] ?? '');
                $price = (float)($input['price'] ?? 0);
                $stock = max(0, (int)($input['stock'] ?? 0));
                $category = trim($input['category'] ?? 'Merchandise');
                $description = trim($input['description'] ?? '');
                $uiStatus = trim($input['status'] ?? 'ready');
                $isPreorder = ($uiStatus === 'preorder' || $uiStatus === 'Pre-Order') ? 1 : 0;
                if ($uiStatus === 'habis') $stock = 0;

                $rawImage = trim($input['image_path'] ?? $input['image'] ?? '');
                if (str_starts_with($rawImage, 'data:image/')) {
                    $uploaded = processBase64Upload($rawImage, 'products', 'prod');
                    if ($uploaded) {
                        $rawImage = $uploaded;
                    } else {
                        jsonError('Format foto produk tidak valid atau melebihi 5MB');
                    }
                } elseif ($rawImage !== '') {
                    $rawImage = sanitizeLocalUploadPath($rawImage, ['products']) ?? '';
                }

                if (!$name || $price <= 0) jsonError('Nama produk dan harga wajib diisi');

                if ($id > 0) {
                    $chk = $pdo->prepare('SELECT image FROM products WHERE id = ? AND organization_id = ?');
                    $chk->execute([$id, $orgId]);
                    $existing = $chk->fetch();
                    if (!$existing) jsonError('Produk tidak ditemukan', 404);
                    $finalImage = $rawImage !== '' ? $rawImage : '';
                    $upd = $pdo->prepare('
                        UPDATE products 
                        SET name = ?, description = ?, price = ?, stock = ?, image = ?, category = ?, is_preorder = ?, status = "published", updated_at = NOW()
                        WHERE id = ? AND organization_id = ?
                    ');
                    $upd->execute([$name, $description, $price, $stock, $finalImage, $category, $isPreorder, $id, $orgId]);
                    jsonResponse(['success' => true, 'id' => $id, 'message' => 'Produk berhasil diperbarui']);
                } else {
                    $slug = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $name)) . '-' . time();
                    $ins = $pdo->prepare('
                        INSERT INTO products (organization_id, name, slug, description, price, stock, image, category, is_preorder, status, created_by)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "published", ?)
                    ');
                    $ins->execute([$orgId, $name, $slug, $description, $price, $stock, $rawImage, $category, $isPreorder, $admin['id']]);
                    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Produk berhasil ditambahkan']);
                }
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? $input['id'] ?? 0);
                if (!$id) jsonError('ID produk diperlukan');
                $del = $pdo->prepare('DELETE FROM products WHERE id = ? AND organization_id = ?');
                $del->execute([$id, $orgId]);
                if ($del->rowCount() === 0) jsonError('Produk tidak ditemukan', 404);
                jsonResponse(['success' => true, 'message' => 'Produk berhasil dihapus']);
            }
            break;

        case 'store-checkout':
            if (!rateLimitAllow('checkout:' . clientIp(), 10, 300)) {
                jsonError('Terlalu banyak pesanan dari jaringan ini. Silakan coba lagi beberapa menit.', 429);
            }
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            $buyerName = trim($input['name'] ?? '');
            $buyerPhone = trim($input['phone'] ?? '');
            $buyerAddress = trim($input['address'] ?? '');
            $notes = trim($input['notes'] ?? '');
            $paymentMethod = trim($input['payment_method'] ?? 'Transfer / QRIS');

            if (!$buyerName) jsonError('Nama penerima wajib diisi');
            if (!$buyerPhone) jsonError('Nomor WhatsApp wajib diisi');
            if (!$buyerAddress) jsonError('Alamat pengiriman wajib diisi');

            // Support multi-items or single legacy item
            $rawItems = $input['items'] ?? [];
            if (!is_array($rawItems) || empty($rawItems)) {
                $singleProdId = (int)($input['product_id'] ?? 0);
                $singleQty = max(1, (int)($input['qty'] ?? 1));
                $singleVariant = trim($input['variant'] ?? '');
                if ($singleProdId > 0) {
                    $rawItems = [
                        [
                            'product_id' => $singleProdId,
                            'qty' => $singleQty,
                            'variant' => $singleVariant
                        ]
                    ];
                }
            }

            if (empty($rawItems)) {
                jsonError('Tidak ada produk dalam pesanan');
            }

            // Fetch and validate all products
            $validatedItems = [];
            $total = 0;
            $prodCache = [];

            $prodStmt = $pdo->prepare('SELECT * FROM products WHERE id = ? AND organization_id = ?');

            foreach ($rawItems as $it) {
                $pId = (int)($it['product_id'] ?? 0);
                $q = max(1, (int)($it['qty'] ?? 1));
                $v = trim($it['variant'] ?? '');

                if ($pId <= 0) continue;

                if (!isset($prodCache[$pId])) {
                    $prodStmt->execute([$pId, $orgId]);
                    $prodCache[$pId] = $prodStmt->fetch();
                }

                $prod = $prodCache[$pId];
                if (!$prod) {
                    jsonError("Produk ID #{$pId} tidak ditemukan atau tidak tersedia", 404);
                }

                // Validasi ketersediaan stok produk secara real-time di server (mencegah overselling)
                $availableStock = (int)($prod['stock'] ?? 0);
                if ($availableStock < $q) {
                    jsonError("Stok untuk produk '{$prod['name']}' tidak mencukupi (tersisa {$availableStock}, diminta {$q})", 400);
                }

                $unitPrice = (float)$prod['price'];
                $subtotal = $unitPrice * $q;
                $total += $subtotal;

                $validatedItems[] = [
                    'product_id' => $prod['id'],
                    'product_name' => $prod['name'],
                    'price' => $unitPrice,
                    'variant' => $v,
                    'qty' => $q,
                    'subtotal' => $subtotal
                ];
            }

            if (empty($validatedItems)) {
                jsonError('Produk yang dipilih tidak valid');
            }

            $orderCode = 'ORD-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));

            // Detect member if logged in
            $member = getActiveMember($pdo);
            $memberId = $member ? $member['id'] : null;

            // Insert into orders and order_items atomically with real stock check
            $pdo->beginTransaction();
            try {
                $insOrder = $pdo->prepare('
                    INSERT INTO orders (organization_id, member_id, order_code, buyer_name, buyer_email, buyer_phone, shipping_address, notes, subtotal, total, payment_method, status, buyer_ip, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "menunggu", ?, NOW(), NOW())
                ');
                $buyerIp = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
                $insOrder->execute([$orgId, $memberId, $orderCode, $buyerName, '', $buyerPhone, $buyerAddress, $notes, $total, $total, $paymentMethod, $buyerIp]);
                $orderId = $pdo->lastInsertId();

                // Insert into order_items & potong stok produk secara atomik agar tidak overselling
                $insItem = $pdo->prepare('
                    INSERT INTO order_items (order_id, product_id, product_name, price, options_selected, qty, subtotal, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
                ');
                $upStock = $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND organization_id = ? AND (stock IS NULL OR stock >= ?)');
                foreach ($validatedItems as $vi) {
                    $upStock->execute([$vi['qty'], $vi['product_id'], $orgId, $vi['qty']]);
                    if ($upStock->rowCount() === 0) {
                        $pdo->rollBack();
                        jsonError("Stok untuk produk '{$vi['product_name']}' baru saja habis atau tidak mencukupi.", 409);
                    }
                    $insItem->execute([$orderId, $vi['product_id'], $vi['product_name'], $vi['price'], $vi['variant'], $vi['qty'], $vi['subtotal']]);
                }
                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            // Record notification for member if logged in
            if ($memberId) {
                $firstProdName = $validatedItems[0]['product_name'];
                $itemSummaryText = count($validatedItems) > 1 
                    ? "{$firstProdName} dan " . (count($validatedItems) - 1) . " produk lainnya"
                    : $firstProdName;

                $insNotif = $pdo->prepare('
                    INSERT INTO notifications 
                    (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type)
                    VALUES (?, "member", ?, ?, ?, "payment", "order", ?, ?, 0, NOW(), "system")
                ');
                $insNotif->execute([
                    $orgId, $memberId,
                    'Pesanan Dibuat: #' . $orderCode,
                    'Pesanan merchandise (' . $itemSummaryText . ') sebesar Rp ' . number_format($total, 0, ',', '.') . ' berhasil dibuat (Status: Menunggu Pembayaran).',
                    $orderId,
                    '#/order-status/' . $orderCode
                ]);
            }

            // Check if payment gateway is enabled or mode is gateway
            $paymentMode = $org['payment_mode'] ?? (!empty($org['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa');
            $gwEnabled = ($paymentMode === 'gateway');
            $adminWa = $org['whatsapp_admin'] ?: ($org['whatsapp'] ?: '6281234567890');
            $cleanWa = normalizeWaPhone($adminWa);

            $itemsText = '';
            foreach ($validatedItems as $vi) {
                $varStr = $vi['variant'] ? " ({$vi['variant']})" : "";
                $itemsText .= "• {$vi['product_name']}{$varStr} x{$vi['qty']} = Rp " . number_format($vi['subtotal'], 0, ',', '.') . "\n";
            }

            $waMessage = "Halo Pengurus *" . ($org['short_name'] ?: $org['name']) . "*,\n"
                . "Saya ingin memesan merchandise:\n\n"
                . "[Pesanan Baru]\n"
                . "• Order ID: {$orderCode}\n"
                . "• Nama: {$buyerName}\n"
                . "• WhatsApp: {$buyerPhone}\n"
                . "• Alamat: {$buyerAddress}\n"
                . ($notes ? "• Catatan: {$notes}\n" : "") . "\n"
                . "Rincian Barang:\n{$itemsText}\n"
                . "Total Tagihan: Rp " . number_format($total, 0, ',', '.') . "\n\n"
                . "Saya akan segera melakukan transfer dan melampirkan foto bukti pembayaran di chat ini. Mohon konfirmasi setelah pembayaran diterima. Terima kasih!";

            $waUrl = "https://api.whatsapp.com/send?phone={$cleanWa}&text=" . rawurlencode($waMessage);

            jsonResponse([
                'success' => true,
                'order_id' => $orderId,
                'order_code' => $orderCode,
                'total' => $total,
                'items' => $validatedItems,
                'payment_mode' => $paymentMode,
                'gateway_enabled' => $gwEnabled,
                'mode' => $gwEnabled ? 'gateway' : $paymentMode,
                'whatsapp_url' => $waUrl,
                'manual_qris_image' => $org['manual_qris_image'] ?? '',
                'bank_info' => $org['bank_info'] ?? '',
                'message' => $gwEnabled ? 'Silakan lanjutkan pembayaran via Gateway' : 'Pesanan tercatat! Silakan hubungi admin via WhatsApp untuk konfirmasi dan mendapatkan QRIS.'
            ]);
            break;

        case 'payment-gateway-qris':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $txType = trim((string)($input['type'] ?? 'order'));
            $orderId = (int)($input['order_id'] ?? 0);
            $orderCode = trim((string)($input['order_code'] ?? $input['registration_code'] ?? ''));
            $phone = (string)($input['phone'] ?? '');
            $forceNew = !empty($input['force_new']);
            if (!$orderId && !$orderCode) jsonError('ID atau kode transaksi diperlukan', 400);

            $driver = GatewayDriver::make($org);

            if ($txType === 'event' || str_starts_with(strtoupper($orderCode), 'EVT-')) {
                $st = $orderCode !== ''
                    ? $pdo->prepare('SELECT ep.*, e.title as event_title, COALESCE(p.full_name, ep.external_name) as buyer_name, COALESCE(p.email, ep.external_email) as buyer_email, COALESCE(p.phone, ep.external_phone) as buyer_phone FROM event_participants ep JOIN events e ON e.id = ep.event_id LEFT JOIN members m ON m.id = ep.member_id LEFT JOIN persons p ON p.id = m.person_id WHERE ep.registration_code = ? AND ep.organization_id = ?')
                    : $pdo->prepare('SELECT ep.*, e.title as event_title, COALESCE(p.full_name, ep.external_name) as buyer_name, COALESCE(p.email, ep.external_email) as buyer_email, COALESCE(p.phone, ep.external_phone) as buyer_phone FROM event_participants ep JOIN events e ON e.id = ep.event_id LEFT JOIN members m ON m.id = ep.member_id LEFT JOIN persons p ON p.id = m.person_id WHERE ep.id = ? AND ep.organization_id = ?');
                $st->execute([$orderCode !== '' ? $orderCode : $orderId, $orgId]);
                $ep = $st->fetch();
                if (!$ep) jsonError('Pendaftaran event tidak ditemukan', 404);
                if ($ep['payment_status'] === 'lunas' || $ep['payment_status'] === 'gratis') {
                    jsonResponse(['success' => true, 'already_paid' => true, 'receipt_no' => $ep['receipt_no'], 'message' => 'Pembayaran sudah lunas']);
                }

                // Verifikasi kepemilikan (member login atau kecocokan nomor WA pendaftar)
                $activeMember = getActiveMember($pdo);
                if (!empty($ep['member_id'])) {
                    if (!$activeMember || (int)$activeMember['id'] !== (int)$ep['member_id']) {
                        jsonError('Akses ditolak: Silakan login dengan akun anggota yang mendaftar', 403);
                    }
                } else {
                    if (!rateLimitAllow('evqris:' . clientIp() . ':' . (int)$ep['id'], 10, 300)) {
                        jsonError('Terlalu banyak percobaan verifikasi. Silakan coba lagi beberapa menit.', 429);
                    }
                    $cleanSaved = preg_replace('/[^0-9]/', '', (string)($ep['buyer_phone'] ?? ''));
                    $cleanProv = preg_replace('/[^0-9]/', '', $phone);
                    if (strlen($cleanSaved) >= 4 && strlen($cleanProv) >= 4 && substr($cleanSaved, -4) !== substr($cleanProv, -4)) {
                        jsonError('Verifikasi nomor WhatsApp tidak sesuai', 403);
                    }
                }

                if ($driver->getProvider() === 'doku') {
                    jsonError('Gunakan DOKU Checkout untuk pembayaran ini.', 502, ['fallback_snap' => true, 'provider' => 'doku']);
                }
                $qris = $driver->createMidtransQris([
                    'id' => $ep['id'],
                    'order_code' => $ep['registration_code'],
                    'total' => (float)$ep['amount'],
                    'buyer_name' => $ep['buyer_name'] ?: 'Peserta Event',
                    'buyer_email' => $ep['buyer_email'] ?: 'peserta@ormawa.local',
                    'buyer_phone' => $ep['buyer_phone'] ?: ''
                ], $forceNew);
                if (!empty($qris['error'])) {
                    jsonError($qris['error'], 502, !empty($qris['fallback_snap']) ? ['fallback_snap' => true] : []);
                }
                jsonResponse(array_merge(['success' => true], $qris));
            }

            $st = $orderCode !== ''
                ? $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?')
                : $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
            $st->execute([$orderCode !== '' ? $orderCode : $orderId, $orgId]);
            $order = $st->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);
            verifyOrderAccess($pdo, $order, $phone, $orderCode !== '');
            if (in_array($order['status'], ['dibayar', 'diproses', 'dikirim', 'selesai'], true)) {
                jsonResponse(['success' => true, 'already_paid' => true, 'receipt_no' => $order['receipt_no'], 'message' => 'Pesanan sudah dibayar']);
            }
            if ($order['status'] === 'dibatalkan') {
                jsonError('Pesanan ini sudah dibatalkan', 400);
            }
            if ($driver->getProvider() === 'doku') {
                jsonError('Gunakan DOKU Checkout untuk pembayaran ini.', 502, ['fallback_snap' => true, 'provider' => 'doku']);
            }

            $qris = $driver->createMidtransQris($order, $forceNew);
            if (!empty($qris['error'])) {
                jsonError($qris['error'], 502, !empty($qris['fallback_snap']) ? ['fallback_snap' => true] : []);
            }
            jsonResponse(array_merge(['success' => true], $qris));
            break;

        case 'payment-gateway-token':
            $org = getActiveOrg($pdo);
            $txType = trim((string)($input['type'] ?? 'order')); // 'order' or 'event'
            $orderId = (int)($input['order_id'] ?? 0);
            $orderCode = trim((string)($input['order_code'] ?? $input['registration_code'] ?? ''));
            $phone = (string)($input['phone'] ?? '');
            $forceNew = !empty($input['force_new']);
            if (!$orderId && !$orderCode) jsonError('ID atau kode transaksi diperlukan', 400);

            if ($txType === 'event' || str_starts_with(strtoupper($orderCode), 'EVT-')) {
                if ($orderCode !== '') {
                    $st = $pdo->prepare('
                        SELECT ep.*, e.title as event_title, COALESCE(p.full_name, ep.external_name) as buyer_name,
                               COALESCE(p.email, ep.external_email) as buyer_email, COALESCE(p.phone, ep.external_phone) as buyer_phone
                        FROM event_participants ep
                        JOIN events e ON e.id = ep.event_id
                        LEFT JOIN members m ON m.id = ep.member_id
                        LEFT JOIN persons p ON p.id = m.person_id
                        WHERE ep.registration_code = ? AND ep.organization_id = ?
                    ');
                    $st->execute([$orderCode, $org['id']]);
                } else {
                    $st = $pdo->prepare('
                        SELECT ep.*, e.title as event_title, COALESCE(p.full_name, ep.external_name) as buyer_name,
                               COALESCE(p.email, ep.external_email) as buyer_email, COALESCE(p.phone, ep.external_phone) as buyer_phone
                        FROM event_participants ep
                        JOIN events e ON e.id = ep.event_id
                        LEFT JOIN members m ON m.id = ep.member_id
                        LEFT JOIN persons p ON p.id = m.person_id
                        WHERE ep.id = ? AND ep.organization_id = ?
                    ');
                    $st->execute([$orderId, $org['id']]);
                }
                $ep = $st->fetch();
                if (!$ep) jsonError('Pendaftaran event tidak ditemukan', 404);

                // Verifikasi kepemilikan (member login atau 4 digit terakhir WA)
                $activeMember = getActiveMember($pdo);
                if (!empty($ep['member_id'])) {
                    if (!$activeMember || (int)$activeMember['id'] !== (int)$ep['member_id']) {
                        jsonError('Akses ditolak: Silakan login dengan akun anggota yang mendaftar', 403);
                    }
                } else {
                    if (!rateLimitAllow('evtoken:' . clientIp() . ':' . (int)$ep['id'], 10, 300)) {
                        jsonError('Terlalu banyak percobaan verifikasi. Silakan coba lagi beberapa menit.', 429);
                    }
                    $cleanSaved = preg_replace('/[^0-9]/', '', (string)($ep['buyer_phone'] ?? ''));
                    $cleanProv = preg_replace('/[^0-9]/', '', $phone);
                    if (strlen($cleanSaved) >= 4 && strlen($cleanProv) >= 4 && substr($cleanSaved, -4) !== substr($cleanProv, -4)) {
                        jsonError('Verifikasi nomor WhatsApp tidak sesuai', 403);
                    }
                }

                $gwOrder = [
                    'id' => $ep['id'],
                    'order_code' => $ep['registration_code'],
                    'total' => (float)$ep['amount'],
                    'buyer_name' => $ep['buyer_name'] ?: 'Peserta Event',
                    'buyer_email' => $ep['buyer_email'] ?: 'peserta@ormawa.local',
                    'buyer_phone' => $ep['buyer_phone'] ?: ''
                ];
                $gwItems = [[
                    'product_id' => $ep['event_id'],
                    'product_name' => 'Tiket Event: ' . $ep['event_title'],
                    'price' => (float)$ep['amount'],
                    'qty' => 1
                ]];
                $driver = GatewayDriver::make($org);
                $txData = $driver->createTransaction($gwOrder, $gwItems);
                if (!empty($txData['error'])) {
                    jsonError((string)$txData['error'], 502, $txData);
                }
                jsonResponse(array_merge([
                    'success' => true,
                    'client_key' => $driver->getClientKey(),
                    'gateway_mode' => $driver->getMode()
                ], $txData));
            }

            if ($orderCode !== '') {
                $st = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
                $st->execute([$orderCode, $org['id']]);
            } else {
                $st = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
                $st->execute([$orderId, $org['id']]);
            }
            $order = $st->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);

            verifyOrderAccess($pdo, $order, $phone, $orderCode !== '');

            $itemSt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
            $itemSt->execute([$order['id']]);
            $items = $itemSt->fetchAll();

            $driver = GatewayDriver::make($org);
            $txData = $driver->createTransaction($order, $items);
            if (!empty($txData['error'])) {
                jsonError((string)$txData['error'], 502, $txData);
            }
            jsonResponse(array_merge([
                'success' => true,
                'client_key' => $driver->getClientKey(),
                'gateway_mode' => $driver->getMode()
            ], $txData));
            break;

        case 'payment-gateway-check-status':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $txType = trim((string)($input['type'] ?? ''));
            $regCode = trim((string)($input['registration_code'] ?? $input['order_code'] ?? ''));
            $midtransOrderId = trim((string)($input['midtrans_order_id'] ?? '')) ?: $regCode;
            if ($regCode === '') jsonError('Kode transaksi diperlukan', 400);

            // Cegah replay: midtrans_order_id harus milik transaksi ini (order_code / registration_code,
            // opsional dengan suffix '-Q...' yang dibuat GatewayDriver), bukan transaksi lain.
            $idOk = ($midtransOrderId === $regCode)
                || (str_starts_with($midtransOrderId, $regCode . '-Q')
                    && preg_match('/-Q\d{4,8}$/', $midtransOrderId));
            if (!$idOk) {
                jsonError('ID transaksi gateway tidak sesuai dengan kode pesanan ini', 400);
            }

            $driver = GatewayDriver::make($org);
            $provider = $driver->getProvider();
            $providerLabel = $provider === 'doku' ? 'DOKU' : ucfirst($provider);
            if (!in_array($provider, ['midtrans', 'doku'], true)) {
                jsonError('Sinkronisasi status langsung saat ini hanya mendukung Midtrans dan DOKU', 400);
            }

            $isEvent = ($txType === 'event') || str_starts_with(strtoupper($regCode), 'EVT-');
            if ($isEvent) {
                $epStmt = $pdo->prepare('
                    SELECT ep.*, e.title as event_title, COALESCE(p.full_name, ep.external_name) as participant_name,
                           COALESCE(p.phone, ep.external_phone) as participant_phone
                    FROM event_participants ep
                    JOIN events e ON e.id = ep.event_id
                    LEFT JOIN members m ON m.id = ep.member_id
                    LEFT JOIN persons p ON p.id = m.person_id
                    WHERE ep.registration_code = ? AND ep.organization_id = ?
                ');
                $epStmt->execute([$regCode, $orgId]);
                $ep = $epStmt->fetch();
                if (!$ep) jsonError('Pendaftaran event tidak ditemukan', 404);

                if ($ep['payment_status'] === 'lunas' || $ep['payment_status'] === 'gratis') {
                    jsonResponse(['success' => true, 'settled' => true, 'payment_status' => $ep['payment_status'], 'receipt_no' => $ep['receipt_no'], 'message' => 'Pembayaran sudah lunas.']);
                }

                $statusData = $driver->checkTransactionStatus($midtransOrderId);
                if (!empty($statusData['error'])) {
                    jsonError('Gagal memeriksa status ' . $providerLabel . ': ' . $statusData['error'], 502);
                }

                $txStatus = strtolower(trim((string)($statusData['transaction_status'] ?? $statusData['transaction']['status'] ?? '')));
                if ($driver->isPaymentSettled($statusData)) {
                    $paidAmount = $driver->extractPaidAmount($statusData);
                    if (abs($paidAmount - (float)$ep['amount']) >= 1.0) {
                        jsonError('Nominal transaksi ' . $providerLabel . ' tidak sesuai dengan biaya tiket', 400);
                    }

                    $receiptNo = $ep['receipt_no'] ?: generateReceiptNo($orgId, $pdo);
                    $pdo->prepare('
                        UPDATE event_participants
                        SET status = "disetujui", payment_status = "lunas", payment_method = "gateway",
                            proof_path = "GATEWAY_VERIFIED", receipt_no = ?, paid_at = COALESCE(paid_at, NOW())
                        WHERE id = ?
                    ')->execute([$receiptNo, (int)$ep['id']]);

                    $chkFin = $pdo->prepare('SELECT id FROM finances WHERE event_participant_id = ? AND organization_id = ? LIMIT 1');
                    $chkFin->execute([(int)$ep['id'], $orgId]);
                    if (!$chkFin->fetch()) {
                        $txTitle = 'Tiket Event: ' . $ep['event_title'] . ' (' . ($ep['participant_name'] ?: $ep['registration_code']) . ')';
                        $txDesc = 'Pembayaran Tiket Event Lunas via QRIS Midtrans [Kode: ' . $ep['registration_code'] . ' | Kwitansi: ' . $receiptNo . ']';
                        $pdo->prepare('
                            INSERT INTO finances (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, event_id, event_participant_id, status)
                            VALUES (?, "income", ?, "Tiket Event", ?, CURDATE(), "GATEWAY_VERIFIED", ?, ?, ?, "verified")
                        ')->execute([$orgId, $txTitle, $ep['amount'], $txDesc, $ep['event_id'], (int)$ep['id']]);
                    }

                    if (!empty($ep['member_id'])) {
                        notifyMember(
                            $pdo, $orgId, (int)$ep['member_id'],
                            'Tiket Event Aktif: ' . $ep['event_title'],
                            'Pembayaran tiket event #' . $ep['registration_code'] . ' lunas via QRIS. QR Tiket Anda kini aktif.',
                            'success', 'event', (int)$ep['event_id'], '#/kegiatan/tiket/' . $ep['registration_code'], 'system', null
                        );
                    }

                    jsonResponse([
                        'success' => true,
                        'settled' => true,
                        'transaction_status' => $txStatus,
                        'payment_status' => 'lunas',
                        'receipt_no' => $receiptNo,
                        'message' => 'Pembayaran QRIS terkonfirmasi lunas! QR Tiket kini aktif.'
                    ]);
                }

                jsonResponse([
                    'success' => true,
                    'settled' => false,
                    'transaction_status' => $txStatus ?: ($statusData['status_message'] ?? 'pending'),
                    'payment_status' => $ep['payment_status'],
                    'message' => 'Status QRIS saat ini: ' . ($txStatus ?: 'menunggu pembayaran')
                ]);
            }

            // Order Market (ORD-...)
            $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
            $ordStmt->execute([$regCode, $orgId]);
            $order = $ordStmt->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);

            if (in_array($order['status'], ['dibayar', 'diproses', 'dikirim', 'selesai'], true)) {
                jsonResponse([
                    'success' => true,
                    'settled' => true,
                    'order_status' => $order['status'],
                    'receipt_no' => $order['receipt_no'],
                    'message' => 'Pembayaran pesanan sudah lunas.'
                ]);
            }

            $statusData = $driver->checkTransactionStatus($regCode);
            if (!empty($statusData['error'])) {
                jsonError('Gagal memeriksa status ' . $providerLabel . ': ' . $statusData['error'], 502);
            }

            $txStatus = strtolower(trim((string)($statusData['transaction_status'] ?? $statusData['transaction']['status'] ?? '')));
            if ($driver->isPaymentSettled($statusData)) {
                $paidAmount = $driver->extractPaidAmount($statusData);
                if (abs($paidAmount - (float)$order['total']) >= 1.0) {
                    jsonError('Nominal pembayaran tidak sesuai dengan total pesanan', 400);
                }

                $receiptNo = $order['receipt_no'] ?: generateReceiptNo($orgId, $pdo);
                $pmLabel = $provider === 'doku' ? 'DOKU Checkout' : 'QRIS (Midtrans)';
                $pdo->prepare('UPDATE orders SET status = "dibayar", payment_method = ?, proof_path = "GATEWAY_VERIFIED", receipt_no = ?, paid_at = COALESCE(paid_at, NOW()), updated_at = NOW() WHERE id = ?')
                    ->execute([$pmLabel, $receiptNo, (int)$order['id']]);

                $txTitle = 'Penjualan Toko #' . $order['order_code'] . ' - ' . $order['buyer_name'];
                $txDesc = 'Pembayaran Toko Lunas Otomatis via ' . $pmLabel . ' [Kwitansi: ' . $receiptNo . ']';
                $chkFin = $pdo->prepare('SELECT id FROM finances WHERE order_id = ? AND organization_id = ? LIMIT 1');
                $chkFin->execute([(int)$order['id'], $orgId]);
                if (!$chkFin->fetch()) {
                    $pdo->prepare('INSERT INTO finances (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, order_id, status) VALUES (?, "income", ?, "Danus/Toko", ?, CURDATE(), "GATEWAY_VERIFIED", ?, ?, "verified")')
                        ->execute([$orgId, $txTitle, $order['total'], $txDesc, (int)$order['id']]);
                }

                if (!empty($order['member_id'])) {
                    notifyMember(
                        $pdo, $orgId, (int)$order['member_id'],
                        'Pembayaran Pesanan Lunas: #' . $order['order_code'],
                        'Pembayaran QRIS sebesar Rp ' . number_format((float)$order['total'], 0, ',', '.') . ' telah terverifikasi (Kwitansi: ' . $receiptNo . ').',
                        'payment', 'order', (int)$order['id'], '#/order-status?code=' . urlencode($order['order_code']), 'system', null
                    );
                }

                jsonResponse([
                    'success' => true,
                    'settled' => true,
                    'transaction_status' => $txStatus,
                    'order_status' => 'dibayar',
                    'receipt_no' => $receiptNo,
                    'message' => 'Pembayaran QRIS berhasil! Pesanan Anda telah lunas.'
                ]);
            }

            jsonResponse([
                'success' => true,
                'settled' => false,
                'transaction_status' => $txStatus ?: ($statusData['status_message'] ?? 'pending'),
                'order_status' => $order['status'],
                'message' => 'Menunggu pembayaran QRIS (' . ($txStatus ?: 'pending') . ')'
            ]);
            break;

        case 'store-order-detail':
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $code = trim($_GET['code'] ?? ($input['code'] ?? ''));
            $orderId = (int)($_GET['id'] ?? ($input['id'] ?? 0));
            $phone = (string)($_GET['phone'] ?? ($input['phone'] ?? ''));
            if (!$code && !$orderId) jsonError('Order code atau ID diperlukan', 400);

            if ($code) {
                $st = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
                $st->execute([$code, $orgId]);
            } else {
                $st = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
                $st->execute([$orderId, $orgId]);
            }
            $order = $st->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);

            verifyOrderAccess($pdo, $order, $phone, $code !== '');

            $itemSt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
            $itemSt->execute([$order['id']]);
            $items = $itemSt->fetchAll();

            $gwEnabled = !empty($org['payment_gateway_enabled']);
            $adminWa = $org['whatsapp_admin'] ?: ($org['whatsapp'] ?: '6281234567890');
            $cleanWa = normalizeWaPhone($adminWa);

            $itemsText = '';
            foreach ($items as $it) {
                $varStr = !empty($it['options_selected']) ? " ({$it['options_selected']})" : "";
                $itemsText .= "• {$it['product_name']}{$varStr} x{$it['qty']} = Rp " . number_format((float)$it['subtotal'], 0, ',', '.') . "\n";
            }
            $waMessage = "Halo Pengurus *" . ($org['short_name'] ?: $org['name']) . "*,\n"
                . "Saya ingin mengonfirmasi pesanan merchandise:\n\n"
                . "[Konfirmasi Pesanan]\n"
                . "• Order ID: {$order['order_code']}\n"
                . "• Nama: {$order['buyer_name']}\n"
                . "• WhatsApp: {$order['buyer_phone']}\n"
                . "• Alamat: {$order['shipping_address']}\n\n"
                . "Rincian Barang:\n{$itemsText}\n"
                . "Total Tagihan: Rp " . number_format((float)$order['total'], 0, ',', '.') . "\n\n"
                . "Berikut saya lampirkan foto bukti transfer pembayaran. Mohon konfirmasi status pesanan saya. Terima kasih!";
            $waUrl = "https://api.whatsapp.com/send?phone={$cleanWa}&text=" . rawurlencode($waMessage);

            jsonResponse([
                'success' => true,
                'order' => publicOrderProjection($order),
                'items' => $items,
                'gateway_enabled' => $gwEnabled,
                'mode' => $gwEnabled ? 'gateway' : 'manual_whatsapp',
                'whatsapp_url' => $waUrl,
                'manual_qris_image' => $org['manual_qris_image'] ?? '',
                'bank_info' => $org['bank_info'] ?? ''
            ]);
            break;

        case 'store-upload-proof':
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            // Mode WhatsApp Biasa: bukti bayar dikirim via chat WA, unggahan di aplikasi dinonaktifkan
            $effPayMode = $org['payment_mode'] ?? (!empty($org['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa');
            if ($effPayMode === 'wa_biasa') {
                jsonError('Pada mode WhatsApp Biasa, kirim foto bukti transfer langsung ke chat WhatsApp pengurus.', 403);
            }

            $orderId = (int)($_POST['order_id'] ?? 0);
            $orderCode = trim($_POST['order_code'] ?? '');
            $phone = (string)($_POST['phone'] ?? $_POST['buyer_phone'] ?? '');

            if (!$orderId && !$orderCode) {
                jsonError('ID pesanan atau Kode pesanan diperlukan');
            }

            if ($orderCode !== '') {
                $st = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
                $st->execute([$orderCode, $orgId]);
            } else {
                $st = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
                $st->execute([$orderId, $orgId]);
            }
            $order = $st->fetch();
            if (!$order) {
                jsonError('Pesanan tidak ditemukan', 404);
            }
            verifyOrderAccess($pdo, $order, $phone, $orderCode !== '');
            if (!in_array($order['status'], ['menunggu', 'menunggu_verifikasi'], true)) {
                jsonError('Pesanan ini sudah berstatus "' . $order['status'] . '" dan tidak dapat diunggah bukti baru.');
            }

            if (empty($_FILES['proof_file']) || $_FILES['proof_file']['error'] !== UPLOAD_ERR_OK) {
                jsonError('File bukti transfer wajib diunggah (JPG/PNG/WebP/PDF)');
            }

            $file = $_FILES['proof_file'];
            if ($file['size'] > 5 * 1024 * 1024) {
                jsonError('Ukuran file maksimal 5MB');
            }

            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = $finfo->file($file['tmp_name']);
            $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
            if (!isset($allowed[$mime])) {
                jsonError('Format bukti transfer tidak didukung (harus JPG/PNG/WebP/PDF)');
            }

            $ext = $allowed[$mime];
            $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'payments';
            if (!is_dir($targetDir)) {
                mkdir($targetDir, 0755, true);
            }
            $fname = 'proof_buyer_' . $order['id'] . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
            if (!move_uploaded_file($file['tmp_name'], $targetDir . DIRECTORY_SEPARATOR . $fname)) {
                jsonError('Gagal menyimpan file bukti transfer');
            }
            $proofPath = 'uploads/payments/' . $fname;

            // Simpan bukti transfer ke pesanan dan ubah status menjadi menunggu_verifikasi
            $upd = $pdo->prepare('UPDATE orders SET status = "menunggu_verifikasi", proof_path = ?, reject_reason = NULL, updated_at = NOW() WHERE id = ?');
            $upd->execute([$proofPath, $order['id']]);

            // Catat transaksi kas dengan status "pending" (menunggu verifikasi)
            $txTitle = 'Penjualan Toko #' . ($order['order_code'] ?: $order['id']) . ' - ' . $order['buyer_name'];
            $paymentMode = $org['payment_mode'] ?? 'wa_biasa';
            $txDesc = 'Bukti transfer diunggah pembeli (' . ($paymentMode === 'wa_business' ? 'WA Business' : 'WA Biasa') . '). Menunggu konfirmasi pengurus.';

            $chkFin = $pdo->prepare('SELECT id FROM finances WHERE order_id = ? AND organization_id = ? AND status = "pending" LIMIT 1');
            $chkFin->execute([$order['id'], $orgId]);
            $pendingFin = $chkFin->fetch();

            if (!$pendingFin) {
                $insFin = $pdo->prepare('
                    INSERT INTO finances 
                    (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, order_id, status)
                    VALUES (?, "income", ?, "Danus/Toko", ?, CURDATE(), ?, ?, ?, "pending")
                ');
                $insFin->execute([$orgId, $txTitle, $order['total'], $proofPath, $txDesc, $order['id']]);
            } else {
                $pdo->prepare('UPDATE finances SET proof_path = ?, description = ?, updated_at = NOW() WHERE id = ?')
                    ->execute([$proofPath, $txDesc, $pendingFin['id']]);
            }

            // Notifikasi ke seluruh admin/pengurus
            $pdo->prepare('
                INSERT INTO notifications 
                (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type)
                VALUES (?, "all_admins", NULL, ?, ?, "payment", "order", ?, "#/admin/pesanan", 0, NOW(), "system")
            ')->execute([
                $orgId,
                '🛍️ Bukti Pembayaran Masuk: #' . ($order['order_code'] ?: $order['id']),
                'Pembeli ' . $order['buyer_name'] . ' telah mengunggah bukti transfer sebesar Rp ' . number_format((float)$order['total'], 0, ',', '.') . '. Mohon segera verifikasi di tab Pesanan Masuk.',
                $order['id']
            ]);

            if (!empty($order['member_id'])) {
                notifyMember(
                    $pdo,
                    $orgId,
                    (int)$order['member_id'],
                    'Bukti Bayar Pesanan Terkirim: #' . ($order['order_code'] ?: $order['id']),
                    'Bukti transfer sebesar Rp ' . number_format((float)$order['total'], 0, ',', '.') . ' telah diterima dan sedang menunggu verifikasi pengurus.',
                    'payment',
                    'order',
                    (int)$order['id'],
                    '#/order-status/' . ($order['order_code'] ?: $order['id']),
                    'system'
                );
            }

            // Jika mode WA Business aktif, kirim notifikasi otomatis ke WA Admin
            if ($paymentMode === 'wa_business' && !empty($org['whatsapp_admin'])) {
                $waAdminMsg = "🔔 *Bukti Pembayaran Merchandise Masuk!*\n\n"
                    . "Order ID: #" . ($order['order_code'] ?: $order['id']) . "\n"
                    . "Pembeli: " . $order['buyer_name'] . " (" . $order['buyer_phone'] . ")\n"
                    . "Nominal: Rp " . number_format((float)$order['total'], 0, ',', '.') . "\n\n"
                    . "Silakan login ke Admin Dashboard Ormawa untuk memeriksa bukti transfer dan melunaskan pesanan.";
                sendWaBusinessNotification($org, $org['whatsapp_admin'], $waAdminMsg);
            }

            jsonResponse([
                'success' => true,
                'message' => 'Bukti transfer berhasil dikirim! Pengurus akan segera memverifikasi pesanan Anda.',
                'proof_path' => $proofPath
            ]);
            break;

        // SIMULATOR & WEBHOOK PAYMENT GATEWAY (MODE A)
        case 'payment-gateway-mock-pay':
        case 'payment-gateway-webhook':
            $org = getActiveOrg($pdo);
            $isDev = ((string)appEnv('ORMAWA_ENV', 'production')) === 'development';
            $driver = GatewayDriver::make($org);

            if ($action === 'payment-gateway-mock-pay') {
                // Mock-pay hanya boleh dipanggil oleh Admin yang login atau environment development
                $admin = getActiveAdmin($pdo);
                if (!$admin && !$isDev) {
                    jsonError('Akses ditolak: Simulasi pembayaran hanya dapat dilakukan oleh admin atau mode development', 403);
                }
            } else {
                // Webhook resmi dari payment gateway: WAJIB verifikasi signature & status sukses!
                $headers = function_exists('getallheaders') ? getallheaders() : [];
                if (!$driver->verifyWebhook($headers, $input)) {
                    jsonError('Akses ditolak: Verifikasi signature webhook tidak valid', 403);
                }
                if (!$driver->isPaymentSettled($input)) {
                    jsonResponse(['success' => true, 'ignored' => true, 'message' => 'Status transaksi belum lunas/settlement']);
                }
            }

            $targetType = $input['type'] ?? 'order'; // 'bill', 'order', or 'event'
            $targetId = (int)($input['id'] ?? 0);
            $extOrderCode = trim((string)($input['order_id'] ?? $input['order']['invoice_number'] ?? $input['external_id'] ?? $input['order_code'] ?? $input['registration_code'] ?? ''));
            $paidAmount = $action === 'payment-gateway-webhook' ? $driver->extractPaidAmount($input) : (float)($input['amount'] ?? 0);
            $gwOrgId = (int)$org['id'];

            // Mock-pay: admin wajib punya izin fitur sesuai jenis transaksi yang ditandai lunas
            if ($action === 'payment-gateway-mock-pay' && !empty($admin)) {
                $mockPerm = 'kas';
                if ($targetType === 'event' || ($targetType === 'order' && str_starts_with(strtoupper($extOrderCode), 'EVT-'))) {
                    $mockPerm = 'kegiatan';
                } elseif ($targetType === 'order') {
                    $mockPerm = 'produk';
                }
                requireAdminPermission($pdo, $admin, $mockPerm);
            }

            if ($targetType === 'event' || ($targetType === 'order' && str_starts_with(strtoupper($extOrderCode), 'EVT-'))) {
                if ($targetId > 0) {
                    $epStmt = $pdo->prepare('
                        SELECT ep.*, e.title as event_title, COALESCE(p.full_name, ep.external_name) as participant_name,
                               COALESCE(p.phone, ep.external_phone) as participant_phone
                        FROM event_participants ep
                        JOIN events e ON e.id = ep.event_id
                        LEFT JOIN members m ON m.id = ep.member_id
                        LEFT JOIN persons p ON p.id = m.person_id
                        WHERE ep.id = ? AND ep.organization_id = ?
                    ');
                    $epStmt->execute([$targetId, $gwOrgId]);
                } elseif ($extOrderCode !== '') {
                    $epStmt = $pdo->prepare('
                        SELECT ep.*, e.title as event_title, COALESCE(p.full_name, ep.external_name) as participant_name,
                               COALESCE(p.phone, ep.external_phone) as participant_phone
                        FROM event_participants ep
                        JOIN events e ON e.id = ep.event_id
                        LEFT JOIN members m ON m.id = ep.member_id
                        LEFT JOIN persons p ON p.id = m.person_id
                        WHERE ep.registration_code = ? AND ep.organization_id = ?
                    ');
                    $epStmt->execute([$extOrderCode, $gwOrgId]);
                } else {
                    jsonError('ID atau kode tiket event tidak valid', 400);
                }
                $ep = $epStmt->fetch();
                if (!$ep) jsonError('Pendaftaran event tidak ditemukan', 404);
                $targetId = (int)$ep['id'];
                if ($action === 'payment-gateway-webhook' && abs($paidAmount - (float)$ep['amount']) >= 1.0) {
                    jsonError('Nominal pembayaran webhook tidak sesuai dengan biaya tiket event', 400);
                }

                $orgId = (int)$ep['organization_id'];
                $receiptNo = $ep['receipt_no'] ?: generateReceiptNo($orgId, $pdo);

                // Idempotency: webhook/mock-pay berulang tidak boleh mengirim notifikasi/WA ganda
                if (($ep['payment_status'] ?? '') === 'lunas' && ($ep['payment_method'] ?? '') === 'gateway') {
                    jsonResponse([
                        'success' => true,
                        'receipt_no' => $receiptNo,
                        'registration_code' => $ep['registration_code'],
                        'message' => 'Pembayaran tiket event sudah terverifikasi sebelumnya'
                    ]);
                }

                $pdo->prepare('
                    UPDATE event_participants
                    SET status = "disetujui", payment_status = "lunas", payment_method = "gateway",
                        proof_path = "GATEWAY_VERIFIED", receipt_no = ?, paid_at = COALESCE(paid_at, NOW())
                    WHERE id = ?
                ')->execute([$receiptNo, $targetId]);

                // Catat ke Buku Kas (hindari duplikat)
                $chkFin = $pdo->prepare('SELECT id FROM finances WHERE event_participant_id = ? AND organization_id = ? LIMIT 1');
                $chkFin->execute([$targetId, $orgId]);
                if (!$chkFin->fetch()) {
                    $txTitle = 'Tiket Event: ' . $ep['event_title'] . ' (' . ($ep['participant_name'] ?: $ep['registration_code']) . ')';
                    $txDesc = 'Pembayaran Tiket Event Lunas Otomatis via Gateway [Kode: ' . $ep['registration_code'] . ' | Kwitansi: ' . $receiptNo . ']';
                    $pdo->prepare('
                        INSERT INTO finances (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, event_id, event_participant_id, status)
                        VALUES (?, "income", ?, "Tiket Event", ?, CURDATE(), "GATEWAY_VERIFIED", ?, ?, ?, "verified")
                    ')->execute([$orgId, $txTitle, $ep['amount'], $txDesc, $ep['event_id'], $targetId]);
                }

                if (!empty($ep['member_id'])) {
                    notifyMember(
                        $pdo,
                        $orgId,
                        (int)$ep['member_id'],
                        'Tiket Event Aktif: ' . $ep['event_title'],
                        'Pembayaran tiket event #' . $ep['registration_code'] . ' sebesar Rp ' . number_format((float)$ep['amount'], 0, ',', '.') . ' lunas via Payment Gateway. QR Tiket Anda kini aktif.',
                        'success',
                        'event',
                        (int)$ep['event_id'],
                        '#/kegiatan/tiket/' . $ep['registration_code'],
                        'system',
                        null
                    );
                }

                if (!empty($org['wa_business_api_key']) && !empty($ep['participant_phone'])) {
                    $waMsg = "✅ *Tiket Event Anda Aktif!*\n\n"
                        . "Halo *" . ($ep['participant_name'] ?: 'Peserta') . "*,\n"
                        . "Pembayaran tiket *" . $ep['event_title'] . "* sebesar Rp " . number_format((float)$ep['amount'], 0, ',', '.') . " telah diverifikasi otomatis.\n\n"
                        . "🎟️ *Kode Tiket:* " . $ep['registration_code'] . "\n"
                        . "🧾 *No. Kwitansi:* " . $receiptNo . "\n"
                        . "Status: LUNAS\n\n"
                        . "Tunjukkan QR Code pada halaman E-Ticket saat registrasi di lokasi.";
                    sendWaBusinessNotification($org, $ep['participant_phone'], $waMsg);
                }

                jsonResponse([
                    'success' => true,
                    'receipt_no' => $receiptNo,
                    'registration_code' => $ep['registration_code'],
                    'message' => 'Pembayaran tiket event berhasil diverifikasi otomatis oleh Payment Gateway!'
                ]);
            } elseif ($targetType === 'bill') {
                $bStmt = $pdo->prepare('SELECT b.*, bt.name as billing_type_name, p.full_name as member_name, p.phone as member_phone FROM billing_items b LEFT JOIN billing_types bt ON bt.id = b.billing_type_id JOIN members m ON m.id = b.member_id LEFT JOIN persons p ON p.id = m.person_id WHERE b.id = ? AND b.organization_id = ?');
                $bStmt->execute([$targetId, $gwOrgId]);
                $bill = $bStmt->fetch();
                if (!$bill) jsonError('Tagihan tidak ditemukan', 404);
                if ($action === 'payment-gateway-webhook' && abs($paidAmount - (float)$bill['amount']) >= 1.0) {
                    jsonError('Nominal pembayaran webhook tidak sesuai dengan tagihan', 400);
                }

                $orgId = (int)$bill['organization_id'];

                // Idempotency: tagihan yang sudah lunas (mis. retry webhook) tidak boleh
                // membuat billing_payments & finances ganda
                if (($bill['status'] ?? '') === 'lunas') {
                    $dupPay = $pdo->prepare('SELECT receipt_no FROM billing_payments WHERE billing_item_id = ? AND status = "disetujui" ORDER BY id DESC LIMIT 1');
                    $dupPay->execute([$targetId]);
                    jsonResponse([
                        'success' => true,
                        'receipt_no' => $dupPay->fetchColumn() ?: null,
                        'message' => 'Tagihan sudah terverifikasi sebelumnya'
                    ]);
                }

                $receiptNo = generateReceiptNo($orgId, $pdo);

                // Update bill
                $pdo->prepare('UPDATE billing_items SET status = "lunas", updated_at = NOW() WHERE id = ?')->execute([$targetId]);

                // Insert payment record
                $pdo->prepare('INSERT INTO billing_payments (billing_item_id, member_id, amount_paid, payment_method, proof_path, receipt_no, status, paid_at, verified_at) VALUES (?, ?, ?, "Payment Gateway (Auto)", "GATEWAY_VERIFIED", ?, "disetujui", NOW(), NOW())')
                    ->execute([$targetId, $bill['member_id'], $bill['amount'], $receiptNo]);
                $paymentId = (int)$pdo->lastInsertId();

                // Auto record to finances
                $catName = $bill['billing_type_name'] ?: 'Iuran Anggota';
                $txTitle = $catName . ': ' . $bill['label'] . ' (' . ($bill['member_name'] ?: 'Anggota #' . $bill['member_id']) . ')';
                $txDesc = 'Lunas Otomatis via Payment Gateway [Kwitansi: ' . $receiptNo . ']';

                $pdo->prepare('INSERT INTO finances (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, billing_payment_id, status) VALUES (?, "income", ?, ?, ?, CURDATE(), "GATEWAY_VERIFIED", ?, ?, "verified")')
                    ->execute([$orgId, $txTitle, $catName, $bill['amount'], $txDesc, $paymentId]);

                // Notification
                $pdo->prepare('INSERT INTO notifications (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type) VALUES (?, "member", ?, ?, ?, "payment", "billing", ?, "#/anggota/kas", 0, NOW(), "system")')
                    ->execute([$orgId, $bill['member_id'], 'Pembayaran Lunas (Gateway): ' . $bill['label'], 'Pembayaran ' . $catName . ' sebesar Rp ' . number_format((float)$bill['amount'], 0, ',', '.') . ' telah berhasil diverifikasi otomatis oleh Payment Gateway (No. Kwitansi: ' . $receiptNo . ').', $targetId]);

                jsonResponse([
                    'success' => true, 
                    'receipt_no' => $receiptNo,
                    'message' => 'Tagihan berhasil diverifikasi otomatis oleh Payment Gateway!'
                ]);
            } else {
                if ($targetId > 0) {
                    $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
                    $ordStmt->execute([$targetId, $gwOrgId]);
                } elseif ($extOrderCode !== '') {
                    $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
                    $ordStmt->execute([$extOrderCode, $gwOrgId]);
                } else {
                    jsonError('ID atau kode pesanan tidak valid', 400);
                }
                $order = $ordStmt->fetch();
                if (!$order) jsonError('Pesanan tidak ditemukan', 404);
                $targetId = (int)$order['id'];
                if ($action === 'payment-gateway-webhook' && abs($paidAmount - (float)$order['total']) >= 1.0) {
                    jsonError('Nominal pembayaran webhook tidak sesuai dengan total pesanan', 400);
                }

                // Idempotency: pesanan yang sudah dibayar via gateway tidak diproses ulang
                // (mencegah finances, notifikasi & WA duplikat saat retry webhook)
                if (($order['status'] ?? '') === 'dibayar' && ($order['proof_path'] ?? '') === 'GATEWAY_VERIFIED') {
                    jsonResponse([
                        'success' => true,
                        'receipt_no' => $order['receipt_no'] ?? null,
                        'message' => 'Pesanan sudah terverifikasi sebelumnya'
                    ]);
                }

                // Generate 20-digit pure numeric receipt number
                $receiptNo = generateReceiptNo((int)$order['organization_id'], $pdo);

                $pdo->prepare('UPDATE orders SET status = "dibayar", payment_method = "Payment Gateway (Auto)", proof_path = "GATEWAY_VERIFIED", receipt_no = ?, paid_at = NOW(), updated_at = NOW() WHERE id = ?')
                    ->execute([$receiptNo, $targetId]);

                // Auto record or update finances to verified
                $txTitle = 'Penjualan Toko #' . ($order['order_code'] ?: $order['id']) . ' - ' . $order['buyer_name'];
                $txDesc = 'Pembayaran Toko Lunas Otomatis via Gateway [Kwitansi: ' . $receiptNo . ']';

                $chkFin = $pdo->prepare('SELECT id FROM finances WHERE order_id = ? AND organization_id = ? AND status = "pending" LIMIT 1');
                $chkFin->execute([$targetId, $order['organization_id']]);
                $pendingFin = $chkFin->fetch();

                if ($pendingFin) {
                    $pdo->prepare('UPDATE finances SET status = "verified", proof_path = "GATEWAY_VERIFIED", title = ?, description = ?, updated_at = NOW() WHERE id = ?')
                        ->execute([$txTitle, $txDesc, $pendingFin['id']]);
                } else {
                    // Jangan insert finances ganda bila sudah ada catatan verified untuk order ini
                    $chkVerified = $pdo->prepare('SELECT id FROM finances WHERE order_id = ? AND organization_id = ? AND status = "verified" LIMIT 1');
                    $chkVerified->execute([$targetId, $order['organization_id']]);
                    if (!$chkVerified->fetch()) {
                        $pdo->prepare('INSERT INTO finances (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, order_id, status) VALUES (?, "income", ?, "Danus/Toko", ?, CURDATE(), "GATEWAY_VERIFIED", ?, ?, "verified")')
                            ->execute([$order['organization_id'], $txTitle, $order['total'], $txDesc, $targetId]);
                    }
                }

                // In-app notification for member
                if (!empty($order['member_id'])) {
                    $pdo->prepare('INSERT INTO notifications (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type) VALUES (?, "member", ?, ?, ?, "payment", "order", ?, "#/market", 0, NOW(), "system")')
                        ->execute([$order['organization_id'], $order['member_id'], 'Pesanan Terkonfirmasi (Gateway): #' . ($order['order_code'] ?: $order['id']), 'Pembayaran pesanan merchandise sebesar Rp ' . number_format((float)$order['total'], 0, ',', '.') . ' telah diverifikasi otomatis (Kwitansi: ' . $receiptNo . ').', $targetId]);
                }

                // Kirim notifikasi WA jika ada konfigurasi WA Business
                $org = getActiveOrg($pdo);
                if (!empty($org['wa_business_api_key']) && !empty($order['buyer_phone'])) {
                    $buyerWaMsg = "✅ *Pembayaran Pesanan Berhasil!*\n\n"
                        . "Halo *" . $order['buyer_name'] . "*,\n"
                        . "Pembayaran untuk pesanan *" . ($order['order_code'] ?: ('#' . $order['id'])) . "* sebesar Rp " . number_format((float)$order['total'], 0, ',', '.') . " telah diverifikasi otomatis oleh Payment Gateway.\n\n"
                        . "🧾 *No. Kwitansi:* " . $receiptNo . "\n"
                        . "Status: LUNAS\n\n"
                        . "Terima kasih atas pembelian Anda! 🙏";
                    sendWaBusinessNotification($org, $order['buyer_phone'], $buyerWaMsg);
                }

                jsonResponse([
                    'success' => true,
                    'receipt_no' => $receiptNo,
                    'message' => 'Pesanan berhasil diverifikasi otomatis oleh Payment Gateway!'
                ]);
            }
            break;

        case 'store-order-status':
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $code = trim($_GET['code'] ?? ($input['code'] ?? ''));
            $phone = preg_replace('/[^0-9]/', '', (string)($_GET['phone'] ?? ($input['phone'] ?? '')));

            if (!$code) jsonError('Kode pesanan diperlukan', 400);

            $st = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
            $st->execute([$code, $orgId]);
            $order = $st->fetch();
            if (!$order) jsonError('Pesanan dengan kode ' . $code . ' tidak ditemukan', 404);

            // Verifikasi privasi guest (wajib verifikasi 4 digit terakhir nomor telepon pembeli jika bukan admin/pemilik)
            $admin = getActiveAdmin($pdo);
            $member = getActiveMember($pdo);
            $isOwner = ($member && !empty($order['member_id']) && (int)$order['member_id'] === (int)$member['id']);

            if (!$admin && !$isOwner) {
                if (empty($phone)) {
                    jsonError('Verifikasi 4 digit terakhir nomor WhatsApp diperlukan untuk melihat status pesanan', 403);
                }
                if (!rateLimitAllow('orderstatus:' . clientIp() . ':' . $code, 10, 300)) {
                    jsonError('Terlalu banyak percobaan verifikasi. Silakan coba lagi beberapa menit.', 429);
                }
                $buyerLast4 = substr(preg_replace('/[^0-9]/', '', (string)$order['buyer_phone']), -4);
                $inputLast4 = substr($phone, -4);
                if ($buyerLast4 !== $inputLast4) {
                    jsonError('Verifikasi nomor telepon tidak cocok', 403);
                }
            }

            $itemSt = $pdo->prepare('SELECT * FROM order_items WHERE order_id = ?');
            $itemSt->execute([$order['id']]);
            $items = $itemSt->fetchAll();

            jsonResponse([
                'success' => true,
                'order' => publicOrderProjection($order),
                'items' => $items,
                'organization' => [
                    'name' => $org['name'],
                    'short_name' => $org['short_name'],
                    'logo' => $org['logo'] ?? '',
                    'whatsapp_admin' => $org['whatsapp_admin'] ?: ($org['whatsapp'] ?? ''),
                    'manual_qris_image' => $org['manual_qris_image'] ?? '',
                    'bank_info' => $org['bank_info'] ?? '',
                    'payment_mode' => $org['payment_mode'] ?? (!empty($org['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa')
                ]
            ]);
            break;

        // KONFIRMASI PESANAN DITERIMA OLEH PEMBELI (Standar Shopee/Tokopedia: dikirim -> selesai)
        case 'store-confirm-received':
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $code = trim($input['code'] ?? $_POST['code'] ?? '');
            $phone = preg_replace('/[^0-9]/', '', (string)($input['phone'] ?? $_POST['phone'] ?? ''));

            if (!$code) jsonError('Kode pesanan diperlukan', 400);

            $st = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
            $st->execute([$code, $orgId]);
            $order = $st->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);

            verifyOrderAccess($pdo, $order, $phone, true);

            if ($order['status'] !== 'dikirim') {
                jsonError('Konfirmasi penerimaan hanya dapat dilakukan jika pesanan berstatus dikirim / siap diambil.', 400);
            }

            $pdo->prepare('UPDATE orders SET status = "selesai", completed_at = NOW(), updated_at = NOW() WHERE id = ? AND organization_id = ?')
                ->execute([$order['id'], $orgId]);

            // Notifikasi ke seluruh admin
            $ordCode = $order['order_code'] ?: ('#' . $order['id']);
            $pdo->prepare('
                INSERT INTO notifications
                (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type)
                VALUES (?, "all_admins", NULL, ?, ?, "success", "order", ?, "#/admin/pesanan", 0, NOW(), "system")
            ')->execute([
                $orgId,
                'Pesanan Diterima Pembeli: #' . $ordCode,
                'Pembeli ' . $order['buyer_name'] . ' telah mengonfirmasi penerimaan pesanan #' . $ordCode . '. Transaksi kini SELESAI.',
                $order['id']
            ]);

            jsonResponse(['success' => true, 'message' => 'Terima kasih! Pesanan telah dikonfirmasi diterima & selesai.']);
            break;

        // PEMBATALAN PESANAN OLEH PEMBELI (Hanya saat masih menunggu pembayaran / belum bayar)
        case 'store-cancel-order':
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $code = trim($input['code'] ?? $_POST['code'] ?? '');
            $phone = preg_replace('/[^0-9]/', '', (string)($input['phone'] ?? $_POST['phone'] ?? ''));

            if (!$code) jsonError('Kode pesanan diperlukan', 400);

            $st = $pdo->prepare('SELECT * FROM orders WHERE order_code = ? AND organization_id = ?');
            $st->execute([$code, $orgId]);
            $order = $st->fetch();
            if (!$order) jsonError('Pesanan tidak ditemukan', 404);

            verifyOrderAccess($pdo, $order, $phone, true);

            if ($order['status'] !== 'menunggu') {
                jsonError('Pesanan yang sudah dibayar atau sedang diverifikasi tidak dapat dibatalkan mandiri. Silakan hubungi pengurus.', 400);
            }

            $pdo->beginTransaction();
            try {
                $itSt = $pdo->prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?');
                $itSt->execute([$order['id']]);
                $restoreSt = $pdo->prepare('UPDATE products SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL');
                foreach ($itSt->fetchAll() as $it) {
                    $restoreSt->execute([(int)$it['qty'], (int)$it['product_id']]);
                }
                $pdo->prepare('UPDATE orders SET status = "dibatalkan", cancel_reason = "Dibatalkan oleh pembeli", updated_at = NOW() WHERE id = ? AND organization_id = ?')
                    ->execute([$order['id'], $orgId]);
                $pdo->prepare('DELETE FROM finances WHERE order_id = ? AND organization_id = ? AND status = "pending"')
                    ->execute([$order['id'], $orgId]);
                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            jsonResponse(['success' => true, 'message' => 'Pesanan berhasil dibatalkan dan stok produk telah dikembalikan.']);
            break;

        // ==========================================
        // SECURE FILE — dokumen privat (pendaftaran, bukti bayar, surat)
        // ==========================================
        case 'secure-file':
            $rel = str_replace('\\', '/', trim((string)($_GET['path'] ?? $input['path'] ?? '')));
            $rel = ltrim($rel, '/');
            $privatePrefixes = ['uploads/registration/', 'uploads/payments/', 'uploads/event_proofs/', 'uploads/letters/'];
            $prefix = '';
            foreach ($privatePrefixes as $pp) {
                if (str_starts_with($rel, $pp)) { $prefix = $pp; break; }
            }
            if ($prefix === '' || str_contains($rel, '..')) {
                jsonError('Berkas tidak valid', 400);
            }
            $baseDir = realpath(dirname(__DIR__));
            $real = realpath($baseDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel));
            if ($real === false || !is_file($real) || !str_starts_with($real, $baseDir . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR)) {
                jsonError('Berkas tidak ditemukan', 404);
            }

            $member = getActiveMember($pdo);
            $admin = getActiveAdmin($pdo);
            $allowed = false;

            if ($admin) {
                $perms = getAdminPermissions($pdo, (int)$admin['id'], !empty($admin['is_super_admin']));
                if ($prefix === 'uploads/letters/') {
                    $allowed = in_array('surat', $perms, true);
                } elseif ($prefix === 'uploads/registration/') {
                    $allowed = in_array('anggota', $perms, true);
                } else {
                    $allowed = in_array('kas', $perms, true) || in_array('produk', $perms, true) || in_array('kegiatan', $perms, true);
                }
            }

            // Member hanya boleh membuka berkas yang tercatat sebagai miliknya
            if (!$allowed && $member) {
                $mid = (int)$member['id'];
                if ($prefix === 'uploads/registration/') {
                    $own = $pdo->prepare('
                        SELECT 1 FROM registration_submission_answers a
                        JOIN registration_submissions s ON s.id = a.submission_id
                        WHERE s.member_id = ? AND (a.file_path = ? OR a.answer_text = ?) LIMIT 1
                    ');
                    $own->execute([$mid, $rel, $rel]);
                    $allowed = (bool)$own->fetchColumn();
                } else {
                    $own = $pdo->prepare('
                        SELECT 1 FROM (
                            SELECT bp.proof_path AS p FROM billing_payments bp
                            JOIN billing_items b ON b.id = bp.billing_item_id WHERE b.member_id = ?
                            UNION ALL
                            SELECT o.proof_path FROM orders o WHERE o.member_id = ?
                            UNION ALL
                            SELECT ep.proof_path FROM event_participants ep WHERE ep.member_id = ?
                        ) t WHERE t.p = ? LIMIT 1
                    ');
                    $own->execute([$mid, $mid, $mid, $rel]);
                    $allowed = (bool)$own->fetchColumn();
                }
            }

            if (!$allowed) jsonError('Akses ditolak', 403);

            $mime = mime_content_type($real) ?: 'application/octet-stream';
            if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'], true)) {
                jsonError('Tipe berkas tidak diizinkan', 403);
            }
            header('Content-Type: ' . $mime);
            header('Content-Length: ' . filesize($real));
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: private, no-store');
            readfile($real);
            exit;

        // ==========================================
        // 7C. NOTIFIKASI REAL-TIME DARI DATABASE
        // ==========================================
        case 'notifications':
        case 'notification-detail':
            $reqScope = trim((string)($_GET['scope'] ?? $input['scope'] ?? ''));
            $member = $reqScope === 'admin' ? null : getActiveMember($pdo);
            $admin = $reqScope === 'member' ? null : getActiveAdmin($pdo);

            $targetType = '';
            $targetId = 0;
            $orgId = null;

            if ($reqScope === 'admin') {
                if ($admin) {
                    $targetType = 'admin';
                    $targetId = (int)$admin['id'];
                    $orgId = (int)$admin['organization_id'];
                }
            } elseif ($member) {
                $targetType = 'member';
                $targetId = (int)$member['id'];
                $orgId = (int)$member['organization_id'];
            } elseif ($admin) {
                $targetType = 'admin';
                $targetId = (int)$admin['id'];
                $orgId = (int)$admin['organization_id'];
            }

            if (!$orgId || !$targetType) {
                if ($action === 'notification-detail') {
                    jsonError('Unauthorized', 401);
                }
                jsonResponse(['success' => true, 'notifications' => [], 'unread_count' => 0]);
            }

            $scopeWhere = $targetType === 'admin'
                ? '((target_type = "admin" AND target_id = ?) OR target_type = "all_admins")'
                : '((target_type = "member" AND target_id = ?) OR target_type = "all_members")';

            // Helper penambah detail relasional untuk setiap kriteria notifikasi
            $enrichNotification = static function (array $n, bool $deep = false) use ($pdo, $targetType, $targetId, $orgId, $admin): array {
                $eType = $n['entity_type'] ?? 'general';
                $eId = (int)($n['entity_id'] ?? 0);

                // Otorisasi detail notifikasi: admin wajib punya izin fitur terkait,
                // member hanya boleh melihat detail entitas miliknya sendiri.
                $canSee = static function (string $feature) use ($pdo, $targetType, $admin): bool {
                    if ($targetType !== 'admin' || !$admin) return true;
                    static $perms = null;
                    if ($perms === null) {
                        $perms = getAdminPermissions($pdo, (int)$admin['id'], !empty($admin['is_super_admin']));
                    }
                    return in_array($feature, $perms, true);
                };

                // Pengirim notifikasi
                if (($n['created_by_type'] ?? 'system') === 'admin' && !empty($n['created_by_id'])) {
                    $sndSt = $pdo->prepare('SELECT name FROM admin_users WHERE id = ? LIMIT 1');
                    $sndSt->execute([(int)$n['created_by_id']]);
                    $n['sender_name'] = $sndSt->fetchColumn() ?: 'Pengurus Organisasi';
                } else {
                    $n['sender_name'] = 'Sistem Otomatis';
                }

                if ($eType === 'order' && $eId > 0 && $canSee('produk')) {
                    $ordStmt = $pdo->prepare('SELECT id, member_id, order_code, buyer_name, buyer_phone, shipping_address, notes, subtotal, total, payment_method, proof_path, receipt_no, status, paid_at, created_at, updated_at FROM orders WHERE id = ? AND organization_id = ?');
                    $ordStmt->execute([$eId, $orgId]);
                    $ord = $ordStmt->fetch();
                    if ($ord && ($targetType !== 'member' || (int)($ord['member_id'] ?? 0) === $targetId)) {
                        $ordItemStmt = $pdo->prepare('
                            SELECT oi.product_id, oi.product_name, oi.price, oi.options_selected, oi.qty, oi.subtotal,
                                   p.image as product_image
                            FROM order_items oi
                            LEFT JOIN products p ON p.id = oi.product_id
                            WHERE oi.order_id = ?
                        ');
                        $ordItemStmt->execute([$eId]);
                        $ord['items'] = $ordItemStmt->fetchAll();
                        $n['order_detail'] = $ord;
                    }
                } elseif ($eType === 'billing' && $eId > 0 && $canSee('kas')) {
                    $billStmt = $pdo->prepare('
                        SELECT b.id, b.member_id, b.label, b.amount, b.due_date, b.notes, b.status,
                               bt.name as billing_type_name, bt.period_type,
                               m.member_number, p.full_name as member_name, p.nim as member_nim,
                               bp.id as payment_id, bp.amount_paid, bp.payment_method, bp.proof_path,
                               bp.receipt_no, bp.status as payment_status, bp.reject_note, bp.paid_at, bp.verified_at,
                               au.name as verified_by_name
                        FROM billing_items b
                        LEFT JOIN billing_types bt ON bt.id = b.billing_type_id
                        LEFT JOIN members m ON m.id = b.member_id
                        LEFT JOIN persons p ON p.id = m.person_id
                        LEFT JOIN billing_payments bp ON bp.id = (
                            SELECT bp2.id FROM billing_payments bp2
                            WHERE bp2.billing_item_id = b.id
                            ORDER BY bp2.id DESC LIMIT 1
                        )
                        LEFT JOIN admin_users au ON au.id = bp.verified_by
                        WHERE b.id = ? AND b.organization_id = ?
                    ');
                    $billStmt->execute([$eId, $orgId]);
                    $bill = $billStmt->fetch();
                    if ($bill && ($targetType !== 'member' || (int)($bill['member_id'] ?? 0) === $targetId)) {
                        if ($deep) {
                            $histSt = $pdo->prepare('
                                SELECT bp.id, bp.amount_paid, bp.payment_method, bp.proof_path, bp.receipt_no,
                                       bp.status, bp.reject_note, bp.paid_at, bp.verified_at, au.name as verified_by_name
                                FROM billing_payments bp
                                LEFT JOIN admin_users au ON au.id = bp.verified_by
                                WHERE bp.billing_item_id = ?
                                ORDER BY bp.id DESC
                            ');
                            $histSt->execute([$eId]);
                            $bill['payments'] = $histSt->fetchAll();
                        }
                        $n['billing_detail'] = $bill;
                    }
                } elseif ($eType === 'event' && $eId > 0 && $canSee('kegiatan')) {
                    $evStmt = $pdo->prepare('SELECT id, title, slug, description, category_type, category_tag, event_date, end_date, start_time, end_time, location, price, poster_path as poster_image, status FROM events WHERE id = ? AND organization_id = ?');
                    $evStmt->execute([$eId, $orgId]);
                    $ev = $evStmt->fetch();
                    if ($ev) {
                        $n['event_detail'] = $ev;
                    }
                    if ($deep && $targetType === 'member') {
                        // Detail presensi anggota pada kegiatan ini
                        $attSt = $pdo->prepare('
                            SELECT eal.id, eal.status, eal.method, eal.recorded_at, eal.recorded_role,
                                   eal.recorded_division, eal.notes, au.name as scanned_by_name
                            FROM event_attendance_logs eal
                            LEFT JOIN admin_users au ON au.id = eal.scanned_by
                            WHERE eal.event_id = ? AND eal.member_id = ?
                            ORDER BY eal.id DESC LIMIT 1
                        ');
                        $attSt->execute([$eId, $targetId]);
                        $att = $attSt->fetch();
                        if ($att) {
                            $n['attendance_detail'] = $att;
                        }

                        // Detail kepanitiaan anggota pada kegiatan ini
                        $cmSt = $pdo->prepare('
                            SELECT cm.id, cm.role_label, cm.is_committee_admin,
                                   ec.id as committee_id, ec.name as committee_name,
                                   cd.name as division_name
                            FROM committee_members cm
                            JOIN event_committees ec ON ec.id = cm.committee_id
                            LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                            WHERE ec.event_id = ? AND cm.member_id = ?
                            LIMIT 1
                        ');
                        $cmSt->execute([$eId, $targetId]);
                        $cm = $cmSt->fetch();
                        if ($cm) {
                            $peersSt = $pdo->prepare('
                                SELECT p.full_name as name, cm.role_label, cd.name as division_name, cm.is_committee_admin
                                FROM committee_members cm
                                JOIN members m ON m.id = cm.member_id
                                JOIN persons p ON p.id = m.person_id
                                LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                                WHERE cm.committee_id = ?
                                ORDER BY cm.is_committee_admin DESC, cm.id ASC
                                LIMIT 12
                            ');
                            $peersSt->execute([(int)$cm['committee_id']]);
                            $cm['peers'] = $peersSt->fetchAll();
                            $n['committee_detail'] = $cm;
                        }
                    }
                } elseif ($eType === 'announcement' && $eId > 0 && $canSee('pengumuman')) {
                    $annStmt = $pdo->prepare('
                        SELECT a.id, a.title, a.content, a.tag, a.created_at, au.name as author_name
                        FROM announcements a
                        LEFT JOIN admin_users au ON au.id = a.created_by
                        WHERE a.id = ? AND a.organization_id = ?
                    ');
                    $annStmt->execute([$eId, $orgId]);
                    $ann = $annStmt->fetch();
                    if ($ann) {
                        $n['announcement_detail'] = $ann;
                    }
                } elseif ($eType === 'profile') {
                    $titleLower = mb_strtolower((string)($n['title'] ?? ''));
                    $actUrl = (string)($n['action_url'] ?? '');

                    // 1. Notifikasi perubahan data diri anggota (member_profile_requests)
                    if ($eId > 0 && (str_contains($titleLower, 'data diri') || str_contains($actUrl, 'data-diri'))) {
                        $prSt = $pdo->prepare('
                            SELECT r.*, au.name as reviewed_by_name
                            FROM member_profile_requests r
                            LEFT JOIN admin_users au ON au.id = r.reviewed_by
                            WHERE r.id = ?
                            LIMIT 1
                        ');
                        $prSt->execute([$eId]);
                        $pr = $prSt->fetch();
                        if ($pr && (($targetType === 'admin' && $canSee('verifikasi_profil')) || ($targetType === 'member' && (int)$pr['member_id'] === $targetId))) {
                            $n['profile_request_detail'] = $pr;
                        }
                    }

                    // 2. Notifikasi admin untuk pendaftaran anggota / formulir baru
                    if ($deep && $targetType === 'admin' && $eId > 0 && $canSee('anggota')) {
                        if (str_contains($actUrl, 'form-pendaftaran')) {
                            $subSt = $pdo->prepare('SELECT * FROM registration_submissions WHERE id = ? AND organization_id = ? LIMIT 1');
                            $subSt->execute([$eId, $orgId]);
                            $sub = $subSt->fetch();
                            if ($sub) {
                                $ansSt = $pdo->prepare('
                                    SELECT f.label, a.answer_text, a.file_path, a.file_name
                                    FROM registration_submission_answers a
                                    LEFT JOIN registration_form_fields f ON f.id = a.field_id
                                    WHERE a.submission_id = ?
                                    ORDER BY f.sort_order ASC, a.id ASC
                                ');
                                $ansSt->execute([$eId]);
                                $sub['answers'] = $ansSt->fetchAll();
                                $n['registration_detail'] = $sub;
                            }
                        } elseif (str_contains($actUrl, 'admin/anggota')) {
                            $regMemSt = $pdo->prepare('
                                SELECT m.id, m.member_number, m.status, m.reviewer_notes, m.created_at,
                                       p.full_name, p.nim, p.phone, p.email, p.faculty_name, p.prodi_name
                                FROM members m
                                LEFT JOIN persons p ON p.id = m.person_id
                                WHERE m.id = ? AND m.organization_id = ?
                                LIMIT 1
                            ');
                            $regMemSt->execute([$eId, $orgId]);
                            $regMem = $regMemSt->fetch();
                            if ($regMem) {
                                $n['registration_detail'] = $regMem;
                            }
                        }
                    }

                    // 3. Ringkasan profil & jabatan terkini untuk anggota
                    if ($deep && $targetType === 'member') {
                        $mProfSt = $pdo->prepare('
                            SELECT m.member_number, m.status, m.last_login_at,
                                   p.full_name, p.nim, p.email, p.phone, p.faculty_name, p.prodi_name, p.batch_year,
                                   COALESCE(pa.position_label, pos.title, "Anggota") as jabatan,
                                   sg.name as divisi
                            FROM members m
                            LEFT JOIN persons p ON p.id = m.person_id
                            LEFT JOIN position_assignments pa ON pa.member_id = m.id AND pa.is_active = 1
                            LEFT JOIN positions pos ON pos.id = pa.position_id
                            LEFT JOIN structure_groups sg ON sg.id = pos.group_id
                            WHERE m.id = ?
                            LIMIT 1
                        ');
                        $mProfSt->execute([$targetId]);
                        $mProf = $mProfSt->fetch();
                        if ($mProf) {
                            $n['member_profile_summary'] = $mProf;
                        }
                    }
                }

                return $n;
            };

            if ($action === 'notification-detail') {
                $notifId = (int)($_GET['id'] ?? $input['id'] ?? 0);
                if ($notifId <= 0) jsonError('ID notifikasi tidak valid', 400);

                $oneSt = $pdo->prepare("SELECT * FROM notifications WHERE id = ? AND organization_id = ? AND {$scopeWhere} LIMIT 1");
                $oneSt->execute([$notifId, $orgId, $targetId]);
                $notif = $oneSt->fetch();
                if (!$notif) jsonError('Notifikasi tidak ditemukan', 404);

                if (empty($notif['is_read'])) {
                    $pdo->prepare('UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW()) WHERE id = ?')->execute([$notifId]);
                    $notif['is_read'] = 1;
                    $notif['read_at'] = date('Y-m-d H:i:s');
                }

                $enriched = $enrichNotification($notif, true);
                jsonResponse(['success' => true, 'notification' => $enriched]);
            }

            $st = $pdo->prepare("
                SELECT * FROM notifications
                WHERE organization_id = ? AND {$scopeWhere}
                ORDER BY id DESC LIMIT 50
            ");
            $st->execute([$orgId, $targetId]);
            $list = $st->fetchAll();

            $unread = 0;
            foreach ($list as &$n) {
                if (empty($n['is_read'])) $unread++;
                $n = $enrichNotification($n, false);
            }
            unset($n);

            jsonResponse(['success' => true, 'notifications' => $list, 'unread_count' => $unread]);
            break;

        case 'notifications-unread-count':
            $reqScope = trim((string)($_GET['scope'] ?? $input['scope'] ?? ''));
            $member = $reqScope === 'admin' ? null : getActiveMember($pdo);
            $admin = $reqScope === 'member' ? null : getActiveAdmin($pdo);

            $targetType = '';
            $targetId = 0;
            $orgId = null;

            if ($reqScope === 'admin') {
                if ($admin) {
                    $targetType = 'admin';
                    $targetId = (int)$admin['id'];
                    $orgId = (int)$admin['organization_id'];
                }
            } elseif ($member) {
                $targetType = 'member';
                $targetId = (int)$member['id'];
                $orgId = (int)$member['organization_id'];
            } elseif ($admin) {
                $targetType = 'admin';
                $targetId = (int)$admin['id'];
                $orgId = (int)$admin['organization_id'];
            }

            if (!$orgId || !$targetType) jsonResponse(['success' => true, 'unread_count' => 0]);

            $scopeWhere = $targetType === 'admin'
                ? '((target_type = "admin" AND target_id = ?) OR target_type = "all_admins")'
                : '((target_type = "member" AND target_id = ?) OR target_type = "all_members")';

            $st = $pdo->prepare("
                SELECT COUNT(*) FROM notifications
                WHERE organization_id = ? AND is_read = 0 AND {$scopeWhere}
            ");
            $st->execute([$orgId, $targetId]);
            $count = (int)$st->fetchColumn();

            jsonResponse(['success' => true, 'unread_count' => $count]);
            break;

        case 'notifications-mark-read':
            $reqScope = trim((string)($_GET['scope'] ?? $input['scope'] ?? ''));
            $member = $reqScope === 'admin' ? null : getActiveMember($pdo);
            $admin = $reqScope === 'member' ? null : getActiveAdmin($pdo);

            $targetType = '';
            $targetId = 0;
            $orgId = null;

            if ($reqScope === 'admin') {
                if ($admin) {
                    $targetType = 'admin';
                    $targetId = (int)$admin['id'];
                    $orgId = (int)$admin['organization_id'];
                }
            } elseif ($member) {
                $targetType = 'member';
                $targetId = (int)$member['id'];
                $orgId = (int)$member['organization_id'];
            } elseif ($admin) {
                $targetType = 'admin';
                $targetId = (int)$admin['id'];
                $orgId = (int)$admin['organization_id'];
            }

            if (!$orgId || !$targetType) jsonError('Unauthorized', 401);

            $scopeWhere = $targetType === 'admin'
                ? '((target_type = "admin" AND target_id = ?) OR target_type = "all_admins")'
                : '((target_type = "member" AND target_id = ?) OR target_type = "all_members")';

            $notifId = (int)($input['id'] ?? 0);
            if ($notifId > 0) {
                $pdo->prepare("
                    UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW())
                    WHERE id = ? AND organization_id = ? AND {$scopeWhere}
                ")->execute([$notifId, $orgId, $targetId]);
            } else {
                $pdo->prepare("
                    UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW())
                    WHERE organization_id = ? AND {$scopeWhere}
                ")->execute([$orgId, $targetId]);
            }

            jsonResponse(['success' => true, 'message' => 'Notifikasi ditandai dibaca']);
            break;

        // ==========================================
        // 8. ARSIP SURAT
        // ==========================================
        case 'admin-letters':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'surat');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $type = $_GET['type'] ?? 'all';
                $q = trim($_GET['q'] ?? '');
                $sort = $_GET['sort'] ?? 'newest';

                $where = ['organization_id = ?'];
                $params = [$orgId];

                if ($type === 'incoming' || $type === 'outgoing' || $type === 'other') {
                    $where[] = 'type = ?';
                    $params[] = $type;
                }
                if ($q) {
                    $where[] = '(subject LIKE ? OR letter_number LIKE ? OR sender_or_recipient LIKE ? OR original_filename LIKE ? OR notes LIKE ?)';
                    $wild = '%' . $q . '%';
                    $params[] = $wild;
                    $params[] = $wild;
                    $params[] = $wild;
                    $params[] = $wild;
                    $params[] = $wild;
                }

                $orderBy = match ($sort) {
                    'oldest'    => 'created_at ASC, id ASC',
                    'name_asc'  => 'COALESCE(NULLIF(subject, ""), original_filename) ASC, id DESC',
                    'name_desc' => 'COALESCE(NULLIF(subject, ""), original_filename) DESC, id DESC',
                    default     => 'created_at DESC, id DESC',
                };

                $sql = 'SELECT * FROM letters WHERE ' . implode(' AND ', $where) . ' ORDER BY ' . $orderBy;
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                $letters = $stmt->fetchAll();

                $totStmt = $pdo->prepare('SELECT count(*) FROM letters WHERE organization_id = ?');
                $totStmt->execute([$orgId]);
                $total = (int)$totStmt->fetchColumn();

                $incStmt = $pdo->prepare('SELECT count(*) FROM letters WHERE organization_id = ? AND type = "incoming"');
                $incStmt->execute([$orgId]);
                $incoming = (int)$incStmt->fetchColumn();

                $outStmt = $pdo->prepare('SELECT count(*) FROM letters WHERE organization_id = ? AND type = "outgoing"');
                $outStmt->execute([$orgId]);
                $outgoing = (int)$outStmt->fetchColumn();

                $othStmt = $pdo->prepare('SELECT count(*) FROM letters WHERE organization_id = ? AND type = "other"');
                $othStmt->execute([$orgId]);
                $other = (int)$othStmt->fetchColumn();

                jsonResponse([
                    'letters' => $letters,
                    'counts' => [
                        'total' => $total,
                        'incoming' => $incoming,
                        'outgoing' => $outgoing,
                        'other' => $other
                    ]
                ]);
            } elseif ($method === 'POST') {
                $payload = !empty($_POST) ? $_POST : $input;
                $type = in_array($payload['type'] ?? '', ['incoming', 'outgoing', 'other'], true) ? $payload['type'] : 'incoming';
                if ($type === 'other') {
                    // Pastikan kolom `type` mendukung nilai 'other' jika sebelumnya bertipe ENUM('incoming','outgoing')
                    try {
                        $colInfo = $pdo->query("SHOW COLUMNS FROM letters LIKE 'type'")->fetch();
                        if ($colInfo && stripos((string)($colInfo['Type'] ?? ''), 'enum') !== false && stripos((string)$colInfo['Type'], "'other'") === false) {
                            $pdo->exec("ALTER TABLE letters MODIFY COLUMN type VARCHAR(32) NOT NULL DEFAULT 'incoming'");
                        }
                    } catch (Throwable $e) {
                        // Abaikan jika tidak punya hak ALTER, lanjutkan insert
                    }
                }
                $letterNumber = trim($payload['letter_number'] ?? '');
                $senderOrRecipient = trim($payload['sender_or_recipient'] ?? '');
                $letterDate = trim($payload['letter_date'] ?? date('Y-m-d'));
                $notes = trim($payload['notes'] ?? '');

                $originalFilename = 'Dokumen_Surat.pdf';
                $filePath = 'uploads/letters/dokumen.pdf';

                if (!empty($_FILES['file']) && $_FILES['file']['error'] === UPLOAD_ERR_OK) {
                    $uploadedFile = $_FILES['file'];
                    $originalFilename = basename($uploadedFile['name']);

                    // Validasi MIME type sesungguhnya untuk keamanan upload surat
                    $finfo = new finfo(FILEINFO_MIME_TYPE);
                    $mime = $finfo->file($uploadedFile['tmp_name']);
                    $allowedMimes = [
                        'application/pdf' => 'pdf',
                        'image/jpeg'      => 'jpg',
                        'image/png'       => 'png',
                        'image/webp'      => 'webp',
                        'application/msword' => 'doc',
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
                    ];
                    if (!isset($allowedMimes[$mime])) {
                        jsonError('Format file surat tidak didukung (harus PDF, JPG, PNG, atau DOC/DOCX)');
                    }
                    $ext = $allowedMimes[$mime];

                    $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'letters';
                    if (!is_dir($targetDir)) {
                        mkdir($targetDir, 0755, true);
                    }

                    $safeName = 'surat_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
                    $targetPath = $targetDir . DIRECTORY_SEPARATOR . $safeName;
                    if (!move_uploaded_file($uploadedFile['tmp_name'], $targetPath)) {
                        jsonError('Gagal mengunggah file surat ke server');
                    }
                    $filePath = 'uploads/letters/' . $safeName;
                } elseif (!empty($payload['original_filename'])) {
                    $originalFilename = basename(trim((string)$payload['original_filename']));
                    $filePath = sanitizeLocalUploadPath($payload['file_path'] ?? '', ['letters']) ?? 'uploads/letters/dokumen.pdf';
                }

                // Subjek / Perihal surat: jika tidak diisi, otomatis diambil dari nama file
                $subject = trim($payload['subject'] ?? '');
                if (!$subject) {
                    $cleanName = pathinfo($originalFilename, PATHINFO_FILENAME);
                    $defaultLabel = $type === 'incoming' ? 'Surat Masuk' : ($type === 'outgoing' ? 'Surat Keluar' : 'Pemberkasan Lainnya');
                    $subject = $cleanName ? str_replace(['_', '-'], ' ', $cleanName) : $defaultLabel;
                }

                $stmt = $pdo->prepare('
                    INSERT INTO letters 
                    (organization_id, type, letter_number, subject, sender_or_recipient, letter_date, original_filename, file_path, notes, status, created_by) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "active", ?)
                ');
                $stmt->execute([$orgId, $type, $letterNumber, $subject, $senderOrRecipient, $letterDate, $originalFilename, $filePath, $notes, $admin['id']]);

                jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Surat berhasil diarsipkan']);
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? $input['id'] ?? 0);
                if (!$id) jsonError('ID surat diperlukan');
                // Ambil path file dulu agar file fisik ikut dihapus (hindari file orphan)
                $fStmt = $pdo->prepare('SELECT file_path FROM letters WHERE id = ? AND organization_id = ?');
                $fStmt->execute([$id, $orgId]);
                $letterFile = $fStmt->fetchColumn();
                $pdo->prepare('DELETE FROM letters WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                if ($letterFile && str_starts_with($letterFile, 'uploads/')) {
                    $absPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $letterFile);
                    if (is_file($absPath)) @unlink($absPath);
                }
                jsonResponse(['success' => true, 'message' => 'Surat berhasil dihapus']);
            }
            break;

        // ==========================================
        // 9. BUKU KAS & KEUANGAN (FINANCES)
        // ==========================================
        case 'admin-finances':
        case 'admin-finance-transaction':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kas');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $type = $_GET['type'] ?? 'all';
                $eventId = isset($_GET['event_id']) && (int)$_GET['event_id'] > 0 ? (int)$_GET['event_id'] : null;
                $where = ['f.organization_id = ?'];
                $params = [$orgId];

                if ($type === 'pemasukan' || $type === 'income') {
                    $where[] = 'f.transaction_type = "income"';
                } elseif ($type === 'pengeluaran' || $type === 'expense') {
                    $where[] = 'f.transaction_type = "expense"';
                }

                if ($eventId) {
                    $where[] = 'f.event_id = ?';
                    $params[] = $eventId;
                }

                $stmt = $pdo->prepare('
                    SELECT f.*, e.title as event_title, e.category_type as event_category 
                    FROM finances f 
                    LEFT JOIN events e ON e.id = f.event_id 
                    WHERE ' . implode(' AND ', $where) . ' 
                    ORDER BY f.transaction_date DESC, f.id DESC
                ');
                $stmt->execute($params);
                $transactions = $stmt->fetchAll();
                foreach ($transactions as &$txRow) {
                    $txRow['type'] = $txRow['transaction_type'];
                    $txRow['amount'] = (float)$txRow['amount'];
                }
                unset($txRow);

                // Hitung saldo HANYA dari transaksi yang sudah terverifikasi (status = "verified")
                $incWhere = ['organization_id = ?', 'transaction_type = "income"', 'status = "verified"'];
                $incParams = [$orgId];
                if ($eventId) {
                    $incWhere[] = 'event_id = ?';
                    $incParams[] = $eventId;
                }
                $incStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM finances WHERE ' . implode(' AND ', $incWhere));
                $incStmt->execute($incParams);
                $totalIncome = (float)$incStmt->fetchColumn();

                $expWhere = ['organization_id = ?', 'transaction_type = "expense"', 'status = "verified"'];
                $expParams = [$orgId];
                if ($eventId) {
                    $expWhere[] = 'event_id = ?';
                    $expParams[] = $eventId;
                }
                $expStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM finances WHERE ' . implode(' AND ', $expWhere));
                $expStmt->execute($expParams);
                $totalExpense = (float)$expStmt->fetchColumn();

                $pendStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) as total_amt, COUNT(*) as cnt FROM finances WHERE organization_id = ? AND status = "pending"');
                $pendStmt->execute([$orgId]);
                $pendRow = $pendStmt->fetch() ?: ['total_amt' => 0, 'cnt' => 0];

                $balance = $totalIncome - $totalExpense;

                jsonResponse([
                    'transactions' => $transactions,
                    'summary' => [
                        'totalIncome' => $totalIncome,
                        'totalExpense' => $totalExpense,
                        'balance' => $balance,
                        'pendingAmount' => (float)($pendRow['total_amt'] ?? 0),
                        'pendingCount' => (int)($pendRow['cnt'] ?? 0)
                    ]
                ]);
            } elseif ($method === 'POST') {
                $payload = !empty($_POST) ? $_POST : $input;
                $rawType = $payload['type'] ?? 'income';
                $type = ($rawType === 'pengeluaran' || $rawType === 'expense') ? 'expense' : 'income';
                $amount = (float)($payload['amount'] ?? 0);
                $description = trim($payload['description'] ?? '');
                $category = trim($payload['category'] ?? 'Operasional');
                $txDate = trim($payload['transaction_date'] ?? $payload['date'] ?? date('Y-m-d'));
                $proofPath = trim($payload['proof_path'] ?? '');
                $eventId = !empty($payload['event_id']) ? (int)$payload['event_id'] : null;

                if ($amount <= 0) jsonError('Nominal transaksi harus lebih dari 0');
                if (!$description) jsonError('Keterangan transaksi wajib diisi');

                if ($eventId) {
                    $evChk = $pdo->prepare('SELECT id FROM events WHERE id = ? AND organization_id = ?');
                    $evChk->execute([$eventId, $orgId]);
                    if (!$evChk->fetchColumn()) {
                        $eventId = null;
                    }
                }

                $proofFile = $_FILES['proof_file'] ?? $_FILES['file'] ?? $_FILES['proof'] ?? null;
                if (!empty($proofFile) && $proofFile['error'] === UPLOAD_ERR_OK) {
                    if ($proofFile['size'] > 5 * 1024 * 1024) jsonError('Ukuran file bukti maksimal 5MB');
                    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
                    $finfo = new finfo(FILEINFO_MIME_TYPE);
                    $mime = $finfo->file($proofFile['tmp_name']);
                    if (!isset($allowed[$mime])) {
                        jsonError('Format bukti tidak didukung (harus JPG/PNG/WebP/PDF)');
                    }
                    $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'payments';
                    if (!is_dir($targetDir)) {
                        mkdir($targetDir, 0755, true);
                    }
                    $ext = $allowed[$mime];
                    $fname = 'proof_tx_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
                    if (!move_uploaded_file($proofFile['tmp_name'], $targetDir . DIRECTORY_SEPARATOR . $fname)) {
                        jsonError('Gagal mengunggah bukti transaksi');
                    }
                    $proofPath = 'uploads/payments/' . $fname;
                }

                $stmt = $pdo->prepare('
                    INSERT INTO finances 
                    (organization_id, transaction_type, title, amount, description, category, transaction_date, proof_path, event_id, status, created_by) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "verified", ?)
                ');
                $stmt->execute([$orgId, $type, $description, $amount, $description, $category, $txDate, $proofPath ?: null, $eventId, $admin['id']]);

                jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Catatan kas berhasil disimpan', 'proof_path' => $proofPath]);
            } elseif ($method === 'PUT') {
                $id = (int)($input['id'] ?? $_GET['id'] ?? 0);
                if (!$id) jsonError('ID transaksi kas diperlukan');
                $chk = $pdo->prepare('SELECT * FROM finances WHERE id = ? AND organization_id = ?');
                $chk->execute([$id, $orgId]);
                $txRow = $chk->fetch();
                if (!$txRow) jsonError('Transaksi kas tidak ditemukan', 404);
                if (!empty($txRow['order_id']) || !empty($txRow['billing_payment_id'])) {
                    jsonError('Transaksi otomatis dari pembayaran tagihan/toko tidak dapat diubah secara manual agar saldo tetap sinkron');
                }
                $rawType = $input['type'] ?? $txRow['transaction_type'];
                $type = ($rawType === 'pengeluaran' || $rawType === 'expense') ? 'expense' : 'income';
                $amount = isset($input['amount']) ? (float)$input['amount'] : (float)$txRow['amount'];
                $description = trim($input['description'] ?? $txRow['description'] ?? $txRow['title']);
                $category = trim($input['category'] ?? $txRow['category'] ?? 'Operasional');
                $txDate = trim($input['transaction_date'] ?? $txRow['transaction_date']);
                if ($amount <= 0) jsonError('Nominal transaksi harus lebih dari 0');
                if (!$description) jsonError('Keterangan transaksi wajib diisi');

                $pdo->prepare('
                    UPDATE finances 
                    SET transaction_type = ?, title = ?, amount = ?, description = ?, category = ?, transaction_date = ?, updated_at = NOW()
                    WHERE id = ? AND organization_id = ?
                ')->execute([$type, $description, $amount, $description, $category, $txDate, $id, $orgId]);
                jsonResponse(['success' => true, 'message' => 'Transaksi kas berhasil diperbarui']);
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? $input['id'] ?? 0);
                if (!$id) jsonError('ID transaksi kas diperlukan');
                $chk = $pdo->prepare('SELECT status, order_id, billing_payment_id FROM finances WHERE id = ? AND organization_id = ?');
                $chk->execute([$id, $orgId]);
                $txRow = $chk->fetch();
                if (!$txRow) jsonError('Transaksi kas tidak ditemukan', 404);
                if ($txRow['status'] === 'verified' && (!empty($txRow['order_id']) || !empty($txRow['billing_payment_id']))) {
                    jsonError('Transaksi otomatis dari pembayaran terverifikasi tidak dapat dihapus langsung agar buku kas tetap sinkron dengan kwitansi.');
                }
                $pdo->prepare('DELETE FROM finances WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                jsonResponse(['success' => true, 'message' => 'Transaksi kas berhasil dihapus']);
            }
            break;

        case 'admin-quick-approve':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            $orgId = (int)$admin['organization_id'];

            $type = trim($input['type'] ?? '');
            $targetId = (int)($input['id'] ?? 0);

            if (!$type || !$targetId) jsonError('Tipe dan ID transaksi diperlukan');

            if ($type === 'billing') {
                requireAdminPermission($pdo, $admin, 'kas');
                // Konfirmasi bukti pembayaran iuran anggota
                $bpStmt = $pdo->prepare('
                    SELECT bp.*, bi.label as billing_label, bi.member_id, bi.amount, bi.organization_id,
                           p.full_name as member_name, p.phone as member_phone, bt.name as billing_type_name
                    FROM billing_payments bp
                    JOIN billing_items bi ON bi.id = bp.billing_item_id
                    JOIN members m ON m.id = bi.member_id
                    JOIN persons p ON p.id = m.person_id
                    LEFT JOIN billing_types bt ON bt.id = bi.billing_type_id
                    WHERE bp.id = ? AND bi.organization_id = ?
                ');
                $bpStmt->execute([$targetId, $orgId]);
                $pay = $bpStmt->fetch();
                if (!$pay) jsonError('Data pembayaran iuran tidak ditemukan');
                if ($pay['status'] !== 'menunggu_konfirmasi' && $pay['status'] !== 'menunggu') {
                    jsonError('Pembayaran iuran ini sudah diverifikasi sebelumnya');
                }

                $receiptNo = generateReceiptNo($orgId, $pdo);
                $amountPaid = (float)$pay['amount_paid'];

                $pdo->beginTransaction();
                try {
                    $lockPay = $pdo->prepare('SELECT status FROM billing_payments WHERE id = ? FOR UPDATE');
                    $lockPay->execute([$targetId]);
                    $currSt = $lockPay->fetchColumn();
                    if ($currSt !== 'menunggu_konfirmasi' && $currSt !== 'menunggu') {
                        $pdo->rollBack();
                        jsonError('Pembayaran iuran ini sudah diverifikasi sebelumnya');
                    }

                    // 1. Update billing_payments
                    $pdo->prepare('
                        UPDATE billing_payments 
                        SET status = "disetujui", receipt_no = ?, verified_by = ?, verified_at = NOW() 
                        WHERE id = ?
                    ')->execute([$receiptNo, $admin['id'], $targetId]);

                    // 2. Update billing_item status
                    $pdo->prepare('UPDATE billing_items SET status = "lunas", updated_at = NOW() WHERE id = ?')->execute([$pay['billing_item_id']]);

                    // 3. Sinkronkan ke Buku Kas finances (update baris pending yg sudah ada agar tidak duplikat!)
                    $catName = !empty($pay['billing_type_name']) ? $pay['billing_type_name'] : 'Iuran Anggota';
                    $txTitle = $catName . ': ' . $pay['billing_label'] . ' (' . ($pay['member_name'] ?: 'Anggota #' . $pay['member_id']) . ')';
                    $txDesc = 'Persetujuan cepat via Dashboard: ' . $pay['billing_label'] . " [Kwitansi: {$receiptNo}]";

                    $upFin = $pdo->prepare('
                        UPDATE finances
                        SET status = "verified", title = ?, description = ?, updated_at = NOW()
                        WHERE billing_payment_id = ? AND organization_id = ?
                    ');
                    $upFin->execute([$txTitle, $txDesc, $targetId, $orgId]);
                    if ($upFin->rowCount() === 0) {
                        $pdo->prepare('
                            INSERT INTO finances 
                            (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, billing_payment_id, status, created_by)
                            VALUES (?, "income", ?, ?, ?, CURDATE(), ?, ?, ?, "verified", ?)
                        ')->execute([$orgId, $txTitle, $catName, $amountPaid, $pay['proof_path'], $txDesc, $targetId, $admin['id']]);
                    }
                    $pdo->commit();
                } catch (Throwable $txErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $txErr;
                }

                // 4. Notifikasi
                $notifTitle = 'Pembayaran Disetujui: ' . $pay['billing_label'];
                $notifBody = 'Pembayaran iuran kas sebesar Rp ' . number_format($amountPaid, 0, ',', '.') . ' telah diverifikasi oleh pengurus (No. Kwitansi: ' . $receiptNo . ').';
                $pdo->prepare('
                    INSERT INTO notifications 
                    (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                    VALUES (?, "member", ?, ?, ?, "payment", "billing", ?, "#/anggota/kas", 0, NOW(), "admin", ?)
                ')->execute([$orgId, $pay['member_id'], $notifTitle, $notifBody, $pay['billing_item_id'], $admin['id']]);

                jsonResponse(['success' => true, 'message' => 'Pembayaran iuran disetujui, kwitansi ' . $receiptNo . ' terbit.', 'receipt_no' => $receiptNo]);

            } elseif ($type === 'order') {
                requireAdminPermission($pdo, $admin, 'produk');
                // Konfirmasi pembayaran pesanan toko
                $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE id = ? AND organization_id = ?');
                $ordStmt->execute([$targetId, $orgId]);
                $order = $ordStmt->fetch();
                if (!$order) jsonError('Data pesanan tidak ditemukan');
                if (!in_array($order['status'], ['menunggu', 'menunggu_verifikasi'], true)) {
                    jsonError('Pesanan ini sudah diproses sebelumnya (status: ' . $order['status'] . ')');
                }

                $receiptNo = generateReceiptNo($orgId, $pdo);

                $pdo->beginTransaction();
                try {
                    $lockOrd = $pdo->prepare('SELECT status FROM orders WHERE id = ? FOR UPDATE');
                    $lockOrd->execute([$targetId]);
                    if (!in_array($lockOrd->fetchColumn(), ['menunggu', 'menunggu_verifikasi'], true)) {
                        $pdo->rollBack();
                        jsonError('Pesanan ini sudah diproses sebelumnya');
                    }

                    // 1. Update orders
                    $pdo->prepare('
                        UPDATE orders 
                        SET status = "dibayar", receipt_no = ?, reject_reason = NULL, paid_at = NOW(), verified_by = ?, updated_at = NOW() 
                        WHERE id = ?
                    ')->execute([$receiptNo, $admin['id'], $targetId]);

                    // 2. Catat / update ke Buku Kas finances
                    $txTitle = 'Penjualan Toko #' . ($order['order_code'] ?: $order['id']) . ' - ' . $order['buyer_name'];
                    $txDesc = 'Persetujuan cepat via Dashboard [Kwitansi: ' . $receiptNo . ']';

                    $upFin = $pdo->prepare('UPDATE finances SET status = "verified", title = ?, description = ?, updated_at = NOW() WHERE order_id = ? AND organization_id = ?');
                    $upFin->execute([$txTitle, $txDesc, $targetId, $orgId]);

                    if ($upFin->rowCount() === 0) {
                        $pdo->prepare('
                            INSERT INTO finances 
                            (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, order_id, status, created_by)
                            VALUES (?, "income", ?, "Danus/Toko", ?, CURDATE(), ?, ?, ?, "verified", ?)
                        ')->execute([$orgId, $txTitle, $order['total'], $order['proof_path'], $txDesc, $targetId, $admin['id']]);
                    }
                    $pdo->commit();
                } catch (Throwable $txErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $txErr;
                }

                // 3. Notifikasi jika anggota
                if (!empty($order['member_id'])) {
                    $notifTitle = 'Pesanan Dikonfirmasi: #' . ($order['order_code'] ?: $order['id']);
                    $notifBody = 'Bukti pembayaran pesanan sebesar Rp ' . number_format((float)$order['total'], 0, ',', '.') . ' telah diverifikasi (No. Kwitansi: ' . $receiptNo . ').';
                    $pdo->prepare('
                        INSERT INTO notifications 
                        (organization_id, target_type, target_id, title, body, type, entity_type, entity_id, action_url, is_read, sent_at, created_by_type, created_by_id)
                        VALUES (?, "member", ?, ?, ?, "payment", "order", ?, "#/market", 0, NOW(), "admin", ?)
                    ')->execute([$orgId, $order['member_id'], $notifTitle, $notifBody, $targetId, $admin['id']]);
                }

                jsonResponse(['success' => true, 'message' => 'Pesanan toko dikonfirmasi lunas, kwitansi ' . $receiptNo . ' terbit.', 'receipt_no' => $receiptNo]);
            } else {
                jsonError('Tipe persetujuan tidak valid');
            }
            break;

        // ==========================================
        // 9B. STRUKTUR: DAFTAR JABATAN UNTUK FORM DROPDOWN
        // ==========================================
        case 'admin-structure-positions':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            $perms = getAdminPermissions($pdo, (int)$admin['id'], !empty($admin['is_super_admin']));
            if (!in_array('struktur', $perms, true) && !in_array('anggota', $perms, true)) {
                jsonError('Akses ditolak: Anda tidak memiliki izin untuk fitur struktur', 403);
            }
            $orgId = (int)$admin['organization_id'];

            // Ambil term aktif
            $termStmt = $pdo->prepare('SELECT id, name FROM organization_terms WHERE organization_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1');
            $termStmt->execute([$orgId]);
            $activeTerm = $termStmt->fetch();
            $activeTermId = (int)($activeTerm['id'] ?? 1);

            // Ambil semua posisi beserta grup/divisinya pada periode aktif
            // Deduplikasi berdasarkan (group_name, title) agar jabatan yang memiliki beberapa slot tidak tampil ganda di dropdown
            $posStmt = $pdo->prepare('
                SELECT p.id, p.title, p.sort_order,
                       sg.id as group_id, sg.name as group_name,
                       sg.sort_order as group_sort
                FROM positions p
                JOIN structure_groups sg ON sg.id = p.group_id
                WHERE sg.organization_id = ?
                  AND (sg.term_id = ? OR sg.term_id IS NULL)
                ORDER BY sg.sort_order ASC, p.sort_order ASC, p.id ASC
            ');
            $posStmt->execute([$orgId, $activeTermId]);
            $rawPositions = $posStmt->fetchAll();

            $seenPositions = [];
            $positions = [];
            foreach ($rawPositions as $pos) {
                $dedupKey = mb_strtolower(trim((string)($pos['group_name'] ?? ''))) . '|' . mb_strtolower(trim((string)($pos['title'] ?? '')));
                if (isset($seenPositions[$dedupKey])) {
                    continue;
                }
                $seenPositions[$dedupKey] = true;
                $positions[] = $pos;
            }

            jsonResponse([
                'success' => true,
                'activeTermId' => $activeTermId,
                'termName' => $activeTerm['name'] ?? 'Periode Aktif',
                'positions' => $positions
            ]);
            break;

        // ==========================================
        // 10. STRUKTUR ORGANISASI
        // ==========================================
        case 'admin-structure':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'struktur');
            $orgId = (int)$admin['organization_id'];
            $subaction = $_GET['sub'] ?? '';

            if ($method === 'GET') {
                $terms = $pdo->prepare('SELECT *, name as label FROM organization_terms WHERE organization_id = ? ORDER BY is_active DESC, id DESC');
                $terms->execute([$orgId]);
                $termList = $terms->fetchAll();

                $defaultTermId = 0;
                foreach ($termList as $t) {
                    if ((int)$t['is_active'] === 1) {
                        $defaultTermId = (int)$t['id'];
                        break;
                    }
                }
                if (!$defaultTermId && !empty($termList)) {
                    $defaultTermId = (int)$termList[0]['id'];
                }

                $reqTermId = isset($_GET['term_id']) && (int)$_GET['term_id'] > 0 ? (int)$_GET['term_id'] : 0;
                $activeTermId = $reqTermId > 0 ? $reqTermId : $defaultTermId;

                $unitsStmt = $pdo->prepare('
                    SELECT * FROM structure_groups 
                    WHERE organization_id = ? AND (term_id = ? OR term_id IS NULL) 
                    ORDER BY sort_order ASC, id ASC
                ');
                $unitsStmt->execute([$orgId, $activeTermId]);
                $units = $unitsStmt->fetchAll();

                $positionsStmt = $pdo->prepare('
                    SELECT p.*, p.title as name, g.name as unit_name,
                           pa.member_id, p2.full_name as member_name, p2.nim as member_nim, p2.photo_path as member_photo
                    FROM positions p
                    JOIN structure_groups g ON g.id = p.group_id
                    LEFT JOIN position_assignments pa ON pa.position_id = p.id AND pa.term_id = ? AND pa.is_active = 1
                    LEFT JOIN members m ON m.id = pa.member_id
                    LEFT JOIN persons p2 ON p2.id = COALESCE(pa.person_id, m.person_id)
                    WHERE p.organization_id = ?
                    ORDER BY p.sort_order ASC, p.id ASC
                ');
                $positionsStmt->execute([$activeTermId, $orgId]);
                $positions = $positionsStmt->fetchAll();

                $unitsWithPositions = [];
                foreach ($units as $u) {
                    $u['positions'] = array_values(array_filter($positions, fn($p) => (int)$p['group_id'] === (int)$u['id']));
                    $unitsWithPositions[] = $u;
                }

                $membersStmt = $pdo->prepare('
                    SELECT m.id, p.full_name as name, p.nim, p.faculty_name as faculty 
                    FROM members m 
                    JOIN persons p ON p.id = m.person_id 
                    WHERE m.organization_id = ? AND m.deleted_at IS NULL AND m.status = "active" 
                    ORDER BY p.full_name ASC
                ');
                $membersStmt->execute([$orgId]);

                jsonResponse([
                    'terms' => $termList,
                    'activeTermId' => $activeTermId,
                    'units' => $unitsWithPositions,
                    'availableMembers' => $membersStmt->fetchAll()
                ]);
            } elseif ($method === 'POST') {
                if ($subaction === 'add-unit') {
                    $name = trim($input['name'] ?? '');
                    $termId = (int)($input['term_id'] ?? 1);
                    if (!$name) jsonError('Nama divisi/unit wajib diisi');
                    $sortStmt = $pdo->prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 FROM structure_groups WHERE organization_id = ?');
                    $sortStmt->execute([$orgId]);
                    $nextSort = (int)$sortStmt->fetchColumn();
                    $stmt = $pdo->prepare('INSERT INTO structure_groups (organization_id, term_id, name, sort_order) VALUES (?, ?, ?, ?)');
                    $stmt->execute([$orgId, $termId, $name, $nextSort]);
                    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Divisi baru berhasil ditambahkan']);
                } elseif ($subaction === 'add-position') {
                    $unitId = (int)($input['unit_id'] ?? 0);
                    $name = trim($input['name'] ?? '');
                    if (!$unitId || !$name) jsonError('Unit dan nama jabatan wajib diisi');
                    $stmt = $pdo->prepare('INSERT INTO positions (organization_id, group_id, title, level, sort_order) VALUES (?, ?, ?, 3, 0)');
                    $stmt->execute([$orgId, $unitId, $name]);
                    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Jabatan berhasil ditambahkan']);
                } elseif ($subaction === 'add-term') {
                    $label = trim($input['label'] ?? $input['name'] ?? '');
                    if (!$label) jsonError('Nama periode wajib diisi');
                    $slug = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $label));
                    $stmt = $pdo->prepare('INSERT INTO organization_terms (organization_id, name, slug, is_active) VALUES (?, ?, ?, 0)');
                    $stmt->execute([$orgId, $label, $slug]);
                    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Periode baru berhasil dibuat']);
                } elseif ($subaction === 'assign-member') {
                    $positionId = (int)($input['position_id'] ?? 0);
                    $memberId = (int)($input['member_id'] ?? 0);
                    $termId = (int)($input['term_id'] ?? 1);

                    if (!$positionId || !$memberId) jsonError('Jabatan dan anggota wajib dipilih');

                    $pdo->prepare('UPDATE position_assignments SET is_active = 0 WHERE position_id = ? AND term_id = ?')->execute([$positionId, $termId]);

                    $posStmt = $pdo->prepare('SELECT title FROM positions WHERE id = ?');
                    $posStmt->execute([$positionId]);
                    $posTitle = $posStmt->fetchColumn() ?: 'Pengurus';

                    $memStmt = $pdo->prepare('SELECT person_id FROM members WHERE id = ?');
                    $memStmt->execute([$memberId]);
                    $personId = $memStmt->fetchColumn();

                    $stmt = $pdo->prepare('
                        INSERT INTO position_assignments (organization_id, member_id, person_id, term_id, position_id, position_label, is_active, is_public) 
                        VALUES (?, ?, ?, ?, ?, ?, 1, 1)
                    ');
                    $stmt->execute([$orgId, $memberId, $personId ?: null, $termId, $positionId, $posTitle]);

                    jsonResponse(['success' => true, 'message' => 'Penugasan anggota berhasil disimpan']);
                }
            } elseif ($method === 'DELETE') {
                $target = $_GET['target'] ?? '';
                $id = (int)($_GET['id'] ?? 0);
                if (!$id) jsonError('ID diperlukan');

                if ($target === 'unit') {
                    $pdo->prepare('DELETE FROM structure_groups WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                    jsonResponse(['success' => true, 'message' => 'Divisi berhasil dihapus']);
                } elseif ($target === 'position') {
                    $pdo->prepare('DELETE FROM positions WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                    jsonResponse(['success' => true, 'message' => 'Jabatan berhasil dihapus']);
                } elseif ($target === 'assignment') {
                    $pdo->prepare('DELETE FROM position_assignments WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                    jsonResponse(['success' => true, 'message' => 'Penugasan dicabut']);
                }
            }
            break;

        // ==========================================
        // 11. EVENT ATTENDANCE
        // ==========================================
        case 'admin-event-attendance':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];

            $eventId = (int)($_GET['event_id'] ?? $input['event_id'] ?? 0);
            if (!$eventId) jsonError('ID kegiatan diperlukan');

            $evStmt = $pdo->prepare('SELECT * FROM events WHERE id = ? AND organization_id = ?');
            $evStmt->execute([$eventId, $orgId]);
            $evData = $evStmt->fetch();
            if (!$evData) jsonError('Kegiatan tidak ditemukan', 404);

            $categoryType = $evData['category_type'] ?? 'kegiatan';

            if ($method === 'GET') {
                if ($categoryType === 'proker') {
                    // Program Kerja: Role berdasarkan kepanitiaan proker terkait
                    $stmt = $pdo->prepare('
                        SELECT m.id as member_id, m.member_number, p.full_name as name, p.nim, p.faculty_name as faculty,
                               eal.id as log_id, eal.status as attendance_status, eal.method as attendance_method, eal.recorded_at as scanned_at,
                               eal.recorded_role, eal.recorded_division,
                               cm.role_label as committee_role, cd.name as committee_division,
                               COALESCE(eal.recorded_role, cm.role_label, "Peserta") as display_role,
                               COALESCE(eal.recorded_division, cd.name, "-") as display_division
                        FROM members m
                        JOIN persons p ON p.id = m.person_id
                        LEFT JOIN event_attendance_logs eal ON eal.member_id = m.id AND eal.event_id = ?
                        LEFT JOIN event_committees ec ON ec.event_id = ? AND ec.organization_id = ?
                        LEFT JOIN committee_members cm ON cm.committee_id = ec.id AND cm.member_id = m.id
                        LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                        WHERE m.organization_id = ? AND m.deleted_at IS NULL AND m.status = "active"
                        ORDER BY CASE WHEN cm.role_label IS NOT NULL THEN 0 ELSE 1 END, p.full_name ASC
                    ');
                    $stmt->execute([$eventId, $eventId, $orgId, $orgId]);
                } else {
                    // Kegiatan Biasa: Role berdasarkan struktur organisasi resmi
                    $stmt = $pdo->prepare('
                        SELECT m.id as member_id, m.member_number, p.full_name as name, p.nim, p.faculty_name as faculty,
                               eal.id as log_id, eal.status as attendance_status, eal.method as attendance_method, eal.recorded_at as scanned_at,
                               eal.recorded_role, eal.recorded_division,
                               COALESCE(pa.position_label, pos.title) as org_position, sg.name as org_division,
                               COALESCE(eal.recorded_role, pa.position_label, pos.title, "Anggota") as display_role,
                               COALESCE(eal.recorded_division, sg.name, "-") as display_division
                        FROM members m
                        JOIN persons p ON p.id = m.person_id
                        LEFT JOIN event_attendance_logs eal ON eal.member_id = m.id AND eal.event_id = ?
                        LEFT JOIN position_assignments pa ON pa.member_id = m.id AND pa.is_active = 1
                        LEFT JOIN positions pos ON pos.id = pa.position_id
                        LEFT JOIN structure_groups sg ON sg.id = pos.group_id
                        WHERE m.organization_id = ? AND m.deleted_at IS NULL AND m.status = "active"
                        ORDER BY CASE WHEN pos.title IS NOT NULL THEN 0 ELSE 1 END, p.full_name ASC
                    ');
                    $stmt->execute([$eventId, $orgId]);
                }
                $attendees = $stmt->fetchAll();

                // Ambil juga pendaftar tiket event (member maupun peserta eksternal)
                $tpStmt = $pdo->prepare('
                    SELECT ep.id as participant_id, ep.registration_code, ep.member_id, ep.status as reg_status,
                           ep.payment_status, ep.payment_method, ep.amount, ep.checked_in_at, ep.registered_at,
                           COALESCE(p.full_name, ep.external_name) as name,
                           COALESCE(p.nim, ep.external_nim, ep.registration_code) as nim,
                           COALESCE(p.faculty_name, ep.external_prodi, "-") as faculty,
                           COALESCE(p.phone, ep.external_phone, "-") as phone,
                           eal.status as attendance_status, eal.method as attendance_method, eal.recorded_at as scanned_at
                    FROM event_participants ep
                    LEFT JOIN members m ON m.id = ep.member_id
                    LEFT JOIN persons p ON p.id = m.person_id
                    LEFT JOIN event_attendance_logs eal ON (eal.participant_id = ep.id AND eal.event_id = ?)
                    WHERE ep.event_id = ? AND ep.organization_id = ?
                    ORDER BY ep.checked_in_at DESC, ep.registered_at DESC
                ');
                $tpStmt->execute([$eventId, $eventId, $orgId]);
                $ticketParticipants = $tpStmt->fetchAll();

                $presentCount = 0;
                $allMemberIds = [];
                $presentMemberIds = [];
                foreach ($attendees as $a) {
                    $allMemberIds[(int)$a['member_id']] = true;
                    if (($a['attendance_status'] ?? '') === 'hadir') {
                        $presentCount++;
                        $presentMemberIds[(int)$a['member_id']] = true;
                    }
                }
                $ticketCheckedIn = 0;
                $ticketActive = 0;
                $ticketCheckedInUnique = 0;
                $ticketActiveUnique = 0;
                foreach ($ticketParticipants as $tp) {
                    $isActive = ($tp['payment_status'] === 'lunas' || ($tp['payment_status'] === 'gratis' && $tp['reg_status'] === 'disetujui'));
                    $isPresent = !empty($tp['checked_in_at']) || ($tp['attendance_status'] ?? '') === 'hadir';
                    if ($isActive) $ticketActive++;
                    if ($isPresent) $ticketCheckedIn++;

                    // Hitung unik: peserta tiket yang sekaligus anggota sudah terhitung di daftar anggota
                    $tpMemberId = !empty($tp['member_id']) ? (int)$tp['member_id'] : 0;
                    $isMember = $tpMemberId > 0 && isset($allMemberIds[$tpMemberId]);
                    if ($isActive && !$isMember) $ticketActiveUnique++;
                    if ($isPresent && !($isMember && isset($presentMemberIds[$tpMemberId]))) $ticketCheckedInUnique++;
                }

                jsonResponse([
                    'event' => $evData,
                    'attendees' => $attendees,
                    'ticket_participants' => $ticketParticipants,
                    'stats' => [
                        'totalMembers' => count($attendees),
                        'presentCount' => $presentCount,
                        'totalTickets' => count($ticketParticipants),
                        'activeTickets' => $ticketActive,
                        'ticketCheckedIn' => $ticketCheckedIn,
                        'combinedPresent' => $presentCount + $ticketCheckedInUnique,
                        'combinedTotal' => count($attendees) + $ticketActiveUnique
                    ]
                ]);
            } elseif ($method === 'POST') {
                $memberIdent = trim((string)($input['member_id'] ?? ''));
                $status = trim($input['status'] ?? 'hadir');
                $attendMethod = trim($input['method'] ?? 'qr');
                if (!in_array($attendMethod, ['qr', 'manual', 'face', 'nfc'], true)) $attendMethod = 'qr';

                // Check-in manual/admin langsung via participant_id (tanpa qr_token)
                $manualEpId = (int)($input['participant_id'] ?? 0);
                if ($manualEpId > 0) {
                    $epStmt = $pdo->prepare('
                        SELECT ep.*, COALESCE(p.full_name, ep.external_name) as participant_name,
                               COALESCE(p.nim, ep.external_nim) as participant_nim
                        FROM event_participants ep
                        LEFT JOIN members m ON m.id = ep.member_id
                        LEFT JOIN persons p ON p.id = m.person_id
                        WHERE ep.id = ? AND ep.event_id = ? AND ep.organization_id = ?
                        LIMIT 1
                    ');
                    $epStmt->execute([$manualEpId, $eventId, $orgId]);
                    $ep = $epStmt->fetch();
                    if (!$ep) jsonError('Data pendaftar tidak ditemukan', 404);

                    if ($ep['status'] === 'ditolak' || in_array($ep['payment_status'], ['ditolak', 'dibatalkan'], true)) {
                        jsonError('Tiket ditolak atau dibatalkan.', 403);
                    }
                    if ($ep['payment_status'] === 'menunggu') {
                        jsonError('Tiket belum dibayar (Menunggu Pembayaran ' . strtoupper($ep['payment_method']) . ').', 402);
                    }
                    if ($ep['payment_status'] === 'menunggu_verifikasi') {
                        jsonError('Pembayaran tiket sedang menunggu verifikasi panitia.', 402);
                    }
                    if ($ep['payment_status'] === 'gratis' && $ep['status'] !== 'disetujui') {
                        jsonError('Pendaftaran gratis ini masih menunggu persetujuan panitia.', 403);
                    }

                    $epId = (int)$ep['id'];
                    $memberDbId = !empty($ep['member_id']) ? (int)$ep['member_id'] : null;
                    $personName = $ep['participant_name'] ?: $ep['registration_code'];
                    $identifier = $ep['registration_code'];
                    $recordedRole = 'Peserta Tiket';
                    $recordedDiv = $ep['payment_status'] === 'lunas' ? 'Berbayar (Lunas)' : 'Gratis';

                    if ($status === 'hadir') {
                        $pdo->prepare('UPDATE event_participants SET checked_in_at = COALESCE(checked_in_at, NOW()), checked_in_by = ? WHERE id = ?')
                            ->execute([$admin['id'], $epId]);
                    } else {
                        $pdo->prepare('UPDATE event_participants SET checked_in_at = NULL WHERE id = ?')->execute([$epId]);
                    }

                    $chkLog = $pdo->prepare('SELECT id FROM event_attendance_logs WHERE event_id = ? AND participant_id = ?');
                    $chkLog->execute([$eventId, $epId]);
                    $existingLogId = $chkLog->fetchColumn();

                    if ($existingLogId) {
                        $pdo->prepare('
                            UPDATE event_attendance_logs
                            SET status = ?, method = ?, recorded_at = NOW(), scanned_by = ?,
                                event_title_snapshot = ?, event_date_snapshot = ?,
                                person_name = ?, identifier = ?, recorded_role = ?, recorded_division = ?
                            WHERE id = ?
                        ')->execute([
                            $status, $attendMethod, $admin['id'], $evData['title'], $evData['event_date'],
                            $personName, $identifier, $recordedRole, $recordedDiv, $existingLogId
                        ]);
                    } else {
                        $pdo->prepare('
                            INSERT INTO event_attendance_logs
                            (organization_id, event_id, member_id, participant_id, status, method, scanned_by,
                             event_title_snapshot, event_date_snapshot, person_name, identifier, recorded_role, recorded_division)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ')->execute([
                            $orgId, $eventId, $memberDbId, $epId, $status, $attendMethod, $admin['id'],
                            $evData['title'], $evData['event_date'], $personName, $identifier, $recordedRole, $recordedDiv
                        ]);
                    }

                    if ($memberDbId) {
                        notifyMember(
                            $pdo, $orgId, $memberDbId,
                            'Check-In Tiket Berhasil: ' . $evData['title'],
                            'Kehadiran Anda dengan tiket ' . $ep['registration_code'] . ' berhasil dicatat.',
                            'success', 'event', $eventId, '#/kegiatan/tiket/' . $ep['registration_code'], 'admin', (int)$admin['id']
                        );
                    }

                    jsonResponse([
                        'success' => true,
                        'ticket_checkin' => true,
                        'participant_name' => $personName,
                        'registration_code' => $ep['registration_code'],
                        'payment_status' => $ep['payment_status'],
                        'recorded_role' => $recordedRole,
                        'recorded_division' => $recordedDiv,
                        'message' => 'Check-in Tiket Berhasil: ' . $personName
                    ]);
                }

                if (strpos($memberIdent, '%3A') !== false || strpos($memberIdent, '%3a') !== false) {
                    $memberIdent = urldecode($memberIdent);
                }

                // Cek format QR Tiket Event: ORMAWA2.0:TICKET:{event_id}:{registration_code}:{qr_token}
                if (preg_match('/^ORMAWA2\.0:TICKET:(\d+):([^:]+):([a-f0-9]+)$/i', $memberIdent, $tMatches)) {
                    $qrEventId = (int)$tMatches[1];
                    $regCode = trim($tMatches[2]);
                    $qrToken = trim($tMatches[3]);

                    if ($qrEventId !== $eventId) {
                        jsonError('Tiket ini bukan untuk kegiatan "' . $evData['title'] . '"', 400);
                    }

                    $epStmt = $pdo->prepare('
                        SELECT ep.*, COALESCE(p.full_name, ep.external_name) as participant_name,
                               COALESCE(p.nim, ep.external_nim) as participant_nim
                        FROM event_participants ep
                        LEFT JOIN members m ON m.id = ep.member_id
                        LEFT JOIN persons p ON p.id = m.person_id
                        WHERE ep.event_id = ? AND ep.registration_code = ? AND ep.qr_token = ? AND ep.organization_id = ?
                        LIMIT 1
                    ');
                    $epStmt->execute([$eventId, $regCode, $qrToken, $orgId]);
                    $ep = $epStmt->fetch();
                    if (!$ep) {
                        jsonError('QR Tiket tidak valid atau tidak terdaftar.', 404);
                    }

                    if ($ep['status'] === 'ditolak' || in_array($ep['payment_status'], ['ditolak', 'dibatalkan'], true)) {
                        jsonError('Tiket ditolak atau dibatalkan.', 403);
                    }
                    if ($ep['payment_status'] === 'menunggu') {
                        jsonError('Tiket belum dibayar (Menunggu Pembayaran ' . strtoupper($ep['payment_method']) . ').', 402);
                    }
                    if ($ep['payment_status'] === 'menunggu_verifikasi') {
                        jsonError('Pembayaran tiket sedang menunggu verifikasi panitia.', 402);
                    }
                    if ($ep['payment_status'] === 'gratis' && $ep['status'] !== 'disetujui') {
                        jsonError('Pendaftaran gratis ini masih menunggu persetujuan panitia.', 403);
                    }
                    if (!empty($ep['checked_in_at'])) {
                        jsonError('Tiket sudah pernah digunakan untuk check-in pada ' . date('H:i', strtotime($ep['checked_in_at'])) . ' WIB.', 409);
                    }

                    $epId = (int)$ep['id'];
                    $memberDbId = !empty($ep['member_id']) ? (int)$ep['member_id'] : null;
                    $personName = $ep['participant_name'] ?: $regCode;
                    $identifier = $regCode;
                    $recordedRole = 'Peserta Tiket';
                    $recordedDiv = $ep['payment_status'] === 'lunas' ? 'Berbayar (Lunas)' : 'Gratis';

                    $pdo->prepare('UPDATE event_participants SET checked_in_at = NOW(), checked_in_by = ? WHERE id = ?')
                        ->execute([$admin['id'], $epId]);

                    $chkLog = $pdo->prepare('SELECT id FROM event_attendance_logs WHERE event_id = ? AND participant_id = ?');
                    $chkLog->execute([$eventId, $epId]);
                    $existingLogId = $chkLog->fetchColumn();

                    if ($existingLogId) {
                        $pdo->prepare('
                            UPDATE event_attendance_logs
                            SET status = ?, method = "qr", recorded_at = NOW(), scanned_by = ?,
                                event_title_snapshot = ?, event_date_snapshot = ?,
                                person_name = ?, identifier = ?, recorded_role = ?, recorded_division = ?
                            WHERE id = ?
                        ')->execute([
                            $status, $admin['id'], $evData['title'], $evData['event_date'],
                            $personName, $identifier, $recordedRole, $recordedDiv, $existingLogId
                        ]);
                    } else {
                        $pdo->prepare('
                            INSERT INTO event_attendance_logs
                            (organization_id, event_id, member_id, participant_id, status, method, scanned_by,
                             event_title_snapshot, event_date_snapshot, person_name, identifier, recorded_role, recorded_division)
                            VALUES (?, ?, ?, ?, ?, "qr", ?, ?, ?, ?, ?, ?, ?)
                        ')->execute([
                            $orgId, $eventId, $memberDbId, $epId, $status, $admin['id'],
                            $evData['title'], $evData['event_date'], $personName, $identifier, $recordedRole, $recordedDiv
                        ]);
                    }

                    if ($memberDbId) {
                        notifyMember(
                            $pdo, $orgId, $memberDbId,
                            'Check-In Tiket Berhasil: ' . $evData['title'],
                            'Kehadiran Anda dengan tiket ' . $regCode . ' berhasil dicatat.',
                            'success', 'event', $eventId, '#/kegiatan/tiket/' . $regCode, 'admin', (int)$admin['id']
                        );
                    }

                    jsonResponse([
                        'success' => true,
                        'ticket_checkin' => true,
                        'participant_name' => $personName,
                        'registration_code' => $regCode,
                        'payment_status' => $ep['payment_status'],
                        'recorded_role' => $recordedRole,
                        'recorded_division' => $recordedDiv,
                        'message' => 'Check-in Tiket Berhasil: ' . $personName
                    ]);
                }

                // Dukung parsing QR: ORMAWA2.0:ABSEN:{id}:{timestamp}
                if (preg_match('/^ORMAWA2\.0:ABSEN:([^:]+)/i', $memberIdent, $qrMatches)) {
                    $memberIdent = trim($qrMatches[1]);
                }

                if (!$memberIdent) jsonError('ID anggota diperlukan');

                // Untuk face scan, cari hanya berdasarkan ID untuk menghindari ambiguitas
                if ($attendMethod === 'face') {
                    $mStmt = $pdo->prepare('
                        SELECT m.id, p.full_name, p.nim, m.member_number
                        FROM members m
                        JOIN persons p ON p.id = m.person_id
                        WHERE m.id = ? AND m.organization_id = ? AND m.deleted_at IS NULL
                    ');
                    $mStmt->execute([$memberIdent, $orgId]);
                } elseif ($attendMethod === 'nfc') {
                    // Pencarian presensi khusus kartu NFC / RFID (dukung format UID dengan : atau tanpa pemisah)
                    $mStmt = $pdo->prepare('
                        SELECT m.id, p.full_name, p.nim, m.member_number
                        FROM members m
                        JOIN persons p ON p.id = m.person_id
                        WHERE (
                            m.rfid_tag = ? OR 
                            REPLACE(REPLACE(REPLACE(m.rfid_tag, ":", ""), "-", ""), " ", "") = REPLACE(REPLACE(REPLACE(?, ":", ""), "-", ""), " ", "")
                        )
                        AND m.organization_id = ? AND m.deleted_at IS NULL
                    ');
                    $mStmt->execute([$memberIdent, $memberIdent, $orgId]);
                } else {
                    // QR dan manual: dukung pencarian multi-kolom (ID, member_number, NIM, atau kartu RFID)
                    $mStmt = $pdo->prepare('
                        SELECT m.id, p.full_name, p.nim, m.member_number
                        FROM members m
                        JOIN persons p ON p.id = m.person_id
                        WHERE (m.id = ? OR m.member_number = ? OR p.nim = ? OR m.rfid_tag = ?)
                          AND m.organization_id = ? AND m.deleted_at IS NULL
                    ');
                    $mStmt->execute([$memberIdent, $memberIdent, $memberIdent, $memberIdent, $orgId]);
                }
                $mRow = $mStmt->fetch();
                if (!$mRow) {
                    if ($attendMethod === 'nfc') {
                        jsonError('Kartu RFID/NFC belum terdaftar. Daftarkan kartu pada Biodata Anggota terlebih dahulu.', 404);
                    }
                    jsonError('Anggota tidak ditemukan');
                }

                $memberDbId = (int)$mRow['id'];
                $personName = $mRow['full_name'];
                $identifier = $mRow['nim'] ?: ('M-' . $memberDbId);

                // Fallback: anggota ini mungkin juga terdaftar sebagai pendaftar tiket event.
                // Jika tiket aktif & belum check-in, tandai checked_in dan tautkan participant_id ke log absensi.
                $participantDbId = null;
                $epCheck = $pdo->prepare('
                    SELECT id, checked_in_at, status, payment_status
                    FROM event_participants
                    WHERE event_id = ? AND member_id = ? AND organization_id = ?
                      AND status != "ditolak" AND payment_status NOT IN ("ditolak","dibatalkan")
                    ORDER BY id DESC LIMIT 1
                ');
                $epCheck->execute([$eventId, $memberDbId, $orgId]);
                $epRow = $epCheck->fetch();
                $ticketActive = $epRow && (
                    $epRow['payment_status'] === 'lunas' ||
                    ($epRow['payment_status'] === 'gratis' && $epRow['status'] === 'disetujui')
                );
                if ($epRow && $ticketActive) {
                    $participantDbId = (int)$epRow['id'];
                    if (empty($epRow['checked_in_at']) && $status === 'hadir') {
                        $pdo->prepare('UPDATE event_participants SET checked_in_at = NOW(), checked_in_by = ? WHERE id = ?')
                            ->execute([$admin['id'], $participantDbId]);
                    }
                }

                $eventTitle = $evData['title'];
                $eventDate = $evData['event_date'];

                $recordedRole = null;
                $recordedDiv = null;

                // Prioritas 1: Ambil jabatan kepanitiaan dari event proker terkait
                $cStmt = $pdo->prepare('
                    SELECT cm.role_label, cd.name as division_name
                    FROM committee_members cm
                    JOIN event_committees ec ON ec.id = cm.committee_id
                    LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                    WHERE ec.event_id = ? AND cm.member_id = ?
                    LIMIT 1
                ');
                $cStmt->execute([$eventId, $memberDbId]);
                $cRow = $cStmt->fetch();
                if ($cRow) {
                    $recordedRole = $cRow['role_label'];
                    $recordedDiv = $cRow['division_name'] ?: '-';
                }

                // Prioritas 2: Jika tidak ada di kepanitiaan khusus, ambil jabatan organisasi resmi
                if (!$recordedRole) {
                    $posStmt = $pdo->prepare('
                        SELECT COALESCE(pa.position_label, pos.title) as title, sg.name as division_name
                        FROM position_assignments pa
                        JOIN positions pos ON pos.id = pa.position_id
                        LEFT JOIN structure_groups sg ON sg.id = pos.group_id
                        WHERE (pa.member_id = ? OR pa.person_id = (SELECT person_id FROM members WHERE id = ?)) 
                          AND pa.is_active = 1
                        ORDER BY pa.id DESC LIMIT 1
                    ');
                    $posStmt->execute([$memberDbId, $memberDbId]);
                    $pRow = $posStmt->fetch();
                    if ($pRow && !empty($pRow['title'])) {
                        $recordedRole = $pRow['title'];
                        $recordedDiv = $pRow['division_name'] ?: '-';
                    } else {
                        $recordedRole = ($categoryType === 'program_kerja' || $categoryType === 'proker') ? 'Peserta' : 'Anggota';
                        $recordedDiv = '-';
                    }
                }

                $check = $pdo->prepare('SELECT id FROM event_attendance_logs WHERE event_id = ? AND member_id = ?');
                $check->execute([$eventId, $memberDbId]);
                $existingId = $check->fetchColumn();

                $attendMethod = trim($input['method'] ?? 'qr');
                if (!in_array($attendMethod, ['qr', 'manual', 'face', 'nfc'], true)) $attendMethod = 'qr';

                if ($existingId) {
                    $pdo->prepare('
                        UPDATE event_attendance_logs 
                        SET status = ?, method = ?, recorded_at = NOW(), scanned_by = ?,
                            event_title_snapshot = ?, event_date_snapshot = ?,
                            person_name = ?, identifier = ?,
                            recorded_role = ?, recorded_division = ?,
                            participant_id = COALESCE(?, participant_id)
                        WHERE id = ?
                    ')->execute([
                        $status, $attendMethod, $admin['id'],
                        $eventTitle, $eventDate,
                        $personName, $identifier,
                        $recordedRole, $recordedDiv,
                        $participantDbId,
                        $existingId
                    ]);
                } else {
                    $pdo->prepare('
                        INSERT INTO event_attendance_logs 
                        (organization_id, event_id, member_id, participant_id, status, method, scanned_by,
                         event_title_snapshot, event_date_snapshot, person_name, identifier,
                         recorded_role, recorded_division) 
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ')->execute([
                        $orgId, $eventId, $memberDbId, $participantDbId, $status, $attendMethod, $admin['id'],
                        $eventTitle, $eventDate, $personName, $identifier,
                        $recordedRole, $recordedDiv
                    ]);
                }

                notifyMember(
                    $pdo,
                    $orgId,
                    (int)$memberDbId,
                    'Presensi Dicatat: ' . $eventTitle,
                    'Kehadiran Anda pada kegiatan "' . $eventTitle . '" dicatat dengan status: ' . strtoupper($status) . ' (Peran: ' . $recordedRole . ').',
                    $status === 'hadir' ? 'success' : 'info',
                    'event',
                    $eventId,
                    '#/anggota/rekam-jejak',
                    'admin',
                    (int)$admin['id']
                );

                jsonResponse([
                    'success' => true,
                    'message' => 'Status kehadiran dicatat: ' . $status,
                    'recorded_role' => $recordedRole,
                    'recorded_division' => $recordedDiv
                ]);
            }
            break;

        // ==========================================
        // 12. ARTIKEL
        // ==========================================
        case 'admin-articles':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'artikel');
            $orgId = (int)$admin['organization_id'];

            // Simpan gambar sampul: menerima path uploads/... atau data URL base64
            $saveArticleImage = function (?string $imagePath) use ($orgId): ?string {
                $imagePath = trim((string)$imagePath);
                if ($imagePath === '') return null;

                // Path server yang sudah ada -> pakai langsung jika lolos whitelist uploads/
                if (strpos($imagePath, 'uploads/') === 0) {
                    return sanitizeLocalUploadPath($imagePath, ['articles']);
                }

                // Data URL base64 -> decode & simpan ke uploads/articles
                if (preg_match('/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/', $imagePath, $m)) {
                    $binary = base64_decode($m[2], true);
                    if ($binary === false || strlen($binary) > 8 * 1024 * 1024) return null;

                    $targetDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'articles';
                    if (!is_dir($targetDir)) {
                        mkdir($targetDir, 0755, true);
                    }
                    $ext = $m[1] === 'jpeg' ? 'jpg' : $m[1];
                    $safeName = 'article_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
                    if (file_put_contents($targetDir . DIRECTORY_SEPARATOR . $safeName, $binary) === false) {
                        return null;
                    }
                    return 'uploads/articles/' . $safeName;
                }

                return null;
            };

            if ($method === 'GET') {
                $stmt = $pdo->prepare('SELECT * FROM articles WHERE organization_id = ? ORDER BY created_at DESC');
                $stmt->execute([$orgId]);
                $rows = $stmt->fetchAll();
                foreach ($rows as &$row) {
                    $imgs = json_decode($row['images'] ?? '[]', true);
                    if (!is_array($imgs)) $imgs = [];
                    $row['content'] = $row['caption'] ?? '';
                    $row['tag'] = $row['tags'] ?? '';
                    $row['image_path'] = $imgs[0] ?? '';
                }
                unset($row);
                jsonResponse(['success' => true, 'articles' => $rows]);
            } elseif ($method === 'POST') {
                $title = trim($input['title'] ?? '');
                $content = trim($input['content'] ?? '');
                $tag = trim($input['tag'] ?? 'Berita');
                $status = trim($input['status'] ?? 'draft');
                if (!$title) jsonError('Judul wajib diisi');
                $slug = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $title), '-')) . '-' . time();

                $imagePath = $saveArticleImage($input['image_path'] ?? '');
                $imagesJson = $imagePath ? json_encode([$imagePath]) : null;

                $stmt = $pdo->prepare('INSERT INTO articles (organization_id, title, slug, caption, images, tags, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
                $stmt->execute([$orgId, $title, $slug, $content, $imagesJson, $tag, $status, $admin['id']]);
                jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()]);
            } elseif ($method === 'PUT') {
                $id = (int)($input['id'] ?? 0);
                if (!$id) jsonError('ID artikel diperlukan');

                $title = trim($input['title'] ?? '');
                $content = trim($input['content'] ?? '');
                $tag = trim($input['tag'] ?? 'Berita');
                $status = trim($input['status'] ?? 'draft');
                if (!$title) jsonError('Judul wajib diisi');

                // Ambil data lama untuk mempertahankan gambar jika tidak diubah
                $oldStmt = $pdo->prepare('SELECT images FROM articles WHERE id = ? AND organization_id = ?');
                $oldStmt->execute([$id, $orgId]);
                $old = $oldStmt->fetch();
                if (!$old) jsonError('Artikel tidak ditemukan', 404);

                $existingImgs = json_decode($old['images'] ?? '[]', true);
                if (!is_array($existingImgs)) $existingImgs = [];

                $imageInput = trim((string)($input['image_path'] ?? ''));
                if ($imageInput === '') {
                    // Gambar dihapus oleh user
                    $imagesJson = json_encode([]);
                } elseif (strpos($imageInput, 'data:image') === 0) {
                    $newPath = $saveArticleImage($imageInput);
                    $imagesJson = $newPath ? json_encode([$newPath]) : $old['images'];
                } else {
                    // Path server (sudah ada atau path lama) -> pertahankan jika valid
                    $safeImg = sanitizeLocalUploadPath($imageInput, ['articles']);
                    $imagesJson = $safeImg ? json_encode([$safeImg]) : $old['images'];
                }

                $stmt = $pdo->prepare('UPDATE articles SET title = ?, caption = ?, images = ?, tags = ?, status = ? WHERE id = ? AND organization_id = ?');
                $stmt->execute([$title, $content, $imagesJson, $tag, $status, $id, $orgId]);
                jsonResponse(['success' => true, 'id' => $id, 'message' => 'Artikel berhasil diperbarui']);
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? 0);
                $pdo->prepare('DELETE FROM articles WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                jsonResponse(['success' => true]);
            }
            break;

        // ==========================================
        // 13. GALERI
        // ==========================================
        case 'admin-gallery':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'galeri');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $stmt = $pdo->prepare('
                    SELECT ga.*, ga.title as name, COUNT(gi.id) as item_count
                    FROM gallery_albums ga
                    LEFT JOIN gallery_items gi ON gi.album_id = ga.id
                    WHERE ga.organization_id = ?
                    GROUP BY ga.id
                    ORDER BY ga.created_at DESC
                ');
                $stmt->execute([$orgId]);
                jsonResponse(['success' => true, 'albums' => $stmt->fetchAll()]);
            } elseif ($method === 'POST') {
                $name = trim($input['name'] ?? '');
                $desc = trim($input['description'] ?? '');
                if (!$name) jsonError('Nama album wajib diisi');
                $slug = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $name), '-')) . '-' . time();

                $stmt = $pdo->prepare('INSERT INTO gallery_albums (organization_id, title, slug, description, created_by) VALUES (?, ?, ?, ?, ?)');
                $stmt->execute([$orgId, $name, $slug, $desc, $admin['id']]);
                jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'message' => 'Album berhasil dibuat']);
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? 0);
                $pdo->prepare('DELETE FROM gallery_albums WHERE id = ? AND organization_id = ?')->execute([$id, $orgId]);
                jsonResponse(['success' => true]);
            }
            break;

        case 'admin-gallery-items':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'galeri');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $albumId = (int)($_GET['album_id'] ?? 0);
                if ($albumId <= 0) jsonError('ID Album wajib disertakan');

                // Validasi album milik organisasi
                $chk = $pdo->prepare('SELECT id FROM gallery_albums WHERE id = ? AND organization_id = ?');
                $chk->execute([$albumId, $orgId]);
                if (!$chk->fetch()) jsonError('Album tidak ditemukan', 404);

                $st = $pdo->prepare('SELECT * FROM gallery_items WHERE album_id = ? ORDER BY sort_order ASC, id DESC');
                $st->execute([$albumId]);
                $items = $st->fetchAll();
                foreach ($items as &$it) {
                    $it['filename'] = $it['caption'] ?: basename($it['file_path']);
                    $it['url'] = $it['file_path'];
                }
                jsonResponse(['success' => true, 'items' => $items]);
            } elseif ($method === 'POST') {
                $albumId = (int)($input['album_id'] ?? 0);
                if ($albumId <= 0) jsonError('ID Album wajib disertakan');

                $chk = $pdo->prepare('SELECT id, cover_path FROM gallery_albums WHERE id = ? AND organization_id = ?');
                $chk->execute([$albumId, $orgId]);
                $album = $chk->fetch();
                if (!$album) jsonError('Album tidak ditemukan', 404);

                $imageData = $input['image'] ?? $input['file_data'] ?? $input['photo'] ?? null;
                $filePath = $input['file_path'] ?? null;
                $caption = trim($input['caption'] ?? $input['filename'] ?? '');

                $savedPath = null;
                if ($imageData && str_starts_with($imageData, 'data:image/')) {
                    $savedPath = processBase64Upload($imageData, 'gallery', 'gal_' . $albumId);
                } elseif ($filePath) {
                    $savedPath = sanitizeLocalUploadPath($filePath, ['gallery']);
                }

                if (!$savedPath) {
                    // Fallback placeholder jika hanya metadata file dikirim
                    $savedPath = 'assets/icons/app-icon.svg';
                }

                $ins = $pdo->prepare('
                    INSERT INTO gallery_items (album_id, type, file_path, caption, uploaded_at)
                    VALUES (?, "photo", ?, ?, NOW())
                ');
                $ins->execute([$albumId, $savedPath, $caption]);
                $newId = (int)$pdo->lastInsertId();

                // Jadikan cover album jika belum ada cover
                if (empty($album['cover_path'])) {
                    $pdo->prepare('UPDATE gallery_albums SET cover_path = ? WHERE id = ?')->execute([$savedPath, $albumId]);
                }

                jsonResponse([
                    'success' => true,
                    'id' => $newId,
                    'file_path' => $savedPath,
                    'message' => 'Foto berhasil ditambahkan ke album'
                ]);
            } elseif ($method === 'DELETE') {
                $id = (int)($_GET['id'] ?? 0);
                if ($id <= 0) jsonError('ID Foto diperlukan');

                // Validasi kepemilikan item melalui album & organisasi
                $del = $pdo->prepare('
                    DELETE gi FROM gallery_items gi
                    JOIN gallery_albums ga ON ga.id = gi.album_id
                    WHERE gi.id = ? AND ga.organization_id = ?
                ');
                $del->execute([$id, $orgId]);
                jsonResponse(['success' => true, 'message' => 'Foto berhasil dihapus']);
            }
            break;

        // ==========================================
        // 14. VERIFIKASI PERUBAHAN DATA ANGGOTA (FASE 6)
        // ==========================================
        case 'admin-profile-requests':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'verifikasi_profil');

            $statusFilter = $_GET['status'] ?? 'all';
            $sql = '
                SELECT r.*, m.member_number, p.nim, p.photo_path,
                       u.name as reviewer_name
                FROM member_profile_requests r
                JOIN members m ON m.id = r.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                LEFT JOIN admin_users u ON u.id = r.reviewed_by
            ';
            $params = [];
            if ($statusFilter !== 'all') {
                $sql .= ' WHERE r.status = ? ';
                $params[] = $statusFilter;
            }
            $sql .= ' ORDER BY (r.status = "menunggu") DESC, r.created_at DESC';

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $requests = $stmt->fetchAll();

            jsonResponse(['success' => true, 'requests' => $requests]);
            break;

        case 'admin-approve-profile-request':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'verifikasi_profil');

            $requestId = (int)($input['request_id'] ?? 0);
            $decision = trim($input['decision'] ?? ''); // 'approve' or 'reject'
            $notes = trim($input['notes'] ?? '');

            if (!$requestId || !in_array($decision, ['approve', 'reject'], true)) {
                jsonError('Parameter request_id dan decision (approve/reject) wajib diisi');
            }

            $stmt = $pdo->prepare('SELECT * FROM member_profile_requests WHERE id = ?');
            $stmt->execute([$requestId]);
            $req = $stmt->fetch();
            if (!$req) jsonError('Permintaan tidak ditemukan', 404);

            if ($req['status'] !== 'menunggu') {
                jsonError('Permintaan ini sudah diproses sebelumnya', 400);
            }

            if ($decision === 'approve') {
                $upStmt = $pdo->prepare('
                    UPDATE member_profile_requests 
                    SET status = "disetujui", reviewed_by = ?, reviewed_at = NOW(), admin_notes = ? 
                    WHERE id = ?
                ');
                $upStmt->execute([$admin['id'], $notes, $requestId]);

                // Update aktual data di persons
                $mStmt = $pdo->prepare('SELECT person_id FROM members WHERE id = ?');
                $mStmt->execute([$req['member_id']]);
                $personId = $mStmt->fetchColumn();

                if ($personId) {
                    $upPerson = $pdo->prepare('
                        UPDATE persons 
                        SET full_name = COALESCE(NULLIF(?, ""), full_name),
                            email = COALESCE(NULLIF(?, ""), email),
                            phone = COALESCE(NULLIF(?, ""), phone),
                            nim = COALESCE(NULLIF(?, ""), nim),
                            faculty_name = COALESCE(NULLIF(?, ""), faculty_name),
                            prodi_name = COALESCE(NULLIF(?, ""), prodi_name),
                            batch_year = COALESCE(NULLIF(?, 0), batch_year)
                        WHERE id = ?
                    ');
                    $upPerson->execute([
                        $req['requested_name'],
                        $req['requested_email'],
                        normalizePhoneNumber($req['requested_phone'] ?? ''),
                        $req['requested_nim'] ?? '',
                        $req['requested_faculty'] ?? '',
                        $req['requested_major'] ?? '',
                        (int)($req['requested_year'] ?? 0),
                        $personId
                    ]);
                }

                // Beri notifikasi ke anggota
                notifyMember(
                    $pdo,
                    (int)$admin['organization_id'],
                    (int)$req['member_id'],
                    'Perubahan Data Diri Disetujui',
                    'Permintaan perubahan data profil Anda telah disetujui oleh pengurus.',
                    'success',
                    'profile',
                    (int)$requestId,
                    '#/anggota/data-diri',
                    'admin',
                    (int)$admin['id']
                );

                jsonResponse(['success' => true, 'message' => 'Permintaan perubahan data berhasil disetujui (ACC) dan profil anggota telah diperbarui']);
            } else {
                $upStmt = $pdo->prepare('
                    UPDATE member_profile_requests 
                    SET status = "ditolak", reviewed_by = ?, reviewed_at = NOW(), admin_notes = ? 
                    WHERE id = ?
                ');
                $upStmt->execute([$admin['id'], $notes ?: 'Ditolak oleh admin', $requestId]);

                $bodyNotif = 'Permintaan perubahan data profil Anda ditolak oleh pengurus.' . ($notes ? ' Catatan: ' . $notes : '');
                notifyMember(
                    $pdo,
                    (int)$admin['organization_id'],
                    (int)$req['member_id'],
                    'Perubahan Data Diri Ditolak',
                    $bodyNotif,
                    'warning',
                    'profile',
                    (int)$requestId,
                    '#/anggota/data-diri',
                    'admin',
                    (int)$admin['id']
                );

                jsonResponse(['success' => true, 'message' => 'Permintaan perubahan data berhasil ditolak']);
            }
            break;

        // ==========================================
        // 15. FITUR & RBAC KELOLA ADMIN (FASE 8)
        // ==========================================
        case 'admin-features':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            $stmt = $pdo->query('SELECT * FROM dashboard_features ORDER BY sort_order ASC');
            $features = $stmt->fetchAll();
            jsonResponse(['success' => true, 'features' => $features]);
            break;

        case 'admin-users':
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'admin_users');
            $orgId = (int)$admin['organization_id'];

            if ($method === 'GET') {
                $stmt = $pdo->prepare('
                    SELECT u.id, u.name, u.email, u.is_super_admin, u.is_active, u.last_login_at, u.member_id, u.created_at,
                           m.member_number, p.nim
                    FROM admin_users u
                    LEFT JOIN members m ON m.id = u.member_id
                    LEFT JOIN persons p ON p.id = m.person_id
                    WHERE u.organization_id = ?
                    ORDER BY u.id ASC
                ');
                $stmt->execute([$orgId]);
                $users = $stmt->fetchAll();

                foreach ($users as &$u) {
                    $isLegacySuper = (bool)$u['is_super_admin'];
                    $u['is_super_admin'] = false;
                    $u['is_active'] = (bool)$u['is_active'];
                    $u['permissions'] = getAdminPermissions($pdo, (int)$u['id'], $isLegacySuper);
                }
                unset($u);

                jsonResponse(['success' => true, 'users' => $users]);
            } elseif ($method === 'POST') {
                $name = trim($input['name'] ?? '');
                $email = trim($input['email'] ?? '');
                $password = trim($input['password'] ?? '');
                $permissions = array_values(array_unique(array_filter(array_map('strval', (array)($input['permissions'] ?? [])))));

                if (!$name || !$email || !$password) {
                    jsonError('Nama, email, dan kata sandi wajib diisi');
                }
                if (strlen($password) < 6) {
                    jsonError('Kata sandi minimal 6 karakter');
                }

                $chk = $pdo->prepare('SELECT id FROM admin_users WHERE email = ?');
                $chk->execute([$email]);
                if ($chk->fetch()) {
                    jsonError('Email ini sudah terdaftar sebagai admin');
                }

                $hash = password_hash($password, PASSWORD_BCRYPT);
                $stmt = $pdo->prepare('
                    INSERT INTO admin_users (organization_id, name, email, password_hash, is_super_admin, is_active, must_change_password)
                    VALUES (?, ?, ?, ?, 0, 1, 0)
                ');
                $stmt->execute([$orgId, $name, $email, $hash]);
                $newAdminId = (int)$pdo->lastInsertId();

                $permIns = $pdo->prepare('INSERT INTO admin_feature_permissions (admin_id, feature_key, can_view, can_edit) VALUES (?, ?, 1, 1)');
                foreach ($permissions as $fKey) {
                    $permIns->execute([$newAdminId, $fKey]);
                }

                jsonResponse(['success' => true, 'message' => 'Akun admin berhasil dibuat dengan hak akses yang dipilih']);
            } elseif ($method === 'PUT') {
                $targetId = (int)($input['id'] ?? $_GET['id'] ?? 0);
                if (!$targetId) jsonError('ID admin tidak valid');

                $uStmt = $pdo->prepare('SELECT * FROM admin_users WHERE id = ? AND organization_id = ?');
                $uStmt->execute([$targetId, $orgId]);
                $target = $uStmt->fetch();
                if (!$target) jsonError('Admin tidak ditemukan', 404);

                $name = trim($input['name'] ?? $target['name']);
                $isActive = isset($input['is_active']) ? ((int)$input['is_active'] ? 1 : 0) : (int)$target['is_active'];
                $permissions = isset($input['permissions']) ? array_values(array_unique(array_filter(array_map('strval', (array)$input['permissions'])))) : null;
                $newPassword = trim($input['password'] ?? '');

                if (!$name) jsonError('Nama admin wajib diisi');

                // Pengaman anti-lockout: tidak bisa menonaktifkan diri sendiri atau menghilangkan pengelola admin terakhir
                if ($targetId === (int)$admin['id'] && $isActive === 0) {
                    jsonError('Anda tidak dapat menonaktifkan akun yang sedang digunakan untuk login.', 400);
                }
                if ($targetId === (int)$admin['id'] && $permissions !== null && !in_array('admin_users', $permissions, true)) {
                    jsonError('Anda tidak dapat mencabut izin Kelola Admin & Akses dari akun Anda sendiri.', 400);
                }
                $willLoseManagerRole = ($isActive === 0) || ($permissions !== null && !in_array('admin_users', $permissions, true));
                if ($willLoseManagerRole && countOtherActiveAdminManagers($pdo, $orgId, $targetId) === 0) {
                    jsonError('Minimal harus tersisa 1 akun admin aktif yang memiliki akses Kelola Admin.', 400);
                }

                $pdo->beginTransaction();
                try {
                    if ($newPassword) {
                        if (strlen($newPassword) < 6) {
                            $pdo->rollBack();
                            jsonError('Kata sandi minimal 6 karakter');
                        }
                        $hash = password_hash($newPassword, PASSWORD_BCRYPT);
                        $pdo->prepare('UPDATE admin_users SET name = ?, is_active = ?, is_super_admin = 0, password_hash = ? WHERE id = ? AND organization_id = ?')
                            ->execute([$name, $isActive, $hash, $targetId, $orgId]);
                    } else {
                        $pdo->prepare('UPDATE admin_users SET name = ?, is_active = ?, is_super_admin = 0 WHERE id = ? AND organization_id = ?')
                            ->execute([$name, $isActive, $targetId, $orgId]);
                    }

                    if ($permissions !== null) {
                        $pdo->prepare('DELETE FROM admin_feature_permissions WHERE admin_id = ?')->execute([$targetId]);
                        $permIns = $pdo->prepare('INSERT INTO admin_feature_permissions (admin_id, feature_key, can_view, can_edit) VALUES (?, ?, 1, 1)');
                        foreach ($permissions as $fKey) {
                            $permIns->execute([$targetId, $fKey]);
                        }
                    }
                    $pdo->commit();
                } catch (Throwable $txErr) {
                    if ($pdo->inTransaction()) $pdo->rollBack();
                    throw $txErr;
                }

                jsonResponse(['success' => true, 'message' => 'Data admin dan hak akses berhasil diperbarui']);
            } elseif ($method === 'DELETE') {
                $targetId = (int)($input['id'] ?? $_GET['id'] ?? 0);
                if (!$targetId) jsonError('ID admin tidak valid');

                $uStmt = $pdo->prepare('SELECT * FROM admin_users WHERE id = ? AND organization_id = ?');
                $uStmt->execute([$targetId, $orgId]);
                $target = $uStmt->fetch();
                if (!$target) jsonError('Admin tidak ditemukan', 404);

                if ($targetId === (int)$admin['id']) {
                    jsonError('Anda tidak dapat menghapus akun yang sedang digunakan untuk login.', 400);
                }
                if (countOtherActiveAdminManagers($pdo, $orgId, $targetId) === 0) {
                    jsonError('Minimal harus tersisa 1 akun admin aktif yang memiliki akses Kelola Admin.', 400);
                }

                $pdo->prepare('DELETE FROM admin_users WHERE id = ? AND organization_id = ?')->execute([$targetId, $orgId]);
                jsonResponse(['success' => true, 'message' => 'Akun admin berhasil dihapus']);
            }
            break;

        // ==========================================
        // FACE ATTENDANCE — ENROLLMENT & VERIFICATION
        // ==========================================

        case 'member-enroll-face':
            // Anggota mendaftarkan wajah sendiri
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            if ($method === 'POST') {
                $descriptor = $input['descriptor'] ?? null;
                if (!$descriptor || !is_array($descriptor) || count($descriptor) !== 128) {
                    jsonError('Descriptor wajah tidak valid (harus array 128 float)');
                }
                // Validasi semua elemen adalah numerik
                foreach ($descriptor as $val) {
                    if (!is_numeric($val)) jsonError('Descriptor mengandung nilai non-numerik');
                }
                $descriptorJson = json_encode($descriptor);
                $personId = (int)$member['person_id'];
                if (!$personId) jsonError('Data profil anggota tidak ditemukan');

                $pdo->prepare('UPDATE persons SET face_descriptor = ?, face_enrolled_at = NOW() WHERE id = ?')
                    ->execute([$descriptorJson, $personId]);

                jsonResponse(['success' => true, 'message' => 'Wajah berhasil didaftarkan']);

            } elseif ($method === 'DELETE') {
                // Anggota hapus data wajahnya sendiri
                $personId = (int)$member['person_id'];
                if (!$personId) jsonError('Data profil tidak ditemukan');
                $pdo->prepare('UPDATE persons SET face_descriptor = NULL, face_enrolled_at = NULL WHERE id = ?')
                    ->execute([$personId]);
                jsonResponse(['success' => true, 'message' => 'Data wajah berhasil dihapus']);
            }
            break;

        case 'member-face-status':
            // Cek status enrollment wajah anggota saat ini
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            $personId = (int)$member['person_id'];
            $stmt = $pdo->prepare('SELECT face_enrolled_at FROM persons WHERE id = ?');
            $stmt->execute([$personId]);
            $row = $stmt->fetch();

            jsonResponse([
                'enrolled' => !empty($row['face_enrolled_at']),
                'enrolled_at' => $row['face_enrolled_at'] ?? null
            ]);
            break;

        case 'member-my-descriptor':
            // Kembalikan descriptor wajah anggota yang sedang login (untuk self-scan)
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);

            $personId = (int)$member['person_id'];
            $stmt = $pdo->prepare('SELECT face_descriptor FROM persons WHERE id = ?');
            $stmt->execute([$personId]);
            $row = $stmt->fetch();

            if (empty($row['face_descriptor'])) {
                jsonResponse(['descriptor' => null]);
            } else {
                $desc = json_decode($row['face_descriptor'], true);
                jsonResponse(['descriptor' => (is_array($desc) && count($desc) === 128) ? $desc : null]);
            }
            break;

        case 'member-self-attend':
            $member = getActiveMember($pdo);
            if (!$member) jsonError('Unauthorized', 401);
            $orgId = (int)$member['organization_id'];
            $memberDbId = (int)$member['id'];

            // Accept event_id from request to avoid wrong event attendance
            $inputEventId = (int)($input['event_id'] ?? 0);
            $evData = null;

            // Absen mandiri HANYA untuk kegiatan yang berlangsung hari ini
            // (event_date s/d end_date). Tidak ada fallback ke kegiatan lain.
            $evSql = '
                SELECT * FROM events
                WHERE organization_id = ?
                  AND deleted_at IS NULL
                  AND status != "dibatalkan"
                  AND CURDATE() BETWEEN DATE(event_date) AND DATE(COALESCE(end_date, event_date))
            ';
            $evParams = [$orgId];
            if ($inputEventId) {
                $evSql .= ' AND id = ?';
                $evParams[] = $inputEventId;
            }
            $evSql .= ' ORDER BY event_date DESC LIMIT 1';
            $evStmt = $pdo->prepare($evSql);
            $evStmt->execute($evParams);
            $evData = $evStmt->fetch();

            if (!$evData) {
                jsonResponse(['success' => true, 'marked' => false, 'message' => 'Wajah terverifikasi, namun belum ada kegiatan']);
                break;
            }

            $eventId = (int)$evData['id'];
            $eventTitle = $evData['title'];
            $eventDate = $evData['event_date'];
            $categoryType = $evData['category_type'] ?? 'kegiatan';

            $mStmt = $pdo->prepare('SELECT p.full_name, p.nim FROM members m JOIN persons p ON p.id = m.person_id WHERE m.id = ?');
            $mStmt->execute([$memberDbId]);
            $mRow = $mStmt->fetch();
            $personName = $mRow['full_name'] ?? 'Anggota';
            $identifier = $mRow['nim'] ?: ('M-' . $memberDbId);

            $recordedRole = null;
            $recordedDiv = null;
            $cStmt = $pdo->prepare('
                SELECT cm.role_label, cd.name as division_name
                FROM committee_members cm
                JOIN event_committees ec ON ec.id = cm.committee_id
                LEFT JOIN committee_divisions cd ON cd.id = cm.division_id
                WHERE ec.event_id = ? AND cm.member_id = ?
                LIMIT 1
            ');
            $cStmt->execute([$eventId, $memberDbId]);
            $cRow = $cStmt->fetch();
            if ($cRow) {
                $recordedRole = $cRow['role_label'];
                $recordedDiv = $cRow['division_name'] ?: '-';
            }

            if (!$recordedRole) {
                $posStmt = $pdo->prepare('
                    SELECT COALESCE(pa.position_label, pos.title) as title, sg.name as division_name
                    FROM position_assignments pa
                    JOIN positions pos ON pos.id = pa.position_id
                    LEFT JOIN structure_groups sg ON sg.id = pos.group_id
                    WHERE (pa.member_id = ? OR pa.person_id = (SELECT person_id FROM members WHERE id = ?)) 
                      AND pa.is_active = 1
                    ORDER BY pa.id DESC LIMIT 1
                ');
                $posStmt->execute([$memberDbId, $memberDbId]);
                $pRow = $posStmt->fetch();
                if ($pRow && !empty($pRow['title'])) {
                    $recordedRole = $pRow['title'];
                    $recordedDiv = $pRow['division_name'] ?: '-';
                } else {
                    $recordedRole = ($categoryType === 'program_kerja' || $categoryType === 'proker') ? 'Peserta' : 'Anggota';
                    $recordedDiv = '-';
                }
            }

            $check = $pdo->prepare('SELECT id, status, method, scanned_by FROM event_attendance_logs WHERE event_id = ? AND member_id = ?');
            $check->execute([$eventId, $memberDbId]);
            $existing = $check->fetch();

            // Jangan menimpa catatan presensi yang dibuat admin/panitia
            // (hanya boleh update baris buatan absensi mandiri: method=face, scanned_by NULL)
            if ($existing && ($existing['method'] !== 'face' || $existing['scanned_by'] !== null)) {
                jsonResponse(['success' => true, 'marked' => false, 'message' => 'Presensi Anda pada kegiatan ini sudah dicatat oleh panitia']);
            }

            if ($existing) {
                $pdo->prepare('
                    UPDATE event_attendance_logs
                    SET status = "hadir", method = "face", recorded_at = NOW(),
                        event_title_snapshot = ?, event_date_snapshot = ?,
                        person_name = ?, identifier = ?,
                        recorded_role = ?, recorded_division = ?,
                        scanned_by = NULL,
                        notes = "Absen mandiri (wajah)"
                    WHERE id = ?
                ')->execute([
                    $eventTitle, $eventDate,
                    $personName, $identifier,
                    $recordedRole, $recordedDiv,
                    (int)$existing['id']
                ]);
            } else {
                $pdo->prepare('
                    INSERT INTO event_attendance_logs
                    (organization_id, event_id, member_id, status, method, scanned_by,
                     event_title_snapshot, event_date_snapshot, person_name, identifier,
                     recorded_role, recorded_division, notes)
                    VALUES (?, ?, ?, "hadir", "face", NULL, ?, ?, ?, ?, ?, ?, ?)
                ')->execute([
                    $orgId, $eventId, $memberDbId,
                    $eventTitle, $eventDate, $personName, $identifier,
                    $recordedRole, $recordedDiv,
                    "Absen mandiri (wajah)"
                ]);
            }

            notifyMember(
                $pdo,
                (int)$orgId,
                (int)$memberDbId,
                'Presensi Mandiri Berhasil: ' . $eventTitle,
                'Presensi wajah Anda pada kegiatan "' . $eventTitle . '" telah tercatat (Peran: ' . $recordedRole . ').',
                'success',
                'event',
                $eventId,
                '#/anggota/rekam-jejak',
                'system'
            );

            jsonResponse([
                'success' => true,
                'marked' => true,
                'message' => 'Presensi berhasil dicatat pada acara: ' . $eventTitle,
                'event_title' => $eventTitle,
                'recorded_role' => $recordedRole,
                'recorded_division' => $recordedDiv
            ]);
            break;

        case 'admin-face-descriptors':
            // Admin ambil semua face descriptor untuk scanner dual-mode
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            // Descriptor biometrik seluruh anggota: wajib can_edit dan hanya untuk admin organisasi
            // (bukan akun panitia kegiatan/committee yang berbasis member_id)
            if (!adminHasFeatureEdit($pdo, $admin, 'kegiatan')) {
                jsonError('Akses ditolak: butuh izin ubah pada fitur kegiatan', 403);
            }
            if (empty($admin['is_super_admin']) && !empty($admin['member_id'])) {
                jsonError('Akses ditolak: descriptor wajah hanya untuk admin organisasi', 403);
            }
            $orgId = (int)$admin['organization_id'];

            $stmt = $pdo->prepare('
                SELECT m.id as member_id, m.member_number, p.full_name as name, p.face_descriptor
                FROM members m
                JOIN persons p ON p.id = m.person_id
                WHERE m.organization_id = ?
                  AND m.status = "active"
                  AND m.deleted_at IS NULL
                  AND p.face_descriptor IS NOT NULL
                ORDER BY p.full_name ASC
            ');
            $stmt->execute([$orgId]);
            $rows = $stmt->fetchAll();

            // Decode descriptor JSON → array
            $descriptors = [];
            foreach ($rows as $row) {
                $desc = json_decode($row['face_descriptor'], true);
                if (is_array($desc) && count($desc) === 128) {
                    $descriptors[] = [
                        'member_id'     => $row['member_id'],
                        'member_number' => $row['member_number'],
                        'name'          => $row['name'],
                        'label'         => (string)$row['member_id'],
                        'descriptor'    => $desc,
                    ];
                }
            }

            jsonResponse(['descriptors' => $descriptors, 'count' => count($descriptors)]);
            break;

        // ==========================================
        // 14. EVENT TICKETING, REGISTRATION & PAYMENTS
        // ==========================================
        case 'event-register':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            if (!rateLimitAllow('eventreg:' . clientIp(), 15, 300)) {
                jsonError('Terlalu banyak pendaftaran dari jaringan ini. Silakan coba lagi beberapa menit.', 429);
            }
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $eventId = (int)($input['event_id'] ?? 0);
            if (!$eventId) jsonError('ID kegiatan wajib diisi', 400);

            $evStmt = $pdo->prepare('SELECT * FROM events WHERE id = ? AND organization_id = ? AND deleted_at IS NULL');
            $evStmt->execute([$eventId, $orgId]);
            $ev = $evStmt->fetch();
            if (!$ev) jsonError('Kegiatan tidak ditemukan', 404);
            if (($ev['category_type'] ?? '') === 'internal') {
                jsonError('Kegiatan internal tidak membuka pendaftaran publik', 403);
            }
            if ($ev['status'] !== 'terbuka') {
                jsonError('Pendaftaran untuk kegiatan ini sudah ditutup atau belum dibuka', 400);
            }
            if (!empty($ev['registration_deadline']) && strtotime($ev['registration_deadline']) < time()) {
                jsonError('Batas waktu pendaftaran kegiatan ini telah berakhir', 400);
            }

            $member = getActiveMember($pdo);
            $memberId = $member ? (int)$member['id'] : null;

            // Member yang login: pakai data profil tersimpan (jangan percaya input klien)
            $fullName = trim((string)($member['name'] ?? ($input['fullname'] ?? $input['name'] ?? '')));
            $nim = trim((string)($member['nim'] ?? ($input['nim'] ?? '')));
            $email = trim((string)($member['email'] ?? ($input['email'] ?? '')));
            $phone = trim((string)($member['phone'] ?? ($input['whatsapp'] ?? $input['phone'] ?? '')));
            $prodi = trim((string)($member['faculty'] ?? ($input['study'] ?? $input['prodi'] ?? '')));
            $notes = trim((string)($input['message'] ?? $input['notes'] ?? ''));

            if (!$fullName) jsonError('Nama lengkap wajib diisi');
            if (!$phone) jsonError('Nomor WhatsApp wajib diisi');

            // Cek duplikasi pendaftaran aktif pada event ini
            if ($memberId) {
                $dupStmt = $pdo->prepare('
                    SELECT registration_code FROM event_participants
                    WHERE event_id = ? AND member_id = ? AND status != "ditolak" AND payment_status NOT IN ("ditolak", "dibatalkan")
                    LIMIT 1
                ');
                $dupStmt->execute([$eventId, $memberId]);
                $dup = $dupStmt->fetch();
                if ($dup) {
                    jsonResponse([
                        'success' => true,
                        'already_registered' => true,
                        'registration_code' => $dup['registration_code'],
                        'message' => 'Anda sudah terdaftar pada kegiatan ini.'
                    ]);
                }
            } else {
                $cleanPhone = preg_replace('/[^0-9]/', '', $phone);
                $dupStmt = $pdo->prepare('
                    SELECT registration_code FROM event_participants
                    WHERE event_id = ? AND (
                        (external_email != "" AND external_email = ?) OR
                        (external_phone != "" AND REPLACE(REPLACE(REPLACE(external_phone, "-", ""), " ", ""), "+", "") = ?)
                    )
                    AND status != "ditolak" AND payment_status NOT IN ("ditolak", "dibatalkan")
                    LIMIT 1
                ');
                $dupStmt->execute([$eventId, $email, $cleanPhone]);
                $dup = $dupStmt->fetch();
                if ($dup) {
                    jsonResponse([
                        'success' => true,
                        'already_registered' => true,
                        'registration_code' => $dup['registration_code'],
                        'message' => 'Nomor WhatsApp atau Email ini sudah terdaftar pada kegiatan ini.'
                    ]);
                }
            }

            $isPaid = ($ev['type'] === 'berbayar') || ((float)$ev['price'] > 0);
            $price = $isPaid ? (float)$ev['price'] : 0.00;
            $paymentMode = $org['payment_mode'] ?? (!empty($org['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa');

            if (!$isPaid) {
                // Alur A: Event Gratis otomatis disetujui kecuali require_approval = 1
                $requireApproval = !empty($ev['require_approval']);
                $status = $requireApproval ? 'menunggu' : 'disetujui';
                $paymentStatus = 'gratis';
                $paymentMethod = 'free';
            } else {
                // Event Berbayar mengikuti 3 mode pembayaran organisasi
                $status = 'menunggu';
                $paymentStatus = 'menunggu';
                $paymentMethod = in_array($paymentMode, ['wa_biasa', 'wa_business', 'gateway'], true) ? $paymentMode : 'wa_biasa';
            }

            // Cek kuota & insert secara atomik: kunci baris event (SELECT ... FOR UPDATE)
            // agar dua request bersamaan tidak sama-sama lolos cek kuota (anti-overselling)
            $regCode = 'EVT-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
            $qrToken = bin2hex(random_bytes(16));

            $pdo->beginTransaction();
            try {
                $lockStmt = $pdo->prepare('SELECT id FROM events WHERE id = ? FOR UPDATE');
                $lockStmt->execute([$eventId]);

                if (!empty($ev['capacity']) && (int)$ev['capacity'] > 0) {
                    $cntStmt = $pdo->prepare('
                        SELECT COUNT(*) FROM event_participants
                        WHERE event_id = ? AND status != "ditolak" AND payment_status NOT IN ("ditolak", "dibatalkan")
                    ');
                    $cntStmt->execute([$eventId]);
                    $currentCount = (int)$cntStmt->fetchColumn();
                    if ($currentCount >= (int)$ev['capacity']) {
                        $pdo->rollBack();
                        jsonError('Maaf, kuota peserta untuk kegiatan ini sudah penuh.', 409);
                    }
                }

                $insEp = $pdo->prepare('
                    INSERT INTO event_participants
                    (organization_id, event_id, registration_code, qr_token, member_id, external_name, external_email, external_phone, external_nim, external_prodi, notes, status, payment_status, payment_method, amount, registered_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                ');
                $insEp->execute([
                    $orgId, $eventId, $regCode, $qrToken, $memberId,
                    $fullName, $email, $phone, $nim, $prodi, $notes,
                    $status, $paymentStatus, $paymentMethod, $price
                ]);
                $epId = (int)$pdo->lastInsertId();
                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            // Notifikasi untuk member jika login
            if ($memberId) {
                $notifTitle = !$isPaid
                    ? ($status === 'disetujui' ? 'Tiket Event Aktif: ' . $ev['title'] : 'Pendaftaran Event Dikirim: ' . $ev['title'])
                    : 'Tagihan Tiket Event: ' . $ev['title'];
                $notifBody = !$isPaid
                    ? ($status === 'disetujui'
                        ? 'Pendaftaran gratis Anda untuk "' . $ev['title'] . '" telah disetujui. Kode Tiket: ' . $regCode . '.'
                        : 'Pendaftaran Anda untuk "' . $ev['title'] . '" sedang menunggu persetujuan panitia.')
                    : 'Pendaftaran untuk "' . $ev['title'] . '" sebesar Rp ' . number_format($price, 0, ',', '.') . ' berhasil dibuat. Selesaikan pembayaran untuk mengaktifkan QR Tiket.';
                notifyMember($pdo, $orgId, $memberId, $notifTitle, $notifBody, !$isPaid ? 'event' : 'payment', 'event', $eventId, '#/kegiatan/tiket/' . $regCode, 'system', null);
            }

            // Jika mode WA Business & berbayar, kirim pesan tagihan otomatis via WA Business API
            if ($isPaid && $paymentMode === 'wa_business' && !empty($org['wa_business_api_key']) && $phone) {
                $waMsg = "🎟️ *Pendaftaran Event Berhasil*\n\n"
                    . "Halo *{$fullName}*,\n"
                    . "Terima kasih telah mendaftar pada *{$ev['title']}*.\n\n"
                    . "• Kode Tiket: *{$regCode}*\n"
                    . "• Total Biaya: *Rp " . number_format($price, 0, ',', '.') . "*\n"
                    . "• Status: Menunggu Pembayaran\n\n"
                    . (!empty($org['bank_info']) ? "Silakan transfer ke:\n" . $org['bank_info'] . "\n\n" : "")
                    . "Unggah bukti pembayaran melalui halaman tiket Anda agar QR Tiket diaktifkan.";
                sendWaBusinessNotification($org, $phone, $waMsg);
            }

            jsonResponse([
                'success' => true,
                'participant_id' => $epId,
                'registration_code' => $regCode,
                'is_paid' => $isPaid,
                'status' => $status,
                'payment_status' => $paymentStatus,
                'payment_mode' => $paymentMode,
                'message' => !$isPaid
                    ? ($status === 'disetujui' ? 'Pendaftaran berhasil! E-Ticket QR Anda sudah aktif.' : 'Pendaftaran berhasil dikirim, menunggu persetujuan panitia.')
                    : 'Pendaftaran tercatat! Silakan selesaikan pembayaran untuk mengaktifkan E-Ticket QR.'
            ]);
            break;

        case 'event-ticket-lookup':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            if (!rateLimitAllow('ticketlookup:' . clientIp(), 20, 300)) {
                jsonError('Terlalu banyak permintaan. Silakan coba lagi beberapa menit.', 429);
            }
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $rawPhone = trim((string)($input['phone'] ?? ''));
            $eventId = (int)($input['event_id'] ?? 0);
            $activeMember = getActiveMember($pdo);

            $normalizePhone = function (string $p): string {
                $d = preg_replace('/[^0-9]/', '', $p);
                if (str_starts_with($d, '0')) $d = '62' . substr($d, 1);
                return $d;
            };
            $normInputPhone = $normalizePhone($rawPhone);

            if (!$activeMember && strlen($normInputPhone) < 8) {
                jsonError('Masukkan nomor WhatsApp/telepon lengkap minimal 8 digit', 400);
            }

            $where = ['ep.organization_id = ?'];
            $params = [$orgId];
            if ($eventId > 0) {
                $where[] = 'ep.event_id = ?';
                $params[] = $eventId;
            }

            if ($normInputPhone !== '') {
                $where[] = '(
                    CASE
                        WHEN REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(p.phone, ep.external_phone, ""), "-", ""), " ", ""), "+", ""), ".", "") LIKE "0%"
                        THEN CONCAT("62", SUBSTRING(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(p.phone, ep.external_phone, ""), "-", ""), " ", ""), "+", ""), ".", ""), 2))
                        ELSE REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(p.phone, ep.external_phone, ""), "-", ""), " ", ""), "+", ""), ".", "")
                    END
                ) = ?';
                $params[] = $normInputPhone;
            } elseif ($activeMember) {
                $where[] = 'ep.member_id = ?';
                $params[] = (int)$activeMember['id'];
            }

            $sql = '
                SELECT ep.registration_code, ep.event_id, ep.status, ep.payment_status, ep.payment_method,
                       ep.amount, ep.checked_in_at, ep.registered_at,
                       e.title as event_title, e.event_date, e.location as event_location,
                       COALESCE(p.full_name, ep.external_name) as participant_name
                FROM event_participants ep
                JOIN events e ON e.id = ep.event_id
                LEFT JOIN members m ON m.id = ep.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY ep.registered_at DESC, ep.id DESC
                LIMIT 20
            ';
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $tickets = $stmt->fetchAll();

            jsonResponse([
                'success' => true,
                'tickets' => $tickets,
                'phone_used' => $rawPhone
            ]);
            break;

        case 'event-ticket-detail':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];
            $code = trim((string)($_GET['code'] ?? ''));
            $phone = (string)($_GET['phone'] ?? '');
            $email = (string)($_GET['email'] ?? '');
            if (!$code) jsonError('Kode registrasi/tiket diperlukan', 400);

            $stmt = $pdo->prepare('
                SELECT ep.*, e.title as event_title, e.event_date, e.end_date, e.start_time, e.end_time,
                       e.location as event_location, e.type as event_type, e.price as event_price, e.poster_path,
                       COALESCE(p.full_name, ep.external_name) as participant_name,
                       COALESCE(p.email, ep.external_email) as participant_email,
                       COALESCE(p.phone, ep.external_phone) as participant_phone,
                       COALESCE(p.nim, ep.external_nim) as participant_nim,
                       COALESCE(p.faculty_name, ep.external_prodi) as participant_prodi
                FROM event_participants ep
                JOIN events e ON e.id = ep.event_id
                LEFT JOIN members m ON m.id = ep.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                WHERE ep.registration_code = ? AND ep.organization_id = ?
                LIMIT 1
            ');
            $stmt->execute([$code, $orgId]);
            $ticket = $stmt->fetch();
            if (!$ticket) jsonError('Tiket tidak ditemukan', 404);

            // Proteksi akses (member pemilik atau verifikasi email/phone jika non-member)
            $activeMember = getActiveMember($pdo);
            $activeAdmin = getActiveAdmin($pdo);
            if (!$activeAdmin) {
                if (!empty($ticket['member_id'])) {
                    if (!$activeMember || (int)$activeMember['id'] !== (int)$ticket['member_id']) {
                        jsonError('Akses ditolak: Silakan login dengan akun anggota yang mendaftar', 403);
                    }
                } else {
                    // Non-member: verifikasi email atau phone (full/cocok suffix, bukan 4 digit)
                    $cleanPhone = preg_replace('/[^0-9]/', '', (string)($ticket['participant_phone'] ?? ''));
                    $savedPhone = preg_replace('/[^0-9]/', '', $phone);
                    $savedEmail = trim(strtolower($email));
                    $ticketEmail = trim(strtolower($ticket['participant_email'] ?? ''));

                    // Phone cocok bila identik, atau 9 digit terakhir sama (toleransi 08x vs 628x)
                    $phoneMatch = false;
                    if ($savedPhone !== '' && $cleanPhone !== '') {
                        $phoneMatch = ($savedPhone === $cleanPhone)
                            || (strlen($savedPhone) >= 9 && strlen($cleanPhone) >= 9
                                && substr($savedPhone, -9) === substr($cleanPhone, -9));
                    }
                    $emailMatch = ($savedEmail !== '' && $ticketEmail !== '' && $savedEmail === $ticketEmail);

                    if (!$phoneMatch && !$emailMatch) {
                        jsonError('Verifikasi gagal: email atau nomor WhatsApp tidak cocok dengan data pendaftaran.', 403);
                    }
                }
            }

            $isTicketActive = ($ticket['payment_status'] === 'lunas') ||
                              ($ticket['payment_status'] === 'gratis' && $ticket['status'] === 'disetujui');

            // Jangan bocorkan qr_token sebelum tiket aktif
            $qrPayload = $isTicketActive
                ? ('ORMAWA2.0:TICKET:' . $ticket['event_id'] . ':' . $ticket['registration_code'] . ':' . $ticket['qr_token'])
                : null;

            $paymentMode = $org['payment_mode'] ?? (!empty($org['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa');
            $adminWa = $org['whatsapp_admin'] ?: ($org['whatsapp'] ?: '6281234567890');
            $cleanWa = normalizeWaPhone($adminWa);
            $waText = "Halo Pengurus *" . ($org['short_name'] ?: $org['name']) . "*,\n"
                . "Saya ingin mengonfirmasi pembayaran tiket event:\n\n"
                . "• Event: {$ticket['event_title']}\n"
                . "• Kode Tiket: {$ticket['registration_code']}\n"
                . "• Nama: {$ticket['participant_name']}\n"
                . "• Nominal: Rp " . number_format((float)$ticket['amount'], 0, ',', '.') . "\n\n"
                . "Berikut saya lampirkan bukti transfer. Mohon verifikasinya agar E-Ticket QR saya aktif. Terima kasih!";
            $waUrl = "https://api.whatsapp.com/send?phone={$cleanWa}&text=" . rawurlencode($waText);

            unset($ticket['qr_token']); // hanya kirim melalui qr_payload jika aktif

            jsonResponse([
                'success' => true,
                'ticket' => $ticket,
                'is_ticket_active' => $isTicketActive,
                'qr_payload' => $qrPayload,
                'payment_mode' => $paymentMode,
                'gateway_enabled' => ($paymentMode === 'gateway'),
                'whatsapp_url' => $waUrl,
                'manual_qris_image' => $org['manual_qris_image'] ?? '',
                'bank_info' => $org['bank_info'] ?? ''
            ]);
            break;

        case 'event-upload-proof':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $org = getActiveOrg($pdo);
            $orgId = (int)$org['id'];

            // Mode WhatsApp Biasa: bukti bayar dikirim via chat WA, unggahan di aplikasi dinonaktifkan
            $effPayMode = $org['payment_mode'] ?? (!empty($org['payment_gateway_enabled']) ? 'gateway' : 'wa_biasa');
            if ($effPayMode === 'wa_biasa') {
                jsonError('Pada mode WhatsApp Biasa, kirim foto bukti transfer langsung ke chat WhatsApp pengurus.', 403);
            }

            $code = trim((string)($_POST['registration_code'] ?? $input['registration_code'] ?? ''));
            if (!$code) jsonError('Kode registrasi diperlukan', 400);

            $stmt = $pdo->prepare('
                SELECT ep.*, e.title as event_title,
                       COALESCE(p.full_name, ep.external_name) as participant_name,
                       COALESCE(p.email, ep.external_email) as participant_email,
                       COALESCE(p.phone, ep.external_phone) as participant_phone
                FROM event_participants ep
                JOIN events e ON e.id = ep.event_id
                LEFT JOIN members m ON m.id = ep.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                WHERE ep.registration_code = ? AND ep.organization_id = ?
            ');
            $stmt->execute([$code, $orgId]);
            $ep = $stmt->fetch();
            if (!$ep) jsonError('Pendaftaran event tidak ditemukan', 404);
            if ($ep['payment_status'] === 'lunas' || $ep['payment_status'] === 'gratis') {
                jsonError('Tiket ini sudah lunas atau gratis', 400);
            }

            // Verifikasi kepemilikan (admin, member pemilik, atau tamu dengan email/WA yang cocok)
            $activeAdmin = getActiveAdmin($pdo);
            if (!$activeAdmin) {
                $activeMember = getActiveMember($pdo);
                if (!empty($ep['member_id'])) {
                    if (!$activeMember || (int)$activeMember['id'] !== (int)$ep['member_id']) {
                        jsonError('Akses ditolak: Silakan login dengan akun anggota yang mendaftar', 403);
                    }
                } else {
                    $provPhone = preg_replace('/[^0-9]/', '', (string)($_POST['phone'] ?? $input['phone'] ?? ''));
                    $provEmail = trim(strtolower((string)($_POST['email'] ?? $input['email'] ?? '')));
                    $savedPhone = preg_replace('/[^0-9]/', '', (string)($ep['participant_phone'] ?? ''));
                    $ticketEmail = trim(strtolower((string)($ep['participant_email'] ?? '')));
                    $phoneMatch = false;
                    if ($provPhone !== '' && $savedPhone !== '') {
                        $phoneMatch = ($provPhone === $savedPhone)
                            || (strlen($provPhone) >= 9 && strlen($savedPhone) >= 9
                                && substr($provPhone, -9) === substr($savedPhone, -9));
                    }
                    $emailMatch = ($provEmail !== '' && $ticketEmail !== '' && $provEmail === $ticketEmail);
                    if (!$phoneMatch && !$emailMatch) {
                        jsonError('Verifikasi gagal: nomor WhatsApp atau email tidak cocok dengan data pendaftaran.', 403);
                    }
                }
            }

            if (empty($_FILES['proof']) || $_FILES['proof']['error'] !== UPLOAD_ERR_OK) {
                jsonError('File bukti pembayaran wajib diunggah', 400);
            }
            $file = $_FILES['proof'];
            if ($file['size'] > 5 * 1024 * 1024) jsonError('Ukuran file maksimal 5MB', 400);

            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = $finfo->file($file['tmp_name']);
            $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
            if (!isset($allowed[$mime])) jsonError('Format bukti harus JPG, PNG, WebP, atau PDF', 400);

            $ext = $allowed[$mime];
            $dir = UPLOAD_DIR . DIRECTORY_SEPARATOR . 'event_proofs';
            if (!is_dir($dir)) mkdir($dir, 0755, true);
            $filename = 'evproof_' . $ep['id'] . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
            $dest = $dir . DIRECTORY_SEPARATOR . $filename;
            if (!move_uploaded_file($file['tmp_name'], $dest)) {
                jsonError('Gagal menyimpan file bukti pembayaran', 500);
            }
            $webPath = 'uploads/event_proofs/' . $filename;

            $pdo->prepare('
                UPDATE event_participants
                SET proof_path = ?, payment_status = "menunggu_verifikasi", reject_reason = NULL
                WHERE id = ?
            ')->execute([$webPath, $ep['id']]);

            jsonResponse([
                'success' => true,
                'proof_path' => $webPath,
                'payment_status' => 'menunggu_verifikasi',
                'message' => 'Bukti pembayaran berhasil diunggah! Menunggu verifikasi panitia.'
            ]);
            break;

        case 'admin-event-registrations':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];

            $eventId = (int)($_GET['event_id'] ?? 0);
            $payFilter = trim((string)($_GET['status'] ?? 'all'));
            $methodFilter = trim((string)($_GET['method'] ?? 'all'));
            $search = trim((string)($_GET['q'] ?? ''));

            // Daftar event untuk filter dropdown
            $evListStmt = $pdo->prepare('
                SELECT id, title, type, price, event_date as start_date, status
                FROM events
                WHERE organization_id = ? AND deleted_at IS NULL
                ORDER BY event_date DESC, id DESC
            ');
            $evListStmt->execute([$orgId]);
            $eventsFilterList = $evListStmt->fetchAll();

            // Ringkasan KPI (mengikuti filter event_id jika dipilih)
            $kpiWhere = ['ep.organization_id = ?', 'e.deleted_at IS NULL'];
            $kpiParams = [$orgId];
            if ($eventId > 0) {
                $kpiWhere[] = 'ep.event_id = ?';
                $kpiParams[] = $eventId;
            }
            $kpiStmt = $pdo->prepare('
                SELECT
                    COUNT(*) as total,
                    SUM(CASE WHEN ep.payment_status = "menunggu_verifikasi" THEN 1 ELSE 0 END) as pending_verify,
                    SUM(CASE WHEN ep.payment_status = "menunggu" THEN 1 ELSE 0 END) as waiting_payment,
                    SUM(CASE WHEN ep.payment_status = "lunas" THEN 1 ELSE 0 END) as paid,
                    SUM(CASE WHEN ep.payment_status = "gratis" THEN 1 ELSE 0 END) as free,
                    SUM(CASE WHEN ep.payment_status IN ("ditolak", "dibatalkan") THEN 1 ELSE 0 END) as rejected,
                    COALESCE(SUM(CASE WHEN ep.payment_status = "lunas" THEN ep.amount ELSE 0 END), 0) as total_income,
                    COALESCE(SUM(CASE WHEN ep.payment_status IN ("menunggu", "menunggu_verifikasi") THEN ep.amount ELSE 0 END), 0) as pending_amount
                FROM event_participants ep
                JOIN events e ON e.id = ep.event_id
                WHERE ' . implode(' AND ', $kpiWhere)
            );
            $kpiStmt->execute($kpiParams);
            $kpi = $kpiStmt->fetch() ?: [];

            $where = ['ep.organization_id = ?', 'e.deleted_at IS NULL'];
            $params = [$orgId];
            if ($eventId > 0) {
                $where[] = 'ep.event_id = ?';
                $params[] = $eventId;
            }
            if ($payFilter !== '' && $payFilter !== 'all') {
                if ($payFilter === 'rejected') {
                    $where[] = 'ep.payment_status IN ("ditolak", "dibatalkan")';
                } else {
                    $where[] = 'ep.payment_status = ?';
                    $params[] = $payFilter;
                }
            }
            if ($methodFilter !== '' && $methodFilter !== 'all') {
                $where[] = 'ep.payment_method = ?';
                $params[] = $methodFilter;
            }
            if ($search !== '') {
                $like = '%' . $search . '%';
                $where[] = '(ep.registration_code LIKE ? OR COALESCE(p.full_name, ep.external_name) LIKE ? OR COALESCE(p.nim, ep.external_nim) LIKE ? OR COALESCE(p.email, ep.external_email) LIKE ? OR e.title LIKE ?)';
                array_push($params, $like, $like, $like, $like, $like);
            }

            $regStmt = $pdo->prepare('
                SELECT ep.*,
                       e.title as event_title, e.type as event_type, e.event_date as event_date, e.price as event_price,
                       COALESCE(p.full_name, ep.external_name) as participant_name,
                       COALESCE(p.email, ep.external_email) as participant_email,
                       COALESCE(p.phone, ep.external_phone) as participant_phone,
                       COALESCE(p.nim, ep.external_nim) as participant_nim,
                       COALESCE(p.prodi_name, p.faculty_name, ep.external_prodi) as participant_prodi
                FROM event_participants ep
                JOIN events e ON e.id = ep.event_id
                LEFT JOIN members m ON m.id = ep.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY
                    CASE ep.payment_status
                        WHEN "menunggu_verifikasi" THEN 1
                        WHEN "menunggu" THEN 2
                        WHEN "lunas" THEN 3
                        WHEN "gratis" THEN 4
                        ELSE 5
                    END ASC,
                    ep.registered_at DESC
            ');
            $regStmt->execute($params);
            $registrations = $regStmt->fetchAll();

            jsonResponse([
                'success' => true,
                'summary' => [
                    'total' => (int)($kpi['total'] ?? 0),
                    'pending_verify' => (int)($kpi['pending_verify'] ?? 0),
                    'waiting_payment' => (int)($kpi['waiting_payment'] ?? 0),
                    'paid' => (int)($kpi['paid'] ?? 0),
                    'free' => (int)($kpi['free'] ?? 0),
                    'rejected' => (int)($kpi['rejected'] ?? 0),
                    'total_income' => (float)($kpi['total_income'] ?? 0),
                    'pending_amount' => (float)($kpi['pending_amount'] ?? 0),
                ],
                'events' => $eventsFilterList,
                'registrations' => $registrations
            ]);
            break;

        case 'admin-event-participants':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];
            $eventId = (int)($_GET['event_id'] ?? 0);
            if (!$eventId) jsonError('ID kegiatan diperlukan', 400);

            $evStmt = $pdo->prepare('SELECT * FROM events WHERE id = ? AND organization_id = ?');
            $evStmt->execute([$eventId, $orgId]);
            $ev = $evStmt->fetch();
            if (!$ev) jsonError('Kegiatan tidak ditemukan', 404);

            $pStmt = $pdo->prepare('
                SELECT ep.*,
                       COALESCE(p.full_name, ep.external_name) as participant_name,
                       COALESCE(p.email, ep.external_email) as participant_email,
                       COALESCE(p.phone, ep.external_phone) as participant_phone,
                       COALESCE(p.nim, ep.external_nim) as participant_nim,
                       COALESCE(p.faculty_name, ep.external_prodi) as participant_prodi,
                       m.member_number
                FROM event_participants ep
                LEFT JOIN members m ON m.id = ep.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                WHERE ep.event_id = ? AND ep.organization_id = ?
                ORDER BY ep.registered_at DESC, ep.id DESC
            ');
            $pStmt->execute([$eventId, $orgId]);
            $participants = $pStmt->fetchAll();

            // Hitung ringkasan keuangan event
            $expStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM finances WHERE event_id = ? AND organization_id = ? AND transaction_type = "expense" AND status = "verified"');
            $expStmt->execute([$eventId, $orgId]);
            $totalExpense = (float)$expStmt->fetchColumn();

            $otherIncStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM finances WHERE event_id = ? AND organization_id = ? AND transaction_type = "income" AND event_participant_id IS NULL AND status = "verified"');
            $otherIncStmt->execute([$eventId, $orgId]);
            $otherIncome = (float)$otherIncStmt->fetchColumn();

            $ticketPaid = 0.0;
            $ticketPending = 0.0;
            $countActive = 0;
            $countCheckedIn = 0;
            $countNeedVerify = 0;
            foreach ($participants as $pt) {
                if ($pt['payment_status'] === 'lunas') $ticketPaid += (float)$pt['amount'];
                if (in_array($pt['payment_status'], ['menunggu', 'menunggu_verifikasi'], true)) $ticketPending += (float)$pt['amount'];
                if ($pt['payment_status'] === 'menunggu_verifikasi') $countNeedVerify++;
                if ($pt['status'] === 'disetujui' || $pt['payment_status'] === 'lunas') $countActive++;
                if (!empty($pt['checked_in_at'])) $countCheckedIn++;
            }

            jsonResponse([
                'success' => true,
                'event' => $ev,
                'participants' => $participants,
                'summary' => [
                    'total_registered' => count($participants),
                    'active_tickets' => $countActive,
                    'checked_in' => $countCheckedIn,
                    'need_verification' => $countNeedVerify,
                    'ticket_revenue' => $ticketPaid,
                    'pending_revenue' => $ticketPending,
                    'other_income' => $otherIncome,
                    'total_expense' => $totalExpense,
                    'net_balance' => ($ticketPaid + $otherIncome) - $totalExpense
                ]
            ]);
            break;

        case 'admin-verify-event-payment':
            if ($method !== 'POST') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];
            $org = getActiveOrg($pdo);

            $epId = (int)($input['participant_id'] ?? 0);
            $decision = trim((string)($input['decision'] ?? 'approve')); // 'approve' or 'reject'
            $rejectReason = trim((string)($input['reason'] ?? 'Bukti pembayaran tidak valid atau belum diterima'));
            if (!$epId) jsonError('ID peserta diperlukan', 400);

            $stmt = $pdo->prepare('
                SELECT ep.*, e.title as event_title, e.type as event_type,
                       COALESCE(p.full_name, ep.external_name) as participant_name,
                       COALESCE(p.phone, ep.external_phone) as participant_phone
                FROM event_participants ep
                JOIN events e ON e.id = ep.event_id
                LEFT JOIN members m ON m.id = ep.member_id
                LEFT JOIN persons p ON p.id = m.person_id
                WHERE ep.id = ? AND ep.organization_id = ?
            ');
            $stmt->execute([$epId, $orgId]);
            $ep = $stmt->fetch();
            if (!$ep) jsonError('Data peserta tidak ditemukan', 404);

            $isPaid = ($ep['event_type'] === 'berbayar') || ((float)$ep['amount'] > 0);

            if ($decision === 'approve') {
                $newPayStatus = $isPaid ? 'lunas' : 'gratis';
                $receiptNo = $isPaid ? ($ep['receipt_no'] ?: generateReceiptNo($orgId, $pdo)) : null;

                $pdo->prepare('
                    UPDATE event_participants
                    SET status = "disetujui", payment_status = ?, receipt_no = COALESCE(receipt_no, ?),
                        paid_at = CASE WHEN ? = 1 THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
                        verified_by = ?, reject_reason = NULL
                    WHERE id = ?
                ')->execute([$newPayStatus, $receiptNo, $isPaid ? 1 : 0, $admin['id'], $epId]);

                if ($isPaid) {
                    $chkFin = $pdo->prepare('SELECT id FROM finances WHERE event_participant_id = ? AND organization_id = ? LIMIT 1');
                    $chkFin->execute([$epId, $orgId]);
                    if (!$chkFin->fetch()) {
                        $txTitle = 'Tiket Event: ' . $ep['event_title'] . ' (' . ($ep['participant_name'] ?: $ep['registration_code']) . ')';
                        $txDesc = 'Pembayaran Tiket Event diverifikasi admin (' . $ep['payment_method'] . ') [Kode: ' . $ep['registration_code'] . ' | Kwitansi: ' . $receiptNo . ']';
                        $pdo->prepare('
                            INSERT INTO finances (organization_id, transaction_type, title, category, amount, transaction_date, proof_path, description, event_id, event_participant_id, status, created_by)
                            VALUES (?, "income", ?, "Tiket Event", ?, CURDATE(), ?, ?, ?, ?, "verified", ?)
                        ')->execute([$orgId, $txTitle, $ep['amount'], $ep['proof_path'], $txDesc, $ep['event_id'], $epId, $admin['id']]);
                    }
                }

                if (!empty($ep['member_id'])) {
                    notifyMember(
                        $pdo, $orgId, (int)$ep['member_id'],
                        'Tiket Event Aktif: ' . $ep['event_title'],
                        'Pendaftaran Anda (' . $ep['registration_code'] . ') telah diverifikasi panitia. QR Tiket Anda kini aktif.',
                        'success', 'event', (int)$ep['event_id'], '#/kegiatan/tiket/' . $ep['registration_code'], 'admin', (int)$admin['id']
                    );
                }

                if (!empty($org['wa_business_api_key']) && !empty($ep['participant_phone'])) {
                    $waMsg = "✅ *Tiket Event Anda Telah Aktif!*\n\n"
                        . "Halo *" . ($ep['participant_name'] ?: 'Peserta') . "*,\n"
                        . "Pendaftaran & pembayaran Anda untuk *" . $ep['event_title'] . "* telah diverifikasi panitia.\n\n"
                        . "🎟️ *Kode Tiket:* " . $ep['registration_code'] . "\n"
                        . ($receiptNo ? "🧾 *No. Kwitansi:* " . $receiptNo . "\n" : "")
                        . "Tunjukkan QR Code pada halaman tiket Anda saat check-in di lokasi.";
                    sendWaBusinessNotification($org, $ep['participant_phone'], $waMsg);
                }

                jsonResponse(['success' => true, 'message' => 'Peserta & pembayaran berhasil diverifikasi. QR Tiket kini aktif!']);
            } else {
                $pdo->prepare('
                    UPDATE event_participants
                    SET status = "ditolak", payment_status = "ditolak", reject_reason = ?, verified_by = ?
                    WHERE id = ?
                ')->execute([$rejectReason, $admin['id'], $epId]);

                if (!empty($ep['member_id'])) {
                    notifyMember(
                        $pdo, $orgId, (int)$ep['member_id'],
                        'Pendaftaran Event Ditolak: ' . $ep['event_title'],
                        'Pendaftaran ' . $ep['registration_code'] . ' ditolak: ' . $rejectReason,
                        'warning', 'event', (int)$ep['event_id'], '#/kegiatan/tiket/' . $ep['registration_code'], 'admin', (int)$admin['id']
                    );
                }

                jsonResponse(['success' => true, 'message' => 'Pendaftaran/pembayaran ditolak.']);
            }
            break;

        case 'admin-sales-finance-report':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'produk');
            $orgId = (int)$admin['organization_id'];

            $dateFrom = trim((string)($_GET['date_from'] ?? ''));
            $dateTo = trim((string)($_GET['date_to'] ?? ''));
            $statusFilter = trim((string)($_GET['status'] ?? 'all'));

            $where = ['o.organization_id = ?'];
            $params = [$orgId];
            if ($dateFrom !== '') { $where[] = 'DATE(o.created_at) >= ?'; $params[] = $dateFrom; }
            if ($dateTo !== '') { $where[] = 'DATE(o.created_at) <= ?'; $params[] = $dateTo; }
            if ($statusFilter !== '' && $statusFilter !== 'all') { $where[] = 'o.status = ?'; $params[] = $statusFilter; }

            $ordStmt = $pdo->prepare('
                SELECT o.*
                FROM orders o
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY o.created_at DESC, o.id DESC
            ');
            $ordStmt->execute($params);
            $orders = $ordStmt->fetchAll();

            $orderIds = array_map(fn($o) => (int)$o['id'], $orders);
            $itemsByOrder = [];
            $productSummary = [];
            if (!empty($orderIds)) {
                $placeholders = implode(',', array_fill(0, count($orderIds), '?'));
                $itStmt = $pdo->prepare("SELECT * FROM order_items WHERE order_id IN ($placeholders)");
                $itStmt->execute($orderIds);
                foreach ($itStmt->fetchAll() as $it) {
                    $oid = (int)$it['order_id'];
                    $itemsByOrder[$oid][] = $it;
                }
            }

            $paidStatuses = ['dibayar', 'diproses', 'dikirim', 'selesai'];
            $totalGross = 0.0;
            $totalPending = 0.0;
            $totalCancelled = 0.0;
            $byMethod = [];
            $byStatus = [];

            foreach ($orders as &$o) {
                $oid = (int)$o['id'];
                $o['items'] = $itemsByOrder[$oid] ?? [];
                $amt = (float)$o['total'];
                $st = $o['status'];
                $pm = $o['payment_method'] ?: 'Lainnya';

                if (!isset($byStatus[$st])) $byStatus[$st] = ['count' => 0, 'total' => 0.0];
                $byStatus[$st]['count']++;
                $byStatus[$st]['total'] += $amt;

                if (in_array($st, $paidStatuses, true)) {
                    $totalGross += $amt;
                    if (!isset($byMethod[$pm])) $byMethod[$pm] = ['count' => 0, 'total' => 0.0];
                    $byMethod[$pm]['count']++;
                    $byMethod[$pm]['total'] += $amt;

                    foreach ($o['items'] as $it) {
                        $pKey = $it['product_name'] . ($it['options_selected'] ? ' (' . $it['options_selected'] . ')' : '');
                        if (!isset($productSummary[$pKey])) {
                            $productSummary[$pKey] = ['product_name' => $it['product_name'], 'variant' => $it['options_selected'] ?: '-', 'qty_sold' => 0, 'revenue' => 0.0];
                        }
                        $productSummary[$pKey]['qty_sold'] += (int)$it['qty'];
                        $productSummary[$pKey]['revenue'] += (float)$it['subtotal'];
                    }
                } elseif (in_array($st, ['menunggu', 'menunggu_verifikasi'], true)) {
                    $totalPending += $amt;
                } elseif ($st === 'dibatalkan') {
                    $totalCancelled += $amt;
                }
            }

            jsonResponse([
                'success' => true,
                'summary' => [
                    'total_orders' => count($orders),
                    'total_paid_revenue' => $totalGross,
                    'total_pending_revenue' => $totalPending,
                    'total_cancelled' => $totalCancelled,
                    'by_method' => $byMethod,
                    'by_status' => $byStatus
                ],
                'orders' => $orders,
                'products' => array_values($productSummary)
            ]);
            break;

        case 'admin-event-finance-report':
            if ($method !== 'GET') jsonError('Method not allowed', 405);
            $admin = getActiveAdmin($pdo);
            if (!$admin) jsonError('Unauthorized', 401);
            requireAdminPermission($pdo, $admin, 'kegiatan');
            $orgId = (int)$admin['organization_id'];
            $eventId = (int)($_GET['event_id'] ?? 0);

            $evWhere = 'organization_id = ? AND deleted_at IS NULL';
            $evParams = [$orgId];
            if ($eventId > 0) {
                $evWhere .= ' AND id = ?';
                $evParams[] = $eventId;
            }
            $evStmt = $pdo->prepare("SELECT * FROM events WHERE $evWhere ORDER BY event_date DESC, id DESC");
            $evStmt->execute($evParams);
            $events = $evStmt->fetchAll();

            $eventReports = [];
            $grandTicketIncome = 0.0;
            $grandOtherIncome = 0.0;
            $grandExpense = 0.0;
            $grandPending = 0.0;
            $methodTotals = [];

            foreach ($events as $ev) {
                $eid = (int)$ev['id'];
                $pStmt = $pdo->prepare('
                    SELECT ep.*,
                           COALESCE(p.full_name, ep.external_name) as participant_name,
                           COALESCE(p.email, ep.external_email) as participant_email,
                           COALESCE(p.phone, ep.external_phone) as participant_phone
                    FROM event_participants ep
                    LEFT JOIN members m ON m.id = ep.member_id
                    LEFT JOIN persons p ON p.id = m.person_id
                    WHERE ep.event_id = ? AND ep.organization_id = ?
                    ORDER BY ep.registered_at DESC
                ');
                $pStmt->execute([$eid, $orgId]);
                $parts = $pStmt->fetchAll();

                $tIncome = 0.0;
                $tPending = 0.0;
                $paidCount = 0;
                $freeCount = 0;
                foreach ($parts as $pt) {
                    $amt = (float)$pt['amount'];
                    $pm = $pt['payment_method'] ?: 'free';
                    if ($pt['payment_status'] === 'lunas') {
                        $tIncome += $amt;
                        $paidCount++;
                        if (!isset($methodTotals[$pm])) $methodTotals[$pm] = ['count' => 0, 'total' => 0.0];
                        $methodTotals[$pm]['count']++;
                        $methodTotals[$pm]['total'] += $amt;
                    } elseif ($pt['payment_status'] === 'gratis' && $pt['status'] === 'disetujui') {
                        $freeCount++;
                    } elseif (in_array($pt['payment_status'], ['menunggu', 'menunggu_verifikasi'], true)) {
                        $tPending += $amt;
                    }
                }

                $fStmt = $pdo->prepare('
                    SELECT * FROM finances
                    WHERE event_id = ? AND organization_id = ? AND status = "verified"
                    ORDER BY transaction_date DESC, id DESC
                ');
                $fStmt->execute([$eid, $orgId]);
                $finRows = $fStmt->fetchAll();

                $otherInc = 0.0;
                $expTotal = 0.0;
                foreach ($finRows as $fr) {
                    if ($fr['transaction_type'] === 'income' && empty($fr['event_participant_id'])) {
                        $otherInc += (float)$fr['amount'];
                    } elseif ($fr['transaction_type'] === 'expense') {
                        $expTotal += (float)$fr['amount'];
                    }
                }

                $net = ($tIncome + $otherInc) - $expTotal;
                $grandTicketIncome += $tIncome;
                $grandOtherIncome += $otherInc;
                $grandExpense += $expTotal;
                $grandPending += $tPending;

                $eventReports[] = [
                    'event_id' => $eid,
                    'title' => $ev['title'],
                    'event_date' => $ev['event_date'],
                    'type' => $ev['type'],
                    'price' => (float)$ev['price'],
                    'total_participants' => count($parts),
                    'paid_count' => $paidCount,
                    'free_count' => $freeCount,
                    'ticket_income' => $tIncome,
                    'pending_income' => $tPending,
                    'other_income' => $otherInc,
                    'total_expense' => $expTotal,
                    'net_balance' => $net,
                    'participants' => $parts,
                    'finances' => $finRows
                ];
            }

            jsonResponse([
                'success' => true,
                'summary' => [
                    'total_events' => count($eventReports),
                    'ticket_income' => $grandTicketIncome,
                    'other_income' => $grandOtherIncome,
                    'total_expense' => $grandExpense,
                    'pending_income' => $grandPending,
                    'net_balance' => ($grandTicketIncome + $grandOtherIncome) - $grandExpense,
                    'by_method' => $methodTotals
                ],
                'events' => $eventReports
            ]);
            break;

        default:
            jsonError('Aksi API tidak ditemukan: ' . $action, 404);
            break;
    }
} catch (PDOException $e) {
    error_log('[ORMAWA DB ERROR] ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    $debug = (getenv('ORMAWA_DEBUG') ?: 'false') === 'true';
    jsonError($debug ? ('Database Error: ' . $e->getMessage()) : 'Terjadi kesalahan sistem database. Silakan hubungi administrator.', 500);
} catch (Throwable $e) {
    error_log('[ORMAWA SERVER ERROR] ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    $debug = (getenv('ORMAWA_DEBUG') ?: 'false') === 'true';
    jsonError($debug ? ('Server Error: ' . $e->getMessage()) : 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.', 500);
}
