/**
 * Ormawa 2.0 - Notifications & Digital Ledger View (#/notifikasi & #/admin/notifikasi)
 * Daftar Notifikasi Relasional (Navigasi ke halaman khusus Detail Notifikasi)
 */
import { escapeHtml } from '../core/utils.js';
import { auth } from '../core/auth-store.js';
import { adminAuth } from '../core/admin-auth-store.js';
import { router } from '../core/router.js';
import { refreshIcons } from '../core/icons.js';
import { showToast } from '../components/toast.js';
import { renderListSkeleton } from '../components/skeleton.js';
import { renderEmptyState } from '../components/empty-state.js';
import { applyStagger } from '../core/motion.js';

let _activeTab = 'all'; // all | transaction | event | announcement
let _notifications = [];
let _unreadCount = 0;
let _currentScope = 'member';

function syncBellDot() {
  const unread = _notifications.filter(n => !Number(n.is_read)).length;
  _unreadCount = unread;
  const summaryEl = document.getElementById('notif-unread-summary');
  if (summaryEl) {
    summaryEl.textContent = unread > 0
      ? `${unread} notifikasi belum dibaca`
      : (_notifications.length > 0 ? 'Semua notifikasi sudah dibaca' : 'Belum ada notifikasi');
  }

  const bellBtn = _currentScope === 'admin'
    ? document.getElementById('btn-admin-bell')
    : document.getElementById('btn-topbar-bell');
  if (!bellBtn) return;

  const dotAttr = _currentScope === 'admin' ? 'data-admin-bell-dot' : 'data-bell-dot';
  const existingDot = bellBtn.querySelector(`[${dotAttr}]`);
  if (unread > 0) {
    if (!existingDot) {
      const dot = document.createElement('span');
      dot.setAttribute(dotAttr, '');
      dot.className = _currentScope === 'admin'
        ? 'absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white'
        : 'absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white';
      bellBtn.appendChild(dot);
    }
  } else if (existingDot) {
    existingDot.remove();
  }
}

export function renderNotificationView(org, { scope = 'member' } = {}) {
  _currentScope = scope === 'admin' ? 'admin' : 'member';
  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-7 pt-3 lg:pt-6 pb-6 gap-3.5 lg:max-w-4xl lg:mx-auto" id="notifications-root" data-scope="${_currentScope}">
      
      <!-- TOP ACTION BAR: RINGKASAN & TANDAI DIBACA -->
      <div class="flex items-center justify-between gap-2">
        <span id="notif-unread-summary" class="text-xs font-semibold text-slate-500">Memuat notifikasi...</span>
        <button type="button" id="btn-mark-all-read"
          class="h-8 px-3 rounded-xl bg-white border border-slate-200/80 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 active:scale-95 transition shadow-2xs shrink-0"
          title="Tandai semua notifikasi telah dibaca">
          <i data-lucide="check-check" class="w-3.5 h-3.5 text-primary"></i>
          <span>Tandai Dibaca</span>
        </button>
      </div>

      <!-- FILTER TABS -->
      <div class="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/60">
        <button type="button" class="notif-tab-btn py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition text-center truncate ${_activeTab === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-tab="all">
          Semua
        </button>
        <button type="button" class="notif-tab-btn py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition text-center truncate ${_activeTab === 'transaction' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-tab="transaction">
          Transaksi
        </button>
        <button type="button" class="notif-tab-btn py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition text-center truncate ${_activeTab === 'event' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-tab="event">
          Kegiatan
        </button>
        <button type="button" class="notif-tab-btn py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition text-center truncate ${_activeTab === 'announcement' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}" data-tab="announcement">
          ${_currentScope === 'admin' ? 'Pendaftar' : 'Pengumuman'}
        </button>
      </div>

      <!-- CONTAINER LIST -->
      <div id="notifications-list" class="flex flex-col gap-2.5">
        ${renderListSkeleton(5)}
      </div>

    </div>
  `;
}

function renderList() {
  const container = document.getElementById('notifications-list');
  if (!container) return;

  let filtered = _notifications;
  if (_activeTab === 'transaction') {
    filtered = _notifications.filter(n => n.entity_type === 'order' || n.entity_type === 'billing' || n.type === 'payment' || n.order_detail || n.billing_detail);
  } else if (_activeTab === 'event') {
    filtered = _notifications.filter(n => n.entity_type === 'event' || n.type === 'event' || n.event_detail);
  } else if (_activeTab === 'announcement') {
    filtered = _currentScope === 'admin'
      ? _notifications.filter(n => n.entity_type === 'profile' || n.entity_type === 'announcement' || n.type === 'announcement')
      : _notifications.filter(n => n.entity_type === 'announcement' || n.type === 'announcement' || n.announcement_detail);
  }

  if (!filtered.length) {
    container.innerHTML = renderEmptyState({
      icon: 'bell-off',
      title: 'Tidak Ada Notifikasi',
      description: _activeTab !== 'all'
        ? 'Belum ada notifikasi pada kategori ini. Lihat semua notifikasi untuk info lengkap.'
        : 'Semua riwayat transaksi dan pembaruan terbaru akan tercatat di sini.',
      actionText: _activeTab !== 'all' ? 'Lihat Semua Notifikasi' : 'Kembali ke Beranda',
      actionId: _activeTab !== 'all' ? 'btn-reset-notif-tab' : '',
      actionUrl: _activeTab !== 'all' ? '' : (_currentScope === 'admin' ? '#/admin' : '#/'),
      actionIcon: _activeTab !== 'all' ? 'layers' : 'home'
    });
    document.getElementById('btn-reset-notif-tab')?.addEventListener('click', () => {
      document.querySelector('.notif-tab-btn[data-tab="all"]')?.click();
    });
    refreshIcons(container);
  applyStagger(container, '.notif-card', { delayStep: 42 });
    return;
  }

  container.innerHTML = filtered.map(item => {
    const isUnread = !Number(item.is_read);
    const isOrder = item.entity_type === 'order' || item.order_detail;
    const isBill = item.entity_type === 'billing' || item.billing_detail;
    const isEvent = item.entity_type === 'event' || item.event_detail;
    const isAnn = item.entity_type === 'announcement' || item.announcement_detail;
    const isProfile = item.entity_type === 'profile';

    let lucideIcon = 'bell';
    let iconBoxCls = 'text-blue-600 bg-blue-50 border-blue-100';
    let badgeText = 'Info';
    let badgeColor = 'bg-slate-100 text-slate-700';

    if (isOrder) {
      lucideIcon = 'shopping-cart';
      iconBoxCls = 'text-emerald-600 bg-emerald-50 border-emerald-100';
      badgeText = 'Pesanan Toko';
      badgeColor = 'bg-emerald-50 text-emerald-700 border border-emerald-200/70';
    } else if (isBill) {
      const bCat = item.billing_detail?.billing_type_name || 'Tagihan';
      const isRejected = item.type === 'warning' || (item.title || '').toLowerCase().includes('ditolak');
      const isLunas = item.billing_detail?.status === 'lunas' || (item.title || '').toLowerCase().includes('disetujui') || (item.title || '').toLowerCase().includes('lunas');
      const isDenda = bCat.toLowerCase().includes('denda');

      if (isRejected) {
        lucideIcon = 'x-circle';
        iconBoxCls = 'text-rose-600 bg-rose-50 border-rose-100';
        badgeText = isDenda ? 'Denda • Ditolak' : 'Tagihan • Ditolak';
        badgeColor = 'bg-rose-50 text-rose-700 border border-rose-200/70';
      } else if (isLunas) {
        lucideIcon = 'check-circle-2';
        iconBoxCls = 'text-emerald-600 bg-emerald-50 border-emerald-100';
        badgeText = isDenda ? 'Denda • Lunas' : 'Tagihan • Lunas';
        badgeColor = 'bg-emerald-50 text-emerald-700 border border-emerald-200/70';
      } else {
        lucideIcon = 'receipt';
        iconBoxCls = isDenda ? 'text-amber-600 bg-amber-50 border-amber-100' : 'text-indigo-600 bg-indigo-50 border-indigo-100';
        badgeText = isDenda ? 'Tagihan Denda' : 'Tagihan Kas';
        badgeColor = isDenda ? 'bg-amber-50 text-amber-700 border border-amber-200/70' : 'bg-indigo-50 text-indigo-700 border border-indigo-200/70';
      }
    } else if (isEvent) {
      const tLower = (item.title || '').toLowerCase();
      if (tLower.includes('presensi')) {
        lucideIcon = 'scan-face';
        iconBoxCls = 'text-emerald-600 bg-emerald-50 border-emerald-100';
        badgeText = 'Presensi';
        badgeColor = 'bg-emerald-50 text-emerald-700 border border-emerald-200/70';
      } else if (tLower.includes('kepanitiaan')) {
        lucideIcon = 'users';
        iconBoxCls = 'text-indigo-600 bg-indigo-50 border-indigo-100';
        badgeText = 'Kepanitiaan';
        badgeColor = 'bg-indigo-50 text-indigo-700 border border-indigo-200/70';
      } else {
        lucideIcon = 'calendar';
        iconBoxCls = 'text-amber-600 bg-amber-50 border-amber-100';
        badgeText = 'Kegiatan';
        badgeColor = 'bg-amber-50 text-amber-700 border border-amber-200/70';
      }
    } else if (isAnn) {
      lucideIcon = 'megaphone';
      iconBoxCls = 'text-blue-600 bg-blue-50 border-blue-100';
      badgeText = 'Pengumuman';
      badgeColor = 'bg-blue-50 text-blue-700 border border-blue-200/70';
    } else if (isProfile) {
      const tLower = (item.title || '').toLowerCase();
      if (_currentScope === 'admin' && (tLower.includes('pendaftar') || tLower.includes('pendaftaran'))) {
        lucideIcon = 'user-plus';
        iconBoxCls = 'text-primary bg-primary/10 border-primary/20';
        badgeText = 'Pendaftaran Baru';
        badgeColor = 'bg-primary/10 text-primary border border-primary/20';
      } else {
        lucideIcon = item.type === 'warning' ? 'shield-alert' : 'user-check';
        iconBoxCls = item.type === 'warning' ? 'text-amber-600 bg-amber-50 border-amber-100' : 'text-sky-600 bg-sky-50 border-sky-100';
        badgeText = 'Akun & Profil';
        badgeColor = item.type === 'warning' ? 'bg-amber-50 text-amber-700 border border-amber-200/70' : 'bg-sky-50 text-sky-700 border border-sky-200/70';
      }
    }

    const cleanTitle = (item.title || '').replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}✅❌📢💳🛍️🔔]+\s*/u, '');

    let extraMeta = '';
    if (isOrder && item.order_detail?.total) {
      extraMeta = `<span class="text-xs font-extrabold text-emerald-700">Rp\u00a0${Number(item.order_detail.total).toLocaleString('id-ID')}</span>`;
    } else if (isBill && item.billing_detail?.amount) {
      const isRejected = item.type === 'warning' || (item.title || '').toLowerCase().includes('ditolak');
      extraMeta = `<span class="text-xs font-extrabold ${isRejected ? 'text-rose-600' : 'text-slate-900'}">Rp\u00a0${Number(item.billing_detail.amount).toLocaleString('id-ID')}</span>`;
    } else if (isEvent && item.event_detail?.event_date) {
      const st = (item.event_detail.start_time || '').slice(0, 5);
      const et = (item.event_detail.end_time || '').slice(0, 5);
      const timeTxt = st ? ' ' + st + (et ? ' - ' + et : '') : '';
      extraMeta = `<span class="text-xs font-semibold text-amber-700">${escapeHtml(item.event_detail.event_date)}${timeTxt}</span>`;
    } else if (item.sender_name) {
      extraMeta = `<span class="text-[11px] font-medium text-slate-400">Oleh: ${escapeHtml(item.sender_name)}</span>`;
    }

    return `
      <div class="notif-card bg-white rounded-2xl border ${isUnread ? 'border-primary/40 shadow-xs ring-1 ring-primary/10' : 'border-[#E6E9F2]'} p-3.5 flex items-start gap-3 cursor-pointer hover:bg-slate-50/80 active:scale-[.99] transition"
        data-id="${item.id}">
        <div class="size-10 rounded-xl border ${iconBoxCls} flex items-center justify-center shrink-0 mt-0.5">
          <i data-lucide="${lucideIcon}" class="w-5 h-5"></i>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold px-2 py-0.5 rounded-full truncate ${badgeColor}">${escapeHtml(badgeText)}</span>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-[11px] text-slate-400">${formatTime(item.sent_at || item.created_at)}</span>
              ${isUnread ? `<span class="size-2 rounded-full bg-primary"></span>` : ''}
            </div>
          </div>
          <h4 class="text-[13px] font-bold ${isUnread ? 'text-slate-900' : 'text-slate-700'} leading-snug mt-1.5 line-clamp-1">${escapeHtml(cleanTitle)}</h4>
          <p class="text-xs text-slate-500 leading-relaxed mt-0.5 line-clamp-2">${escapeHtml(item.body || '')}</p>
          <div class="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div>${extraMeta}</div>
            <span class="text-xs text-primary font-bold flex items-center gap-0.5 shrink-0">Lihat Rincian <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Klik kartu -> navigasi ke halaman khusus Detail Notifikasi
  container.querySelectorAll('.notif-card').forEach(card => {
    card.addEventListener('click', () => {
      const id = Number(card.dataset.id);
      if (!id) return;
      router.navigate(_currentScope === 'admin' ? `/admin/notifikasi/${id}` : `/notifikasi/${id}`);
    });
  });

  refreshIcons(container);
  applyStagger(container, '.notif-card', { delayStep: 42 });
}

function formatTime(dateStr) {
  if (!dateStr) return 'Baru saja';
  try {
    const d = new Date(dateStr.replace(' ', 'T'));
    const now = new Date();
    const diffSec = Math.floor((now - d) / 1000);
    if (diffSec < 60) return 'Baru saja';
    if (diffSec < 3600) return Math.floor(diffSec / 60) + ' mnt lalu';
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + ' jam lalu';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  } catch (e) {
    return dateStr;
  }
}

export function attachNotificationListeners({ scope = 'member' } = {}) {
  _currentScope = scope === 'admin' ? 'admin' : 'member';
  loadNotifications(_currentScope);

  // Tab switching
  document.querySelectorAll('.notif-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _activeTab = btn.dataset.tab;
      document.querySelectorAll('.notif-tab-btn').forEach(b => {
        const isAct = b.dataset.tab === _activeTab;
        b.classList.toggle('bg-white', isAct);
        b.classList.toggle('text-slate-900', isAct);
        b.classList.toggle('shadow-2xs', isAct);
        b.classList.toggle('text-slate-600', !isAct);
      });
      renderList();
    });
  });

  // Mark all read
  document.getElementById('btn-mark-all-read')?.addEventListener('click', async () => {
    const apiClient = _currentScope === 'admin' ? adminAuth : auth;
    try {
      const data = await apiClient.fetchApi(`api/index.php?action=notifications-mark-read&scope=${_currentScope}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: _currentScope })
      });
      if (data?.success) {
        showToast('Semua notifikasi ditandai dibaca');
        _notifications.forEach(n => { n.is_read = 1; });
        syncBellDot();
        renderList();
      }
    } catch (e) {
      showToast('Gagal menandai notifikasi');
    }
  });
}

async function loadNotifications(scope = 'member') {
  const container = document.getElementById('notifications-list');
  const isAuth = scope === 'admin' ? adminAuth.isAdmin() : auth.isAuthenticated();
  const apiClient = scope === 'admin' ? adminAuth : auth;

  if (!isAuth) {
    _notifications = [];
    syncBellDot();
    renderList();
    return;
  }
  try {
    const data = await apiClient.fetchApi(`api/index.php?action=notifications&scope=${encodeURIComponent(scope)}`);
    if (data?.notifications) {
      _notifications = data.notifications;
      _unreadCount = data.unread_count || 0;
      syncBellDot();
      renderList();
    } else if (container) {
      renderList();
    }
  } catch (err) {
    console.error('Error loadNotifications:', err);
    if (container) renderList();
  }
}
