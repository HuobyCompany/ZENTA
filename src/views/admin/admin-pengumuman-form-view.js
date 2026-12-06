/**
 * Ormawa 2.0 - Admin Buat / Edit Pengumuman View (Dedicated Page)
 * Rute: #/admin/pengumuman/tambah | #/admin/pengumuman/edit/:id
 */
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';

let _editingAnnId = null;

export function renderAdminPengumumanFormView(org, { id = null } = {}) {
  _editingAnnId = id ? Number(id) : null;
  const isEdit = !!_editingAnnId;
  const title = isEdit ? 'Edit Pengumuman' : 'Terbitkan Pengumuman';

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-pengumuman-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-3xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-ann" class="flex flex-col gap-5">
          <input type="hidden" id="form-ann-id" value="${_editingAnnId || ''}">

          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Detail Siaran Pengumuman</span>

            <!-- JUDUL -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ann-title">Judul Pengumuman *</label>
              <input type="text" id="form-ann-title" required placeholder="Contoh: Jadwal Rapat Pleno Semester Ganjil 2026"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <!-- KATEGORI / TAG -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1">Kategori / Tingkat Kepentingan</label>
              ${renderCustomDropdown({
                id: 'form-ann-tag',
                value: 'Informasi',
                icon: 'bi-tag',
                options: [
                  { value: 'Informasi', label: 'Informasi Umum', icon: 'bi-info-circle' },
                  { value: 'Penting', label: 'Penting & Mendesak', icon: 'bi-exclamation-triangle' },
                  { value: 'Kegiatan', label: 'Terkait Kegiatan', icon: 'bi-calendar-event' }
                ]
              })}
            </div>

            <!-- ISI PESAN -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ann-content">Isi Pesan / Konten Pengumuman *</label>
              <textarea id="form-ann-content" required rows="6" placeholder="Tuliskan isi informasi, instruksi, atau jadwal yang ingin disampaikan secara lengkap..."
                class="w-full p-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition leading-relaxed"></textarea>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/pengumuman" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-ann-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="radio" class="text-base"></i>
              <span class="truncate">${isEdit ? 'Simpan' : 'Siarkan'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export async function attachAdminPengumumanFormListeners() {
  initCustomDropdowns(document);
  const form = document.getElementById('form-admin-ann');

  if (_editingAnnId) {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-announcements');
      const found = res?.announcements?.find(a => Number(a.id) === Number(_editingAnnId));
      if (found) {
        document.getElementById('form-ann-title').value = found.title || '';
        document.getElementById('form-ann-content').value = found.content || '';

        const tagDropdown = document.querySelector('[data-dropdown-id="form-ann-tag"]');
        if (tagDropdown && found.tag) {
          const item = tagDropdown.querySelector(`[data-dropdown-value="${found.tag}"]`);
          if (item) item.click();
        }
      }
    } catch (err) {
      console.error('Error fetching announcement for edit:', err);
      showToast('Gagal memuat data pengumuman', 'error');
    }
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = Number(document.getElementById('form-ann-id')?.value || 0);
    const title = document.getElementById('form-ann-title')?.value.trim();
    const tag = document.getElementById('form-ann-tag')?.value || 'Informasi';
    const content = document.getElementById('form-ann-content')?.value.trim();

    if (!title || !content) {
      showToast('Judul dan isi pengumuman wajib diisi', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-ann-bottom');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const payload = id ? { id, title, tag, content } : { title, tag, content };
      const res = await adminAuth.fetchApi('api/index.php?action=admin-announcements', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res?.success) {
        showToast(id ? 'Pengumuman diperbarui!' : 'Pengumuman berhasil disiarkan!', 'success');
        router.navigate('/admin/pengumuman');
      } else {
        showToast(res?.message || 'Gagal menyimpan pengumuman', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });
}
