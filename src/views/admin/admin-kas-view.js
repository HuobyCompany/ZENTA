/**
 * Ormawa 2.0 - Admin Buku Kas View (Uang Masuk & Keluar Operasional + Cetak Kwitansi)
 * Rute: #/admin/kas
 */
import { escapeHtml, resolvePhotoUrl, secureFileUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderEmptyState, renderErrorState } from '../../components/empty-state.js';
import { renderListSkeleton } from '../../components/skeleton.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';
import { refreshIcons } from '../../core/icons.js';
import { animateRollingNumber, animateLayoutChange, applyStagger } from '../../core/motion.js';

let _financesData = { transactions: [], summary: { totalIncome: 0, totalExpense: 0, balance: 0, pendingAmount: 0, pendingCount: 0 } };
let _activeCategoryFilter = 'all';
let _activeSearchQuery = '';

export function renderAdminKasView(org) {
  const shortName = org?.meta?.shortName || org?.meta?.name || 'Ormawa';

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-kas-root">
      <div class="max-w-4xl lg:max-w-none mx-auto w-full p-4 lg:p-6 flex flex-col gap-4 pb-24 lg:pb-10 pt-4 lg:pt-6">

        <!-- QUICK ACTION TOOLBAR -->
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <a href="#/admin/kas/catat/masuk" id="btn-open-tx-in"
              class="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs active:scale-95 transition">
              <i data-lucide="plus-circle" class="w-4 h-4"></i>
              <span>Kas Masuk</span>
            </a>
            <a href="#/admin/kas/catat/keluar" id="btn-open-tx-out"
              class="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs active:scale-95 transition">
              <i data-lucide="minus-circle" class="w-4 h-4"></i>
              <span>Kas Keluar</span>
            </a>
          </div>
          <button type="button" id="btn-export-kas"
            class="min-h-[40px] px-3 rounded-xl bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-50 font-bold text-xs flex items-center gap-1.5 shadow-2xs active:scale-95 transition shrink-0"
            title="Export Data Keuangan">
            <i data-lucide="download" class="w-4 h-4 text-primary"></i>
            <span>Export</span>
          </button>
        </div>

        <!-- SALDO SUMMARY CARD -->
        <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-500">Total Saldo Kas Organisasi</span>
            <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">Terverifikasi</span>
          </div>
          <div class="text-3xl font-black tracking-tight text-slate-900" id="kas-saldo-label">
            Rp\u00a0${Number(_financesData.summary.balance || 0).toLocaleString('id-ID')}
          </div>
          <div class="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
            <div>
              <span class="text-xs text-slate-400 block font-medium">Uang Masuk</span>
              <span class="text-sm sm:text-base font-bold text-emerald-600" id="kas-income-label">+Rp\u00a0${Number(_financesData.summary.totalIncome || 0).toLocaleString('id-ID')}</span>
            </div>
            <div>
              <span class="text-xs text-slate-400 block font-medium">Uang Keluar</span>
              <span class="text-sm sm:text-base font-bold text-rose-600" id="kas-expense-label">-Rp\u00a0${Number(_financesData.summary.totalExpense || 0).toLocaleString('id-ID')}</span>
            </div>
          </div>
        </div>

        <!-- FILTER & TRANSACTIONS SECTION -->
        <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col gap-3.5">
          <div id="kas-pending-banner" class="hidden rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center justify-between gap-3 flex-wrap text-xs">
            <div class="flex items-center gap-2 text-amber-900">
              <i data-lucide="hourglass" class="w-4 h-4 text-amber-600 shrink-0"></i>
              <span id="kas-pending-text" class="font-semibold"></span>
            </div>
            <div class="flex items-center gap-2">
              <a href="#/admin/kas-tagihan" class="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] hover:bg-amber-700 transition">Cek Tagihan</a>
              <a href="#/admin/produk" class="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 font-bold text-[11px] hover:bg-amber-100 transition">Cek Pesanan</a>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 flex-wrap pb-2 border-b border-slate-100">
            <div class="flex items-center gap-2">
              <h3 class="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">Mutasi Kas &amp; Kwitansi</h3>
              <span class="text-xs text-slate-400 font-semibold" id="tx-count-label">(0 transaksi)</span>
            </div>
            <div class="w-44">
              ${renderCustomDropdown({
                id: 'filter-kas-category',
                value: 'all',
                buttonClass: 'h-8 text-xs',
                options: [
                  { value: 'all', label: 'Semua Kategori' },
                  { value: 'income', label: 'Uang Masuk' },
                  { value: 'expense', label: 'Uang Keluar' },
                  { value: 'pending', label: 'Menunggu Verifikasi' }
                ]
              })}
            </div>
          </div>

          <div class="relative w-full">
            <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"></i>
            <input type="text" id="input-search-kas" placeholder="Cari judul, kategori, atau no. kwitansi..."
              class="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-primary transition">
          </div>

          <div id="buku-kas-tx-list" class="flex flex-col gap-2.5">
            <div class="p-8 text-center text-slate-400 text-xs">Memuat mutasi kas...</div>
          </div>
        </div>

      </div>

      <!-- MODAL PREVIEW KWITANSI RESMI -->
      <div id="printable-receipt-modal" class="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
          <div class="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-700">Kwitansi Kas Resmi Digital</h3>
            <button type="button" id="btn-close-receipt-modal" class="text-slate-400 hover:text-slate-600">
              <i data-lucide="x" class="w-5 h-5"></i>
            </button>
          </div>
          <div class="p-5 overflow-y-auto" id="receipt-preview-content">
            <!-- Diisi secara dinamis -->
          </div>
          <div class="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
            <button type="button" id="btn-do-print-receipt" class="h-10 px-4 rounded-xl bg-primary text-white font-bold text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition">
              <i data-lucide="printer" class="w-4 h-4"></i>
              <span>Cetak / Unduh PDF</span>
            </button>
          </div>
        </div>
      </div>

    </div>
  `;
}

export function attachAdminKasListeners(org) {
  _activeCategoryFilter = 'all';
  _activeSearchQuery = '';
  initCustomDropdowns(document);
  loadKasData(org);

  document.addEventListener('dropdown-changed', (e) => {
    if (e.detail?.id === 'filter-kas-category') {
      _activeCategoryFilter = e.detail.value;
      renderTxList(org);
    }
  });

  document.getElementById('input-search-kas')?.addEventListener('input', (e) => {
    _activeSearchQuery = (e.target.value || '').trim().toLowerCase();
    renderTxList(org);
  });

  // Export Keuangan
  document.getElementById('btn-export-kas')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-export-kas');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-circle" class="w-4 h-4 animate-spin"></i><span>Memproses...</span>';
      refreshIcons(btn.parentElement);
    }
    try {
      const token = adminAuth.getToken ? adminAuth.getToken() : (adminAuth.token || '');
      const url = `api/index.php?action=admin-export-finances-csv&t=${Date.now()}`;
      const response = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!response.ok) throw new Error('Gagal export');
      const blob = await response.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `keuangan_${new Date().toISOString().slice(0,10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
      showToast('Export keuangan berhasil diunduh', 'success');
    } catch {
      showToast('Gagal mengekspor data keuangan', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="download" class="w-4 h-4 text-primary"></i><span>Export</span>';
        refreshIcons(btn.parentElement);
      }
    }
  });

  // Receipt Modal listeners
  const receiptModal = document.getElementById('printable-receipt-modal');
  document.getElementById('btn-close-receipt-modal')?.addEventListener('click', () => {
    receiptModal?.classList.add('hidden');
  });
  document.getElementById('btn-do-print-receipt')?.addEventListener('click', () => {
    const card = document.getElementById('printable-receipt-card');
    if (!card) {
      window.print();
      return;
    }
    const win = window.open('', '_blank', 'width=680,height=780');
    if (!win) {
      showToast('Izinkan pop-up browser untuk mencetak kwitansi', 'warning');
      return;
    }
    win.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Kwitansi Kas</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:32px;color:#0f172a;} .wrap{max-width:560px;margin:0 auto;border:1px solid #cbd5e1;border-radius:16px;padding:24px;} .row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:13px;} .tot{margin-top:16px;padding:14px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;display:flex;justify-content:space-between;font-weight:800;font-size:16px;}</style></head><body><div class="wrap">${card.innerHTML}</div><script>window.onload=function(){window.print();setTimeout(function(){window.close();},400);};<\/script></body></html>`);
    win.document.close();
  });
}

async function loadKasData(org) {
  const container = document.getElementById('buku-kas-tx-list');
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-finances');
    if (!res || res.error) {
      const msg = res?.message || 'Gagal memuat data kas organisasi.';
      showToast(msg, 'error');
      if (container) {
        container.innerHTML = renderErrorState({ title: 'Gagal Memuat Buku Kas', description: msg, retryId: 'btn-retry-kas' });
        document.getElementById('btn-retry-kas')?.addEventListener('click', () => loadKasData(org));
      }
      return;
    }
    _financesData.transactions = res.transactions || [];
    _financesData.summary = res.summary || { totalIncome: 0, totalExpense: 0, balance: 0, pendingAmount: 0, pendingCount: 0 };

    const balEl = document.getElementById('kas-saldo-label');
    const incEl = document.getElementById('kas-income-label');
    const expEl = document.getElementById('kas-expense-label');
    const pendBanner = document.getElementById('kas-pending-banner');
    const pendText = document.getElementById('kas-pending-text');

    if (balEl) animateRollingNumber(balEl, Number(_financesData.summary.balance || 0), { format: 'currency', startValue: 0 });
    if (incEl) animateRollingNumber(incEl, Number(_financesData.summary.totalIncome || 0), { format: 'currency', prefix: '+Rp\u00a0', startValue: 0 });
    if (expEl) animateRollingNumber(expEl, Number(_financesData.summary.totalExpense || 0), { format: 'currency', prefix: '-Rp\u00a0', startValue: 0 });

    const pendCount = Number(_financesData.summary.pendingCount || 0);
    const pendAmt = Number(_financesData.summary.pendingAmount || 0);
    if (pendBanner && pendText) {
      if (pendCount > 0) {
        pendText.textContent = `${pendCount} transaksi pending (Rp\u00a0${pendAmt.toLocaleString('id-ID')}) menunggu verifikasi dan belum masuk saldo resmi.`;
        pendBanner.classList.remove('hidden');
      } else {
        pendBanner.classList.add('hidden');
      }
    }

    renderTxList(org);
  } catch (err) {
    console.error('Error loading kas data:', err);
    showToast('Terjadi kesalahan jaringan saat memuat data kas', 'error');
    if (container) {
      container.innerHTML = renderErrorState({ title: 'Gagal Memuat Buku Kas', description: 'Koneksi ke server gagal. Silakan coba lagi.', retryId: 'btn-retry-kas' });
      document.getElementById('btn-retry-kas')?.addEventListener('click', () => loadKasData(org));
    }
  }
}

function renderTxList(org) {
  const container = document.getElementById('buku-kas-tx-list');
  const countLabel = document.getElementById('tx-count-label');
  if (!container) return;

  let list = _financesData.transactions;
  if (_activeCategoryFilter === 'income') {
    list = list.filter(t => (t.transaction_type || t.type) === 'income');
  } else if (_activeCategoryFilter === 'expense') {
    list = list.filter(t => (t.transaction_type || t.type) === 'expense');
  } else if (_activeCategoryFilter === 'pending') {
    list = list.filter(t => t.status === 'pending');
  }

  if (_activeSearchQuery) {
    list = list.filter(t =>
      (t.title || '').toLowerCase().includes(_activeSearchQuery) ||
      (t.category || '').toLowerCase().includes(_activeSearchQuery) ||
      (t.description || '').toLowerCase().includes(_activeSearchQuery) ||
      String(t.id || '').includes(_activeSearchQuery)
    );
  }

  if (countLabel) countLabel.textContent = `(${list.length} transaksi)`;

  if (!list.length) {
    const isFiltered = _activeCategoryFilter !== 'all' || Boolean(_activeSearchQuery);
    container.innerHTML = renderEmptyState({
      icon: 'wallet',
      title: isFiltered ? 'Mutasi Tidak Ditemukan' : 'Belum Ada Catatan Kas',
      description: isFiltered
        ? 'Tidak ada transaksi kas yang cocok dengan filter atau kata kunci saat ini.'
        : 'Mulai catat pemasukan atau pengeluaran operasional organisasi Anda.',
      actionText: 'Catat Kas Masuk',
      actionUrl: '#/admin/kas/catat/masuk',
      actionIcon: 'plus-circle',
      secondaryText: isFiltered ? 'Reset Filter' : 'Catat Kas Keluar',
      secondaryId: isFiltered ? 'btn-reset-kas-filter' : '',
      secondaryUrl: isFiltered ? '' : '#/admin/kas/catat/keluar'
    });
    document.getElementById('btn-reset-kas-filter')?.addEventListener('click', () => {
      _activeCategoryFilter = 'all';
      _activeSearchQuery = '';
      const searchEl = document.getElementById('kas-search-input');
      if (searchEl) searchEl.value = '';
      renderTxList(org);
    });
    refreshIcons(container);
    return;
  }

  const orgName = org?.meta?.name || 'Organisasi Mahasiswa';

  animateLayoutChange(container, () => {
    container.innerHTML = list.map(t => {
    const isIncome = (t.transaction_type || t.type) === 'income';
    const amountFmt = (isIncome ? '+ Rp\u00a0' : '- Rp\u00a0') + Number(t.amount || 0).toLocaleString('id-ID');
    const dateFmt = t.transaction_date ? new Date(t.transaction_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
    const receiptNo = t.receipt_number || `KW-${new Date(t.transaction_date || Date.now()).getFullYear()}${String(t.id).padStart(5, '0')}`;
    const isLinkedAuto = Boolean(t.order_id || t.billing_payment_id);
    const hasProof = Boolean(t.proof_path && t.proof_path !== 'GATEWAY_VERIFIED' && t.proof_path !== 'CASH_ADMIN');

    return `
      <div data-layout-id="tx-${t.id}" class="p-3.5 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-white flex flex-col gap-2 transition shadow-2xs">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="size-9 rounded-xl ${isIncome ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'} flex items-center justify-center shrink-0">
              <i data-lucide="${isIncome ? 'arrow-down-left' : 'arrow-up-right'}" class="w-4 h-4"></i>
            </div>
            <div class="min-w-0">
              <h4 class="text-xs sm:text-sm font-bold text-slate-900 truncate leading-snug">${escapeHtml(t.title)}</h4>
              <div class="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5 flex-wrap">
                <span>${dateFmt}</span>
                <span>•</span>
                <span class="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-600 font-medium">${escapeHtml(t.category || 'Kas')}</span>
                ${t.event_title ? `<span class="bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 text-purple-700 font-medium truncate max-w-[160px]">${escapeHtml(t.event_title)}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="text-right shrink-0">
            <span class="text-xs sm:text-sm font-black ${isIncome ? 'text-emerald-600' : 'text-rose-600'}">${amountFmt}</span>
            <span class="text-[10px] font-bold uppercase block ${t.status === 'verified' ? 'text-emerald-600' : 'text-amber-600'}">
              ${t.status === 'verified' ? 'Terverifikasi' : 'Pending'}
            </span>
          </div>
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-slate-200/60 flex-wrap gap-2">
          <div class="flex items-center gap-1.5 text-xs text-slate-500 font-mono">
            <span>No:</span>
            <span class="font-bold text-slate-800">${escapeHtml(receiptNo)}</span>
          </div>
          <div class="flex items-center gap-1.5">
            ${hasProof ? `
              <a href="${escapeHtml(secureFileUrl(t.proof_path))}" target="_blank" rel="noopener noreferrer"
                class="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1">
                <i data-lucide="image" class="w-3.5 h-3.5"></i>
                <span>Bukti</span>
              </a>
            ` : ''}
            <button type="button" class="btn-open-kwitansi h-7 px-2.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold transition flex items-center gap-1 active:scale-95"
              data-receipt="${escapeHtml(receiptNo)}" data-title="${escapeHtml(t.title)}" data-amount="${t.amount}" data-date="${escapeHtml(dateFmt)}" data-desc="${escapeHtml(t.description || '')}">
              <i data-lucide="printer" class="w-3.5 h-3.5"></i>
              <span>Kwitansi</span>
            </button>
            ${!isLinkedAuto ? `
              <button type="button" class="btn-delete-tx h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition flex items-center gap-1 active:scale-95"
                data-id="${t.id}" data-title="${escapeHtml(t.title)}" title="Hapus Transaksi Manual">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
  }, '[data-layout-id]');
  refreshIcons(container);

  // Delete manual transaction listeners
  container.querySelectorAll('.btn-delete-tx').forEach(btn => {
    btn.addEventListener('click', async () => {
      const txId = btn.dataset.id;
      const txTitle = btn.dataset.title || 'transaksi ini';
      if (!(await showConfirmModal({
        title: 'Hapus Mutasi Kas',
        message: `Yakin ingin menghapus catatan kas "${txTitle}"? Saldo kas akan dihitung ulang.`,
        confirmText: 'Hapus'
      }))) return;

      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-finances&id=${txId}`, { method: 'DELETE' });
        if (res?.success) {
          showToast('Catatan kas berhasil dihapus', 'success');
          await loadKasData(org);
        } else {
          showToast(res?.message || 'Gagal menghapus catatan kas', 'error');
        }
      } catch {
        showToast('Terjadi kesalahan jaringan', 'error');
      }
    });
  });

  // Attach kwitansi click listeners
  const receiptModal = document.getElementById('printable-receipt-modal');
  const previewEl = document.getElementById('receipt-preview-content');

  container.querySelectorAll('.btn-open-kwitansi').forEach(btn => {
    btn.addEventListener('click', () => {
      const receiptNo = btn.dataset.receipt;
      const title = btn.dataset.title;
      const amount = Number(btn.dataset.amount || 0);
      const date = btn.dataset.date;
      const desc = btn.dataset.desc;

      if (previewEl) {
        previewEl.innerHTML = `
          <div class="border border-slate-200 rounded-2xl p-5 bg-white flex flex-col gap-4 shadow-sm" id="printable-receipt-card">
            <div class="flex items-center justify-between pb-3 border-b-2 border-dashed border-slate-200">
              <div class="flex items-center gap-2.5">
                <div class="size-10 rounded-xl bg-primary text-white flex items-center justify-center font-bold text-lg">
                  <i data-lucide="shield-check" class="w-5 h-5"></i>
                </div>
                <div>
                  <h4 class="text-xs font-bold text-slate-900 uppercase">${escapeHtml(orgName)}</h4>
                  <p class="text-[11px] text-slate-400">Kwitansi Sah Digital</p>
                </div>
              </div>
              <div class="text-right">
                <span class="text-[10px] text-slate-400 uppercase font-bold block">No. Kwitansi</span>
                <span class="text-xs font-mono font-bold text-slate-900">${escapeHtml(receiptNo)}</span>
              </div>
            </div>

            <div class="flex flex-col gap-2 text-xs py-1">
              <div class="flex justify-between py-1 border-b border-slate-100">
                <span class="text-slate-400">Uraian Transaksi</span>
                <strong class="text-slate-800 text-right">${escapeHtml(title)}</strong>
              </div>
              <div class="flex justify-between py-1 border-b border-slate-100">
                <span class="text-slate-400">Tanggal</span>
                <strong class="text-slate-800">${escapeHtml(date)}</strong>
              </div>
              <div class="flex justify-between py-1 border-b border-slate-100">
                <span class="text-slate-400">Keterangan</span>
                <span class="text-slate-600 text-right max-w-xs">${escapeHtml(desc || '-')}</span>
              </div>
            </div>

            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
              <span class="text-xs font-bold text-slate-600">Total Nominal</span>
              <span class="text-base font-bold text-primary">Rp\u00a0${amount.toLocaleString('id-ID')}</span>
            </div>
          </div>
        `;
        refreshIcons(previewEl);
      }
      receiptModal?.classList.remove('hidden');
    });
  });
}
