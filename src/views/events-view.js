/**
 * Ormawa 2.0 - Events Views
 * 1. Events View (Halaman Jadwal Kegiatan):
 *    - Countdown waktu nyata menuju event terdekat (Hari, Jam, Menit, Detik)
 *    - Kalender interaktif: tanggal dengan kegiatan diberi penanda khusus, ketuk tanggal langsung buka detail kegiatan
 *    - Filter tab dan daftar seluruh kegiatan (Mendatang, Berlangsung, Selesai)
 * 2. Event Detail View:
 *    - Halaman detail lengkap (Poster, Waktu & Jam, Lokasi, Deskripsi, Rundown, Benefit, Panitia, Tombol Daftar)
 */
import { escapeHtml, formatDateIndo, formatDateRange, shareContent, resolvePhotoUrl, secureFileUrl } from '../core/utils.js';
import { renderEventCard } from '../components/event-card.js';
import { renderEmptyState } from '../components/empty-state.js';
import { navigateWithSharedElement, applyStagger, animateLayoutChange } from '../core/motion.js';
import { bottomSheet } from '../components/bottom-sheet.js';
import { showToast } from '../components/toast.js';
import { renderCustomDropdown, initCustomDropdowns } from '../core/dropdown.js';
import { auth as authStore } from '../core/auth-store.js';
import { refreshIcons } from '../core/icons.js';
import { renderQrisSvg, openMidtransSnapFallback } from '../core/midtrans-snap.js';

const QRCODE_GEN_URL = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';

function ensureQrGeneratorScript() {
  return new Promise((resolve, reject) => {
    if (typeof window.qrcode === 'function') { resolve(); return; }
    if (document.querySelector(`script[src="${QRCODE_GEN_URL}"]`)) {
      const check = setInterval(() => {
        if (typeof window.qrcode === 'function') { clearInterval(check); resolve(); }
      }, 50);
      return;
    }
    const s = document.createElement('script');
    s.src = QRCODE_GEN_URL;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

// State kalender
let _calMonth = null;
let _calYear = null;
let _countdownTimer = null;

// ─────────────────────────────────────────────
// HELPER: Cari Event Terdekat untuk Countdown
// ─────────────────────────────────────────────
function getEventTimestamp(e) {
  if (!e) return 0;
  const d = e.startDate || e.event_date || e.date;
  if (!d) return 0;
  const rawTime = e.time || (e.start_time ? e.start_time.substring(0, 5) : '08:00');
  const t = (rawTime && rawTime.includes(':')) ? rawTime.split(' ')[0] : '08:00';
  const iso = `${d}T${t.length === 5 ? t + ':00' : t}`;
  const ts = new Date(iso).getTime();
  return isNaN(ts) ? new Date(d).getTime() : ts;
}

function getNearestUpcomingEvent(events) {
  if (!events || !events.length) return null;
  const now = new Date().getTime();

  // 1. Prioritaskan event yang tanggalnya masih di masa depan & status bukan selesai/dibatalkan
  const upcomingFuture = events
    .filter(e => {
      const isNotDone = e.status !== 'completed' && e.status !== 'selesai' && e.status !== 'dibatalkan';
      return isNotDone && getEventTimestamp(e) >= now;
    })
    .sort((a, b) => getEventTimestamp(a) - getEventTimestamp(b));
  if (upcomingFuture.length > 0) return upcomingFuture[0];

  // 2. Jika tidak ada yang di masa depan, return null agar countdown tidak muncul
  return null;
}

// ─────────────────────────────────────────────
// 1. HALAMAN UTAMA KEGIATAN (EVENTS VIEW)
// ─────────────────────────────────────────────
export function renderEventsView(org) {
  const events = org.events || [];
  const nearest = getNearestUpcomingEvent(events);

  // Inisialisasi kalender ke bulan event terdekat jika ada
  if (_calMonth === null || _calYear === null) {
    const sDate = nearest ? (nearest.startDate || nearest.event_date || nearest.date) : null;
    if (sDate && typeof sDate === 'string' && sDate.includes('-')) {
      const parts = sDate.split('-');
      _calYear = parseInt(parts[0], 10);
      _calMonth = parseInt(parts[1], 10) - 1; // 0-based
    } else {
      const now = new Date();
      _calYear = now.getFullYear();
      _calMonth = now.getMonth();
    }
  }

  return `
    <div class="flex flex-col w-full min-w-0 pb-6 lg:pb-10" id="events-view-root">

      <!-- ===== 1 & 2. COUNTDOWN & KALENDER (BERDAMPINGAN DI PC) ===== -->
      <div class="flex flex-col ${nearest ? 'lg:grid lg:grid-cols-12 lg:gap-6 lg:px-7 lg:pt-6 lg:items-start' : 'lg:px-7 lg:pt-6'}">
        ${nearest ? renderCountdownCard(nearest) : ''}

        <!-- KALENDER INTERAKTIF KEGIATAN -->
        <section class="px-5 pt-5 pb-2 ${nearest ? 'lg:col-span-7 lg:px-0 lg:pt-0 lg:pb-0' : 'lg:px-0 lg:pt-0 lg:pb-0'}" aria-label="Kalender Kegiatan">
        <div class="bg-white rounded-[20px] border border-[#E6E9F2] p-4 shadow-xs flex flex-col gap-3">
          
          <!-- Kalender Header: Navigasi Bulan & Tahun -->
          <div class="flex items-center justify-between pb-3 border-b border-[#E6E9F2]">
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center font-bold text-sm">
                <i data-lucide="calendar-days"></i>
              </div>
              <h2 class="text-[16px] font-bold text-slate-900 tracking-tight" id="cal-month-title">
                ${getMonthName(_calMonth)} ${_calYear}
              </h2>
            </div>
            <div class="flex items-center gap-1">
              <button type="button" id="btn-cal-prev"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 flex items-center justify-center transition"
                aria-label="Bulan Sebelumnya">
                <i data-lucide="chevron-left" class="text-xs"></i>
              </button>
              <button type="button" id="btn-cal-today"
                class="px-2.5 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 text-[12px] font-bold flex items-center justify-center transition"
                title="Kembali ke Hari Ini">
                Hari Ini
              </button>
              <button type="button" id="btn-cal-next"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 flex items-center justify-center transition"
                aria-label="Bulan Berikutnya">
                <i data-lucide="chevron-right" class="text-xs"></i>
              </button>
            </div>
          </div>

          <!-- Kalender Grid: Hari & Tanggal -->
          <div id="calendar-grid-container">
            ${renderCalendarGrid(events, _calYear, _calMonth)}
          </div>

          <!-- Petunjuk Kalender -->
          <div class="flex items-center gap-2 pt-2 border-t border-[#E6E9F2]/70 text-[12px] text-slate-500">
            <span class="w-2.5 h-2.5 rounded-full bg-primary shrink-0"></span>
            <span>Ketuk tanggal dengan lingkaran untuk membuka detail kegiatan langsung.</span>
          </div>

        </div>
      </section>

      <!-- ===== 3. DAFTAR AGENDA & KEGIATAN ===== -->
      <section class="px-5 lg:px-7 pt-5 lg:pt-7 flex flex-col gap-3.5" aria-label="Daftar Agenda Kegiatan">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <h2 class="text-[18px] font-bold text-slate-900 tracking-tight">Semua Kegiatan</h2>
            <span class="text-[12px] font-semibold text-slate-400">(${events.length})</span>
          </div>
        </div>

        <!-- Filter Tab Status -->
        <div class="flex gap-2 overflow-x-auto no-scrollbar pb-1" style="scrollbar-width: none;">
          <button type="button" data-filter="all"
            class="event-filter-tab shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition bg-primary text-primary-contrast border-primary active:scale-95">
            Semua
          </button>
          <button type="button" data-filter="upcoming"
            class="event-filter-tab shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition bg-white text-slate-600 border-[#E6E9F2] hover:border-primary active:scale-95">
            Mendatang
          </button>
          <button type="button" data-filter="ongoing"
            class="event-filter-tab shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition bg-white text-slate-600 border-[#E6E9F2] hover:border-primary active:scale-95">
            Sedang Berlangsung
          </button>
          <button type="button" data-filter="completed"
            class="event-filter-tab shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition bg-white text-slate-600 border-[#E6E9F2] hover:border-primary active:scale-95">
            Selesai
          </button>
        </div>

        <!-- Daftar Kartu Kegiatan -->
        <div id="events-list-container" class="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:gap-4"
             style="display: flex; flex-direction: column; gap: 0.875rem;">
          ${renderEventsList(events, 'all')}
        </div>
      </section>

    </div>
  `;
}

// ─────────────────────────────────────────────
// COUNTDOWN CARD COMPONENT
// ─────────────────────────────────────────────
function renderCountdownCard(event) {
  const startDate = event.startDate || event.event_date || event.date || '';
  const endDate = event.endDate || event.end_date || startDate;
  const rawTime = event.time || (event.start_time ? event.start_time.substring(0, 5) : '08:00');
  const dateFormatted = formatDateRange(startDate, endDate);
  const timeStr = (rawTime && rawTime.includes(':')) ? rawTime.split(' ')[0] : '08:00';
  const targetIso = startDate ? `${startDate}T${timeStr.length === 5 ? timeStr + ':00' : timeStr}` : '';

  return `
    <section class="px-5 pt-4 lg:col-span-5 lg:px-0 lg:pt-0" aria-label="Countdown Kegiatan Terdekat">
      <div class="bg-white rounded-[24px] p-5 text-slate-900 shadow-md border border-[#E6E9F2] relative overflow-hidden flex flex-col gap-4">

        <!-- Background Decorative Element -->
        <div class="absolute -right-8 -bottom-8 w-36 h-36 rounded-full bg-primary/10 blur-2xl pointer-events-none"></div>

        <!-- Header Acara Terdekat -->
        <div class="flex items-center justify-between gap-2 relative z-10">
          <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-[12px] font-bold text-primary">
            <i data-lucide="history" class="animate-pulse"></i>
            <span>Acara Terdekat</span>
          </div>
          <span class="text-[12px] font-medium text-slate-500">
            ${escapeHtml(event.category || 'Program Kerja')}
          </span>
        </div>

        <!-- Judul & Info Acara -->
        <div class="flex flex-col gap-1.5 relative z-10">
          <h2 class="text-[18px] sm:text-[20px] font-extrabold leading-tight text-slate-900 tracking-tight">
            ${escapeHtml(event.title)}
          </h2>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-600">
            <span class="flex items-center gap-1">
              <i data-lucide="calendar" class="text-primary"></i>
              <span>${escapeHtml(dateFormatted)}</span>
            </span>
            ${event.time ? `
            <span class="flex items-center gap-1">
              <i data-lucide="clock" class="text-primary"></i>
              <span>${escapeHtml(event.time)}</span>
            </span>` : ''}
            <span class="flex items-center gap-1">
              <i data-lucide="map-pin" class="text-rose-500"></i>
              <span class="truncate max-w-[160px]">${escapeHtml(event.location || 'Kampus')}</span>
            </span>
          </div>
        </div>

        <!-- 4 Kotak Countdown: Hari, Jam, Menit, Detik -->
        <div class="grid grid-cols-4 gap-2 pt-1 relative z-10" id="countdown-timer-grid" data-target="${targetIso}">
          <div class="bg-slate-50 rounded-xl py-2 px-1 text-center border border-[#E6E9F2]">
            <span class="block text-[22px] sm:text-[24px] font-black leading-none text-slate-900 tracking-tight" id="cd-days">00</span>
            <span class="text-[12px] font-semibold uppercase text-slate-500 tracking-wider">Hari</span>
          </div>
          <div class="bg-slate-50 rounded-xl py-2 px-1 text-center border border-[#E6E9F2]">
            <span class="block text-[22px] sm:text-[24px] font-black leading-none text-slate-900 tracking-tight" id="cd-hours">00</span>
            <span class="text-[12px] font-semibold uppercase text-slate-500 tracking-wider">Jam</span>
          </div>
          <div class="bg-slate-50 rounded-xl py-2 px-1 text-center border border-[#E6E9F2]">
            <span class="block text-[22px] sm:text-[24px] font-black leading-none text-slate-900 tracking-tight" id="cd-minutes">00</span>
            <span class="text-[12px] font-semibold uppercase text-slate-500 tracking-wider">Menit</span>
          </div>
          <div class="bg-slate-50 rounded-xl py-2 px-1 text-center border border-[#E6E9F2]">
            <span class="block text-[22px] sm:text-[24px] font-black leading-none text-primary tracking-tight" id="cd-seconds">00</span>
            <span class="text-[12px] font-semibold uppercase text-slate-500 tracking-wider">Detik</span>
          </div>
        </div>

        <!-- Tombol Aksi Cepat Menuju Detail -->
        <a href="#/kegiatan/${escapeHtml(event.id)}"
           class="relative z-10 w-full py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-contrast font-bold text-[13px] flex items-center justify-center gap-1.5 transition active:scale-[.98] shadow-sm">
          <span>Lihat Detail Acara</span>
          <i data-lucide="arrow-right" class="text-xs"></i>
        </a>

      </div>
    </section>
  `;
}

// ─────────────────────────────────────────────
// KALENDER GENERATOR LOGIC
// ─────────────────────────────────────────────
function renderCalendarGrid(events, year, month) {
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  
  // Tanggal pertama dalam bulan
  const firstDay = new Date(year, month, 1).getDay(); // 0 = Minggu
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  // Tanggal hari ini
  const today = new Date();
  const todayDateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // Pemetaan event berdasarkan tanggal (YYYY-MM-DD)
  const eventDateMap = {};
  events.forEach(ev => {
    const sDate = ev.startDate || ev.event_date || ev.date;
    const eDate = ev.endDate || ev.end_date || sDate;
    if (!sDate) return;
    const s = new Date(sDate);
    const e = new Date(eDate);
    
    // Loop setiap hari dalam rentang kegiatan
    const curr = new Date(s);
    while (curr <= e) {
      const dStr = `${curr.getFullYear()}-${String(curr.getMonth() + 1).padStart(2, '0')}-${String(curr.getDate()).padStart(2, '0')}`;
      if (!eventDateMap[dStr]) {
        eventDateMap[dStr] = [];
      }
      eventDateMap[dStr].push(ev);
      curr.setDate(curr.getDate() + 1);
    }
  });

  let html = `
    <!-- Header Nama Hari -->
    <div class="grid grid-cols-7 gap-1 text-center mb-1">
      ${dayNames.map((d, i) => `
        <span class="text-[12px] font-bold ${i === 0 ? 'text-red-500' : 'text-slate-400'} py-1">
          ${d}
        </span>
      `).join('')}
    </div>

    <!-- Grid Tanggal -->
    <div class="grid grid-cols-7 gap-1 text-center">
  `;

  // Tanggal bulan sebelumnya (abu-abu pudar)
  for (let i = firstDay - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    html += `
      <div class="h-10 flex items-center justify-center text-[12px] text-slate-300">
        ${dayNum}
      </div>
    `;
  }

  // Tanggal bulan berjalan
  for (let d = 1; d <= daysInMonth; d++) {
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayEvents = eventDateMap[dStr] || [];
    const hasEvent = dayEvents.length > 0;
    const isToday = dStr === todayDateStr;

    if (hasEvent) {
      // TANGGAL DENGAN EVENT: Beri styling aktif & klik langsung navigasi ke detail kegiatan
      const targetEvent = dayEvents[0];
      html += `
        <button type="button"
                data-event-id="${escapeHtml(targetEvent.id)}"
                data-date="${dStr}"
                class="cal-event-day h-10 w-full rounded-xl bg-primary text-primary-contrast font-bold text-[13px] flex flex-col items-center justify-center relative shadow-xs hover:opacity-90 active:scale-95 transition cursor-pointer group"
                title="${escapeHtml(targetEvent.title)} (Ketuk untuk detail)">
          <span>${d}</span>
          <span class="w-1.5 h-1.5 rounded-full bg-amber-300 mt-0.5"></span>
        </button>
      `;
    } else if (isToday) {
      // Tanggal hari ini tanpa event
      html += `
        <div class="h-10 w-full rounded-xl border-2 border-primary text-primary font-bold text-[13px] flex items-center justify-center">
          ${d}
        </div>
      `;
    } else {
      // Tanggal biasa
      html += `
        <div class="h-10 flex items-center justify-center text-[13px] text-slate-700 font-medium">
          ${d}
        </div>
      `;
    }
  }

  // Lengkapi grid agar genap kelipatan 7
  const totalCells = firstDay + daysInMonth;
  const nextDays = (7 - (totalCells % 7)) % 7;
  for (let n = 1; n <= nextDays; n++) {
    html += `
      <div class="h-10 flex items-center justify-center text-[12px] text-slate-300">
        ${n}
      </div>
    `;
  }

  html += `</div>`;
  return html;
}

function getMonthName(monthIndex) {
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  return months[monthIndex] || '';
}

// ─────────────────────────────────────────────
// LIST KEGIATAN DENGAN FILTER TAB
// ─────────────────────────────────────────────
function renderEventsList(events, filter = 'all') {
  let filtered = events;
  if (filter === 'upcoming') {
    filtered = events.filter(e => e.status === 'upcoming' || e.status === 'terbuka');
  } else if (filter === 'ongoing') {
    filtered = events.filter(e => e.status === 'ongoing' || e.status === 'ditutup');
  } else if (filter === 'completed') {
    filtered = events.filter(e => e.status === 'completed' || e.status === 'selesai');
  }

  if (!filtered.length) {
    return renderEmptyState({
      icon: 'calendar-x',
      title: 'Tidak Ada Kegiatan',
      description: 'Belum ada agenda pada kategori status ini. Coba lihat semua agenda atau kembali ke beranda.',
      actionText: filter !== 'all' ? 'Lihat Semua Agenda' : 'Kembali ke Beranda',
      actionId: filter !== 'all' ? 'btn-reset-event-filter' : '',
      actionUrl: filter !== 'all' ? '' : '#/',
      actionIcon: filter !== 'all' ? 'rotate-ccw' : 'home'
    });
  }

  return filtered.map(ev => renderEventCard({ event: ev, mode: 'list' })).join('');
}

// ─────────────────────────────────────────────
// 2. HALAMAN DETAIL KEGIATAN (EVENT DETAIL VIEW)
// ─────────────────────────────────────────────
export function renderEventDetailView(org, eventId) {
  const events = org.events || [];
  const event = events.find(e => e.id === eventId) || events[0];

  if (!event) {
    return `
      <div class="p-6 text-center max-w-sm mx-auto">
        <div class="bg-white rounded-[20px] p-8 border border-[#E6E9F2] shadow-xs flex flex-col items-center gap-3">
          <h2 class="text-[18px] font-bold text-slate-900">Kegiatan Tidak Ditemukan</h2>
          <p class="text-[13px] text-slate-500">Agenda kegiatan yang Anda cari mungkin telah selesai atau dihapus.</p>
          <a href="#/kegiatan" class="mt-2 px-5 py-2.5 rounded-xl bg-primary text-primary-contrast text-[13px] font-bold shadow-xs">
            Kembali ke Jadwal Kegiatan
          </a>
        </div>
      </div>
    `;
  }

  const isInternal = event.category_type === 'internal';
  const dateFormatted = formatDateRange(event.startDate, event.endDate);

  return `
    <article class="flex flex-col w-full min-w-0 bg-white pb-24 lg:bg-transparent lg:pb-10" id="event-detail-root">
      <div class="flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 lg:px-7 lg:pt-6 lg:items-start">

        <!-- Poster Visual Acara (4:5) -->
        <div data-shared-id="event-cover-${escapeHtml(event.id)}" class="w-full aspect-[4/5] bg-slate-900 relative overflow-hidden flex items-center justify-center lg:col-span-5 lg:rounded-[24px] lg:shadow-sm lg:sticky lg:top-20">
          ${event.poster ? `
            <img src="${escapeHtml(event.poster)}" alt="${escapeHtml(event.title)}" class="w-full h-full object-cover">
          ` : `
            <div class="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-primary/80 flex flex-col items-center justify-center text-white/40 p-6 text-center">
              <i data-lucide="calendar-days" class="text-6xl mb-2 text-white/50"></i>
              <span class="text-xs font-semibold text-white/70">${escapeHtml(event.category || 'Program Kerja')}</span>
            </div>
          `}
        </div>

        <!-- Konten Utama Detail Kegiatan -->
        <div class="px-5 pt-5 flex flex-col gap-4 lg:col-span-7 lg:bg-white lg:rounded-[24px] lg:border lg:border-[#E6E9F2] lg:p-6 lg:shadow-xs">

        <!-- Judul Acara -->
        <h1 data-shared-id="event-title-${escapeHtml(event.id)}" class="text-[22px] sm:text-[24px] font-extrabold text-slate-900 leading-[1.3] tracking-tight">
          ${escapeHtml(event.title)}
        </h1>

        <!-- Kotak Info Waktu & Lokasi -->
        <div class="bg-slate-50 rounded-[20px] p-4 border border-[#E6E9F2] flex flex-col gap-3">

          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0 mt-0.5">
              <i data-lucide="calendar" class="text-base"></i>
            </div>
            <div>
              <p class="text-[12px] font-bold uppercase tracking-wider text-slate-400">Tanggal Pelaksanaan</p>
              <p class="text-[14px] font-bold text-slate-900">${escapeHtml(dateFormatted)}</p>
            </div>
          </div>

          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0 mt-0.5">
              <i data-lucide="clock" class="text-base"></i>
            </div>
            <div>
              <p class="text-[12px] font-bold uppercase tracking-wider text-slate-400">Waktu & Jam</p>
              <p class="text-[14px] font-bold text-slate-900">${escapeHtml(event.time || 'Belum diatur')}</p>
            </div>
          </div>

          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0 mt-0.5">
              <i data-lucide="map-pin" class="text-base"></i>
            </div>
            <div>
              <p class="text-[12px] font-bold uppercase tracking-wider text-slate-400">Lokasi Acara</p>
              <p class="text-[14px] font-bold text-slate-900 leading-snug">${escapeHtml(event.location || 'Kampus Universitas Merdeka')}</p>
            </div>
          </div>

          ${event.price !== undefined ? `
          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
              <i data-lucide="coins" class="text-base"></i>
            </div>
            <div>
              <p class="text-[12px] font-bold uppercase tracking-wider text-slate-400">Biaya Pendaftaran</p>
              <p class="text-[14px] font-bold ${event.price === 0 ? 'text-emerald-600' : 'text-slate-900'}">${escapeHtml(event.priceFormatted || 'Gratis')}</p>
            </div>
          </div>
          ` : ''}

        </div>

        <!-- Deskripsi Lengkap Acara -->
        <div class="flex flex-col gap-2 pt-1">
          <h2 class="text-[16px] font-bold text-slate-900 tracking-tight">Tentang Kegiatan</h2>
          <div class="text-[14px] text-slate-600 leading-relaxed space-y-2.5">
            <p>${escapeHtml(event.description || event.summary || 'Informasi lengkap terkait agenda ini dapat diperoleh melalui narahubung panitia.')}</p>
          </div>
        </div>

        <!-- Fasilitas & Benefit Peserta -->
        <div class="bg-white rounded-[20px] p-4 border border-[#E6E9F2] flex flex-col gap-3">
          <h2 class="text-[14px] font-bold text-slate-900 flex items-center gap-2">
            <i data-lucide="gift" class="text-primary"></i>
            <span>Benefit &amp; Fasilitas Peserta</span>
          </h2>
          <div class="grid grid-cols-2 gap-2 text-[12px] text-slate-700 font-medium">
            <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50">
              <i data-lucide="badge-check" class="text-emerald-500 text-sm"></i>
              <span>E-Sertifikat Resmi</span>
            </div>
            <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50">
              <i data-lucide="award" class="text-amber-500 text-sm"></i>
              <span>Poin SKP Keaktifan</span>
            </div>
            <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50">
              <i data-lucide="coffee" class="text-orange-500 text-sm"></i>
              <span>Konsumsi &amp; Snack</span>
            </div>
            <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50">
              <i data-lucide="book-marked" class="text-blue-500 text-sm"></i>
              <span>Modul Materi Lengkap</span>
            </div>
          </div>
        </div>

        <!-- Panitia & Kontak Narahubung -->
        ${event.committee && event.committee.length > 0 ? `
          <div class="flex flex-col gap-2 pt-1">
            <h2 class="text-[16px] font-bold text-slate-900 tracking-tight">Panitia Pelaksana</h2>
            <div class="flex flex-col gap-2">
              ${event.committee.map(c => `
                <div class="p-3 rounded-xl bg-slate-50 border border-[#E6E9F2]/70 flex flex-col gap-1">
                  <span class="text-[12px] font-bold text-slate-400 uppercase tracking-wider">${escapeHtml(c.division)}</span>
                  <div class="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-slate-800">
                    ${c.members.map(m => `
                      <span><strong>${escapeHtml(m.name)}</strong> (${escapeHtml(m.role)})</span>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

      <!-- Bilah Aksi Bawah Sticky di HP / Inline di PC -->
      <div class="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-white border-t border-[#E6E9F2] px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] z-30 flex items-center gap-2 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] lg:static lg:z-auto lg:translate-x-0 lg:max-w-none lg:px-0 lg:pt-4 lg:pb-0 lg:mt-2 lg:shadow-none">
        <button type="button" id="btn-share-event"
          class="w-11 h-11 rounded-xl border border-[#E6E9F2] bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-700 flex items-center justify-center shrink-0 transition"
          aria-label="Bagikan Kegiatan" title="Bagikan">
          <i data-lucide="share-2" class="w-4 h-4"></i>
        </button>
        ${isInternal ? `
          <div class="flex-1 h-11 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[13px] flex items-center justify-center gap-1.5">
            <i data-lucide="calendar-event" class="w-4 h-4"></i>
            <span>Kegiatan Internal</span>
          </div>
        ` : `
        <button type="button" id="btn-lookup-ticket-detail" data-event-id="${escapeHtml(String(event.id))}"
          class="h-11 px-3.5 rounded-xl border border-[var(--color-primary,#1e293b)] bg-[var(--color-primary-10,#f1f5f9)] hover:opacity-90 active:scale-95 text-primary font-bold text-[12px] flex items-center justify-center gap-1.5 shrink-0 transition shadow-2xs"
          title="Buka kembali tiket yang sudah terdaftar">
          <i data-lucide="ticket" class="w-4 h-4"></i>
          <span>Tiket Saya</span>
        </button>
        <button type="button" id="btn-register-event"
          class="flex-1 h-11 rounded-xl bg-primary hover:bg-primary/95 text-primary-contrast font-bold text-[13px] flex items-center justify-center gap-1.5 active:scale-95 transition shadow-sm">
          <i data-lucide="user-check" class="w-4 h-4"></i>
          <span>${(event.status === 'completed' || event.status === 'selesai') ? 'Lihat Dokumentasi' : 'Daftar Kegiatan Ini'}</span>
        </button>
        `}
      </div>

        </div>
      </div>
    </article>
  `;
}

// ─────────────────────────────────────────────
// 3. HALAMAN FORM PENDAFTARAN EVENT
// ─────────────────────────────────────────────
export function renderEventRegistrationView(org, eventId) {
  const events = org.events || [];
  const event = events.find(e => String(e.id) === String(eventId)) || events[0];

  if (!event) {
    return `
      <div class="p-6 text-center max-w-sm mx-auto">
        <div class="bg-white rounded-[20px] p-8 border border-[#E6E9F2] shadow-xs flex flex-col items-center gap-3">
          <h2 class="text-[18px] font-bold text-slate-900">Kegiatan Tidak Ditemukan</h2>
          <p class="text-[13px] text-slate-500">Agenda kegiatan yang Anda cari mungkin telah selesai atau dihapus.</p>
          <a href="#/kegiatan" class="mt-2 px-5 py-2.5 rounded-xl bg-primary text-primary-contrast text-[13px] font-bold shadow-xs">
            Kembali ke Jadwal Kegiatan
          </a>
        </div>
      </div>
    `;
  }

  if (event.category_type === 'internal') {
    return `
      <div class="p-6 text-center max-w-sm mx-auto">
        <div class="bg-white rounded-[20px] p-8 border border-rose-200 shadow-xs flex flex-col items-center gap-3">
          <div class="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center text-xl">
            <i data-lucide="lock"></i>
          </div>
          <h2 class="text-[18px] font-bold text-slate-900">Kegiatan Internal</h2>
          <p class="text-[13px] text-slate-500">Kegiatan ini tidak membuka pendaftaran publik.</p>
          <a href="#/kegiatan" class="mt-2 px-5 py-2.5 rounded-xl bg-primary text-primary-contrast text-[13px] font-bold shadow-xs">
            Kembali ke Jadwal Kegiatan
          </a>
        </div>
      </div>
    `;
  }

  const member = authStore.getMember();
  const isPaid = Number(event.price || 0) > 0 || event.type === 'berbayar';
  const capacity = event.capacity ? Number(event.capacity) : null;
  const regCount = Number(event.registered_count || 0);
  const isFull = capacity !== null && regCount >= capacity;
  const isClosed = event.status === 'ditutup' || event.status === 'selesai' || event.status === 'dibatalkan';

  return `
    <div class="flex flex-col w-full min-w-0 bg-[var(--color-bg,#F6F7FB)] pb-6 lg:py-6" id="event-registration-root">
      <div class="px-5 pt-5 flex flex-col gap-4 lg:max-w-3xl lg:mx-auto lg:w-full">
        <!-- Ringkasan Event -->
        <div class="bg-white rounded-[20px] p-4 border border-[#E6E9F2] shadow-xs flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pendaftaran Kegiatan</p>
            <h3 class="text-[15px] font-extrabold text-slate-900 truncate mt-0.5">${escapeHtml(event.title)}</h3>
            <div class="flex items-center gap-2 mt-1 flex-wrap text-[11px] text-slate-500">
              <span>${escapeHtml(formatDateRange(event.startDate, event.endDate))}</span>
              ${capacity !== null ? `<span class="px-2 py-0.5 rounded-full ${isFull ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-sky-700'} font-bold">Kuota: ${regCount}/${capacity}</span>` : ''}
            </div>
          </div>
          <span class="shrink-0 px-3 py-1 rounded-full text-xs font-black ${isPaid ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'}">
            ${isPaid ? 'Rp ' + Number(event.price || 0).toLocaleString('id-ID') : 'Gratis'}
          </span>
        </div>

        ${(isFull || isClosed) ? `
          <div class="bg-rose-50 rounded-[20px] p-5 border border-rose-200 text-center flex flex-col items-center gap-2">
            <i data-lucide="x-circle" class="w-8 h-8 text-rose-600"></i>
            <h3 class="text-sm font-black text-rose-900">${isFull ? 'Kuota Peserta Sudah Penuh' : 'Pendaftaran Ditutup'}</h3>
            <p class="text-xs text-rose-700">Maaf, pendaftaran untuk kegiatan ini sudah tidak tersedia.</p>
            <a href="#/kegiatan/${event.id}" class="mt-1 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold">Kembali ke Detail</a>
          </div>
        ` : `
        <div class="bg-white rounded-[24px] p-5 border border-[#E6E9F2] shadow-sm flex flex-col gap-4">
          <div class="flex flex-col gap-1">
            <h2 class="text-[20px] font-bold text-slate-900 tracking-tight">Formulir Pendaftaran</h2>
            <p class="text-[13px] text-slate-500">${member ? 'Data anggota Anda terisi otomatis. Periksa kembali sebelum mengirim.' : 'Lengkapi data diri Anda untuk mendapatkan E-Ticket QR.'}</p>
          </div>

          <form id="event-registration-form" class="flex flex-col gap-4">
            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-700" for="reg-fullname">Nama Lengkap *</label>
              <div class="relative">
                <input type="text" id="reg-fullname" required value="${escapeHtml(member?.name || member?.full_name || '')}" placeholder="Contoh: M. Fadhil Ramadhan" class="w-full px-4 py-3 rounded-xl border border-[#E6E9F2] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-[15px] text-slate-800 placeholder-slate-400 pl-11">
                <i data-lucide="user" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4"></i>
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-700" for="reg-nim">${escapeHtml(org?.labels?.student_id_label || 'NIM / NIS')} / Identitas (Opsional untuk Umum)</label>
              <div class="relative">
                <input type="text" id="reg-nim" value="${escapeHtml(member?.nim || '')}" placeholder="Contoh: ${org?.labels?.education_level === 'school' ? '242510045' : '2401010045'}" class="w-full px-4 py-3 rounded-xl border border-[#E6E9F2] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-[15px] text-slate-800 placeholder-slate-400 pl-11">
                <i data-lucide="credit-card" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4"></i>
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-700" for="reg-email">Email</label>
              <div class="relative">
                <input type="email" id="reg-email" value="${escapeHtml(member?.email || '')}" placeholder="nama@email.com" class="w-full px-4 py-3 rounded-xl border border-[#E6E9F2] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-[15px] text-slate-800 placeholder-slate-400 pl-11">
                <i data-lucide="mail" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4"></i>
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-700" for="reg-whatsapp">Nomor WhatsApp *</label>
              <div class="relative">
                <input type="tel" id="reg-whatsapp" required value="${escapeHtml(member?.phone || '')}" placeholder="Contoh: 081234567890" class="w-full px-4 py-3 rounded-xl border border-[#E6E9F2] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-[15px] text-slate-800 placeholder-slate-400 pl-11">
                <i data-lucide="phone" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4"></i>
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-700" for="reg-study">${escapeHtml(org?.labels?.major_label || 'Program Studi')} / Instansi</label>
              <input type="text" id="reg-study" value="${escapeHtml(member?.major || member?.faculty_name || member?.faculty || '')}" placeholder="Contoh: ${org?.labels?.education_level === 'school' ? 'XI RPL 1 / Umum' : 'Teknik Informatika / Umum'}" class="w-full px-4 py-3 rounded-xl border border-[#E6E9F2] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-[15px] text-slate-800 placeholder-slate-400">
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-700" for="reg-message">Catatan Tambahan (Opsional)</label>
              <textarea id="reg-message" rows="2" placeholder="Tulis pesan atau catatan untuk panitia..." class="w-full px-4 py-3 rounded-xl border border-[#E6E9F2] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-[15px] text-slate-800 placeholder-slate-400 resize-none"></textarea>
            </div>

            <button type="submit" id="btn-submit-event-reg" class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[15px] shadow-sm hover:opacity-95 active:scale-[.98] transition-all duration-200 mt-1 flex items-center justify-center gap-2">
              <i data-lucide="${isPaid ? 'arrow-right' : 'ticket'}" class="w-4 h-4"></i>
              <span>${isPaid ? 'Daftar & Lanjut Pembayaran' : 'Daftar & Terbitkan E-Ticket'}</span>
            </button>
          </form>
        </div>
        `}
      </div>
    </div>
  `;
}

export function attachEventRegistrationListeners(org, eventId) {
  initCustomDropdowns(document);
  const form = document.getElementById('event-registration-form');
  const events = org.events || [];
  const event = events.find(e => String(e.id) === String(eventId)) || events[0];

  if (form && event) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-event-reg');
      const origHtml = btn ? btn.innerHTML : '';
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Memproses Pendaftaran...</span>`;
        refreshIcons(btn);
      }

      const payload = {
        event_id: Number(event.id),
        fullname: document.getElementById('reg-fullname')?.value.trim() || '',
        nim: document.getElementById('reg-nim')?.value.trim() || '',
        email: document.getElementById('reg-email')?.value.trim() || '',
        whatsapp: document.getElementById('reg-whatsapp')?.value.trim() || '',
        study: document.getElementById('reg-study')?.value.trim() || '',
        message: document.getElementById('reg-message')?.value.trim() || ''
      };

      try {
        const token = authStore.getToken();
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch('api/index.php?action=event-register', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.message || 'Gagal mengirim pendaftaran');
        }

        // Simpan 4 digit terakhir WA untuk akses cepat E-Ticket tamu
        if (payload.whatsapp) {
          sessionStorage.setItem(`ev_phone_${data.registration_code}`, payload.whatsapp);
        }

        showToast(data.message || 'Pendaftaran berhasil!', 'success');
        window.location.hash = `#/kegiatan/tiket/${data.registration_code}`;
      } catch (err) {
        showToast(err.message || 'Terjadi kesalahan jaringan', 'error');
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = origHtml;
          refreshIcons(btn);
        }
      }
    });
  }
}

// ─────────────────────────────────────────────
// 4. HALAMAN PEMBAYARAN & E-TICKET EVENT (#/kegiatan/tiket/:code)
// ─────────────────────────────────────────────
export function renderEventPaymentView(org, eventId) {
  return renderEventRegistrationView(org, eventId);
}

export function attachEventPaymentListeners(org, eventId) {
  attachEventRegistrationListeners(org, eventId);
}

export function renderEventTicketView(org, regCode) {
  return `
    <div class="flex flex-col w-full min-w-0 bg-[var(--color-bg,#F6F7FB)] pb-10 lg:py-6" id="event-ticket-root">
      <div class="px-5 pt-5 flex flex-col gap-4 max-w-xl lg:max-w-3xl mx-auto w-full" id="event-ticket-container">
        <div class="bg-white rounded-[24px] p-8 border border-[#E6E9F2] text-center text-slate-400">
          <i data-lucide="loader-2" class="w-7 h-7 animate-spin mx-auto mb-2 text-primary"></i>
          <p class="text-xs font-semibold">Memuat detail tiket ${escapeHtml(regCode)}...</p>
        </div>
      </div>
    </div>
  `;
}

export function attachEventTicketListeners(org, regCode) {
  const container = document.getElementById('event-ticket-container');
  if (!container) return;

  const loadTicket = async (verifyValue = '', verifyType = 'phone') => {
    const savedValue = verifyValue || sessionStorage.getItem(`ev_verify_${regCode}`) || '';
    const savedType = verifyType || sessionStorage.getItem(`ev_verify_type_${regCode}`) || 'phone';
    try {
      const isMemberLoggedIn = authStore.isAuthenticated();
      const url = `api/index.php?action=event-ticket-detail&code=${encodeURIComponent(regCode)}${savedValue ? `&${savedType}=${encodeURIComponent(savedValue)}` : ''}`;
      const res = await fetch(url, { credentials: 'same-origin' });
      const data = await res.json();

      if (res.status === 403 && !isMemberLoggedIn) {
        container.innerHTML = `
          <div class="bg-white rounded-[24px] p-6 border border-[#E6E9F2] shadow-sm flex flex-col gap-3">
            <h3 class="text-base font-black text-slate-900">Verifikasi Kepemilikan Tiket</h3>
            <p class="text-xs text-slate-500">Masukkan <strong>email</strong> atau <strong>nomor WhatsApp</strong> yang Anda gunakan saat mendaftar untuk melihat E-Ticket <strong>${escapeHtml(regCode)}</strong>.</p>
            <form id="form-verify-ticket" class="flex flex-col gap-3">
              <div class="flex gap-2">
                <button type="button" id="btn-verify-phone" class="flex-1 py-2 rounded-xl bg-primary text-white text-xs font-bold">WhatsApp</button>
                <button type="button" id="btn-verify-email" class="flex-1 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold">Email</button>
              </div>
              <input type="tel" id="input-verify-value" required placeholder="Masukkan nomor WhatsApp..." class="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm">
              <button type="submit" class="w-full h-10 rounded-xl bg-primary text-white text-xs font-bold">Buka Tiket</button>
            </form>
          </div>
        `;
        const form = document.getElementById('form-verify-ticket');
        const btnPhone = document.getElementById('btn-verify-phone');
        const btnEmail = document.getElementById('btn-verify-email');
        const input = document.getElementById('input-verify-value');

        const setMode = (mode) => {
          sessionStorage.setItem(`ev_verify_type_${regCode}`, mode);
          if (mode === 'phone') {
            btnPhone.className = 'flex-1 py-2 rounded-xl bg-primary text-white text-xs font-bold';
            btnEmail.className = 'flex-1 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold';
            input.placeholder = 'Masukkan nomor WhatsApp...';
            input.type = 'tel';
          } else {
            btnEmail.className = 'flex-1 py-2 rounded-xl bg-primary text-white text-xs font-bold';
            btnPhone.className = 'flex-1 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold';
            input.placeholder = 'Masukkan email...';
            input.type = 'email';
          }
        };

        setMode(savedType);
        btnPhone?.addEventListener('click', () => setMode('phone'));
        btnEmail?.addEventListener('click', () => setMode('email'));

        form?.addEventListener('submit', (e) => {
          e.preventDefault();
          const val = input?.value.trim() || '';
          const type = sessionStorage.getItem(`ev_verify_type_${regCode}`) || 'phone';
          sessionStorage.setItem(`ev_verify_${regCode}`, val);
          loadTicket(val, type);
        });
        return;
      }

      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Tiket tidak ditemukan');
      }

      renderTicketContent(data, savedValue);
    } catch (err) {
      container.innerHTML = `
        <div class="bg-white rounded-[24px] p-6 border border-rose-200 text-center flex flex-col items-center gap-3">
          <i data-lucide="alert-circle" class="w-8 h-8 text-rose-500"></i>
          <p class="text-sm font-bold text-slate-900">${escapeHtml(err.message || 'Gagal memuat tiket')}</p>
          <a href="#/kegiatan" class="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold">Kembali ke Kegiatan</a>
        </div>
      `;
      refreshIcons(container);
    }
  };

  const renderTicketContent = async (data, savedPhone) => {
    const t = data.ticket;
    const isTicketActive = !!data.is_ticket_active;
    const pMode = data.payment_mode || 'wa_biasa';
    const isGateway = pMode === 'gateway';
    const isWaBiz = pMode === 'wa_business';
    const isPaidEvent = t.event_type === 'berbayar' || Number(t.amount) > 0;

    const statusBadgeMap = {
      gratis: { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: t.status === 'disetujui' ? 'Gratis • Tiket Aktif' : 'Gratis • Menunggu Persetujuan' },
      lunas: { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Lunas • Tiket Aktif' },
      menunggu: { bg: 'bg-amber-50 text-amber-700 border-amber-200', label: isGateway ? 'Menunggu Pembayaran Gateway' : 'Menunggu Pembayaran' },
      menunggu_verifikasi: { bg: 'bg-sky-50 text-sky-700 border-sky-200', label: 'Menunggu Verifikasi Panitia' },
      ditolak: { bg: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Ditolak' },
      dibatalkan: { bg: 'bg-slate-100 text-slate-600 border-slate-200', label: 'Dibatalkan' }
    };
    const stMeta = statusBadgeMap[t.payment_status] || statusBadgeMap.menunggu;

    container.innerHTML = `
      <!-- STATUS & RINGKASAN TIKET -->
      <div class="bg-white rounded-[24px] p-5 border border-[#E6E9F2] shadow-sm flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-[11px] font-mono font-bold text-slate-500">${escapeHtml(t.registration_code)}</span>
          <span class="px-3 py-1 rounded-full text-[11px] font-black border ${stMeta.bg}">${stMeta.label}</span>
        </div>

        <div>
          <h2 class="text-base sm:text-lg font-black text-slate-900 leading-snug">${escapeHtml(t.event_title)}</h2>
          <p class="text-xs text-slate-500 mt-1">
            ${escapeHtml(formatDateRange(t.event_date, t.end_date || t.event_date))}
            ${t.start_time ? ' • ' + escapeHtml(String(t.start_time).slice(0, 5)) : ''}
            • ${escapeHtml(t.event_location || org?.meta?.campus || org?.labels?.institution_label || 'Sekretariat')}
          </p>
        </div>

        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100 text-xs">
          <div>
            <span class="text-[10px] font-bold uppercase text-slate-400 block">Nama Peserta</span>
            <span class="font-bold text-slate-800">${escapeHtml(t.participant_name || '-')}</span>
          </div>
          <div>
            <span class="text-[10px] font-bold uppercase text-slate-400 block">Biaya</span>
            <span class="font-black text-primary">${isPaidEvent ? 'Rp ' + Number(t.amount).toLocaleString('id-ID') : 'Gratis'}</span>
          </div>
        </div>
      </div>

      ${isTicketActive ? `
        <!-- E-TICKET QR CODE AKTIF -->
        <div class="bg-white rounded-[24px] p-6 border-2 border-emerald-200 shadow-sm flex flex-col items-center text-center gap-3" id="printable-eticket">
          <div class="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black uppercase tracking-wider">
            E-Ticket Resmi • Siap Scan di Lokasi
          </div>
          <div id="eticket-qr-box" class="p-3 bg-white rounded-2xl border border-slate-200 shadow-xs"></div>
          <p class="text-xs font-mono font-bold text-slate-700">${escapeHtml(t.registration_code)}</p>
          ${t.receipt_no ? `<p class="text-[11px] text-slate-500">No. Kwitansi: <span class="font-mono font-bold">${escapeHtml(t.receipt_no)}</span></p>` : ''}
          ${t.checked_in_at ? `
            <div class="w-full p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
              Sudah Check-In pada ${escapeHtml(t.checked_in_at)}
            </div>
          ` : `
            <p class="text-[11px] text-slate-500 max-w-xs">Tunjukkan QR Code ini kepada panitia di meja registrasi saat acara berlangsung.</p>
          `}
          <button type="button" id="btn-print-eticket" class="mt-1 h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-2 active:scale-95 transition">
            <i data-lucide="printer" class="w-4 h-4"></i>
            <span>Cetak / Simpan PDF Tiket</span>
          </button>
        </div>
      ` : ''}

      ${(!isTicketActive && isPaidEvent && t.payment_status !== 'ditolak' && t.payment_status !== 'dibatalkan') ? `
        <!-- PANEL PEMBAYARAN SESUAI 3 MODE ORGANISASI -->
        <div class="bg-white rounded-[24px] p-5 border border-[#E6E9F2] shadow-sm flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-black text-slate-900">Selesaikan Pembayaran</h3>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              isGateway ? 'bg-blue-50 text-blue-700' : (isWaBiz ? 'bg-purple-50 text-purple-700' : 'bg-emerald-50 text-emerald-700')
            }">
              ${isGateway ? 'QRIS Instan' : (isWaBiz ? 'WA Business API' : 'WhatsApp Biasa')}
            </span>
          </div>

          ${isGateway ? `
            <div class="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
              Pembayaran diproses otomatis via <strong>QRIS</strong> (semua E-Wallet &amp; M-Banking). E-Ticket QR Anda langsung aktif seketika setelah pembayaran lunas.
            </div>
            <div id="event-qris-box" class="hidden flex-col items-center gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/60 text-center">
              <div id="event-qris-img-wrap" class="p-2.5 bg-white rounded-2xl border border-slate-200 shadow-xs w-52 h-52 flex items-center justify-center"></div>
              <p class="text-[11px] text-slate-600 font-medium">Scan QRIS di atas lalu tekan <strong>Cek Status Bayar</strong> atau tunggu verifikasi otomatis.</p>
              <button type="button" id="btn-check-event-qris" class="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                <span>Cek Status Pembayaran QRIS</span>
              </button>
            </div>
            <button type="button" id="btn-pay-event-gateway" class="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-95 transition">
              <i data-lucide="qr-code" class="w-4 h-4"></i>
              <span>Tampilkan QRIS Pembayaran</span>
            </button>
          ` : `
            ${data.bank_info ? `
              <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <span class="text-[10px] font-bold uppercase text-slate-400 block mb-1">Rekening / E-Wallet Resmi</span>
                <pre class="font-sans whitespace-pre-wrap font-semibold text-slate-800">${escapeHtml(data.bank_info)}</pre>
              </div>
            ` : ''}

            ${data.manual_qris_image ? `
              <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col items-center gap-2">
                <span class="text-[10px] font-bold uppercase text-slate-400">Scan QRIS Resmi Organisasi</span>
                <img src="${escapeHtml(resolvePhotoUrl(data.manual_qris_image))}" alt="QRIS" class="w-48 h-48 object-contain rounded-xl bg-white p-2 border border-slate-200">
              </div>
            ` : ''}

            ${t.proof_path ? `
              <div class="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 font-semibold flex items-center justify-between gap-2">
                <span>Bukti bayar sudah diunggah. Menunggu verifikasi panitia.</span>
                <a href="${escapeHtml(secureFileUrl(t.proof_path))}" target="_blank" class="underline font-bold">Lihat</a>
              </div>
            ` : ''}

            ${isWaBiz ? `
            <form id="form-upload-event-proof" class="flex flex-col gap-2.5 pt-2 border-t border-slate-100">
              <label class="text-xs font-bold text-slate-700">Unggah Bukti Transfer / QRIS *</label>
              <input type="file" id="event-proof-file" accept="image/jpeg,image/png,image/webp,application/pdf" required
                class="text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-primary file:text-white">
              <button type="submit" id="btn-upload-event-proof" class="w-full h-11 rounded-xl bg-primary text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
                <i data-lucide="upload" class="w-4 h-4"></i>
                <span>Kirim Bukti Pembayaran</span>
              </button>
            </form>
            ` : `
            <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 leading-relaxed">
              Setelah transfer, tekan tombol WhatsApp di bawah lalu <strong>lampirkan foto bukti transfer langsung di chat</strong>. Tidak perlu mengunggah apa pun di aplikasi.
            </div>
            `}

            <a href="${escapeHtml(data.whatsapp_url)}" target="_blank" rel="noopener"
              class="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition">
              <i class="bi bi-whatsapp text-sm"></i>
              <span>${isWaBiz ? 'Konfirmasi via WhatsApp Pengurus' : 'Kirim Bukti Bayar via WhatsApp'}</span>
            </a>

            ${isWaBiz ? `
              <p class="text-[11px] text-purple-700 bg-purple-50 border border-purple-200 rounded-xl p-2.5">
                Mode <strong>WA Business API</strong> aktif: E-Ticket QR & kwitansi akan dikirim otomatis ke WhatsApp Anda setelah panitia memverifikasi pembayaran.
              </p>
            ` : ''}
          `}
        </div>
      ` : ''}

      ${t.payment_status === 'ditolak' ? `
        <div class="bg-rose-50 rounded-[20px] p-4 border border-rose-200 text-xs text-rose-900">
          <strong>Alasan Penolakan:</strong> ${escapeHtml(t.reject_reason || 'Bukti pembayaran tidak valid.')}
        </div>
      ` : ''}
    `;

    refreshIcons(container);

    // Render QR Code jika tiket aktif
    if (isTicketActive && data.qr_payload) {
      const qrBox = document.getElementById('eticket-qr-box');
      if (qrBox) {
        try {
          await ensureQrGeneratorScript();
          const qr = window.qrcode(0, 'M');
          qr.addData(data.qr_payload);
          qr.make();
          qrBox.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2 });
        } catch {
          qrBox.innerHTML = `<p class="text-[11px] font-mono break-all">${escapeHtml(data.qr_payload)}</p>`;
        }
      }
    }

    document.getElementById('btn-print-eticket')?.addEventListener('click', () => window.print());

    // Upload bukti manual (wa_biasa / wa_business)
    document.getElementById('form-upload-event-proof')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fileEl = document.getElementById('event-proof-file');
      if (!fileEl?.files?.length) return;
      const btn = document.getElementById('btn-upload-event-proof');
      if (btn) { btn.disabled = true; btn.textContent = 'Mengunggah...'; }

      try {
        const fd = new FormData();
        fd.append('registration_code', regCode);
        fd.append('phone', savedPhone || '');
        fd.append('proof', fileEl.files[0]);
        const res = await fetch('api/index.php?action=event-upload-proof', { method: 'POST', body: fd });
        const upData = await res.json();
        if (!res.ok || !upData?.success) throw new Error(upData?.message || 'Gagal mengunggah bukti');
        showToast(upData.message, 'success');
        loadTicket(savedPhone);
      } catch (err) {
        showToast(err.message || 'Gagal mengunggah bukti', 'error');
        if (btn) { btn.disabled = false; btn.textContent = 'Kirim Bukti Pembayaran'; }
      }
    });

    // Gateway payment (QRIS Kustom Ormawa 2.0)
    let _eventMidtransOrderId = regCode;
    const checkEventQrisStatus = async (manual = false) => {
      try {
        const chkRes = await fetch('api/index.php?action=payment-gateway-check-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'event', registration_code: regCode, midtrans_order_id: _eventMidtransOrderId })
        });
        const chk = await chkRes.json();
        if (chk?.settled) {
          showToast(chk.message || 'Pembayaran QRIS berhasil & QR Tiket aktif!', 'success');
          loadTicket(savedPhone);
          return true;
        } else if (manual) {
          showToast(chk?.message || 'Pembayaran QRIS belum terdeteksi lunas', 'info');
        }
      } catch (_) {
        if (manual) showToast('Gagal memeriksa status pembayaran', 'error');
      }
      return false;
    };

    document.getElementById('btn-check-event-qris')?.addEventListener('click', () => checkEventQrisStatus(true));

    document.getElementById('btn-pay-event-gateway')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-pay-event-gateway');
      const box = document.getElementById('event-qris-box');
      const wrap = document.getElementById('event-qris-img-wrap');
      if (btn) { btn.disabled = true; btn.textContent = 'Membuat QRIS...'; }
      try {
        const token = authStore.getToken();
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch('api/index.php?action=payment-gateway-qris', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            type: 'event',
            registration_code: regCode,
            phone: (sessionStorage.getItem(`ev_verify_type_${regCode}`) || 'phone') === 'phone' ? savedPhone : ''
          })
        });
        const gw = await res.json();
        if (!res.ok || !gw?.success) {
          if (gw?.fallback_snap) {
            const gwLabel = gw?.provider === 'doku' ? 'DOKU Checkout' : 'Midtrans Snap';
            if (btn) btn.textContent = `Membuka ${gwLabel}...`;
            await openMidtransSnapFallback({
              type: 'event',
              orderCode: regCode,
              phone: (sessionStorage.getItem(`ev_verify_type_${regCode}`) || 'phone') === 'phone' ? savedPhone : '',
              headers,
              onSettled: () => checkEventQrisStatus(true),
              onPending: () => checkEventQrisStatus(false),
              onError: (e) => showToast(e?.message || `Pembayaran ${gwLabel} gagal`, 'error')
            });
            if (btn) { btn.disabled = false; btn.textContent = `Bayar via ${gwLabel}`; }
            return;
          }
          throw new Error(gw?.message || 'Gagal membuat QRIS pembayaran');
        }

        if (gw.already_paid) {
          showToast('Pembayaran sudah lunas!', 'success');
          loadTicket(savedPhone);
          return;
        }

        if (box && wrap && (gw.qr_string || gw.qr_url)) {
          _eventMidtransOrderId = gw.midtrans_order_id || regCode;
          box.classList.remove('hidden');
          box.classList.add('flex');
          await renderQrisSvg(wrap, gw.qr_string, gw.qr_url);
          if (btn) btn.classList.add('hidden');
          const poll = setInterval(async () => {
            if (!document.getElementById('event-qris-box')) { clearInterval(poll); return; }
            const done = await checkEventQrisStatus(false);
            if (done) clearInterval(poll);
          }, 4000);
        } else {
          throw new Error('URL gambar QRIS tidak tersedia dari Midtrans');
        }
      } catch (err) {
        showToast(err.message || 'Gagal memproses QRIS', 'error');
        if (btn) { btn.disabled = false; btn.textContent = 'Tampilkan QRIS Pembayaran'; }
      }
    });
  };

  loadTicket();
}

// ─────────────────────────────────────────────
// EVENT LISTENERS UNTUK EVENTS VIEW
// ─────────────────────────────────────────────
export function attachEventsListeners(org) {
  const events = org.events || [];

  // 1. Live Countdown Timer
  const timerGrid = document.getElementById('countdown-timer-grid');
  if (timerGrid) {
    const targetIso = timerGrid.dataset.target;
    startCountdown(targetIso);
  }

  // 2. Kalender Navigation Listeners
  const prevBtn = document.getElementById('btn-cal-prev');
  const nextBtn = document.getElementById('btn-cal-next');
  const todayBtn = document.getElementById('btn-cal-today');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      _calMonth--;
      if (_calMonth < 0) {
        _calMonth = 11;
        _calYear--;
      }
      updateCalendarUI(events);
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      _calMonth++;
      if (_calMonth > 11) {
        _calMonth = 0;
        _calYear++;
      }
      updateCalendarUI(events);
    });
  }

  if (todayBtn) {
    todayBtn.addEventListener('click', () => {
      const now = new Date();
      _calYear = now.getFullYear();
      _calMonth = now.getMonth();
      updateCalendarUI(events);
    });
  }

  // Bind klik tanggal dengan event
  bindCalendarDayEvents();

  // 3. Filter Tab Kegiatan
  const filterTabs = document.querySelectorAll('.event-filter-tab');
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTabs.forEach(t => {
        t.classList.remove('bg-primary', 'text-primary-contrast', 'border-primary');
        t.classList.add('bg-white', 'text-slate-600', 'border-[#E6E9F2]');
      });
      tab.classList.add('bg-primary', 'text-primary-contrast', 'border-primary');
      tab.classList.remove('bg-white', 'text-slate-600', 'border-[#E6E9F2]');

      const filter = tab.dataset.filter || 'all';
      const container = document.getElementById('events-list-container');
      if (container) {
        container.innerHTML = renderEventsList(events, filter);
        applyStagger(container, '[data-event-card]', { delayStep: 40 });
        bindEventCardSharedClicks(container);
        // Fallback timeout: pastikan kartu terlihat jika animasi stagger gagal
        setTimeout(() => {
          container.querySelectorAll('.ormawa-stagger-item').forEach(el => {
            el.classList.remove('ormawa-stagger-item');
            el.style.opacity = '1';
            el.style.transform = 'none';
          });
        }, 2000);
        document.getElementById('btn-reset-event-filter')?.addEventListener('click', () => {
          document.querySelector('.event-filter-tab[data-filter="all"]')?.click();
        });
      }
    });
  });

  const eventsContainer = document.getElementById('events-list-container');
  if (eventsContainer) {
    applyStagger(eventsContainer, '[data-event-card]', { delayStep: 40 });
    bindEventCardSharedClicks(eventsContainer);
    // Fallback: pastikan kartu event terlihat di semua viewport.
    // Jika animasi stagger tidak selesai (bug browser/GPU di desktop),
    // opacity tetap 0. Timeout ini menghapus class setelah animasi seharusnya selesai.
    setTimeout(() => {
      eventsContainer.querySelectorAll('.ormawa-stagger-item').forEach(el => {
        el.classList.remove('ormawa-stagger-item');
        el.style.opacity = '1';
        el.style.transform = 'none';
      });
    }, 2000);
  }
  bindEventCardSharedClicks(document);
}

function bindEventCardSharedClicks(root = document) {
  root.querySelectorAll('[data-event-card]').forEach(card => {
    if (card.dataset.sharedBound) return;
    card.dataset.sharedBound = '1';
    card.addEventListener('click', (e) => {
      e.preventDefault();
      const id = card.dataset.id;
      if (!id) return;
      const coverEl = card.querySelector(`[data-shared-cover="event-cover-${id}"]`);
      const titleEl = card.querySelector(`[data-shared-title="event-title-${id}"]`);
      navigateWithSharedElement(`#/kegiatan/${id}`, [
        { el: coverEl, name: `event-cover-${id}` },
        { el: titleEl, name: `event-title-${id}` }
      ]);
    });
  });
}

function updateCalendarUI(events) {
  const titleEl = document.getElementById('cal-month-title');
  const gridEl = document.getElementById('calendar-grid-container');

  if (titleEl) {
    titleEl.textContent = `${getMonthName(_calMonth)} ${_calYear}`;
  }
  if (gridEl) {
    gridEl.innerHTML = renderCalendarGrid(events, _calYear, _calMonth);
    bindCalendarDayEvents();
  }
}

function bindCalendarDayEvents() {
  const eventDays = document.querySelectorAll('.cal-event-day');
  eventDays.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const eventId = btn.dataset.eventId;
      if (eventId) {
        window.location.hash = `#/kegiatan/${eventId}`;
      }
    });
  });
}

function startCountdown(targetIso) {
  if (_countdownTimer) {
    clearInterval(_countdownTimer);
  }

  if (!targetIso) return;

  const targetDate = new Date(targetIso).getTime();
  if (isNaN(targetDate)) return;

  function update() {
    const now = new Date().getTime();
    const diff = targetDate - now;

    const daysEl = document.getElementById('cd-days');
    const hoursEl = document.getElementById('cd-hours');
    const minEl = document.getElementById('cd-minutes');
    const secEl = document.getElementById('cd-seconds');

    if (!daysEl || !hoursEl || !minEl || !secEl) {
      if (_countdownTimer) clearInterval(_countdownTimer);
      return;
    }

    if (isNaN(diff) || diff <= 0) {
      daysEl.textContent = '00';
      hoursEl.textContent = '00';
      minEl.textContent = '00';
      secEl.textContent = '00';
      return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    daysEl.textContent = String(days).padStart(2, '0');
    hoursEl.textContent = String(hours).padStart(2, '0');
    minEl.textContent = String(minutes).padStart(2, '0');
    secEl.textContent = String(seconds).padStart(2, '0');
  }

  update();
  _countdownTimer = setInterval(update, 1000);
}

// ─────────────────────────────────────────────
// EVENT LISTENERS UNTUK EVENT DETAIL VIEW
// ─────────────────────────────────────────────
export function attachEventDetailListeners(org) {
  const registerBtn = document.getElementById('btn-register-event');
  const shareBtn = document.getElementById('btn-share-event');
  const lookupBtn = document.getElementById('btn-lookup-ticket-detail');

  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const title = document.querySelector('h1')?.innerText || 'Kegiatan Ormawa';
      await shareContent({
        title,
        text: `Ikuti kegiatan: ${title}`,
        url: window.location.href
      });
    });
  }

  if (lookupBtn) {
    lookupBtn.addEventListener('click', () => {
      const evId = Number(lookupBtn.dataset.eventId || 0);
      openTicketLookupModal(evId);
    });
  }

  if (registerBtn) {
    registerBtn.addEventListener('click', () => {
      const currentHash = window.location.hash;
      const eventId = currentHash.replace('#/kegiatan/', '').split('/')[0];
      window.location.hash = `#/kegiatan/${eventId}/daftar`;
    });
  }
}

function openTicketLookupModal(eventId = 0) {
  const isMemberLoggedIn = authStore.isAuthenticated();
  const contentHtml = `
    <div class="flex flex-col gap-3.5 pb-2">
      <p class="text-xs text-slate-500 leading-relaxed">
        Masukkan <strong>Nomor WhatsApp / Telepon lengkap</strong> yang Anda gunakan saat mendaftar untuk membuka kembali E-Ticket QR atau melanjutkan pembayaran.
      </p>

      <form id="form-lookup-ticket" class="flex gap-2">
        <input type="tel" id="input-lookup-phone" placeholder="Contoh: 081281865275" ${isMemberLoggedIn ? '' : 'required'}
          class="flex-1 h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary">
        <button type="submit" id="btn-submit-lookup"
          class="h-11 px-4 rounded-xl bg-primary text-white text-xs font-bold shrink-0 active:scale-95 transition">
          Cari Tiket
        </button>
      </form>

      <div id="ticket-lookup-results" class="flex flex-col gap-2 max-h-72 overflow-y-auto">
        ${isMemberLoggedIn ? `<div class="p-4 text-center text-xs text-slate-400">Memuat tiket akun Anda...</div>` : ''}
      </div>
    </div>
  `;

  bottomSheet.open({
    title: 'Buka Tiket Event Saya',
    subtitle: 'Cari menggunakan nomor WhatsApp terdaftar',
    content: contentHtml
  });

  const runLookup = async (phone = '') => {
    const resBox = document.getElementById('ticket-lookup-results');
    if (!resBox) return;
    resBox.innerHTML = `<div class="p-4 text-center text-xs text-slate-400">Mencari tiket...</div>`;

    try {
      const res = await fetch('api/index.php?action=event-ticket-lookup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, event_id: eventId })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Gagal mencari tiket');
      }

      const list = data.tickets || [];
      if (!list.length) {
        resBox.innerHTML = `
          <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            Tidak ditemukan tiket untuk data tersebut. Pastikan nomor WhatsApp yang dimasukkan sesuai saat pendaftaran.
          </div>
        `;
        return;
      }

      resBox.innerHTML = list.map(t => {
        const isActive = t.payment_status === 'lunas' || (t.payment_status === 'gratis' && t.status === 'disetujui');
        const badgeCls = isActive
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : (t.payment_status === 'ditolak' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-700 border-amber-200');
        const statusText = isActive ? 'Tiket Aktif' : (t.payment_status || 'Menunggu').replace('_', ' ').toUpperCase();
        return `
          <button type="button" class="btn-open-found-ticket w-full text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-primary/50 hover:bg-slate-50 transition flex items-center justify-between gap-2"
            data-code="${escapeHtml(t.registration_code)}">
            <div class="min-w-0">
              <p class="text-xs font-black text-slate-900 truncate">${escapeHtml(t.event_title)}</p>
              <p class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(t.participant_name)} • <span class="font-mono">${escapeHtml(t.registration_code)}</span></p>
            </div>
            <span class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black border ${badgeCls}">${statusText}</span>
          </button>
        `;
      }).join('');

      resBox.querySelectorAll('.btn-open-found-ticket').forEach(btn => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.code;
          if (phone) sessionStorage.setItem(`ev_phone_${code}`, phone);
          bottomSheet.close();
          window.location.hash = `#/kegiatan/tiket/${code}`;
        });
      });
    } catch (err) {
      resBox.innerHTML = `<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">${escapeHtml(err.message)}</div>`;
    }
  };

  if (isMemberLoggedIn) {
    runLookup('');
  }

  document.getElementById('form-lookup-ticket')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const phone = document.getElementById('input-lookup-phone')?.value.trim() || '';
    runLookup(phone);
  });
}
