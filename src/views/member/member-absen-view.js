/**
 * Ormawa 2.0 - Member Absen View (#/anggota/absen)
 * QR Presensi Pribadi + Presensi Wajah (Enrollment & Self-Scan)
 */
import { auth } from '../../core/auth-store.js';
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import {
  ensureFaceApiScript,
  loadFaceModels,
  getDescriptorFromVideo,
  detectFaceInVideo,
  findBestMatch,
  descriptorToArray,
  FACE_THRESHOLD,
  registerActiveStream,
  unregisterActiveStream
} from '../../core/face-engine.js';

// State wajah anggota
let _faceEnrolled = false;
let _faceEnrolledAt = null;

// State kamera enrollment & auto-capture
let _enrollStream = null;
let _enrolling = false;
let _enrollAnimId = null;
let _alignedStartTime = null;
let _lastDetectedDescriptor = null;
let _enrollFacingMode = 'user'; // 'user' (depan) atau 'environment' (belakang)
const AUTO_CAPTURE_HOLD_MS = 600; // Tahan posisi pas selama 600ms untuk auto-capture

// State self-scan
let _selfScanStream = null;
let _selfScanAnimId = null;
let _selfFailCount = 0;
let _selfScanFacingMode = 'user'; // 'user' (depan) atau 'environment' (belakang)
const SELF_SCAN_MAX_FAIL = 3;

export function renderMemberAbsenView(org) {
  const member = auth.getMember();
  if (!member) return '';

  const qrData = encodeURIComponent(`ORMAWA2.0:ABSEN:${member.id}:${Date.now()}`);
  const myQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${qrData}&color=1e293b`;

  return `
    <div class="flex flex-col w-full min-w-0 px-5 lg:px-7 pt-4 lg:pt-6 pb-6 gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:max-w-5xl lg:mx-auto" id="member-absen-root">

      <!-- KARTU QR PRESENSI PRIBADI -->
      <div class="w-full bg-white rounded-[24px] border border-[#E6E9F2] p-6 shadow-xs flex flex-col items-center text-center gap-4">
        <div class="w-14 h-14 rounded-2xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center text-2xl">
          <i data-lucide="qr-code"></i>
        </div>
        <div>
          <h2 class="text-[18px] font-extrabold text-slate-900">${escapeHtml(member.name)}</h2>
          <p class="text-[13px] text-slate-500 mt-0.5 font-medium">${escapeHtml(member.id)} · ${escapeHtml(member.jabatan || 'Anggota')}</p>
        </div>

        <!-- KOTAK QR BESAR -->
        <div class="p-3.5 bg-white border-2 border-slate-100 rounded-2xl shadow-xs">
          <img src="${myQrUrl}" alt="QR Presensi Anggota" class="w-52 h-52 rounded-xl object-contain">
        </div>

        <div class="p-3.5 rounded-xl bg-slate-50 border border-[#E6E9F2] text-[12px] text-slate-600 leading-relaxed max-w-xs">
          Tunjukkan kode QR ini kepada panitia kegiatan untuk memverifikasi kehadiran Anda pada presensi acara.
        </div>
      </div>

      <!-- KARTU PRESENSI WAJAH -->
      <div id="face-card-container">
        ${renderFaceCard()}
      </div>

    </div>

    <!-- MODAL ENROLLMENT WAJAH -->
    <div id="modal-face-enroll" class="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[80] hidden flex items-end lg:items-center justify-center lg:p-4">
      <div class="w-full max-w-lg bg-white rounded-t-[28px] lg:rounded-[28px] pb-8 lg:pb-6 pt-5 px-5 shadow-2xl flex flex-col gap-4 max-h-[90dvh]">

        <div class="flex items-center justify-between">
          <h3 class="font-extrabold text-slate-900 text-base">Daftarkan Wajah</h3>
          <button type="button" id="btn-close-enroll"
            class="size-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <i data-lucide="x" class="text-sm"></i>
          </button>
        </div>

        <p class="text-[12px] text-slate-500">Posisikan wajah di dalam bingkai oval. Sistem akan <b>mengambil otomatis</b> saat posisi wajah sudah tepat &amp; stabil.</p>

        <!-- Video Frame -->
        <div class="relative w-full aspect-[3/4] sm:aspect-[4/3] max-h-[460px] bg-slate-900 rounded-2xl overflow-hidden shadow-inner">
          <video id="enroll-video" autoplay playsinline muted class="w-full h-full object-cover" style="transform: scaleX(-1); -webkit-transform: scaleX(-1);"></video>
          
          <!-- Tombol Switch Kamera Depan / Belakang -->
          <button type="button" id="btn-switch-cam-enroll"
            class="absolute top-3 right-3 z-30 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md text-white text-[11px] font-bold flex items-center gap-1.5 hover:bg-black/80 active:scale-95 transition shadow-lg border border-white/20"
            title="Ganti Kamera Depan / Belakang">
            <i data-lucide="refresh-cw" class="size-3.5"></i>
            <span id="enroll-cam-label">Depan</span>
          </button>
          
          <!-- Bingkai panduan wajah dinamis -->
          <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div id="enroll-guide-oval"
              class="w-44 h-56 rounded-full border-[3px] border-white/70 shadow-lg transition-all duration-200 flex items-center justify-center relative">
              <div class="absolute top-0 w-8 h-1 bg-white/70 rounded-full"></div>
              <div class="absolute bottom-0 w-8 h-1 bg-white/70 rounded-full"></div>
              <div class="absolute left-0 h-8 w-1 bg-white/70 rounded-full"></div>
              <div class="absolute right-0 h-8 w-1 bg-white/70 rounded-full"></div>
            </div>
          </div>

          <!-- Efek Shutter Flash saat Auto-Capture -->
          <div id="enroll-flash-overlay" class="absolute inset-0 bg-white opacity-0 pointer-events-none transition-opacity duration-200 z-20"></div>

          <!-- Status overlay -->
          <div id="enroll-status" class="absolute bottom-3 left-0 right-0 flex justify-center px-3 z-10">
            <span class="px-3.5 py-1.5 rounded-full bg-black/65 backdrop-blur-xs text-white text-[12px] font-bold text-center shadow-md transition-all duration-200 flex items-center gap-1.5" id="enroll-status-pill">
              <span class="size-2 rounded-full bg-amber-400 animate-pulse"></span>
              <span>Arahkan wajah ke kamera</span>
            </span>
          </div>
        </div>


      </div>
    </div>

    <!-- MODAL SELF-SCAN WAJAH -->
    <div id="modal-face-selfscan" class="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[80] hidden flex items-end lg:items-center justify-center lg:p-4">
      <div class="w-full max-w-lg bg-white rounded-t-[28px] lg:rounded-[28px] pb-8 lg:pb-6 pt-5 px-5 shadow-2xl flex flex-col gap-4 max-h-[90dvh]">

        <div class="flex items-center justify-between">
          <h3 class="font-extrabold text-slate-900 text-base">Scan Wajah Mandiri</h3>
          <button type="button" id="btn-close-selfscan"
            class="size-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <i data-lucide="x" class="text-sm"></i>
          </button>
        </div>

        <!-- View Kamera -->
        <div id="selfscan-camera-view" class="flex flex-col gap-3">
          <p class="text-[12px] text-slate-500">Hadapkan wajah ke kamera. Sistem akan otomatis mengenali wajah Anda.</p>
          <div class="relative w-full aspect-[3/4] sm:aspect-[4/3] max-h-[460px] bg-slate-900 rounded-2xl overflow-hidden">
            <video id="selfscan-video" autoplay playsinline muted class="w-full h-full object-cover" style="transform: scaleX(-1); -webkit-transform: scaleX(-1);"></video>
            
            <!-- Tombol Switch Kamera Depan / Belakang -->
            <button type="button" id="btn-switch-cam-selfscan"
              class="absolute top-3 right-3 z-30 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md text-white text-[11px] font-bold flex items-center gap-1.5 hover:bg-black/80 active:scale-95 transition shadow-lg border border-white/20"
              title="Ganti Kamera Depan / Belakang">
              <i data-lucide="refresh-cw" class="size-3.5"></i>
              <span id="selfscan-cam-label">Depan</span>
            </button>

            <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div class="w-44 h-56 rounded-full border-[3px] border-white/50"></div>
            </div>
            <div id="selfscan-status" class="absolute bottom-3 left-0 right-0 flex justify-center">
              <span class="px-3 py-1.5 rounded-full bg-black/60 text-white text-[12px] font-bold">Mendeteksi wajah...</span>
            </div>
          </div>
          <div id="selfscan-fail-notice" class="hidden p-3 rounded-xl bg-amber-50 border border-amber-200 text-[12px] text-amber-800 font-medium text-center"></div>
        </div>

        <!-- View QR Fallback (tampil setelah 3x gagal) -->
        <div id="selfscan-qr-fallback" class="hidden flex-col items-center gap-4 text-center py-2">
          <div class="w-12 h-12 rounded-2xl bg-rose-100 text-rose-500 flex items-center justify-center text-2xl">
            <i data-lucide="alert-triangle"></i>
          </div>
          <div>
            <p class="text-[15px] font-extrabold text-slate-900">Wajah Tidak Dikenali</p>
            <p class="text-[13px] text-slate-600 font-semibold mt-1">Silakan tunjukan QR code</p>
            <p class="text-[11px] text-slate-400 mt-0.5">Tunjukkan kode QR di bawah ini ke scanner panitia.</p>
          </div>
          <div class="p-3 bg-white border-2 border-slate-100 rounded-2xl shadow-xs">
            <img id="selfscan-qr-img" src="" alt="QR Presensi" class="w-44 h-44 rounded-xl object-contain">
          </div>
          <button type="button" id="btn-selfscan-retry"
            class="h-10 px-5 rounded-xl border border-[#E6E9F2] text-[13px] font-bold text-slate-600 active:scale-95 transition">
            <i data-lucide="rotate-cw" class="mr-1"></i>Coba Scan Ulang
          </button>
        </div>

      </div>
    </div>

    <!-- MODAL KONFIRMASI HAPUS WAJAH (CUSTOM MODAL, BUKAN BROWSER DIALOG) -->
    <div id="modal-confirm-delete-face" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[90] hidden flex items-center justify-center p-4">
      <div class="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl flex flex-col gap-4">
        <div class="flex items-center gap-3">
          <div class="size-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 text-xl">
            <i data-lucide="trash-2" class="size-5"></i>
          </div>
          <div>
            <h3 class="font-extrabold text-slate-900 text-base">Hapus Data Wajah?</h3>
            <p class="text-[12px] text-slate-500 mt-0.5">Konfirmasi penghapusan</p>
          </div>
        </div>
        
        <p class="text-[13px] text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
          Hapus data wajah Anda? Anda harus mendaftar ulang untuk menggunakan presensi wajah kembali.
        </p>

        <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button type="button" id="btn-cancel-delete-face"
            class="px-4 py-2.5 rounded-xl text-[13px] font-bold text-slate-600 hover:bg-slate-100 transition active:scale-95">
            Batal
          </button>
          <button type="button" id="btn-do-delete-face"
            class="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-bold active:scale-95 transition shadow-xs flex items-center gap-1.5">
            <i data-lucide="trash-2" class="size-4"></i>
            <span>Hapus Wajah</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderFaceCard() {
  if (_faceEnrolled) {
    const dateStr = _faceEnrolledAt
      ? new Date(_faceEnrolledAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
      : '';
    return `
      <div class="w-full bg-white rounded-[20px] p-4 border border-[#E6E9F2] flex flex-col gap-3">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-lg">
            <i data-lucide="user-check"></i>
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-[13px] font-bold text-slate-800">Presensi Wajah</div>
            <div class="text-[11px] text-emerald-600 font-semibold">✓ Terdaftar${dateStr ? ` · ${dateStr}` : ''}</div>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold shrink-0">Aktif</span>
        </div>
        <div class="flex gap-2">
          <button type="button" id="btn-open-selfscan"
            class="flex-1 min-h-[44px] rounded-xl bg-primary text-primary-contrast font-bold text-[12px] flex items-center justify-center gap-1.5 active:scale-95 transition shadow-xs">
            <i data-lucide="camera" class="text-sm"></i>
            <span>Scan Wajah Mandiri</span>
          </button>
          <button type="button" id="btn-delete-face"
            class="min-h-[44px] px-4 rounded-xl border border-[#E6E9F2] bg-white text-slate-500 font-bold text-[12px] flex items-center justify-center gap-1.5 active:scale-95 transition">
            <i data-lucide="trash-2" class="text-sm"></i>
            <span>Hapus</span>
          </button>
        </div>
      </div>
    `;
  }

  return `
    <div class="w-full bg-white rounded-[20px] p-4 border border-[#E6E9F2] flex items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center text-lg">
          <i data-lucide="user-check"></i>
        </div>
        <div>
          <div class="text-[13px] font-bold text-slate-700">Presensi Wajah</div>
          <div class="text-[11px] text-slate-400">Belum didaftarkan</div>
        </div>
      </div>
      <button type="button" id="btn-open-enroll"
        class="min-h-[44px] px-3.5 rounded-xl bg-primary text-primary-contrast font-bold text-[12px] flex items-center gap-1.5 active:scale-95 transition shadow-xs shrink-0">
        <i data-lucide="camera" class="text-sm"></i>
        <span>Daftar</span>
      </button>
    </div>
  `;
}

function updateFaceCard() {
  const container = document.getElementById('face-card-container');
  if (container) container.innerHTML = renderFaceCard();
  bindFaceCardButtons();
  if (window.lucide) window.lucide.createIcons();
}

async function fetchFaceStatus() {
  try {
    const res = await fetch('api/index.php?action=member-face-status', {
      headers: { Authorization: `Bearer ${auth.getToken()}`, 'X-Auth-Token': auth.getToken() }
    });
    const data = await res.json();
    _faceEnrolled = !!data.enrolled;
    _faceEnrolledAt = data.enrolled_at || null;
  } catch {
    _faceEnrolled = false;
  }
}

// ---------------------------------------------------------------
// ENROLLMENT (DENGAN AUTO-CAPTURE REAL-TIME SAAT SANGAT PAS)
// ---------------------------------------------------------------

async function startEnrollCameraStream() {
  const video = document.getElementById('enroll-video');
  const labelEl = document.getElementById('enroll-cam-label');
  if (!video) return;

  if (labelEl) {
    labelEl.textContent = _enrollFacingMode === 'user' ? 'Depan' : 'Belakang';
  }

  video.style.transform = _enrollFacingMode === 'user' ? 'scaleX(-1)' : 'none';
  video.style.webkitTransform = _enrollFacingMode === 'user' ? 'scaleX(-1)' : 'none';

  if (_enrollStream) {
    unregisterActiveStream(_enrollStream);
    _enrollStream.getTracks().forEach(t => t.stop());
    _enrollStream = null;
  }

  try {
    _enrollStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: _enrollFacingMode, width: { ideal: 640 }, height: { ideal: 480 } }
    });
  } catch {
    _enrollStream = await navigator.mediaDevices.getUserMedia({ video: true });
  }

  registerActiveStream(_enrollStream);
  video.srcObject = _enrollStream;
  await video.play();
}

async function switchEnrollCamera() {
  _enrollFacingMode = _enrollFacingMode === 'user' ? 'environment' : 'user';
  const statusEl = document.getElementById('enroll-status');
  if (statusEl) {
    statusEl.innerHTML = `<span class="px-3.5 py-1.5 rounded-full bg-black/65 backdrop-blur-xs text-white text-[12px] font-bold flex items-center gap-1.5"><span class="size-2 rounded-full bg-amber-400 animate-pulse"></span><span>Mengganti kamera...</span></span>`;
  }
  try {
    await startEnrollCameraStream();
    if (window.lucide) window.lucide.createIcons();
    if (!_faceEnrolled) startEnrollAutoDetectLoop();
  } catch (err) {
    showToast('Gagal mengganti kamera: ' + err.message, 'error');
    _enrollFacingMode = _enrollFacingMode === 'user' ? 'environment' : 'user';
  }
}

async function openEnrollModal() {
  const modal = document.getElementById('modal-face-enroll');
  const video = document.getElementById('enroll-video');
  const statusEl = document.getElementById('enroll-status');
  if (!modal || !video) return;

  modal.classList.remove('hidden');
  _enrolling = false;
  _alignedStartTime = null;
  _lastDetectedDescriptor = null;

  if (statusEl) {
    statusEl.innerHTML = `<span class="px-3.5 py-1.5 rounded-full bg-black/65 backdrop-blur-xs text-white text-[12px] font-bold flex items-center gap-1.5"><span class="size-2 rounded-full bg-amber-400 animate-pulse"></span><span>Menyiapkan kamera & deteksi wajah...</span></span>`;
  }

  try {
    await startEnrollCameraStream();

    // Pastikan library & model AI sudah siap sebelum loop berjalan
    await ensureFaceApiScript();
    await loadFaceModels();

    startEnrollAutoDetectLoop();
    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    showToast('Tidak dapat mengakses kamera: ' + err.message, 'error');
    closeEnrollModal();
  }
}

function closeEnrollModal() {
  const modal = document.getElementById('modal-face-enroll');
  modal?.classList.add('hidden');
  if (_enrollAnimId) {
    cancelAnimationFrame(_enrollAnimId);
    _enrollAnimId = null;
  }
  if (_enrollStream) {
    unregisterActiveStream(_enrollStream);
    _enrollStream.getTracks().forEach(t => t.stop());
    _enrollStream = null;
  }
  _enrolling = false;
  _alignedStartTime = null;
  _lastDetectedDescriptor = null;
}

function startEnrollAutoDetectLoop() {
  const video = document.getElementById('enroll-video');
  const guideOval = document.getElementById('enroll-guide-oval');
  const statusEl = document.getElementById('enroll-status');
  const flashEl = document.getElementById('enroll-flash-overlay');

  if (!video) return;

  let lastDetectionTime = 0;
  _alignedStartTime = null;
  _lastDetectedDescriptor = null;

  const setStatus = (msg, pillClass = 'bg-black/65 text-white', dotClass = 'bg-amber-400') => {
    if (!statusEl) return;
    statusEl.innerHTML = `
      <span class="px-3.5 py-1.5 rounded-full ${pillClass} backdrop-blur-xs text-[12px] font-bold text-center shadow-md transition-all duration-200 flex items-center gap-1.5">
        <span class="size-2 rounded-full ${dotClass} ${dotClass.includes('emerald') ? 'animate-ping' : 'animate-pulse'}"></span>
        <span>${msg}</span>
      </span>
    `;
  };

  const updateGuide = (state) => {
    if (!guideOval) return;
    if (state === 'perfect') {
      guideOval.className = 'w-44 h-56 rounded-full border-[3.5px] border-emerald-400 shadow-[0_0_25px_rgba(52,211,153,0.8)] scale-102 transition-all duration-200 flex items-center justify-center relative';
    } else if (state === 'warning') {
      guideOval.className = 'w-44 h-56 rounded-full border-[3px] border-amber-400/90 shadow-[0_0_15px_rgba(251,191,36,0.5)] transition-all duration-200 flex items-center justify-center relative';
    } else {
      guideOval.className = 'w-44 h-56 rounded-full border-[3px] border-white/70 shadow-lg transition-all duration-200 flex items-center justify-center relative';
    }
  };

  const loop = async () => {
    if (!_enrollStream || _enrolling || !video || video.readyState < video.HAVE_ENOUGH_DATA) {
      if (_enrollStream && !_enrolling) {
        _enrollAnimId = requestAnimationFrame(loop);
      }
      return;
    }

    const now = performance.now();
    // Jalankan deteksi berkala setiap ~110ms agar responsif dan tidak membebani CPU
    if (now - lastDetectionTime < 110) {
      _enrollAnimId = requestAnimationFrame(loop);
      return;
    }
    lastDetectionTime = now;

    try {
      const result = await detectFaceInVideo(video);

      if (!result || !result.detection) {
        _alignedStartTime = null;
        _lastDetectedDescriptor = null;
        updateGuide('default');
        setStatus('Arahkan wajah ke dalam bingkai oval', 'bg-black/65 text-white', 'bg-slate-300');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }

      _lastDetectedDescriptor = result.descriptor;

      const box = result.detection.box;
      const score = result.detection.score;
      const landmarks = result.landmarks;
      const vW = video.videoWidth || 640;
      const vH = video.videoHeight || 480;

      // 1. Validasi Kejelasan / Skor Deteksi
      if (score < 0.65) {
        _alignedStartTime = null;
        updateGuide('warning');
        setStatus('Wajah kurang jelas, pastikan pencahayaan cukup', 'bg-amber-600/90 text-white', 'bg-amber-200');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }

      // 2. Validasi Jarak Wajah ke Kamera (Face Size Ratio)
      const hRatio = box.height / vH;
      if (hRatio < 0.20) {
        _alignedStartTime = null;
        updateGuide('warning');
        setStatus('Dekatkan wajah Anda ke kamera', 'bg-amber-600/90 text-white', 'bg-amber-200');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }
      if (hRatio > 0.85) {
        _alignedStartTime = null;
        updateGuide('warning');
        setStatus('Mundur sedikit dari kamera', 'bg-amber-600/90 text-white', 'bg-amber-200');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }

      // 3. Validasi Posisi Tengah Bingkai (Centering)
      const cx = (box.x + box.width / 2) / vW;
      const cy = (box.y + box.height / 2) / vH;
      if (cx < 0.35) {
        _alignedStartTime = null;
        updateGuide('warning');
        setStatus('Geser posisi sedikit ke kanan', 'bg-amber-600/90 text-white', 'bg-amber-200');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }
      if (cx > 0.65) {
        _alignedStartTime = null;
        updateGuide('warning');
        setStatus('Geser posisi sedikit ke kiri', 'bg-amber-600/90 text-white', 'bg-amber-200');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }
      if (cy < 0.28) {
        _alignedStartTime = null;
        updateGuide('warning');
        setStatus('Turunkan sedikit posisi wajah', 'bg-amber-600/90 text-white', 'bg-amber-200');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }
      if (cy > 0.68) {
        _alignedStartTime = null;
        updateGuide('warning');
        setStatus('Naikkan sedikit posisi wajah', 'bg-amber-600/90 text-white', 'bg-amber-200');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }

      // 4. Validasi Orientasi Kepala Lurus (Roll & Yaw Symmetry)
      const pts = landmarks?.positions;
      if (pts && pts.length >= 68) {
        let lx = 0, ly = 0, rx = 0, ry = 0;
        for (let i = 36; i <= 41; i++) { lx += pts[i].x; ly += pts[i].y; }
        for (let i = 42; i <= 47; i++) { rx += pts[i].x; ry += pts[i].y; }
        lx /= 6; ly /= 6; rx /= 6; ry /= 6;

        const nx = pts[30].x;
        const ny = pts[30].y;

        // Roll (Kemiringan kepala)
        const angleDeg = Math.atan2(ry - ly, rx - lx) * (180 / Math.PI);
        if (Math.abs(angleDeg) > 12) {
          _alignedStartTime = null;
          updateGuide('warning');
          setStatus('Tegakkan posisi kepala Anda', 'bg-amber-600/90 text-white', 'bg-amber-200');
          _enrollAnimId = requestAnimationFrame(loop);
          return;
        }

        // Yaw (Menoleh kiri / kanan)
        const distL = Math.hypot(nx - lx, ny - ly);
        const distR = Math.hypot(rx - nx, ry - ny);
        const yawDiff = Math.abs(distL - distR) / (distL + distR + 0.001);
        if (yawDiff > 0.24) {
          _alignedStartTime = null;
          updateGuide('warning');
          setStatus('Hadapkan wajah lurus ke depan', 'bg-amber-600/90 text-white', 'bg-amber-200');
          _enrollAnimId = requestAnimationFrame(loop);
          return;
        }
      }

      // ═════════════════════════════════════════════════════
      // SELURUH KRITERIA TERPENUHI: "SANGAT AMAT SESUAI"
      // ═════════════════════════════════════════════════════
      updateGuide('perfect');

      const currentTime = Date.now();
      if (!_alignedStartTime) {
        _alignedStartTime = currentTime;
      }

      const elapsed = currentTime - _alignedStartTime;
      const remainingMs = Math.max(0, AUTO_CAPTURE_HOLD_MS - elapsed);
      const remainingSec = (remainingMs / 1000).toFixed(1);

      if (elapsed < AUTO_CAPTURE_HOLD_MS) {
        setStatus(`✨ Wajah Sangat Pas! Tahan ${remainingSec}s...`, 'bg-emerald-600/95 text-white', 'bg-emerald-300');
        _enrollAnimId = requestAnimationFrame(loop);
        return;
      }

      // ═════════════════════════════════════════════════════
      // AUTO-CAPTURE DI-TRIGGER SECARA OTOMATIS!
      // ═════════════════════════════════════════════════════
      _enrolling = true;
      setStatus('📸 Wajah Sesuai! Mengambil foto...', 'bg-emerald-700 text-white', 'bg-white');
      
      // Efek Shutter Flash Kamera
      if (flashEl) {
        flashEl.style.opacity = '0.85';
        setTimeout(() => { flashEl.style.opacity = '0'; }, 200);
      }

      await saveFaceDescriptor(result.descriptor);

    } catch (err) {
      console.warn('Face enroll detect loop error:', err);
      _enrollAnimId = requestAnimationFrame(loop);
    }
  };

  _enrollAnimId = requestAnimationFrame(loop);
}

async function saveFaceDescriptor(descriptor) {
  const statusEl = document.getElementById('enroll-status');

  const setStatus = (msg, color = 'bg-black/60') => {
    if (statusEl) statusEl.innerHTML = `<span class="px-3.5 py-1.5 rounded-full ${color} text-white text-[12px] font-bold shadow-md">${msg}</span>`;
  };

  setStatus('Menyimpan data wajah...', 'bg-primary/90');

  try {
    const res = await fetch('api/index.php?action=member-enroll-face', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.getToken()}`,
        'X-Auth-Token': auth.getToken()
      },
      body: JSON.stringify({ descriptor: descriptorToArray(descriptor) })
    });
    const data = await res.json();

    if (data?.success) {
      setStatus('✅ Wajah berhasil didaftarkan!', 'bg-emerald-600/90');
      showToast('Wajah berhasil didaftarkan!', 'success');
      _faceEnrolled = true;
      _faceEnrolledAt = new Date().toISOString();
      setTimeout(() => {
        closeEnrollModal();
        updateFaceCard();
      }, 1200);
    } else {
      setStatus('❌ ' + (data?.message || 'Gagal menyimpan'), 'bg-rose-600/90');
      _enrolling = false;
      setTimeout(() => {
        if (_enrollStream && !_faceEnrolled) startEnrollAutoDetectLoop();
      }, 1500);
    }
  } catch (err) {
    setStatus('❌ Error: ' + err.message, 'bg-rose-600/90');
    _enrolling = false;
    setTimeout(() => {
      if (_enrollStream && !_faceEnrolled) startEnrollAutoDetectLoop();
    }, 1500);
  }
}

function openDeleteFaceModal() {
  const modal = document.getElementById('modal-confirm-delete-face');
  modal?.classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

function closeDeleteFaceModal() {
  const modal = document.getElementById('modal-confirm-delete-face');
  modal?.classList.add('hidden');
}

async function doDeleteFace() {
  closeDeleteFaceModal();
  try {
    const data = await auth.fetchApi('api/index.php?action=member-enroll-face', {
      method: 'DELETE'
    });
    if (data?.success) {
      showToast('Data wajah berhasil dihapus', 'success');
      _faceEnrolled = false;
      _faceEnrolledAt = null;
      updateFaceCard();
    } else {
      showToast(data?.message || 'Gagal menghapus', 'error');
    }
  } catch {
    showToast('Koneksi server gagal', 'error');
  }
}

// ---------------------------------------------------------------
// SELF-SCAN (Anggota scan wajah sendiri — memerlukan sesi presensi aktif)
// ---------------------------------------------------------------

async function startSelfScanCameraStream() {
  const video = document.getElementById('selfscan-video');
  const labelEl = document.getElementById('selfscan-cam-label');
  if (!video) return;

  if (labelEl) {
    labelEl.textContent = _selfScanFacingMode === 'user' ? 'Depan' : 'Belakang';
  }

  video.style.transform = _selfScanFacingMode === 'user' ? 'scaleX(-1)' : 'none';
  video.style.webkitTransform = _selfScanFacingMode === 'user' ? 'scaleX(-1)' : 'none';

  if (_selfScanStream) {
    unregisterActiveStream(_selfScanStream);
    _selfScanStream.getTracks().forEach(t => t.stop());
    _selfScanStream = null;
  }

  try {
    _selfScanStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: _selfScanFacingMode, width: { ideal: 640 }, height: { ideal: 480 } }
    });
  } catch {
    _selfScanStream = await navigator.mediaDevices.getUserMedia({ video: true });
  }

  registerActiveStream(_selfScanStream);
  video.srcObject = _selfScanStream;
  await video.play();
}

async function switchSelfScanCamera() {
  _selfScanFacingMode = _selfScanFacingMode === 'user' ? 'environment' : 'user';
  const statusEl = document.getElementById('selfscan-status');
  if (statusEl) {
    statusEl.innerHTML = `<span class="px-3 py-1.5 rounded-full bg-black/60 text-white text-[12px] font-bold">Mengganti kamera...</span>`;
  }
  try {
    await startSelfScanCameraStream();
    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    showToast('Gagal mengganti kamera: ' + err.message, 'error');
    _selfScanFacingMode = _selfScanFacingMode === 'user' ? 'environment' : 'user';
  }
}

async function openSelfScanModal() {
  const modal = document.getElementById('modal-face-selfscan');
  const video = document.getElementById('selfscan-video');
  if (!modal || !video) return;

  _selfFailCount = 0;
  showSelfScanCamera();
  modal.classList.remove('hidden');

  try {
    await startSelfScanCameraStream();

    await ensureFaceApiScript();
    await loadFaceModels();

    startSelfScanLoop();
    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    showToast('Tidak dapat mengakses kamera: ' + err.message);
    closeSelfScanModal();
  }
}

function closeSelfScanModal() {
  const modal = document.getElementById('modal-face-selfscan');
  modal?.classList.add('hidden');
  stopSelfScan();
}

function stopSelfScan() {
  if (_selfScanAnimId) { cancelAnimationFrame(_selfScanAnimId); _selfScanAnimId = null; }
  if (_selfScanStream) {
    unregisterActiveStream(_selfScanStream);
    _selfScanStream.getTracks().forEach(t => t.stop());
    _selfScanStream = null;
  }
}

function showSelfScanCamera() {
  document.getElementById('selfscan-camera-view')?.classList.remove('hidden');
  document.getElementById('selfscan-qr-fallback')?.classList.add('hidden');
  document.getElementById('selfscan-qr-fallback')?.classList.remove('flex');
}

function showSelfScanFallback() {
  stopSelfScan();
  document.getElementById('selfscan-camera-view')?.classList.add('hidden');
  const fallback = document.getElementById('selfscan-qr-fallback');
  if (fallback) {
    fallback.classList.remove('hidden');
    fallback.classList.add('flex');
  }
  // Tampilkan QR code anggota
  const member = auth.getMember();
  if (member) {
    const qrData = encodeURIComponent(`ORMAWA2.0:ABSEN:${member.id}:${Date.now()}`);
    const qrImg = document.getElementById('selfscan-qr-img');
    if (qrImg) qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${qrData}&color=1e293b`;
  }
}

let _scanCooldown = false;

async function startSelfScanLoop() {
  const video = document.getElementById('selfscan-video');
  const statusEl = document.getElementById('selfscan-status');
  const failNotice = document.getElementById('selfscan-fail-notice');

  const setStatus = (msg, color = 'bg-black/60') => {
    if (statusEl) statusEl.innerHTML = `<span class="px-3 py-1.5 rounded-full ${color} text-white text-[12px] font-bold">${msg}</span>`;
  };

  const member = auth.getMember();
  let cachedDescriptor = null;

  // Muat descriptor anggota 1x di awal sebelum masuk loop deteksi
  try {
    setStatus('Menyiapkan data wajah...', 'bg-primary/90');
    const myRes = await fetch('api/index.php?action=member-my-descriptor', {
      headers: { Authorization: `Bearer ${auth.getToken()}`, 'X-Auth-Token': auth.getToken() }
    });
    const myData = await myRes.json();
    if (myData?.descriptor && Array.isArray(myData.descriptor) && myData.descriptor.length === 128) {
      cachedDescriptor = myData.descriptor;
    }
  } catch (e) {
    console.error('Failed to load member descriptor:', e);
  }

  if (!cachedDescriptor) {
    setStatus('❌ Data wajah belum terdaftar', 'bg-rose-600/90');
    if (failNotice) {
      failNotice.classList.remove('hidden');
      failNotice.textContent = 'Data wajah Anda belum terdaftar di sistem. Silakan daftarkan wajah terlebih dahulu.';
    }
    setTimeout(() => {
      showSelfScanFallback();
    }, 2000);
    return;
  }

  setStatus('Posisikan wajah Anda...');
  let lastCheckTime = 0;

  const loop = async () => {
    if (!_selfScanStream || !video || video.readyState < video.HAVE_ENOUGH_DATA) {
      _selfScanAnimId = requestAnimationFrame(loop);
      return;
    }
    if (_scanCooldown) {
      _selfScanAnimId = requestAnimationFrame(loop);
      return;
    }

    const now = performance.now();
    if (now - lastCheckTime < 350) {
      _selfScanAnimId = requestAnimationFrame(loop);
      return;
    }
    lastCheckTime = now;

    try {
      const result = await detectFaceInVideo(video);

      if (!result) {
        setStatus('Mendeteksi wajah...');
        _selfScanAnimId = requestAnimationFrame(loop);
        return;
      }

      // Wajah terdeteksi — cek cocok dengan descriptor sendiri
      setStatus('Memverifikasi...', 'bg-primary/90');
      _scanCooldown = true;

      const match = findBestMatch(result.descriptor, [
        { member_id: member?.id, descriptor: cachedDescriptor }
      ]);

      if (match) {
        setStatus('✅ Wajah dikenali!', 'bg-emerald-600/90');

        // Catat presensi mandiri anggota ke kegiatan yang sedang berlangsung
        try {
          const attRes = await fetch('api/index.php?action=member-self-attend', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${auth.getToken()}`,
              'X-Auth-Token': auth.getToken()
            },
            body: JSON.stringify({
              method: 'face',
              member_id: String(member?.id)
            })
          });
          const attData = await attRes.json();
          if (attRes.ok && !attData.error) {
            if (attData?.marked) {
              showToast(`✅ Presensi berhasil tercatat: ${attData.event_title} (${attData.recorded_role || 'Hadir'})`, 'success');
            } else {
              showToast(attData.message || '✅ Wajah diverifikasi! Tunjukkan QR ke panitia jika diperlukan.', 'success');
            }
          } else {
            console.error('Self-attend API error:', attData);
            showToast(attData.message || 'Gagal mencatat presensi', 'error');
          }
        } catch (err) {
          console.error('Self-attend error:', err);
          showToast('Terjadi kesalahan saat mencatat presensi: ' + (err.message || 'silakan coba lagi'), 'error');
        }

        setTimeout(() => {
          _scanCooldown = false;
          closeSelfScanModal();
        }, 1800);
        return;
      }

      // Gagal match
      _selfFailCount++;
      if (failNotice) {
        failNotice.classList.remove('hidden');
        failNotice.textContent = `Wajah tidak cocok (percobaan ${_selfFailCount}/${SELF_SCAN_MAX_FAIL}). Pastikan pencahayaan cukup.`;
      }

      if (_selfFailCount >= SELF_SCAN_MAX_FAIL) {
        showSelfScanFallback();
        return;
      }

      setStatus('Coba lagi...', 'bg-amber-600/90');
      setTimeout(() => { _scanCooldown = false; }, 2000);
      _selfScanAnimId = requestAnimationFrame(loop);

    } catch {
      setStatus('Error, mencoba ulang...');
      setTimeout(() => { _scanCooldown = false; }, 2000);
      _selfScanAnimId = requestAnimationFrame(loop);
    }
  };

  _selfScanAnimId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------
// LISTENERS
// ---------------------------------------------------------------

function bindFaceCardButtons() {
  document.getElementById('btn-open-enroll')?.addEventListener('click', openEnrollModal);
  document.getElementById('btn-delete-face')?.addEventListener('click', openDeleteFaceModal);
  document.getElementById('btn-open-selfscan')?.addEventListener('click', openSelfScanModal);
}

export async function attachMemberAbsenListeners() {
  // Fetch status wajah anggota dari API
  await fetchFaceStatus();
  updateFaceCard();

  // Modal konfirmasi hapus wajah
  document.getElementById('btn-cancel-delete-face')?.addEventListener('click', closeDeleteFaceModal);
  document.getElementById('btn-do-delete-face')?.addEventListener('click', doDeleteFace);
  document.getElementById('modal-confirm-delete-face')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-confirm-delete-face') closeDeleteFaceModal();
  });

  // Enrollment modal
  document.getElementById('btn-close-enroll')?.addEventListener('click', closeEnrollModal);
  document.getElementById('btn-switch-cam-enroll')?.addEventListener('click', switchEnrollCamera);

  // Self-scan modal
  document.getElementById('btn-close-selfscan')?.addEventListener('click', closeSelfScanModal);
  document.getElementById('btn-switch-cam-selfscan')?.addEventListener('click', switchSelfScanCamera);
  document.getElementById('btn-selfscan-retry')?.addEventListener('click', () => {
    _selfFailCount = 0;
    showSelfScanCamera();
    // Restart kamera & scan loop
    openSelfScanModal();
  });
}
