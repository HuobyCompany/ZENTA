/**
 * Ormawa 2.0 - Bottom Navigation Component
 * 5 Menu Footer: Beranda, Artikel, Toko, Kegiatan, Masuk/Profil (satu bahasa: Indonesia)
 */
import { store } from '../core/data-store.js';
import { auth } from '../core/auth-store.js';
import { adminAuth } from '../core/admin-auth-store.js';
import { escapeHtml, getInitials, resolvePhotoUrl } from '../core/utils.js';

const HIDDEN_FOOTER_VIEWS = [
  'product-detail',
  'market-cart',
  'market-checkout',
  'market-payment',
  'market-result',
  'event-detail',
  'event-registration',
  'event-payment',
  'article-detail',
  'album-detail',
  'notification-detail'
];

export function renderBottomNav({ org, currentView }) {
  if (!org) return '';
  if (currentView && currentView.startsWith('admin-')) return '';
  if (HIDDEN_FOOTER_VIEWS.includes(currentView)) return '';

  const isHome = currentView === 'home';
  const isArticle = currentView === 'articles' || currentView === 'article-detail';
  const isMarket = currentView === 'market' || currentView === 'product-detail' || currentView === 'market-checkout' || currentView === 'market-payment' || currentView === 'market-result';
  const isEvents = currentView === 'events' || currentView === 'event-detail' || currentView === 'event-registration' || currentView === 'event-payment';
  const isLogin = currentView === 'login';
  const isMember = currentView.startsWith('member-') || currentView === 'notification';

  const isLoggedIn = auth.isAuthenticated();
  const currentMember = auth.getMember();
  const isAdminLoggedIn = !isLoggedIn && adminAuth.isAdmin();
  const currentAdmin = isAdminLoggedIn ? adminAuth.getAdmin() : null;

  const items = [
    {
      key: 'home',
      label: 'Beranda',
      url: '#/',
      active: isHome,
      icon: 'home'
    },
    {
      key: 'article',
      label: 'Artikel',
      url: '#/artikel',
      active: isArticle,
      icon: 'newspaper'
    },
    {
      key: 'market',
      label: 'Toko',
      url: '#/market',
      active: isMarket,
      icon: 'shopping-bag'
    },
    {
      key: 'kegiatan',
      label: 'Kegiatan',
      url: '#/kegiatan',
      active: isEvents,
      icon: 'calendar'
    },
    isLoggedIn ? {
      key: 'profil',
      label: 'Profil',
      url: '#/anggota',
      active: isMember,
      isAvatar: true,
      photo: currentMember?.photo || '',
      initials: getInitials(currentMember?.name || 'A')
    } : (isAdminLoggedIn ? {
      key: 'admin',
      label: 'Admin',
      url: '#/admin',
      active: false,
      isAvatar: true,
      photo: '',
      initials: getInitials(currentAdmin?.name || 'AD')
    } : {
      key: 'login',
      label: 'Masuk',
      url: '#/masuk',
      active: isLogin,
      icon: 'user'
    })
  ];

  return `
    <div class="w-full px-3.5 pt-1 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pointer-events-none">
      <nav class="pointer-events-auto w-full rounded-full backdrop-blur-xl border px-2 py-1.5 flex items-center justify-around gap-1 shadow-[0_10px_28px_rgba(15,23,42,0.12)] relative z-50 transition-colors"
           style="background-color: color-mix(in srgb, var(--color-footer-bg, #FFFFFF) 92%, transparent); border-color: var(--color-footer-border, rgba(226, 232, 240, 0.85));"
           aria-label="Navigasi Bawah">
        ${items.map(item => {
          const avatarHtml = item.isAvatar ? (
            item.photo ? `
              <div class="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center text-[11px] font-black shrink-0 ${item.active ? 'ring-2' : 'ring-1 ring-white/40'}"
                   style="background-color: var(--color-primary, #2347E0); color: var(--color-primary-contrast, #FFFFFF); ${item.active ? '--tw-ring-color: var(--color-footer-active, #FFFFFF);' : ''}">
                <img src="${escapeHtml(resolvePhotoUrl(item.photo))}" alt="${escapeHtml(item.label)}" class="w-full h-full object-cover"
                     onerror="this.classList.add('hidden');if(this.nextElementSibling)this.nextElementSibling.classList.remove('hidden');">
                <span class="hidden">${escapeHtml(item.initials)}</span>
              </div>
            ` : `
              <div class="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${item.active ? 'ring-2' : ''}"
                   style="background-color: var(--color-primary, #2347E0); color: var(--color-primary-contrast, #FFFFFF); ${item.active ? '--tw-ring-color: var(--color-footer-active, #FFFFFF);' : ''}">
                ${escapeHtml(item.initials)}
              </div>
            `
          ) : '';

          if (item.active) {
            return `
              <a href="${item.url}"
                 class="flex-1 h-11 rounded-full flex items-center justify-center relative group transition-all"
                 style="background-color: var(--color-footer-active-bg, var(--color-primary-10)); color: var(--color-footer-active, var(--color-primary));"
                 aria-label="${item.label}" title="${item.label}" aria-current="page">
                ${item.isAvatar ? avatarHtml : `
                  <i data-lucide="${item.icon}" class="w-[22px] h-[22px]" data-stroke-width="2.4"></i>
                `}
              </a>
            `;
          }

          return `
            <a href="${item.url}"
               class="group flex-1 h-11 rounded-full flex items-center justify-center relative transition-all hover:bg-black/5 active:scale-95"
               style="color: var(--color-footer-text-muted, #64748B);"
               aria-label="${item.label}" title="${item.label}">
              ${item.isAvatar ? avatarHtml : `
                <i data-lucide="${item.icon}" class="w-[22px] h-[22px]" data-stroke-width="1.9"></i>
              `}
            </a>
          `;
        }).join('')}
      </nav>
    </div>
  `;
}

/**
 * Open "Lainnya" bottom sheet containing secondary routes and quick actions
 */
export function openMoreSheet(org) {
  const isJoinActive = store.isFeatureEnabled('join') && Boolean(org?.recruitment?.isOpen);
  const isFinanceActive = store.isFeatureEnabled('finance') && Number.isFinite(Number(org?.finance?.balance));

  const content = `
    <div class="flex flex-col gap-4 py-1">
      <div class="flex items-center justify-between pb-3 border-b border-[#E6E9F2]">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center font-bold text-sm">
            <i data-lucide="grid"></i>
          </div>
          <div>
            <h3 class="text-base font-bold text-slate-900 leading-tight">Menu Lainnya</h3>
            <p class="text-xs text-slate-500">Akses cepat informasi dan layanan organisasi</p>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <a href="#/galeri" class="p-3 rounded-2xl border border-[#E6E9F2] hover:bg-slate-50 active:scale-[.98] transition flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
            <i data-lucide="folder" class="text-lg"></i>
          </div>
          <div class="min-w-0">
            <div class="text-sm font-bold text-slate-900">Dokumentasi</div>
            <div class="text-[12px] text-slate-500 truncate">Foto kegiatan</div>
          </div>
        </a>

        <a href="#/struktur" class="p-3 rounded-2xl border border-[#E6E9F2] hover:bg-slate-50 active:scale-[.98] transition flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <i data-lucide="network" class="text-lg"></i>
          </div>
          <div class="min-w-0">
            <div class="text-sm font-bold text-slate-900">Pengurus</div>
            <div class="text-[12px] text-slate-500 truncate">Struktur organisasi</div>
          </div>
        </a>

        <a href="#/tentang" class="p-3 rounded-2xl border border-[#E6E9F2] hover:bg-slate-50 active:scale-[.98] transition flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <i data-lucide="badge" class="text-lg"></i>
          </div>
          <div class="min-w-0">
            <div class="text-sm font-bold text-slate-900">Tentang Kami</div>
            <div class="text-[12px] text-slate-500 truncate">Visi, misi, medsos</div>
          </div>
        </a>

        <a href="#/kontak" class="p-3 rounded-2xl border border-[#E6E9F2] hover:bg-slate-50 active:scale-[.98] transition flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
            <i data-lucide="mail" class="text-lg"></i>
          </div>
          <div class="min-w-0">
            <div class="text-sm font-bold text-slate-900">Kontak</div>
            <div class="text-[12px] text-slate-500 truncate">Sekretariat & medsos</div>
          </div>
        </a>

        ${isJoinActive ? `
          <a href="#/gabung" class="p-3 rounded-2xl border border-[#E6E9F2] hover:bg-slate-50 active:scale-[.98] transition flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
              <i data-lucide="user-plus" class="text-lg"></i>
            </div>
            <div class="min-w-0">
              <div class="text-sm font-bold text-slate-900">Pendaftaran</div>
              <div class="text-[12px] text-slate-500 truncate">Gabung anggota</div>
            </div>
          </a>
        ` : ''}

        ${!auth.isAuthenticated() ? `
        <a href="#/masuk" class="p-3 rounded-2xl border border-[#E6E9F2] hover:bg-slate-50 active:scale-[.98] transition flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
            <i data-lucide="log-in" class="text-lg"></i>
          </div>
          <div class="min-w-0">
            <div class="text-sm font-bold text-slate-900">Masuk</div>
            <div class="text-[12px] text-slate-500 truncate">Portal pengurus</div>
          </div>
        </a>
        ` : ''}

        ${isFinanceActive ? `
          <button type="button" id="btn-more-finance" class="p-3 rounded-2xl border border-[#E6E9F2] hover:bg-slate-50 active:scale-[.98] transition flex items-center gap-3 text-left">
            <div class="w-10 h-10 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
              <i data-lucide="wallet" class="text-lg"></i>
            </div>
            <div class="min-w-0">
              <div class="text-sm font-bold text-slate-900">Transparansi Kas</div>
              <div class="text-[12px] text-slate-500 truncate">Iuran & laporan</div>
            </div>
          </button>
        ` : ''}
      </div>
    </div>
  `;

  import('./bottom-sheet.js').then(({ bottomSheet }) => {
    bottomSheet.open({
      title: 'Layanan & Menu',
      content
    });

    const financeBtn = document.getElementById('btn-more-finance');
    if (financeBtn) {
      financeBtn.addEventListener('click', () => {
        openFinanceSheet(org);
      });
    }
  });
}

/**
 * Open Finance Transparency Sheet
 */
export function openFinanceSheet(org) {
  import('./bottom-sheet.js').then(({ bottomSheet }) => {
    bottomSheet.open({
      title: 'Transparansi Kas Organisasi',
      content: `
        <div class="flex flex-col gap-4 py-2">
          <div class="p-4 rounded-2xl bg-[var(--color-primary-10)] border border-[#E6E9F2] flex items-center justify-between">
            <div>
              <div class="text-xs text-slate-500 font-medium">Saldo Kas Aktif</div>
              <div class="text-2xl font-bold text-slate-900">Rp\u00a0${Number(org?.finance?.balance || 0).toLocaleString('id-ID')}</div>
            </div>
            <div class="w-11 h-11 rounded-xl bg-primary text-primary-contrast flex items-center justify-center text-xl">
              <i data-lucide="wallet"></i>
            </div>
          </div>
          <p class="text-sm text-slate-600 leading-relaxed">
            Sistem iuran dan pembukuan kas digital Ormawa 2.0 dikelola transparan demi akuntabilitas seluruh program kerja.
          </p>
        </div>
      `
    });
  });
}
