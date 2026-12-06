#!/usr/bin/env bash
# ZENTA 1-Command Installer (macOS / Linux)
# Jalankan: curl -fsSL https://raw.githubusercontent.com/HuobyCompany/ZENTA/main/install.sh | bash

set -euo pipefail

echo ""
echo "=========================================="
echo "   ZENTA - 1-Command Installer (macOS)    "
echo "=========================================="
echo "Petunjuk: Tekan [Enter] untuk memakai nilai bawaan di dalam [...],"
echo "          atau ketik nilai Anda lalu tekan [Enter]."
echo ""

# 1. Cek Git & PHP
if ! command -v git >/dev/null 2>&1; then
  echo "[ERROR] Git belum terpasang. Install dengan: xcode-select --install atau brew install git"
  exit 1
fi

if ! command -v php >/dev/null 2>&1; then
  echo "[ERROR] PHP belum terpasang. Install dengan: brew install php"
  exit 1
fi

# 2. Cari MySQL CLI (PATH, Homebrew, XAMPP macOS, MAMP)
MYSQL_BIN=""
for candidate in \
  "$(command -v mysql 2>/dev/null || true)" \
  "/opt/homebrew/bin/mysql" \
  "/usr/local/bin/mysql" \
  "/Applications/XAMPP/xamppfiles/bin/mysql" \
  "/Applications/MAMP/Library/bin/mysql"; do
  if [ -n "$candidate" ] && [ -x "$candidate" ]; then
    MYSQL_BIN="$candidate"
    break
  fi
done

if [ -z "$MYSQL_BIN" ]; then
  echo "[ERROR] MySQL CLI tidak ditemukan. Pastikan MySQL / XAMPP / MAMP sudah terpasang."
  exit 1
fi

# 3. Input Konfigurasi (baca dari /dev/tty agar tetap interaktif saat curl | bash)
DEFAULT_DIR="./zenta"
if [ -d "/Applications/XAMPP/htdocs" ]; then
  DEFAULT_DIR="/Applications/XAMPP/htdocs/zenta"
fi

read -r -p "Folder instalasi [$DEFAULT_DIR]: " TARGET_DIR < /dev/tty || true
TARGET_DIR="${TARGET_DIR:-$DEFAULT_DIR}"

if [ -e "$TARGET_DIR" ]; then
  echo "[ERROR] Folder '$TARGET_DIR' sudah ada. Hapus dulu atau pilih nama folder lain."
  exit 1
fi

read -r -p "Database Host [127.0.0.1]: " DB_HOST < /dev/tty || true
DB_HOST="${DB_HOST:-127.0.0.1}"

read -r -p "Database Port [3306]: " DB_PORT < /dev/tty || true
DB_PORT="${DB_PORT:-3306}"

read -r -p "Nama Database [zenta]: " DB_NAME < /dev/tty || true
DB_NAME="${DB_NAME:-zenta}"

read -r -p "Username MySQL [root]: " DB_USER < /dev/tty || true
DB_USER="${DB_USER:-root}"

read -r -s -p "Password MySQL (langsung tekan [Enter] jika tanpa password): " DB_PASS < /dev/tty || true
echo ""

# 4. Clone Repository ZENTA
echo ""
echo "[1/3] Mengunduh ZENTA dari GitHub..."
git clone --depth 1 https://github.com/HuobyCompany/ZENTA.git "$TARGET_DIR"

# 5. Buat Database & Impor SQL
echo "[2/3] Membuat database '$DB_NAME' & mengimpor skema..."
SQL_FILE="$TARGET_DIR/database/zenta_clean_schema.sql"
if [ ! -f "$SQL_FILE" ]; then
  echo "[ERROR] File $SQL_FILE tidak ditemukan."
  exit 1
fi

MYSQL_ARGS=(-h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER")
if [ -n "$DB_PASS" ]; then
  MYSQL_ARGS+=(-p"$DB_PASS")
fi

"$MYSQL_BIN" "${MYSQL_ARGS[@]}" -e "CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
"$MYSQL_BIN" "${MYSQL_ARGS[@]}" "$DB_NAME" < "$SQL_FILE"

# 6. Update api/config.php langsung (tanpa membuat .env atau api/env.php)
echo "[3/3] Mengonfigurasi api/config.php..."
php -r '
$cfg = $argv[1];
$c = file_get_contents($cfg);
$replacements = [
  "ORMAWA_DB_HOST" => $argv[2],
  "ORMAWA_DB_PORT" => $argv[3],
  "ORMAWA_DB_NAME" => $argv[4],
  "ORMAWA_DB_USER" => $argv[5],
  "ORMAWA_DB_PASS" => $argv[6],
];
foreach ($replacements as $envKey => $val) {
  $const = str_replace("ORMAWA_", "", $envKey);
  $escaped = addslashes($val);
  $c = preg_replace(
    "/define\(\x27" . $const . "\x27,\s*\(string\)\\\$env\(\x27" . $envKey . "\x27,\s*\x27[^\x27]*\x27\)\);/",
    "define(\x27" . $const . "\x27, (string)\$env(\x27" . $envKey . "\x27, \x27" . $escaped . "\x27));",
    $c
  );
}
file_put_contents($cfg, $c);
' "$TARGET_DIR/api/config.php" "$DB_HOST" "$DB_PORT" "$DB_NAME" "$DB_USER" "$DB_PASS"

echo ""
echo "=========================================="
echo "   INSTALASI ZENTA SELESAI!               "
echo "=========================================="
echo "Folder   : $TARGET_DIR"
echo "Database : $DB_NAME ($DB_HOST:$DB_PORT)"
echo "Jalankan : cd \"$TARGET_DIR\" && php -S localhost:8000"
echo ""
echo "Login Super Admin Default (#/masuk -> tab Pengurus):"
echo "  Email    : admin@zenta.local"
echo "  Password : admin123"
echo "  (Wajib segera ganti password setelah login pertama)"
echo ""
