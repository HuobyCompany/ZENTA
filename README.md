# ZENTA — Platform Manajemen Organisasi, Event Ticketing & Keuangan

**ZENTA** adalah aplikasi web progresif (PWA) berbasis SPA (*Single Page Application*) dan PHP REST API + MySQL untuk manajemen organisasi kemahasiswaan/komunitas, pendaftaran & tiket event, presensi multi-metode, toko merchandise, serta pelaporan keuangan terintegrasi.

---

## Fitur Utama (Versi Terbaru)

### 1. Pendaftaran Event, Pembayaran 3-Mode & E-Ticket QR
- **Terbuka untuk Anggota & Umum**: Peserta non-anggota dapat mendaftar event tanpa harus memiliki akun anggota.
- **Event Gratis (Alur A)**: Pendaftaran otomatis disetujui dan **E-Ticket QR Code** langsung terbit seketika (dengan opsi toggle *Butuh Persetujuan Panitia* per event).
- **Event Berbayar (3 Mode Pembayaran Organisasi)**:
  - **WhatsApp Biasa**: Menampilkan rekening/e-wallet & QRIS organisasi, unggah bukti bayar, serta konfirmasi via WhatsApp Pengurus.
  - **WA Business API**: Pengiriman tagihan, kwitansi, dan status E-Ticket otomatis ke WhatsApp peserta.
  - **Payment Gateway**: Integrasi agnostik Midtrans, Xendit, Tripay, dan Duitku (QRIS, Virtual Account, E-Wallet) dengan verifikasi otomatis via *webhook*.
- **Tombol "Tiket Saya" di Halaman Detail Event**: Peserta dapat mencari dan membuka kembali E-Ticket QR atau melanjutkan pembayaran cukup dengan memasukkan **Nomor WhatsApp / Telepon lengkap**.

### 2. Presensi & Gate Check-In Multi-Metode
- **Scan QR Tiket Event**: Validasi keaslian tiket, kecocokan event, status pembayaran (`Lunas` / `Gratis`), dan pencegahan *double check-in*.
- **Scan QR Kartu Anggota**, **Face Recognition** (`face-api.js`), **NFC / RFID**, dan input manual.

### 3. Toko Merchandise & Buku Kas Organisasi
- Katalog produk, checkout multi-item, pelacakan status pesanan (`#/order-status/:code`), dan verifikasi pembayaran 3-mode.
- Buku Kas masuk/keluar operasional, iuran anggota otomatis, serta cetak kwitansi resmi.

### 4. Ekspor Laporan Keuangan (`.xlsx` Multi-Sheet & `.csv`)
- **Halaman Penjualan (`#/admin/pesanan`)**: Filter periode tanggal + ekspor ringkasan keuangan, metode bayar, detail transaksi, dan rekap produk terjual.
- **Halaman Event (`#/admin/kegiatan`)**: Ekspor laporan keuangan seluruh event maupun per-event (pemasukan tiket per metode bayar, pemasukan lain, pengeluaran event, dan saldo bersih).
- **Halaman Buku Kas (`#/admin/kas`)** & **Presensi (`#/admin/kegiatan/presensi/:id`)**: Ekspor CSV/Excel siap pakai.

---

## Instalasi Otomatis 1 Command (Windows & macOS)

Pastikan **Git**, **PHP**, dan **MySQL** (XAMPP / Laragon / Homebrew / MAMP) sudah terpasang dan service MySQL berjalan, lalu jalankan 1 perintah berikut di terminal:

- **Windows (PowerShell):**
  ```powershell
  irm https://raw.githubusercontent.com/HuobyCompany/ZENTA/main/install.ps1 | iex
  ```
- **macOS / Linux (Terminal):**
  ```bash
  curl -fsSL https://raw.githubusercontent.com/HuobyCompany/ZENTA/main/install.sh | bash
  ```

Installer otomatis meng-clone repository, membuat database, mengimpor `database/zenta_clean_schema.sql`, serta mengatur koneksi langsung di `api/config.php`.

---

## Instalasi Manual (Lokal / XAMPP & Hosting)

1. **Siapkan Database**:
   - Buat database MySQL baru (misal: `zenta_db`).
   - Impor file **`database/zenta_clean_schema.sql`** melalui phpMyAdmin atau MySQL CLI. File ini sudah mencakup seluruh tabel terbaru, data awal `dashboard_features`, 1 organisasi default, serta 1 akun Super Admin default:
     - **Email Admin:** `admin@zenta.local`
     - **Password Default:** `admin123` *(wajib segera diganti setelah login pertama)*
2. **Konfigurasi Koneksi Database**:
   - Buka **`api/config.php`** (baris 87–91) dan sesuaikan `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, serta `DB_PASS` langsung di file tersebut. Tidak perlu membuat file `.env` atau `api/env.php` (lihat [DEPLOY.md](DEPLOY.md)).
3. **Akses Aplikasi**:
   - Buka website melalui `https://` (wajib HTTPS agar kamera QR/Face Recognition dan PWA *Install App* berfungsi).

Untuk panduan hosting produksi langkah demi langkah (cPanel, VPS, InfinityFree), silakan baca **[DEPLOY.md](DEPLOY.md)**.
