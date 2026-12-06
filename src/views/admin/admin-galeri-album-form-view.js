/**
 * Ormawa 2.0 - Admin Tambah Album Galeri View (Dedicated Page)
 * Rute: #/admin/galeri/album/tambah
 */
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';

export function renderAdminGaleriAlbumFormView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-galeri-form-root">
      
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 pt-5 flex flex-col gap-5 pb-6">
        
        <form id="form-admin-galeri-album" class="flex flex-col gap-5">

          <!-- CARD: INFORMASI ALBUM -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Informasi Album Baru</span>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Nama Album *</label>
              <input type="text" id="album-name" required placeholder="Contoh: Pelantikan Pengurus & Raker 2026"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Deskripsi Singkat</label>
              <textarea id="album-desc" rows="3" placeholder="Tuliskan keterangan waktu, tempat, atau gambaran umum kegiatan..."
                class="w-full p-3 rounded-xl border border-[#E6E9F2] text-xs bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition resize-none"></textarea>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/galeri" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-album-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="images" class="text-base"></i>
              <span class="truncate">Buat Album</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export function attachAdminGaleriAlbumFormListeners() {
  const form = document.getElementById('form-admin-galeri-album');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('album-name')?.value.trim();
    const description = document.getElementById('album-desc')?.value.trim();

    if (!title) {
      showToast('Nama album harus diisi', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-album-bottom');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.classList.add('opacity-70');
    }

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-gallery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: title, description })
      });

      if (res?.success) {
        showToast('Album berhasil dibuat!', 'success');
        router.navigate('/admin/galeri');
      } else {
        showToast(res?.message || 'Gagal membuat album', 'error');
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
