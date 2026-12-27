/**
 * Ormawa 2.0 - Admin Pengaturan Pembayaran & Kas (3-Mode Agnostik)
 * Rute: #/admin/kas/pengaturan
 * Mode: 1. WA Biasa (Manual), 2. WA Business (Otomatis API), 3. Payment Gateway (Multi-Channel)
 */
import { escapeHtml, resolvePhotoUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns, setDropdownValue } from '../../core/dropdown.js';

let _currentMode = 'wa_biasa'; // 'wa_biasa' | 'wa_business' | 'gateway'

export function renderAdminKasPengaturanView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-kas-pengaturan-root">
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-4">

        <!-- TOOLBAR -->
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-black text-slate-900">Metode Pembayaran</h2>
          <a href="#/admin/panduan"
            class="h-9 px-3.5 rounded-xl border border-[#E6E9F2] bg-white text-slate-700 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-2xs">
            <i data-lucide="book-open" class="w-4 h-4 text-primary"></i>
            <span>Panduan</span>
          </a>
        </div>

        <form id="form-admin-treasury-settings" class="flex flex-col gap-5">

          <!-- CARD 1: PILIHAN 1 METODE PEMBAYARAN UTAMA (3-MODE RADIO) -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3.5">
              <div class="flex items-center justify-between">
                <span class="text-xs font-black uppercase tracking-wider text-slate-700">Pilih Metode Aktif *</span>
                <span class="text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full">1 Mode Aktif</span>
              </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <!-- Mode 1: WA Biasa (Manual) -->
              <label class="payment-mode-card relative flex flex-col p-3.5 rounded-xl border-2 cursor-pointer transition select-none ${
                _currentMode === 'wa_biasa' ? 'border-emerald-500 bg-emerald-50/40 text-emerald-950 shadow-xs' : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
              }">
                <input type="radio" name="payment_mode_radio" value="wa_biasa" class="sr-only" ${_currentMode === 'wa_biasa' ? 'checked' : ''}>
                <div class="flex items-center justify-between mb-2">
                  <div class="size-8 rounded-lg ${ _currentMode === 'wa_biasa' ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500' } flex items-center justify-center text-sm">
                    <i data-lucide="message-circle"></i>
                  </div>
                  <i class="bi ${_currentMode === 'wa_biasa' ? 'bi-check-circle-fill text-emerald-600' : 'bi-circle text-slate-300'} text-base"></i>
                </div>
                <span class="text-xs font-black">WhatsApp Biasa</span>
              </label>

              <!-- Mode 2: WA Business (Otomatis API) -->
              <label class="payment-mode-card relative flex flex-col p-3.5 rounded-xl border-2 cursor-pointer transition select-none ${
                _currentMode === 'wa_business' ? 'border-primary bg-primary/5 text-primary-dark shadow-xs' : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
              }">
                <input type="radio" name="payment_mode_radio" value="wa_business" class="sr-only" ${_currentMode === 'wa_business' ? 'checked' : ''}>
                <div class="flex items-center justify-between mb-2">
                  <div class="size-8 rounded-lg ${ _currentMode === 'wa_business' ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500' } flex items-center justify-center text-sm">
                    <i data-lucide="bot"></i>
                  </div>
                  <i class="bi ${_currentMode === 'wa_business' ? 'bi-check-circle-fill text-primary' : 'bi-circle text-slate-300'} text-base"></i>
                </div>
                <span class="text-xs font-black">WA Business API</span>
              </label>

              <!-- Mode 3: Payment Gateway (Online) -->
              <label class="payment-mode-card relative flex flex-col p-3.5 rounded-xl border-2 cursor-pointer transition select-none ${
                _currentMode === 'gateway' ? 'border-blue-600 bg-blue-50/50 text-blue-950 shadow-xs' : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
              }">
                <input type="radio" name="payment_mode_radio" value="gateway" class="sr-only" ${_currentMode === 'gateway' ? 'checked' : ''}>
                <div class="flex items-center justify-between mb-2">
                  <div class="size-8 rounded-lg ${ _currentMode === 'gateway' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500' } flex items-center justify-center text-sm">
                    <i data-lucide="credit-card"></i>
                  </div>
                  <i class="bi ${_currentMode === 'gateway' ? 'bi-check-circle-fill text-blue-600' : 'bi-circle text-slate-300'} text-base"></i>
                </div>
                <span class="text-xs font-black">Payment Gateway</span>
              </label>
            </div>
          </div>

          <!-- CARD 2: KREDENSIAL PAYMENT GATEWAY (TAMPIL JIKA MODE GATEWAY) -->
          <div id="section-gateway-config" class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4 ${_currentMode === 'gateway' ? '' : 'hidden'}">
            <div class="flex items-center gap-3">
              <div class="size-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center text-lg shrink-0">
                <i data-lucide="shield-alert"></i>
              </div>
              <h3 class="text-xs sm:text-sm font-black text-slate-900">Kredensial Payment Gateway</h3>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-[#E6E9F2]">
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Provider Gateway</label>
                ${renderCustomDropdown({
                  id: 'setting-gateway-provider',
                  value: 'midtrans',
                  buttonClass: 'h-11 text-xs',
                  options: [
                    { value: 'doku', label: 'DOKU (Checkout)' },
                    { value: 'midtrans', label: 'Midtrans (Snap)' },
                    { value: 'xendit', label: 'Xendit' },
                    { value: 'tripay', label: 'Tripay' },
                    { value: 'duitku', label: 'Duitku' }
                  ]
                })}
              </div>
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Mode Operasional</label>
                ${renderCustomDropdown({
                  id: 'setting-gateway-mode',
                  value: 'sandbox',
                  buttonClass: 'h-11 text-xs',
                  options: [
                    { value: 'sandbox', label: 'Sandbox' },
                    { value: 'production', label: 'Production' }
                  ]
                })}
              </div>
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Server Key / Secret Key *</label>
              <input type="password" id="setting-gateway-server-key" placeholder="SK-... (DOKU) atau Mid-server-... (Midtrans)"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
              <p class="text-[10px] text-slate-500 mt-1">Untuk <b>DOKU</b>: masukkan <b>Secret Key</b> (<code>SK-...</code>) dari <b>Settings → API Keys</b>. Untuk <b>Midtrans</b>: masukkan <b>Server Key</b> (<code>Mid-server-...</code>).</p>
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Client Key / Client ID</label>
              <input type="text" id="setting-gateway-client-key" placeholder="BRN-... (DOKU Client ID) atau Client Key..."
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
            </div>
          </div>

          <!-- CARD 3: KREDENSIAL WHATSAPP BUSINESS API (TAMPIL JIKA MODE WA BUSINESS) -->
          <div id="section-wa-business-config" class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4 ${_currentMode === 'wa_business' ? '' : 'hidden'}">
            <div class="flex items-center gap-3">
              <div class="size-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-lg shrink-0">
                <i data-lucide="radio"></i>
              </div>
              <h3 class="text-xs sm:text-sm font-black text-slate-900">Kredensial WhatsApp API</h3>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-[#E6E9F2]">
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Provider WA</label>
                ${renderCustomDropdown({
                  id: 'setting-wa-business-provider',
                  value: 'fonnte',
                  buttonClass: 'h-11 text-xs',
                  options: [
                    { value: 'fonnte', label: 'Fonnte' },
                    { value: 'wablas', label: 'Wablas' }
                  ]
                })}
              </div>
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Nomor Pengirim</label>
                <input type="text" id="setting-wa-business-sender" placeholder="08..."
                  class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
              </div>
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">API Token *</label>
              <input type="password" id="setting-wa-business-api-key" placeholder="Token..."
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
            </div>
          </div>

          <!-- CARD 4: REKENING BANK & KONTAK ADMIN (UNTUK MODE WHATSAPP BIASA & WA BUSINESS) -->
          <div id="section-wa-biasa-config" class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4 ${_currentMode !== 'gateway' ? '' : 'hidden'}">
            <div class="flex items-center gap-3">
              <div class="size-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center text-lg shrink-0">
                <i data-lucide="landmark"></i>
              </div>
              <h3 class="text-xs sm:text-sm font-black text-slate-900">Rekening, QRIS & WhatsApp Pengurus</h3>
            </div>

            <div class="flex flex-col gap-3.5 pt-3 border-t border-[#E6E9F2]">
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Nomor WhatsApp Pengurus *</label>
                <input type="tel" id="setting-whatsapp-admin" placeholder="08..."
                  class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Rincian Rekening & E-Wallet</label>
                <textarea id="setting-bank-info" rows="3" placeholder="Contoh: BCA: 123456789 a.n. Bendahara"
                  class="w-full p-3 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition resize-none"></textarea>
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Gambar QRIS Organisasi (Opsional)</label>
                <div class="flex flex-col gap-2">
                  <div class="flex items-center gap-2">
                    <input type="text" id="setting-manual-qris" placeholder="Unggah gambar QRIS atau isi path URL..."
                      class="flex-1 h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
                    <label class="h-11 px-3.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 transition">
                      <i data-lucide="upload-cloud" class="w-4 h-4"></i>
                      <span>Unggah QRIS</span>
                      <input type="file" id="setting-qris-file-input" accept="image/*" class="hidden">
                    </label>
                  </div>
                  <div id="setting-qris-preview-wrap" class="hidden items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <img id="setting-qris-preview-img" src="" alt="Preview QRIS" class="size-16 object-contain rounded-lg bg-white border border-slate-200">
                    <div class="flex-1 min-w-0">
                      <span class="text-xs font-bold text-slate-800 block">QRIS Aktif</span>
                      <span class="text-[10px] text-slate-400">Tampil otomatis di tagihan &amp; toko</span>
                    </div>
                    <button type="button" id="btn-clear-qris" class="text-xs text-rose-600 font-bold hover:underline px-2 py-1">Hapus</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-1">
            <a href="#/admin/kas" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="arrow-left" class="text-base text-slate-400"></i>
              <span>Kembali ke Kas</span>
            </a>
            <button type="submit" id="btn-save-treasury-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="save" class="text-base"></i>
              <span class="truncate">Simpan Konfigurasi</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export function attachAdminKasPengaturanListeners() {
  initCustomDropdowns();
  loadSettings();

  // Upload QRIS image
  const qrisFileInput = document.getElementById('setting-qris-file-input');
  const qrisUrlInput = document.getElementById('setting-manual-qris');
  const qrisWrap = document.getElementById('setting-qris-preview-wrap');
  const qrisImgEl = document.getElementById('setting-qris-preview-img');

  const syncQrisPreview = (url) => {
    if (!qrisWrap || !qrisImgEl) return;
    if (url) {
      qrisImgEl.src = resolvePhotoUrl(url);
      qrisWrap.classList.remove('hidden');
      qrisWrap.classList.add('flex');
    } else {
      qrisImgEl.src = '';
      qrisWrap.classList.add('hidden');
      qrisWrap.classList.remove('flex');
    }
  };

  qrisUrlInput?.addEventListener('input', () => syncQrisPreview(qrisUrlInput.value.trim()));
  document.getElementById('btn-clear-qris')?.addEventListener('click', () => {
    if (qrisUrlInput) qrisUrlInput.value = '';
    if (qrisFileInput) qrisFileInput.value = '';
    syncQrisPreview('');
  });

  qrisFileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran gambar QRIS maksimal 5MB', 'error');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    showToast('Mengunggah gambar QRIS...');
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-upload-qris', {
        method: 'POST',
        body: fd
      });
      if (res?.success && res?.url) {
        if (qrisUrlInput) qrisUrlInput.value = res.url;
        syncQrisPreview(res.url);
        showToast('Gambar QRIS siap! Klik Simpan Konfigurasi untuk menerapkan.', 'success');
      } else {
        showToast(res?.message || 'Gagal mengunggah gambar QRIS', 'error');
      }
    } catch {
      showToast('Gagal mengunggah gambar QRIS', 'error');
    }
  });

  // Handle radio mode change
  document.querySelectorAll('input[name="payment_mode_radio"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      _currentMode = e.target.value;
      updateModeUi();
    });
  });

  const form = document.getElementById('form-admin-treasury-settings');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const selectedRadio = document.querySelector('input[name="payment_mode_radio"]:checked');
    const paymentMode = selectedRadio ? selectedRadio.value : _currentMode;

    const payload = {
      payment_mode: paymentMode,
      payment_gateway_enabled: paymentMode === 'gateway' ? 1 : 0,
      payment_gateway_provider: document.getElementById('setting-gateway-provider')?.value || 'midtrans',
      payment_gateway_mode: document.getElementById('setting-gateway-mode')?.value || 'sandbox',
      payment_gateway_server_key: document.getElementById('setting-gateway-server-key')?.value.trim() || '',
      payment_gateway_client_key: document.getElementById('setting-gateway-client-key')?.value.trim() || '',
      wa_business_provider: document.getElementById('setting-wa-business-provider')?.value || 'fonnte',
      wa_business_api_key: document.getElementById('setting-wa-business-api-key')?.value.trim() || '',
      wa_business_sender: document.getElementById('setting-wa-business-sender')?.value.trim() || '',
      whatsapp_admin: document.getElementById('setting-whatsapp-admin')?.value.trim() || '',
      manual_qris_image: document.getElementById('setting-manual-qris')?.value.trim() || '',
      bank_info: document.getElementById('setting-bank-info')?.value.trim() || ''
    };

    const hasStoredWaKey = document.getElementById('setting-wa-business-api-key')?.dataset?.hasKey === '1';
    const hasStoredGwKey = document.getElementById('setting-gateway-server-key')?.dataset?.hasKey === '1';

    if (paymentMode === 'wa_biasa' && !payload.whatsapp_admin) {
      showToast('Harap isi Nomor WhatsApp Pengurus untuk mode WhatsApp Biasa', 'error');
      return;
    }
    if (paymentMode === 'wa_business' && !payload.wa_business_api_key && !hasStoredWaKey) {
      showToast('Harap isi API Token WhatsApp Business', 'error');
      return;
    }
    if (paymentMode === 'gateway' && !payload.payment_gateway_server_key && !hasStoredGwKey) {
      showToast('Harap isi Server Key Payment Gateway', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-treasury-bottom');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.classList.add('opacity-70');
      saveBtn.innerHTML = `<i data-lucide="loader-2" class="animate-spin"></i> Menyimpan...`;
    }

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-treasury-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res?.success) {
        showToast('Konfigurasi metode pembayaran berhasil disimpan!', 'success');
        router.navigate('/admin/kas-tagihan');
      } else {
        showToast(res?.message || 'Gagal menyimpan konfigurasi', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.classList.remove('opacity-70');
        saveBtn.innerHTML = `<i data-lucide="save" class="text-base"></i> Simpan Konfigurasi`;
      }
    }
  });
}

function updateModeUi() {
  const gwSec = document.getElementById('section-gateway-config');
  const waSec = document.getElementById('section-wa-business-config');
  const waBiasaSec = document.getElementById('section-wa-biasa-config');

  if (gwSec) gwSec.classList.toggle('hidden', _currentMode !== 'gateway');
  if (waSec) waSec.classList.toggle('hidden', _currentMode !== 'wa_business');
  if (waBiasaSec) waBiasaSec.classList.toggle('hidden', _currentMode === 'gateway');

  document.querySelectorAll('.payment-mode-card').forEach(card => {
    const radio = card.querySelector('input[type="radio"]');
    const isAct = radio && radio.value === _currentMode;
    const icon = card.querySelector('.bi-circle, .bi-check-circle-fill');

    if (isAct) {
      if (icon) {
        icon.className = 'bi bi-check-circle-fill text-base ' + (
          _currentMode === 'wa_biasa' ? 'text-emerald-600' :
          _currentMode === 'wa_business' ? 'text-primary' : 'text-blue-600'
        );
      }
      card.className = 'payment-mode-card relative flex flex-col p-3.5 rounded-xl border-2 cursor-pointer transition select-none shadow-xs ' + (
        _currentMode === 'wa_biasa' ? 'border-emerald-500 bg-emerald-50/40 text-emerald-950' :
        _currentMode === 'wa_business' ? 'border-primary bg-primary/5 text-primary-dark' : 'border-blue-600 bg-blue-50/50 text-blue-950'
      );
    } else {
      if (icon) icon.className = 'bi bi-circle text-slate-300 text-base';
      card.className = 'payment-mode-card relative flex flex-col p-3.5 rounded-xl border-2 cursor-pointer transition select-none border-slate-200 hover:border-slate-300 bg-white text-slate-700';
    }
  });
}

async function loadSettings() {
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-billing');
    if (res?.treasury) {
      const t = res.treasury;
      _currentMode = t.payment_mode || (Number(t.payment_gateway_enabled) === 1 ? 'gateway' : 'wa_biasa');

      const radio = document.querySelector(`input[name="payment_mode_radio"][value="${_currentMode}"]`);
      if (radio) radio.checked = true;
      updateModeUi();

      setDropdownValue('setting-gateway-provider', t.payment_gateway_provider || 'midtrans');
      setDropdownValue('setting-gateway-mode', t.payment_gateway_mode || 'sandbox');

      const sKey = document.getElementById('setting-gateway-server-key');
      if (sKey) {
        sKey.value = '';
        sKey.dataset.hasKey = t.has_gateway_server_key ? '1' : '0';
        const defaultServerPlaceholder = (t.payment_gateway_mode || 'sandbox') === 'production'
          ? 'Mid-server-...'
          : 'SB-Mid-server-...';
        sKey.placeholder = t.has_gateway_server_key ? '•••••••• (Tersimpan — kosongkan jika tidak diubah)' : defaultServerPlaceholder;
      }

      const cKey = document.getElementById('setting-gateway-client-key');
      if (cKey) cKey.value = t.payment_gateway_client_key || '';

      setDropdownValue('setting-wa-business-provider', t.wa_business_provider || 'fonnte');

      const waKey = document.getElementById('setting-wa-business-api-key');
      if (waKey) {
        waKey.value = '';
        waKey.dataset.hasKey = t.has_wa_api_key ? '1' : '0';
        waKey.placeholder = t.has_wa_api_key ? '•••••••• (Tersimpan — kosongkan jika tidak diubah)' : 'Masukkan API Token...';
      }

      const waSender = document.getElementById('setting-wa-business-sender');
      if (waSender) waSender.value = t.wa_business_sender || '';

      const wa = document.getElementById('setting-whatsapp-admin');
      if (wa) wa.value = t.whatsapp_admin || '';

      const qrisImg = document.getElementById('setting-manual-qris');
      if (qrisImg) qrisImg.value = t.manual_qris_image || '';
      const qrisWrap = document.getElementById('setting-qris-preview-wrap');
      const qrisImgEl = document.getElementById('setting-qris-preview-img');
      if (t.manual_qris_image && qrisWrap && qrisImgEl) {
        qrisImgEl.src = resolvePhotoUrl(t.manual_qris_image);
        qrisWrap.classList.remove('hidden');
        qrisWrap.classList.add('flex');
      }

      const bInfo = document.getElementById('setting-bank-info');
      if (bInfo) bInfo.value = t.bank_info || '';
    }
  } catch (err) {
    console.error('Failed to load treasury settings:', err);
    showToast('Gagal memuat pengaturan pembayaran organisasi', 'error');
  }
}
