/**
 * Ormawa 2.0 - Admin Pesanan Masuk (Toko / Kewirausahaan)
 * Halaman terpisah dari Katalog Produk agar alur pengelolaan pesanan lebih fokus & rapi.
 */
import { escapeHtml, resolvePhotoUrl, secureFileUrl, waPhoneNumber } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderErrorState } from '../../components/empty-state.js';
import { showConfirmModal, showPromptModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { refreshIcons } from '../../core/icons.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';
import { exportMultiSheetXlsx, exportRowsToCsv } from '../../core/excel-export.js';

let _orderFilter = 'all';
let _ordersData = { orders: [] };

export function renderAdminPesananView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-pesanan-root">
      <div class="p-4 lg:p-6 flex flex-col gap-3 pb-16 lg:pb-10">
        <!-- TOOLBAR EKSPOR LAPORAN KEUANGAN PENJUALAN -->
        <div class="bg-white rounded-2xl p-3.5 border border-[#E6E9F2] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-black text-slate-800 mr-1">Laporan Keuangan:</span>
            <input type="date" id="input-sales-date-from" class="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-slate-50" title="Dari Tanggal">
            <span class="text-xs text-slate-400">s/d</span>
            <input type="date" id="input-sales-date-to" class="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-slate-50" title="Sampai Tanggal">
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" id="btn-export-sales-xlsx"
              class="h-9 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs flex items-center gap-1.5 transition active:scale-95">
              <i data-lucide="file-spreadsheet" class="w-4 h-4"></i>
              <span>Export Keuangan (.xlsx)</span>
            </button>
            <button type="button" id="btn-export-sales-csv"
              class="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition active:scale-95">
              <i data-lucide="download" class="w-4 h-4"></i>
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div id="pesanan-list-container" class="flex flex-col gap-3">
          <div class="bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2] text-xs text-slate-400">
            Memuat daftar pesanan masuk...
          </div>
        </div>
      </div>

      <!-- MODAL INPUT BUKTI TRANSFER PESANAN -->
      <div id="modal-submit-order-proof" class="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-[24px] w-full max-w-md shadow-2xl border border-slate-200 p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 class="text-base font-black text-slate-900">Masukkan Bukti Bayar Pesanan</h3>
              <p class="text-[11px] text-slate-500">Bukti yang diinput otomatis memverifikasi pesanan jadi DIBAYAR & masuk Buku Kas.</p>
            </div>
            <button type="button" id="btn-close-order-proof-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center">
              <i data-lucide="x"></i>
            </button>
          </div>

          <div id="order-proof-summary" class="p-3 rounded-xl bg-slate-50 border border-slate-200/60 text-xs flex flex-col gap-1">
          </div>

          <form id="form-submit-order-proof" class="flex flex-col gap-3">
            <input type="hidden" id="order-proof-id" value="">

            <div class="flex flex-col gap-1.5">
              <label class="text-xs font-bold text-slate-700">Metode Pembayaran *</label>
              ${renderCustomDropdown({
                id: 'order-proof-method',
                name: 'payment_method',
                value: 'Transfer Bank / QRIS Manual',
                options: [
                  { value: 'Transfer Bank / QRIS Manual', label: 'Transfer Bank / QRIS Manual' },
                  { value: 'Tunai / Cash', label: 'Tunai / Cash di Tempat' },
                  { value: 'E-Wallet (OVO/GoPay/Dana)', label: 'E-Wallet (OVO/GoPay/Dana)' }
                ]
              })}
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-xs font-bold text-slate-700">Foto/PDF Bukti Transfer Pembeli *</label>
              <input type="file" id="order-proof-file" accept="image/jpeg,image/png,image/webp,application/pdf" required
                class="text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-primary file:text-primary-contrast hover:file:opacity-90">
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-xs font-bold text-slate-700">Catatan Tambahan (Opsional)</label>
              <input type="text" id="order-proof-note" placeholder="Contoh: Sudah diterima via WhatsApp Admin"
                class="h-10 px-3 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-primary/20 outline-none">
            </div>

            <button type="submit" id="btn-confirm-order-proof"
              class="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 transition mt-1">
              <i data-lucide="check-circle-2" class="text-base"></i>
              <span>Simpan Bukti & Konfirmasi Dibayar</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  `;
}

function renderOrderCards() {
  const allOrders = _ordersData.orders || [];
  if (!allOrders.length) {
    return `
      <div class="bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="shopping-cart" class="text-2xl"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Belum Ada Pesanan Masuk</p>
        <p class="text-xs text-slate-500 mt-1">Pesanan dari pembeli di etalase publik akan tampil di sini.</p>
      </div>
    `;
  }

  const countByStatus = (st) => st === 'all'
    ? allOrders.length
    : allOrders.filter(o => o.status === st).length;

  const filterChips = [
    { key: 'all', label: 'Semua' },
    { key: 'menunggu_verifikasi', label: 'Perlu Verifikasi', alert: true },
    { key: 'menunggu', label: 'Belum Bayar' },
    { key: 'dibayar', label: 'Dibayar' },
    { key: 'diproses', label: 'Diproses' },
    { key: 'dikirim', label: 'Dikirim' },
    { key: 'selesai', label: 'Selesai' },
    { key: 'dibatalkan', label: 'Dibatalkan' }
  ];

  const orders = _orderFilter === 'all'
    ? allOrders
    : allOrders.filter(o => o.status === _orderFilter);

  const filterBarHtml = `
    <div id="order-filter-bar" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
      ${filterChips.map(c => {
        const cnt = countByStatus(c.key);
        const active = _orderFilter === c.key;
        return `
          <button type="button" data-filter="${c.key}"
            class="btn-order-filter shrink-0 h-8 px-3 rounded-full text-[11px] font-bold flex items-center gap-1.5 border transition active:scale-95 ${
              active
                ? 'bg-primary text-primary-contrast border-primary shadow-xs'
                : 'bg-white text-slate-600 border-[#E6E9F2] hover:bg-slate-50'
            }">
            <span>${c.label}</span>
            <span class="px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              active
                ? 'bg-white/20 text-white'
                : (c.alert && cnt > 0 ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-500')
            }">${cnt}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  if (!orders.length) {
    return filterBarHtml + `
      <div class="bg-white rounded-[20px] p-6 text-center border border-[#E6E9F2]">
        <p class="font-bold text-slate-700 text-xs">Tidak ada pesanan pada filter ini.</p>
      </div>
    `;
  }

  const statusMetaMap = {
    menunggu: { label: 'BELUM BAYAR', cls: 'bg-amber-100 text-amber-800' },
    menunggu_verifikasi: { label: 'PERLU VERIFIKASI', cls: 'bg-orange-100 text-orange-800' },
    dibayar: { label: 'DIBAYAR', cls: 'bg-indigo-100 text-indigo-800' },
    diproses: { label: 'DIPROSES', cls: 'bg-blue-100 text-blue-800' },
    dikirim: { label: 'DIKIRIM / SIAP DIAMBIL', cls: 'bg-purple-100 text-purple-800' },
    selesai: { label: 'SELESAI', cls: 'bg-emerald-100 text-emerald-800' },
    dibatalkan: { label: 'DIBATALKAN', cls: 'bg-rose-100 text-rose-800' }
  };

  return filterBarHtml + `<div class="flex flex-col lg:grid lg:grid-cols-2 gap-3 lg:gap-4">` + orders.map(ord => {
    const stMeta = statusMetaMap[ord.status] || { label: String(ord.status || '-').toUpperCase(), cls: 'bg-slate-100 text-slate-700' };
    const waNum = waPhoneNumber(ord.buyer_phone);
    const waLink = waNum ? `https://wa.me/${waNum}?text=${encodeURIComponent(`Halo ${ord.buyer_name}, mengenai pesanan #${ord.order_code || ord.id} di Ormawa Store:`)}` : '#';
    const hasProof = ord.proof_path && ord.proof_path !== 'GATEWAY_VERIFIED';

    return `
      <div class="bg-white rounded-[20px] p-4 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <span class="text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full shrink-0 ${stMeta.cls}">
            ${escapeHtml(stMeta.label)}
          </span>
          <span class="font-mono text-[11px] font-bold text-slate-400 truncate">${escapeHtml(ord.order_code || ('#' + ord.id))}</span>
        </div>

        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h4 class="font-black text-slate-900 text-sm leading-snug break-words">${escapeHtml(ord.buyer_name)}</h4>
            <p class="text-[12px] text-slate-500 mt-0.5 leading-snug break-words">${escapeHtml(ord.shipping_address || 'Area Kampus')}</p>
            ${ord.receipt_no ? `
              <div class="inline-flex items-center gap-1.5 mt-1.5 text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-bold">
                <i data-lucide="receipt" class="w-3.5 h-3.5 shrink-0"></i>
                <span>No. Kwitansi: ${escapeHtml(ord.receipt_no)}</span>
              </div>
            ` : ''}
            ${ord.shipping_note ? `
              <p class="text-[11px] text-purple-700 bg-purple-50 px-2 py-1 rounded-lg mt-1.5 font-medium">
                Info Pengiriman: ${escapeHtml(ord.shipping_note)}
              </p>
            ` : ''}
            ${ord.status === 'dibatalkan' && ord.cancel_reason ? `
              <p class="text-[11px] text-rose-700 bg-rose-50 px-2 py-1 rounded-lg mt-1.5 font-medium">
                Alasan Batal: ${escapeHtml(ord.cancel_reason)}
              </p>
            ` : ''}
          </div>
          <div class="text-right shrink-0">
            <div class="text-sm font-black text-primary whitespace-nowrap">Rp\u00a0${Number(ord.total_amount || 0).toLocaleString('id-ID')}</div>
            <div class="text-[11px] font-bold text-slate-400 uppercase mt-0.5">${escapeHtml(ord.payment_method)}</div>
          </div>
        </div>

        ${ord.items && ord.items.length ? `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex flex-col gap-1.5">
            ${ord.items.map(it => `
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="text-slate-700 font-semibold truncate">${escapeHtml(it.product_name)} ${it.variant_label ? `(${escapeHtml(it.variant_label)})` : ''}</span>
                <span class="text-slate-500 shrink-0 whitespace-nowrap">${it.qty}x Rp\u00a0${Number(it.unit_price).toLocaleString('id-ID')}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="flex flex-col gap-2 pt-2 border-t border-slate-100">
          <div class="flex flex-wrap items-center gap-2">
            <a href="${waLink}" target="_blank" rel="noopener noreferrer"
              class="h-8 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition">
              <i data-lucide="message-circle" class="w-3.5 h-3.5 shrink-0"></i>
              <span>Chat WA</span>
            </a>

            ${['dibayar', 'diproses', 'dikirim', 'selesai'].includes(ord.status) && waNum ? `
              <a href="https://wa.me/${waNum}?text=${encodeURIComponent(`Halo ${ord.buyer_name}, konfirmasi resmi pesanan merchandise Anda di Ormawa Store:\n\n🧾 No. Kwitansi: ${ord.receipt_no || '-'}\n📦 Order ID: #${ord.order_code || ord.id}\n💰 Total: Rp ${Number(ord.total_amount || 0).toLocaleString('id-ID')}\nStatus: LUNAS & TERKONFIRMASI\n\nTerima kasih banyak atas dukungannya! 🙏`)}"
                target="_blank" rel="noopener noreferrer"
                class="h-8 px-3 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition"
                title="Kirim Kwitansi ke WhatsApp Pembeli">
                <i data-lucide="send" class="w-3.5 h-3.5 shrink-0"></i>
                <span>Kirim Kwitansi WA</span>
              </a>
            ` : ''}

            ${ord.status === 'menunggu' ? `
              <button type="button" class="btn-input-order-proof h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition"
                data-order="${escapeHtml(JSON.stringify(ord))}">
                <i data-lucide="upload-cloud" class="w-3.5 h-3.5 shrink-0"></i>
                <span>Masukkan Bukti Bayar</span>
              </button>
            ` : ''}

            ${hasProof ? `
              <a href="${escapeHtml(secureFileUrl(ord.proof_path))}" target="_blank" rel="noopener noreferrer"
                class="h-8 px-3 rounded-lg bg-primary/10 text-primary font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-primary/20 transition">
                <i data-lucide="image" class="w-3.5 h-3.5 shrink-0"></i>
                <span>Lihat Bukti Transfer</span>
              </a>
            ` : ''}
          </div>

          ${ord.status === 'menunggu_verifikasi' ? `
            <div class="flex items-center gap-2 pt-1.5 border-t border-slate-100/80">
              <button type="button" class="btn-verify-order flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-decision="approve">
                Konfirmasi Lunas
              </button>
              <button type="button" class="btn-verify-order flex-1 h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-decision="reject">
                Tolak Bukti
              </button>
              <button type="button" class="btn-order-status h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="dibatalkan">
                Batal
              </button>
            </div>
          ` : ''}

          ${ord.status === 'menunggu' ? `
            <div class="flex items-center gap-2 pt-1.5 border-t border-slate-100/80">
              <button type="button" class="btn-order-status flex-1 h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="dibatalkan">
                Batalkan Pesanan
              </button>
            </div>
          ` : ''}

          ${ord.status === 'dibayar' ? `
            <div class="flex items-center gap-2 pt-1.5 border-t border-slate-100/80">
              <button type="button" class="btn-order-status flex-1 h-9 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="diproses">
                Proses Pesanan
              </button>
              <button type="button" class="btn-order-status flex-1 h-9 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="dikirim">
                Kirim / Siap Diambil
              </button>
              <button type="button" class="btn-order-status h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="dibatalkan">
                Batal
              </button>
            </div>
          ` : ''}

          ${ord.status === 'diproses' ? `
            <div class="flex items-center gap-2 pt-1.5 border-t border-slate-100/80">
              <button type="button" class="btn-order-status flex-1 h-9 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="dikirim">
                Kirim / Siap Diambil
              </button>
              <button type="button" class="btn-order-status flex-1 h-9 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="selesai">
                Tandai Selesai
              </button>
              <button type="button" class="btn-order-status h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="dibatalkan">
                Batal
              </button>
            </div>
          ` : ''}

          ${ord.status === 'dikirim' ? `
            <div class="flex items-center gap-2 pt-1.5 border-t border-slate-100/80">
              <button type="button" class="btn-order-status flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs active:scale-95 transition whitespace-nowrap"
                data-id="${ord.id}" data-status="selesai">
                Tandai Selesai (Sudah Diterima)
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }).join('') + `</div>`;
}

function openOrderProofModal(ord) {
  const modal = document.getElementById('modal-submit-order-proof');
  const idInput = document.getElementById('order-proof-id');
  const summaryWrap = document.getElementById('order-proof-summary');

  if (idInput) idInput.value = ord.id;
  if (summaryWrap) {
    summaryWrap.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="font-bold text-slate-900">${escapeHtml(ord.buyer_name)}</span>
        <span class="font-mono text-[10px] text-slate-500">${escapeHtml(ord.order_code || ('#' + ord.id))}</span>
      </div>
      <div class="flex items-center justify-between mt-1 pt-1 border-t border-slate-200/50">
        <span class="text-xs text-slate-600 font-bold">Total Pembayaran</span>
        <span class="font-black text-primary text-base">Rp\u00a0${Number(ord.total_amount || 0).toLocaleString('id-ID')}</span>
      </div>
    `;
  }
  modal?.classList.remove('hidden');
}

async function loadOrdersData() {
  const container = document.getElementById('pesanan-list-container');
  const prevScroll = document.getElementById('order-filter-bar')?.scrollLeft || 0;
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-orders');
    if (!res || res.error || !res.orders) {
      const msg = res?.message || 'Gagal memuat daftar pesanan.';
      showToast(msg, 'error');
      if (container) {
        container.innerHTML = renderErrorState({ title: 'Gagal Memuat Pesanan', description: msg, retryId: 'btn-retry-orders' });
        document.getElementById('btn-retry-orders')?.addEventListener('click', loadOrdersData);
      }
      return;
    }
    _ordersData = res;
    if (container) {
      container.innerHTML = renderOrderCards();
      const newBar = document.getElementById('order-filter-bar');
      if (newBar) newBar.scrollLeft = prevScroll;
      refreshIcons(container);
    }
  } catch (err) {
    console.error('Error loadOrdersData:', err);
    showToast('Terjadi kesalahan jaringan saat memuat pesanan', 'error');
    if (container) {
      container.innerHTML = renderErrorState({ title: 'Gagal Memuat Pesanan', description: 'Koneksi ke server gagal. Silakan coba lagi.', retryId: 'btn-retry-orders' });
      document.getElementById('btn-retry-orders')?.addEventListener('click', loadOrdersData);
    }
  }
}

export function attachAdminPesananListeners() {
  attachAdminDrawerListeners();
  initCustomDropdowns(document);
  loadOrdersData();

  const container = document.getElementById('pesanan-list-container');
  container?.addEventListener('click', async (e) => {
    const filterBtn = e.target.closest('.btn-order-filter');
    if (filterBtn) {
      const prevScroll = document.getElementById('order-filter-bar')?.scrollLeft || 0;
      _orderFilter = filterBtn.dataset.filter || 'all';
      container.innerHTML = renderOrderCards();
      const newBar = document.getElementById('order-filter-bar');
      if (newBar) newBar.scrollLeft = prevScroll;
      refreshIcons(container);
      return;
    }

    const verifyBtn = e.target.closest('.btn-verify-order');
    if (verifyBtn) {
      const id = Number(verifyBtn.dataset.id);
      const decision = verifyBtn.dataset.decision;
      let reason = '';

      if (decision === 'approve') {
        if (!(await showConfirmModal({
          title: 'Konfirmasi Pembayaran Lunas',
          message: 'Pastikan nominal & bukti transfer sudah sesuai. Kwitansi akan diterbitkan dan pemasukan dicatat di Buku Kas.',
          confirmText: 'Ya, Konfirmasi Lunas'
        }))) return;
      } else {
        const inputReason = await showPromptModal({
          title: 'Tolak Bukti Pembayaran',
          message: 'Masukkan alasan penolakan agar pembeli dapat memperbaiki dan mengunggah ulang bukti transfer.',
          inputLabel: 'Alasan Penolakan',
          inputPlaceholder: 'Misal: Bukti buram / nominal tidak sesuai',
          required: true,
          requiredMessage: 'Alasan penolakan wajib diisi',
          confirmText: 'Tolak Pembayaran',
          cancelText: 'Batal',
          variant: 'danger'
        });
        if (inputReason === null) return;
        reason = inputReason;
      }

      verifyBtn.disabled = true;
      try {
        const res = await adminAuth.fetchApi('api/index.php?action=admin-verify-order-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order_id: id, decision, reason: reason.trim() })
        });
        if (res?.success) {
          showToast(res.message || 'Verifikasi pembayaran berhasil', 'success');
          await loadOrdersData();
        } else {
          showToast(res?.message || 'Gagal memverifikasi pembayaran', 'error');
        }
      } catch (err) {
        showToast('Gagal memverifikasi pembayaran: koneksi bermasalah', 'error');
      } finally {
        verifyBtn.disabled = false;
      }
      return;
    }

    const statusBtn = e.target.closest('.btn-order-status');
    if (statusBtn) {
      const id = Number(statusBtn.dataset.id);
      const status = statusBtn.dataset.status;
      let shippingNote = '';
      let cancelReason = '';

      if (status === 'dibatalkan') {
        const inputCancel = await showPromptModal({
          title: 'Batalkan Pesanan',
          message: 'Yakin ingin membatalkan pesanan ini? Stok produk akan dikembalikan otomatis.',
          inputLabel: 'Alasan Pembatalan (Opsional)',
          inputPlaceholder: 'Tulis alasan pembatalan jika ada...',
          required: false,
          confirmText: 'Ya, Batalkan',
          cancelText: 'Batal',
          variant: 'danger'
        });
        if (inputCancel === null) return;
        cancelReason = inputCancel;
      } else if (status === 'dikirim') {
        const inputNote = await showPromptModal({
          title: 'Kirim / Siapkan Pesanan',
          message: 'Tambahkan catatan pengiriman atau lokasi pengambilan untuk pembeli.',
          inputLabel: 'Catatan Pengiriman (Opsional)',
          inputPlaceholder: 'Misal: Ambil di Sekretariat BEM / Resi JNE ...',
          required: false,
          confirmText: 'Simpan & Kirim',
          cancelText: 'Batal',
          variant: 'primary'
        });
        if (inputNote === null) return;
        shippingNote = inputNote;
      }

      statusBtn.disabled = true;
      try {
        const res = await adminAuth.fetchApi('api/index.php?action=admin-order-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order_id: id, status, shipping_note: shippingNote, cancel_reason: cancelReason })
        });
        if (res?.success) {
          showToast(`Status diubah: ${status}`, 'success');
          await loadOrdersData();
        } else {
          showToast(res?.message || 'Gagal mengubah status pesanan', 'error');
        }
      } catch (err) {
        showToast('Gagal mengubah status: koneksi bermasalah', 'error');
      } finally {
        statusBtn.disabled = false;
      }
      return;
    }

    const proofBtn = e.target.closest('.btn-input-order-proof');
    if (proofBtn) {
      try {
        const ord = JSON.parse(proofBtn.dataset.order);
        openOrderProofModal(ord);
      } catch (err) {
        showToast('Gagal membuka detail pesanan', 'error');
      }
    }
  });

  document.getElementById('btn-close-order-proof-modal')?.addEventListener('click', () => {
    document.getElementById('modal-submit-order-proof')?.classList.add('hidden');
  });

  document.getElementById('form-submit-order-proof')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const orderId = document.getElementById('order-proof-id')?.value;
    const fileInput = document.getElementById('order-proof-file');
    const method = document.getElementById('order-proof-method')?.value;
    const note = document.getElementById('order-proof-note')?.value.trim();

    if (!orderId || !fileInput?.files?.length) {
      showToast('Pilih file bukti transfer pembeli', 'warning');
      return;
    }

    const formData = new FormData();
    formData.append('order_id', orderId);
    formData.append('proof_file', fileInput.files[0]);
    formData.append('payment_method', method);
    formData.append('note', note);

    const btnSubmit = document.getElementById('btn-confirm-order-proof');
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = `<i data-lucide="loader-2" class="animate-spin"></i> <span>Menyimpan & Mengonfirmasi...</span>`;
    }

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-submit-order-payment', {
        method: 'POST',
        body: formData
      });

      if (res?.success) {
        document.getElementById('modal-submit-order-proof')?.classList.add('hidden');
        document.getElementById('form-submit-order-proof')?.reset();
        showToast('✅ Pembayaran terkonfirmasi DIBAYAR & tercatat di Buku Kas!', 'success');
        await loadOrdersData();
      } else {
        showToast(res?.message || 'Gagal menyimpan bukti pembayaran', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = `<i data-lucide="check-circle-2" class="text-base"></i> <span>Simpan Bukti & Konfirmasi Dibayar</span>`;
      }
    }
  });

  const exportSalesFinance = async (format = 'xlsx') => {
    try {
      showToast('Menyiapkan laporan keuangan penjualan…', 'info');
      const dFrom = document.getElementById('input-sales-date-from')?.value || '';
      const dTo = document.getElementById('input-sales-date-to')?.value || '';
      const qs = new URLSearchParams({
        action: 'admin-sales-finance-report',
        status: _orderFilter || 'all'
      });
      if (dFrom) qs.set('date_from', dFrom);
      if (dTo) qs.set('date_to', dTo);

      const res = await adminAuth.fetchApi(`api/index.php?${qs.toString()}`);
      if (!res?.success) throw new Error(res?.message || 'Gagal mengambil data');

      const s = res.summary || {};
      const orders = res.orders || [];
      const products = res.products || [];

      const summaryRows = [
        ['LAPORAN KEUANGAN PENJUALAN TOKO / MERCHANDISE'],
        ['Periode', `${dFrom || 'Semua'} s/d ${dTo || 'Semua'}`],
        ['Filter Status', _orderFilter || 'all'],
        ['Tanggal Cetak', new Date().toLocaleString('id-ID')],
        [],
        ['Ringkasan Keuangan', 'Nominal / Jumlah'],
        ['Total Pesanan', s.total_orders || 0],
        ['Total Pendapatan Lunas / Terverifikasi (Rp)', Number(s.total_paid_revenue || 0)],
        ['Potensi Tertunda / Belum Verifikasi (Rp)', Number(s.total_pending_revenue || 0)],
        ['Total Dibatalkan (Rp)', Number(s.total_cancelled || 0)],
        [],
        ['Rincian Pendapatan Lunas per Metode Pembayaran', 'Jumlah Order', 'Total (Rp)']
      ];
      Object.entries(s.by_method || {}).forEach(([m, v]) => {
        summaryRows.push([m, v.count, Number(v.total || 0)]);
      });

      const orderRows = [
        ['No', 'Kode Pesanan', 'Tanggal', 'Nama Pembeli', 'No. WhatsApp', 'Metode Bayar', 'Status', 'No. Kwitansi', 'Total (Rp)', 'Rincian Item']
      ];
      orders.forEach((o, i) => {
        const itemsText = (o.items || []).map(it => `${it.product_name}${it.options_selected ? ' (' + it.options_selected + ')' : ''} x${it.qty}`).join('; ');
        orderRows.push([
          i + 1,
          o.order_code || '',
          o.created_at || '',
          o.buyer_name || '',
          o.buyer_phone || '',
          o.payment_method || '',
          (o.status || '').toUpperCase(),
          o.receipt_no || '-',
          Number(o.total || 0),
          itemsText
        ]);
      });

      const productRows = [
        ['No', 'Nama Produk', 'Varian', 'Qty Terjual (Lunas)', 'Total Pendapatan (Rp)']
      ];
      products.forEach((p, i) => {
        productRows.push([i + 1, p.product_name, p.variant, p.qty_sold, Number(p.revenue || 0)]);
      });

      const dateTag = new Date().toISOString().slice(0, 10);
      if (format === 'csv') {
        exportRowsToCsv(`Laporan_Keuangan_Penjualan_${dateTag}.csv`, [...summaryRows, [], ...orderRows]);
      } else {
        await exportMultiSheetXlsx(`Laporan_Keuangan_Penjualan_${dateTag}.xlsx`, [
          { name: 'Ringkasan Keuangan', rows: summaryRows, cols: [{ wch: 42 }, { wch: 18 }, { wch: 20 }] },
          { name: 'Detail Penjualan', rows: orderRows, cols: [{ wch: 5 }, { wch: 20 }, { wch: 20 }, { wch: 24 }, { wch: 16 }, { wch: 22 }, { wch: 18 }, { wch: 22 }, { wch: 15 }, { wch: 40 }] },
          { name: 'Rekap Produk', rows: productRows, cols: [{ wch: 5 }, { wch: 30 }, { wch: 18 }, { wch: 18 }, { wch: 20 }] }
        ]);
      }
      showToast('Laporan keuangan penjualan berhasil diunduh!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengekspor laporan penjualan', 'error');
    }
  };

  document.getElementById('btn-export-sales-xlsx')?.addEventListener('click', () => exportSalesFinance('xlsx'));
  document.getElementById('btn-export-sales-csv')?.addEventListener('click', () => exportSalesFinance('csv'));
}
