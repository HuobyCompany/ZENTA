# ZENTA 1-Command Installer (Windows PowerShell)
# Jalankan: irm https://raw.githubusercontent.com/HuobyCompany/ZENTA/main/install.ps1 | iex

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "   ZENTA - 1-Command Installer (Windows)  " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Petunjuk: Tekan [Enter] untuk memakai nilai bawaan di dalam [...]," -ForegroundColor DarkGray
Write-Host "          atau ketik nilai Anda lalu tekan [Enter]." -ForegroundColor DarkGray
Write-Host ""

# 1. Cek Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Git belum terpasang. Silakan install Git terlebih dahulu: https://git-scm.com/download/win" -ForegroundColor Red
    return
}

# 2. Cari MySQL CLI (PATH, XAMPP, Laragon)
$mysqlExe = $null
if (Get-Command mysql -ErrorAction SilentlyContinue) {
    $mysqlExe = (Get-Command mysql).Source
} elseif (Test-Path "C:\xampp\mysql\bin\mysql.exe") {
    $mysqlExe = "C:\xampp\mysql\bin\mysql.exe"
} else {
    $laragonMysql = Get-ChildItem "C:\laragon\bin\mysql\*\bin\mysql.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($laragonMysql) { $mysqlExe = $laragonMysql.FullName }
}

if (-not $mysqlExe) {
    Write-Host "[ERROR] MySQL CLI tidak ditemukan (pastikan XAMPP/MySQL sudah terpasang)." -ForegroundColor Red
    return
}

# 3. Input Konfigurasi (Enter untuk pakai default)
$defaultDir = if (Test-Path "C:\xampp\htdocs") { "C:\xampp\htdocs\zenta" } else { Join-Path $PWD "zenta" }
$targetDir = Read-Host "Folder instalasi [$defaultDir]"
if ([string]::IsNullOrWhiteSpace($targetDir)) { $targetDir = $defaultDir }

if (Test-Path $targetDir) {
    Write-Host "[ERROR] Folder '$targetDir' sudah ada. Hapus dulu atau pilih nama folder lain." -ForegroundColor Red
    return
}

$dbHost = Read-Host "Database Host [127.0.0.1]"
if ([string]::IsNullOrWhiteSpace($dbHost)) { $dbHost = "127.0.0.1" }

$dbPort = Read-Host "Database Port [3306]"
if ([string]::IsNullOrWhiteSpace($dbPort)) { $dbPort = "3306" }

$dbName = Read-Host "Nama Database [zenta]"
if ([string]::IsNullOrWhiteSpace($dbName)) { $dbName = "zenta" }

$dbUser = Read-Host "Username MySQL [root]"
if ([string]::IsNullOrWhiteSpace($dbUser)) { $dbUser = "root" }

$dbPass = Read-Host "Password MySQL (langsung tekan [Enter] jika tanpa password)"

# 4. Clone Repository ZENTA
Write-Host ""
Write-Host "[1/3] Mengunduh ZENTA dari GitHub..." -ForegroundColor Yellow
try {
    git clone --depth 1 https://github.com/HuobyCompany/ZENTA.git $targetDir
    if ($LASTEXITCODE -ne 0) { throw "clone failed" }
} catch {
    Write-Host "Mencoba ulang dengan SSL OpenSSL backend..." -ForegroundColor DarkYellow
    git -c http.sslBackend=openssl clone --depth 1 https://github.com/HuobyCompany/ZENTA.git $targetDir
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Gagal meng-clone repository ZENTA." -ForegroundColor Red
        return
    }
}

# 5. Buat Database & Impor SQL
Write-Host "[2/3] Membuat database '$dbName' & mengimpor skema..." -ForegroundColor Yellow
$sqlFile = Join-Path $targetDir "database\zenta_clean_schema.sql"
if (-not (Test-Path $sqlFile)) {
    Write-Host "[ERROR] File $sqlFile tidak ditemukan." -ForegroundColor Red
    return
}

$mysqlArgs = @("-h", $dbHost, "-P", $dbPort, "-u", $dbUser)
if (-not [string]::IsNullOrEmpty($dbPass)) {
    $mysqlArgs += "-p$dbPass"
}

& $mysqlExe @mysqlArgs -e "CREATE DATABASE IF NOT EXISTS ``$dbName`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Gagal membuat database. Pastikan MySQL sudah berjalan di XAMPP/Laragon dan kredensial benar." -ForegroundColor Red
    return
}

# Impor SQL via cmd redirection agar cepat & aman untuk UTF-8
$passFlag = if ([string]::IsNullOrEmpty($dbPass)) { "" } else { "-p`"$dbPass`"" }
cmd /c "`"$mysqlExe`" -h $dbHost -P $dbPort -u $dbUser $passFlag `"$dbName`" < `"$sqlFile`""
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Gagal mengimpor database SQL." -ForegroundColor Red
    return
}

# 6. Update api/config.php langsung (tanpa membuat .env atau api/env.php)
Write-Host "[3/3] Mengonfigurasi api/config.php..." -ForegroundColor Yellow
$configPath = Join-Path $targetDir "api\config.php"
$configText = Get-Content -Path $configPath -Raw -Encoding UTF8
$configText = $configText -replace "define\('DB_HOST',\s*\(string\)\$env\('ORMAWA_DB_HOST',\s*'[^']*'\)\);", "define('DB_HOST', (string)`$env('ORMAWA_DB_HOST', '$dbHost'));"
$configText = $configText -replace "define\('DB_PORT',\s*\(string\)\$env\('ORMAWA_DB_PORT',\s*'[^']*'\)\);", "define('DB_PORT', (string)`$env('ORMAWA_DB_PORT', '$dbPort'));"
$configText = $configText -replace "define\('DB_NAME',\s*\(string\)\$env\('ORMAWA_DB_NAME',\s*'[^']*'\)\);", "define('DB_NAME', (string)`$env('ORMAWA_DB_NAME', '$dbName'));"
$configText = $configText -replace "define\('DB_USER',\s*\(string\)\$env\('ORMAWA_DB_USER',\s*'[^']*'\)\);", "define('DB_USER', (string)`$env('ORMAWA_DB_USER', '$dbUser'));"
$configText = $configText -replace "define\('DB_PASS',\s*\(string\)\$env\('ORMAWA_DB_PASS',\s*'[^']*'\)\);", "define('DB_PASS', (string)`$env('ORMAWA_DB_PASS', '$dbPass'));"
Set-Content -Path $configPath -Value $configText -Encoding UTF8 -NoNewline

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "   INSTALASI ZENTA SELESAI!               " -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green
Write-Host "Folder   : $targetDir"
Write-Host "Database : $dbName ($dbHost`:$dbPort)"
if ($targetDir -like "*\htdocs\*") {
    $sub = ($targetDir -split "\\htdocs\\")[-1].Replace("\", "/")
    Write-Host "Akses    : http://localhost/$sub/ (atau https://localhost/$sub/)" -ForegroundColor Cyan
} else {
    Write-Host "Jalankan : cd `"$targetDir`"; php -S localhost:8000" -ForegroundColor Cyan
}
Write-Host ""
Write-Host "Login Super Admin Default (#/masuk -> tab Pengurus):" -ForegroundColor White
Write-Host "  Email    : admin@zenta.local"
Write-Host "  Password : admin123"
Write-Host "  (Wajib segera ganti password setelah login pertama)" -ForegroundColor DarkGray
Write-Host ""
