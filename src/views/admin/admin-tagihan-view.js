/**
 * Ormawa 2.0 - Admin Penagihan & Iuran Anggota View
 * Rute: #/admin/kas-tagihan
 * Fitur: Manajemen Tagihan, Tagihan Kas Otomatis Berkala (1-12 bln / 1-4 mgg),
 * Catatan Denda/Sanksi, Verifikasi Bukti Struk, & Kwitansi 20 Digit.
 */
import { escapeHtml, resolvePhotoUrl, secureFileUrl, formatRibuan, parseRibuan } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderErrorState } from '../../components/empty-state.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { renderCustomDropdown, initCustomDropdowns, setDropdownValue } from '../../core/dropdown.js';
import { refreshIcons } from '../../core/icons.js';

let _billingState = {
  bills: [],
  payments: [],
  billing_types: [],
  schedules: [],
  members: [],
  treasury: {},
  activeFilter: 'all' // all | pending_proof | unpaid | paid
};

export function renderAdminTagihanView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-tagihan-root">
      <div class="max-w-4xl lg:max-w-none mx-auto w-full p-4 lg:p-6 flex flex-col gap-4 pb-24 lg:pb-10 pt-4 lg:pt-6">
        
        <!-- TOOLBAR -->
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <h2 class="text-sm font-black text-slate-900">Tagihan & Iuran</h2>
          <div class="flex items-center gap-2">
            <a href="#/admin/kas/tagihan/otomatis" id="btn-open-auto-bill-modal"
              class="px-3.5 h-9 rounded-xl border border-[#E6E9F2] bg-white text-slate-700 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-2xs">
              <i data-lucide="settings" class="text-primary"></i>
              <span>Tagihan Otomatis</span>
            </a>
            <a href="#/admin/kas/tagihan/buat"
              class="px-3.5 h-9 rounded-xl bg-primary text-primary-contrast text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-xs">
              <i data-lucide="plus"></i>
              <span>Tagihan Baru</span>
            </a>
          </div>
        </div>

        <!-- STATS COUNTER BAR -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3" id="billing-stats-bar">
          <div class="bg-white rounded-xl p-3 border border-[#E6E9F2] shadow-2xs">
            <span class="text-[11px] font-bold text-slate-400 block uppercase">Total</span>
            <div class="text-lg font-black text-slate-800 mt-0.5" id="stat-total-bills">0</div>
          </div>
          <div class="bg-white rounded-xl p-3 border border-amber-200 bg-amber-50/30 shadow-2xs">
            <span class="text-[11px] font-bold text-amber-700 block uppercase">Verifikasi</span>
            <div class="text-lg font-black text-amber-600 mt-0.5" id="stat-pending-bills">0</div>
          </div>
          <div class="bg-white rounded-xl p-3 border border-rose-200 bg-rose-50/30 shadow-2xs">
            <span class="text-[11px] font-bold text-rose-700 block uppercase">Belum Lunas</span>
            <div class="text-lg font-black text-rose-600 mt-0.5" id="stat-unpaid-bills">0</div>
          </div>
          <div class="bg-white rounded-xl p-3 border border-emerald-200 bg-emerald-50/30 shadow-2xs">
            <span class="text-[11px] font-bold text-emerald-700 block uppercase">Lunas</span>
            <div class="text-lg font-black text-emerald-600 mt-0.5" id="stat-paid-bills">0</div>
          </div>
        </div>

        <!-- FILTER TABS & SEARCH -->
        <div class="flex flex-col gap-2 pt-1">
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1" style="scrollbar-width:none">
            <button type="button" class="btn-filter-status h-8 px-3 rounded-lg text-xs font-bold transition active:scale-95 bg-primary text-primary-contrast" data-filter="all">Semua</button>
            <button type="button" class="btn-filter-status h-8 px-3 rounded-lg text-xs font-bold transition active:scale-95 bg-slate-100 hover:bg-slate-200 text-slate-700" data-filter="pending_proof">Perlu Verifikasi (<span id="filter-count-pending">0</span>)</button>
            <button type="button" class="btn-filter-status h-8 px-3 rounded-lg text-xs font-bold transition active:scale-95 bg-slate-100 hover:bg-slate-200 text-slate-700" data-filter="unpaid">Belum Lunas</button>
            <button type="button" class="btn-filter-status h-8 px-3 rounded-lg text-xs font-bold transition active:scale-95 bg-slate-100 hover:bg-slate-200 text-slate-700" data-filter="paid">Lunas</button>
          </div>
          <div class="relative w-full">
            <i data-lucide="search" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none"></i>
            <input type="text" id="input-search-billing" placeholder="Cari nama anggota / label..."
              class="w-full h-9 pl-10 pr-3 rounded-xl border border-[#E6E9F2] bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary transition">
          </div>
        </div>

        <!-- BILLS LIST CONTAINER -->
        <div id="billing-items-container" class="flex flex-col gap-3">
          <div class="p-8 text-center text-slate-400 text-xs">Memuat data tagihan...</div>
        </div>

      </div>

      <!-- MODAL ATUR TAGIHAN KAS OTOMATIS BERKALA -->
      <div id="modal-auto-billing" class="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-[#E6E9F2] overflow-hidden flex flex-col max-h-[90vh]">
          <div class="px-5 py-4 border-b border-[#E6E9F2] flex items-center justify-between bg-slate-50">
            <div class="flex items-center gap-2.5">
              <div class="size-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-sm font-bold">
                <i data-lucide="history"></i>
              </div>
              <h3 class="text-sm font-black text-slate-900">Jadwal Tagihan Otomatis</h3>
            </div>
            <button type="button" id="btn-close-auto-bill-modal" class="text-slate-400 hover:text-slate-600 text-lg">
              <i data-lucide="x-circle"></i>
            </button>
          </div>

          <form id="form-auto-billing-schedule" class="p-5 overflow-y-auto flex flex-col gap-4">
            <input type="hidden" id="auto-sched-id" value="">

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Nama Tagihan *</label>
              <input type="text" id="auto-sched-title" required placeholder="Contoh: Kas Mingguan / Bulanan"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Nominal (Rp) *</label>
                <input type="number" id="auto-sched-amount" required min="1000" step="500" placeholder="10000"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-black text-slate-900 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Jatuh Tempo (Hari)</label>
                <input type="number" id="auto-sched-due-offset" required min="1" max="60" value="7"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- PILIHAN INTERVAL MINGGUAN (1-4) ATAU BULANAN (1-12) -->
            <div class="bg-slate-50 rounded-xl p-3.5 border border-slate-200 flex flex-col gap-3">
              <span class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Rentang Waktu Penagihan Rutin *</span>
              
              <div class="grid grid-cols-2 gap-2">
                <label class="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-white cursor-pointer has-checked:border-primary has-checked:bg-primary/5 transition">
                  <input type="radio" name="auto_freq_unit" value="minggu" class="text-primary focus:ring-0">
                  <span class="text-xs font-bold text-slate-800">Mingguan</span>
                </label>
                <label class="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-white cursor-pointer has-checked:border-primary has-checked:bg-primary/5 transition">
                  <input type="radio" name="auto_freq_unit" value="bulan" checked class="text-primary focus:ring-0">
                  <span class="text-xs font-bold text-slate-800">Bulanan</span>
                </label>
              </div>

              <!-- CONFIG MINGGUAN -->
              <div id="wrap-freq-mingguan" class="hidden grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Setiap Berapa Minggu?</label>
                  <select id="auto-sched-interval-minggu" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    <option value="1">1 Minggu Sekali (Rutin)</option>
                    <option value="2">2 Minggu Sekali (Dua Mingguan)</option>
                    <option value="3">3 Minggu Sekali</option>
                    <option value="4">4 Minggu Sekali</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Pada Hari Apa?</label>
                  <select id="auto-sched-day-of-week" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    <option value="1">Setiap Senin</option>
                    <option value="2">Setiap Selasa</option>
                    <option value="3">Setiap Rabu</option>
                    <option value="4">Setiap Kamis</option>
                    <option value="5">Setiap Jumat</option>
                    <option value="6">Setiap Sabtu</option>
                    <option value="7">Setiap Minggu</option>
                  </select>
                </div>
              </div>

              <!-- CONFIG BULANAN -->
              <div id="wrap-freq-bulanan" class="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Setiap Berapa Bulan?</label>
                  <select id="auto-sched-interval-bulan" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    <option value="1">1 Bulan Sekali (Bulanan)</option>
                    <option value="2">2 Bulan Sekali</option>
                    <option value="3">3 Bulan Sekali (Triwulan)</option>
                    <option value="4">4 Bulan Sekali</option>
                    <option value="5">5 Bulan Sekali</option>
                    <option value="6">6 Bulan Sekali (Semesteran)</option>
                    <option value="12">12 Bulan Sekali (Tahunan)</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Pada Tanggal Berapa?</label>
                  <select id="auto-sched-day-of-month" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    ${[1, 5, 10, 15, 20, 25, 28].map(d => `<option value="${d}">Tanggal ${d}</option>`).join('')}
                  </select>
                </div>
              </div>

            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Catatan / Rincian Tagihan (Opsional)</label>
              <textarea id="auto-sched-notes" rows="2" placeholder="Contoh: Digunakan untuk kas operasional sekretariat & konsumsi rapat mingguan..."
                class="w-full p-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-primary transition resize-none"></textarea>
            </div>

            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <span class="text-xs font-bold text-slate-800 block">Status Penagihan Otomatis</span>
                <span class="text-[10px] text-slate-400">Aktifkan agar sistem menerbitkan tagihan sesuai jadwal</span>
              </div>
              <label class="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" id="auto-sched-active" checked class="sr-only peer">
                <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>

            <div class="flex items-center gap-2 pt-2 border-t border-slate-200">
              <button type="button" id="btn-trigger-auto-now" class="h-11 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 active:scale-95">
                <i data-lucide="play-circle" class="text-amber-500 text-sm"></i>
                <span>Terbitkan Sekarang</span>
              </button>
              <button type="submit" id="btn-save-auto-sched" class="flex-1 h-11 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition shadow-xs flex items-center justify-center gap-1.5 active:scale-95">
                <i data-lucide="check-circle-2" class="text-base"></i>
                <span>Simpan Jadwal Otomatis</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MODAL TINJAU BUKTI PEMBAYARAN ANGGOTA -->
      <div id="modal-verify-proof" class="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl w-full max-w-md shadow-xl border border-[#E6E9F2] overflow-hidden flex flex-col max-h-[90vh]">
          <div class="px-5 py-4 border-b border-[#E6E9F2] flex items-center justify-between bg-slate-50">
            <h3 class="text-sm font-black text-slate-900">Verifikasi Bukti Transfer Anggota</h3>
            <button type="button" id="btn-close-verify-modal" class="text-slate-400 hover:text-slate-600 text-lg">
              <i data-lucide="x-circle"></i>
            </button>
          </div>
          <div class="p-5 flex flex-col gap-4 overflow-y-auto">
            <input type="hidden" id="verify-payment-id" value="">
            <div id="verify-proof-meta" class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col gap-1.5">
              <!-- Injected by JS -->
            </div>
            <div>
              <span class="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Foto Struk / Bukti Transfer:</span>
              <div class="w-full bg-slate-100 rounded-xl overflow-hidden border border-slate-200 flex items-center justify-center max-h-72 p-2">
                <img id="verify-proof-image" src="" alt="Bukti Transfer" class="max-w-full max-h-68 object-contain">
                <a id="verify-proof-pdf-link" href="#" target="_blank" rel="noopener noreferrer" class="hidden py-6 px-4 text-xs font-bold text-primary hover:underline flex items-center gap-2">
                  <i data-lucide="file-text" class="w-5 h-5"></i>
                  <span>Buka File Bukti (PDF)</span>
                </a>
              </div>
            </div>
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1">Catatan Verifikasi / Alasan (Opsional jika ditolak):</label>
              <input type="text" id="verify-note" placeholder="Misal: Bukti sah diterima / Nominal transfer kurang..."
                class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800">
            </div>
            <div class="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200">
              <button type="button" id="btn-reject-payment" class="h-11 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95">
                <i data-lucide="x-circle" class="text-sm"></i>
                <span>Tolak Bukti</span>
              </button>
              <button type="button" id="btn-approve-payment" class="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs active:scale-95">
                <i data-lucide="check-circle-2" class="text-sm"></i>
                <span>Setujui & Terbitkan Kwitansi</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- MODAL CATAT PELUNASAN MANUAL / TUNAI OLEH ADMIN -->
      <div id="modal-admin-pay-bill" class="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl w-full max-w-md shadow-xl border border-[#E6E9F2] overflow-hidden flex flex-col max-h-[90vh]">
          <div class="px-5 py-4 border-b border-[#E6E9F2] flex items-center justify-between bg-slate-50">
            <h3 class="text-sm font-black text-slate-900">Catat Pelunasan Tagihan</h3>
            <button type="button" id="btn-close-pay-bill-modal" class="text-slate-400 hover:text-slate-600 text-lg">
              <i data-lucide="x-circle"></i>
            </button>
          </div>
          <form id="form-admin-pay-bill" class="p-5 flex flex-col gap-3.5 overflow-y-auto">
            <input type="hidden" id="pay-bill-id" value="">
            <div id="pay-bill-summary" class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col gap-1"></div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Nominal Diterima (Rp) *</label>
              <input type="text" inputmode="numeric" data-format-ribuan id="pay-bill-amount" required
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-black text-slate-900 focus:outline-none focus:border-primary">
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Metode Pembayaran *</label>
              ${renderCustomDropdown({
                id: 'pay-bill-method',
                value: 'Tunai / Cash Bendahara',
                icon: 'bi-cash-coin',
                options: [
                  { value: 'Tunai / Cash Bendahara', label: 'Tunai / Cash Bendahara', icon: 'bi-cash-coin' },
                  { value: 'Transfer Bank Manual', label: 'Transfer Bank Manual', icon: 'bi-bank' },
                  { value: 'QRIS Manual', label: 'QRIS Manual', icon: 'bi-qr-code-scan' }
                ]
              })}
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1" id="pay-bill-proof-label">Bukti Transfer / Nota (Opsional untuk Tunai)</label>
              <input type="file" id="pay-bill-proof-file" accept="image/*,application/pdf"
                class="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer">
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Catatan (Opsional)</label>
              <input type="text" id="pay-bill-note" placeholder="Contoh: Dibayar tunai saat rapat..."
                class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800">
            </div>

            <button type="submit" id="btn-submit-admin-pay-bill"
              class="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition mt-1">
              <i data-lucide="check-circle-2" class="w-4 h-4"></i>
              <span>Lunaskan &amp; Masuk Buku Kas</span>
            </button>
          </form>
        </div>
      </div>

      <!-- MODAL EDIT TAGIHAN -->
      <div id="modal-admin-edit-bill" class="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 hidden">
        <div class="bg-white rounded-2xl w-full max-w-md shadow-xl border border-[#E6E9F2] overflow-hidden flex flex-col max-h-[90vh]">
          <div class="px-5 py-4 border-b border-[#E6E9F2] flex items-center justify-between bg-slate-50">
            <h3 class="text-sm font-black text-slate-900">Edit Detail Tagihan</h3>
            <button type="button" id="btn-close-edit-bill-modal" class="text-slate-400 hover:text-slate-600 text-lg">
              <i data-lucide="x-circle"></i>
            </button>
          </div>
          <form id="form-admin-edit-bill" class="p-5 flex flex-col gap-3.5 overflow-y-auto">
            <input type="hidden" id="edit-bill-id" value="">
            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Nama Tagihan *</label>
              <input type="text" id="edit-bill-label" required
                class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-800">
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Nominal (Rp) *</label>
                <input type="text" inputmode="numeric" data-format-ribuan id="edit-bill-amount" required
                  class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-black text-slate-900">
              </div>
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Jatuh Tempo *</label>
                <input type="date" id="edit-bill-due" required
                  class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800">
              </div>
            </div>
            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Catatan</label>
              <textarea id="edit-bill-notes" rows="2"
                class="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 resize-none"></textarea>
            </div>
            <button type="submit" id="btn-submit-edit-bill"
              class="w-full h-11 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition">
              <i data-lucide="save" class="w-4 h-4"></i>
              <span>Simpan Perubahan</span>
            </button>
          </form>
        </div>
      </div>

    </div>
  `;
}

export function attachAdminTagihanListeners(org) {
  initCustomDropdowns(document);
  loadTagihanData();

  // Search filter
  document.getElementById('input-search-billing')?.addEventListener('input', (e) => {
    filterAndRenderBills(e.target.value.toLowerCase());
  });

  // Filter tabs
  document.querySelectorAll('.btn-filter-status').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-filter-status').forEach(b => {
        b.className = 'btn-filter-status h-8 px-3 rounded-lg text-xs font-bold transition active:scale-95 bg-slate-100 hover:bg-slate-200 text-slate-700';
      });
      btn.className = 'btn-filter-status h-8 px-3 rounded-lg text-xs font-bold transition active:scale-95 bg-primary text-primary-contrast';
      _billingState.activeFilter = btn.dataset.filter;
      const searchVal = document.getElementById('input-search-billing')?.value.toLowerCase() || '';
      filterAndRenderBills(searchVal);
    });
  });

  // Radio unit change (minggu vs bulan)
  document.querySelectorAll('input[name="auto_freq_unit"]').forEach(r => {
    r.addEventListener('change', (e) => {
      const isMinggu = e.target.value === 'minggu';
      document.getElementById('wrap-freq-mingguan')?.classList.toggle('hidden', !isMinggu);
      document.getElementById('wrap-freq-bulanan')?.classList.toggle('hidden', isMinggu);
    });
  });

  // Modal Verify Proof close
  const modalVerify = document.getElementById('modal-verify-proof');
  document.getElementById('btn-close-verify-modal')?.addEventListener('click', () => {
    modalVerify?.classList.add('hidden');
  });

  // Modal Admin Pay Bill listeners
  const modalPayBill = document.getElementById('modal-admin-pay-bill');
  document.getElementById('btn-close-pay-bill-modal')?.addEventListener('click', () => {
    modalPayBill?.classList.add('hidden');
  });
  document.getElementById('form-admin-pay-bill')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const billId = document.getElementById('pay-bill-id')?.value;
    const amountPaid = parseRibuan(document.getElementById('pay-bill-amount')?.value || 0);
    const method = document.getElementById('pay-bill-method')?.value || 'Tunai / Cash Bendahara';
    const note = document.getElementById('pay-bill-note')?.value.trim() || '';
    const fileInput = document.getElementById('pay-bill-proof-file');
    const isCash = method.toLowerCase().includes('tunai') || method.toLowerCase().includes('cash');

    if (!billId || !amountPaid || amountPaid <= 0) {
      showToast('Nominal pembayaran harus lebih dari 0', 'error');
      return;
    }
    if (!isCash && !fileInput?.files?.length) {
      showToast('Lampirkan bukti transfer untuk pembayaran non-tunai', 'warning');
      return;
    }

    const btn = document.getElementById('btn-submit-admin-pay-bill');
    if (btn) btn.disabled = true;

    const fd = new FormData();
    fd.append('billing_item_id', billId);
    fd.append('amount_paid', amountPaid);
    fd.append('payment_method', method);
    fd.append('note', note);
    if (fileInput?.files?.[0]) {
      fd.append('proof_file', fileInput.files[0]);
    }

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-submit-billing-payment', {
        method: 'POST',
        body: fd
      });
      if (res?.success) {
        showToast(res.message || 'Tagihan berhasil dilunaskan & dicatat ke kas!', 'success');
        modalPayBill?.classList.add('hidden');
        document.getElementById('form-admin-pay-bill')?.reset();
        await loadTagihanData();
      } else {
        showToast(res?.message || 'Gagal mencatat pelunasan', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Modal Edit Bill listeners
  const modalEditBill = document.getElementById('modal-admin-edit-bill');
  document.getElementById('btn-close-edit-bill-modal')?.addEventListener('click', () => {
    modalEditBill?.classList.add('hidden');
  });
  document.getElementById('form-admin-edit-bill')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = Number(document.getElementById('edit-bill-id')?.value || 0);
    const label = document.getElementById('edit-bill-label')?.value.trim();
    const amount = parseRibuan(document.getElementById('edit-bill-amount')?.value || 0);
    const due_date = document.getElementById('edit-bill-due')?.value;
    const notes = document.getElementById('edit-bill-notes')?.value.trim() || '';

    if (!id || !label || !amount || amount <= 0 || !due_date) {
      showToast('Nama, nominal, dan tanggal jatuh tempo wajib diisi', 'error');
      return;
    }

    const btn = document.getElementById('btn-submit-edit-bill');
    if (btn) btn.disabled = true;
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-billing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, label, amount, due_date, notes })
      });
      if (res?.success) {
        showToast('Tagihan berhasil diperbarui!', 'success');
        modalEditBill?.classList.add('hidden');
        await loadTagihanData();
      } else {
        showToast(res?.message || 'Gagal memperbarui tagihan', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Approve payment
  document.getElementById('btn-approve-payment')?.addEventListener('click', async () => {
    const pId = document.getElementById('verify-payment-id')?.value;
    const note = document.getElementById('verify-note')?.value.trim();
    if (!pId) return;

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_id: pId, action_type: 'approve', note })
      });
      if (res?.success) {
        showToast('✅ Bukti disetujui! Kwitansi 20 digit diterbitkan.', 'success');
        modalVerify?.classList.add('hidden');
        await loadTagihanData();
      } else {
        showToast(res?.message || 'Gagal menyetujui pembayaran', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    }
  });

  // Reject payment
  document.getElementById('btn-reject-payment')?.addEventListener('click', async () => {
    const pId = document.getElementById('verify-payment-id')?.value;
    const note = document.getElementById('verify-note')?.value.trim() || 'Bukti transfer tidak valid';
    if (!pId) return;
    if (!(await showConfirmModal({ title: 'Tolak Bukti Pembayaran', message: 'Yakin ingin menolak bukti pembayaran ini?', confirmText: 'Tolak Bukti' }))) return;

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_id: pId, action_type: 'reject', note })
      });
      if (res?.success) {
        showToast('Bukti pembayaran ditolak.', 'info');
        modalVerify?.classList.add('hidden');
        await loadTagihanData();
      } else {
        showToast(res?.message || 'Gagal menolak pembayaran', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    }
  });
}

async function loadTagihanData() {
  const container = document.getElementById('billing-items-container');
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-billing');
    if (!res || res.error) {
      const msg = res?.message || 'Gagal memuat data tagihan.';
      showToast(msg, 'error');
      if (container) {
        container.innerHTML = renderErrorState({ title: 'Gagal Memuat Tagihan', description: msg, retryId: 'btn-retry-tagihan' });
        document.getElementById('btn-retry-tagihan')?.addEventListener('click', loadTagihanData);
      }
      return;
    }
    _billingState.bills = res.bills || [];
    _billingState.payments = res.payments || [];
    _billingState.billing_types = res.billing_types || [];
    _billingState.schedules = res.schedules || [];
    _billingState.members = res.members || [];
    _billingState.treasury = res.treasury || {};

    updateStatsCounter();
    filterAndRenderBills();
  } catch (err) {
    console.error('Error loading billing data:', err);
    showToast('Terjadi kesalahan jaringan saat memuat tagihan', 'error');
    if (container) {
      container.innerHTML = renderErrorState({ title: 'Gagal Memuat Tagihan', description: 'Koneksi ke server gagal. Silakan coba lagi.', retryId: 'btn-retry-tagihan' });
      document.getElementById('btn-retry-tagihan')?.addEventListener('click', loadTagihanData);
    }
  }
}

function updateStatsCounter() {
  const bills = _billingState.bills;
  const payments = _billingState.payments;

  const total = bills.length;
  const pendingProof = bills.filter(b => b.status === 'menunggu_konfirmasi').length;
  const paid = bills.filter(b => b.status === 'lunas').length;
  const unpaid = total - paid;

  document.getElementById('stat-total-bills').textContent = total;
  document.getElementById('stat-pending-bills').textContent = pendingProof;
  document.getElementById('stat-unpaid-bills').textContent = unpaid;
  document.getElementById('stat-paid-bills').textContent = paid;

  const filterPending = document.getElementById('filter-count-pending');
  if (filterPending) filterPending.textContent = pendingProof;
}

function filterAndRenderBills(query = '') {
  const container = document.getElementById('billing-items-container');
  if (!container) return;

  let list = _billingState.bills;

  // Filter status
  if (_billingState.activeFilter === 'pending_proof') {
    list = list.filter(b => b.status === 'menunggu_konfirmasi');
  } else if (_billingState.activeFilter === 'unpaid') {
    list = list.filter(b => b.status !== 'lunas');
  } else if (_billingState.activeFilter === 'paid') {
    list = list.filter(b => b.status === 'lunas');
  }

  // Filter search
  if (query) {
    list = list.filter(b => 
      (b.label || '').toLowerCase().includes(query) ||
      (b.member_name || '').toLowerCase().includes(query) ||
      (b.notes || '').toLowerCase().includes(query) ||
      (b.member_nim || '').toLowerCase().includes(query)
    );
  }

  if (!list.length) {
    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-[#E6E9F2] p-10 text-center flex flex-col items-center justify-center">
        <div class="size-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-xl mb-2">
          <i data-lucide="inbox"></i>
        </div>
        <p class="text-xs font-bold text-slate-700">Tidak ada data tagihan</p>
        <p class="text-[11px] text-slate-400 mt-0.5">Silakan terbitkan tagihan baru atau ubah filter pencarian.</p>
      </div>
    `;
    refreshIcons(container);
    return;
  }

  container.innerHTML = list.map(b => {
    const isLunas = b.status === 'lunas';
    const isPending = b.status === 'menunggu_konfirmasi';
    const amountFmt = 'Rp\u00a0' + Number(b.amount || 0).toLocaleString('id-ID');
    const dueDateFmt = b.due_date ? new Date(b.due_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';

    // Cari payment record terkait
    const payment = _billingState.payments.find(p => Number(p.billing_item_id) === Number(b.id));

    return `
      <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 shadow-2xs flex flex-col gap-3">
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 flex-wrap mb-1">
              <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                isLunas ? 'bg-emerald-100 text-emerald-800' : (isPending ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800')
              }">
                ${isLunas ? 'Lunas' : (isPending ? 'Menunggu Konfirmasi' : 'Belum Bayar')}
              </span>
              <span class="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                ${escapeHtml(b.billing_type_name || 'Tagihan')}
              </span>
              <span class="text-[10px] font-mono text-slate-400">#BILL-${b.id}</span>
            </div>
            <h4 class="text-xs sm:text-sm font-black text-slate-900 leading-snug">${escapeHtml(b.label)}</h4>
            ${b.notes ? `
              <div class="mt-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-100 text-[11px] text-slate-600 flex items-start gap-1.5">
                <i data-lucide="info" class="text-amber-500 text-xs mt-0.5 shrink-0"></i>
                <span class="italic">${escapeHtml(b.notes)}</span>
              </div>
            ` : ''}
          </div>
          <div class="text-right shrink-0">
            <span class="text-[10px] font-bold text-slate-400 uppercase block">Nominal</span>
            <div class="text-xs sm:text-sm font-black ${isLunas ? 'text-slate-800' : 'text-primary'}">${amountFmt}</div>
          </div>
        </div>

        <div class="flex items-center justify-between pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex-wrap gap-2">
          <div class="flex items-center gap-1.5 font-bold text-slate-700">
            <i data-lucide="user" class="text-slate-400"></i>
            <span>${escapeHtml(b.member_name || 'Anggota')}</span>
            ${b.member_nim ? `<span class="text-slate-400 font-mono">(${escapeHtml(b.member_nim)})</span>` : ''}
          </div>
          <div>
            <span class="text-slate-400">Jatuh Tempo:</span> <strong class="text-slate-700">${dueDateFmt}</strong>
          </div>
        </div>

        <!-- ACTION BUTTONS -->
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 flex-wrap">
          ${isPending && payment ? `
            <button type="button" class="btn-review-proof h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-2xs"
              data-payment-id="${payment.id}" data-bill-label="${escapeHtml(b.label)}" data-member-name="${escapeHtml(b.member_name || '')}" data-amount="${amountFmt}" data-proof="${escapeHtml(payment.proof_path || '')}">
              <i data-lucide="eye"></i>
              <span>Tinjau Bukti Transfer</span>
            </button>
          ` : ''}

          ${!isLunas ? `
            <button type="button" class="btn-admin-pay-bill h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-2xs"
              data-id="${b.id}" data-label="${escapeHtml(b.label)}" data-member="${escapeHtml(b.member_name || '')}" data-amount="${b.amount}">
              <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
              <span>Lunaskan</span>
            </button>
            ${!isPending ? `
              <button type="button" class="btn-admin-edit-bill h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 transition"
                data-id="${b.id}" data-label="${escapeHtml(b.label)}" data-amount="${b.amount}" data-due="${escapeHtml(b.due_date || '')}" data-notes="${escapeHtml(b.notes || '')}" title="Edit Tagihan">
                <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
              </button>
            ` : ''}
            <button type="button" class="btn-admin-delete-bill h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center gap-1 transition"
              data-id="${b.id}" data-label="${escapeHtml(b.label)}" data-member="${escapeHtml(b.member_name || '')}" title="Hapus Tagihan">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          ` : ''}

          ${isLunas && payment?.receipt_no ? `
            <span class="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-1 rounded-md font-bold">
              Kwitansi: ${escapeHtml(payment.receipt_no)}
            </span>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
  refreshIcons(container);

  // Attach button review proof listeners
  container.querySelectorAll('.btn-review-proof').forEach(btn => {
    btn.addEventListener('click', () => {
      const pId = btn.dataset.paymentId;
      const label = btn.dataset.billLabel;
      const mName = btn.dataset.memberName;
      const amount = btn.dataset.amount;
      const proof = btn.dataset.proof;
      const proofResolved = proof ? secureFileUrl(proof) : '';

      document.getElementById('verify-payment-id').value = pId;
      document.getElementById('verify-proof-meta').innerHTML = `
        <div class="flex justify-between"><span class="text-slate-400">Tagihan:</span><strong class="text-slate-800">${escapeHtml(label)}</strong></div>
        <div class="flex justify-between"><span class="text-slate-400">Anggota:</span><strong class="text-slate-800">${escapeHtml(mName)}</strong></div>
        <div class="flex justify-between"><span class="text-slate-400">Nominal:</span><strong class="text-primary font-black">${escapeHtml(amount)}</strong></div>
      `;
      const imgEl = document.getElementById('verify-proof-image');
      const pdfEl = document.getElementById('verify-proof-pdf-link');
      const isPdf = proofResolved.toLowerCase().endsWith('.pdf');
      if (imgEl && pdfEl) {
        if (isPdf) {
          imgEl.classList.add('hidden');
          pdfEl.href = proofResolved;
          pdfEl.classList.remove('hidden');
        } else {
          pdfEl.classList.add('hidden');
          imgEl.classList.remove('hidden');
          imgEl.src = proofResolved || 'assets/placeholder-proof.png';
        }
      }
      document.getElementById('verify-note').value = '';
      document.getElementById('modal-verify-proof')?.classList.remove('hidden');
    });
  });

  // Attach button admin manual pay bill
  container.querySelectorAll('.btn-admin-pay-bill').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const label = btn.dataset.label;
      const member = btn.dataset.member;
      const amount = Number(btn.dataset.amount || 0);

      document.getElementById('pay-bill-id').value = id;
      document.getElementById('pay-bill-amount').value = formatRibuan(amount);
      document.getElementById('pay-bill-note').value = '';
      setDropdownValue('pay-bill-method', 'Tunai / Cash Bendahara');
      const summaryEl = document.getElementById('pay-bill-summary');
      if (summaryEl) {
        summaryEl.innerHTML = `
          <div class="flex justify-between"><span class="text-slate-500">Anggota:</span><strong class="text-slate-900">${escapeHtml(member)}</strong></div>
          <div class="flex justify-between"><span class="text-slate-500">Tagihan:</span><strong class="text-slate-900">${escapeHtml(label)}</strong></div>
        `;
      }
      document.getElementById('modal-admin-pay-bill')?.classList.remove('hidden');
    });
  });

  // Attach button edit bill
  container.querySelectorAll('.btn-admin-edit-bill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('edit-bill-id').value = btn.dataset.id || '';
      document.getElementById('edit-bill-label').value = btn.dataset.label || '';
      document.getElementById('edit-bill-amount').value = formatRibuan(btn.dataset.amount || 0);
      document.getElementById('edit-bill-due').value = (btn.dataset.due || '').slice(0, 10);
      document.getElementById('edit-bill-notes').value = btn.dataset.notes || '';
      document.getElementById('modal-admin-edit-bill')?.classList.remove('hidden');
    });
  });

  // Attach button delete bill
  container.querySelectorAll('.btn-admin-delete-bill').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const label = btn.dataset.label;
      const member = btn.dataset.member;
      if (!(await showConfirmModal({
        title: 'Hapus Tagihan',
        message: `Yakin ingin menghapus tagihan "${label}" milik ${member}?`,
        confirmText: 'Hapus'
      }))) return;
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-billing&id=${id}`, { method: 'DELETE' });
        if (res?.success) {
          showToast('Tagihan berhasil dihapus', 'success');
          await loadTagihanData();
        } else {
          showToast(res?.message || 'Gagal menghapus tagihan', 'error');
        }
      } catch {
        showToast('Terjadi kesalahan jaringan', 'error');
      }
    });
  });
}

function populateAutoBillingForm() {
  const sched = _billingState.schedules[0];
  if (sched) {
    document.getElementById('auto-sched-id').value = sched.id || '';
    document.getElementById('auto-sched-title').value = sched.title || '';
    document.getElementById('auto-sched-amount').value = sched.amount || 10000;
    document.getElementById('auto-sched-notes').value = sched.notes || '';
    document.getElementById('auto-sched-due-offset').value = sched.due_days_offset || 7;
    document.getElementById('auto-sched-active').checked = Number(sched.is_active) === 1;

    const unit = sched.frequency_unit || 'bulan';
    const radio = document.querySelector(`input[name="auto_freq_unit"][value="${unit}"]`);
    if (radio) {
      radio.checked = true;
      radio.dispatchEvent(new Event('change'));
    }

    if (unit === 'minggu') {
      document.getElementById('auto-sched-interval-minggu').value = sched.frequency_interval || 1;
      document.getElementById('auto-sched-day-of-week').value = sched.day_of_week || 1;
    } else {
      document.getElementById('auto-sched-interval-bulan').value = sched.frequency_interval || 1;
      document.getElementById('auto-sched-day-of-month').value = sched.day_of_month || 1;
    }
  } else {
    document.getElementById('auto-sched-id').value = '';
    document.getElementById('auto-sched-title').value = 'Uang Kas Rutin';
    document.getElementById('auto-sched-amount').value = 10000;
    document.getElementById('auto-sched-notes').value = '';
  }
}
