/**
 * Ormawa 2.0 - Member Card View (#/anggota/kartu)
 * Mendukung orientasi ganda & Fitur Kartu Interaktif 3D Flip (Dua Sisi):
 * - Halaman Depan: Hanya berisi informasi biodata lengkap anggota
 * - Halaman Belakang (Saat Ditekan/Flip): Menampilkan QR Code resmi, jabatan, dan nama organisasi
 * - Nama Instansi/Universitas font dinamis (mengecil otomatis jika panjang)
 */
import { auth } from '../../core/auth-store.js';
import { escapeHtml, getInitials, copyText, resolvePhotoUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { refreshIcons } from '../../core/icons.js';
import { getAcademicLabels } from '../../core/education-presets.js';

let _activeOrientation = 'horizontal'; // 'horizontal' | 'vertical'
let _isFlipped = false;

function getCampusFontClass(text, isHorizontal = true) {
  const len = (text || '').length;
  if (isHorizontal) {
    if (len > 40) return 'text-[7.5px] leading-[10px]';
    if (len > 28) return 'text-[9px] leading-tight';
    if (len > 18) return 'text-[10px] leading-tight';
    return 'text-[11px] leading-tight';
  } else {
    if (len > 40) return 'text-[8px] leading-[11px]';
    if (len > 28) return 'text-[9.5px] leading-tight';
    if (len > 18) return 'text-[11px] leading-tight';
    return 'text-[12px] leading-tight';
  }
}

function getOrgTitleFontClass(text, isHorizontal = true) {
  const len = (text || '').length;
  if (isHorizontal) {
    if (len > 48) return 'text-[8.5px] leading-tight';
    if (len > 34) return 'text-[9.5px] leading-tight';
    if (len > 22) return 'text-[10.5px] leading-tight';
    return 'text-[11px] sm:text-[12px] leading-tight';
  } else {
    if (len > 48) return 'text-[9px] leading-tight';
    if (len > 34) return 'text-[10px] leading-tight';
    if (len > 22) return 'text-[11px] leading-tight';
    return 'text-[12px] leading-tight';
  }
}

export function renderMemberCardView(org) {
  const member = auth.getMember();
  if (!member) return '';

  const acad = getAcademicLabels(org);
  const shortName = org.meta?.shortName || 'Organisasi';
  const orgName = org.meta?.name || acad.org_type_label;
  const initials = getInitials(member.name || 'A');
  const period = member.period || '2025/2026';
  const campus = org.meta?.campus || acad.institution_label;

  // SVG QR Code generator inline
  const qrData = encodeURIComponent(`ORMAWA2.0:${member.id}:${member.nim || ''}`);
  const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${qrData}&color=1e293b`;

  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-7 pt-3 lg:pt-6 pb-8 gap-4 lg:max-w-2xl lg:mx-auto" id="member-card-root">

      <!-- PENGATUR ORIENTASI KARTU -->
      <div class="flex items-center justify-between bg-white rounded-2xl p-1.5 border border-[#E6E9F2] shadow-2xs gap-2">
        <span class="text-[11px] sm:text-[12px] font-bold text-slate-700 pl-2 flex items-center gap-1.5 shrink-0">
          <i data-lucide="proportions" class="text-primary w-4 h-4"></i>
          Orientasi
        </span>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" id="btn-orient-horizontal"
            class="px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-[12px] font-bold transition flex items-center gap-1.5 cursor-pointer
              ${_activeOrientation === 'horizontal' ? 'bg-primary text-primary-contrast shadow-xs' : 'text-slate-600 hover:bg-slate-100'}">
            <i data-lucide="credit-card" class="w-3.5 h-3.5"></i>
            <span>Horizontal</span>
          </button>
          <button type="button" id="btn-orient-vertical"
            class="px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-[12px] font-bold transition flex items-center gap-1.5 cursor-pointer
              ${_activeOrientation === 'vertical' ? 'bg-primary text-primary-contrast shadow-xs' : 'text-slate-600 hover:bg-slate-100'}">
            <i data-lucide="badge" class="w-3.5 h-3.5"></i>
            <span>Vertikal</span>
          </button>
        </div>
      </div>

      <!-- PETUNJUK INTERAKTIF KETUK KARTU -->
      <div class="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-slate-500 py-0.5">
        <i data-lucide="mouse-pointer-click" class="w-3.5 h-3.5 text-primary"></i>
        <span>Ketuk kartu untuk melihat QR Code & Jabatan</span>
      </div>

      <!-- KARTU DIGITAL CONTAINER (3D FLIP CARD) -->
      <div class="w-full flex justify-center py-1">
        ${renderCardBody({ org, member, shortName, orgName, initials, period, campus, qrApiUrl, orientation: _activeOrientation })}
      </div>

      <!-- KETERANGAN UKURAN STANDAR -->
      <div class="flex items-center justify-between px-2 text-[12px] text-slate-400 font-medium">
        <span>Standar CR80</span>
        <span id="card-dimension-badge">${_activeOrientation === 'horizontal' ? '85,6 mm × 53,98 mm' : '53,98 mm × 85,6 mm'}</span>
      </div>

      <!-- KETERANGAN KEASLIAN -->
      <div class="p-3.5 rounded-2xl bg-white border border-[#E6E9F2] text-[12px] text-slate-600 flex items-start gap-2.5 shadow-2xs">
        <i data-lucide="badge-check" class="text-primary text-base shrink-0 mt-0.5"></i>
        <p class="leading-relaxed">
          Kartu Tanda Anggota digital ini sah dan berlaku resmi untuk verifikasi presensi acara, kegiatan internal, dan inventaris organisasi.
        </p>
      </div>

      <!-- TOMBOL AKSI SIMPAN -->
      <div class="flex flex-col gap-2.5 pt-1">
        <button type="button" id="btn-download-pdf-card"
          class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
          <i data-lucide="download" class="text-base"></i>
          <span>Simpan Kartu (PDF / Cetak)</span>
        </button>
        <button type="button" id="btn-share-card"
          class="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition">
          <i data-lucide="share-2" class="text-sm"></i>
          <span>Bagikan Tautan KTA</span>
        </button>
      </div>

    </div>
  `;
}

function renderCardBody({ org, member, shortName, orgName, initials, period, campus, qrApiUrl, orientation }) {
  const campusFontClass = getCampusFontClass(campus, orientation === 'horizontal');
  const orgTitleText = `${shortName} • ${orgName}`;
  const orgTitleFontClass = getOrgTitleFontClass(orgTitleText, orientation === 'horizontal');

  if (orientation === 'horizontal') {
    // HORIZONTAL (85.6 mm x 53.98 mm -> Ratio ~1.586)
    return `
      <div class="w-full max-w-md mx-auto" style="perspective: 1200px; -webkit-perspective: 1200px;">
        <div id="card-flip-inner"
          role="button"
          tabindex="0"
          data-no-fx="1"
          aria-label="Ketuk untuk membalik kartu anggota"
          class="w-full relative cursor-pointer select-none"
          style="transform-style: preserve-3d; -webkit-transform-style: preserve-3d; transition: transform 0.6s cubic-bezier(0.4, 0, 0.2, 1); -webkit-transition: -webkit-transform 0.6s cubic-bezier(0.4, 0, 0.2, 1); touch-action: manipulation; -webkit-tap-highlight-color: transparent; transform: ${_isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'}; -webkit-transform: ${_isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'};"
          title="Ketuk untuk membalik kartu">

          <!-- ════ SISI DEPAN: HANYA BIODATA ════ -->
          <div class="card-face-front relative w-full min-h-[214px] sm:min-h-[235px] flex flex-col rounded-[22px] shadow-xl ${_isFlipped ? 'pointer-events-none z-0' : 'z-10'}"
            style="aspect-ratio: 85.6 / 53.98; backface-visibility: hidden; -webkit-backface-visibility: hidden; transform: rotateY(0deg) translateZ(1px); -webkit-transform: rotateY(0deg) translateZ(1px);">
            <div class="relative flex-1 w-full rounded-[22px] bg-gradient-to-br from-primary via-primary to-slate-900 text-primary-contrast p-3.5 sm:p-4 flex flex-col justify-between border border-white/20 overflow-hidden">

              <!-- Watermark ornament -->
              <div class="absolute -right-12 -bottom-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none"></div>
              <div class="absolute -left-10 -top-10 w-36 h-36 rounded-full bg-white/5 pointer-events-none"></div>

              <!-- Header Sisi Depan: Instansi Kampus & Status Aktif -->
              <div class="flex items-center justify-between relative z-10 border-b border-white/15 pb-2">
                <div class="flex items-center gap-2 min-w-0 pr-2">
                  <div class="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center font-black text-xs border border-white/25 shrink-0">
                    <i data-lucide="graduation-cap" class="w-4 h-4 text-white"></i>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="text-[11px] sm:text-[12px] font-black uppercase tracking-wider truncate text-white leading-tight">KARTU ANGGOTA</div>
                    <div class="${campusFontClass} text-white/80 uppercase tracking-wider font-semibold truncate mt-0.5">${escapeHtml(campus)}</div>
                  </div>
                </div>
                <span class="px-2 sm:px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] sm:text-[11px] font-extrabold tracking-wider uppercase border border-white/25 shrink-0">
                  AKTIF
                </span>
              </div>

              <!-- Isi Utama Sisi Depan: Foto + Biodata Pribadi -->
              <div class="flex items-center gap-3 sm:gap-3.5 py-1.5 relative z-10 flex-1 min-h-0">
                <!-- Foto Anggota -->
                <div class="w-14 h-[72px] sm:w-16 sm:h-20 rounded-xl bg-white text-slate-900 flex items-center justify-center font-black text-lg sm:text-xl shadow-md border border-white/30 shrink-0 overflow-hidden">
                  ${member.photo ? `<img src="${escapeHtml(resolvePhotoUrl(member.photo))}" class="w-full h-full object-cover">` : initials}
                </div>

                <!-- Biodata Lengkap -->
                <div class="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
                  <div class="text-[14px] sm:text-[15px] font-black leading-tight text-white truncate">${escapeHtml(member.name)}</div>
                  <div class="text-[11px] sm:text-[12px] text-white/85 font-mono font-semibold truncate">${escapeHtml(member.id)} ${member.nim ? `· ${escapeHtml(member.nim)}` : ''}</div>
                  <div class="text-[10px] sm:text-[10.5px] text-white/75 font-medium truncate mt-0.5">${escapeHtml(member.faculty || '')}</div>
                  <div class="text-[9.5px] sm:text-[10px] text-white/65 truncate">${escapeHtml(member.major || '')}</div>
                </div>
              </div>

              <!-- Footer Sisi Depan: Petunjuk Flip & Periode -->
              <div class="flex items-center justify-between gap-2 pt-2 border-t border-white/15 relative z-10 text-[10px] sm:text-[11px] text-white/75">
                <span class="flex items-center gap-1 font-semibold text-white/90 min-w-0 truncate">
                  <i data-lucide="rotate-cw" class="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0"></i>
                  <span class="truncate">Ketuk untuk QR &amp; Jabatan</span>
                </span>
                <span class="font-bold text-white tracking-wider shrink-0">PERIODE ${escapeHtml(period)}</span>
              </div>

            </div>
          </div>

          <!-- ════ SISI BELAKANG: QR CODE, JABATAN, & NAMA ORGANISASI ════ -->
          <div class="card-face-back absolute inset-0 w-full h-full flex flex-col rounded-[22px] shadow-xl ${_isFlipped ? 'z-10' : 'pointer-events-none z-0'}"
            style="backface-visibility: hidden; -webkit-backface-visibility: hidden; transform: rotateY(180deg) translateZ(1px); -webkit-transform: rotateY(180deg) translateZ(1px);">
            <div class="relative flex-1 w-full rounded-[22px] bg-gradient-to-br from-slate-900 via-primary to-slate-950 text-primary-contrast p-3.5 sm:p-4 flex flex-col justify-between border border-white/25 overflow-hidden">

              <!-- Background Ornament -->
              <div class="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-white/5 pointer-events-none"></div>

              <!-- Header Sisi Belakang: Logo & Nama Organisasi -->
              <div class="flex items-center justify-between gap-2 relative z-10 border-b border-white/15 pb-2">
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  <div class="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center font-black text-xs border border-white/25 shrink-0 overflow-hidden">
                    ${org.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" class="w-full h-full object-cover" alt="Logo">` : initials}
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="${orgTitleFontClass} font-black uppercase tracking-wider text-white break-words">${escapeHtml(shortName)} &bull; ${escapeHtml(orgName)}</div>
                    <div class="${campusFontClass} text-white/70 uppercase tracking-wider truncate mt-0.5">${escapeHtml(campus)}</div>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[9.5px] sm:text-[10px] font-extrabold uppercase border border-amber-400/30 shrink-0">
                  VERIFIED
                </span>
              </div>

              <!-- Isi Utama Sisi Belakang: QR Code + Jabatan Resmi -->
              <div class="flex items-center justify-between gap-2.5 sm:gap-3 py-1 relative z-10 flex-1 min-h-0">
                <!-- QR Code Resmi -->
                <div class="bg-white p-1.5 rounded-xl shadow-lg shrink-0 flex flex-col items-center">
                  <img src="${qrApiUrl}" alt="QR" class="w-14 h-14 sm:w-16 sm:h-16 rounded-md">
                  <span class="text-[7.5px] sm:text-[8px] font-mono font-bold text-slate-700 mt-0.5 tracking-tight">${escapeHtml(member.id)}</span>
                </div>

                <!-- Jabatan & Struktur Organisasi -->
                <div class="min-w-0 flex-1 flex flex-col justify-center gap-0.5 sm:gap-1 pl-0.5">
                  <span class="text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Jabatan Kepengurusan</span>
                  <div class="text-[13px] sm:text-[15px] font-black text-white leading-tight line-clamp-2">${escapeHtml(member.jabatan || 'Anggota')}</div>
                  ${member.divisi ? `
                    <div class="text-[10.5px] sm:text-[11px] font-bold text-white/85 flex items-center gap-1 truncate">
                      <i data-lucide="layers" class="w-3 h-3 text-amber-300 shrink-0"></i>
                      <span class="truncate">${escapeHtml(member.divisi)}</span>
                    </div>
                  ` : ''}
                  <div class="text-[9px] sm:text-[9.5px] text-white/60 leading-tight mt-0.5 truncate">SK Periode ${escapeHtml(period)}</div>
                </div>
              </div>

              <!-- Footer Sisi Belakang: Petunjuk Kembali -->
              <div class="flex items-center justify-between gap-2 pt-2 border-t border-white/15 relative z-10 text-[10px] sm:text-[11px] text-white/70">
                <span class="flex items-center gap-1 font-semibold text-white/90 min-w-0 truncate">
                  <i data-lucide="rotate-ccw" class="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0"></i>
                  <span class="truncate">Ketuk untuk kembali</span>
                </span>
                <span class="font-bold text-white/90 tracking-wider font-mono shrink-0">${escapeHtml(member.nim || '')}</span>
              </div>

            </div>
          </div>

        </div>
      </div>
    `;
  }

  // ══════════════════════════════════════════════════
  // VERTIKAL (53.98 mm x 85.6 mm -> Ratio ~0.6306)
  // ══════════════════════════════════════════════════
  return `
    <div class="w-full max-w-[290px] sm:max-w-[300px] mx-auto" style="perspective: 1200px; -webkit-perspective: 1200px;">
      <div id="card-flip-inner"
        role="button"
        tabindex="0"
        data-no-fx="1"
        aria-label="Ketuk untuk membalik kartu anggota"
        class="w-full relative cursor-pointer select-none"
        style="transform-style: preserve-3d; -webkit-transform-style: preserve-3d; transition: transform 0.6s cubic-bezier(0.4, 0, 0.2, 1); -webkit-transition: -webkit-transform 0.6s cubic-bezier(0.4, 0, 0.2, 1); touch-action: manipulation; -webkit-tap-highlight-color: transparent; transform: ${_isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'}; -webkit-transform: ${_isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'};"
        title="Ketuk untuk membalik kartu">

        <!-- ════ SISI DEPAN VERTIKAL: HANYA BIODATA ════ -->
        <div class="card-face-front relative w-full min-h-[465px] flex flex-col rounded-[24px] shadow-xl ${_isFlipped ? 'pointer-events-none z-0' : 'z-10'}"
          style="aspect-ratio: 53.98 / 85.6; backface-visibility: hidden; -webkit-backface-visibility: hidden; transform: rotateY(0deg) translateZ(1px); -webkit-transform: rotateY(0deg) translateZ(1px);">
          <div class="relative flex-1 w-full rounded-[24px] bg-gradient-to-br from-primary via-primary to-slate-900 text-primary-contrast p-4 sm:p-5 flex flex-col justify-between items-center text-center border border-white/20 overflow-hidden">

            <!-- Watermark ornament -->
            <div class="absolute -right-16 -top-16 w-48 h-48 rounded-full bg-white/5 pointer-events-none"></div>
            <div class="absolute -left-16 -bottom-16 w-48 h-48 rounded-full bg-white/5 pointer-events-none"></div>

            <!-- Header Sisi Depan: Kampus & Status Aktif -->
            <div class="w-full flex flex-col items-center gap-1 border-b border-white/15 pb-2.5 relative z-10">
              <span class="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-wider border border-white/25">
                KARTU TANDA ANGGOTA
              </span>
              <div class="${campusFontClass} text-white/80 uppercase tracking-widest font-semibold px-2 mt-0.5 line-clamp-2">${escapeHtml(campus)}</div>
            </div>

            <!-- Isi Utama Sisi Depan: Foto & Biodata Pribadi -->
            <div class="flex flex-col items-center gap-2 py-2 relative z-10 w-full">
              <div class="w-20 h-24 rounded-2xl bg-white text-slate-900 flex items-center justify-center font-black text-2xl shadow-md border-2 border-white/40 overflow-hidden shrink-0">
                ${member.photo ? `<img src="${escapeHtml(resolvePhotoUrl(member.photo))}" class="w-full h-full object-cover">` : initials}
              </div>
              <div class="w-full px-2">
                <div class="text-[15px] font-black text-white leading-snug line-clamp-2">${escapeHtml(member.name)}</div>
                <div class="text-[12px] text-white/80 font-mono font-semibold mt-1 truncate">${escapeHtml(member.id)} ${member.nim ? `· ${escapeHtml(member.nim)}` : ''}</div>
                <div class="text-[11px] text-white/75 mt-1 font-medium truncate">${escapeHtml(member.faculty || '')}</div>
                <div class="text-[10.5px] text-white/65 truncate">${escapeHtml(member.major || '')}</div>
              </div>
            </div>

            <!-- Footer Sisi Depan: Petunjuk Flip & Periode -->
            <div class="w-full flex flex-col items-center gap-1 pt-2.5 border-t border-white/15 relative z-10">
              <span class="flex items-center gap-1 text-[11px] font-semibold text-white/90">
                <i data-lucide="rotate-cw" class="w-3.5 h-3.5"></i>
                <span>Ketuk untuk QR &amp; Jabatan</span>
              </span>
              <span class="text-[10px] text-white/60 font-bold uppercase tracking-wider">
                PERIODE ${escapeHtml(period)}
              </span>
            </div>

          </div>
        </div>

        <!-- ════ SISI BELAKANG VERTIKAL: QR CODE, JABATAN, & NAMA ORGANISASI ════ -->
        <div class="card-face-back absolute inset-0 w-full h-full flex flex-col rounded-[24px] shadow-xl ${_isFlipped ? 'z-10' : 'pointer-events-none z-0'}"
          style="backface-visibility: hidden; -webkit-backface-visibility: hidden; transform: rotateY(180deg) translateZ(1px); -webkit-transform: rotateY(180deg) translateZ(1px);">
          <div class="relative flex-1 w-full rounded-[24px] bg-gradient-to-br from-slate-900 via-primary to-slate-950 text-primary-contrast p-4 sm:p-5 flex flex-col justify-between items-center text-center border border-white/25 overflow-hidden">

            <!-- Background Ornament -->
            <div class="absolute -right-12 -bottom-12 w-44 h-44 rounded-full bg-white/5 pointer-events-none"></div>

            <!-- Header Sisi Belakang: Logo & Nama Organisasi -->
            <div class="w-full flex flex-col items-center gap-1 border-b border-white/15 pb-2 relative z-10">
              <div class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center font-black text-xs border border-white/25 shadow-xs overflow-hidden shrink-0">
                ${org.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" class="w-full h-full object-cover" alt="Logo">` : initials}
              </div>
              <div class="${orgTitleFontClass} font-black uppercase tracking-wider text-white px-1 break-words w-full">${escapeHtml(shortName)} &bull; ${escapeHtml(orgName)}</div>
              <div class="${campusFontClass} text-white/70 uppercase tracking-widest leading-tight px-2 truncate max-w-full">${escapeHtml(campus)}</div>
            </div>

            <!-- Isi Tengah Sisi Belakang: Jabatan & QR Code -->
            <div class="w-full flex flex-col items-center gap-1.5 py-1 relative z-10">
              <div class="w-full px-1">
                <span class="text-[9.5px] font-extrabold uppercase tracking-widest text-amber-300 block mb-0.5">Jabatan Kepengurusan</span>
                <span class="inline-block px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-[12px] font-black uppercase tracking-wide border border-amber-400/30 max-w-full truncate">
                  ${escapeHtml(member.jabatan || 'Anggota')}
                </span>
                ${member.divisi ? `
                  <div class="text-[10.5px] text-white/90 font-bold mt-1 truncate">${escapeHtml(member.divisi)}</div>
                ` : ''}
              </div>

              <!-- QR Code Besar -->
              <div class="bg-white p-1.5 rounded-2xl shadow-lg my-0.5">
                <img src="${qrApiUrl}" alt="QR" class="w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-lg">
              </div>
              <span class="text-[9px] font-mono font-bold text-white/70 tracking-wider">${escapeHtml(member.id)}</span>
            </div>

            <!-- Footer Sisi Belakang: Petunjuk Kembali -->
            <div class="w-full flex flex-col items-center gap-0.5 pt-2 border-t border-white/15 relative z-10">
              <span class="flex items-center gap-1 text-[10.5px] font-semibold text-white/90">
                <i data-lucide="rotate-ccw" class="w-3 h-3"></i>
                <span>Ketuk untuk kembali</span>
              </span>
              <span class="text-[9.5px] text-white/60 font-bold uppercase tracking-wider">
                VERIFIKASI RESMI PERIODE ${escapeHtml(period)}
              </span>
            </div>

          </div>
        </div>

      </div>
    </div>
  `;
}

export function attachMemberCardListeners(org) {
  const root = document.getElementById('member-card-root');
  if (root) refreshIcons(root);

  // Click on Card to Flip 3D (with -webkit-transform sync for iPhone/iOS Safari)
  const cardInner = document.getElementById('card-flip-inner');
  if (cardInner) {
    const toggleFlip = () => {
      _isFlipped = !_isFlipped;
      const rot = _isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
      cardInner.style.transform = rot;
      cardInner.style.webkitTransform = rot;
      const front = cardInner.querySelector('.card-face-front');
      const back = cardInner.querySelector('.card-face-back');
      if (front) {
        front.classList.toggle('pointer-events-none', _isFlipped);
        front.classList.toggle('z-0', _isFlipped);
        front.classList.toggle('z-10', !_isFlipped);
      }
      if (back) {
        back.classList.toggle('pointer-events-none', !_isFlipped);
        back.classList.toggle('z-10', _isFlipped);
        back.classList.toggle('z-0', !_isFlipped);
      }
    };

    cardInner.addEventListener('click', toggleFlip);
    cardInner.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleFlip();
      }
    });
  }

  // Toggle Horizontal
  document.getElementById('btn-orient-horizontal')?.addEventListener('click', () => {
    if (_activeOrientation !== 'horizontal') {
      _activeOrientation = 'horizontal';
      _isFlipped = false;
      const r = document.getElementById('member-card-root');
      if (r) {
        r.outerHTML = renderMemberCardView(org);
        attachMemberCardListeners(org);
      }
    }
  });

  // Toggle Vertikal
  document.getElementById('btn-orient-vertical')?.addEventListener('click', () => {
    if (_activeOrientation !== 'vertical') {
      _activeOrientation = 'vertical';
      _isFlipped = false;
      const r = document.getElementById('member-card-root');
      if (r) {
        r.outerHTML = renderMemberCardView(org);
        attachMemberCardListeners(org);
      }
    }
  });

  // Simpan / Cetak PDF
  document.getElementById('btn-download-pdf-card')?.addEventListener('click', () => {
    window.print();
    showToast('Membuka dialog cetak / simpan PDF...', 'info');
  });

  // Bagikan Kartu
  document.getElementById('btn-share-card')?.addEventListener('click', async () => {
    if (navigator.share) {
      navigator.share({
        title: 'Kartu Anggota Digital',
        text: `Kartu Tanda Anggota Resmi ${org?.meta?.shortName || 'Organisasi'}`,
        url: window.location.href
      }).catch(() => {});
    } else {
      const ok = await copyText(window.location.href);
      showToast(ok ? 'Tautan kartu telah disalin!' : 'Gagal menyalin tautan.', ok ? 'success' : 'error');
    }
  });
}
