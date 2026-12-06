/**
 * Ormawa 2.0 - Admin Galeri View (#/admin/galeri)
 * Mengelola album & foto galeri dokumentasi organisasi
 */
import { escapeHtml } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { renderAdminHeader, attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { refreshIcons } from '../../core/icons.js';
import { showConfirmModal } from '../../components/confirm-modal.js';

let _albums = [];
let _activeAlbum = null;
let _albumItems = [];

export function renderAdminGaleriView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-galeri-root">
      <div class="p-4 lg:p-6 flex flex-col gap-4 pb-14 lg:pb-10 relative z-0">

        <!-- GRID ALBUM -->
        <div class="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 lg:gap-4" id="galeri-album-container">
          <div class="col-span-2 lg:col-span-full p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
            <i data-lucide="loader-2" class="animate-spin text-2xl"></i>
            <p class="text-[12px] mt-2">Memuat album...</p>
          </div>
        </div>

      </div>
    </div>

    <!-- FAB -->
    <a href="#/admin/galeri/album/tambah" id="btn-fab-galeri"
      class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center active:scale-95 transition cursor-pointer"
      aria-label="Tambah Album Galeri" title="Tambah Album Galeri">
      <i data-lucide="plus" class="text-2xl"></i>
    </a>

    <!-- MODAL ISI ALBUM (Bottom Sheet di HP, Modal di PC) -->
    <div id="modal-galeri-items" class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[80] hidden flex items-end lg:items-center justify-center lg:p-4 transition-opacity">
      <div class="w-full max-w-lg lg:max-w-2xl bg-white rounded-t-[28px] lg:rounded-[28px] shadow-2xl flex flex-col animate-slide-up max-h-[calc(85vh-24px)] max-h-[calc(85dvh-24px)] relative z-50 m-0">
        <div class="p-5 flex items-center justify-between border-b border-[#E6E9F2]">
          <div class="flex items-center gap-2">
            <div class="size-8 rounded-lg bg-[var(--color-primary-10)] text-primary flex items-center justify-center">
              <i data-lucide="images" class="text-base"></i>
            </div>
            <div>
              <h3 class="text-base font-black text-slate-900" id="album-items-title">Isi Album</h3>
              <p class="text-[12px] text-slate-400" id="album-items-count">0 foto</p>
            </div>
          </div>
          <button type="button" id="btn-close-galeri-items-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer hover:bg-slate-200 transition">
            <i data-lucide="x" class="text-sm"></i>
          </button>
        </div>

        <!-- Upload area -->
        <div class="px-5 py-3 border-b border-[#E6E9F2]">
          <label for="input-galeri-foto" class="flex items-center justify-center gap-2 h-10 rounded-xl border-2 border-dashed border-primary/40 text-primary font-bold text-[13px] cursor-pointer hover:bg-primary/5 transition pointer-events-auto">
            <i data-lucide="upload-cloud" class="text-base"></i>
            Pilih Foto (Bisa Multiple)
          </label>
          <input type="file" id="input-galeri-foto" accept="image/*" multiple class="hidden">
        </div>

        <!-- Items grid -->
        <div class="p-4 overflow-y-auto flex-1">
          <div class="grid grid-cols-3 gap-2" id="album-items-grid">
            <!-- items will be rendered here -->
          </div>
        </div>
      </div>
    </div>

    <style>
      @keyframes slideUp {
        0% { opacity: 0; transform: translateY(100%); }
        100% { opacity: 1; transform: translateY(0); }
      }
      .animate-slide-up { animation: slideUp 0.3s cubic-bezier(0.4, 0, 0.2, 1); }
    </style>
  `;
}

function renderAlbumGrid() {
  if (!_albums.length) {
    return `
      <div class="col-span-2 bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="images" class="text-2xl"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Belum Ada Album</p>
        <p class="text-xs text-slate-500 mt-1">Tekan tombol + untuk membuat album pertama.</p>
      </div>
    `;
  }

  return _albums.map(album => {
    const albumTitle = album.title || album.name || 'Dokumentasi';
    const cover = album.cover_path;
    return `
    <div class="bg-white rounded-[20px] border border-[#E6E9F2] shadow-2xs overflow-hidden flex flex-col">
      <!-- Cover -->
      <button type="button" class="btn-open-album w-full aspect-square bg-slate-100 flex items-center justify-center text-slate-400 hover:bg-slate-200 transition overflow-hidden"
        data-id="${album.id}" data-name="${escapeHtml(albumTitle)}">
        ${cover ? `<img src="${escapeHtml(cover)}" class="w-full h-full object-cover">` : `<i data-lucide="images" class="text-4xl"></i>`}
      </button>
      <div class="p-3 flex flex-col gap-1">
        <h4 class="font-black text-slate-900 text-[13px] leading-tight line-clamp-1">${escapeHtml(albumTitle)}</h4>
        <p class="text-[12px] text-slate-400">${parseInt(album.item_count) || 0} foto</p>
        <div class="flex items-center gap-1.5 mt-1">
          <button type="button" class="btn-open-album flex-1 h-7 rounded-lg bg-[var(--color-primary-10)] text-primary font-bold text-[12px] flex items-center justify-center gap-1 active:scale-95 transition"
            data-id="${album.id}" data-name="${escapeHtml(albumTitle)}">
            <i data-lucide="eye" class="w-3.5 h-3.5"></i> Lihat
          </button>
          <button type="button" class="btn-delete-album h-7 w-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center active:scale-95 transition"
            data-id="${album.id}" title="Hapus Album" aria-label="Hapus Album">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    </div>
  `;
  }).join('');
}

function renderAlbumItems() {
  if (!_albumItems.length) {
    return `
      <div class="col-span-3 p-6 text-center text-slate-400">
        <i data-lucide="image" class="text-3xl"></i>
        <p class="text-[12px] mt-2">Belum ada foto di album ini</p>
      </div>
    `;
  }

  return _albumItems.map(item => {
    const photoUrl = item.url || item.file_path;
    return `
    <div class="relative aspect-square bg-slate-100 rounded-xl flex flex-col items-center justify-center overflow-hidden border border-[#E6E9F2] group">
      ${photoUrl && !photoUrl.endsWith('.svg') ? `
        <img src="${escapeHtml(photoUrl)}" class="w-full h-full object-cover" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
        <i data-lucide="image" class="text-2xl text-slate-400 hidden"></i>
      ` : `
        <i data-lucide="image" class="text-2xl text-slate-400"></i>
      `}
      <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1">
        <p class="text-[10px] text-white font-medium truncate text-center">${escapeHtml(item.filename || item.caption || '')}</p>
      </div>
      <button type="button" class="btn-delete-item absolute top-1 right-1 size-6 rounded-full bg-rose-500/90 text-white flex items-center justify-center shadow-md active:scale-90 transition cursor-pointer"
        data-id="${item.id}" title="Hapus foto">
        <i data-lucide="x" class="text-sm"></i>
      </button>
    </div>
  `;
  }).join('');
}

export function attachAdminGaleriListeners(org) {
  attachAdminDrawerListeners();
  loadAlbums();

  const itemsModal = document.getElementById('modal-galeri-items');

  document.getElementById('btn-close-galeri-items-modal')?.addEventListener('click', () => {
    itemsModal?.classList.add('hidden');
    _activeAlbum = null;
    _albumItems = [];
  });
  itemsModal?.addEventListener('click', (e) => {
    if (e.target === itemsModal) {
      e.preventDefault();
      e.stopPropagation();
      itemsModal.classList.add('hidden');
      _activeAlbum = null;
      _albumItems = [];
    }
  });

  // Upload foto (file input)
  document.getElementById('input-galeri-foto')?.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !_activeAlbum) return;

    showAdminToast(`Mengunggah ${files.length} foto...`);

    const readFileAsDataUrl = (file) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

    for (const file of files) {
      try {
        const base64Data = await readFileAsDataUrl(file);
        if (!base64Data) continue;

        await adminAuth.fetchApi('api/index.php?action=admin-gallery-items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            album_id: _activeAlbum.id,
            image: base64Data,
            filename: file.name,
            caption: file.name
          })
        });
      } catch (err) {
        console.error('Upload item error:', err);
        showAdminToast(`Gagal mengunggah "${file.name}"`, 'error');
      }
    }

    e.target.value = '';
    showAdminToast('Foto berhasil ditambahkan!');
    await loadAlbumItems(_activeAlbum.id);
    loadAlbums();
  });
}

async function loadAlbums() {
  const container = document.getElementById('galeri-album-container');
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-gallery');
    console.log('Load albums response:', res);

    if (res?.error) {
      if (container) container.innerHTML = `<div class="col-span-2 p-4 text-center text-rose-500 text-xs">Error: ${res.message || 'Unknown error'}</div>`;
      return;
    }

    if (res?.success) {
      _albums = res.albums || [];
      if (container) {
        container.innerHTML = renderAlbumGrid();
        attachAlbumButtons();
        refreshIcons(container);
      }
    } else {
      if (container) container.innerHTML = `<div class="col-span-2 p-4 text-center text-rose-500 text-xs">${res?.message || 'Gagal memuat album'}</div>`;
    }
  } catch (err) {
    console.error('Load albums error:', err);
    if (container) container.innerHTML = `<div class="col-span-2 p-4 text-center text-rose-500 text-xs">Gagal memuat album: ${err.message}</div>`;
  }
}

function attachAlbumButtons() {
  const itemsModal = document.getElementById('modal-galeri-items');

  // Open album
  document.querySelectorAll('.btn-open-album').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const name = btn.dataset.name;
      _activeAlbum = { id, name };

      document.getElementById('album-items-title').textContent = name;
      document.getElementById('album-items-count').textContent = 'Memuat...';
      document.getElementById('album-items-grid').innerHTML = `
        <div class="col-span-3 p-6 text-center text-slate-400">
          <i data-lucide="loader-2" class="animate-spin text-2xl"></i>
        </div>`;
      itemsModal?.classList.remove('hidden');

      await loadAlbumItems(id);
    });
  });

  // Delete album
  document.querySelectorAll('.btn-delete-album').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!(await showConfirmModal({ title: 'Hapus Album', message: 'Yakin ingin menghapus album ini? Semua foto di dalamnya juga akan dihapus.', confirmText: 'Hapus' }))) return;
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-gallery&id=${id}`, {
          method: 'DELETE'
        });
        if (res?.success) {
          showAdminToast('Album dihapus');
          loadAlbums();
        } else {
          showAdminToast('Gagal menghapus album');
        }
      } catch {
        showAdminToast('Terjadi kesalahan jaringan');
      }
    });
  });
}

async function loadAlbumItems(albumId) {
  const grid = document.getElementById('album-items-grid');
  const countEl = document.getElementById('album-items-count');
  try {
    const res = await adminAuth.fetchApi(`api/index.php?action=admin-gallery-items&album_id=${albumId}`);
    _albumItems = res?.items || [];
    if (countEl) countEl.textContent = `${_albumItems.length} foto`;
    if (grid) {
      grid.innerHTML = renderAlbumItems();
      attachItemDeleteButtons();
    }
  } catch {
    if (grid) grid.innerHTML = `<div class="col-span-3 p-4 text-center text-rose-500 text-xs">Gagal memuat foto</div>`;
  }
}

function attachItemDeleteButtons() {
  document.querySelectorAll('.btn-delete-item').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!(await showConfirmModal({ title: 'Hapus Foto', message: 'Hapus foto ini?', confirmText: 'Hapus' }))) return;
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-gallery-items&id=${id}`, {
          method: 'DELETE'
        });
        if (res?.success) {
          showAdminToast('Foto dihapus');
          if (_activeAlbum) await loadAlbumItems(_activeAlbum.id);
          // refresh album count
          loadAlbums();
        }
      } catch {
        showAdminToast('Gagal menghapus foto');
      }
    });
  });
}

function showAdminToast(msg) {
  let toast = document.getElementById('admin-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'admin-toast';
    toast.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2.5 rounded-full bg-slate-900 text-white font-bold text-xs shadow-xl z-[99] transition-opacity duration-200';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  setTimeout(() => { toast.style.opacity = '0'; }, 2200);
}
