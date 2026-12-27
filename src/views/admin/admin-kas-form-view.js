/**
 * Ormawa 2.0 - Admin Catat Kas View (Dedicated Page)
 * Rute: #/admin/kas/catat | #/admin/kas/catat/masuk | #/admin/kas/catat/keluar
 */
import { escapeHtml, parseRibuan } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';
import { getAcademicLabels } from '../../core/education-presets.js';

let _initialTxType = 'pemasukan';

export function renderAdminKasFormView(org, { type = 'pemasukan' } = {}) {
  _initialTxType = (type === 'keluar' || type === 'pengeluaran') ? 'pengeluaran' : 'pemasukan';
  const isKeluar = _initialTxType === 'pengeluaran';

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-kas-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-3xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-kas-tx" class="flex flex-col gap-5">
          <input type="hidden" id="form-tx-type" value="${_initialTxType}">

          <!-- CARD 1: JENIS ARUS KAS (SEGMENTED TABS) -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Tipe Transaksi Arus Kas</span>

            <div class="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button type="button" id="btn-type-pemasukan"
                class="py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${!isKeluar ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'}">
                <i data-lucide="arrow-down-left"></i>
                <span>Kas Masuk (Debit)</span>
              </button>
              <button type="button" id="btn-type-pengeluaran"
                class="py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${isKeluar ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200'}">
                <i data-lucide="arrow-up-right"></i>
                <span>Kas Keluar (Kredit)</span>
              </button>
            </div>
          </div>

          <!-- CARD 2: DETAIL TRANSAKSI -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Rincian Nominal & Kategori</span>

            <!-- NOMINAL -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-tx-amount">Nominal Kas (Rp) *</label>
              <div class="relative">
                <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400">Rp</span>
                <input type="text" inputmode="numeric" data-format-ribuan id="form-tx-amount" required placeholder="Contoh: 150.000"
                  class="w-full h-12 pl-11 pr-3.5 rounded-xl border border-slate-200 text-base font-black text-slate-900 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- KATEGORI -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1">Kategori Anggaran / Pos Kas</label>
              ${renderCustomDropdown({
                id: 'form-tx-category',
                value: 'Operasional',
                icon: 'bi-tag',
                options: [
                  { value: 'Operasional', label: 'Operasional & ATK', icon: 'bi-briefcase' },
                  { value: 'Konsumsi', label: 'Konsumsi Rapat / Acara', icon: 'bi-cup-hot' },
                  { value: 'Sponsor', label: 'Sponsorship & Donatur', icon: 'bi-gem' },
                  { value: 'Danus/Toko', label: 'Penjualan Merchandise & Usaha', icon: 'bi-shop' },
                  { value: 'Dana Kampus', label: getAcademicLabels(org).isSchool ? 'Dana Sekolah / Kesiswaan' : 'Dana Kemahasiswaan / DIPA', icon: 'bi-bank' },
                  { value: 'Perlengkapan', label: 'Perlengkapan & Logistik', icon: 'bi-box-seam' },
                  { value: 'Lainnya', label: 'Lain-lain', icon: 'bi-three-dots' }
                ]
              })}
            </div>

            <!-- URAIAN / KETERANGAN -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-tx-desc">Uraian / Keterangan Transaksi *</label>
              <input type="text" id="form-tx-desc" required placeholder="Contoh: Pembelian spanduk & banner Raker 2026"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <!-- PROGRAM KERJA TERKAIT (OPSIONAL) -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-[11px] font-bold text-slate-600 block" for="form-tx-event-id">Terkait Program Kerja (Opsional)</label>
                <span class="text-[10px] text-slate-400 font-medium">Atribusi Anggaran Proker</span>
              </div>
              <select id="form-tx-event-id"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-white focus:bg-white focus:outline-none focus:border-primary transition">
                <option value="0">— Operasional Umum (Bukan Proker Tertentu) —</option>
              </select>
            </div>

            <!-- TANGGAL TRANSAKSI -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-tx-date">Tanggal Transaksi</label>
              <input type="date" id="form-tx-date" required value="${new Date().toISOString().slice(0, 10)}"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>
          </div>

          <!-- CARD 3: BUKTI TRANSAKSI / PEMBAYARAN -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-black uppercase tracking-wider text-slate-700">Bukti Pembayaran / Struk Transaksi</span>
              <span class="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">Opsional</span>
            </div>

            <div class="border-2 border-dashed border-slate-200 hover:border-primary/50 rounded-2xl p-5 text-center bg-slate-50/70 hover:bg-slate-50 transition cursor-pointer relative" id="form-proof-drop-zone">
              <input type="file" id="form-proof-file-input" accept=".jpg,.jpeg,.png,.webp,.pdf" class="hidden">
              
              <div class="flex flex-col items-center gap-2" id="form-proof-placeholder">
                <div class="size-11 rounded-2xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center text-xl shadow-2xs">
                  <i data-lucide="receipt"></i>
                </div>
                <div>
                  <p class="text-xs font-bold text-slate-800">Klik atau tarik foto bukti pembayaran / nota ke sini</p>
                  <p class="text-[11px] text-slate-400 mt-0.5">Format JPG, PNG, WebP, atau PDF (Maksimal 5MB)</p>
                </div>
              </div>

              <div id="form-proof-file-display" class="hidden flex-col items-center gap-2">
                <div id="form-proof-img-preview-wrap" class="hidden max-h-40 overflow-hidden rounded-xl border border-slate-200 mb-1">
                  <img id="form-proof-img-preview" src="" alt="Bukti" class="max-h-40 max-w-full object-contain">
                </div>
                <div class="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/10 text-primary font-bold text-xs max-w-full">
                  <i data-lucide="file-check" class="text-base text-primary"></i>
                  <span id="form-proof-file-name" class="truncate">-</span>
                </div>
                <button type="button" id="btn-change-proof-file" class="text-xs text-rose-500 font-bold hover:underline">
                  Ganti Bukti
                </button>
              </div>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/kas" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-tx-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="wallet" class="text-base"></i>
              <span class="truncate">Simpan Kas</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export function attachAdminKasFormListeners() {
  initCustomDropdowns(document);

  // Load daftar proker aktif untuk opsi atribusi anggaran
  const prokerSelect = document.getElementById('form-tx-event-id');
  if (prokerSelect) {
    adminAuth.fetchApi('api/index.php?action=admin-events').then(res => {
      const events = res?.events || [];
      const prokers = events.filter(e => e.category_type === 'proker');
      prokers.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        const dateStr = p.date ? ` (${p.date.slice(0, 10)})` : '';
        opt.textContent = `Proker: ${p.title}${dateStr}`;
        prokerSelect.appendChild(opt);
      });
    }).catch(() => {
      showToast('Gagal memuat daftar program kerja, opsi tidak tersedia', 'error');
    });
  }

  const typeInput = document.getElementById('form-tx-type');
  const btnIn = document.getElementById('btn-type-pemasukan');
  const btnOut = document.getElementById('btn-type-pengeluaran');
  const headerTitle = document.getElementById('form-tx-header-title');
  const form = document.getElementById('form-admin-kas-tx');

  // File Upload Elements
  let selectedProofFile = null;
  const dropZone = document.getElementById('form-proof-drop-zone');
  const fileInput = document.getElementById('form-proof-file-input');
  const placeholder = document.getElementById('form-proof-placeholder');
  const fileDisplay = document.getElementById('form-proof-file-display');
  const fileName = document.getElementById('form-proof-file-name');
  const changeBtn = document.getElementById('btn-change-proof-file');
  const imgPreviewWrap = document.getElementById('form-proof-img-preview-wrap');
  const imgPreview = document.getElementById('form-proof-img-preview');

  const handleFile = (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran file bukti maksimal 5MB', 'error');
      return;
    }
    selectedProofFile = file;
    if (fileName) fileName.textContent = file.name;
    if (placeholder) placeholder.classList.add('hidden');
    if (fileDisplay) {
      fileDisplay.classList.remove('hidden');
      fileDisplay.classList.add('flex');
    }

    if (file.type && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        if (imgPreview && imgPreviewWrap) {
          imgPreview.src = e.target.result;
          imgPreviewWrap.classList.remove('hidden');
        }
      };
      reader.readAsDataURL(file);
    } else {
      if (imgPreviewWrap) imgPreviewWrap.classList.add('hidden');
    }
  };

  dropZone?.addEventListener('click', (e) => {
    if (e.target !== changeBtn && !changeBtn?.contains(e.target)) {
      fileInput?.click();
    }
  });

  changeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput?.click();
  });

  fileInput?.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleFile(e.target.files[0]);
  });

  dropZone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('border-primary', 'bg-primary/5');
  });

  dropZone?.addEventListener('dragleave', () => {
    dropZone.classList.remove('border-primary', 'bg-primary/5');
  });

  dropZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('border-primary', 'bg-primary/5');
    if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
  });

  const setType = (type) => {
    typeInput.value = type;
    if (type === 'pengeluaran') {
      btnOut.className = 'py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 bg-rose-600 text-white shadow-xs';
      btnIn.className = 'py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-200';
      if (headerTitle) headerTitle.textContent = 'Catat Kas Keluar (Kredit)';
    } else {
      btnIn.className = 'py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 bg-emerald-600 text-white shadow-xs';
      btnOut.className = 'py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-200';
      if (headerTitle) headerTitle.textContent = 'Catat Kas Masuk (Debit)';
    }
  };

  btnIn?.addEventListener('click', () => setType('pemasukan'));
  btnOut?.addEventListener('click', () => setType('pengeluaran'));

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = typeInput?.value || 'pemasukan';
    const amount = parseRibuan(document.getElementById('form-tx-amount')?.value || 0);
    const category = document.getElementById('form-tx-category')?.value || 'Operasional';
    const description = document.getElementById('form-tx-desc')?.value.trim();
    const date = document.getElementById('form-tx-date')?.value;
    const eventId = Number(document.getElementById('form-tx-event-id')?.value || 0);

    if (!amount || amount <= 0 || !description) {
      showToast('Nominal dan keterangan transaksi wajib diisi', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-tx-bottom');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.classList.add('opacity-70');
    }

    const formData = new FormData();
    formData.append('type', type);
    formData.append('amount', amount);
    formData.append('category', category);
    formData.append('description', description);
    formData.append('transaction_date', date);
    if (eventId > 0) {
      formData.append('event_id', eventId);
    }
    if (selectedProofFile) {
      formData.append('proof_file', selectedProofFile);
    }

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-finances', {
        method: 'POST',
        body: formData
      });

      if (res?.success) {
        showToast('Mutasi kas berhasil disimpan!', 'success');
        router.navigate('/admin/kas');
      } else {
        showToast(res?.message || 'Gagal menyimpan transaksi kas', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.classList.remove('opacity-70');
      }
    }
  });
}
