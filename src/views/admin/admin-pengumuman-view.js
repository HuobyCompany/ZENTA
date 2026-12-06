/**
 * Ormawa 2.0 - Admin Pengumuman View (#/admin/pengumuman)
 */
import { escapeHtml } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal } from '../../components/confirm-modal.js';

let _annList = [];

export function renderAdminPengumumanView() {
  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-6 pt-4 lg:pt-6 pb-14 lg:pb-10 gap-4" id="admin-pengumuman-root">
      
      <!-- List Pengumuman -->
      <div class="flex flex-col lg:grid lg:grid-cols-2 gap-3 lg:gap-4" id="admin-ann-container">
        <div class="lg:col-span-2 p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
          <i data-lucide="loader-2" class="animate-spin text-2xl"></i>
          <p class="text-[12px] mt-2">Memuat pengumuman...</p>
        </div>
      </div>

      <!-- STICKY FAB -->
      <a href="#/admin/pengumuman/tambah" id="btn-fab-add"
        class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center text-2xl active:scale-95 transition"
        aria-label="Tambah Pengumuman" title="Tambah Pengumuman">
        <i data-lucide="plus"></i>
      </a>

    </div>
  `;
}

function renderAnnListCards(anns) {
  if (!anns || !anns.length) {
    return `
      <div class="lg:col-span-2 p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
        <i data-lucide="megaphone" class="text-3xl"></i>
        <p class="text-[13px] font-medium mt-2">Belum ada pengumuman dibuat</p>
      </div>
    `;
  }

  return anns.map(a => `
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 flex flex-col gap-2 shadow-2xs">
      <div class="flex items-center justify-between">
        <span class="px-2.5 py-0.5 rounded-full text-[12px] font-bold ${a.tag === 'Penting' ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'}">
          ${escapeHtml(a.tag || 'Info')}
        </span>
        <span class="text-[12px] text-slate-400">${escapeHtml(a.created_at || 'Hari ini')}</span>
      </div>
      <h3 class="text-[15px] font-bold text-slate-900 leading-snug">${escapeHtml(a.title)}</h3>
      <p class="text-[13px] text-slate-600 leading-relaxed">${escapeHtml(a.content)}</p>
      <div class="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-[#E6E9F2]">
        <button type="button" class="btn-delete-ann h-7 px-3 rounded-lg bg-rose-50 text-rose-600 font-bold text-[12px] flex items-center gap-1 hover:bg-rose-100 active:scale-95 transition"
          data-id="${a.id}">
          <i data-lucide="trash-2" class="text-[12px]"></i> Hapus
        </button>
        <a href="#/admin/pengumuman/edit/${a.id}" class="h-7 px-3 rounded-lg bg-slate-100 text-slate-700 font-bold text-[12px] flex items-center gap-1 hover:bg-slate-200 active:scale-95 transition">
          <i data-lucide="edit-3" class="text-[12px]"></i> Edit
        </a>
      </div>
    </div>
  `).join('');
}

export async function attachAdminPengumumanListeners() {
  const container = document.getElementById('admin-ann-container');
  if (!container) return;

  const loadData = async () => {
    try {
      const data = await adminAuth.fetchApi('api/index.php?action=admin-announcements');
      if (!data || data.error || data.success === false) {
        throw new Error(data?.message || 'Gagal memuat pengumuman');
      }
      _annList = data.announcements || [];
      container.innerHTML = renderAnnListCards(_annList);
    } catch (err) {
      container.innerHTML = `
        <div class="p-6 text-center bg-white rounded-2xl border border-rose-200 flex flex-col items-center gap-2">
          <i data-lucide="alert-circle" class="text-2xl text-rose-500"></i>
          <p class="text-xs font-semibold text-rose-600">${escapeHtml(err?.message || 'Gagal memuat pengumuman')}</p>
          <button type="button" id="btn-retry-ann" class="mt-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">Coba Lagi</button>
        </div>
      `;
      container.querySelector('#btn-retry-ann')?.addEventListener('click', loadData);
    }
  };

  // Delete handler
  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('.btn-delete-ann');
    if (!btn) return;
    if (!(await showConfirmModal({ title: 'Hapus Pengumuman', message: 'Hapus pengumuman ini?', confirmText: 'Hapus' }))) return;
    const id = btn.dataset.id;
    try {
      const data = await adminAuth.fetchApi(`api/index.php?action=admin-announcements&id=${id}`, {
        method: 'DELETE'
      });
      if (data?.success) {
        showToast('Pengumuman berhasil dihapus', 'success');
        loadData();
      } else {
        showToast(data?.message || 'Gagal menghapus pengumuman', 'error');
      }
    } catch (err) {
      showToast(err?.message || 'Koneksi gagal', 'error');
    }
  });

  loadData();
}
