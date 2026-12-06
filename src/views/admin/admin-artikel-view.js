/**
 * Ormawa 2.0 - Admin Artikel View (#/admin/artikel)
 * Mengelola artikel & berita organisasi
 */
import { escapeHtml } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { renderAdminHeader, attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { refreshIcons } from '../../core/icons.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';
import { showConfirmModal } from '../../components/confirm-modal.js';

let _articles = [];
let _editingId = null;

export function renderAdminArtikelView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-artikel-root">
      <div class="p-4 lg:p-6 flex flex-col gap-4 pb-14 lg:pb-10">

        <!-- LIST ARTIKEL -->
        <div class="flex flex-col lg:grid lg:grid-cols-2 xl:grid-cols-3 gap-3 lg:gap-4" id="artikel-list-container">
          <div class="lg:col-span-full p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
            <i data-lucide="loader-2" class="animate-spin text-2xl"></i>
            <p class="text-[12px] mt-2">Memuat artikel...</p>
          </div>
        </div>

      </div>
    </div>

    <!-- FAB -->
    <a href="#/admin/artikel/tulis" id="btn-fab-artikel"
      class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center active:scale-95 transition"
      aria-label="Tulis Artikel Baru" title="Tulis Artikel Baru">
      <i data-lucide="plus" class="text-2xl"></i>
    </a>
  `;
}

function renderArtikelList() {
  if (!_articles.length) {
    return `
      <div class="lg:col-span-full bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="newspaper" class="text-2xl"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Belum Ada Artikel</p>
        <p class="text-xs text-slate-500 mt-1">Tekan tombol + untuk membuat artikel pertama.</p>
      </div>
    `;
  }

  return _articles.map(a => {
    const isPublished = a.status === 'published';
    const badgeClass = isPublished
      ? 'bg-emerald-100 text-emerald-700'
      : 'bg-slate-100 text-slate-500';
    const badgeLabel = isPublished ? 'Published' : 'Draft';
    const preview = (a.content || '').substring(0, 100);
    const date = a.created_at ? a.created_at.substring(0, 10) : '';

    return `
      <div class="bg-white rounded-[20px] p-4 border border-[#E6E9F2] shadow-2xs flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-full text-[12px] font-bold ${badgeClass}">${escapeHtml(badgeLabel)}</span>
            <span class="px-2 py-0.5 rounded-full text-[12px] font-bold bg-primary/10 text-primary">${escapeHtml(a.tag || 'Berita')}</span>
          </div>
          <span class="text-[12px] text-slate-400 shrink-0">${escapeHtml(date)}</span>
        </div>
        <h3 class="font-black text-slate-900 text-[15px] leading-snug line-clamp-2">${escapeHtml(a.title || '')}</h3>
        <p class="text-[12px] text-slate-500 leading-relaxed line-clamp-2">${escapeHtml(preview)}${(a.content || '').length > 100 ? '...' : ''}</p>
        <div class="flex items-center gap-2 pt-1">
          <a href="#/admin/artikel/edit/${a.id}" class="flex-1 h-8 rounded-lg bg-[var(--color-primary-10)] text-primary font-bold text-[12px] flex items-center justify-center gap-1.5 active:scale-95 transition">
            <i data-lucide="edit-3" class="w-3.5 h-3.5"></i> Edit
          </a>
          <button type="button" class="btn-delete-artikel h-8 px-3 rounded-lg bg-rose-50 text-rose-600 font-bold text-[12px] flex items-center justify-center gap-1.5 active:scale-95 transition"
            data-id="${a.id}">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Hapus
          </button>
        </div>
      </div>
    `;
  }).join('');
}

export function attachAdminArtikelListeners(org) {
  attachAdminDrawerListeners();
  loadArtikel();
}

async function loadArtikel() {
  const container = document.getElementById('artikel-list-container');
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-articles');
    _articles = res?.articles || [];
    if (container) {
      container.innerHTML = renderArtikelList();
      attachArtikelActionButtons();
      refreshIcons(container);
    }
  } catch {
    if (container) container.innerHTML = `<div class="p-4 text-center text-rose-500 text-xs">Gagal memuat artikel</div>`;
  }
}

function attachArtikelActionButtons() {
  // Delete buttons
  document.querySelectorAll('.btn-delete-artikel').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!(await showConfirmModal({ title: 'Hapus Artikel', message: 'Yakin ingin menghapus artikel ini?', confirmText: 'Hapus' }))) return;
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-articles&id=${id}`, {
          method: 'DELETE'
        });
        if (res?.success) {
          showAdminToast('Artikel dihapus');
          loadArtikel();
        } else {
          showAdminToast('Gagal menghapus artikel');
        }
      } catch {
        showAdminToast('Terjadi kesalahan jaringan');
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
