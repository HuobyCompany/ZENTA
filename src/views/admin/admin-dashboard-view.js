/**
 * Ormawa 2.0 - Admin Executive Dashboard View (#/admin)
 * Fase 3: Integrasi Finansial, Dashboard Eksekutif Ramah Pengguna,
 * Rekapitulasi Realisasi Proker, dan Action Center Persetujuan Cepat.
 */
import { escapeHtml, resolvePhotoUrl, secureFileUrl } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { showToast } from '../../components/toast.js';
import { animateRollingNumber, applyStagger } from '../../core/motion.js';

let _dashboardData = null;

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

export function renderAdminDashboardView(org) {
  const admin = adminAuth.getAdmin();
  const shortName = org?.meta?.shortName || 'Ormawa';

  const canAccess = (feature) => {
    if (!admin) return false;
    return Array.isArray(admin.permissions) && admin.permissions.includes(feature);
  };

  const rawGroups = [
    {
      label: 'Kesekretariatan',
      items: [
        { href: '#/admin/surat', icon: 'file-text', label: 'Arsip Surat', feature: 'surat' },
      ]
    },
    {
      label: 'Keuangan',
      items: [
        { href: '#/admin/kas', icon: 'wallet', label: 'Buku Kas & Kwitansi', feature: 'kas' },
        { href: '#/admin/kas-tagihan', icon: 'receipt', label: 'Penagihan & Iuran', feature: 'kas' },
        { href: '#/admin/kas-pengaturan', icon: 'settings', label: 'Setting Pembayaran', feature: 'kas' },
      ]
    },
    {
      label: 'Manajemen Event',
      items: [
        { href: '#/admin/kegiatan', icon: 'calendar', label: 'Kegiatan & Absensi', feature: 'kegiatan' },
      ]
    },
    {
      label: 'Keorganisasian & SDM',
      items: [
        { href: '#/admin/struktur', icon: 'network', label: 'Struktur Pengurus', feature: 'struktur' },
        { href: '#/admin/anggota', icon: 'users', label: 'Data Anggota & Verifikasi', feature: 'anggota' },
        { href: '#/admin/form-pendaftaran', icon: 'form-input', label: 'Form Pendaftaran', feature: 'anggota' },
      ]
    },
    {
      label: 'Kewirausahaan',
      items: [
        { href: '#/admin/produk', icon: 'package', label: 'Katalog Produk', feature: 'produk' },
        { href: '#/admin/pesanan', icon: 'shopping-cart', label: 'Pesanan Masuk', feature: 'produk' },
      ]
    },
    {
      label: 'Media & Informasi',
      items: [
        { href: '#/admin/pengumuman', icon: 'megaphone', label: 'Pengumuman', feature: 'pengumuman' },
        { href: '#/admin/artikel', icon: 'newspaper', label: 'Artikel & Berita', feature: 'artikel' },
        { href: '#/admin/galeri', icon: 'images', label: 'Galeri Dokumentasi', feature: 'galeri' },
      ]
    },
    {
      label: 'Pengaturan & Sistem',
      items: [
        { href: '#/admin/organisasi', icon: 'sliders', label: 'Profil Organisasi', feature: 'admin_users' },
        { href: '#/admin/tema', icon: 'palette', label: 'Tema & Tampilan', feature: 'admin_users' },
        { href: '#/admin/users', icon: 'user-cog', label: 'Kelola Admin & Hak Akses', feature: 'admin_users' },
        { href: '#/admin/panduan', icon: 'book-open', label: 'Panduan Sistem ZENTA', feature: null },
      ]
    },
  ];

  const groups = rawGroups.map(g => ({
    label: g.label,
    items: g.items.filter(it => {
      return !it.feature || canAccess(it.feature) || (it.feature === 'verifikasi_profil' && canAccess('anggota'));
    })
  })).filter(g => g.items.length > 0);

  const roleBadge = admin?.isCommitteeAdmin
    ? `${escapeHtml(admin.committeeRole || 'Panitia')} - ${escapeHtml(admin.committeeName || 'Acara')}`
    : canAccess('admin_users')
    ? 'Administrator'
    : 'Pengurus Ormawa';

  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Selamat Pagi' : hour < 15 ? 'Selamat Siang' : hour < 18 ? 'Selamat Sore' : 'Selamat Malam';
  const todayStr = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });

  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-7 pt-4 lg:pt-6 pb-8 lg:pb-10 gap-4 lg:gap-6 bg-[var(--color-bg,#F6F7FB)]" id="admin-dashboard-root">
      
      <!-- 1. HERO CARD GRADIEN DINAMIS (TANPA EMBEL-EMBEL) -->
      <div class="relative overflow-hidden rounded-[24px] p-5 shadow-md flex flex-col gap-4 text-primary-contrast"
           style="background: linear-gradient(135deg, var(--color-primary, #1E293B) 0%, color-mix(in srgb, var(--color-primary, #1E293B) 75%, #0F172A) 100%);">
        <div class="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-white/10 blur-2xl"></div>
        <div class="pointer-events-none absolute -left-8 -bottom-10 w-32 h-32 rounded-full bg-white/5 blur-xl"></div>

        <!-- Header Sapaan & Tanggal -->
        <div class="relative flex items-start justify-between gap-2 border-b border-white/15 pb-3">
          <div class="min-w-0">
            <span class="text-[11px] font-semibold opacity-75 block">${escapeHtml(todayStr)}</span>
            <h2 class="text-base sm:text-lg font-black leading-tight truncate mt-0.5">${greeting}, ${escapeHtml(admin?.name || 'Pengurus')}</h2>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-[10px] font-extrabold shrink-0 border border-white/15">
            ${roleBadge}
          </span>
        </div>

        <!-- Total Saldo Kas Organisasi -->
        <div class="relative">
          <span class="text-xs font-semibold opacity-80 block">Total Saldo Kas Organisasi</span>
          <div class="text-2xl sm:text-3xl font-black tracking-tight mt-1" id="dash-kas-balance">
            Memuat saldo...
          </div>
        </div>

        <!-- Arus Kas Bulan Berjalan -->
        <div class="relative grid grid-cols-2 gap-2.5 pt-1">
          <div class="bg-white/10 backdrop-blur-xs border border-white/10 p-3 rounded-2xl">
            <span class="text-[10px] font-bold uppercase tracking-wider opacity-75 block">Pemasukan Bulan Ini</span>
            <span class="text-xs sm:text-sm font-black text-emerald-300 block mt-0.5" id="dash-income-month">+Rp 0</span>
          </div>
          <div class="bg-white/10 backdrop-blur-xs border border-white/10 p-3 rounded-2xl">
            <span class="text-[10px] font-bold uppercase tracking-wider opacity-75 block">Pengeluaran Bulan Ini</span>
            <span class="text-xs sm:text-sm font-black text-rose-300 block mt-0.5" id="dash-expense-month">-Rp 0</span>
          </div>
        </div>
      </div>

      <!-- 2. RINGKASAN AKTIVITAS LANGSUNG (KPI PULSE) -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3.5">
        <a href="#/admin/anggota" class="bg-white rounded-2xl p-3.5 border border-[#E6E9F2] shadow-2xs hover:border-primary/40 active:scale-[0.98] transition flex items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Anggota Aktif</span>
            <span class="text-lg font-black text-slate-900 mt-0.5 block" id="kpi-active-members">-</span>
          </div>
          <i data-lucide="users" class="w-5 h-5 text-blue-600 shrink-0"></i>
        </a>

        <a href="#/admin/kegiatan" class="bg-white rounded-2xl p-3.5 border border-[#E6E9F2] shadow-2xs hover:border-primary/40 active:scale-[0.98] transition flex items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Agenda & Event</span>
            <span class="text-lg font-black text-slate-900 mt-0.5 block" id="kpi-total-events">-</span>
          </div>
          <i data-lucide="calendar-days" class="w-5 h-5 text-indigo-600 shrink-0"></i>
        </a>

        <a href="#/admin/pesanan" class="bg-white rounded-2xl p-3.5 border border-[#E6E9F2] shadow-2xs hover:border-primary/40 active:scale-[0.98] transition flex items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Pesanan Aktif</span>
            <span class="text-lg font-black text-slate-900 mt-0.5 block" id="kpi-pending-orders">-</span>
          </div>
          <i data-lucide="shopping-cart" class="w-5 h-5 text-amber-600 shrink-0"></i>
        </a>

        <a href="#/admin/kas-tagihan" class="bg-white rounded-2xl p-3.5 border border-[#E6E9F2] shadow-2xs hover:border-primary/40 active:scale-[0.98] transition flex items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Tagihan Aktif</span>
            <span class="text-lg font-black text-slate-900 mt-0.5 block" id="kpi-unpaid-bills">-</span>
          </div>
          <i data-lucide="receipt" class="w-5 h-5 text-emerald-600 shrink-0"></i>
        </a>
      </div>

      <!-- 2. ACTION CENTER: PERSETUJUAN PEMBAYARAN MENUNGGU KONFIRMASI -->
      <div id="section-action-center" class="hidden flex-col gap-2.5">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-1.5">
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
            <span class="text-[11px] font-black uppercase tracking-wider text-slate-600">Perlu Verifikasi Pengurus</span>
          </div>
          <span id="action-center-count" class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
            0 menunggu
          </span>
        </div>

        <div id="action-center-list" class="flex flex-col lg:grid lg:grid-cols-2 gap-2 lg:gap-3">
          <!-- Diisi secara dinamis via JS -->
        </div>
      </div>

      <!-- 3. GRUP MENU ADMINISTRATOR LENGKAP -->
      <div class="flex flex-col gap-4 mt-2">
        ${groups.map(g => `
          <div>
            <div class="text-xs font-bold uppercase tracking-wider mb-2 px-1" style="color: var(--color-bg-text-muted, #94A3B8);">${g.label}</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 lg:gap-3">
              ${g.items.map(item => `
                <a href="${item.href}" class="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs hover:border-primary/40 active:scale-[0.98] transition group">
                  <div class="w-6 h-6 flex items-center justify-center shrink-0 transition-colors"
                       style="color: var(--color-icon);">
                    <i data-lucide="${item.icon}" class="w-5 h-5"></i>
                  </div>
                  <div class="min-w-0 flex-1">
                    <span class="text-xs sm:text-sm font-bold text-slate-800 leading-tight block truncate group-hover:text-primary transition">${item.label}</span>
                  </div>
                  <i data-lucide="chevron-right" class="w-4 h-4 text-slate-300 group-hover:text-primary transition shrink-0"></i>
                </a>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>

      <!-- MODAL PREVIEW BUKTI PEMBAYARAN -->
      <div id="modal-preview-proof" class="hidden fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl max-w-sm w-full p-4 flex flex-col gap-3 shadow-xl">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-black text-slate-900">Bukti Transfer</h4>
            <button type="button" id="btn-close-preview-proof" class="size-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs">
              <i data-lucide="x"></i>
            </button>
          </div>
          <div class="w-full max-h-[350px] overflow-auto rounded-xl border border-slate-100 flex items-center justify-center bg-slate-50">
            <img id="img-preview-proof-src" src="" alt="Bukti Transfer" class="max-w-full max-h-[320px] object-contain">
          </div>
        </div>
      </div>

    </div>
  `;
}

export function attachAdminDashboardListeners() {
  const balanceEl = document.getElementById('dash-kas-balance');
  const incEl = document.getElementById('dash-income-month');
  const expEl = document.getElementById('dash-expense-month');
  const unpaidBadge = document.getElementById('badge-unpaid-bills');
  const unpaidLabel = document.getElementById('label-unpaid-amount');
  const storeBadge = document.getElementById('badge-store-orders');
  const storeLabel = document.getElementById('label-store-revenue');
  const prokerLabel = document.getElementById('label-proker-count');
  const actionSection = document.getElementById('section-action-center');
  const actionCount = document.getElementById('action-center-count');
  const actionList = document.getElementById('action-center-list');
  const prokerContainer = document.getElementById('proker-budgets-container');

  const modalProof = document.getElementById('modal-preview-proof');
  const imgProof = document.getElementById('img-preview-proof-src');
  document.getElementById('btn-close-preview-proof')?.addEventListener('click', () => {
    modalProof?.classList.add('hidden');
  });

  const loadDashboardData = async () => {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-dashboard');
      if (!res || !res.success || res.error) {
        const msg = res?.message || 'Gagal memuat data dasbor';
        if (balanceEl) balanceEl.textContent = 'Gagal memuat';
        if (incEl) incEl.textContent = '-';
        if (expEl) expEl.textContent = '-';
        if (prokerContainer) {
          prokerContainer.innerHTML = `<div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-center">${escapeHtml(msg)}</div>`;
        }
        showToast(msg, 'error');
        return;
      }
      _dashboardData = res;

      // 1. Update Hero Card Kas (Rolling Number)
      if (balanceEl) animateRollingNumber(balanceEl, res.summary?.balance || 0, { format: 'currency' });
      if (incEl) animateRollingNumber(incEl, res.summary?.income_month || 0, { format: 'currency', prefix: '+Rp\u00a0' });
      if (expEl) animateRollingNumber(expEl, res.summary?.expense_month || 0, { format: 'currency', prefix: '-Rp\u00a0' });

      // 2. Update KPI Pulse Cards (Rolling Number)
      const kpiMembers = document.getElementById('kpi-active-members');
      const kpiEvents = document.getElementById('kpi-total-events');
      const kpiOrders = document.getElementById('kpi-pending-orders');
      const kpiBills = document.getElementById('kpi-unpaid-bills');
      if (kpiMembers) animateRollingNumber(kpiMembers, res.counts?.activeMembers ?? res.counts?.members ?? 0);
      if (kpiEvents) animateRollingNumber(kpiEvents, res.counts?.events ?? res.summary?.total_prokers ?? 0);
      if (kpiOrders) animateRollingNumber(kpiOrders, res.summary?.store_orders_count ?? 0);
      if (kpiBills) animateRollingNumber(kpiBills, res.summary?.unpaid_bills_count ?? 0);

      // 3. Render Action Center (Pending Approvals)
      const pendingBills = res.pending_approvals?.billing_payments || [];
      const pendingOrders = res.pending_approvals?.orders || [];
      const totalPending = pendingBills.length + pendingOrders.length;

      if (totalPending > 0 && actionSection && actionList) {
        actionSection.classList.remove('hidden');
        actionSection.classList.add('flex');
        if (actionCount) actionCount.textContent = `${totalPending} menunggu`;

        let actionHtml = '';

        // Pending Iuran
        pendingBills.forEach(b => {
          actionHtml += `
            <div class="p-3 rounded-2xl bg-white border border-amber-200 shadow-2xs flex items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-emerald-100 text-emerald-800">Iuran Kas</span>
                  <span class="text-xs font-black text-slate-900 truncate">${escapeHtml(b.member_name)}</span>
                </div>
                <p class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(b.billing_label)} • <strong class="text-slate-800">${formatRupiah(b.amount_paid)}</strong></p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${b.proof_path ? `
                  <button type="button" class="btn-view-proof size-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs" data-src="${escapeHtml(secureFileUrl(b.proof_path))}" title="Lihat Bukti Transfer">
                    <i data-lucide="eye"></i>
                  </button>
                ` : ''}
                <button type="button" class="btn-quick-approve h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 transition shadow-2xs active:scale-95" data-type="billing" data-id="${b.payment_id}">
                  <i data-lucide="check"></i>
                  <span>Setujui</span>
                </button>
              </div>
            </div>
          `;
        });

        // Pending Pesanan Toko
        pendingOrders.forEach(o => {
          actionHtml += `
            <div class="p-3 rounded-2xl bg-white border border-blue-200 shadow-2xs flex items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-blue-100 text-blue-800">Toko / Danus</span>
                  <span class="text-xs font-black text-slate-900 truncate">${escapeHtml(o.buyer_name)}</span>
                </div>
                <p class="text-[11px] text-slate-500 truncate mt-0.5">Order #${escapeHtml(o.order_code || o.order_id)} • <strong class="text-slate-800">${formatRupiah(o.total)}</strong></p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${o.proof_path ? `
                  <button type="button" class="btn-view-proof size-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs" data-src="${escapeHtml(secureFileUrl(o.proof_path))}" title="Lihat Bukti Transfer">
                    <i data-lucide="eye"></i>
                  </button>
                ` : ''}
                <button type="button" class="btn-quick-approve h-8 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1 transition shadow-2xs active:scale-95" data-type="order" data-id="${o.order_id}">
                  <i data-lucide="check"></i>
                  <span>Setujui</span>
                </button>
              </div>
            </div>
          `;
        });

        actionList.innerHTML = actionHtml;

        // Pasang event listener preview bukti
        actionList.querySelectorAll('.btn-view-proof').forEach(btn => {
          btn.addEventListener('click', () => {
            const src = btn.dataset.src;
            if (imgProof && modalProof && src) {
              imgProof.src = src;
              modalProof.classList.remove('hidden');
            }
          });
        });

        // Pasang event listener quick approve
        actionList.querySelectorAll('.btn-quick-approve').forEach(btn => {
          btn.addEventListener('click', async () => {
            const type = btn.dataset.type;
            const id = btn.dataset.id;
            btn.disabled = true;
            btn.innerHTML = `<span class="inline-block animate-spin size-3 border-2 border-white border-t-transparent rounded-full mr-1"></span>Proses...`;

            try {
              const appRes = await adminAuth.fetchApi('api/index.php?action=admin-quick-approve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type, id })
              });

              if (appRes?.success) {
                showToast(appRes.message || 'Pembayaran berhasil disetujui!', 'success');
                loadDashboardData();
              } else {
                showToast(appRes?.message || 'Gagal memverifikasi', 'error');
                btn.disabled = false;
                btn.innerHTML = `<i data-lucide="check"></i><span>Setujui</span>`;
              }
            } catch {
              showToast('Terjadi kesalahan jaringan', 'error');
              btn.disabled = false;
              btn.innerHTML = `<i data-lucide="check"></i><span>Setujui</span>`;
            }
          });
        });

      } else if (actionSection) {
        actionSection.classList.add('hidden');
      }

    } catch (err) {
      console.error('Error loading dashboard data:', err);
      if (balanceEl) balanceEl.textContent = 'Gagal memuat';
      if (prokerContainer) {
        prokerContainer.innerHTML = `<div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-center">Koneksi ke server gagal. Muat ulang halaman untuk mencoba lagi.</div>`;
      }
      showToast('Gagal terhubung ke server untuk memuat dasbor', 'error');
    }
  };

  loadDashboardData();
}
