# ZENTA — Zone for Engagement, Network & Team Activity

**ZENTA** adalah platform digital terintegrasi berbasis *Progressive Web Application* (PWA) yang dirancang untuk mempermudah pengelolaan organisasi kemahasiswaan melalui satu sistem yang menghubungkan pengurus, anggota, kegiatan, dan administrasi organisasi.

Proyek ini menghadirkan ekosistem terpusat untuk manajemen anggota dan kepengurusan, pengelolaan kegiatan & E-Ticket, presensi menggunakan QR Code, pengenalan wajah (Face ID) dan NFC, pengelolaan keuangan, persuratan, kewirausahaan, serta dokumentasi organisasi sehingga tata kelola menjadi lebih efektif, transparan, dan terstruktur.

---

## Panduan & Daftar Fitur Lengkap

### 1. Publik & Anggota
- **Beranda Publik, Profil & Struktur Organisasi** (`#/`, `#/tentang`, `#/struktur`, `#/kas`):
  Wajah digital resmi organisasi yang dapat diakses tanpa login: identitas, logo, banner sampul, visi-misi, media sosial, struktur pengurus per periode, serta transparansi kas publik.
- **Portal Anggota, KTA Digital & Presensi** (`#/masuk`, `#/anggota`, `#/anggota/kartu`, `#/anggota/absen`, `#/anggota/pengaturan`, `#/anggota/data-diri`):
  Ruang khusus anggota untuk mengakses KTA 3D interaktif (ketuk kartu untuk membalik ke sisi QR Code), presensi mandiri (QR, Face ID, NFC), tagihan kas pribadi, rekam jejak kepanitiaan, dan pengajuan pembaruan data diri.

### 2. Keuangan & Kesekretariatan
- **Buku Kas, Kwitansi Digital & Penagihan Iuran** (`#/admin/kas`, `#/admin/kas-tagihan`, `#/admin/kas/tagihan/otomatis`, `#/admin/kas-pengaturan`):
  Pengelolaan arus kas real-time dengan lampiran bukti dan kwitansi PDF 20 digit, penerbitan tagihan anggota (manual/jadwal otomatis), verifikasi bukti transfer, serta pengaturan 3 metode pembayaran aktif (**WhatsApp Biasa**, **WA Business API**, atau **Payment Gateway** Midtrans/Xendit/Tripay/Duitku).
- **Kesekretariatan & Arsip Surat Masuk / Keluar** (`#/admin/surat`, `#/admin/surat/upload`):
  Penyimpanan digital arsip surat resmi (nomor surat, perihal, tanggal, instansi pengirim/tujuan, dan lampiran PDF).

### 3. Kegiatan & SDM
- **Manajemen Kegiatan, E-Ticket QR, Kepanitiaan & Presensi Live** (`#/admin/kegiatan`, `#/admin/kepanitiaan`, `#/admin/kegiatan/presensi/:id`, `#/kegiatan`):
  - Mendukung pendaftaran peserta anggota maupun umum (tanpa akun), **Alur A** untuk event gratis (otomatis disetujui & QR Tiket langsung terbit, dengan opsi toggle *Butuh Persetujuan Panitia*), serta pembayaran 3-mode untuk event berbayar.
  - Tombol **"Tiket Saya"** di halaman Detail Kegiatan untuk membuka kembali E-Ticket QR menggunakan **Nomor WhatsApp / Telepon lengkap**.
  - Pengelolaan panitia pelaksana dan akses **Operator Scanner Panitia**, pemindai presensi multi-metode (QR Tiket Event dengan validasi lunas/gratis & anti-duplikat, QR KTA, Face ID, NFC), serta ekspor rekap absensi dan laporan keuangan event (`.xlsx` & `.csv`).
- **Manajemen Anggota, Verifikasi Profil & Form Builder Pendaftaran** (`#/admin/anggota`, `#/admin/form-pendaftaran`, `#/gabung`):
  Pengelolaan data induk anggota, ekspor CSV, persetujuan pengajuan perubahan profil, serta penyusunan formulir *open recruitment* dinamis.
- **Struktur Pengurus & Manajemen Periode** (`#/admin/struktur`, `#/struktur`):
  Hierarki kabinet, divisi/biro, jabatan, penempatan pengurus inti, dan arsip lintas periode.

### 4. Toko & Media
- **Toko Merchandise, Katalog Produk & Pesanan Masuk** (`#/admin/produk`, `#/admin/pesanan`, `#/market`, `#/order-status`):
  Etalase penjualan atribut/merchandise (Ready Stock / Pre-Order), keranjang & checkout, verifikasi pembayaran 3-mode, pelacakan status pesanan, pembukuan otomatis ke Buku Kas, serta ekspor laporan keuangan penjualan (`.xlsx` multi-sheet & `.csv`).
- **Pengumuman, Artikel Berita & Galeri Dokumentasi** (`#/admin/pengumuman`, `#/admin/artikel`, `#/admin/galeri`):
  Publikasi pengumuman (terhubung ke lonceng notifikasi), artikel berita (Draft/Published), dan album galeri dokumentasi.

### 5. Pengaturan & Sistem
- **Pengaturan Organisasi, Tema & Hak Akses Admin (RBAC)** (`#/admin/organisasi`, `#/admin/tema`, `#/admin/users`, `#/admin/panduan`):
  Konfigurasi identitas, kamus istilah, aktivasi fitur publik, kustomisasi palet warna & pratinjau langsung, pembagian hak akses admin per divisi (RBAC), serta halaman Panduan Sistem terpadu (`#/admin/panduan`).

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

Installer otomatis meng-clone repository, membuat database, mengimpor `database/zenta_clean_schema.sql`, serta mengatur koneksi langsung di `api/config.php` (tanpa membuat `.env` atau `api/env.php`).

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
