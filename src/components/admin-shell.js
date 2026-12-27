/**
 * Ormawa 2.0 - Admin Shell Component
 * Tata letak Top Bar khusus admin + Sliding Drawer Menu Navigasi (Mobile First)
 */
import { escapeHtml, getInitials } from '../core/utils.js';
import { adminAuth } from '../core/admin-auth-store.js';
import { store } from '../core/data-store.js';
import { refreshIcons } from '../core/icons.js';
import { attachHoldMenu } from './hold-menu.js';

/**
 * Registri Terpusat Halaman Admin
 * Mendukung kamus istilah dinamis dari profil organisasi (labels)
 */
export function getAdminPages(org = null) {
  const labels = org?.labels || {};
  const memberLabel = labels.member || 'Anggota';
  const divisionLabel = labels.division || 'Divisi';
  const leadershipLabel = labels.leadership || 'Pengurus';
  const eventLabel = labels.event || 'Kegiatan';

  return {
    'admin-dashboard': {
      title: 'Dasbor Pengelola',
      shortTitle: 'Dasbor',
      icon: 'layout-dashboard',
      feature: null
    },
    'admin-kepanitiaan': {
      title: 'Struktur Kepanitiaan Proker',
      shortTitle: 'Kepanitiaan',
      icon: 'users-round',
      feature: 'kegiatan'
    },
    'admin-surat': {
      title: 'Arsip Dokumen Surat',
      shortTitle: 'Arsip Surat',
      icon: 'file-text',
      feature: 'surat'
    },
    'admin-surat-form': {
      title: 'Upload Dokumen Surat',
      shortTitle: 'Upload Surat',
      icon: 'upload',
      feature: 'surat'
    },
    'admin-kas': {
      title: 'Buku Kas & Kwitansi',
      shortTitle: 'Buku Kas',
      icon: 'wallet',
      feature: 'kas'
    },
    'admin-kas-tagihan': {
      title: 'Penagihan & Iuran Kas',
      shortTitle: 'Penagihan',
      icon: 'receipt',
      feature: 'kas'
    },
    'admin-kas-riwayat': {
      title: 'Riwayat & Kwitansi Keuangan',
      shortTitle: 'Riwayat & Kwitansi',
      icon: 'history',
      feature: 'kas'
    },
    'admin-kas-form': {
      title: 'Catat Mutasi Kas',
      shortTitle: 'Mutasi Kas',
      icon: 'plus-circle',
      feature: 'kas'
    },
    'admin-tagihan-form': {
      title: 'Terbitkan Tagihan Anggota',
      shortTitle: 'Tagihan Baru',
      icon: 'file-plus',
      feature: 'kas'
    },
    'admin-tagihan-otomatis': {
      title: 'Jadwal Tagihan Otomatis',
      shortTitle: 'Tagihan Otomatis',
      icon: 'clock',
      feature: 'kas'
    },
    'admin-kas-pengaturan': {
      title: 'Setting Pembayaran Organisasi',
      shortTitle: 'Setting Pembayaran',
      icon: 'settings',
      feature: 'kas'
    },
    'admin-kegiatan': {
      title: `${eventLabel} & Absensi`,
      shortTitle: `${eventLabel} & Absensi`,
      icon: 'calendar',
      feature: 'kegiatan'
    },
    'admin-kegiatan-pendaftaran': {
      title: 'Pendaftaran & Pembayaran Event',
      shortTitle: 'Pendaftaran & Bayar',
      icon: 'ticket',
      feature: 'kegiatan'
    },
    'admin-kegiatan-form': {
      title: `Formulir ${eventLabel}`,
      shortTitle: `Tambah ${eventLabel}`,
      icon: 'calendar-plus',
      feature: 'kegiatan'
    },
    'admin-presensi': {
      title: `Presensi & Absensi ${eventLabel}`,
      shortTitle: 'Presensi Live',
      icon: 'qr-code',
      feature: 'kegiatan'
    },
    'admin-struktur': {
      title: `Struktur ${leadershipLabel}`,
      shortTitle: `Struktur ${leadershipLabel}`,
      icon: 'network',
      feature: 'struktur'
    },
    'admin-anggota': {
      title: `Manajemen ${memberLabel}`,
      shortTitle: `Data ${memberLabel}`,
      icon: 'users',
      feature: 'anggota'
    },
    'admin-anggota-form': {
      title: `Formulir ${memberLabel}`,
      shortTitle: `Tambah ${memberLabel}`,
      icon: 'user-plus',
      feature: 'anggota'
    },
    'admin-verifikasi-profil': {
      title: `Verifikasi Data ${memberLabel}`,
      shortTitle: 'Verifikasi Data',
      icon: 'shield-check',
      feature: 'verifikasi_profil'
    },
    'admin-form-builder': {
      title: 'Form Builder Pendaftaran',
      shortTitle: 'Form Pendaftaran',
      icon: 'form-input',
      feature: 'anggota'
    },
    'admin-produk': {
      title: 'Katalog Produk',
      shortTitle: 'Katalog Produk',
      icon: 'package',
      feature: 'produk'
    },
    'admin-produk-form': {
      title: 'Formulir Produk Merchandise',
      shortTitle: 'Upload Produk',
      icon: 'package-plus',
      feature: 'produk'
    },
    'admin-pesanan': {
      title: 'Pesanan Masuk',
      shortTitle: 'Pesanan Masuk',
      icon: 'shopping-cart',
      feature: 'produk'
    },
    'admin-pengumuman': {
      title: 'Pengumuman Resmi',
      shortTitle: 'Pengumuman',
      icon: 'megaphone',
      feature: 'pengumuman'
    },
    'admin-pengumuman-form': {
      title: 'Siarkan Pengumuman',
      shortTitle: 'Pengumuman Baru',
      icon: 'send',
      feature: 'pengumuman'
    },
    'admin-artikel': {
      title: 'Artikel & Berita',
      shortTitle: 'Artikel & Berita',
      icon: 'newspaper',
      feature: 'artikel'
    },
    'admin-artikel-form': {
      title: 'Editor Artikel & Warta',
      shortTitle: 'Tulis Artikel',
      icon: 'pen-tool',
      feature: 'artikel'
    },
    'admin-galeri': {
      title: 'Galeri Dokumentasi',
      shortTitle: 'Galeri Foto',
      icon: 'images',
      feature: 'galeri'
    },
    'admin-galeri-form': {
      title: 'Buat Album Galeri Baru',
      shortTitle: 'Album Baru',
      icon: 'image-plus',
      feature: 'galeri'
    },
    'admin-users': {
      title: 'Kelola Admin & Hak Akses',
      shortTitle: 'Kelola Admin & Akses',
      icon: 'user-cog',
      feature: 'admin_users'
    },
    'admin-user-form': {
      title: 'Formulir Hak Akses Admin',
      shortTitle: 'Admin & Akses',
      icon: 'user-check',
      feature: 'admin_users'
    },
    'admin-organisasi': {
      title: 'Pengaturan Organisasi',
      shortTitle: 'Profil & Identitas',
      icon: 'sliders',
      feature: 'admin_users'
    },
    'admin-tema': {
      title: 'Tema & Tampilan',
      shortTitle: 'Tema & Tampilan',
      icon: 'palette',
      feature: 'admin_users'
    },
    'admin-panduan': {
      title: 'Panduan Penggunaan Sistem',
      shortTitle: 'Panduan Sistem',
      icon: 'book-open',
      feature: null
    },
    'admin-notifikasi': {
      title: 'Notifikasi Pengurus',
      shortTitle: 'Notifikasi',
      icon: 'bell',
      feature: null
    },
    'admin-notifikasi-detail': {
      title: 'Detail Notifikasi',
      shortTitle: 'Detail Notifikasi',
      icon: 'bell',
      feature: null
    }
  };
}

export function getAdminPageTitle(view, org = null) {
  const pages = getAdminPages(org);
  return pages[view]?.title || (typeof view === 'string' && view.startsWith('admin-') ? 'Panel Admin' : view);
}

/**
 * Daftar halaman admin (RBAC-filtered, datar) untuk hold-down dropdown menu.
 * Mencerminkan struktur drawer navigasi.
 */
export function getAdminMenuItems(org = null) {
  const admin = adminAuth.getAdmin();
  const pages = getAdminPages(org || store.currentOrg);
  const canAccess = (feature) => {
    if (!admin) return false;
    return Array.isArray(admin.permissions) && admin.permissions.includes(feature);
  };
  const item = (href, icon, label) => ({ href, icon, label });

  const items = [item('#/admin', pages['admin-dashboard'].icon, pages['admin-dashboard'].shortTitle)];

  if (canAccess('surat')) items.push(item('#/admin/surat', pages['admin-surat'].icon, pages['admin-surat'].shortTitle));

  if (canAccess('kas') || canAccess('iuran')) {
    items.push(
      item('#/admin/kas', pages['admin-kas'].icon, 'Buku Kas & Kwitansi'),
      item('#/admin/kas-tagihan', pages['admin-kas-tagihan'].icon, pages['admin-kas-tagihan'].shortTitle),
      item('#/admin/kas-pengaturan', pages['admin-kas-pengaturan'].icon, pages['admin-kas-pengaturan'].shortTitle)
    );
  }

  if (canAccess('kegiatan') || canAccess('kepanitiaan')) {
    items.push(
      item('#/admin/kegiatan', pages['admin-kegiatan'].icon, pages['admin-kegiatan'].shortTitle),
      item('#/admin/pendaftaran', pages['admin-kegiatan-pendaftaran'].icon, pages['admin-kegiatan-pendaftaran'].shortTitle),
      item('#/admin/kepanitiaan', pages['admin-kepanitiaan'].icon, pages['admin-kepanitiaan'].shortTitle)
    );
  }

  if (canAccess('struktur')) items.push(item('#/admin/struktur', pages['admin-struktur'].icon, pages['admin-struktur'].shortTitle));
  if (canAccess('anggota')) {
    items.push(
      item('#/admin/anggota', pages['admin-anggota'].icon, pages['admin-anggota'].shortTitle),
      item('#/admin/form-pendaftaran', pages['admin-form-builder'].icon, pages['admin-form-builder'].shortTitle)
    );
  }

  if (canAccess('produk') || canAccess('pesanan')) {
    items.push(
      item('#/admin/produk', pages['admin-produk'].icon, pages['admin-produk'].shortTitle),
      item('#/admin/pesanan', pages['admin-pesanan'].icon, pages['admin-pesanan'].shortTitle)
    );
  }

  if (canAccess('pengumuman')) items.push(item('#/admin/pengumuman', pages['admin-pengumuman'].icon, pages['admin-pengumuman'].shortTitle));
  if (canAccess('artikel')) items.push(item('#/admin/artikel', pages['admin-artikel'].icon, pages['admin-artikel'].shortTitle));
  if (canAccess('galeri')) items.push(item('#/admin/galeri', pages['admin-galeri'].icon, pages['admin-galeri'].shortTitle));

  if (canAccess('admin_users')) {
    items.push(
      item('#/admin/organisasi', pages['admin-organisasi'].icon, pages['admin-organisasi'].shortTitle),
      item('#/admin/tema', pages['admin-tema'].icon, pages['admin-tema'].shortTitle),
      item('#/admin/users', pages['admin-users'].icon, pages['admin-users'].shortTitle)
    );
  }

  items.push(
    item('#/admin/panduan', pages['admin-panduan'].icon, pages['admin-panduan'].shortTitle),
    item('#/', 'globe', 'Kembali ke Web Publik')
  );

  return items;
}

/**
 * Shortcut aksi cepat per section bottom nav admin (hold-to-shortcut).
 * Key = data-url item .bn-item; value difilter per permission admin.
 * CATATAN: href di bawah HARUS sinkron dengan route di src/core/router.js —
 * tidak ada build-time check; update bersamaan bila route diubah.
 */
export function getAdminShortcutItems(url) {
  const admin = adminAuth.getAdmin();
  const can = (f) => admin && Array.isArray(admin.permissions) && admin.permissions.includes(f);
  const it = (href, icon, label) => ({ href, icon, label });
  const all = {
    '#/admin': [
      it('#/admin/pesanan', 'shopping-cart', 'Verifikasi Pesanan'),
      it('#/admin/kas-tagihan', 'receipt', 'Penagihan & Iuran'),
      it('#/admin/kegiatan/pendaftaran', 'ticket', 'Pendaftaran Event'),
      it('#/admin/notifikasi', 'bell', 'Notifikasi'),
      it('#/', 'globe', 'Web Publik')
    ],
    '#/admin/anggota': [
      it('#/admin/anggota/tambah', 'user-plus', 'Tambah Anggota'),
      it('#/admin/verifikasi-profil', 'shield-check', 'Verifikasi Profil'),
      it('#/admin/form-pendaftaran', 'form-input', 'Form Pendaftaran'),
      it('#/admin/struktur', 'network', 'Struktur Pengurus'),
      it('#/admin/anggota', 'users', 'Daftar Anggota')
    ],
    '#/admin/kas': [
      it('#/admin/kas/catat/masuk', 'trending-up', 'Catat Pemasukan'),
      it('#/admin/kas/catat/keluar', 'trending-down', 'Catat Pengeluaran'),
      it('#/admin/kas-tagihan', 'receipt', 'Tagihan & Iuran'),
      it('#/admin/kas/tagihan/buat', 'file-plus', 'Tagihan Baru'),
      it('#/admin/kas-tagihan-otomatis', 'clock', 'Tagihan Otomatis'),
      it('#/admin/kas-riwayat', 'history', 'Riwayat & Kwitansi'),
      it('#/admin/kas-pengaturan', 'settings', 'Setting Pembayaran')
    ],
    '#/admin/kegiatan': [
      it('#/admin/kegiatan/tambah', 'calendar-plus', 'Tambah Kegiatan'),
      it('#/admin/kegiatan/pendaftaran', 'ticket', 'Pendaftaran & Bayar'),
      it('#/admin/kegiatan/presensi', 'qr-code', 'Presensi Live'),
      it('#/admin/kepanitiaan', 'users-round', 'Kepanitiaan Proker')
    ],
    '#/admin/surat': [
      it('#/admin/surat/upload', 'upload', 'Upload Surat Masuk/Keluar'),
      it('#/admin/surat', 'file-text', 'Arsip Surat'),
      it('#/admin/pengumuman', 'megaphone', 'Buat Pengumuman')
    ]
  };
  const permMap = {
    '#/admin/pesanan': 'produk',
    '#/admin/kas-tagihan': 'kas', '#/admin/kas': 'kas', '#/admin/kas-tagihan-otomatis': 'kas', '#/admin/kas-riwayat': 'kas', '#/admin/kas-pengaturan': 'kas',
    '#/admin/kegiatan/pendaftaran': 'kegiatan', '#/admin/kegiatan/tambah': 'kegiatan', '#/admin/kegiatan/presensi': 'kegiatan', '#/admin/kepanitiaan': 'kepanitiaan',
    '#/admin/anggota/tambah': 'anggota', '#/admin/anggota': 'anggota', '#/admin/verifikasi-profil': 'verifikasi_profil', '#/admin/form-pendaftaran': 'anggota', '#/admin/struktur': 'struktur',
    '#/admin/surat/upload': 'surat', '#/admin/surat': 'surat', '#/admin/pengumuman': 'pengumuman'
  };
  return (all[url] || []).filter(s => !permMap[s.href] || can(permMap[s.href]));
}

/**
 * Pasang hold-to-shortcut pada tiap item bottom nav admin.
 * holdMs 300ms agar shortcut terbuka sebelum scrub horizontal (320ms).
 */
export function attachAdminBottomNavShortcuts() {
  document.querySelectorAll('#bottom-nav-container .bn-item').forEach((el) => {
    const url = el.dataset?.url;
    if (!url || el.dataset.holdBound === '1') return;
    // getItems menerima {activeUrl}: saat scrub footer berpindah slot, popover
    // otomatis menampilkan shortcut slot yang sedang aktif (kosong -> tertutup)
    attachHoldMenu(el, (ctx) => getAdminShortcutItems(ctx?.activeUrl || url), { holdMs: 300, placement: 'anchored' });
  });
}

export function renderAdminHeader(titleOrView = 'Panel Admin', org = null) {
  const admin = adminAuth.getAdmin();
  const initials = getInitials(admin?.name || 'Admin');
  const shortName = org?.meta?.shortName || 'Ormawa';
  const roleSubtitle = admin?.isCommitteeAdmin 
    ? `${escapeHtml(admin.committeeRole || 'Panitia')} - ${escapeHtml(admin.committeeName || 'Acara')}`
    : `${escapeHtml(shortName)} Admin`;

  const pages = getAdminPages(org);
  const title = getAdminPageTitle(titleOrView, org);

  const parentMap = {
    'admin-surat-form': '#/admin/surat',
    'admin-produk-form': '#/admin/produk',
    'admin-artikel-form': '#/admin/artikel',
    'admin-anggota-form': '#/admin/anggota',
    'admin-pengumuman-form': '#/admin/pengumuman',
    'admin-kegiatan-form': '#/admin/kegiatan',
    'admin-kegiatan-pendaftaran': '#/admin',
    'admin-presensi': '#/admin/kegiatan',
    'admin-kepanitiaan': '#/admin/kegiatan',
    'admin-kas-form': '#/admin/kas',
    'admin-tagihan-form': '#/admin/kas-tagihan',
    'admin-tagihan-otomatis': '#/admin/kas-tagihan',
    'admin-kas-pengaturan': '#/admin/kas-tagihan',
    'admin-user-form': '#/admin/users',
    'admin-galeri-form': '#/admin/galeri',
    'admin-notifikasi': '#/admin',
    'admin-notifikasi-detail': '#/admin/notifikasi'
  };
  const backUrl = parentMap[titleOrView];

  const canAccess = (feature) => {
    if (!admin) return false;
    return Array.isArray(admin.permissions) && admin.permissions.includes(feature);
  };

  return `
    <header class="w-full h-14 backdrop-blur-md border-b px-4 lg:px-6 lg:rounded-t-[28px] flex items-center justify-between gap-3 shadow-xs sticky top-0 z-30 transition-colors"
            style="background-color: var(--color-header-bg, #FFFFFF); border-color: var(--color-header-border, #E2E8F0); padding-top: env(safe-area-inset-top, 0px);">
      <div class="flex items-center gap-2.5 min-w-0">
        ${backUrl ? `
          <a href="${backUrl}" data-no-fx="1"
            class="size-9 rounded-full hover:bg-black/5 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
            style="color: var(--color-header-text, #0F172A);"
            aria-label="Kembali">
            <i data-lucide="chevron-left" class="w-5 h-5"></i>
          </a>
        ` : `
          <button type="button" id="btn-admin-drawer-toggle" data-no-fx="1"
            class="size-9 rounded-full hover:bg-black/5 active:scale-95 flex lg:hidden items-center justify-center transition shrink-0 cursor-pointer"
            style="color: var(--color-header-text, #0F172A);"
            aria-label="Menu Admin">
            <i data-lucide="menu" class="w-5 h-5"></i>
          </button>
        `}
        <div class="flex flex-col min-w-0">
          <h1 class="font-extrabold text-sm sm:text-base truncate tracking-tight leading-tight" style="color: var(--color-header-text, #0F172A);">${escapeHtml(title)}</h1>
          <span class="text-xs font-bold uppercase tracking-wider truncate" style="color: var(--color-header-text-muted, #64748B);">${roleSubtitle}</span>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <a href="#/admin/notifikasi" id="btn-admin-bell" data-no-fx="1"
           class="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 active:scale-95 transition relative cursor-pointer"
           style="color: var(--color-header-text, #0F172A);"
           aria-label="Notifikasi pengurus" title="Notifikasi Pengurus">
          <i data-lucide="bell" class="w-5 h-5"></i>
        </a>
        <div class="size-8 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shadow-xs" title="${escapeHtml(admin?.name || 'Admin')}">
          ${initials}
        </div>
      </div>
    </header>

    <!-- DRAWER OVERLAY & SIDEBAR -->
    <div id="admin-drawer-overlay"
         class="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-[70] hidden opacity-0 transition-opacity duration-200"></div>
    <aside id="admin-drawer"
           class="fixed top-3 bottom-3 left-3 w-[290px] max-w-[82vw] rounded-[28px] backdrop-blur-xl border shadow-[0_18px_45px_rgba(15,23,42,0.22)] z-[80] flex flex-col overflow-hidden -translate-x-[120%] transition-transform duration-300 ease-out"
           style="background-color: color-mix(in srgb, var(--color-footer-bg, #FFFFFF) 94%, transparent); border-color: var(--color-footer-border, rgba(226, 232, 240, 0.85)); color: var(--color-footer-text, #0F1B3D);"
           aria-label="Menu Navigasi Admin">
      
      <!-- Drawer Header -->
      <div class="p-4 border-b shrink-0 flex flex-col gap-3"
           style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
        <div class="flex items-center justify-between gap-2.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-10 h-10 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0 shadow-xs overflow-hidden">
              ${org?.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" alt="Logo" class="w-full h-full object-cover">` : `<i data-lucide="shield-alert" class="w-4 h-4"></i>`}
            </div>
            <div class="min-w-0">
              <div class="font-extrabold text-sm truncate leading-tight" style="color: var(--color-footer-text, #0F1B3D);">Admin Portal</div>
              <div class="text-[11px] truncate font-medium mt-0.5" style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(shortName)}</div>
            </div>
          </div>
          <button type="button" id="btn-admin-drawer-close"
                  class="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 active:scale-95 transition"
                  style="color: var(--color-footer-text, #0F1B3D);"
                  aria-label="Tutup Menu">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="p-2.5 rounded-2xl border flex items-center gap-2.5"
             style="background-color: var(--color-footer-active-bg, rgba(148,163,184,0.08)); border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
          <div class="size-8 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0">
            ${initials}
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-[12px] font-bold truncate leading-tight" style="color: var(--color-footer-text, #0F1B3D);">${escapeHtml(admin?.name || 'Admin')}</div>
            <div class="text-[11px] truncate" style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(admin?.isCommitteeAdmin ? (admin.committeeRole || 'Panitia') : (admin?.email || ''))}</div>
          </div>
        </div>
      </div>

      <!-- Drawer Nav Items (RBAC Filtered) -->
      <div class="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          ${renderDrawerItem('#/admin', pages['admin-dashboard'].icon, pages['admin-dashboard'].shortTitle)}
        </div>

        ${canAccess('surat') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Kesekretariatan</span>
            ${renderDrawerItem('#/admin/surat', pages['admin-surat'].icon, pages['admin-surat'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('kas') || canAccess('iuran') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Keuangan</span>
            ${renderDrawerItem('#/admin/kas', pages['admin-kas'].icon, 'Buku Kas & Kwitansi')}
            ${renderDrawerItem('#/admin/kas-tagihan', pages['admin-kas-tagihan'].icon, pages['admin-kas-tagihan'].shortTitle)}
            ${renderDrawerItem('#/admin/kas-pengaturan', pages['admin-kas-pengaturan'].icon, pages['admin-kas-pengaturan'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('kegiatan') || canAccess('kepanitiaan') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Manajemen Event</span>
            ${renderDrawerItem('#/admin/kegiatan', pages['admin-kegiatan'].icon, pages['admin-kegiatan'].shortTitle)}
            ${renderDrawerItem('#/admin/pendaftaran', pages['admin-kegiatan-pendaftaran'].icon, pages['admin-kegiatan-pendaftaran'].shortTitle)}
            ${renderDrawerItem('#/admin/kepanitiaan', pages['admin-kepanitiaan'].icon, pages['admin-kepanitiaan'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('struktur') || canAccess('anggota') || canAccess('verifikasi_profil') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Keorganisasian & SDM</span>
            ${canAccess('struktur') ? renderDrawerItem('#/admin/struktur', pages['admin-struktur'].icon, pages['admin-struktur'].shortTitle) : ''}
            ${canAccess('anggota') ? renderDrawerItem('#/admin/anggota', pages['admin-anggota'].icon, pages['admin-anggota'].shortTitle) : ''}
            ${canAccess('anggota') ? renderDrawerItem('#/admin/form-pendaftaran', pages['admin-form-builder'].icon, pages['admin-form-builder'].shortTitle) : ''}
          </div>
        ` : ''}

        ${canAccess('produk') || canAccess('pesanan') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Kewirausahaan</span>
            ${renderDrawerItem('#/admin/produk', pages['admin-produk'].icon, pages['admin-produk'].shortTitle)}
            ${renderDrawerItem('#/admin/pesanan', pages['admin-pesanan'].icon, pages['admin-pesanan'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('pengumuman') || canAccess('artikel') || canAccess('galeri') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Media & Informasi</span>
            ${canAccess('pengumuman') ? renderDrawerItem('#/admin/pengumuman', pages['admin-pengumuman'].icon, pages['admin-pengumuman'].shortTitle) : ''}
            ${canAccess('artikel') ? renderDrawerItem('#/admin/artikel', pages['admin-artikel'].icon, pages['admin-artikel'].shortTitle) : ''}
            ${canAccess('galeri') ? renderDrawerItem('#/admin/galeri', pages['admin-galeri'].icon, pages['admin-galeri'].shortTitle) : ''}
          </div>
        ` : ''}

        ${canAccess('admin_users') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Pengaturan & Sistem</span>
            ${renderDrawerItem('#/admin/organisasi', pages['admin-organisasi'].icon, pages['admin-organisasi'].shortTitle)}
            ${renderDrawerItem('#/admin/tema', pages['admin-tema'].icon, pages['admin-tema'].shortTitle)}
            ${renderDrawerItem('#/admin/users', pages['admin-users'].icon, pages['admin-users'].shortTitle)}
          </div>
        ` : ''}

        <div class="flex flex-col gap-1 pt-2 border-t" style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
          ${renderDrawerItem('#/admin/panduan', pages['admin-panduan'].icon, pages['admin-panduan'].shortTitle)}
          ${renderDrawerItem('#/', 'globe', 'Kembali ke Web Publik')}
        </div>
      </div>

      <!-- Drawer Footer (Logout) -->
      <div class="px-4 py-3 border-t shrink-0"
           style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
        <button type="button" id="btn-admin-logout"
          class="w-full h-10 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition">
          <i data-lucide="log-out" class="w-4 h-4"></i>
          <span>Keluar dari Admin</span>
        </button>
      </div>

    </aside>
  `;
}

function renderDrawerItem(href, icon, label) {
  const currentHash = window.location.hash || '#/admin';
  const isRegRoute = currentHash === '#/admin/pendaftaran' || currentHash.startsWith('#/admin/pendaftaran/') || currentHash.startsWith('#/admin/kegiatan/pendaftaran');
  const isActive = href === '#/admin/pendaftaran'
    ? isRegRoute
    : (href === '#/admin/kegiatan' && isRegRoute)
      ? false
      : (currentHash === href || (href !== '#/admin' && href !== '#/' && currentHash.startsWith(href + '/')));

  return `
    <a href="${href}" data-admin-drawer-link
       class="shrink-0 flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] font-bold transition-all active:scale-[0.98]"
       style="${isActive
         ? 'background-color: var(--color-footer-active-bg); color: var(--color-footer-active);'
         : 'color: var(--color-footer-text, #0F1B3D);'}">
      <i data-lucide="${icon}" class="w-4 h-4 shrink-0"
         style="${isActive ? 'color: var(--color-footer-active);' : 'color: var(--color-footer-text-muted, #64748B);'}"></i>
      <span class="truncate">${label}</span>
    </a>
  `;
}

/**
 * Bar navigasi bawah khusus admin.
 */
export function renderAdminBottomNav(currentView = '', org = null) {
  const admin = adminAuth.getAdmin();
  const pages = getAdminPages(org);
  const canAccess = (feature) => {
    if (!admin) return false;
    return Array.isArray(admin.permissions) && admin.permissions.includes(feature);
  };

  const allItems = [
    { href: '#/admin', icon: pages['admin-dashboard'].icon, label: pages['admin-dashboard'].shortTitle, match: ['admin-dashboard'], feature: null },
    { href: '#/admin/anggota', icon: pages['admin-anggota'].icon, label: pages['admin-anggota'].shortTitle, match: ['admin-anggota'], feature: 'anggota' },
    { href: '#/admin/kas', icon: pages['admin-kas'].icon, label: 'Kas', match: ['admin-kas', 'admin-kas-tagihan', 'admin-kas-riwayat', 'admin-kas-pengaturan', 'admin-kas-form', 'admin-tagihan-form'], feature: 'kas' },
    { href: '#/admin/kegiatan', icon: pages['admin-kegiatan'].icon, label: org?.labels?.event || 'Kegiatan', match: ['admin-kegiatan'], feature: 'kegiatan' },
    { href: '#/admin/surat', icon: pages['admin-surat'].icon, label: 'Sekretariatan', match: ['admin-surat'], feature: 'surat' }
  ];

  const items = allItems.filter(it => !it.feature || canAccess(it.feature));

  return `
    <div class="w-full px-3.5 pt-1 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pointer-events-none">
      <nav class="pointer-events-auto w-full rounded-full backdrop-blur-xl border px-2 py-1.5 flex items-center justify-around gap-1 shadow-[0_10px_28px_rgba(15,23,42,0.12)] relative z-50 transition-colors"
           style="background-color: color-mix(in srgb, var(--color-footer-bg, #FFFFFF) 92%, transparent); border-color: var(--color-footer-border, rgba(226, 232, 240, 0.85));"
           aria-label="Navigasi Admin">
        <div class="bn-scrub-pill" aria-hidden="true"></div>
        ${items.map((it) => {
          const active = it.match.includes(currentView);
          if (active) {
            return `
              <a href="${it.href}" aria-current="page"
                 class="bn-item flex-1 h-11 rounded-full flex items-center justify-center relative transition-all"
                 style="background-color: var(--color-footer-active-bg); color: var(--color-footer-active);"
                 data-url="${it.href}" data-label="${escapeHtml(it.label)}"
                 draggable="false"
                 aria-label="${it.label}" title="${it.label}">
                <span class="bn-label" aria-hidden="true">${escapeHtml(it.label)}</span>
                <i data-lucide="${it.icon}" class="w-[22px] h-[22px]" data-stroke-width="2.4"></i>
              </a>
            `;
          }

          return `
            <a href="${it.href}"
               class="bn-item group flex-1 h-11 rounded-full flex items-center justify-center relative transition-all hover:bg-black/5 active:scale-95"
               style="color: var(--color-footer-text-muted, #64748B);"
               data-url="${it.href}" data-label="${escapeHtml(it.label)}"
               draggable="false"
               aria-label="${it.label}" title="${it.label}">
              <span class="bn-label" aria-hidden="true">${escapeHtml(it.label)}</span>
              <i data-lucide="${it.icon}" class="w-[22px] h-[22px]" data-stroke-width="1.9"></i>
            </a>
          `;
        }).join('')}
      </nav>
    </div>
  `;
}

export const attachAdminDrawerListeners = () => {
  // Aliased to attachAdminShellListeners for backward compatibility
  attachAdminShellListeners();
};

export function attachAdminShellListeners() {
  const headerEl = document.querySelector('#top-bar-container header');
  if (headerEl?.dataset.bound === '1') return;
  if (headerEl) headerEl.dataset.bound = '1';

  const overlay = document.getElementById('admin-drawer-overlay');
  const drawer = document.getElementById('admin-drawer');
  const toggleBtn = document.getElementById('btn-admin-drawer-toggle');
  const closeBtn = document.getElementById('btn-admin-drawer-close');
  const topBar = document.getElementById('top-bar-container');

  let lockedY = null;
  const lock = () => {
    if (lockedY !== null) return;
    lockedY = window.scrollY || 0;
    const b = document.body;
    b.style.position = 'fixed'; b.style.top = `-${lockedY}px`; b.style.left = '0'; b.style.right = '0'; b.style.width = '100%';
  };
  const unlock = () => {
    if (lockedY === null) return;
    const b = document.body;
    b.style.position = ''; b.style.top = ''; b.style.left = ''; b.style.right = ''; b.style.width = '';
    window.scrollTo(0, lockedY);
    lockedY = null;
  };

  const getBottomNav = () => document.getElementById('bottom-nav-container');

  const openDrawer = () => {
    lock();
    if (topBar) {
      topBar.classList.remove('z-[45]', 'z-40');
      topBar.classList.add('z-[90]');
    }
    const nav = getBottomNav();
    if (nav) {
      nav.classList.add('pointer-events-none');
    }
    overlay?.classList.remove('hidden');
    requestAnimationFrame(() => {
      overlay?.classList.remove('opacity-0');
      overlay?.classList.add('opacity-100');
      drawer?.classList.remove('-translate-x-[120%]');
      drawer?.classList.add('translate-x-0');
      refreshIcons();
    });
  };

  const closeDrawer = () => {
    unlock();
    overlay?.classList.remove('opacity-100');
    overlay?.classList.add('opacity-0');
    drawer?.classList.remove('translate-x-0');
    drawer?.classList.add('-translate-x-[120%]');
    setTimeout(() => {
      overlay?.classList.add('hidden');
      if (topBar) {
        topBar.classList.remove('z-[90]', 'z-40');
        topBar.classList.add('z-[45]');
      }
      const nav = getBottomNav();
      if (nav) {
        nav.classList.remove('pointer-events-none');
      }
    }, 280);
  };

  toggleBtn?.addEventListener('click', openDrawer);
  if (toggleBtn) attachHoldMenu(toggleBtn, () => getAdminMenuItems(store.currentOrg));
  closeBtn?.addEventListener('click', closeDrawer);
  overlay?.addEventListener('click', closeDrawer);
  drawer?.querySelectorAll('[data-admin-drawer-link]').forEach((el) => {
    el.addEventListener('click', () => closeDrawer());
  });

  // Cek jumlah notifikasi belum dibaca khusus admin
  const adminBell = document.getElementById('btn-admin-bell');
  if (adminBell && adminAuth.isAdmin()) {
    adminAuth.fetchApi('api/index.php?action=notifications-unread-count&scope=admin')
      .then((d) => {
        const existing = adminBell.querySelector('[data-admin-bell-dot]');
        if (d?.unread_count > 0) {
          if (!existing) {
            const dot = document.createElement('span');
            dot.setAttribute('data-admin-bell-dot', '');
            dot.className = 'absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white';
            adminBell.appendChild(dot);
          }
        } else if (existing) {
          existing.remove();
        }
      })
      .catch(() => {});
  }

  drawer?.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      closeDrawer();
    });
  });

  document.getElementById('btn-admin-logout')?.addEventListener('click', async () => {
    await adminAuth.logout();
    unlock();
    if (topBar) {
      topBar.classList.remove('z-[90]', 'z-40');
      topBar.classList.add('z-[45]');
    }
    getBottomNav()?.classList.remove('pointer-events-none');
    window.location.replace(window.location.pathname + window.location.search + '#/masuk');
  });
}

/**
 * Sidebar Admin Persisten Khusus PC (>= 1024px)
 */
export function renderAdminDesktopSidebar(org = null) {
  const admin = adminAuth.getAdmin();
  const initials = getInitials(admin?.name || 'Admin');
  const shortName = org?.meta?.shortName || 'Ormawa';
  const pages = getAdminPages(org);

  const canAccess = (feature) => {
    if (!admin) return false;
    return Array.isArray(admin.permissions) && admin.permissions.includes(feature);
  };

  return `
    <div class="flex flex-col h-full w-full overflow-hidden">
      <!-- Header -->
      <div class="p-4 border-b shrink-0 flex flex-col gap-3"
           style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-10 h-10 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0 shadow-xs overflow-hidden">
            ${org?.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" alt="Logo" class="w-full h-full object-cover">` : `<i data-lucide="shield-alert" class="w-4 h-4"></i>`}
          </div>
          <div class="min-w-0">
            <div class="font-extrabold text-sm truncate leading-tight" style="color: var(--color-footer-text, #0F1B3D);">Admin Portal</div>
            <div class="text-[11px] truncate font-medium mt-0.5" style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(shortName)}</div>
          </div>
        </div>

        <div class="p-2.5 rounded-2xl border flex items-center gap-2.5"
             style="background-color: var(--color-footer-active-bg, rgba(148,163,184,0.08)); border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
          <div class="size-8 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0">
            ${initials}
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-[12px] font-bold truncate leading-tight" style="color: var(--color-footer-text, #0F1B3D);">${escapeHtml(admin?.name || 'Admin')}</div>
            <div class="text-[11px] truncate" style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(admin?.isCommitteeAdmin ? (admin.committeeRole || 'Panitia') : (admin?.email || ''))}</div>
          </div>
        </div>
      </div>

      <!-- Nav Items (RBAC Filtered) -->
      <div data-sidebar-scroll class="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          ${renderDrawerItem('#/admin', pages['admin-dashboard'].icon, pages['admin-dashboard'].shortTitle)}
        </div>

        ${canAccess('surat') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Kesekretariatan</span>
            ${renderDrawerItem('#/admin/surat', pages['admin-surat'].icon, pages['admin-surat'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('kas') || canAccess('iuran') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Keuangan</span>
            ${renderDrawerItem('#/admin/kas', pages['admin-kas'].icon, 'Buku Kas & Kwitansi')}
            ${renderDrawerItem('#/admin/kas-tagihan', pages['admin-kas-tagihan'].icon, pages['admin-kas-tagihan'].shortTitle)}
            ${renderDrawerItem('#/admin/kas-pengaturan', pages['admin-kas-pengaturan'].icon, pages['admin-kas-pengaturan'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('kegiatan') || canAccess('kepanitiaan') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Manajemen Event</span>
            ${renderDrawerItem('#/admin/kegiatan', pages['admin-kegiatan'].icon, pages['admin-kegiatan'].shortTitle)}
            ${renderDrawerItem('#/admin/pendaftaran', pages['admin-kegiatan-pendaftaran'].icon, pages['admin-kegiatan-pendaftaran'].shortTitle)}
            ${renderDrawerItem('#/admin/kepanitiaan', pages['admin-kepanitiaan'].icon, pages['admin-kepanitiaan'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('struktur') || canAccess('anggota') || canAccess('verifikasi_profil') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Keorganisasian & SDM</span>
            ${canAccess('struktur') ? renderDrawerItem('#/admin/struktur', pages['admin-struktur'].icon, pages['admin-struktur'].shortTitle) : ''}
            ${canAccess('anggota') ? renderDrawerItem('#/admin/anggota', pages['admin-anggota'].icon, pages['admin-anggota'].shortTitle) : ''}
            ${canAccess('anggota') ? renderDrawerItem('#/admin/form-pendaftaran', pages['admin-form-builder'].icon, pages['admin-form-builder'].shortTitle) : ''}
          </div>
        ` : ''}

        ${canAccess('produk') || canAccess('pesanan') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Kewirausahaan</span>
            ${renderDrawerItem('#/admin/produk', pages['admin-produk'].icon, pages['admin-produk'].shortTitle)}
            ${renderDrawerItem('#/admin/pesanan', pages['admin-pesanan'].icon, pages['admin-pesanan'].shortTitle)}
          </div>
        ` : ''}

        ${canAccess('pengumuman') || canAccess('artikel') || canAccess('galeri') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Media & Informasi</span>
            ${canAccess('pengumuman') ? renderDrawerItem('#/admin/pengumuman', pages['admin-pengumuman'].icon, pages['admin-pengumuman'].shortTitle) : ''}
            ${canAccess('artikel') ? renderDrawerItem('#/admin/artikel', pages['admin-artikel'].icon, pages['admin-artikel'].shortTitle) : ''}
            ${canAccess('galeri') ? renderDrawerItem('#/admin/galeri', pages['admin-galeri'].icon, pages['admin-galeri'].shortTitle) : ''}
          </div>
        ` : ''}

        ${canAccess('admin_users') ? `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5" style="color: var(--color-footer-text-muted, #64748B);">Pengaturan & Sistem</span>
            ${renderDrawerItem('#/admin/organisasi', pages['admin-organisasi'].icon, pages['admin-organisasi'].shortTitle)}
            ${renderDrawerItem('#/admin/tema', pages['admin-tema'].icon, pages['admin-tema'].shortTitle)}
            ${renderDrawerItem('#/admin/users', pages['admin-users'].icon, pages['admin-users'].shortTitle)}
          </div>
        ` : ''}

        <div class="flex flex-col gap-1 pt-2 border-t" style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
          ${renderDrawerItem('#/admin/panduan', pages['admin-panduan'].icon, pages['admin-panduan'].shortTitle)}
          ${renderDrawerItem('#/', 'globe', 'Kembali ke Web Publik')}
        </div>
      </div>

      <!-- Footer (Logout) -->
      <div class="px-4 py-3 border-t shrink-0"
           style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
        <button type="button" id="btn-desktop-admin-logout"
          class="w-full h-10 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition">
          <i data-lucide="log-out" class="w-4 h-4"></i>
          <span>Keluar dari Admin</span>
        </button>
      </div>
    </div>
  `;
}

export function attachAdminDesktopSidebarListeners() {
  document.getElementById('btn-desktop-admin-logout')?.addEventListener('click', async () => {
    await adminAuth.logout();
    window.location.replace(window.location.pathname + window.location.search + '#/masuk');
  });
}
