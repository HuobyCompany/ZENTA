/**
 * Ormawa 2.0 - Admin Dashboard Pendaftaran & Pembayaran Event (#/admin/kegiatan/pendaftaran)
 * Dashboard terpusat untuk memantau pendaftar, memverifikasi bukti transfer manual,
 * menyinkronkan status Midtrans Payment Gateway, dan mengekspor laporan keuangan event.
 */
import { escapeHtml, resolvePhotoUrl, secureFileUrl, waPhoneNumber } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal, showPromptModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { refreshIcons } from '../../core/icons.js';
import { exportMultiSheetXlsx, exportRowsToCsv } from '../../core/excel-export.js';
import { renderCustomDropdown, initCustomDropdowns, updateCustomDropdownOptions } from '../../core/dropdown.js';
import { renderEmptyState } from '../../components/empty-state.js';
import { renderListSkeleton } from '../../components/skeleton.js';
import { animateRollingNumber, applyStagger, animateLayoutChange } from '../../core/motion.js';
import { setButtonProcessState } from '../../core/button-effects.js';

let _regState = {
  eventId: 0,
  status: 'all',
  method: 'all',
  q: '',
  summary: {},
  events: [],
  registrations: []
};

export function renderAdminEventRegistrationsView(org, params = {}) {
  const preselectEventId = Number(params?.eventId || 0);
  if (preselectEventId > 0) {
    _regState.eventId = preselectEventId;
  }

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-event-reg-root">
      <div class="p-4 lg:p-6 flex flex-col gap-4 pb-14">

        <!-- TOOLBAR ATAS: PILIH EVENT, CARI & EXPORT -->
        <div class="bg-white rounded-2xl p-4 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 class="text-sm sm:text-base font-black text-slate-900">Dashboard Pendaftaran &amp; Pembayaran Event</h2>
              <p class="text-[11px] text-slate-500 mt-0.5">Periksa hasil pembayaran peserta (Midtrans &amp; Transfer Manual), verifikasi tiket, dan pantau pemasukan event.</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" id="btn-reg-refresh"
                class="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition active:scale-95">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                <span>Refresh</span>
              </button>
              <button type="button" id="btn-reg-export-xlsx"
                class="h-9 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 transition active:scale-95">
                <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i>
                <span>Export .xlsx</span>
              </button>
              <button type="button" id="btn-reg-export-csv"
                class="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition active:scale-95">
                <i data-lucide="download" class="w-3.5 h-3.5"></i>
                <span>CSV</span>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div class="sm:col-span-6">
              ${renderCustomDropdown({
                id: 'select-reg-event-filter',
                value: String(_regState.eventId || 0),
                icon: 'calendar',
                buttonClass: 'h-10 border-[#E6E9F2] bg-slate-50',
                options: [
                  { value: '0', label: 'Semua Event / Kegiatan', icon: 'layers' }
                ]
              })}
            </div>
            <div class="sm:col-span-6 relative">
              <i data-lucide="search" class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"></i>
              <input type="text" id="input-reg-search" value="${escapeHtml(_regState.q)}"
                placeholder="Cari kode tiket, nama, NIM, atau event..."
                class="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E6E9F2] text-xs bg-slate-50 focus:bg-white focus:border-primary focus:outline-none">
            </div>
          </div>
        </div>

        <!-- KPI SUMMARY CARDS -->
        <div id="event-reg-kpi" class="grid grid-cols-2 lg:grid-cols-5 gap-2.5"></div>

        <!-- FILTER TABS STATUS PEMBAYARAN -->
        <div id="event-reg-status-tabs" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"></div>

        <!-- DAFTAR PENDAFTARAN & PEMBAYARAN -->
        <div id="event-reg-list" class="flex flex-col gap-3">
          ${renderListSkeleton(4)}
        </div>

      </div>
    </div>
  `;
}

function renderKpiCards() {
  const s = _regState.summary || {};
  return `
    <div class="p-3.5 rounded-2xl bg-white border border-[#E6E9F2] shadow-2xs">
      <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Pendaftar</div>
      <div id="reg-kpi-total" class="text-xl font-black text-slate-900 mt-1">${Number(s.total || 0)}</div>
    </div>
    <div class="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 shadow-2xs">
      <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700">Perlu Verifikasi</div>
      <div id="reg-kpi-pending" class="text-xl font-black text-amber-800 mt-1">${Number(s.pending_verify || 0)}</div>
    </div>
    <div class="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 shadow-2xs">
      <div class="text-[10px] font-bold uppercase tracking-wider text-blue-700">Menunggu Bayar</div>
      <div id="reg-kpi-waiting" class="text-xl font-black text-blue-800 mt-1">${Number(s.waiting_payment || 0)}</div>
    </div>
    <div class="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 shadow-2xs">
      <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Lunas / Aktif</div>
      <div id="reg-kpi-paid" class="text-xl font-black text-emerald-800 mt-1">${Number(s.paid || 0) + Number(s.free || 0)}</div>
    </div>
    <div class="col-span-2 lg:col-span-1 p-3.5 rounded-2xl bg-primary text-primary-contrast shadow-2xs">
      <div class="text-[10px] font-bold uppercase tracking-wider opacity-80">Pemasukan Lunas</div>
      <div id="reg-kpi-income" class="text-lg font-black mt-1">Rp\u00a0${Number(s.total_income || 0).toLocaleString('id-ID')}</div>
    </div>
  `;
}

function renderStatusTabs() {
  const s = _regState.summary || {};
  const tabs = [
    { key: 'all', label: 'Semua', count: s.total || 0 },
    { key: 'menunggu_verifikasi', label: 'Menunggu Verifikasi', count: s.pending_verify || 0 },
    { key: 'menunggu', label: 'Menunggu Bayar', count: s.waiting_payment || 0 },
    { key: 'lunas', label: 'Lunas', count: s.paid || 0 },
    { key: 'gratis', label: 'Gratis', count: s.free || 0 },
    { key: 'rejected', label: 'Ditolak / Batal', count: s.rejected || 0 }
  ];

  return tabs.map(t => {
    const active = _regState.status === t.key;
    return `
      <button type="button" data-reg-status="${t.key}"
        class="btn-reg-status shrink-0 h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
          active ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white border border-[#E6E9F2] text-slate-600 hover:bg-slate-50'
        }">
        <span>${escapeHtml(t.label)}</span>
        <span class="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
        }">${t.count}</span>
      </button>
    `;
  }).join('');
}

function renderRegistrationsList() {
  const rows = _regState.registrations || [];
  if (!rows.length) {
    const isFiltered = Number(_regState.eventId || 0) > 0 || _regState.status !== 'all' || Boolean(_regState.q);
    return renderEmptyState({
      icon: 'ticket',
      title: isFiltered ? 'Tidak Ada Pendaftaran yang Cocok' : 'Belum Ada Pendaftar Event',
      description: isFiltered
        ? 'Ubah filter event, status pembayaran, atau kata kunci pencarian untuk melihat data lainnya.'
        : 'Peserta yang mendaftar atau membayar tiket kegiatan akan tampil otomatis di halaman ini.',
      actionText: isFiltered ? 'Reset Filter' : 'Lihat Daftar Kegiatan',
      actionId: isFiltered ? 'btn-reset-reg-filter' : '',
      actionUrl: isFiltered ? '' : '#/admin/kegiatan',
      actionIcon: isFiltered ? 'rotate-ccw' : 'calendar',
      secondaryText: isFiltered ? 'Lihat Daftar Kegiatan' : '',
      secondaryUrl: isFiltered ? '#/admin/kegiatan' : ''
    });
  }

  const badgeMap = {
    gratis: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Gratis / Aktif' },
    lunas: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Lunas / Aktif' },
    menunggu_verifikasi: { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Perlu Verifikasi' },
    menunggu: { cls: 'bg-blue-50 text-blue-700 border-blue-200', label: 'Menunggu Pembayaran' },
    ditolak: { cls: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Ditolak' },
    dibatalkan: { cls: 'bg-slate-100 text-slate-600 border-slate-200', label: 'Dibatalkan' }
  };

  const methodLabelMap = {
    gateway: 'Midtrans Gateway',
    wa_biasa: 'Transfer Manual',
    wa_business: 'WA Business',
    free: 'Gratis'
  };

  return `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
      ${rows.map(pt => {
        const badge = badgeMap[pt.payment_status] || { cls: 'bg-slate-100 text-slate-600 border-slate-200', label: pt.payment_status };
        const needVerify = pt.payment_status === 'menunggu_verifikasi' || (pt.payment_status === 'menunggu' && pt.payment_method !== 'gateway');
        const isGatewayPending = pt.payment_method === 'gateway' && pt.payment_status === 'menunggu';
        const waPhone = waPhoneNumber(pt.participant_phone);

        return `
          <div class="bg-white rounded-2xl p-4 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${badge.cls}">${badge.label}</span>
                  <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">${escapeHtml(methodLabelMap[pt.payment_method] || pt.payment_method || '-')}</span>
                  ${pt.checked_in_at ? `<span class="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">✓ Hadir</span>` : ''}
                </div>
                <h3 class="text-sm font-black text-slate-900 mt-1.5 truncate">${escapeHtml(pt.participant_name || 'Peserta')}</h3>
                <p class="text-[11px] font-bold text-primary truncate">${escapeHtml(pt.event_title || '-')}</p>
              </div>
              <div class="text-right shrink-0">
                <div class="text-[10px] font-mono font-bold text-slate-400">${escapeHtml(pt.registration_code)}</div>
                <div class="text-sm font-black text-slate-900 mt-0.5">${Number(pt.amount || 0) > 0 ? `Rp\u00a0${Number(pt.amount).toLocaleString('id-ID')}` : 'Gratis'}</div>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] text-slate-600">
              <div class="truncate"><span class="text-slate-400 font-semibold">NIM/ID:</span> <strong class="text-slate-800">${escapeHtml(pt.participant_nim || '-')}</strong></div>
              <div class="truncate"><span class="text-slate-400 font-semibold">WA:</span> <strong class="text-slate-800">${escapeHtml(pt.participant_phone || '-')}</strong></div>
              <div class="truncate"><span class="text-slate-400 font-semibold">Daftar:</span> ${escapeHtml(pt.registered_at || '-')}</div>
              <div class="truncate"><span class="text-slate-400 font-semibold">Kwitansi:</span> <span class="font-mono">${escapeHtml(pt.receipt_no || '-')}</span></div>
            </div>

            ${pt.reject_reason ? `
              <div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                <strong>Alasan Ditolak:</strong> ${escapeHtml(pt.reject_reason)}
              </div>
            ` : ''}

            <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
              <div class="flex items-center gap-2">
                ${waPhone ? `
                  <a href="https://wa.me/${waPhone}" target="_blank" rel="noopener noreferrer"
                    class="h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold flex items-center gap-1 transition">
                    <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
                    <span>Chat WA</span>
                  </a>
                ` : ''}
                ${pt.proof_path && pt.proof_path !== 'GATEWAY_VERIFIED' ? `
                  <a href="${escapeHtml(secureFileUrl(pt.proof_path))}" target="_blank" rel="noopener noreferrer"
                    class="h-8 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1 transition">
                    <i data-lucide="image" class="w-3.5 h-3.5"></i>
                    <span>Lihat Bukti</span>
                  </a>
                ` : ''}
              </div>

              <div class="flex items-center gap-1.5 ml-auto">
                ${isGatewayPending ? `
                  <button type="button" class="btn-sync-midtrans h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 transition"
                    data-code="${escapeHtml(pt.registration_code)}">
                    <i data-lucide="refresh-cw" class="w-3 h-3"></i>
                    <span>Cek Midtrans</span>
                  </button>
                ` : ''}
                ${needVerify ? `
                  <button type="button" class="btn-reg-verify h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition"
                    data-id="${pt.id}" data-decision="approve">Setujui / Lunas</button>
                  <button type="button" class="btn-reg-verify h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[11px] font-bold transition"
                    data-id="${pt.id}" data-decision="reject">Tolak</button>
                ` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

async function loadRegistrationsData() {
  const listEl = document.getElementById('event-reg-list');
  const kpiEl = document.getElementById('event-reg-kpi');
  const tabsEl = document.getElementById('event-reg-status-tabs');
  const evSelect = document.getElementById('select-reg-event-filter');

  try {
    const qs = new URLSearchParams({
      action: 'admin-event-registrations',
      event_id: String(_regState.eventId || 0),
      status: _regState.status || 'all',
      method: _regState.method || 'all',
      q: _regState.q || ''
    });
    const res = await adminAuth.fetchApi(`api/index.php?${qs.toString()}`);
    if (!res?.success) throw new Error(res?.message || 'Gagal memuat data');

    _regState.summary = res.summary || {};
    _regState.events = res.events || [];
    _regState.registrations = res.registrations || [];

    const dropdownOpts = [
      { value: '0', label: 'Semua Event / Kegiatan', icon: 'layers' },
      ..._regState.events.map(ev => ({
        value: String(ev.id),
        label: `${ev.title} (${ev.type === 'berbayar' ? `Rp ${Number(ev.price || 0).toLocaleString('id-ID')}` : 'Gratis'})`,
        icon: 'calendar'
      }))
    ];
    updateCustomDropdownOptions('select-reg-event-filter', dropdownOpts, String(_regState.eventId || 0));

    if (kpiEl) {
      kpiEl.innerHTML = renderKpiCards();
      const s = _regState.summary || {};
      animateRollingNumber(document.getElementById('reg-kpi-total'), s.total || 0, { startValue: 0 });
      animateRollingNumber(document.getElementById('reg-kpi-pending'), s.pending_verify || 0, { startValue: 0 });
      animateRollingNumber(document.getElementById('reg-kpi-waiting'), s.waiting_payment || 0, { startValue: 0 });
      animateRollingNumber(document.getElementById('reg-kpi-paid'), Number(s.paid || 0) + Number(s.free || 0), { startValue: 0 });
      animateRollingNumber(document.getElementById('reg-kpi-income'), s.total_income || 0, { format: 'currency', startValue: 0 });
    }
    if (tabsEl) tabsEl.innerHTML = renderStatusTabs();
    if (listEl) {
      listEl.innerHTML = renderRegistrationsList();
      applyStagger(listEl, '.grid > div', { delayStep: 50, maxItems: 14 });
      document.getElementById('btn-reset-reg-filter')?.addEventListener('click', () => {
        _regState.eventId = 0;
        _regState.status = 'all';
        _regState.q = '';
        const searchEl = document.getElementById('input-reg-search');
        if (searchEl) searchEl.value = '';
        loadRegistrationsData();
      });
    }
    refreshIcons(document.getElementById('admin-event-reg-root') || document);
  } catch (err) {
    if (listEl) {
      listEl.innerHTML = `<div class="p-6 text-center text-rose-600 bg-white rounded-2xl border border-rose-200 text-xs font-bold">${escapeHtml(err.message || 'Gagal memuat data')}</div>`;
    }
  }
}

export function attachAdminEventRegistrationsListeners() {
  initCustomDropdowns(document.getElementById('admin-event-reg-root'));
  loadRegistrationsData();

  document.getElementById('btn-reg-refresh')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setButtonProcessState(btn, 'loading', 'Memuat...');
    await loadRegistrationsData();
    setButtonProcessState(btn, 'idle');
  });

  document.getElementById('select-reg-event-filter')?.addEventListener('change', (e) => {
    _regState.eventId = Number(e.target.value || 0);
    loadRegistrationsData();
  });

  let searchTimer = null;
  document.getElementById('input-reg-search')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      _regState.q = e.target.value.trim();
      loadRegistrationsData();
    }, 280);
  });

  document.getElementById('event-reg-status-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-reg-status');
    if (!btn) return;
    _regState.status = btn.dataset.regStatus || 'all';
    loadRegistrationsData();
  });

  document.getElementById('event-reg-list')?.addEventListener('click', async (e) => {
    const syncBtn = e.target.closest('.btn-sync-midtrans');
    if (syncBtn) {
      const code = syncBtn.dataset.code;
      syncBtn.disabled = true;
      try {
        const res = await adminAuth.fetchApi('api/index.php?action=payment-gateway-check-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ registration_code: code })
        });
        showToast(res?.message || 'Status diperiksa', res?.settled ? 'success' : 'info');
        await loadRegistrationsData();
      } catch (err) {
        showToast(err.message || 'Gagal memeriksa status Midtrans', 'error');
      } finally {
        syncBtn.disabled = false;
      }
      return;
    }

    const verifyBtn = e.target.closest('.btn-reg-verify');
    if (verifyBtn) {
      const epId = Number(verifyBtn.dataset.id);
      const decision = verifyBtn.dataset.decision;
      let reason = '';

      if (decision === 'approve') {
        if (!(await showConfirmModal({
          title: 'Konfirmasi Pembayaran Event Lunas',
          message: 'QR Tiket peserta akan langsung diaktifkan dan pemasukan akan dicatat ke Buku Kas.',
          confirmText: 'Ya, Setujui & Aktifkan',
          variant: 'primary'
        }))) return;
      } else {
        const inputReason = await showPromptModal({
          title: 'Tolak Pendaftaran / Pembayaran',
          message: 'Masukkan alasan penolakan untuk peserta ini.',
          inputLabel: 'Alasan Penolakan',
          inputPlaceholder: 'Misal: Bukti transfer buram / nominal kurang',
          required: true,
          requiredMessage: 'Alasan penolakan wajib diisi',
          confirmText: 'Tolak',
          cancelText: 'Batal',
          variant: 'danger'
        });
        if (inputReason === null) return;
        reason = inputReason;
      }

      verifyBtn.disabled = true;
      try {
        const res = await adminAuth.fetchApi('api/index.php?action=admin-verify-event-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ participant_id: epId, decision, reason })
        });
        if (!res?.success) throw new Error(res?.message || 'Gagal memproses verifikasi');
        showToast(res.message || 'Berhasil diverifikasi', 'success');
        await loadRegistrationsData();
      } catch (err) {
        showToast(err.message || 'Gagal memproses verifikasi', 'error');
      } finally {
        verifyBtn.disabled = false;
      }
    }
  });

  const exportRegs = (format) => {
    const rows = (_regState.registrations || []).map((pt, idx) => [
      idx + 1,
      pt.registration_code || '-',
      pt.event_title || '-',
      pt.participant_name || '-',
      pt.participant_nim || '-',
      pt.participant_phone || '-',
      pt.payment_method || '-',
      Number(pt.amount || 0),
      pt.payment_status || '-',
      pt.receipt_no || '-',
      pt.registered_at || '-'
    ]);
    const headers = ['No', 'Kode Tiket', 'Nama Event', 'Nama Peserta', 'NIM', 'WhatsApp', 'Metode Bayar', 'Nominal', 'Status Pembayaran', 'No. Kwitansi', 'Tanggal Daftar'];
    if (format === 'csv') {
      exportRowsToCsv('laporan-pendaftaran-event.csv', [headers, ...rows]);
    } else {
      exportMultiSheetXlsx('laporan-pendaftaran-event.xlsx', [
        { name: 'Pendaftaran Event', rows: [headers, ...rows] }
      ]);
    }
    showToast('Laporan pendaftaran event berhasil diunduh', 'success');
  };

  document.getElementById('btn-reg-export-xlsx')?.addEventListener('click', () => exportRegs('xlsx'));
  document.getElementById('btn-reg-export-csv')?.addEventListener('click', () => exportRegs('csv'));
}
