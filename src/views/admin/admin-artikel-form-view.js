/**
 * Ormawa 2.0 - Admin Tulis / Edit Artikel View (Dedicated Page)
 * Rute: #/admin/artikel/tulis | #/admin/artikel/edit/:id
 */
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';

let _editingArticleId = null;

export function renderAdminArtikelFormView(org, { id = null } = {}) {
  _editingArticleId = id ? Number(id) : null;
  const isEdit = !!_editingArticleId;
  const title = isEdit ? 'Edit Artikel & Berita' : 'Tulis Artikel Baru';

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-artikel-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-artikel" class="flex flex-col gap-5">
          <input type="hidden" id="form-artikel-id" value="${_editingArticleId || ''}">

          <!-- CARD 1: FOTO SAMPUL -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <label class="text-xs font-black uppercase tracking-wider text-slate-700">Foto Sampul Artikel</label>
              <span class="text-[11px] text-slate-400">JPG, PNG (Maks 5MB)</span>
            </div>

            <div class="border-2 border-dashed border-slate-200 hover:border-primary/50 rounded-2xl p-6 text-center bg-slate-50/70 hover:bg-slate-50 transition cursor-pointer relative" id="form-artikel-drop-zone">
              <input type="file" id="form-artikel-image-file" accept="image/*" class="hidden">
              
              <div class="flex flex-col items-center gap-2" id="form-artikel-placeholder">
                <div class="size-12 rounded-2xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center text-2xl shadow-2xs">
                  <i data-lucide="image"></i>
                </div>
                <div>
                  <p class="text-xs font-bold text-slate-800">Klik atau unggah gambar sampul artikel</p>
                </div>
              </div>

              <div id="form-artikel-preview-wrapper" class="hidden flex-col items-center gap-3">
                <img id="form-artikel-img-preview" src="" alt="Pratinjau Sampul" class="max-h-72 w-full object-contain rounded-xl border border-slate-200 shadow-xs bg-slate-50">
                <button type="button" id="btn-remove-artikel-photo" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold transition flex items-center gap-1.5">
                  <i data-lucide="trash-2"></i>
                  <span>Ganti / Hapus Sampul</span>
                </button>
              </div>
            </div>
            <input type="hidden" id="form-artikel-image-url" value="">
          </div>

          <!-- CARD 2: KONTEN ARTIKEL -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Judul & Detail Isi</span>

            <!-- JUDUL ARTIKEL -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-artikel-title">Judul Artikel *</label>
              <input type="text" id="form-artikel-title" required placeholder="Contoh: Selamat Datang Pengurus & Fungsionaris Kabinet Baru 2026"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <!-- KATEGORI / TAG & STATUS PUBLIKASI -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1">Kategori / Tag</label>
                ${renderCustomDropdown({
                  id: 'form-artikel-tag',
                  value: 'Berita',
                  icon: 'bi-tag',
                  options: [
                    { value: 'Berita', label: 'Berita & Liputan', icon: 'bi-newspaper' },
                    { value: 'Kegiatan', label: 'Rilis Program Kerja', icon: 'bi-calendar-event' },
                    { value: 'Pengumuman', label: 'Pengumuman Resmi', icon: 'bi-megaphone' },
                    { value: 'Opini', label: 'Opini & Artikel Anggota', icon: 'bi-chat-quote' }
                  ]
                })}
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1">Status Publikasi</label>
                ${renderCustomDropdown({
                  id: 'form-artikel-status',
                  value: 'published',
                  icon: 'bi-check-circle',
                  options: [
                    { value: 'published', label: 'Published (Tayang)', icon: 'bi-eye' },
                    { value: 'draft', label: 'Draft (Konsep)', icon: 'bi-file-earmark' }
                  ]
                })}
              </div>
            </div>

            <!-- ISI KONTEN LENGKAP -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-artikel-content">Isi Lengkap Artikel *</label>
              <textarea id="form-artikel-content" required rows="10" placeholder="Tuliskan isi warta atau narasi kegiatan secara lengkap di sini..."
                class="w-full p-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition leading-relaxed"></textarea>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/artikel" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-artikel-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="check-circle-2" class="text-base"></i>
              <span class="truncate">${isEdit ? 'Perbarui Artikel' : 'Simpan Artikel'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export async function attachAdminArtikelFormListeners() {
  initCustomDropdowns(document);

  const fileInput = document.getElementById('form-artikel-image-file');
  const dropZone = document.getElementById('form-artikel-drop-zone');
  const placeholder = document.getElementById('form-artikel-placeholder');
  const previewWrapper = document.getElementById('form-artikel-preview-wrapper');
  const imgPreview = document.getElementById('form-artikel-img-preview');
  const imageUrlInput = document.getElementById('form-artikel-image-url');
  const removePhotoBtn = document.getElementById('btn-remove-artikel-photo');
  const form = document.getElementById('form-admin-artikel');

  dropZone?.addEventListener('click', (e) => {
    if (e.target === removePhotoBtn || removePhotoBtn?.contains(e.target)) return;
    fileInput?.click();
  });

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('Ukuran foto maksimal 5MB', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = (evt) => {
        imgPreview.src = evt.target.result;
        imageUrlInput.value = evt.target.result;
        placeholder.classList.add('hidden');
        previewWrapper.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    }
  });

  removePhotoBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    imgPreview.src = '';
    imageUrlInput.value = '';
    if (fileInput) fileInput.value = '';
    previewWrapper.classList.add('hidden');
    placeholder.classList.remove('hidden');
  });

  // If editing, load data
  if (_editingArticleId) {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-articles');
      const found = res?.articles?.find(a => Number(a.id) === Number(_editingArticleId));
      if (found) {
        document.getElementById('form-artikel-title').value = found.title || '';
        document.getElementById('form-artikel-content').value = found.content || '';

        if (found.image_path) {
          imageUrlInput.value = found.image_path;
          imgPreview.src = found.image_path;
          placeholder.classList.add('hidden');
          previewWrapper.classList.remove('hidden');
        }

        const tagDropdown = document.querySelector('[data-dropdown-id="form-artikel-tag"]');
        if (tagDropdown && found.tag) {
          const item = tagDropdown.querySelector(`[data-dropdown-value="${found.tag}"]`);
          if (item) item.click();
        }

        const statDropdown = document.querySelector('[data-dropdown-id="form-artikel-status"]');
        if (statDropdown && found.status) {
          const item = statDropdown.querySelector(`[data-dropdown-value="${found.status}"]`);
          if (item) item.click();
        }
      }
    } catch (err) {
      console.error('Error fetching article for edit:', err);
      showToast('Gagal memuat data artikel', 'error');
    }
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = Number(document.getElementById('form-artikel-id')?.value || 0);
    const title = document.getElementById('form-artikel-title')?.value.trim();
    const tag = document.getElementById('form-artikel-tag')?.value || 'Berita';
    const status = document.getElementById('form-artikel-status')?.value || 'draft';
    const content = document.getElementById('form-artikel-content')?.value.trim();
    const image_path = imageUrlInput?.value.trim() || '';

    if (!title || !content) {
      showToast('Judul dan isi artikel wajib diisi', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-artikel-bottom');
    if (saveBtn) saveBtn.disabled = true;

    try {
      let res;
      if (id) {
        res = await adminAuth.fetchApi('api/index.php?action=admin-articles', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, title, content, tag, status, image_path })
        });
      } else {
        res = await adminAuth.fetchApi('api/index.php?action=admin-articles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, content, tag, status, image_path })
        });
      }

      if (res?.success) {
        showToast(id ? 'Artikel berhasil diperbarui!' : 'Artikel baru berhasil dibuat!', 'success');
        router.navigate('/admin/artikel');
      } else {
        showToast(res?.message || 'Gagal menyimpan artikel', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });
}
