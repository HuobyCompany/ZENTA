/**
 * ZENTA (Zone for Engagement, Network & Team Activity)
 * Halaman Panduan Penggunaan Sistem Terpadu (#/admin/panduan)
 * Menjelaskan konsep ZENTA, seluruh fitur yang tersedia, cara penggunaan yang baik dan benar,
 * serta tautan langsung menuju setiap halaman fitur.
 */
import { escapeHtml } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { refreshIcons } from '../../core/icons.js';
import { getAcademicLabels } from '../../core/education-presets.js';

let _activeCategory = 'all';

const GUIDE_CATEGORIES = [
  { id: 'all', label: 'Semua Fitur' },
  { id: 'publik', label: 'Publik & Anggota' },
  { id: 'keuangan', label: 'Keuangan & Surat' },
  { id: 'kegiatan', label: 'Kegiatan & SDM' },
  { id: 'media', label: 'Toko & Media' },
  { id: 'sistem', label: 'Pengaturan & Sistem' }
];

function buildGuideItems(org) {
  const shortName = org?.meta?.shortName || 'Organisasi';
  const acad = getAcademicLabels(org);
  const memberTypeLower = acad.member_type_label.toLowerCase();
  const instLower = acad.institution_label.toLowerCase();

  return [
    {
      id: 'publik-profil',
      category: 'publik',
      badge: 'Publik',
      badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
      icon: 'globe',
      title: 'Beranda Publik, Profil & Struktur Organisasi',
      summary: `Wajah digital resmi ${shortName} yang dapat diakses ${memberTypeLower}, ${acad.isSchool ? 'guru/pembina' : 'dosen'}, dan masyarakat umum tanpa login.`,
      steps: [
        'Pastikan identitas organisasi, logo, banner sampul, visi-misi, dan media sosial sudah dilengkapi di menu Pengaturan Organisasi.',
        'Perbarui daftar pengurus dan divisi per periode pada menu Struktur Pengurus agar tampil otomatis di halaman Struktur & Beranda.',
        'Gunakan halaman Transparansi Kas Publik agar saldo kas organisasi dapat dipantau secara akuntabel oleh seluruh anggota.'
      ],
      tips: 'Gunakan foto banner berasio lanskap agar tampilan header profil di HP maupun PC tetap tajam dan tidak terpotong.',
      links: [
        { label: 'Buka Beranda', href: '#/', icon: 'home', feature: null },
        { label: 'Profil & Visi Misi', href: '#/tentang', icon: 'info', feature: null },
        { label: 'Struktur Pengurus', href: '#/struktur', icon: 'network', feature: null },
        { label: 'Kas Publik', href: '#/kas', icon: 'wallet', feature: null }
      ]
    },
    {
      id: 'portal-anggota',
      category: 'publik',
      badge: 'Anggota',
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: 'user-check',
      title: 'Portal Anggota, KTA Digital & Presensi (QR, Face ID & NFC)',
      summary: 'Ruang khusus anggota untuk mengakses KTA 3D, presensi kegiatan, tagihan kas pribadi, dan rekam jejak kepanitiaan.',
      steps: [
        `Anggota masuk melalui Portal Masuk (#/masuk) menggunakan Nomor Anggota / ${acad.student_id_label} / No. HP dan PIN 6 digit.`,
        'Buka Kartu Anggota (#/anggota/kartu) untuk melihat KTA digital interaktif (ketuk kartu untuk membalik ke sisi QR Code).',
        'Aktifkan pengenalan wajah (Face ID) di menu Presensi & Kehadiran (#/anggota/absen) atau Pengaturan Akun (#/anggota/pengaturan) agar dapat melakukan presensi mandiri maupun scan oleh panitia.',
        `Jika ada perubahan nama, ${acad.student_id_label}, ${acad.faculty_label.toLowerCase()}, ${acad.major_label.toLowerCase()}, atau nomor HP, ajukan pembaruan di Data Diri (#/anggota/data-diri) agar diverifikasi admin.`
      ],
      tips: 'Saat mendaftarkan wajah (Face ID), pastikan pencahayaan cukup dan tidak memakai masker/kacamata gelap agar akurasi pengenalan wajah optimal.',
      links: [
        { label: 'Portal Masuk', href: '#/masuk', icon: 'log-in', feature: null },
        { label: 'Pusat Anggota', href: '#/anggota', icon: 'user', feature: null },
        { label: 'Presensi & Face ID', href: '#/anggota/absen', icon: 'scan-face', feature: null },
        { label: 'Pengaturan Akun', href: '#/anggota/pengaturan', icon: 'settings', feature: null }
      ]
    },
    {
      id: 'keuangan-kas',
      category: 'keuangan',
      badge: 'Keuangan',
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
      icon: 'wallet',
      title: 'Buku Kas, Kwitansi Digital & Penagihan Iuran',
      summary: 'Pengelolaan arus kas organisasi secara real-time, penerbitan tagihan anggota (manual/otomatis), dan verifikasi bukti transfer.',
      steps: [
        'Catat setiap pemasukan dan pengeluaran operasional segera setelah transaksi terjadi di Buku Kas (#/admin/kas) lengkap dengan lampiran nota/bukti.',
        'Gunakan menu Penagihan & Iuran (#/admin/kas-tagihan) untuk menerbitkan tagihan ke seluruh atau sebagian anggota, atau atur Jadwal Tagihan Otomatis.',
        'Periksa tab verifikasi pembayaran secara berkala untuk menyetujui (ACC) atau menolak bukti transfer yang diunggah anggota.',
        'Atur metode pembayaran aktif (WhatsApp Manual, WhatsApp Business API, atau Payment Gateway), nomor rekening, QRIS, dan kontak WhatsApp bendahara di Setting Pembayaran.'
      ],
      tips: 'Setiap transaksi dan pembayaran lunas otomatis menghasilkan nomor kwitansi resmi 20 digit yang dapat diunduh dalam format PDF.',
      links: [
        { label: 'Buku Kas & Kwitansi', href: '#/admin/kas', icon: 'wallet', feature: 'kas' },
        { label: 'Penagihan & Iuran', href: '#/admin/kas-tagihan', icon: 'receipt', feature: 'kas' },
        { label: 'Tagihan Otomatis', href: '#/admin/kas/tagihan/otomatis', icon: 'clock', feature: 'kas' },
        { label: 'Setting Pembayaran', href: '#/admin/kas-pengaturan', icon: 'settings', feature: 'kas' }
      ]
    },
    {
      id: 'kesekretariatan-surat',
      category: 'keuangan',
      badge: 'Sekretariat',
      badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: 'file-text',
      title: 'Kesekretariatan & Arsip Surat Masuk / Keluar',
      summary: 'Penyimpanan digital arsip surat resmi organisasi agar mudah dicari dan terdokumentasi rapi lintas periode.',
      steps: [
        'Buka Arsip Surat (#/admin/surat) lalu tekan tombol (+) untuk mengunggah surat baru.',
        'Pilih jenis surat (Surat Masuk atau Surat Keluar), isi nomor surat resmi, perihal, tanggal, dan instansi pengirim/tujuan.',
        'Lampirkan berkas dokumen PDF surat asli agar pengurus lain dapat mengunduh atau memeriksa arsip kapan saja.'
      ],
      tips: 'Gunakan format penomoran surat yang konsisten agar pencarian berdasarkan nomor atau perihal lebih cepat.',
      links: [
        { label: 'Arsip Surat', href: '#/admin/surat', icon: 'file-text', feature: 'surat' },
        { label: 'Upload Surat Baru', href: '#/admin/surat/upload', icon: 'upload-cloud', feature: 'surat' }
      ]
    },
    {
      id: 'kegiatan-presensi',
      category: 'kegiatan',
      badge: 'Kegiatan',
      badgeColor: 'bg-violet-50 text-violet-700 border-violet-200',
      icon: 'calendar',
      title: 'Manajemen Kegiatan, Kepanitiaan & Presensi Live (QR, Face ID, NFC)',
      summary: 'Kelola program kerja dan acara dari pendaftaran peserta, E-Ticket, struktur panitia, hingga presensi multi-metode.',
      steps: [
        'Buat agenda baru di Kegiatan & Absensi (#/admin/kegiatan) dengan menentukan kategori (Program Kerja / Kegiatan), jadwal, lokasi, kuota, dan biaya (Gratis / Berbayar).',
        'Atur panitia pelaksana di menu Kepanitiaan (#/admin/kepanitiaan) dan centang akses Operator Scanner Panitia untuk anggota yang bertugas.',
        'Saat hari-H acara, buka Presensi Live (#/admin/kegiatan/presensi) untuk memindai QR Code tiket/KTA, pengenalan wajah (Face ID), atau kartu NFC peserta.',
        'Ekspor rekap kehadiran dan laporan keuangan event ke format Excel (.xlsx) atau CSV setelah kegiatan selesai.'
      ],
      tips: 'Aktifkan akses Operator Scanner hanya untuk panitia inti/sekretaris acara agar keamanan data presensi tetap terjaga.',
      links: [
        { label: 'Kegiatan & Absensi', href: '#/admin/kegiatan', icon: 'calendar', feature: 'kegiatan' },
        { label: 'Kepanitiaan Proker', href: '#/admin/kepanitiaan', icon: 'users-round', feature: 'kegiatan' },
        { label: 'Jadwal Publik', href: '#/kegiatan', icon: 'calendar-days', feature: null }
      ]
    },
    {
      id: 'anggota-rekrutmen',
      category: 'kegiatan',
      badge: 'SDM',
      badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
      icon: 'users',
      title: 'Manajemen Anggota, Verifikasi Profil & Form Builder Pendaftaran',
      summary: 'Pusat pendataan anggota aktif, peninjauan pengajuan perubahan profil, serta penyusunan formulir open recruitment.',
      steps: [
        'Kelola data induk anggota (tambah manual, edit jabatan/divisi, atau ekspor CSV) di menu Data Anggota (#/admin/anggota).',
        'Buka tab Verifikasi Data di halaman Data Anggota untuk meninjau (Setujui/Tolak) perubahan profil yang diajukan anggota.',
        `Susun pertanyaan formulir pendaftaran ${memberTypeLower} baru di Form Pendaftaran (#/admin/form-pendaftaran) dan aktifkan sakelar Dibuka saat periode rekrutmen berlangsung.`,
        'Periksa respons pendaftar di tab Respons untuk menyetujui calon anggota menjadi anggota resmi.'
      ],
      tips: 'Pastikan status formulir di Form Builder ditutup kembali setelah masa open recruitment berakhir agar tidak menerima pendaftaran di luar jadwal.',
      links: [
        { label: 'Data Anggota & Verifikasi', href: '#/admin/anggota', icon: 'users', feature: 'anggota' },
        { label: 'Form Builder Pendaftaran', href: '#/admin/form-pendaftaran', icon: 'form-input', feature: 'anggota' },
        { label: 'Halaman Gabung Publik', href: '#/gabung', icon: 'user-plus', feature: null }
      ]
    },
    {
      id: 'struktur-pengurus',
      category: 'kegiatan',
      badge: 'Organisasi',
      badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      icon: 'network',
      title: 'Struktur Pengurus & Manajemen Periode',
      summary: 'Menyusun hierarki kabinet, divisi/biro, jabatan, dan penempatan anggota pengurus per periode kepengurusan.',
      steps: [
        'Pilih atau buat Periode Kepengurusan aktif di menu Struktur Pengurus (#/admin/struktur).',
        'Tambahkan divisi/departemen baru, lalu buat posisi jabatan di dalam masing-masing divisi.',
        'Tugaskan anggota ke posisi tersebut dan tandai Pengurus Inti agar muncul di bagian sorotan Beranda.'
      ],
      tips: 'Jangan hapus periode lama agar arsip kepengurusan sebelumnya tetap dapat dilihat melalui chip pemilih periode di halaman Struktur Publik.',
      links: [
        { label: 'Kelola Struktur', href: '#/admin/struktur', icon: 'network', feature: 'struktur' },
        { label: 'Lihat Struktur Publik', href: '#/struktur', icon: 'eye', feature: null }
      ]
    },
    {
      id: 'toko-pesanan',
      category: 'media',
      badge: 'Kewirausahaan',
      badgeColor: 'bg-orange-50 text-orange-700 border-orange-200',
      icon: 'shopping-cart',
      title: 'Toko Merchandise, Katalog Produk & Pesanan Masuk',
      summary: 'Etalase penjualan atribut/merchandise organisasi lengkap dengan keranjang, checkout, pelacakan pesanan, dan pembukuan otomatis.',
      steps: [
        'Tambahkan produk baru di Katalog Produk (#/admin/produk), atur harga, stok, foto produk, deskripsi, dan status (Ready Stock / Pre-Order).',
        'Pantau transaksi pembeli di Pesanan Masuk (#/admin/pesanan), periksa bukti transfer pada tab Perlu Verifikasi, lalu klik Konfirmasi Lunas.',
        'Perbarui status pesanan secara bertahap (Diproses → Dikirim / Siap Diambil → Selesai) agar pembeli dapat memantaunya di halaman Lacak Pesanan (#/order-status).',
        'Ekspor laporan penjualan ke Excel (.xlsx) atau CSV dengan filter rentang tanggal.'
      ],
      tips: 'Pesanan yang dikonfirmasi lunas otomatis tercatat sebagai pemasukan di Buku Kas dan menerbitkan kwitansi digital 20 digit.',
      links: [
        { label: 'Katalog Produk', href: '#/admin/produk', icon: 'package', feature: 'produk' },
        { label: 'Pesanan Masuk', href: '#/admin/pesanan', icon: 'shopping-cart', feature: 'produk' },
        { label: 'Etalase Toko Publik', href: '#/market', icon: 'store', feature: null },
        { label: 'Lacak Pesanan', href: '#/order-status', icon: 'package-search', feature: null }
      ]
    },
    {
      id: 'media-informasi',
      category: 'media',
      badge: 'Media',
      badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: 'megaphone',
      title: 'Pengumuman, Artikel Berita & Galeri Dokumentasi',
      summary: `Kanal publikasi informasi resmi, warta ${instLower}, dan arsip foto kegiatan organisasi.`,
      steps: [
        'Gunakan Pengumuman (#/admin/pengumuman) untuk menyiarkan informasi penting yang langsung muncul pada lonceng notifikasi.',
        'Tulis berita, opini, atau liputan program kerja di Artikel & Berita (#/admin/artikel) dengan status Draft atau Published.',
        'Kelompokkan foto kegiatan berdasarkan album di Galeri Dokumentasi (#/admin/galeri) dan unggah banyak foto sekaligus ke dalam album.'
      ],
      tips: 'Lengkapi keterangan foto (caption) dan tanggal album galeri agar pengunjung mudah memahami konteks dokumentasi.',
      links: [
        { label: 'Pengumuman', href: '#/admin/pengumuman', icon: 'megaphone', feature: 'pengumuman' },
        { label: 'Artikel & Berita', href: '#/admin/artikel', icon: 'newspaper', feature: 'artikel' },
        { label: 'Galeri Dokumentasi', href: '#/admin/galeri', icon: 'images', feature: 'galeri' }
      ]
    },
    {
      id: 'sistem-pengaturan',
      category: 'sistem',
      badge: 'Sistem',
      badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: 'sliders',
      title: 'Pengaturan Organisasi, Tema & Hak Akses Admin (RBAC)',
      summary: 'Konfigurasi identitas organisasi, kustomisasi warna merek, aktivasi modul, dan pembagian peran admin.',
      steps: [
        `Atur nama organisasi, singkatan, ${instLower}, logo, banner 16:9, kamus istilah, dan fitur publik yang aktif di Profil Organisasi (#/admin/organisasi).`,
        'Sesuaikan palet warna Primer, Aksen, Header, Footer, dan efek tombol dengan pratinjau langsung di Tema & Tampilan (#/admin/tema).',
        'Tambahkan akun pengurus di Kelola Admin & Hak Akses (#/admin/users) dan centang hanya fitur yang sesuai dengan tugas masing-masing divisi.'
      ],
      tips: 'Selalu uji kontras warna pada Pratinjau Tampilan sebelum menyimpan tema agar teks di header dan tombol tetap mudah dibaca.',
      links: [
        { label: 'Profil Organisasi', href: '#/admin/organisasi', icon: 'sliders', feature: 'admin_users' },
        { label: 'Tema & Tampilan', href: '#/admin/tema', icon: 'palette', feature: 'admin_users' },
        { label: 'Kelola Admin & Akses', href: '#/admin/users', icon: 'user-cog', feature: 'admin_users' }
      ]
    }
  ];
}

function renderGuideCards(org) {
  const admin = adminAuth.getAdmin();
  const canAccess = (feature) => {
    if (!feature) return true;
    if (!admin || !Array.isArray(admin.permissions)) return false;
    return admin.permissions.includes(feature) || (feature === 'verifikasi_profil' && admin.permissions.includes('anggota'));
  };

  const items = buildGuideItems(org).filter((item) => {
    return _activeCategory === 'all' || item.category === _activeCategory;
  });

  if (!items.length) {
    return `
      <div class="bg-white rounded-2xl border border-[#E6E9F2] p-8 text-center flex flex-col items-center gap-2">
        <p class="text-sm font-bold text-slate-800">Tidak ada panduan pada kategori ini.</p>
      </div>
    `;
  }

  return items.map((item) => `
    <section class="bg-white rounded-[22px] border border-[#E6E9F2] p-4 sm:p-5 shadow-2xs flex flex-col gap-3.5" aria-label="${escapeHtml(item.title)}">
      <!-- Header Fitur -->
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          <div class="size-10 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0 mt-0.5">
            <i data-lucide="${item.icon}" class="w-5 h-5"></i>
          </div>
          <div class="min-w-0">
            <span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${item.badgeColor} mb-1">
              ${escapeHtml(item.badge)}
            </span>
            <h3 class="text-[15px] font-extrabold text-slate-900 leading-snug">${escapeHtml(item.title)}</h3>
          </div>
        </div>
      </div>

      <p class="text-[13px] text-slate-600 leading-relaxed">${escapeHtml(item.summary)}</p>

      <!-- Langkah Penggunaan -->
      <div class="bg-slate-50/90 rounded-2xl border border-slate-200/70 p-3.5 flex flex-col gap-2">
        <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <i data-lucide="list-checks" class="w-3.5 h-3.5 text-primary"></i>
          <span>Cara Menggunakan dengan Baik &amp; Benar</span>
        </div>
        <ol class="flex flex-col gap-2">
          ${item.steps.map((step, idx) => `
            <li class="flex items-start gap-2.5 text-[12.5px] text-slate-700 leading-relaxed">
              <span class="size-5 rounded-full bg-primary/10 text-primary font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">${idx + 1}</span>
              <span class="flex-1">${escapeHtml(step)}</span>
            </li>
          `).join('')}
        </ol>
      </div>

      ${item.tips ? `
        <div class="rounded-xl bg-amber-50/80 border border-amber-200/70 px-3 py-2.5 flex items-start gap-2 text-[12px] text-amber-900 leading-relaxed">
          <i data-lucide="lightbulb" class="w-4 h-4 text-amber-600 shrink-0 mt-0.5"></i>
          <span><strong>Catatan:</strong> ${escapeHtml(item.tips)}</span>
        </div>
      ` : ''}

      <!-- Tautan Langsung ke Halaman Fitur -->
      <div class="pt-1 border-t border-slate-100 flex flex-wrap items-center gap-2 mt-auto">
        ${item.links.map((lnk) => {
          const allowed = canAccess(lnk.feature);
          if (!allowed) {
            return `
              <span class="h-8 px-3 rounded-xl bg-slate-100 text-slate-400 border border-slate-200 text-[11.5px] font-bold inline-flex items-center gap-1.5 cursor-not-allowed"
                    title="Anda tidak memiliki izin RBAC untuk fitur ini">
                <i data-lucide="lock" class="w-3.5 h-3.5"></i>
                <span>${escapeHtml(lnk.label)}</span>
              </span>
            `;
          }
          return `
            <a href="${lnk.href}"
               class="h-8 px-3 rounded-xl bg-[var(--color-primary-10)] hover:bg-primary hover:text-primary-contrast text-primary text-[11.5px] font-bold inline-flex items-center gap-1.5 transition active:scale-95">
              <i data-lucide="${lnk.icon}" class="w-3.5 h-3.5"></i>
              <span>${escapeHtml(lnk.label)}</span>
              <i data-lucide="arrow-up-right" class="w-3 h-3 opacity-75"></i>
            </a>
          `;
        }).join('')}
      </div>
    </section>
  `).join('');
}

export function renderAdminPanduanView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-panduan-root">
      <div class="max-w-3xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-4 pb-12">

        <!-- KARTU PENGENALAN PROYEK ZENTA (POLOS / PUTIH BERSIH) -->
        <section class="bg-white rounded-[22px] border border-[#E6E9F2] p-5 sm:p-6 shadow-2xs flex flex-col gap-3 text-slate-800"
                 aria-label="Tentang ZENTA">
          <div class="flex items-center gap-3">
            <div class="size-10 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
              <i data-lucide="book-open" class="w-5 h-5"></i>
            </div>
            <div class="min-w-0">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-primary block">Tentang Platform</span>
              <h2 class="text-base sm:text-lg font-black text-slate-900 leading-tight mt-0.5">ZENTA — Zone for Engagement, Network &amp; Team Activity</h2>
            </div>
          </div>

          <p class="text-[13px] text-slate-600 leading-relaxed">
            <strong class="text-slate-900">ZENTA</strong> adalah platform digital terintegrasi berbasis <em>Progressive Web Application</em> (PWA) yang dirancang untuk mempermudah pengelolaan organisasi kemahasiswaan melalui satu sistem yang menghubungkan pengurus, anggota, kegiatan, dan administrasi organisasi.
          </p>

          <p class="text-[13px] text-slate-600 leading-relaxed">
            Proyek ini menghadirkan ekosistem terpusat untuk manajemen anggota dan kepengurusan, pengelolaan kegiatan, presensi menggunakan QR Code, pengenalan wajah (Face ID) dan NFC, pengelolaan keuangan, persuratan, kewirausahaan, serta dokumentasi organisasi sehingga tata kelola menjadi lebih efektif, transparan, dan terstruktur.
          </p>
        </section>

        <!-- FILTER KATEGORI -->
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5" id="panduan-category-tabs">
          ${GUIDE_CATEGORIES.map(cat => `
            <button type="button" data-guide-cat="${cat.id}"
              class="panduan-cat-btn shrink-0 h-8 px-3.5 rounded-full text-xs font-bold border transition active:scale-95 ${
                _activeCategory === cat.id
                  ? 'bg-primary text-primary-contrast border-primary shadow-2xs'
                  : 'bg-white text-slate-600 border-[#E6E9F2] hover:bg-slate-50'
              }">
              ${escapeHtml(cat.label)}
            </button>
          `).join('')}
        </div>

        <!-- DAFTAR PANDUAN FITUR (1 KOLOM) -->
        <div id="panduan-cards-container" class="flex flex-col gap-4">
          ${renderGuideCards(org)}
        </div>

      </div>
    </div>
  `;
}

export function attachAdminPanduanListeners(org) {
  const container = document.getElementById('panduan-cards-container');
  const catTabs = document.querySelectorAll('.panduan-cat-btn');

  const updateList = () => {
    if (!container) return;
    container.innerHTML = renderGuideCards(org);
    refreshIcons(container);
  };

  catTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      _activeCategory = btn.dataset.guideCat || 'all';
      catTabs.forEach((b) => {
        const active = b.dataset.guideCat === _activeCategory;
        b.className = `panduan-cat-btn shrink-0 h-8 px-3.5 rounded-full text-xs font-bold border transition active:scale-95 ${
          active
            ? 'bg-primary text-primary-contrast border-primary shadow-2xs'
            : 'bg-white text-slate-600 border-[#E6E9F2] hover:bg-slate-50'
        }`;
      });
      updateList();
    });
  });
}
