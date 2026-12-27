/**
 * Ormawa 2.0 - Home View
 * Desain:
 * 1. Header Profil ala X.com (Twitter): Cover banner, PP logo organisasi lingkaran TANPA BORDER,
 *    nama organisasi (nickname), handle, bio, dan info kampus.
 * 2. Grid pintasan 4 kolom × 2 baris (Super-app): kotak warna merek 10%, ikon warna merek seragam, label 1 kata.
 * 3. Kegiatan Mendatang (Tanpa chip filter, kartu tanpa badge kategori).
 * 4. Pengurus Inti: kartu geser horizontal kecil, ketuk buka bottom sheet profil.
 * 5. Galeri: grid 2 kolom foto, ketuk buka fullscreen viewer (geser & swipe down to close).
 * 6. Ajakan bergabung: satu kartu putih bersih dengan satu tombol warna merek.
 * 7. Footer: nama ormawa, hak cipta, "Didukung Ormawa".
 */

import { escapeHtml, getInitials } from '../core/utils.js';
import { store } from '../core/data-store.js';
import { auth } from '../core/auth-store.js';
import { router } from '../core/router.js';
import { renderEventCard } from '../components/event-card.js';
import { renderPersonCard } from '../components/person-card.js';
import { renderEmptyState } from '../components/empty-state.js';
import { bottomSheet } from '../components/bottom-sheet.js';

let activeGalleryItemIndex = 0;
let currentGalleryList = [];

export function renderHomeView(org) {
  if (!org) return '';

  return `
    <div class="flex flex-col w-full min-w-0" id="home-view-root">

      <!-- ===== 1. HEADER PROFIL ALA X.COM (TWITTER) ===== -->
      ${renderXProfileHeader(org)}

      <!-- ===== KONTEN BERANDA DENGAN PADDING SISI 20PX (28PX DI PC) ===== -->
      <div class="flex flex-col gap-7 lg:gap-8 px-5 lg:px-7 pb-8 pt-5 lg:pt-6">

        <!-- 2. Kegiatan Mendatang (Tanpa Chip Filter & Tanpa Kategori) -->
        ${renderUpcomingEventsSection(org)}

        <!-- 4. Pengurus Inti (Kartu Geser Horizontal) -->
        ${renderLeadershipSection(org)}

        <!-- 5. Galeri (Grid 2 Kolom) -->
        ${renderGallerySection(org)}

        <!-- 6. Ajakan Bergabung (Hanya muncul jika pendaftaran dibuka) -->
        ${renderCtaJoinSection(org)}

        <!-- 7. Footer -->
        ${renderFooterSection(org)}

      </div>
    </div>
  `;
}

/* ==========================================================================
   1. HEADER PROFIL ALA X.COM (TWITTER)
   - Cover banner di atas
   - Foto profil (PP) lingkaran overlap garis cover, TANPA BORDER, berisi logo organisasi
   - Tombol aksi di sisi kanan sejajar PP
   - Nickname di bawahnya: Nama Organisasi tebal dan elegan
   - Handle (@nama), Tagline/Bio, dan info kampus ala Twitter profile
   ========================================================================== */
function renderXProfileHeader(org) {
  const name = org.meta?.name || 'Nama Organisasi';
  const shortName = org.meta?.shortName || 'Ormawa';
  const campus = org.meta?.campus || '';
  const coverImage = org.meta?.heroImage || org.meta?.bannerImage || org.meta?.banner || org.meta?.cover || '';
  const hasCover = !!coverImage;
  const bannerColor = org.branding?.bannerColor || org.branding?.primaryColor || 'var(--color-primary, #2347E0)';
  const initials = getInitials(shortName || name);
  const rawPeriod = org.periods?.[0]?.name || '';
  const periodText = !rawPeriod ? '' : (rawPeriod.toLowerCase().startsWith('periode') ? rawPeriod : `Periode ${rawPeriod}`);

  return `
    <section class="w-full bg-white border-b border-[#E6E9F2] relative" id="x-profile-header" aria-label="Profil Organisasi">
      <!-- Cover Banner 16:9 ala X.com (di PC dibatasi tinggi proporsional) -->
      <div class="w-full aspect-[16/9] lg:aspect-auto lg:h-[240px] xl:h-[260px] relative overflow-hidden z-0" style="background: ${bannerColor};">
        ${hasCover ? `
          <img src="${escapeHtml(coverImage)}" alt="Cover ${escapeHtml(name)}" class="w-full h-full object-cover">
        ` : `
          <div class="w-full h-full bg-gradient-to-r from-black/20 via-black/10 to-black/20 flex items-center justify-center">
            <span class="text-[12px] font-bold uppercase tracking-widest text-white/50">${escapeHtml(shortName)}</span>
          </div>
        `}
      </div>

      <!-- Area Profil Bawah Cover -->
      <div class="px-5 lg:px-7 pb-5 lg:pb-6 relative z-10">
        <!-- Baris PP (Lingkaran Tanpa Border, Tanpa Tombol Daftar) -->
        <div class="flex items-end justify-between -mt-10 sm:-mt-12">
          <!-- PP Logo Organisasi (Lingkaran TANPA BORDER, overlap sempurna di atas cover 16:9) -->
          <div class="w-20 h-20 sm:w-[84px] sm:h-[84px] rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-2xl shadow-md overflow-hidden shrink-0 select-none relative z-20">
            ${org.meta?.logo ? `
              <img src="${escapeHtml(org.meta.logo)}" alt="Logo ${escapeHtml(shortName)}" class="w-full h-full object-cover">
            ` : `
              <span>${initials}</span>
            `}
          </div>
        </div>

        <!-- Nama Organisasi (Tanpa Handle & Tanpa Tagline) -->
        <div class="mt-3 flex flex-col gap-0.5">
          <h1 class="text-[20px] sm:text-[22px] font-black text-slate-900 tracking-tight leading-snug">
            ${escapeHtml(name)}
          </h1>
        </div>

        <!-- Info Kampus & Periode -->
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-slate-500 font-medium mt-2.5 pt-2 border-t border-[#E6E9F2]/60">
          ${campus ? `
            <div class="flex items-center gap-1.5">
              <i data-lucide="map-pin" class="text-slate-400"></i>
              <span>${escapeHtml(campus)}</span>
            </div>
          ` : ''}
          ${periodText ? `
          <div class="flex items-center gap-1.5">
            <i data-lucide="calendar" class="text-slate-400"></i>
            <span>${escapeHtml(periodText)}</span>
          </div>` : ''}
        </div>
      </div>
    </section>
  `;
}

/* ==========================================================================
   2. KEGIATAN MENDATANG (TANPA CHIP FILTER)
   ========================================================================== */
function renderUpcomingEventsSection(org) {
  if (!store.isFeatureEnabled('events')) return '';

  const eventLabel = store.getLabel('event', 'Kegiatan');
  const allEvents  = org.events || [];
  const upcomingEvents = allEvents.filter(e => e.status === 'upcoming' || e.status === 'ongoing' || e.status === 'terbuka');
  const baseEvents = upcomingEvents.length > 0 ? upcomingEvents : allEvents;
  const displayEvents = [...baseEvents].sort((a, b) => {
    const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
    if (tB !== tA) return tB - tA;
    return Number(b.id || 0) - Number(a.id || 0);
  });

  return `
    <section class="flex flex-col gap-3.5" aria-label="Kegiatan Mendatang">
      <!-- Header Section -->
      <div class="flex items-center justify-between">
        <h2 class="text-[20px] font-bold text-[var(--color-bg-text,#0F1B3D)] tracking-tight leading-tight">
          Kegiatan Mendatang
        </h2>
        <a href="#/kegiatan"
           class="text-[13px] font-bold text-primary hover:underline flex items-center gap-1 min-h-[44px]">
          <span>Lihat semua</span>
          <i data-lucide="chevron-right" class="text-xs"></i>
        </a>
      </div>

      <!-- Horizontal Geser di HP, Grid 3 Kolom di PC -->
      <div id="events-carousel-container"
           class="flex gap-3.5 overflow-x-auto pb-2 snap-x scrollbar-none no-scrollbar lg:grid lg:grid-cols-3 lg:gap-4 lg:overflow-visible lg:pb-0"
           style="scrollbar-width: none; -ms-overflow-style: none;">
        ${displayEvents.map(ev => renderEventCard({ event: ev, mode: 'carousel' })).join('')}
      </div>
    </section>
  `;
}

/* ==========================================================================
   4. PENGURUS INTI (KARTU GESER HORIZONTAL KECIL)
   ========================================================================== */
function renderLeadershipSection(org) {
  if (!store.isFeatureEnabled('structure')) return '';

  const leadershipLabel = store.getLabel('leadership', 'Pengurus');
  const activePeriod    = org.periods?.[0];
  if (!activePeriod) return '';

  const coreMembers = [];
  activePeriod.divisions?.forEach(div => {
    div.members?.forEach(m => {
      if (m.isCore && coreMembers.length < 8) {
        coreMembers.push({ ...m, divisionName: div.name, divisionId: div.id });
      }
    });
  });

  if (!coreMembers.length && activePeriod.divisions?.[0]?.members) {
    coreMembers.push(
      ...activePeriod.divisions[0].members.slice(0, 6).map(m => ({
        ...m,
        divisionName: activePeriod.divisions[0].name,
        divisionId: activePeriod.divisions[0].id
      }))
    );
  }

  if (!coreMembers.length) return '';

  return `
    <section class="flex flex-col gap-3.5" aria-label="${escapeHtml(leadershipLabel)} Inti">
      <div class="flex items-center justify-between">
        <h2 class="text-[20px] font-bold text-[var(--color-bg-text,#0F1B3D)] tracking-tight leading-tight">
          ${escapeHtml(leadershipLabel)} Inti
        </h2>
        <a href="#/struktur"
           class="text-[13px] font-bold text-primary hover:underline flex items-center gap-1 min-h-[44px]">
          <span>Lihat semua</span>
          <i data-lucide="chevron-right" class="text-xs"></i>
        </a>
      </div>

      <!-- Kartu Geser Horizontal di HP, Grid Multi-Kolom di PC -->
      <div class="flex gap-3 overflow-x-auto pb-2 snap-x scrollbar-none no-scrollbar lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:gap-4 lg:overflow-visible lg:pb-0"
           style="scrollbar-width: none; -ms-overflow-style: none;">
        ${coreMembers.map(m => renderPersonCard({ member: m, divisionId: m.divisionId, mode: 'carousel' })).join('')}
      </div>
    </section>
  `;
}

/* ==========================================================================
   5. GALERI (GRID 2 KOLOM + FULLSCREEN LIGHTBOX)
   ========================================================================== */
function renderGallerySection(org) {
  if (!store.isFeatureEnabled('gallery')) return '';

  const gallery = org.gallery || [];
  if (!gallery.length) return '';

  const allPhotos = [];
  gallery.forEach(album => {
    (album.items || []).forEach(item => {
      allPhotos.push({
        ...item,
        albumTitle: album.title,
        albumDate: album.date
      });
    });
  });

  if (!allPhotos.length) return '';
  currentGalleryList = allPhotos;
  const displayPhotos = allPhotos.slice(0, 4);

  return `
    <section class="flex flex-col gap-3.5" aria-label="Galeri Dokumentasi">
      <div class="flex items-center justify-between">
        <h2 class="text-[20px] font-bold text-[var(--color-bg-text,#0F1B3D)] tracking-tight leading-tight">
          Galeri Dokumentasi
        </h2>
        <a href="#/galeri"
           class="text-[13px] font-bold text-primary hover:underline flex items-center gap-1 min-h-[44px]">
          <span>Lihat semua</span>
          <i data-lucide="chevron-right" class="text-xs"></i>
        </a>
      </div>

      <!-- Grid 2 Kolom di HP, 4 Kolom di PC -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
        ${displayPhotos.map((photo, idx) => `
          <div class="gallery-preview-item group relative aspect-square rounded-[20px] overflow-hidden bg-slate-100 border border-[#E6E9F2] shadow-xs cursor-pointer active:scale-95 transition"
               data-gallery-idx="${idx}"
               role="button"
               tabindex="0"
               aria-label="Buka foto: ${escapeHtml(photo.caption || 'Dokumentasi')}">
            ${photo.url ? `
              <img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.caption || '')}"
                   class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
            ` : `
              <div class="w-full h-full flex flex-col items-center justify-center text-slate-400 p-2 text-center">
                <i data-lucide="images" class="text-3xl mb-1 text-slate-300"></i>
                <span class="text-[12px] font-medium text-slate-500 line-clamp-2 px-1">
                  ${escapeHtml(photo.caption || 'Dokumentasi')}
                </span>
              </div>
            `}
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent flex items-end p-2.5">
              <span class="text-[12px] font-medium text-white truncate drop-shadow-xs">
                ${escapeHtml(photo.caption || 'Dokumentasi')}
              </span>
            </div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

/* ==========================================================================
   6. AJAKAN BERGABUNG (HANYA MUNCUL 1X JIKA FITUR AKTIF DAN PENDAFTARAN DIBUKA)
   ========================================================================== */
function renderCtaJoinSection(org) {
  if (!store.isFeatureEnabled('join') || !org?.recruitment?.isOpen) return '';

  const joinLabel = store.getLabel('join', 'Pendaftaran Anggota');
  const tagline   = org.meta?.tagline || 'Mari Berproses Bersama Kami';

  return `
    <section class="w-full" aria-label="Ajakan Bergabung">
      <div class="w-full bg-white rounded-[20px] border border-[#E6E9F2] p-5 lg:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 lg:gap-6 shadow-xs">
        <div class="flex flex-col gap-2.5 lg:flex-1">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center font-bold text-lg shrink-0">
              <i data-lucide="user-plus"></i>
            </div>
            <span class="text-[13px] font-bold text-primary uppercase tracking-wider">Rekrutmen Terbuka</span>
          </div>

          <div>
            <h2 class="text-[20px] font-bold text-slate-900 leading-snug">
              ${escapeHtml(tagline)}
            </h2>
            <p class="text-[14px] text-slate-600 leading-relaxed mt-1">
              Bergabunglah menjadi bagian dari langkah inovasi dan kontribusi nyata kami untuk kampus dan masyarakat.
            </p>
          </div>
        </div>

        <a href="#/gabung"
           class="w-full lg:w-auto lg:px-7 h-12 bg-primary text-primary-contrast rounded-xl font-bold text-[16px] flex items-center justify-center gap-2 active:scale-[.98] transition shadow-xs mt-1 lg:mt-0 shrink-0"
           aria-label="${escapeHtml(joinLabel)}">
          <span>${escapeHtml(joinLabel)}</span>
          <i data-lucide="arrow-right" class="text-base"></i>
        </a>
      </div>
    </section>
  `;
}

/* ==========================================================================
   7. FOOTER
   ========================================================================== */
function renderFooterSection(org) {
  const name = org.meta?.name || (org?.labels?.education_level === 'school' ? 'Organisasi Siswa' : 'Organisasi Mahasiswa');
  const year = new Date().getFullYear();

  return `
    <footer class="pt-6 pb-2 border-t border-[#E6E9F2] flex flex-col items-center text-center gap-1.5" aria-label="Kaki Halaman">
      <div class="text-[16px] font-bold text-slate-900">${escapeHtml(name)}</div>
      <div class="text-[13px] text-slate-500 font-medium">© Supported by Huoby Company</div>
    </footer>
  `;
}

/* ==========================================================================
   INTERACTIVE EVENT LISTENERS
   ========================================================================== */
export function attachHomeListeners(org) {
  // 1. Pintasan Action Click ("Lainnya" & "Kas")
  const shortcutBtns = document.querySelectorAll('.shortcut-btn');
  shortcutBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      if (action === 'more' || action === 'open-sidebar') {
        openPublicSidebar(org);
      } else if (action === 'finance') {
        router.navigate('/kas');
      }
    });
  });

  // 3. Pengurus Inti Click -> Bottom Sheet Detail Profil
  const personCards = document.querySelectorAll('.card-person-item');
  personCards.forEach(card => {
    card.addEventListener('click', () => {
      const memberId = card.dataset.memberId;
      const divisionId = card.dataset.divisionId;
      openPersonDetailSheet(org, memberId, divisionId);
    });
  });

  // 4. Galeri Click -> Fullscreen Lightbox
  const galleryItems = document.querySelectorAll('.gallery-preview-item');
  galleryItems.forEach(item => {
    item.addEventListener('click', () => {
      const idx = parseInt(item.dataset.galleryIdx, 10);
      openFullscreenLightbox(currentGalleryList, idx);
    });
  });
}

/**
 * Bottom Sheet Detail Pengurus
 */
function openPersonDetailSheet(org, memberId, divisionId) {
  let member = null;
  let division = null;

  const periods = org.periods || [];
  for (const p of periods) {
    for (const d of (p.divisions || [])) {
      const found = (d.members || []).find(m => m.id === memberId);
      if (found) {
        member = found;
        division = d;
        break;
      }
    }
    if (member) break;
  }

  if (!member) return;

  const initials = getInitials(member.name);
  const avatarHtml = member.avatar
    ? `<img src="${escapeHtml(member.avatar)}" alt="${escapeHtml(member.name)}" class="w-full h-full object-cover">`
    : `<span class="text-2xl font-bold text-primary">${initials}</span>`;

  const content = `
    <div class="flex flex-col items-center text-center gap-3 py-2">
      <div class="w-20 h-20 rounded-full bg-[var(--color-primary-10)] flex items-center justify-center overflow-hidden shadow-xs">
        ${avatarHtml}
      </div>

      <div class="flex flex-col gap-1">
        <h3 class="text-[20px] font-bold text-slate-900">${escapeHtml(member.name)}</h3>
        <div class="text-[14px] font-bold text-primary">${escapeHtml(member.role || 'Pengurus')}</div>
        ${division ? `<div class="text-[13px] text-slate-500 font-medium">${escapeHtml(division.name)}</div>` : ''}
        ${member.studyProgram ? `<div class="text-[13px] text-slate-400 font-medium">${escapeHtml(member.studyProgram)}</div>` : ''}
      </div>

      ${member.bio ? `
        <div class="p-3.5 rounded-[16px] bg-slate-50 border border-[#E6E9F2] text-[14px] text-slate-600 leading-relaxed text-left w-full mt-2 font-normal">
          ${escapeHtml(member.bio)}
        </div>
      ` : ''}

      ${member.contact ? `
        <div class="flex items-center gap-3 mt-2">
          ${member.contact.email ? `
            <a href="mailto:${escapeHtml(member.contact.email)}"
               class="px-3 py-2 rounded-xl border border-[#E6E9F2] text-[13px] font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 min-h-[44px]">
              <i data-lucide="mail" class="text-primary"></i>
              <span>Email</span>
            </a>
          ` : ''}
          ${member.contact.instagram ? `
            <a href="https://instagram.com/${escapeHtml(member.contact.instagram)}" target="_blank" rel="noopener noreferrer"
               class="px-3 py-2 rounded-xl border border-[#E6E9F2] text-[13px] font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 min-h-[44px]">
              <i class="bi bi-instagram text-primary"></i>
              <span>Instagram</span>
            </a>
          ` : ''}
        </div>
      ` : ''}
    </div>
  `;

  bottomSheet.open({
    title: 'Profil Pengurus',
    content
  });
}

/**
 * Fullscreen Lightbox Penampil Layar Penuh Foto Galeri
 */
function openFullscreenLightbox(photos, startIndex = 0) {
  if (!photos || !photos.length) return;
  activeGalleryItemIndex = startIndex;

  let overlay = document.getElementById('fullscreen-lightbox');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'fullscreen-lightbox';
  overlay.className = 'fixed inset-0 z-[70] bg-slate-950 flex flex-col justify-between p-4 select-none touch-none animate-fadeIn';
  overlay.style.animationDuration = '200ms';

  function renderLightboxContent() {
    const photo = photos[activeGalleryItemIndex];
    overlay.innerHTML = `
      <div class="w-full flex items-center justify-between text-white z-20 pt-2">
        <span class="text-[13px] font-medium text-slate-400">
          ${activeGalleryItemIndex + 1} / ${photos.length}
        </span>
        <button type="button" id="btn-lightbox-close"
                class="w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center active:scale-95 transition"
                aria-label="Tutup Penampil Foto">
          <i data-lucide="x" class="text-lg"></i>
        </button>
      </div>

      <div class="relative flex-1 flex items-center justify-center overflow-hidden my-auto" id="lightbox-image-area">
        ${photo.url ? `
          <img src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.caption || '')}"
               class="max-w-full max-h-[70vh] object-contain rounded-xl shadow-2xl transition-transform">
        ` : `
          <div class="w-64 h-64 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-slate-500 p-4 text-center">
            <i data-lucide="image" class="text-5xl mb-2 text-slate-600"></i>
            <span class="text-sm font-medium text-slate-400">${escapeHtml(photo.caption || 'Dokumentasi Kegiatan')}</span>
          </div>
        `}

        ${photos.length > 1 ? `
          <button type="button" id="btn-lightbox-prev"
                  class="absolute left-2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center active:scale-95 transition z-20"
                  aria-label="Foto Sebelumnya">
            <i data-lucide="chevron-left" class="text-lg"></i>
          </button>
          <button type="button" id="btn-lightbox-next"
                  class="absolute right-2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center active:scale-95 transition z-20"
                  aria-label="Foto Selanjutnya">
            <i data-lucide="chevron-right" class="text-lg"></i>
          </button>
        ` : ''}
      </div>

      <div class="w-full flex flex-col gap-1 pb-4 text-center z-20">
        <h4 class="text-[16px] font-bold text-white drop-shadow-xs">
          ${escapeHtml(photo.caption || 'Dokumentasi Organisasi')}
        </h4>
        ${photo.albumTitle ? `
          <span class="text-[13px] text-slate-400 font-medium">
            ${escapeHtml(photo.albumTitle)} ${photo.albumDate ? `· ${escapeHtml(photo.albumDate)}` : ''}
          </span>
        ` : ''}
        <span class="text-[12px] text-slate-500 mt-1">Tarik ke bawah atau ketuk silang untuk menutup</span>
      </div>
    `;

    document.getElementById('btn-lightbox-close')?.addEventListener('click', closeLightbox);

    document.getElementById('btn-lightbox-prev')?.addEventListener('click', () => {
      activeGalleryItemIndex = (activeGalleryItemIndex - 1 + photos.length) % photos.length;
      renderLightboxContent();
    });

    document.getElementById('btn-lightbox-next')?.addEventListener('click', () => {
      activeGalleryItemIndex = (activeGalleryItemIndex + 1) % photos.length;
      renderLightboxContent();
    });

    initLightboxTouchGestures();
  }

  function closeLightbox() {
    overlay.classList.add('opacity-0');
    setTimeout(() => {
      overlay.remove();
    }, 200);
  }

  function initLightboxTouchGestures() {
    let startY = 0;
    let startX = 0;
    let currentY = 0;

    const imgArea = document.getElementById('lightbox-image-area');
    if (!imgArea) return;

    imgArea.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
      }
    }, { passive: true });

    imgArea.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1) {
        currentY = e.touches[0].clientY;
        const diffY = currentY - startY;
        if (diffY > 0) {
          imgArea.style.transform = `translateY(${diffY * 0.7}px)`;
          overlay.style.opacity = `${Math.max(0.3, 1 - (diffY / 400))}`;
        }
      }
    }, { passive: true });

    imgArea.addEventListener('touchend', (e) => {
      const diffY = currentY - startY;
      const diffX = (e.changedTouches[0]?.clientX || startX) - startX;

      if (diffY > 120) {
        closeLightbox();
      } else {
        imgArea.style.transform = '';
        overlay.style.opacity = '1';

        if (Math.abs(diffX) > 60) {
          if (diffX < 0) {
            activeGalleryItemIndex = (activeGalleryItemIndex + 1) % photos.length;
          } else {
            activeGalleryItemIndex = (activeGalleryItemIndex - 1 + photos.length) % photos.length;
          }
          renderLightboxContent();
        }
      }
    });
  }

  renderLightboxContent();
  document.body.appendChild(overlay);
}
