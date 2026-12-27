/**
 * Ormawa 2.0 - Public Sidebar Drawer Component
 * Satu tema bentuk & palet dengan Footer Floating Pill ala Instagram.
 * Dipicu dari grup [Ikon Menu + Logo + Nama Organisasi] di header atau pintasan Lainnya.
 */
import { escapeHtml, getInitials } from '../core/utils.js';
import { auth } from '../core/auth-store.js';
import { adminAuth } from '../core/admin-auth-store.js';
import { refreshIcons } from '../core/icons.js';

let _escHandler = null;

function buildSidebarSections(org) {
  const meta = org?.meta || {};
  const isGalleryActive = org?.gallery && org.gallery.length > 0;
  const isAboutActive = !!(meta.vision || meta.mission || meta.description || meta.about);
  const isJoinActive = org?.features?.join !== false && Boolean(org?.recruitment?.isOpen);
  const isMarketActive = org?.features?.market !== false;
  const isFinanceActive = org?.features?.finance !== false && org?.finance?.enabled !== false;
  const isEventsActive = org?.features?.events !== false;
  const isArticlesActive = org?.features?.articles !== false;
  const isLoggedIn = auth.isAuthenticated();
  const isAdminLoggedIn = adminAuth.isAdmin();

  return [
    {
      title: 'Informasi & Profil',
      items: [
        isGalleryActive && { label: 'Dokumentasi & Galeri', icon: 'images', href: '#/galeri' },
        { label: 'Struktur Pengurus', icon: 'network', href: '#/struktur' },
        isAboutActive && { label: 'Tentang Organisasi', icon: 'info', href: '#/tentang' },
        { label: 'Kontak & Sekretariat', icon: 'message-square', href: '#/kontak' }
      ].filter(Boolean)
    },
    {
      title: 'Layanan & Aktivitas',
      items: [
        isEventsActive && { label: 'Agenda & Kegiatan', icon: 'calendar', href: '#/kegiatan' },
        isMarketActive && { label: 'Toko Merchandise', icon: 'shopping-cart', href: '#/market' },
        isArticlesActive && { label: 'Artikel & Warta', icon: 'newspaper', href: '#/artikel' },
        isFinanceActive && { label: 'Transparansi Kas', icon: 'wallet', href: '#/kas' }
      ].filter(Boolean)
    },
    {
      title: 'Keanggotaan & Akses',
      items: [
        (isJoinActive && !isLoggedIn) && { label: 'Pendaftaran Anggota', icon: 'user-plus', href: '#/gabung' },
        isMarketActive && { label: 'Lacak Pesanan Toko', icon: 'package-search', href: '#/order-status' },
        isLoggedIn
          ? { label: 'Pusat Anggota', icon: 'user-check', href: '#/anggota' }
          : (isAdminLoggedIn
            ? { label: 'Panel Admin', icon: 'shield-check', href: '#/admin' }
            : { label: 'Masuk Anggota / Pengurus', icon: 'log-in', href: '#/masuk' })
      ].filter(Boolean)
    }
  ].filter(sec => sec.items.length > 0);
}

function renderSidebarHtml(org) {
  const shortName = org?.meta?.shortName || org?.meta?.name || 'Ormawa';
  const tagline = org?.meta?.tagline || 'Platform Organisasi Mahasiswa';
  const initials = getInitials(shortName);
  const currentHash = window.location.hash || '#/';
  const sections = buildSidebarSections(org);

  return `
    <div id="public-sidebar-overlay"
         class="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-[70] hidden opacity-0 transition-opacity duration-200"></div>

    <aside id="public-sidebar-drawer"
           class="fixed top-3 bottom-3 left-3 w-[290px] max-w-[82vw] rounded-[28px] backdrop-blur-xl border shadow-[0_18px_45px_rgba(15,23,42,0.22)] z-[80] flex flex-col overflow-hidden -translate-x-[120%] transition-transform duration-300 ease-out"
           style="background-color: color-mix(in srgb, var(--color-footer-bg, #FFFFFF) 94%, transparent); border-color: var(--color-footer-border, rgba(226, 232, 240, 0.85)); color: var(--color-footer-text, #0F1B3D);"
           aria-label="Menu Navigasi Organisasi">

      <!-- Header Sidebar -->
      <div class="p-4 border-b flex items-center justify-between gap-2.5 shrink-0"
           style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-10 h-10 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0 shadow-xs overflow-hidden">
            ${org?.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" alt="Logo" class="w-full h-full object-cover">` : escapeHtml(initials)}
          </div>
          <div class="min-w-0">
            <div class="font-extrabold text-sm truncate leading-tight" style="color: var(--color-footer-text, #0F1B3D);">${escapeHtml(shortName)}</div>
            <div class="text-[11px] truncate font-medium mt-0.5" style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(tagline)}</div>
          </div>
        </div>
        <button type="button" id="btn-public-sidebar-close"
                class="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 active:scale-95 transition"
                style="color: var(--color-footer-text, #0F1B3D);"
                aria-label="Tutup Menu">
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>

      <!-- Daftar Menu Pil -->
      <div class="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-4">
        ${sections.map(sec => `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5"
                  style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(sec.title)}</span>
            ${sec.items.map(item => {
              const isActive = currentHash === item.href || (item.href !== '#/' && currentHash.startsWith(item.href + '/'));
              return `
                <a href="${item.href}" data-sidebar-link
                   class="shrink-0 flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] font-bold transition-all active:scale-[0.98]"
                   style="${isActive
                     ? 'background-color: var(--color-footer-active-bg); color: var(--color-footer-active);'
                     : 'color: var(--color-footer-text, #0F1B3D);'}">
                  <i data-lucide="${item.icon}" class="w-4 h-4 shrink-0"
                     style="${isActive ? 'color: var(--color-footer-active);' : 'color: var(--color-footer-text-muted, #64748B);'}"></i>
                  <span class="truncate">${escapeHtml(item.label)}</span>
                </a>
              `;
            }).join('')}
          </div>
        `).join('')}
      </div>

      <!-- Footer Ringkas Sidebar -->
      <div class="px-4 py-3 border-t flex items-center justify-between text-[11px] font-semibold shrink-0"
           style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7)); color: var(--color-footer-text-muted, #64748B);">
        <span>${escapeHtml(shortName)}</span>
        <a href="#/" data-sidebar-link class="px-2.5 py-1 rounded-full font-bold transition"
           style="background-color: var(--color-footer-active-bg); color: var(--color-footer-active);">
          Beranda
        </a>
      </div>
    </aside>
  `;
}

/**
 * Daftar menu publik (datar: Beranda + semua seksi) untuk hold-down dropdown.
 */
export function getPublicMenuItems(org) {
  const items = [{ label: 'Beranda', icon: 'home', href: '#/' }];
  buildSidebarSections(org).forEach((sec) => items.push(...sec.items));
  return items;
}

export function openPublicSidebar(org) {
  let root = document.getElementById('public-sidebar-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'public-sidebar-root';
    document.body.appendChild(root);
  }

  root.innerHTML = renderSidebarHtml(org);
  refreshIcons();

  const overlay = document.getElementById('public-sidebar-overlay');
  const drawer = document.getElementById('public-sidebar-drawer');
  const closeBtn = document.getElementById('btn-public-sidebar-close');

  if (!overlay || !drawer) return;

  overlay.classList.remove('hidden');
  requestAnimationFrame(() => {
    overlay.classList.remove('opacity-0');
    drawer.classList.remove('-translate-x-[120%]');
    drawer.classList.add('translate-x-0');
  });

  overlay.addEventListener('click', closePublicSidebar);
  closeBtn?.addEventListener('click', closePublicSidebar);
  drawer.querySelectorAll('[data-sidebar-link]').forEach((el) => {
    el.addEventListener('click', () => closePublicSidebar());
  });

  if (_escHandler) document.removeEventListener('keydown', _escHandler);
  _escHandler = (e) => {
    if (e.key === 'Escape') closePublicSidebar();
  };
  document.addEventListener('keydown', _escHandler);
}

export function closePublicSidebar() {
  const overlay = document.getElementById('public-sidebar-overlay');
  const drawer = document.getElementById('public-sidebar-drawer');
  if (!overlay || !drawer) return;

  overlay.classList.add('opacity-0');
  drawer.classList.remove('translate-x-0');
  drawer.classList.add('-translate-x-[120%]');

  if (_escHandler) {
    document.removeEventListener('keydown', _escHandler);
    _escHandler = null;
  }

  setTimeout(() => {
    overlay.classList.add('hidden');
  }, 260);
}

/**
 * Render Sidebar Persisten Khusus Layar PC (>= 1024px)
 * Menggunakan sumber menu & palet warna yang sama dengan drawer mobile.
 */
export function renderPublicDesktopSidebar(org) {
  const shortName = org?.meta?.shortName || org?.meta?.name || 'Ormawa';
  const tagline = org?.meta?.tagline || 'Platform Organisasi Mahasiswa';
  const initials = getInitials(shortName);
  const currentHash = window.location.hash || '#/';
  const sections = buildSidebarSections(org);
  const isLoggedIn = auth.isAuthenticated();
  const member = isLoggedIn ? auth.getMember() : null;
  const isAdminLoggedIn = !isLoggedIn && adminAuth.isAdmin();
  const adminUser = isAdminLoggedIn ? adminAuth.getAdmin() : null;
  const isHomeActive = currentHash === '#/' || currentHash === '#' || currentHash === '';

  return `
    <div class="flex flex-col h-full w-full overflow-hidden">
      <!-- Brand Header -->
      <a href="#/" class="p-4 border-b flex items-center gap-3 shrink-0 hover:bg-black/[0.02] transition"
         style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
        <div class="w-10 h-10 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0 shadow-xs overflow-hidden">
          ${org?.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" alt="Logo" class="w-full h-full object-cover">` : escapeHtml(initials)}
        </div>
        <div class="min-w-0 flex-1">
          <div class="font-extrabold text-sm truncate leading-tight" style="color: var(--color-footer-text, #0F1B3D);">${escapeHtml(shortName)}</div>
          <div class="text-[11px] truncate font-medium mt-0.5" style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(tagline)}</div>
        </div>
      </a>

      <!-- Menu Navigasi -->
      <div data-sidebar-scroll class="flex-1 overflow-y-auto no-scrollbar p-3 flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          <a href="#/"
             class="shrink-0 flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] font-bold transition-all hover:bg-black/5 active:scale-[0.98]"
             style="${isHomeActive
               ? 'background-color: var(--color-footer-active-bg); color: var(--color-footer-active);'
               : 'color: var(--color-footer-text, #0F1B3D);'}">
            <i data-lucide="home" class="w-4 h-4 shrink-0"
               style="${isHomeActive ? 'color: var(--color-footer-active);' : 'color: var(--color-footer-text-muted, #64748B);'}"></i>
            <span class="truncate">Beranda</span>
          </a>
        </div>

        ${sections.map(sec => `
          <div class="flex flex-col gap-1">
            <span class="px-3 text-[10px] font-extrabold uppercase tracking-wider mb-0.5"
                  style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(sec.title)}</span>
            ${sec.items.map(item => {
              const isActive = currentHash === item.href || (item.href !== '#/' && currentHash.startsWith(item.href + '/'));
              return `
                <a href="${item.href}"
                   class="shrink-0 flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] font-bold transition-all hover:bg-black/5 active:scale-[0.98]"
                   style="${isActive
                     ? 'background-color: var(--color-footer-active-bg); color: var(--color-footer-active);'
                     : 'color: var(--color-footer-text, #0F1B3D);'}">
                  <i data-lucide="${item.icon}" class="w-4 h-4 shrink-0"
                     style="${isActive ? 'color: var(--color-footer-active);' : 'color: var(--color-footer-text-muted, #64748B);'}"></i>
                  <span class="truncate">${escapeHtml(item.label)}</span>
                </a>
              `;
            }).join('')}
          </div>
        `).join('')}
      </div>

      <!-- Footer Status Anggota / Pintasan Cepat -->
      <div class="px-4 py-3 border-t shrink-0"
           style="border-color: var(--color-footer-border, rgba(226, 232, 240, 0.7));">
        ${isLoggedIn && member ? `
          <a href="#/anggota" class="flex items-center gap-2.5 p-2 rounded-2xl hover:bg-black/5 transition">
            <div class="w-8 h-8 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0">
              ${escapeHtml(getInitials(member.name || 'A'))}
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold truncate" style="color: var(--color-footer-text, #0F1B3D);">${escapeHtml(member.name || 'Anggota')}</div>
              <div class="text-[11px] truncate" style="color: var(--color-footer-text-muted, #64748B);">${escapeHtml(member.jabatan || 'Pusat Anggota')}</div>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--color-footer-text-muted, #64748B);"></i>
          </a>
        ` : (isAdminLoggedIn && adminUser ? `
          <a href="#/admin" class="flex items-center gap-2.5 p-2 rounded-2xl hover:bg-black/5 transition">
            <div class="w-8 h-8 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0">
              ${escapeHtml(getInitials(adminUser.name || 'AD'))}
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold truncate flex items-center gap-1.5" style="color: var(--color-footer-text, #0F1B3D);">
                <span class="truncate">${escapeHtml(adminUser.name || 'Admin')}</span>
                <span class="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-primary/15 text-primary shrink-0">Admin</span>
              </div>
              <div class="text-[11px] truncate" style="color: var(--color-footer-text-muted, #64748B);">Buka Panel Admin</div>
            </div>
            <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--color-footer-text-muted, #64748B);"></i>
          </a>
        ` : `
          <a href="#/masuk" class="w-full h-10 rounded-full font-bold text-[13px] flex items-center justify-center gap-2 transition hover:opacity-90 active:scale-95"
             style="background-color: var(--color-footer-active-bg); color: var(--color-footer-active);">
            <i data-lucide="log-in" class="w-4 h-4"></i>
            <span>Masuk Anggota / Admin</span>
          </a>
        `)}
      </div>
    </div>
  `;
}
