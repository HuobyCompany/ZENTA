/**
 * Ormawa 2.0 - Top Bar Component with Login Button
 * Menggunakan Tailwind CSS & Bootstrap Icons
 */
import { escapeHtml, getInitials } from '../core/utils.js';
import { hasUnreadAnnouncements } from './announcements-sheet.js';

export function renderTopBar({ org, view, param }) {
  if (!org) return '';
  if (view === 'login' || view.startsWith('admin-')) return '';

  const isHome = view === 'home';
  const shortName = org.meta?.shortName || org.meta?.name || 'Ormawa';
  const initials = getInitials(shortName);
  const isLoginPage = view === 'login';

  // Subtitle untuk halaman formulir pendaftaran event atau checkout/pembayaran market
  let subTitle = '';
  if ((view === 'event-registration' || view === 'event-payment') && param) {
    const ev = org.events?.find(e => e.id === param);
    if (ev) subTitle = ev.title;
  } else if ((view === 'product-detail' || view === 'market-checkout' || view === 'market-payment' || view === 'market-result') && param) {
    const prod = org.products?.find(p => String(p.id) === String(param) || p.slug === param);
    if (prod) subTitle = prod.name;
  }

  return `
    <header class="w-full backdrop-blur-md border-b px-4 lg:px-6 lg:rounded-t-[28px] flex items-center justify-between gap-3 shadow-xs transition-colors"
            style="min-height: calc(56px + env(safe-area-inset-top, 0px)); padding-top: env(safe-area-inset-top, 0px); background-color: var(--color-header-bg, #FFFFFF); border-color: var(--color-header-border, rgba(226, 232, 240, 0.85)); color: var(--color-header-text, #0F1B3D);"
            aria-label="Bilah Atas">
      <div class="flex items-center gap-3 min-w-0 flex-1">
        ${isHome ? `
          <button type="button" id="btn-public-sidebar-toggle" data-no-fx="1"
                  class="flex lg:hidden items-center gap-2.5 px-2 py-1 -ml-2 rounded-full hover:bg-black/5 active:scale-95 transition min-w-0 group text-left cursor-pointer"
                  aria-label="Buka menu navigasi ${escapeHtml(shortName)}">
            <span class="flex items-center justify-center shrink-0 pl-1 transition-colors"
                  style="color: var(--color-header-text, #0F1B3D);">
              <i data-lucide="menu" class="w-5 h-5"></i>
            </span>
            <div class="w-9 h-9 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0 shadow-xs overflow-hidden">
              ${org.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" alt="Logo" class="w-full h-full object-cover">` : initials}
            </div>
            <span class="font-extrabold text-base truncate tracking-tight" style="color: var(--color-header-text, #0F1B3D);">${escapeHtml(shortName)}</span>
          </button>
          <div class="hidden lg:flex items-center gap-2.5 min-w-0">
            <span class="font-extrabold text-base truncate tracking-tight" style="color: var(--color-header-text, #0F1B3D);">Beranda</span>
            <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full" style="background-color: var(--color-header-pill-bg, #F1F5F9); color: var(--color-header-text-muted, #64748B);">${escapeHtml(shortName)}</span>
          </div>
        ` : `
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            <button type="button" data-no-fx="1" class="size-10 rounded-full hover:bg-black/5 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
                    style="color: var(--color-header-text, #0F1B3D);"
                    id="btn-topbar-back" aria-label="Kembali">
              <i data-lucide="chevron-left" class="w-5 h-5"></i>
            </button>
            <div class="flex flex-col min-w-0 flex-1">
              <span class="font-bold text-sm sm:text-base truncate tracking-tight leading-tight" style="color: var(--color-header-text, #0F1B3D);">${getPageTitle(view)}</span>
              ${subTitle ? `<span class="text-xs truncate font-medium leading-tight" style="color: var(--color-header-text-muted, #64748B);">${escapeHtml(subTitle)}</span>` : ''}
            </div>
          </div>
        `}
      </div>

      <!-- Right Action: Tombol Lonceng Pengumuman -->
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" id="btn-topbar-bell" data-no-fx="1"
                class="w-10 h-10 rounded-full hover:bg-black/5 flex items-center justify-center active:scale-95 transition relative cursor-pointer"
                style="color: var(--color-header-text, #0F1B3D);"
                aria-label="Pengumuman dan notifikasi">
          <i data-lucide="bell" class="w-5 h-5"></i>
          ${hasUnreadAnnouncements(org) ? `
            <span data-bell-dot class="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white"></span>
          ` : ''}
        </button>
      </div>
    </header>
  `;
}

function getPageTitle(view) {
  switch (view) {
    case 'public-kas': return 'Transparansi Kas';
    case 'articles': return 'Artikel & Berita';
    case 'article-detail': return 'Detail Artikel';
    case 'market': return 'Ormawa Market';
    case 'market-cart': return 'Keranjang Belanja';
    case 'product-detail': return 'Detail Produk';
    case 'market-checkout': return 'Checkout Pesanan';
    case 'market-payment': return 'Pembayaran';
    case 'market-result': return 'Status Pesanan';
    case 'order-status': return 'Lacak Status Pesanan';
    case 'events': return 'Kegiatan';
    case 'event-detail': return 'Detail Kegiatan';
    case 'event-registration': return 'Formulir Pendaftaran';
    case 'event-payment': return 'Pembayaran Pendaftaran';
    case 'structure': return 'Struktur Pengurus';
    case 'gallery': return 'Dokumentasi';
    case 'album-detail': return 'Kumpulan Foto';
    case 'about': return 'Profil Organisasi';
    case 'contact': return 'Kontak';
    case 'join': return 'Pendaftaran Anggota';
    case 'login': return 'Portal Masuk';
    case 'notification': return 'Notifikasi & Pengumuman';
    case 'notification-detail': return 'Detail Notifikasi';
    case 'member-hub': return 'Pusat Anggota';
    case 'member-card': return 'Kartu Tanda Anggota';
    case 'member-absen': return 'Presensi Kegiatan';
    case 'member-kas':
    case 'member-kas-detail': return 'Iuran & Kas';
    case 'member-panitia': return 'Kepanitiaan Saya';
    case 'member-rekamjejak': return 'Rekam Jejak & Portofolio';
    case 'member-datadiri': return 'Data Diri Anggota';
    case 'member-settings': return 'Pengaturan Akun';
    default: return '';
  }
}
