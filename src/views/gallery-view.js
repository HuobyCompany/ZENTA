/**
 * Ormawa 2.0 - Gallery / Documentation View
 * Halaman Dokumentasi Organisasi berbentuk Folder (Album)
 * Rute:
 *   - #/galeri -> Daftar Folder Album
 *   - #/galeri/{id} -> Isi Folder (Kumpulan Foto)
 */
import { escapeHtml } from '../core/utils.js';

let _activeLightboxIndex = 0;
let _currentAlbumPhotos = [];

function getAlbumPhotos(album) {
  if (Array.isArray(album.photos)) return album.photos;
  if (Array.isArray(album.items)) return album.items;
  return [];
}

/**
 * 1. TAMPILAN DAFTAR FOLDER DOKUMENTASI (#/galeri)
 */
export function renderGalleryView(org) {
  const albums = org.gallery || [];

  if (!albums.length) {
    return `
      <div class="p-6 text-center">
        <div class="bg-white rounded-[20px] p-8 border border-[#E6E9F2]">
          <div class="w-16 h-16 mx-auto mb-3 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 text-3xl">
            <i data-lucide="folder-open"></i>
          </div>
          <p class="font-bold text-slate-700">Belum Ada Folder Dokumentasi</p>
          <p class="text-xs text-slate-500 mt-1">Dokumentasi foto kegiatan akan ditampilkan di sini.</p>
        </div>
      </div>
    `;
  }

  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-7 pt-3 lg:pt-6 pb-6" id="gallery-view-root">
      <!-- GRID FOLDER (2 KOLOM DI HP, 4-5 KOLOM DI PC) -->
      <div class="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 lg:gap-4">
        ${albums.map((album, idx) => {
          const photos = getAlbumPhotos(album);
          const count = photos.length;
          const uploadDate = album.date || 'Terbaru';

          return `
            <a href="#/galeri/${escapeHtml(album.id)}"
               class="folder-card group bg-white rounded-[20px] border border-[#E6E9F2] p-4 flex flex-col justify-between active:scale-[0.97] hover:border-primary/40 hover:shadow-sm transition-all duration-200"
               style="min-height: 148px;">

              <!-- TOP ICON & COUNT -->
              <div class="flex items-start justify-between w-full">
                <div class="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-100/80 flex items-center justify-center text-amber-500 text-2xl group-hover:scale-105 transition-transform duration-200">
                  <i data-lucide="folder"></i>
                </div>
                <span class="text-[12px] font-bold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-100">
                  ${count} foto
                </span>
              </div>

              <!-- BOTTOM INFO (FOLDER TITLE & UPLOAD DATE) -->
              <div class="mt-4 flex flex-col gap-1">
                <h3 class="text-[13px] font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                  ${escapeHtml(album.title || 'Dokumentasi')}
                </h3>
                <div class="flex items-center gap-1.5 text-slate-400 text-[12px] font-medium pt-0.5">
                  <i data-lucide="calendar" class="text-[12px]"></i>
                  <span>${escapeHtml(uploadDate)}</span>
                </div>
              </div>

            </a>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

/**
 * 2. TAMPILAN ISI FOLDER / KUMPULAN FOTO (#/galeri/{id})
 */
export function renderAlbumDetailView(org, albumId) {
  const albums = org.gallery || [];
  const album = albums.find(a => a.id === albumId) || albums[0];

  if (!album) {
    return `
      <div class="p-6 text-center">
        <div class="bg-white rounded-[20px] p-8 border border-[#E6E9F2]">
          <p class="font-bold text-slate-700">Folder Tidak Ditemukan</p>
          <a href="#/galeri" class="inline-flex mt-3 text-sm font-bold text-primary">
            ← Kembali ke Daftar Folder
          </a>
        </div>
      </div>
    `;
  }

  const photos = getAlbumPhotos(album);
  _currentAlbumPhotos = photos.map(p => ({
    ...p,
    albumTitle: album.title,
    albumDate: album.date
  }));

  const uploadDate = album.date || 'Terbaru';

  return `
    <div class="flex flex-col w-full min-w-0 px-5 lg:px-7 pt-3 lg:pt-6 pb-6" id="album-detail-root">
      <!-- INFO FOLDER & TANGGAL UPLOAD -->
      <div class="bg-white rounded-[18px] border border-[#E6E9F2] p-4 mb-4 flex items-center justify-between shadow-2xs">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center text-xl shrink-0">
            <i data-lucide="folder-open"></i>
          </div>
          <div class="min-w-0">
            <h2 class="text-[14px] font-bold text-slate-900 truncate leading-tight">
              ${escapeHtml(album.title || 'Dokumentasi')}
            </h2>
            <div class="flex items-center gap-1.5 text-slate-400 text-[12px] font-medium mt-0.5">
              <i data-lucide="calendar" class="text-[12px]"></i>
              <span>Diupload: ${escapeHtml(uploadDate)}</span>
            </div>
          </div>
        </div>
        <span class="text-[12px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full shrink-0">
          ${photos.length} foto
        </span>
      </div>

      <!-- KUMPULAN FOTO (GRID 2 KOLOM DI HP, 4-5 KOLOM DI PC) -->
      ${photos.length > 0 ? `
        <div class="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 lg:gap-4" id="album-photos-grid">
          ${photos.map((photo, idx) => `
            <button type="button"
                    class="album-photo-btn group relative aspect-square rounded-[16px] overflow-hidden bg-slate-100 border border-[#E6E9F2] focus:outline-none active:scale-[0.97] transition-all"
                    data-photo-index="${idx}"
                    aria-label="Lihat Foto ${idx + 1}">
              ${photo.url ? `
                <img src="${escapeHtml(photo.url)}"
                     alt="Foto ${idx + 1}"
                     class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
              ` : `
                <div class="w-full h-full flex flex-col items-center justify-center text-slate-300 p-2 text-center group-hover:text-primary/60 transition-colors">
                  <i data-lucide="image" class="text-3xl mb-1"></i>
                  <span class="text-[12px] text-slate-400 font-medium">Foto ${idx + 1}</span>
                </div>
              `}
              <!-- TANGGAL DI SUDUT BAWAH FOTO -->
              <div class="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/70 via-black/30 to-transparent flex items-center justify-between text-white text-[12px] font-medium">
                <span class="truncate drop-shadow-xs">${escapeHtml(uploadDate)}</span>
                <i data-lucide="maximize-2" class="text-[12px] opacity-80"></i>
              </div>
            </button>
          `).join('')}
        </div>
      ` : `
        <div class="p-8 text-center bg-white rounded-[20px] border border-[#E6E9F2]">
          <i data-lucide="images" class="text-3xl text-slate-300 mb-2"></i>
          <p class="text-sm font-semibold text-slate-600">Belum ada foto dalam folder ini</p>
        </div>
      `}
    </div>
  `;
}

/**
 * 3. EVENT LISTENERS
 */
export function attachGalleryListeners(org) {
  // Rute daftar folder: tidak ada listener khusus selain tautan anchor bawaan
}

export function attachAlbumDetailListeners(org) {
  const photoButtons = document.querySelectorAll('.album-photo-btn');
  photoButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.photoIndex || '0', 10);
      openPhotoLightbox(_currentAlbumPhotos, idx);
    });
  });
}

/**
 * FULLSCREEN LIGHTBOX UNTUK KUMPULAN FOTO
 */
function openPhotoLightbox(photos, startIndex = 0) {
  if (!photos || !photos.length) return;
  _activeLightboxIndex = startIndex;

  let overlay = document.getElementById('album-photo-lightbox');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'album-photo-lightbox';
  overlay.className = 'fixed inset-0 z-[70] bg-slate-950 flex flex-col justify-between p-4 select-none animate-fadeIn';
  overlay.style.animationDuration = '180ms';

  function closeLightbox() {
    window.removeEventListener('keydown', handleKeyDown);
    if (overlay) {
      overlay.classList.add('opacity-0');
      setTimeout(() => overlay.remove(), 180);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft' && photos.length > 1) {
      _activeLightboxIndex = (_activeLightboxIndex - 1 + photos.length) % photos.length;
      updateContent();
    }
    if (e.key === 'ArrowRight' && photos.length > 1) {
      _activeLightboxIndex = (_activeLightboxIndex + 1) % photos.length;
      updateContent();
    }
  }

  // Delegasi event listener pada overlay agar tombol SELALU responsif
  overlay.addEventListener('click', (e) => {
    // Tombol close atau backdrop luar
    const closeBtn = e.target.closest('#btn-album-lightbox-close');
    if (closeBtn) {
      e.preventDefault();
      e.stopPropagation();
      closeLightbox();
      return;
    }

    // Tombol prev
    const prevBtn = e.target.closest('#btn-album-lightbox-prev');
    if (prevBtn) {
      e.preventDefault();
      e.stopPropagation();
      _activeLightboxIndex = (_activeLightboxIndex - 1 + photos.length) % photos.length;
      updateContent();
      return;
    }

    // Tombol next
    const nextBtn = e.target.closest('#btn-album-lightbox-next');
    if (nextBtn) {
      e.preventDefault();
      e.stopPropagation();
      _activeLightboxIndex = (_activeLightboxIndex + 1) % photos.length;
      updateContent();
      return;
    }
  });

  // Gestur swipe touch pada smartphone
  let startX = 0;
  let startY = 0;
  let currentY = 0;

  overlay.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }
  }, { passive: true });

  overlay.addEventListener('touchmove', (e) => {
    if (e.touches.length === 1) {
      currentY = e.touches[0].clientY;
      const diffY = currentY - startY;
      const imgArea = document.getElementById('album-lightbox-area');
      if (diffY > 0 && imgArea) {
        imgArea.style.transform = `translateY(${diffY * 0.65}px)`;
        overlay.style.opacity = `${Math.max(0.3, 1 - (diffY / 400))}`;
      }
    }
  }, { passive: true });

  overlay.addEventListener('touchend', (e) => {
    const diffY = currentY - startY;
    const diffX = (e.changedTouches[0]?.clientX || startX) - startX;
    const imgArea = document.getElementById('album-lightbox-area');

    if (diffY > 120) {
      closeLightbox();
    } else {
      if (imgArea) imgArea.style.transform = '';
      overlay.style.opacity = '1';

      if (Math.abs(diffX) > 50 && photos.length > 1) {
        if (diffX < 0) {
          _activeLightboxIndex = (_activeLightboxIndex + 1) % photos.length;
        } else {
          _activeLightboxIndex = (_activeLightboxIndex - 1 + photos.length) % photos.length;
        }
        updateContent();
      }
    }
    startX = 0;
    startY = 0;
    currentY = 0;
  });

  function updateContent() {
    const photo = photos[_activeLightboxIndex];
    overlay.innerHTML = `
      <!-- TOP BAR LIGHTBOX -->
      <div class="w-full flex items-center justify-between text-white z-30 pt-2 pointer-events-auto">
        <div class="flex items-center gap-2">
          <span class="text-[13px] font-semibold text-slate-300 bg-white/10 px-2.5 py-0.5 rounded-full">
            ${_activeLightboxIndex + 1} / ${photos.length}
          </span>
          <span class="text-[12px] text-slate-400 font-medium">
            <i data-lucide="calendar" class="mr-1 text-[12px]"></i>${escapeHtml(photo.albumDate || 'Terbaru')}
          </span>
        </div>
        <button type="button" id="btn-album-lightbox-close"
                class="w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer active:scale-90 transition hover:bg-white/20"
                aria-label="Tutup">
          <i data-lucide="x" class="text-lg"></i>
        </button>
      </div>

      <!-- IMAGE AREA -->
      <div class="relative flex-1 flex items-center justify-center overflow-hidden my-auto pointer-events-none" id="album-lightbox-area">
        ${photo.url ? `
          <img src="${escapeHtml(photo.url)}" alt="Foto ${_activeLightboxIndex + 1}"
               class="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl pointer-events-auto">
        ` : `
          <div class="w-64 h-64 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-slate-500 p-4 text-center pointer-events-auto">
            <i data-lucide="image" class="text-5xl mb-2 text-slate-600"></i>
            <span class="text-sm font-medium text-slate-400">Foto ${_activeLightboxIndex + 1}</span>
            <span class="text-xs text-slate-600 mt-1">${escapeHtml(photo.albumDate || '')}</span>
          </div>
        `}

        ${photos.length > 1 ? `
          <button type="button" id="btn-album-lightbox-prev"
                  class="absolute left-2 w-12 h-12 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center active:scale-90 transition z-30 pointer-events-auto cursor-pointer"
                  aria-label="Sebelumnya">
            <i data-lucide="chevron-left" class="text-xl"></i>
          </button>
          <button type="button" id="btn-album-lightbox-next"
                  class="absolute right-2 w-12 h-12 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center active:scale-90 transition z-30 pointer-events-auto cursor-pointer"
                  aria-label="Selanjutnya">
            <i data-lucide="chevron-right" class="text-xl"></i>
          </button>
        ` : ''}
      </div>

      <!-- FOOTER LIGHTBOX (HANYA TANGGAL) -->
      <div class="w-full flex flex-col items-center gap-1 pb-4 text-center z-30 pointer-events-auto">
        <span class="text-[12px] text-slate-400 font-medium">
          Diupload: ${escapeHtml(photo.albumDate || 'Terbaru')}
        </span>
        <span class="text-[12px] text-slate-500">Ketuk silang, panah, atau tekan Escape untuk menutup</span>
      </div>
    `;
  }

  window.addEventListener('keydown', handleKeyDown);
  updateContent();
  document.body.appendChild(overlay);
}
