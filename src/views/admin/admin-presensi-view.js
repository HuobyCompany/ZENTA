/**
 * Ormawa 2.0 - Admin Presensi & Absensi Kegiatan (Dedicated Page)
 * Rute: #/admin/kegiatan/presensi/:id
 * Tata letak responsif, rapi, mobile-first, tanpa persentase & tanpa badge gamifikasi
 */
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { refreshIcons } from '../../core/icons.js';
import { ensureFaceApiScript, loadFaceModels, detectFaceInVideo, findBestMatch, registerActiveStream, unregisterActiveStream } from '../../core/face-engine.js';
import { isNfcSupported, startNfcListener, stopNfcListener, playSuccessChime, playErrorBuzz, triggerHaptic, normalizeRfidTag } from '../../core/nfc-engine.js';
import { store } from '../../core/data-store.js';

let _activeAttendanceEvent = null;
let _attendanceData = null;
let _scannerStream = null;
let _scannerAnimId = null;
let _lastScannedId = null;
let _scanCooldown = false;
let _faceDescriptorCache = [];
let _faceModelsReady = false;
let _adminFacingMode = 'environment'; // 'environment' (belakang) atau 'user' (depan)

const JSQR_URL = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

export function renderAdminPresensiView(org, { id }) {
  _activeAttendanceEvent = id;

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-presensi-root">
      
      <!-- MAIN CONTAINER -->
      <div class="max-w-2xl lg:max-w-5xl mx-auto w-full p-4 lg:p-6 pt-4 flex flex-col gap-3.5 pb-8">
        
        <!-- CARD 1: EVENT TITLE & ACTIONS TOOLBAR -->
        <div class="bg-white rounded-2xl p-4 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
          
          <!-- TOP ROW: BACK BUTTON & STATUS BADGES -->
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <a href="#/admin/kegiatan" class="h-8 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1 transition shadow-2xs" title="Kembali ke Daftar Kegiatan">
                <i data-lucide="chevron-left" class="text-xs"></i>
                <span>Kembali</span>
              </a>
              <span id="presensi-category-badge" class="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-100 flex items-center gap-1">
                <i data-lucide="calendar-days"></i>
                <span id="label-event-category">Kegiatan</span>
              </span>
            </div>

            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center gap-1">
                <span class="size-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Presensi Live
              </span>
              <span id="face-model-badge" class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold">Memuat Model...</span>
            </div>
          </div>

          <!-- EVENT TITLE (FULL WIDTH, PROMINENT, NO SQUISHING) -->
          <div>
            <h2 id="presensi-event-title" class="text-base sm:text-lg font-black text-slate-900 leading-snug break-words">Memuat Kegiatan...</h2>
            <div class="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap" id="presensi-event-meta">
              <!-- Date & Location populated dynamically -->
            </div>
          </div>

          <!-- ACTION BUTTONS: METODE PRESENSI (KAMERA / NFC) & EXPORT -->
          <div class="flex flex-col gap-2.5 pt-2 border-t border-slate-100">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-bold text-slate-600">Pilih Metode Presensi:</span>
              <button type="button" id="btn-export-excel-page"
                class="h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] flex items-center gap-1 active:scale-95 transition shadow-2xs">
                <i data-lucide="file-spreadsheet" class="size-3.5"></i>
                <span>Export Excel</span>
              </button>
            </div>

            <!-- 2 PILIHAN METODE PRESENSI -->
            <div class="grid grid-cols-2 gap-2">
              <!-- METODE 1: KAMERA (DUAL: QR & WAJAH) -->
              <button type="button" id="btn-toggle-camera"
                class="h-11 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition shadow-2xs">
                <i data-lucide="camera" class="text-sm"></i>
                <span id="label-toggle-camera">Kamera</span>
              </button>

              <!-- METODE 2: KARTU AKSES (NFC / RFID) -->
              <button type="button" id="btn-toggle-nfc"
                class="h-11 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition shadow-2xs">
                <i data-lucide="credit-card" class="text-sm text-primary"></i>
                <span id="label-toggle-nfc">Kartu Akses</span>
              </button>
            </div>

            <!-- PEMBERITAHUAN JIKA PERANGKAT TANPA SENSOR NFC -->
            <div id="nfc-unsupported-notice" class="hidden p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800 flex items-center gap-2">
              <i data-lucide="alert-triangle" class="size-4 shrink-0 text-amber-600"></i>
              <span>Perangkat ini tidak mendukung Web NFC. Silakan gunakan Kamera.</span>
            </div>
          </div>
        </div>
        
        <!-- CARD 2: STATS BANNER (BALANCED 2 CARDS, NO PERCENTAGE, NO BADGES) -->
        <div class="grid grid-cols-2 gap-3">
          <div class="p-3.5 rounded-2xl bg-white border border-[#E6E9F2] shadow-2xs flex items-center gap-3">
            <div class="size-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg shrink-0">
              <i data-lucide="user-check"></i>
            </div>
            <div class="min-w-0">
              <span class="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">Total Hadir</span>
              <div class="text-base sm:text-lg font-black text-slate-900 leading-tight mt-0.5">
                <span id="att-present-count">0</span> <span class="text-xs font-semibold text-slate-500">/ <span id="att-total-count">0</span></span>
              </div>
            </div>
          </div>

          <div class="p-3.5 rounded-2xl bg-white border border-[#E6E9F2] shadow-2xs flex items-center gap-3">
            <div class="size-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-lg shrink-0" id="cat-icon-container">
              <i data-lucide="calendar-days" id="cat-icon"></i>
            </div>
            <div class="min-w-0">
              <span class="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">Kategori Acara</span>
              <div class="text-xs sm:text-sm font-black text-slate-900 leading-tight mt-0.5 truncate" id="att-category-label">
                Kegiatan
              </div>
            </div>
          </div>
        </div>

        <!-- CARD 3: SCANNER LIVE BOX (COLLAPSIBLE / TOGGLEABLE) -->
        <div id="presensi-camera-box" class="hidden flex flex-col gap-3 bg-white rounded-2xl p-4 border border-[#E6E9F2] shadow-2xs">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="relative flex h-2.5 w-2.5">
                <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span class="text-xs font-bold text-slate-800">Scanner Kamera Aktif (Dual: QR & Wajah)</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" id="btn-switch-cam-admin"
                class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition"
                title="Ganti Kamera Depan / Belakang">
                <i data-lucide="refresh-cw" class="size-3"></i>
                <span id="admin-cam-label">Belakang</span>
              </button>
              <span id="face-registered-count" class="text-xs font-bold text-primary">0 wajah terdaftar</span>
            </div>
          </div>

          <div class="relative w-full rounded-2xl overflow-hidden bg-slate-950 aspect-[3/4] sm:aspect-[4/3] max-h-[480px]">
            <video id="qr-video" class="w-full h-full object-cover" autoplay playsinline muted></video>
            <canvas id="qr-canvas" class="hidden absolute inset-0 w-full h-full"></canvas>
            
            <!-- Viewfinder overlay gabungan QR & Wajah -->
            <div class="absolute inset-0 flex items-center justify-center pointer-events-none p-4">
              <div class="w-[72%] max-w-[260px] aspect-[3/4] border-2 border-white/40 rounded-3xl relative flex items-center justify-center">
                <div class="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-primary rounded-tl-xl -translate-x-0.5 -translate-y-0.5"></div>
                <div class="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-primary rounded-tr-xl translate-x-0.5 -translate-y-0.5"></div>
                <div class="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-primary rounded-bl-xl -translate-x-0.5 translate-y-0.5"></div>
                <div class="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-primary rounded-br-xl translate-x-0.5 translate-y-0.5"></div>
                <i data-lucide="user" class="text-white/20 text-6xl"></i>
              </div>
            </div>

            <!-- Scan status badge -->
            <div id="qr-scan-status" class="absolute bottom-3 left-0 right-0 flex justify-center px-3">
              <span class="px-4 py-1.5 rounded-full bg-black/75 backdrop-blur-xs text-white text-xs font-bold text-center truncate max-w-full">
                Arahkan QR atau Wajah anggota ke kamera
              </span>
            </div>
          </div>
        </div>

        <!-- CARD 3B: NFC SCANNER LIVE BOX -->
        <div id="presensi-nfc-box" class="hidden flex flex-col gap-3.5 bg-white rounded-2xl p-4 border border-[#E6E9F2] shadow-2xs">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="relative flex h-2.5 w-2.5">
                <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              </span>
              <span class="text-xs font-bold text-slate-800">Scanner Kartu Akses</span>
            </div>
            <span class="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              Siaga
            </span>
          </div>

          <!-- Radar Animasi & Visual Tapping -->
          <div class="relative w-full rounded-2xl overflow-hidden bg-gradient-to-b from-slate-900 to-slate-950 p-6 flex flex-col items-center justify-center text-center gap-3 min-h-[200px]">
            <div class="relative flex items-center justify-center my-1">
              <div class="size-20 rounded-full bg-amber-500/20 animate-ping absolute"></div>
              <div class="size-16 rounded-full bg-amber-500/30 animate-pulse absolute"></div>
              <div class="size-14 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center text-2xl relative shadow-lg">
                <i data-lucide="credit-card" class="w-7 h-7"></i>
              </div>
            </div>

            <div>
              <h3 class="text-white font-extrabold text-sm sm:text-base">Tempelkan Kartu</h3>
              <p class="text-slate-400 text-xs mt-0.5">Dekatkan kartu akses ke bagian belakang HP</p>
            </div>

            <div id="nfc-live-status-pill" class="px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md text-white text-[11px] font-bold border border-white/15 flex items-center gap-1.5">
              <span class="size-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span id="nfc-live-status-text">Menunggu kartu...</span>
            </div>

            <!-- Popover Hasil Scan Terakhir -->
            <div id="nfc-last-scanned-banner" class="hidden w-full max-w-sm p-3 rounded-xl bg-emerald-600/95 backdrop-blur-md text-white text-xs font-bold flex items-center justify-between gap-2 shadow-lg transition">
              <div class="flex items-center gap-2 min-w-0">
                <i data-lucide="check-circle-2" class="size-4 shrink-0 text-emerald-200"></i>
                <div class="truncate text-left">
                  <div id="nfc-scanned-name" class="font-black truncate">Nama Anggota</div>
                  <div id="nfc-scanned-meta" class="text-[10px] text-emerald-100 font-normal truncate">NIM • Jabatan</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded-md bg-white text-emerald-800 text-[10px] font-extrabold uppercase shrink-0">Hadir</span>
            </div>
          </div>

          <!-- Fallback input USB RFID scanner atau manual untuk laptop / admin tester -->
          <div class="pt-2 border-t border-slate-100 flex items-center gap-2">
            <div class="relative flex-1">
              <i data-lucide="keyboard" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
              <input type="text" id="input-manual-rfid-presensi" placeholder="Ketik UID / Scan USB RFID..."
                autocomplete="off"
                class="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 text-xs font-mono font-medium focus:outline-none focus:border-primary transition">
            </div>
            <button type="button" id="btn-submit-manual-rfid"
              class="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center active:scale-95 transition shrink-0">
              Absenkan
            </button>
          </div>
        </div>

        <!-- CARD 4: SEARCH, FILTER & ATTENDEE LIST -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] shadow-2xs overflow-hidden flex flex-col">
          
          <!-- SEARCH & SEGMENTED FILTER (CLEAN STACKED LAYOUT) -->
          <div class="p-3 border-b border-[#E6E9F2] flex flex-col gap-2.5 bg-slate-50/50">
            <!-- FULL WIDTH SEARCH INPUT -->
            <div class="relative w-full">
              <i data-lucide="search" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
              <input type="text" id="input-search-attendee" placeholder="Cari nama, ${escapeHtml(store.getAcademicLabels().student_id_label)}, ${escapeHtml(store.getAcademicLabels().division.toLowerCase())}, atau ${escapeHtml(store.getAcademicLabels().faculty_label.toLowerCase())}..."
                class="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs font-medium bg-white focus:border-primary focus:outline-none transition shadow-2xs">
            </div>

            <!-- FULL WIDTH SEGMENTED FILTER BUTTONS -->
            <div class="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/80 rounded-xl text-xs font-bold text-slate-600">
              <button type="button" class="btn-filter-status py-1.5 rounded-lg text-center transition bg-white text-slate-900 shadow-2xs font-black flex items-center justify-center gap-1" data-filter="all">
                <span>Semua</span>
                <span id="badge-count-all" class="text-[10px] font-semibold text-slate-500"></span>
              </button>
              <button type="button" class="btn-filter-status py-1.5 rounded-lg text-center transition hover:text-slate-900 flex items-center justify-center gap-1" data-filter="hadir">
                <span>Hadir</span>
                <span id="badge-count-hadir" class="text-[10px] font-semibold text-emerald-600"></span>
              </button>
              <button type="button" class="btn-filter-status py-1.5 rounded-lg text-center transition hover:text-slate-900 flex items-center justify-center gap-1" data-filter="alpa">
                <span>Belum</span>
                <span id="badge-count-alpa" class="text-[10px] font-semibold text-rose-500"></span>
              </button>
            </div>
          </div>

          <!-- ATTENDEE CARDS CONTAINER -->
          <div class="p-3 flex flex-col gap-2.5 max-h-[620px] overflow-y-auto" id="attendance-list-container">
            <div class="p-8 text-center text-slate-400">
              <i data-lucide="loader-2" class="animate-spin text-2xl"></i>
              <p class="text-xs mt-2">Memuat daftar peserta presensi...</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  `;
}

export function attachAdminPresensiListeners() {
  let activeFilter = 'all';
  let searchQuery = '';

  // Clean up camera & NFC when leaving route
  window.addEventListener('hashchange', () => {
    stopQRScanner();
    stopNfcMode();
  }, { once: true });

  document.getElementById('btn-back-presensi')?.addEventListener('click', () => {
    stopQRScanner();
    stopNfcMode();
  });

  const cameraBox = document.getElementById('presensi-camera-box');
  const labelCamera = document.getElementById('label-toggle-camera');
  const btnToggleCamera = document.getElementById('btn-toggle-camera');

  const nfcBox = document.getElementById('presensi-nfc-box');
  const btnToggleNfc = document.getElementById('btn-toggle-nfc');
  const labelNfc = document.getElementById('label-toggle-nfc');
  const noticeUnsupported = document.getElementById('nfc-unsupported-notice');
  const hasNfc = isNfcSupported();

  function stopCameraMode() {
    if (cameraBox) cameraBox.classList.add('hidden');
    if (labelCamera) labelCamera.textContent = 'Kamera';
    stopQRScanner();
  }

  function stopNfcMode() {
    stopNfcListener();
    if (nfcBox) nfcBox.classList.add('hidden');
    if (btnToggleNfc && hasNfc) {
      btnToggleNfc.className = 'h-11 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition shadow-2xs';
    }
    if (labelNfc) labelNfc.textContent = 'Kartu Akses';
  }

  async function startNfcAttendanceMode() {
    const statusText = document.getElementById('nfc-live-status-text');
    try {
      if (statusText) statusText.textContent = 'Sensor siap membaca...';
      await startNfcListener({
        onTagRead: (serialNumber) => {
          handleNfcAttendanceTap(serialNumber);
        },
        onError: (err) => {
          console.warn('NFC Attendance Error:', err);
          if (statusText) statusText.textContent = 'Gagal membaca kartu: ' + (err.message || 'Coba lagi');
        }
      });
    } catch (err) {
      console.error('Cannot start NFC:', err);
      showToast('Gagal menyalakan sensor NFC: ' + (err.message || 'Periksa izin NFC'), 'error');
      stopNfcMode();
    }
  }

  async function handleNfcAttendanceTap(tagUid) {
    if (!tagUid) return;
    const normalized = normalizeRfidTag(tagUid);
    if (_scanCooldown || normalized === _lastScannedId) return;

    _scanCooldown = true;
    _lastScannedId = normalized;

    const statusText = document.getElementById('nfc-live-status-text');
    if (statusText) statusText.textContent = `Membaca kartu: ${normalized}...`;

    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-attendance&event_id=${_activeAttendanceEvent}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member_id: normalized,
          status: 'hadir',
          method: 'nfc'
        })
      });

      if (res?.success) {
        playSuccessChime();
        triggerHaptic('success');

        const banner = document.getElementById('nfc-last-scanned-banner');
        const nameEl = document.getElementById('nfc-scanned-name');
        const metaEl = document.getElementById('nfc-scanned-meta');
        if (banner && nameEl && metaEl) {
          nameEl.textContent = res.person_name || 'Anggota Terverifikasi';
          metaEl.textContent = `${res.recorded_role || 'Anggota'} • ${res.recorded_division || '-'}`;
          banner.classList.remove('hidden');
        }

        const roleStr = res.recorded_role ? ` (${res.recorded_role})` : '';
        showToast(`✅ Presensi berhasil: ${res.person_name || normalized}${roleStr}`, 'success');
        await loadAttendanceData(_activeAttendanceEvent, () => {
          const searchInput = document.getElementById('input-search-attendee');
          if (searchInput) searchInput.dispatchEvent(new Event('input'));
        });
      } else {
        playErrorBuzz();
        triggerHaptic('error');
        showToast(res?.message || 'Kartu NFC belum terdaftar pada anggota manapun', 'error');
      }
    } catch (err) {
      playErrorBuzz();
      triggerHaptic('error');
      console.error('NFC attendance API error:', err);
      showToast('Terjadi kesalahan: ' + (err.message || 'Coba lagi'), 'error');
    } finally {
      setTimeout(() => {
        _scanCooldown = false;
        _lastScannedId = null;
        if (statusText) statusText.textContent = 'Sensor siap membaca kartu berikutnya...';
        const banner = document.getElementById('nfc-last-scanned-banner');
        if (banner) banner.classList.add('hidden');
      }, 1800);
    }
  }

  // Cek kapabilitas NFC di perangkat
  if (!hasNfc) {
    if (btnToggleNfc) {
      btnToggleNfc.classList.add('opacity-50', 'bg-slate-100', 'text-slate-400', 'cursor-not-allowed');
      btnToggleNfc.innerHTML = `
        <i data-lucide="credit-card" class="text-sm text-slate-400"></i>
        <span>Kartu Akses (N/A)</span>
      `;
      btnToggleNfc.title = 'Sensor NFC tidak didukung pada browser/perangkat ini';
    }
  }

  // Toggle Kamera Listener
  btnToggleCamera?.addEventListener('click', () => {
    if (cameraBox?.classList.contains('hidden')) {
      stopNfcMode();
      cameraBox.classList.remove('hidden');
      if (labelCamera) labelCamera.textContent = 'Tutup';
      startQRScanner(_activeAttendanceEvent);
    } else {
      stopCameraMode();
    }
  });

  // Toggle NFC Listener
  btnToggleNfc?.addEventListener('click', () => {
    if (!hasNfc) {
      if (noticeUnsupported) noticeUnsupported.classList.toggle('hidden');
      showToast('Perangkat atau browser ini tidak mendukung Web NFC. Silakan gunakan Scan Kamera atau HP Android ber-NFC.', 'warning');
      return;
    }

    if (nfcBox?.classList.contains('hidden')) {
      stopCameraMode();
      nfcBox.classList.remove('hidden');
      btnToggleNfc.className = 'h-11 px-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition shadow-xs';
      if (labelNfc) labelNfc.textContent = 'Tutup';
      startNfcAttendanceMode();
      refreshIcons();
    } else {
      stopNfcMode();
    }
  });

  // Listener input manual / USB reader
  const inputManualRfid = document.getElementById('input-manual-rfid-presensi');
  const btnSubmitManualRfid = document.getElementById('btn-submit-manual-rfid');

  const submitManualRfid = () => {
    const val = inputManualRfid?.value?.trim();
    if (!val) {
      showToast('Masukkan nomor / UID kartu', 'error');
      return;
    }
    handleNfcAttendanceTap(val);
    if (inputManualRfid) inputManualRfid.value = '';
  };

  btnSubmitManualRfid?.addEventListener('click', submitManualRfid);
  inputManualRfid?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitManualRfid();
    }
  });

  // Switch Camera Depan/Belakang
  document.getElementById('btn-switch-cam-admin')?.addEventListener('click', switchAdminCamera);

  // Filter Buttons
  document.querySelectorAll('.btn-filter-status').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-filter-status').forEach(b => {
        b.className = 'btn-filter-status py-1.5 rounded-lg text-center transition hover:text-slate-900 flex items-center justify-center gap-1';
      });
      btn.className = 'btn-filter-status py-1.5 rounded-lg text-center transition bg-white text-slate-900 shadow-2xs font-black flex items-center justify-center gap-1';
      activeFilter = btn.dataset.filter;
      renderFilteredList();
    });
  });

  // Search input
  const searchInput = document.getElementById('input-search-attendee');
  searchInput?.addEventListener('input', () => {
    searchQuery = searchInput.value.toLowerCase().trim();
    renderFilteredList();
  });

  // Export Excel
  document.getElementById('btn-export-excel-page')?.addEventListener('click', async () => {
    if (!_attendanceData?.attendees?.length) {
      showToast('Belum ada data absensi', 'error');
      return;
    }

    const acad = store.getAcademicLabels();
    const eventTitle = document.getElementById('presensi-event-title')?.textContent || 'Kegiatan';
    const isProker = _attendanceData.event?.category_type === 'proker';
    const rows = [
      ['No', 'Nama Anggota', `${acad.student_id_label}/ID`, 'Jabatan / Peran', acad.division, `${acad.faculty_label}/Unit`, 'Status Kehadiran', 'Metode', 'Waktu Scan']
    ];

    _attendanceData.attendees.forEach((a, i) => {
      const methodLabel = a.attendance_method === 'face' ? 'Wajah' : a.attendance_method === 'qr' ? 'QR Code' : a.attendance_method === 'nfc' ? 'NFC / RFID' : a.attendance_method ? 'Manual' : '-';
      rows.push([
        i + 1,
        a.name || '',
        a.nim || a.member_id || '',
        a.display_role || a.recorded_role || (isProker ? 'Peserta' : 'Anggota'),
        a.display_division || a.recorded_division || '-',
        a.faculty || a.unit || '',
        a.attendance_status === 'hadir' ? 'HADIR' : 'TIDAK HADIR',
        methodLabel,
        a.scanned_at || '-'
      ]);
    });

    if (!window.XLSX) {
      try {
        showToast('Menyiapkan pustaka Excel…', 'info');
        await loadScript(XLSX_URL);
      } catch {
        showToast('Gagal memuat pustaka Excel.', 'error');
        return;
      }
    }

    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 }, { wch: 30 }, { wch: 15 }, { wch: 22 }, { wch: 20 }, { wch: 20 }, { wch: 15 }, { wch: 12 }, { wch: 20 }
    ];
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Presensi Anggota');

    const ticketList = _attendanceData.ticket_participants || [];
    if (ticketList.length > 0) {
      const tRows = [
        ['No', 'Kode Tiket', 'Nama Peserta', `${acad.student_id_label}/ID`, 'No. WhatsApp', `${acad.major_label}/Instansi`, 'Status Bayar', 'Metode Bayar', 'Nominal (Rp)', 'Status Kehadiran', 'Waktu Check-In']
      ];
      ticketList.forEach((tp, idx) => {
        tRows.push([
          idx + 1,
          tp.registration_code || '',
          tp.name || '',
          tp.nim || '',
          tp.phone || '',
          tp.faculty || '',
          (tp.payment_status || '').toUpperCase(),
          tp.payment_method || '',
          Number(tp.amount || 0),
          (tp.checked_in_at || tp.attendance_status === 'hadir') ? 'HADIR' : 'BELUM HADIR',
          tp.checked_in_at || tp.scanned_at || '-'
        ]);
      });
      const tws = window.XLSX.utils.aoa_to_sheet(tRows);
      tws['!cols'] = [
        { wch: 5 }, { wch: 20 }, { wch: 28 }, { wch: 15 }, { wch: 16 }, { wch: 20 }, { wch: 18 }, { wch: 15 }, { wch: 14 }, { wch: 14 }, { wch: 20 }
      ];
      window.XLSX.utils.book_append_sheet(wb, tws, 'Peserta Tiket');
    }

    const safeTitle = eventTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    window.XLSX.writeFile(wb, `Presensi_${safeTitle}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('File Excel berhasil diunduh!', 'success');
  });

  function renderFilteredList() {
    if (!_attendanceData?.attendees) return;
    const container = document.getElementById('attendance-list-container');
    if (!container) return;

    const tickets = _attendanceData.ticket_participants || [];
    const isTicketActive = (tp) => tp.payment_status === 'lunas' || (tp.payment_status === 'gratis' && tp.reg_status === 'disetujui');
    const isTicketPresent = (tp) => !!tp.checked_in_at || tp.attendance_status === 'hadir';

    // Peserta tiket yang sekaligus anggota aktif sudah terwakili di daftar anggota — hindari double-count
    const memberIdSet = new Set((_attendanceData.attendees || []).map(a => String(a.member_id)));
    const isMemberTicket = (tp) => tp.member_id && memberIdSet.has(String(tp.member_id));
    const uniqueTickets = tickets.filter(tp => !isMemberTicket(tp));

    // Update filter counts (gabungan anggota + peserta tiket, unik per orang)
    const memberList = _attendanceData.attendees;
    const totalCount = memberList.length + uniqueTickets.length;
    const hadirCount = memberList.filter(a => a.attendance_status === 'hadir').length + uniqueTickets.filter(isTicketPresent).length;
    const alpaCount = totalCount - hadirCount;

    const countAllEl = document.getElementById('badge-count-all');
    const countHadirEl = document.getElementById('badge-count-hadir');
    const countAlpaEl = document.getElementById('badge-count-alpa');
    if (countAllEl) countAllEl.textContent = `(${totalCount})`;
    if (countHadirEl) countHadirEl.textContent = `(${hadirCount})`;
    if (countAlpaEl) countAlpaEl.textContent = `(${alpaCount})`;

    let memberItems = memberList;
    let ticketItems = tickets;
    if (activeFilter === 'hadir') {
      memberItems = memberItems.filter(a => a.attendance_status === 'hadir');
      ticketItems = ticketItems.filter(isTicketPresent);
    } else if (activeFilter === 'alpa') {
      memberItems = memberItems.filter(a => a.attendance_status !== 'hadir');
      ticketItems = ticketItems.filter(tp => !isTicketPresent(tp));
    }

    if (searchQuery) {
      memberItems = memberItems.filter(a =>
        (a.name || '').toLowerCase().includes(searchQuery) ||
        (a.nim || a.member_id || '').toLowerCase().includes(searchQuery) ||
        (a.faculty || a.unit || '').toLowerCase().includes(searchQuery) ||
        (a.display_role || '').toLowerCase().includes(searchQuery) ||
        (a.display_division || '').toLowerCase().includes(searchQuery)
      );
      ticketItems = ticketItems.filter(tp =>
        (tp.name || '').toLowerCase().includes(searchQuery) ||
        (tp.registration_code || '').toLowerCase().includes(searchQuery) ||
        (tp.nim || '').toLowerCase().includes(searchQuery) ||
        (tp.phone || '').toLowerCase().includes(searchQuery) ||
        (tp.faculty || '').toLowerCase().includes(searchQuery)
      );
    }

    if (!memberItems.length && !ticketItems.length) {
      container.innerHTML = `<div class="p-8 text-center text-slate-400 text-xs">Tidak ada data yang cocok.</div>`;
      return;
    }

    const isProker = _attendanceData.event?.category_type === 'proker';
    let html = '';

    if (memberItems.length) {
      html += memberItems.map(a => {
      const isPresent = a.attendance_status === 'hadir';
      const roleText = a.display_role || a.recorded_role || (isProker ? 'Peserta' : 'Anggota');
      const divText = a.display_division || a.recorded_division;
      const hasDiv = divText && divText !== '-';

      return `
        <div class="p-3 rounded-2xl bg-white hover:bg-slate-50/80 border border-slate-200/90 flex items-center justify-between gap-3 transition shadow-2xs">
          <div class="min-w-0 flex-1">
            <!-- NAMA & JABATAN KONTEKSTUAL -->
            <div class="flex items-center gap-1.5 flex-wrap">
              <h4 class="font-black text-slate-900 text-xs sm:text-sm truncate">${escapeHtml(a.name)}</h4>
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                a.committee_role 
                  ? 'bg-purple-50 text-purple-700 border-purple-200' 
                  : (a.display_role && a.display_role !== 'Anggota' && a.display_role !== 'Peserta')
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
              }">
                ${escapeHtml(roleText)}
              </span>
              ${hasDiv ? `
                <span class="text-[10px] text-slate-400 font-semibold">• ${escapeHtml(divText)}</span>
              ` : ''}
            </div>

            <!-- DETAIL AKADEMIK & WAKTU -->
            <div class="text-[11px] text-slate-500 font-mono mt-1 flex items-center gap-1.5 flex-wrap">
              <span>${escapeHtml(a.nim || a.member_number || a.member_id)}</span>
              ${a.faculty ? `<span>•</span> <span class="font-sans text-slate-500">${escapeHtml(a.faculty)}</span>` : ''}
              ${isPresent && a.attendance_method ? `
                <span class="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold font-sans ${
                  a.attendance_method === 'face' ? 'bg-purple-50 text-purple-700 border border-purple-100' :
                  a.attendance_method === 'qr' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                  a.attendance_method === 'nfc' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                  'bg-slate-100 text-slate-700'
                }">
                  <i class="bi ${a.attendance_method === 'face' ? 'bi-person-bounding-box' : a.attendance_method === 'qr' ? 'bi-qr-code' : a.attendance_method === 'nfc' ? 'bi-broadcast' : 'bi-hand-index'} text-[9px]"></i>
                  ${a.attendance_method === 'face' ? 'Wajah' : a.attendance_method === 'qr' ? 'QR' : a.attendance_method === 'nfc' ? 'NFC' : 'Manual'}
                </span>
              ` : ''}
              ${a.scanned_at ? `<span class="text-slate-400 font-sans">• ${escapeHtml(a.scanned_at.slice(11, 19) || a.scanned_at)}</span>` : ''}
            </div>
          </div>

          <!-- ACTION BUTTON -->
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" class="btn-mark-attendance h-8 px-3 rounded-xl text-xs font-bold active:scale-95 transition flex items-center gap-1 ${
              isPresent 
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs' 
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200'
            }"
              data-member-id="${a.member_id}" data-status="${isPresent ? 'alpa' : 'hadir'}">
              <i class="bi ${isPresent ? 'bi-check2-circle' : 'bi-circle'} text-xs"></i>
              <span>${isPresent ? 'Hadir' : 'Absen'}</span>
            </button>
          </div>
        </div>
      `;
    }).join('');
    }

    // Seksi Peserta Tiket / Pendaftar Event
    if (ticketItems.length) {
      const payBadge = (tp) => {
        if (tp.payment_status === 'lunas') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        if (tp.payment_status === 'gratis') return 'bg-teal-50 text-teal-700 border-teal-200';
        if (tp.payment_status === 'menunggu_verifikasi') return 'bg-sky-50 text-sky-700 border-sky-200';
        if (tp.payment_status === 'ditolak') return 'bg-rose-50 text-rose-700 border-rose-200';
        return 'bg-amber-50 text-amber-700 border-amber-200';
      };
      const payLabel = (tp) => (tp.payment_status || 'menunggu').replace(/_/g, ' ').toUpperCase();

      html += `
        <div class="flex items-center gap-2 pt-2 pb-1">
          <i data-lucide="ticket" class="text-slate-400 text-xs"></i>
          <span class="text-[11px] font-black uppercase tracking-wider text-slate-500">Peserta Tiket / Pendaftar (${ticketItems.length})</span>
        </div>
      ` + ticketItems.map(tp => {
        const present = isTicketPresent(tp);
        const active = isTicketActive(tp);
        const methodLabel = tp.attendance_method === 'face' ? 'Wajah' : tp.attendance_method === 'qr' ? 'QR' : tp.attendance_method === 'nfc' ? 'NFC' : tp.attendance_method ? 'Manual' : null;
        const timeStr = tp.checked_in_at || tp.scanned_at || '';

        return `
        <div class="p-3 rounded-2xl bg-white hover:bg-slate-50/80 border border-slate-200/90 flex items-center justify-between gap-3 transition shadow-2xs">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <h4 class="font-black text-slate-900 text-xs sm:text-sm truncate">${escapeHtml(tp.name || '-')}</h4>
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-violet-50 text-violet-700 border border-violet-200">Tiket</span>
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${payBadge(tp)}">${escapeHtml(payLabel(tp))}</span>
            </div>
            <div class="text-[11px] text-slate-500 font-mono mt-1 flex items-center gap-1.5 flex-wrap">
              <span>${escapeHtml(tp.registration_code || '-')}</span>
              ${tp.nim ? `<span>•</span> <span class="font-sans">${escapeHtml(tp.nim)}</span>` : ''}
              ${tp.phone && tp.phone !== '-' ? `<span>•</span> <span class="font-sans">${escapeHtml(tp.phone)}</span>` : ''}
              ${present && methodLabel ? `
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans bg-blue-50 text-blue-700 border border-blue-100">
                  ${methodLabel}
                </span>
              ` : ''}
              ${timeStr ? `<span class="text-slate-400 font-sans">• ${escapeHtml(String(timeStr).slice(0, 19))}</span>` : ''}
            </div>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            ${active ? `
              <button type="button" class="btn-mark-ticket h-8 px-3 rounded-xl text-xs font-bold active:scale-95 transition flex items-center gap-1 ${
                present
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200'
              }"
                data-participant-id="${tp.participant_id}" data-status="${present ? 'alpa' : 'hadir'}">
                <i class="bi ${present ? 'bi-check2-circle' : 'bi-circle'} text-xs"></i>
                <span>${present ? 'Hadir' : 'Absen'}</span>
              </button>
            ` : `
              <span class="text-[10px] font-bold text-slate-400 px-2">Nonaktif</span>
            `}
          </div>
        </div>
        `;
      }).join('');
    }

    container.innerHTML = html;
    refreshIcons(container);

    // Attach check-in toggles (anggota)
    container.querySelectorAll('.btn-mark-attendance').forEach(b => {
      b.addEventListener('click', async () => {
        const mId = b.dataset.memberId;
        const newStatus = b.dataset.status;
        try {
          const r = await adminAuth.fetchApi(`api/index.php?action=admin-event-attendance&event_id=${_activeAttendanceEvent}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ member_id: mId, status: newStatus })
          });
          if (r?.success) {
            showToast(`Status diubah: ${newStatus}`, 'success');
            await loadAttendanceData(_activeAttendanceEvent, renderFilteredList);
          } else {
            showToast(r?.message || 'Gagal mengubah absensi', 'error');
          }
        } catch {
          showToast('Gagal mengubah absensi', 'error');
        }
      });
    });

    // Attach check-in toggles (peserta tiket)
    container.querySelectorAll('.btn-mark-ticket').forEach(b => {
      b.addEventListener('click', async () => {
        const pId = b.dataset.participantId;
        const newStatus = b.dataset.status;
        try {
          const r = await adminAuth.fetchApi(`api/index.php?action=admin-event-attendance&event_id=${_activeAttendanceEvent}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ participant_id: pId, status: newStatus, method: 'manual' })
          });
          if (r?.success) {
            showToast(`Check-in tiket: ${r.participant_name || ''}`, 'success');
            await loadAttendanceData(_activeAttendanceEvent, renderFilteredList);
          } else {
            showToast(r?.message || 'Gagal mengubah absensi tiket', 'error');
          }
        } catch {
          showToast('Gagal mengubah absensi tiket', 'error');
        }
      });
    });
  }

  // Initial load
  loadAttendanceData(_activeAttendanceEvent, renderFilteredList);
}

async function loadAttendanceData(eventId, callback) {
  try {
    const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-attendance&event_id=${eventId}`);
    if (res?.attendees) {
      _attendanceData = res;
      const isProker = res.event?.category_type === 'proker';
      const isInternal = res.event?.category_type === 'internal';

      const titleEl = document.getElementById('presensi-event-title');
      if (titleEl && res.event?.title) titleEl.textContent = res.event.title;

      const metaEl = document.getElementById('presensi-event-meta');
      if (metaEl && res.event) {
        const dateFormatted = res.event.date ? new Date(res.event.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
        const startT = (res.event.start_time || '').slice(0, 5);
        const endT = (res.event.end_time || '').slice(0, 5);
        const timeFormatted = startT ? startT + (endT ? ' - ' + endT : '') : '';
        metaEl.innerHTML = `
          ${dateFormatted ? `<span class="flex items-center gap-1"><i data-lucide="calendar"></i> ${dateFormatted}</span>` : ''}
          ${timeFormatted ? `<span class="flex items-center gap-1"><i data-lucide="clock"></i> ${timeFormatted}</span>` : ''}
          ${res.event.location ? `<span class="flex items-center gap-1"><i data-lucide="map-pin"></i> ${escapeHtml(res.event.location)}</span>` : ''}
        `;
      }

      const catBadge = document.getElementById('presensi-category-badge');
      const catLabel = document.getElementById('label-event-category');
      const attCatLabel = document.getElementById('att-category-label');
      const catIcon = document.getElementById('cat-icon');
      const catIconContainer = document.getElementById('cat-icon-container');

      if (isProker) {
        if (catBadge) {
          catBadge.className = 'text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1';
        }
        if (catLabel) catLabel.textContent = 'Program Kerja (Proker)';
        if (attCatLabel) attCatLabel.textContent = 'Program Kerja';
        if (catIcon) catIcon.setAttribute('class', 'bi bi-diagram-3-fill');
        if (catIconContainer) catIconContainer.className = 'size-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-lg shrink-0';
      } else if (isInternal) {
        if (catBadge) {
          catBadge.className = 'text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1';
        }
        if (catLabel) catLabel.textContent = 'Kegiatan Internal';
        if (attCatLabel) attCatLabel.textContent = 'Kegiatan Internal';
        if (catIcon) catIcon.setAttribute('class', 'bi bi-calendar-event');
        if (catIconContainer) catIconContainer.className = 'size-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center text-lg shrink-0';
      } else {
        if (catBadge) {
          catBadge.className = 'text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 flex items-center gap-1';
        }
        if (catLabel) catLabel.textContent = 'Kegiatan';
        if (attCatLabel) attCatLabel.textContent = 'Kegiatan';
        if (catIcon) catIcon.setAttribute('class', 'bi bi-calendar2-event-fill');
        if (catIconContainer) catIconContainer.className = 'size-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center text-lg shrink-0';
      }

      const presentEl = document.getElementById('att-present-count');
      const totalEl = document.getElementById('att-total-count');

      const st = res.stats || {};
      const presCount = st.combinedPresent ?? ((st.presentCount || 0) + (st.ticketCheckedIn || 0));
      const totCount = st.combinedTotal ?? ((st.totalMembers || 0) + (st.activeTickets || 0));
      if (presentEl) presentEl.textContent = presCount;
      if (totalEl) totalEl.textContent = totCount;

      if (callback) callback();
    }
  } catch (err) {
    console.error('Failed to load attendance:', err);
    const container = document.getElementById('attendance-list-container');
    if (container) {
      // Check if it's an auth error
      if (err.message?.includes('Unauthorized') || err.message?.includes('401')) {
        container.innerHTML = `
          <div class="p-8 text-center text-rose-500">
            <i data-lucide="alert-triangle" class="text-2xl mx-auto mb-2"></i>
            <p class="text-xs font-medium">Sesi Anda telah berakhir</p>
            <p class="text-[10px] text-slate-400 mt-1">Silakan login kembali</p>
            <button type="button" id="btn-relogin" class="mt-3 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold">Login Kembali</button>
          </div>
        `;
        refreshIcons(container);
        document.getElementById('btn-relogin')?.addEventListener('click', () => {
          adminAuth.clearSession();
          router.replace('/masuk/admin');
        });
      } else {
        container.innerHTML = `
          <div class="p-8 text-center text-rose-500">
            <i data-lucide="alert-circle" class="text-2xl mx-auto mb-2"></i>
            <p class="text-xs font-medium">Gagal memuat data absensi</p>
            <p class="text-[10px] text-slate-400 mt-1">${err.message || 'Silakan refresh halaman'}</p>
          </div>
        `;
        refreshIcons(container);
      }
    }
    showToast('Gagal memuat data presensi', 'error');
  }
}

async function loadAdminFaceDescriptors() {
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-face-descriptors');
    _faceDescriptorCache = res?.descriptors || [];
    const countEl = document.getElementById('face-registered-count');
    if (countEl) countEl.textContent = `${_faceDescriptorCache.length} wajah terdaftar`;
  } catch (err) {
    console.error('Failed to load face descriptors:', err);
    _faceDescriptorCache = [];
    const countEl = document.getElementById('face-registered-count');
    if (countEl) countEl.textContent = '0 wajah terdaftar';
  }
}

async function startQRScanner(eventId) {
  const video = document.getElementById('qr-video');
  const canvas = document.getElementById('qr-canvas');
  const statusEl = document.getElementById('qr-scan-status');
  const badgeEl = document.getElementById('face-model-badge');

  if (!video || !canvas) return;

  // Load face descriptors
  loadAdminFaceDescriptors();

  // Load face models
  if (!_faceModelsReady) {
    if (badgeEl) badgeEl.textContent = 'Memuat Deteksi Wajah...';
    try {
      await ensureFaceApiScript();
      await loadFaceModels();
      _faceModelsReady = true;
      if (badgeEl) {
        badgeEl.textContent = 'Deteksi Wajah Siap';
        badgeEl.className = 'px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-bold';
      }
    } catch (err) {
      console.warn('Face models could not be loaded, continuing in QR-only mode:', err);
      if (badgeEl) {
        badgeEl.textContent = 'QR Only';
        badgeEl.className = 'px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-bold';
      }
    }
  }

  // Load jsQR
  if (!window.jsQR) {
    try {
      await loadScript(JSQR_URL);
    } catch {
      showToast('Gagal memuat engine QR Scanner', 'error');
      return;
    }
  }

  const labelCam = document.getElementById('admin-cam-label');
  if (labelCam) {
    labelCam.textContent = _adminFacingMode === 'environment' ? 'Belakang' : 'Depan';
  }
  video.style.transform = _adminFacingMode === 'user' ? 'scaleX(-1)' : 'none';

  try {
    try {
      _scannerStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: _adminFacingMode, width: { ideal: 1280 }, height: { ideal: 960 } }
      });
    } catch {
      _scannerStream = await navigator.mediaDevices.getUserMedia({ video: true });
    }
    registerActiveStream(_scannerStream);
    video.srcObject = _scannerStream;
    await video.play();

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let lastFaceCheckTime = 0;

    const tick = async (currentTime) => {
      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // 1. QR Scan
        if (!_scanCooldown) {
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = window.jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert'
          });

          if (code && code.data) {
            let parsedId = String(code.data).trim();
            let displayLabel = null;
            try {
              if (parsedId.includes('%3A') || parsedId.includes('%3a')) {
                parsedId = decodeURIComponent(parsedId);
              }
              const ticketMatch = parsedId.match(/^ORMAWA2\.0:TICKET:\d+:([^:]+):/i);
              if (ticketMatch) {
                displayLabel = `Tiket ${ticketMatch[1]}`;
              } else {
                const qrMatch = parsedId.match(/^ORMAWA2\.0:ABSEN:([^:]+)/i);
                if (qrMatch) {
                  parsedId = qrMatch[1].trim();
                }
              }
            } catch (e) {}
            handleScanSuccess(parsedId, 'qr', eventId, displayLabel);
          }
        }

        // 2. Face Detection Scan (setiap 600ms)
        if (!_scanCooldown && _faceModelsReady && _faceDescriptorCache.length > 0 && (currentTime - lastFaceCheckTime > 600)) {
          lastFaceCheckTime = currentTime;
          try {
            const detection = await detectFaceInVideo(video);
            if (detection) {
              const match = findBestMatch(detection.descriptor, _faceDescriptorCache, 0.48);
              if (match) {
                const targetMemberId = match.member_id || match.label || match.id || match.member_number;
                if (targetMemberId) {
                  handleScanSuccess(String(targetMemberId), 'face', eventId, match.name);
                }
              }
            }
          } catch (faceErr) {
            // Abaikan kesalahan frame sementara
          }
        }
      }
      _scannerAnimId = requestAnimationFrame(tick);
    };

    _scannerAnimId = requestAnimationFrame(tick);
  } catch (err) {
    showToast('Tidak dapat mengakses kamera: ' + err.message, 'error');
  }
}

function stopQRScanner() {
  if (_scannerAnimId) {
    cancelAnimationFrame(_scannerAnimId);
    _scannerAnimId = null;
  }
  if (_scannerStream) {
    unregisterActiveStream(_scannerStream);
    _scannerStream.getTracks().forEach(t => t.stop());
    _scannerStream = null;
  }
  const video = document.getElementById('qr-video');
  if (video) video.srcObject = null;
}

async function switchAdminCamera() {
  _adminFacingMode = _adminFacingMode === 'environment' ? 'user' : 'environment';
  const labelEl = document.getElementById('admin-cam-label');
  if (labelEl) {
    labelEl.textContent = _adminFacingMode === 'environment' ? 'Belakang' : 'Depan';
  }
  const statusEl = document.getElementById('qr-scan-status');
  if (statusEl) {
    statusEl.innerHTML = `<span class="px-4 py-1.5 rounded-full bg-black/75 backdrop-blur-xs text-white text-xs font-bold text-center">Mengganti kamera...</span>`;
  }
  stopQRScanner();
  await startQRScanner(_activeAttendanceEvent);
  refreshIcons();
}

async function handleScanSuccess(identifier, method, eventId, displayName = null) {
  if (!identifier) return;
  if (_scanCooldown || identifier === _lastScannedId) return;

  _scanCooldown = true;
  _lastScannedId = identifier;

  const shownName = displayName || identifier;
  const statusEl = document.getElementById('qr-scan-status');
  if (statusEl) {
    statusEl.innerHTML = `
      <span class="px-4 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold text-center animate-bounce shadow-md">
        <i data-lucide="check-circle-2" class="mr-1"></i> Terdeteksi: ${escapeHtml(shownName)} (${method === 'face' ? 'Wajah' : 'QR'})
      </span>
    `;
    refreshIcons(statusEl);
  }

  try {
    const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-attendance&event_id=${eventId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        member_id: identifier,
        status: 'hadir',
        method: method
      })
    });

    if (res?.success) {
      playSuccessChime();
      const finalName = res.participant_name || shownName;
      const roleStr = res.recorded_role ? ` (${res.recorded_role})` : '';
      showToast(`✅ ${res.ticket_checkin ? 'Check-in Tiket' : 'Presensi'} berhasil: ${finalName}${roleStr}`, 'success');
      await loadAttendanceData(eventId, () => {
        const searchInput = document.getElementById('input-search-attendee');
        if (searchInput) searchInput.dispatchEvent(new Event('input'));
      });
    } else {
      playErrorBuzz();
      if (statusEl) {
        statusEl.innerHTML = `
          <span class="px-4 py-1.5 rounded-full bg-rose-600 text-white text-xs font-bold text-center shadow-md">
            ❌ ${escapeHtml(res?.message || 'Gagal mencatat presensi')}
          </span>
        `;
      }
      showToast(res?.message || 'Gagal mencatat presensi', 'error');
    }
  } catch (err) {
    console.error('Attendance request error:', err);
    if (err.message?.includes('Unauthorized') || err.message?.includes('401')) {
      showToast('Sesi Anda telah berakhir. Silakan login kembali.', 'error');
      setTimeout(() => {
        adminAuth.clearSession();
        router.replace('/masuk/admin');
      }, 2000);
    } else {
      showToast('Terjadi kesalahan: ' + (err.message || 'silakan coba lagi'), 'error');
    }
  } finally {
    setTimeout(() => {
      _scanCooldown = false;
      _lastScannedId = null;
      if (statusEl) {
        statusEl.innerHTML = `
          <span class="px-4 py-1.5 rounded-full bg-black/75 backdrop-blur-xs text-white text-xs font-bold text-center truncate max-w-full">
            Arahkan QR atau Wajah anggota ke kamera
          </span>
        `;
      }
    }, 2000);
  }
}
