# Panduan Hosting & Deployment — ZENTA

Panduan langkah demi langkah untuk mengunggah dan mengaktifkan platform **ZENTA** di server hosting produksi (cPanel, Shared Hosting, Cloud VPS, dsb.).

---

## 1. Persyaratan Server (Server Requirements)

Pastikan lingkungan hosting Anda memenuhi kriteria berikut:
- **Web Server:** Apache 2.4+ dengan modul `mod_rewrite` dan `mod_headers` aktif.
- **PHP:** Versi 8.1, 8.2, atau 8.3 (dengan ekstensi: `pdo_mysql`, `curl`, `fileinfo`, `gd`/`imagick`, `json`, `mbstring`).
- **Database:** MySQL 5.7+ atau MariaDB 10.4+ (mendukung `utf8mb4`).
- **Sertifikat SSL (HTTPS):** **Wajib Aktif** (Free SSL / Let's Encrypt).
  > Browser modern (Google Chrome, Safari iOS) **memblokir total akses kamera** jika website tidak dibuka melalui protokol `https://`. Fitur **Presensi Wajah (Face Recognition)** dan **Pemindai QR Kamera** tidak akan berfungsi tanpa HTTPS.

---

## 2. Langkah Impor Database MySQL

1. Buat database baru di cPanel / phpMyAdmin (misal: `zenta_db`).
2. Buat user database baru dan berikan hak akses penuh (**ALL PRIVILEGES**) ke database tersebut.
3. Impor **1 file skema bersih** berikut melalui phpMyAdmin:
   - **`database/zenta_clean_schema.sql`**
   > File ini sudah berisi seluruh struktur tabel terbaru (termasuk modul Event Ticketing, 3-Mode Payment, Presensi Tiket, Toko, Keuangan), data awal `dashboard_features`, 1 organisasi default, serta **1 akun Super Admin default** (`admin@zenta.local` / password: `admin123` — segera ganti setelah login pertama).

---

## 3. Konfigurasi Koneksi Database (`api/config.php`)

Buka file **`api/config.php`** (sekitar baris 87–91), lalu ubah nilai default `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, dan `DB_PASS` sesuai data database hosting Anda:

```php
define('DB_HOST', (string)$env('ORMAWA_DB_HOST', 'localhost'));
define('DB_PORT', (string)$env('ORMAWA_DB_PORT', '3306'));
define('DB_NAME', (string)$env('ORMAWA_DB_NAME', 'nama_database_anda'));
define('DB_USER', (string)$env('ORMAWA_DB_USER', 'user_database_anda'));
define('DB_PASS', (string)$env('ORMAWA_DB_PASS', 'password_database_anda'));
```

### Opsional: Pakai `api/env.php` (Tanpa Mengubah `api/config.php`)
Jika Anda tidak ingin mengubah `api/config.php` langsung (misalnya agar aman saat `git pull`), buat file `api/env.php` (otomatis diprioritaskan oleh `appEnv()` di `api/config.php` dan dilindungi oleh `api/.htaccess`):
```php
<?php
return [
    'ORMAWA_DB_HOST' => 'localhost',
    'ORMAWA_DB_PORT' => '3306',
    'ORMAWA_DB_NAME' => 'nama_database_anda',
    'ORMAWA_DB_USER' => 'user_database_anda',
    'ORMAWA_DB_PASS' => 'password_database_anda',
    'ORMAWA_ENV'     => 'production',
];
```

---

## 4. Optimasi & Catatan Shared Hosting

- **Folder `uploads/`:** Pastikan izin folder `uploads/` beserta subfoldernya (`articles`, `banners`, `event_proofs`, `favicon`, `letters`, `logos`, `members`, `proofs`) dapat ditulis oleh PHP (`755`). Jangan menempatkan `.htaccess` di dalam subfolder `uploads/` pada shared hosting ketat seperti InfinityFree.
- **Cache Model AI (6.7 MB):** Aturan `.htaccess` otomatis menerapkan `Cache-Control: 1 tahun` untuk file shard model AI di `assets/models/`.
- **Resolusi Path Otomatis:** Aplikasi mendeteksi lokasi URL secara dinamis, bekerja baik di root domain (`https://zenta.id/`) maupun subfolder (`https://kampus.ac.id/zenta/`).
- **Auto-Cleanup Kamera:** Kamera otomatis dimatikan setiap kali pengguna berpindah halaman.

---

## 5. Checklist Verifikasi Setelah Deploy

- [ ] **Buka Website:** Akses `https://domainanda.com` → halaman beranda muncul tanpa galat.
- [ ] **Uji Proteksi Direktori:** Buka `https://domainanda.com/src/` atau `https://domainanda.com/api/drivers/` → tidak menampilkan daftar file direktori.
- [ ] **Uji Login Admin:** Masuk ke `#/masuk` (tab Pengurus/Admin) untuk memeriksa autentikasi.
- [ ] **Uji Pendaftaran & E-Ticket Event:** Daftar event gratis/berbayar dari halaman publik, cek tombol **Tiket Saya** di detail event, dan uji scan QR Tiket di `#/admin/kegiatan/presensi/:id`.
- [ ] **Uji Ekspor Keuangan:** Uji tombol **Export Keuangan (.xlsx)** di halaman `#/admin/pesanan` dan `#/admin/kegiatan`.
- [ ] **Uji Kamera & PWA:** Pastikan kamera menyala di `https://` dan `manifest.webmanifest` + `sw.js` aktif di Chrome DevTools → Application.
