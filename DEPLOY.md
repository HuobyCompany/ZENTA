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

## 3. Konfigurasi Database & Environment

Konfigurasi database diatur melalui environment variable agar aman dan tidak membocorkan kata sandi.

### Opsi A: cPanel / Shared Hosting (Melalui `.htaccess`)
Buka file `.htaccess` di root folder hosting Anda, hapus tanda pagar (`#`) pada bagian environment, dan sesuaikan dengan data database hosting Anda:

```apache
SetEnv ORMAWA_DB_HOST localhost
SetEnv ORMAWA_DB_PORT 3306
SetEnv ORMAWA_DB_NAME nama_database_cpanel
SetEnv ORMAWA_DB_USER user_database_cpanel
SetEnv ORMAWA_DB_PASS password_user_database
SetEnv ORMAWA_ENV production
SetEnv ORMAWA_ALLOWED_ORIGINS https://domainanda.com
```

### Opsi B: VPS (Nginx / Apache / Systemd)
Set variabel lingkungan di file `/etc/environment` atau pada blok konfigurasi virtual host:
```bash
export ORMAWA_DB_HOST="127.0.0.1"
export ORMAWA_DB_NAME="zenta_prod"
export ORMAWA_DB_USER="zenta_user"
export ORMAWA_DB_PASS="KatasandiKuatAnda"
export ORMAWA_ENV="production"
```

### Opsi C: InfinityFree / Hosting yang Menonaktifkan `SetEnv` di `.htaccess`
Buat file `api/env.php` (file ini otomatis dilindungi oleh `api/.htaccess` agar tidak bisa diakses publik):
```php
<?php
return [
    'ORMAWA_DB_HOST' => 'sqlXXX.infinityfree.com',
    'ORMAWA_DB_PORT' => '3306',
    'ORMAWA_DB_NAME' => 'if0_XXXXXXXX_zenta',
    'ORMAWA_DB_USER' => 'if0_XXXXXXXX',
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
