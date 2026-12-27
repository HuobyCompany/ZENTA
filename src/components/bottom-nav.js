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
      icon: 'shopping-cart'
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
        <div class="bn-scrub-pill" aria-hidden="true"></div>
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
                 class="bn-item flex-1 h-11 rounded-full flex items-center justify-center relative group transition-all"
                 style="background-color: var(--color-footer-active-bg, var(--color-primary-10)); color: var(--color-footer-active, var(--color-primary));"
                 data-url="${item.url}" data-label="${escapeHtml(item.label)}"
                 draggable="false"
                 aria-label="${item.label}" title="${item.label}" aria-current="page">
                <span class="bn-label" aria-hidden="true">${escapeHtml(item.label)}</span>
                ${item.isAvatar ? avatarHtml : `
                  <i data-lucide="${item.icon}" class="w-[22px] h-[22px]" data-stroke-width="2.4"></i>
                `}
              </a>
            `;
          }

          return `
            <a href="${item.url}"
               class="bn-item group flex-1 h-11 rounded-full flex items-center justify-center relative transition-all hover:bg-black/5 active:scale-95"
               style="color: var(--color-footer-text-muted, #64748B);"
               data-url="${item.url}" data-label="${escapeHtml(item.label)}"
               draggable="false"
               aria-label="${item.label}" title="${item.label}">
              <span class="bn-label" aria-hidden="true">${escapeHtml(item.label)}</span>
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

/* ==========================================================================
   LONG-PRESS SCRUBBING — tekan lama lalu geser jari melintasi item nav.
   Item yang disentuh/dilewati terangkat (spring) + label melayang di atas
   bar (hindari thumb occlusion), haptic ringan tiap perpindahan item,
   navigasi terjadi saat pointer dilepas (pointerup). Tap biasa tidak berubah.
   ========================================================================== */
const _scrub = {
  bound: false,
  state: 'idle', // idle | pending | scrubbing
  startX: 0,
  startY: 0,
  timer: null,
  index: -1,
  suppressClick: false
};

const SCRUB_LONG_PRESS_MS = 320;
const SCRUB_MOVE_TOLERANCE_PX = 14;

function _injectScrubStyles() {
  if (document.getElementById('bn-scrub-styles')) return;
  const s = document.createElement('style');
  s.id = 'bn-scrub-styles';
  s.textContent = `
    #bottom-nav-container nav { touch-action: pan-y; }
    #bottom-nav-container .bn-item,
    #bottom-nav-container .bn-item * {
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      -webkit-user-drag: none;
      touch-action: none;
    }
    #bottom-nav-container .bn-item {
      transition: transform .38s cubic-bezier(.34,1.56,.64,1), color .2s ease, background-color .2s ease;
    }
    #bottom-nav-container .bn-label {
      position: absolute;
      left: 50%;
      bottom: calc(100% + 12px);
      transform: translate(-50%, 8px) scale(.75);
      transform-origin: bottom center;
      padding: 5px 11px;
      border-radius: 999px;
      background: #0F1B3D;
      color: #FFFFFF;
      font-size: 11px;
      font-weight: 700;
      line-height: 1.2;
      white-space: nowrap;
      letter-spacing: .01em;
      box-shadow: 0 8px 20px rgba(15,23,42,.28);
      opacity: 0;
      pointer-events: none;
      transition: opacity .18s ease, transform .3s cubic-bezier(.34,1.56,.64,1);
      z-index: 70;
    }
    #bottom-nav-container .bn-item.bn-scrub-on {
      transform: translateY(-16px) scale(1.14);
      color: var(--color-primary, #2347E0) !important;
      z-index: 60;
    }
    #bottom-nav-container .bn-item.bn-scrub-on .bn-label {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
    #bottom-nav-container nav.bn-scrubbing { user-select: none; -webkit-user-select: none; }
    /* Pill indikator aktif yang meluncur real-time mengikuti slot saat scrubbing */
    #bottom-nav-container .bn-scrub-pill {
      position: absolute;
      top: 0;
      left: 0;
      height: 44px;
      border-radius: 9999px;
      background: var(--color-footer-active-bg, var(--color-primary-10));
      opacity: 0;
      pointer-events: none;
      z-index: 0;
      transition: transform .38s cubic-bezier(.34,1.56,.64,1), opacity .18s ease, width .2s ease;
    }
    /* Saat scrubbing, bg statis item aktif disembunyikan — pill jadi satu-satunya indikator */
    #bottom-nav-container nav.bn-scrubbing .bn-item[aria-current="page"] {
      background-color: transparent !important;
    }
    @media (prefers-reduced-motion: reduce) {
      #bottom-nav-container .bn-item,
      #bottom-nav-container .bn-label { transition-duration: .01ms !important; }
    }
    /* Isolasi scroll & hover selama gesture nav:
       - overscroll-behavior mencegah scroll-chaining ke parent
       - pointer-events:none pada konten saat scrub/hold aktif mencegah
         hover palsu & scroll baru pada konten (hit-test .bn-item/.hm-item
         tidak terpengaruh karena berada di luar #content-container) */
    html { overscroll-behavior: contain; }
    #content-container, #content-container [class*="overflow-y"] { overscroll-behavior: contain; }
    body:has(#bottom-nav-container nav.bn-scrubbing) #content-container,
    body:has(.hm-panel) #content-container {
      pointer-events: none;
    }
  `;
  document.head.appendChild(s);
}

function _scrubItems() {
  return [...document.querySelectorAll('#bottom-nav-container .bn-item')];
}

function _scrubIndexFromX(x) {
  const items = _scrubItems();
  if (!items.length) return -1;
  let best = 0, bestDist = Infinity;
  items.forEach((it, i) => {
    const r = it.getBoundingClientRect();
    const d = Math.abs(x - (r.left + r.width / 2));
    if (d < bestDist) { bestDist = d; best = i; }
  });
  return best;
}

function _scrubPill() {
  return document.querySelector('#bottom-nav-container .bn-scrub-pill');
}

function _scrubSetIndex(i) {
  // Guard ketat: hanya boleh mengubah highlight saat mode scrubbing aktif
  // (state ini hanya dicapai lewat long-press pada .bn-item)
  if (_scrub.state !== 'scrubbing' || i === _scrub.index) return;
  _scrub.index = i;
  const items = _scrubItems();
  items.forEach((it, idx) => {
    const on = idx === i;
    it.classList.toggle('bn-scrub-on', on);
    it.querySelector('.bn-label')?.classList.toggle('bn-label-on', on);
  });
  // Geser pill indikator ke slot yang di-hover (spring) — commit ke rute saat pointerup
  const pill = _scrubPill();
  const target = items[i];
  if (pill && target) {
    pill.style.width = target.offsetWidth + 'px';
    pill.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
    pill.style.opacity = '1';
  }
  if (i >= 0 && navigator.vibrate) navigator.vibrate(8);
}

function _scrubClear() {
  _scrubItems().forEach((it) => {
    it.classList.remove('bn-scrub-on');
    it.querySelector('.bn-label')?.classList.remove('bn-label-on');
  });
  const pill = _scrubPill();
  if (pill) pill.style.opacity = '0';
  _scrub.index = -1;
}

function _scrubEnd(clientX) {
  // Gesture yang sudah ditangani hold-menu shortcut: biarkan hold-menu yang memutuskan navigasi
  const hmHandled = document.documentElement.hasAttribute('data-hm-handled');
  document.documentElement.removeAttribute('data-hm-handled');
  if (hmHandled) {
    if (_scrub.state === 'scrubbing') {
      _scrubClear();
      document.querySelector('#bottom-nav-container nav')?.classList.remove('bn-scrubbing');
    }
    _scrub.state = 'idle';
    return;
  }
  if (_scrub.state === 'scrubbing') {
    const items = _scrubItems();
    const idx = _scrubIndexFromX(clientX);
    const url = items[idx]?.dataset.url || '';
    _scrub.suppressClick = true;
    _scrubClear();
    document.querySelector('#bottom-nav-container nav')?.classList.remove('bn-scrubbing');
    _scrub.state = 'idle';
    if (url && url !== window.location.hash) window.location.hash = url;
  } else {
    clearTimeout(_scrub.timer);
    _scrub.state = 'idle';
  }
}

/**
 * Aktifkan interaksi long-press scrubbing pada bottom nav publik.
 * Idempoten — aman dipanggil ulang setiap render; listener dipasang sekali
 * secara delegated di window/document.
 */
export function attachBottomNavScrub() {
  _injectScrubStyles();
  if (_scrub.bound) return;
  _scrub.bound = true;

  document.addEventListener('pointerdown', (e) => {
    const item = e.target.closest?.('#bottom-nav-container .bn-item');
    if (!item) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    _scrub.state = 'pending';
    _scrub.startX = e.clientX;
    _scrub.startY = e.clientY;
    _scrub.index = -1;
    clearTimeout(_scrub.timer);
    _scrub.timer = setTimeout(() => {
      if (_scrub.state !== 'pending') return;
      _scrub.state = 'scrubbing';
      document.querySelector('#bottom-nav-container nav')?.classList.add('bn-scrubbing');
      _scrubSetIndex(_scrubIndexFromX(_scrub.startX));
      if (navigator.vibrate) navigator.vibrate(14);
    }, SCRUB_LONG_PRESS_MS);
  }, { passive: true });

  document.addEventListener('pointermove', (e) => {
    if (_scrub.state === 'pending') {
      if (Math.abs(e.clientX - _scrub.startX) > SCRUB_MOVE_TOLERANCE_PX ||
          Math.abs(e.clientY - _scrub.startY) > SCRUB_MOVE_TOLERANCE_PX) {
        clearTimeout(_scrub.timer);
        _scrub.state = 'idle';
      }
      return;
    }
    if (_scrub.state === 'scrubbing') {
      _scrubSetIndex(_scrubIndexFromX(e.clientX));
    }
  }, { passive: true });

  document.addEventListener('pointerup', (e) => _scrubEnd(e.clientX));
  document.addEventListener('pointercancel', () => {
    clearTimeout(_scrub.timer);
    _scrubClear();
    document.querySelector('#bottom-nav-container nav')?.classList.remove('bn-scrubbing');
    _scrub.state = 'idle';
  });

  // Scroll di luar panel shortcut -> batalkan gesture sepenuhnya.
  // Scroll internal .hm-panel (daftar shortcut) tetap diizinkan.
  // Capture phase menangkap scroll non-bubbling dari seluruh scroll container.
  document.addEventListener('scroll', (e) => {
    if (_scrub.state === 'idle') return;
    const t = e.target;
    if (t instanceof Element && t.closest?.('.hm-panel')) return;
    clearTimeout(_scrub.timer);
    _scrubClear();
    document.querySelector('#bottom-nav-container nav')?.classList.remove('bn-scrubbing');
    _scrub.state = 'idle';
  }, true);

  // Cegah context menu / callout selama mode scrub
  document.addEventListener('contextmenu', (e) => {
    if (_scrub.state !== 'idle' && e.target.closest?.('#bottom-nav-container')) e.preventDefault();
  });

  // Serap klik yang menyusul pointerup pada mode scrub agar tidak double-navigate
  document.addEventListener('click', (e) => {
    if (_scrub.suppressClick) {
      e.preventDefault();
      e.stopPropagation();
      _scrub.suppressClick = false;
    }
  }, true);

  // Cegah native link-drag browser (URL terseret saat drag mouse)
  document.addEventListener('dragstart', (e) => {
    if (e.target.closest?.('#bottom-nav-container .bn-item')) e.preventDefault();
  });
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
