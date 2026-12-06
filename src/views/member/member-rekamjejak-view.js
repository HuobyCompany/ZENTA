/**
 * Ormawa 2.0 - Member Rekam Jejak & Portofolio View (#/anggota/rekam-jejak)
 * Menampilkan portofolio kepanitiaan proker dan riwayat presensi kegiatan
 * Sesuai arahan: Tanpa badge dan tanpa persentase kehadiran
 */
import { escapeHtml } from '../../core/utils.js';
import { auth } from '../../core/auth-store.js';

let _activeTab = 'proker'; // 'proker' | 'presensi'
let _trackData = null;

export function renderMemberRekamJejakView(org) {
  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-7 pt-3 lg:pt-6 pb-12 gap-3.5 lg:max-w-5xl lg:mx-auto" id="member-rekamjejak-root">
      
      <!-- STATS BANNER -->
      <div class="grid grid-cols-2 gap-2.5" id="rekamjejak-stats-box">
        <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200/60">
            <i data-lucide="award" class="w-5 h-5 text-primary"></i>
          </div>
          <div class="min-w-0">
            <span class="text-xs text-slate-400 font-bold block uppercase tracking-wider">Kepanitiaan</span>
            <div class="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              <span id="stat-total-proker">0</span> <span class="text-xs font-semibold text-slate-500">Proker</span>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200/60">
            <i data-lucide="calendar-check" class="w-5 h-5 text-emerald-600"></i>
          </div>
          <div class="min-w-0">
            <span class="text-xs text-slate-400 font-bold block uppercase tracking-wider">Kehadiran</span>
            <div class="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              <span id="stat-total-hadir">0</span> <span class="text-xs font-semibold text-slate-500">Acara</span>
            </div>
          </div>
        </div>
      </div>

      <!-- TAB SELECTION -->
      <div class="flex items-center p-1 bg-slate-200/80 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
        <button type="button" class="tab-btn flex-1 py-2 rounded-lg text-center transition flex items-center justify-center gap-1.5 ${_activeTab === 'proker' ? 'bg-white text-slate-900 shadow-2xs font-black' : 'hover:text-slate-900'}" data-tab="proker">
          <i data-lucide="clipboard-check" class="text-sm"></i>
          <span>Portofolio Proker</span>
        </button>
        <button type="button" class="tab-btn flex-1 py-2 rounded-lg text-center transition flex items-center justify-center gap-1.5 ${_activeTab === 'presensi' ? 'bg-white text-slate-900 shadow-2xs font-black' : 'hover:text-slate-900'}" data-tab="presensi">
          <i data-lucide="history" class="text-sm"></i>
          <span>Riwayat Presensi</span>
        </button>
      </div>

      <!-- TAB CONTENT CONTAINER -->
      <div id="rekamjejak-content" class="flex flex-col lg:grid lg:grid-cols-2 gap-3 lg:gap-4 min-h-[220px]">
        <div class="lg:col-span-2 p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
          <i data-lucide="loader-2" class="animate-spin text-2xl"></i>
          <p class="text-xs mt-2">Memuat rekam jejak...</p>
        </div>
      </div>

    </div>
  `;
}

function renderProkerList(prokers) {
  if (!prokers || !prokers.length) {
    return `
      <div class="lg:col-span-2 p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2] shadow-2xs flex flex-col items-center">
        <div class="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-2xl mb-2">
          <i data-lucide="folder-open"></i>
        </div>
        <p class="text-xs font-bold text-slate-700">Belum Ada Kepanitiaan Proker</p>
        <p class="text-[11px] text-slate-400 mt-1 max-w-xs">Anda belum ditugaskan dalam struktur kepanitiaan program kerja apapun.</p>
      </div>
    `;
  }

  return prokers.map(p => {
    const isArchived = !!p.deleted_at;
    const dateFormatted = p.event_date ? new Date(p.event_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Tanggal belum ditentukan';
    const st = (p.start_time || '').slice(0, 5);
    const et = (p.end_time || '').slice(0, 5);
    const timeFormatted = st ? ' • ' + st + (et ? ' - ' + et : '') : '';

    return `
      <div class="bg-white rounded-2xl p-4 border border-[#E6E9F2] shadow-2xs flex flex-col gap-2.5 transition hover:border-slate-300">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 text-[10px] font-extrabold uppercase tracking-wide border border-purple-100">
              <i data-lucide="award"></i> Program Kerja
            </span>
            <h3 class="text-sm font-black text-slate-900 mt-1 leading-snug">${escapeHtml(p.event_title)}</h3>
          </div>
          ${isArchived ? `
            <span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-bold shrink-0 border border-amber-200">
              Diarsipkan
            </span>
          ` : `
            <span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold shrink-0 border border-emerald-100">
              Tercatat
            </span>
          `}
        </div>

        <!-- ROLE & DIVISION INFO -->
        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <span class="text-slate-400 font-medium">Jabatan Kepanitiaan:</span>
            <span class="font-black text-indigo-700 text-xs">${escapeHtml(p.role_label || 'Panitia')}</span>
          </div>
          <div class="flex items-center justify-between text-xs">
            <span class="text-slate-400 font-medium">Divisi / Seksi:</span>
            <span class="font-bold text-slate-700 text-xs">${escapeHtml(p.division_name || '-')}</span>
          </div>
        </div>

        <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100">
          <span class="flex items-center gap-1">
            <i data-lucide="calendar"></i> ${dateFormatted}${timeFormatted}
          </span>
          <span class="flex items-center gap-1 truncate max-w-[150px]">
            <i data-lucide="map-pin"></i> ${escapeHtml(p.location || 'Kampus')}
          </span>
        </div>
      </div>
    `;
  }).join('');
}

function renderAttendanceList(attendances) {
  if (!attendances || !attendances.length) {
    return `
      <div class="lg:col-span-2 p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2] shadow-2xs flex flex-col items-center">
        <div class="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-2xl mb-2">
          <i data-lucide="calendar-x"></i>
        </div>
        <p class="text-xs font-bold text-slate-700">Belum Ada Riwayat Presensi</p>
        <p class="text-[11px] text-slate-400 mt-1 max-w-xs">Data presensi akan otomatis muncul setelah Anda hadir pada kegiatan ormawa.</p>
      </div>
    `;
  }

  return attendances.map(a => {
    const isPresent = a.attendance_status === 'hadir';
    const isProker = a.category_type === 'proker';
    const isArchived = !!a.deleted_at;
    const dateFormatted = a.date ? new Date(a.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
    const st = (a.start_time || '').slice(0, 5);
    const et = (a.end_time || '').slice(0, 5);
    const timeFormatted = st ? ' • ' + st + (et ? ' - ' + et : '') : '';

    return `
      <div class="bg-white rounded-2xl p-4 border border-[#E6E9F2] shadow-2xs flex flex-col gap-2.5 transition hover:border-slate-300">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide border ${
                isProker 
                  ? 'bg-purple-50 text-purple-700 border-purple-100' 
                  : 'bg-sky-50 text-sky-700 border-sky-100'
              }">
                <i class="bi ${isProker ? 'bi-award' : 'bi-calendar-event'}"></i>
                ${isProker ? 'Proker' : 'Kegiatan'}
              </span>
              ${isArchived ? `
                <span class="px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold">Diarsipkan</span>
              ` : ''}
            </div>
            <h3 class="text-sm font-black text-slate-900 mt-1 leading-snug">${escapeHtml(a.title)}</h3>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
            isPresent ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100'
          }">
            <i class="bi ${isPresent ? 'bi-check-circle-fill' : 'bi-x-circle-fill'} mr-0.5"></i>
            ${isPresent ? 'Hadir' : 'Tidak Hadir'}
          </span>
        </div>

        <!-- JABATAN YANG TERCATAT SAAT PRESENSI -->
        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex flex-col gap-1">
          <div class="flex items-center justify-between text-xs">
            <span class="text-slate-400 font-medium">Jabatan Tercatat:</span>
            <span class="font-black text-indigo-700 text-xs">${escapeHtml(a.recorded_role || (isProker ? 'Peserta' : 'Anggota'))}</span>
          </div>
          ${a.recorded_division && a.recorded_division !== '-' ? `
            <div class="flex items-center justify-between text-xs">
              <span class="text-slate-400 font-medium">Divisi / Bidang:</span>
              <span class="font-bold text-slate-700 text-xs">${escapeHtml(a.recorded_division)}</span>
            </div>
          ` : ''}
        </div>

        <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-100">
          <span class="flex items-center gap-1">
            <i data-lucide="calendar"></i> ${dateFormatted}${timeFormatted}
          </span>
          <span class="flex items-center gap-1">
            <i class="bi ${a.attendance_method === 'face' ? 'bi-person-bounding-box text-purple-600' : a.attendance_method === 'qr' ? 'bi-qr-code text-blue-600' : 'bi-hand-index text-slate-500'}"></i>
            Metode: ${a.attendance_method === 'face' ? 'Wajah' : a.attendance_method === 'qr' ? 'QR Code' : 'Manual'}
          </span>
        </div>
      </div>
    `;
  }).join('');
}

export async function attachMemberRekamJejakListeners(org) {
  const container = document.getElementById('rekamjejak-content');
  const prokerStat = document.getElementById('stat-total-proker');
  const hadirStat = document.getElementById('stat-total-hadir');

  const updateView = () => {
    if (!container || !_trackData) return;
    if (_activeTab === 'proker') {
      container.innerHTML = renderProkerList(_trackData.prokers || []);
    } else {
      container.innerHTML = renderAttendanceList(_trackData.attendances || []);
    }
  };

  // Tab switcher
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _activeTab = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.className = 'tab-btn flex-1 py-2 rounded-lg text-center transition flex items-center justify-center gap-1.5 hover:text-slate-900';
      });
      btn.className = 'tab-btn flex-1 py-2 rounded-lg text-center transition flex items-center justify-center gap-1.5 bg-white text-slate-900 shadow-2xs font-black';
      updateView();
    });
  });

  try {
    const res = await auth.fetchApi('api/index.php?action=member-track-record');
    if (res?.success) {
      _trackData = res;
      if (prokerStat) prokerStat.textContent = res.summary?.totalProker ?? 0;
      if (hadirStat) hadirStat.textContent = res.summary?.totalHadir ?? 0;
      updateView();
    } else {
      if (container) {
        container.innerHTML = `<div class="p-6 text-center text-rose-500 text-xs">${escapeHtml(res?.message || 'Gagal memuat rekam jejak')}</div>`;
      }
    }
  } catch (err) {
    if (container) {
      container.innerHTML = `<div class="p-6 text-center text-rose-500 text-xs">Terjadi kesalahan jaringan</div>`;
    }
  }
}
