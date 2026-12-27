/**
 * Ormawa 2.0 - Admin Arsip Surat & Pemberkasan View (Kesekretariatan)
 * Mengelola surat masuk, surat keluar, dan pemberkasan lainnya (notulensi, proposal, LPJ, dll.)
 */
import { escapeHtml, secureFileUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderEmptyState, renderErrorState } from '../../components/empty-state.js';
import { renderListSkeleton } from '../../components/skeleton.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { refreshIcons } from '../../core/icons.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';
import { animateRollingNumber, animateLayoutChange, applyStagger } from '../../core/motion.js';
import { setButtonProcessState } from '../../core/button-effects.js';

let _lettersData = { letters: [], counts: { total: 0, incoming: 0, outgoing: 0, other: 0 } };
let _activeType = 'all'; // all | incoming | outgoing | other
let _searchQuery = '';
let _activeSort = 'newest'; // newest | oldest | name_asc | name_desc
let _isLoading = false;

export function renderAdminSuratView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-surat-root">
      <div class="p-4 lg:p-6 flex flex-col gap-4 pb-14 lg:pb-10">

        <!-- CATEGORY STAT CARDS (4 Kolom: Semua, Masuk, Keluar, Lainnya/Notulensi) -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button type="button" data-type="all"
            class="stat-type-btn p-3 rounded-2xl bg-white border text-left transition active:scale-95 ${_activeType === 'all' ? 'border-primary ring-2 ring-primary/20 shadow-xs' : 'border-[#E6E9F2]'}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px] font-bold text-slate-600">Semua</span>
              <div class="size-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[12px]">
                <i data-lucide="archive"></i>
              </div>
            </div>
            <div class="text-lg font-black text-slate-900 leading-tight" id="count-total">${_lettersData.counts.total || 0}</div>
            <div class="text-[11px] text-slate-400 mt-0.5">Semua arsip</div>
          </button>

          <button type="button" data-type="incoming"
            class="stat-type-btn p-3 rounded-2xl bg-white border text-left transition active:scale-95 ${_activeType === 'incoming' ? 'border-primary ring-2 ring-primary/20 shadow-xs' : 'border-[#E6E9F2]'}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px] font-bold text-primary">Masuk</span>
              <div class="size-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[12px]">
                <i data-lucide="inbox"></i>
              </div>
            </div>
            <div class="text-lg font-black text-primary leading-tight" id="count-incoming">${_lettersData.counts.incoming || 0}</div>
            <div class="text-[11px] text-slate-400 mt-0.5">Surat masuk</div>
          </button>

          <button type="button" data-type="outgoing"
            class="stat-type-btn p-3 rounded-2xl bg-white border text-left transition active:scale-95 ${_activeType === 'outgoing' ? 'border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs' : 'border-[#E6E9F2]'}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px] font-bold text-emerald-600">Keluar</span>
              <div class="size-6 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-[12px]">
                <i data-lucide="send"></i>
              </div>
            </div>
            <div class="text-lg font-black text-emerald-600 leading-tight" id="count-outgoing">${_lettersData.counts.outgoing || 0}</div>
            <div class="text-[11px] text-slate-400 mt-0.5">Surat keluar</div>
          </button>

          <button type="button" data-type="other"
            class="stat-type-btn p-3 rounded-2xl bg-white border text-left transition active:scale-95 ${_activeType === 'other' ? 'border-violet-500 ring-2 ring-violet-500/20 shadow-xs' : 'border-[#E6E9F2]'}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px] font-bold text-violet-600">Lainnya</span>
              <div class="size-6 rounded-full bg-violet-50 text-violet-600 flex items-center justify-center text-[12px]">
                <i data-lucide="notebook-pen"></i>
              </div>
            </div>
            <div class="text-lg font-black text-violet-600 leading-tight" id="count-other">${_lettersData.counts.other || 0}</div>
            <div class="text-[11px] text-slate-400 mt-0.5 truncate">Notulensi &amp; berkas</div>
          </button>
        </div>

        <!-- SEARCH BAR & SORTING -->
        <div class="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div class="relative flex-1 lg:max-w-md">
            <i data-lucide="search" class="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"></i>
            <input type="text" id="letter-search-input" value="${escapeHtml(_searchQuery)}"
              placeholder="Cari perihal, notulensi, nomor surat, catatan..."
              class="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#E6E9F2] text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary shadow-2xs">
          </div>
          <div class="sm:w-56 shrink-0">
            ${renderCustomDropdown({
              id: 'letter-sort-select',
              value: _activeSort,
              icon: 'arrow-up-down',
              buttonClass: 'h-11 border-[#E6E9F2]',
              options: [
                { value: 'newest', label: 'Upload Terbaru', icon: 'clock' },
                { value: 'oldest', label: 'Upload Terlama', icon: 'history' },
                { value: 'name_asc', label: 'Urutan Nama (A – Z)', icon: 'arrow-down-a-z' },
                { value: 'name_desc', label: 'Urutan Nama (Z – A)', icon: 'arrow-up-z-a' }
              ]
            })}
          </div>
        </div>

        <!-- DAFTAR SURAT & BERKAS -->
        <div class="flex flex-col lg:grid lg:grid-cols-2 gap-2.5 lg:gap-3.5" id="letters-list-container">
          ${renderListSkeleton(4)}
        </div>

      </div>

      <!-- STICKY FAB -->
      <a href="#/admin/surat/upload" id="btn-fab-add"
        class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center text-2xl active:scale-95 transition"
        aria-label="Upload Berkas Kesekretariatan">
        <i data-lucide="upload-cloud"></i>
      </a>
    </div>
  `;
}

function renderLettersList() {
  const letters = _lettersData.letters || [];
  if (!letters.length) {
    const isFiltered = _activeType !== 'all' || Boolean(_searchQuery);
    return `
      <div class="lg:col-span-2">
        ${renderEmptyState({
          icon: isFiltered ? 'search-x' : 'folder-open',
          title: isFiltered ? 'Dokumen Tidak Ditemukan' : 'Belum Ada Arsip Kesekretariatan',
          description: isFiltered
            ? 'Tidak ada surat atau berkas pemberkasan yang cocok dengan filter atau pencarian saat ini.'
            : 'Mulai arsipkan surat masuk, surat keluar, atau notulensi rapat organisasi Anda.',
          actionText: 'Unggah Dokumen',
          actionUrl: '#/admin/surat/upload',
          actionIcon: 'upload-cloud',
          secondaryText: isFiltered ? 'Reset Filter' : '',
          secondaryId: isFiltered ? 'btn-reset-surat-filter' : ''
        })}
      </div>
    `;
  }

  return letters.map(l => {
    const type = l.type || 'incoming';
    const badgeColor = type === 'incoming'
      ? 'bg-primary/10 text-primary'
      : type === 'outgoing'
      ? 'bg-emerald-50 text-emerald-600'
      : 'bg-violet-50 text-violet-700';
    const typeLabel = type === 'incoming'
      ? 'Surat Masuk'
      : type === 'outgoing'
      ? 'Surat Keluar'
      : 'Notulensi / Lainnya';
    const icon = l.original_filename?.toLowerCase().endsWith('.pdf')
      ? 'bi-file-earmark-pdf-fill text-rose-500'
      : 'bi-file-earmark-text-fill text-blue-500';

    const displayName = l.subject || l.original_filename || 'Dokumen Arsip';
    const displayDate = l.created_at
      ? new Date(l.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
      : (l.letter_date || '');

    return `
      <div data-layout-id="letter-${l.id}" class="bg-white rounded-[18px] p-4 border border-[#E6E9F2] shadow-2xs flex items-center gap-3 hover:border-slate-300 transition">
        <div class="size-10 rounded-xl bg-slate-100 flex items-center justify-center text-lg shrink-0">
          <i class="bi ${icon}"></i>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badgeColor}">${typeLabel}</span>
          </div>
          <h4 class="font-extrabold text-slate-900 text-sm leading-snug truncate" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}</h4>
          ${l.notes ? `<p class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(l.notes)}</p>` : ''}
          <p class="text-[11px] text-slate-400 mt-0.5 truncate">${escapeHtml(l.original_filename || '')} • ${escapeHtml(displayDate)}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" class="btn-delete-letter size-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center transition active:scale-95" data-id="${l.id}" title="Hapus Dokumen" aria-label="Hapus Dokumen">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
          <a href="${escapeHtml(l.file_path ? secureFileUrl(l.file_path) : '#')}" download="${escapeHtml(l.original_filename || 'dokumen.pdf')}" target="_blank"
            class="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 transition">
            <i data-lucide="download" class="w-3.5 h-3.5"></i>
            <span>Unduh</span>
          </a>
        </div>
      </div>
    `;
  }).join('');
}

export function attachAdminSuratListeners() {
  attachAdminDrawerListeners();
  initCustomDropdowns(document.getElementById('admin-surat-root'));
  loadLettersData({ initial: true });

  // Filter category buttons
  document.querySelectorAll('.stat-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _activeType = btn.dataset.type;
      loadLettersData();
    });
  });

  // Sort select
  const sortSelect = document.getElementById('letter-sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      _activeSort = sortSelect.value || 'newest';
      loadLettersData();
    });
  }

  // Search input
  const searchInput = document.getElementById('letter-search-input');
  if (searchInput) {
    let debounce;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        _searchQuery = searchInput.value.trim();
        loadLettersData();
      }, 280);
    });
  }
}

async function loadLettersData({ initial = false } = {}) {
  const container = document.getElementById('letters-list-container');
  if (initial && container && !_isLoading) {
    container.innerHTML = `<div class="lg:col-span-2">${renderListSkeleton(4)}</div>`;
  }
  _isLoading = true;

  try {
    let url = `api/index.php?action=admin-letters&sort=${encodeURIComponent(_activeSort)}`;
    if (_activeType !== 'all') url += `&type=${_activeType}`;
    if (_searchQuery) url += `&q=${encodeURIComponent(_searchQuery)}`;

    const res = await adminAuth.fetchApi(url);
    if (!res || res.error || !res.letters) {
      const msg = res?.message || 'Gagal memuat arsip kesekretariatan.';
      showToast(msg, 'error');
      if (container) {
        container.innerHTML = `<div class="lg:col-span-2">${renderErrorState({ title: 'Gagal Memuat Arsip', description: msg, retryId: 'btn-retry-surat' })}</div>`;
        document.getElementById('btn-retry-surat')?.addEventListener('click', () => loadLettersData({ initial: true }));
      }
      return;
    }

    _lettersData = res;
    const startOpts = initial ? { startValue: 0 } : {};
    animateRollingNumber(document.getElementById('count-total'), res.counts.total || 0, startOpts);
    animateRollingNumber(document.getElementById('count-incoming'), res.counts.incoming || 0, startOpts);
    animateRollingNumber(document.getElementById('count-outgoing'), res.counts.outgoing || 0, startOpts);
    animateRollingNumber(document.getElementById('count-other'), res.counts.other || 0, startOpts);

    // Update stat buttons active styling
    document.querySelectorAll('.stat-type-btn').forEach(btn => {
      const type = btn.dataset.type;
      const isAct = type === _activeType;
      btn.classList.toggle('ring-2', isAct);
      btn.classList.toggle('shadow-xs', isAct);
      btn.classList.toggle('border-primary', isAct && (type === 'all' || type === 'incoming'));
      btn.classList.toggle('ring-primary/20', isAct && (type === 'all' || type === 'incoming'));
      btn.classList.toggle('border-emerald-500', isAct && type === 'outgoing');
      btn.classList.toggle('ring-emerald-500/20', isAct && type === 'outgoing');
      btn.classList.toggle('border-violet-500', isAct && type === 'other');
      btn.classList.toggle('ring-violet-500/20', isAct && type === 'other');
    });

    if (container) {
      if (initial) {
        container.innerHTML = renderLettersList();
        applyStagger(container, '[data-layout-id]', { delayStep: 50, maxItems: 14 });
      } else {
        animateLayoutChange(container, () => {
          container.innerHTML = renderLettersList();
        }, '[data-layout-id]');
      }
      attachDeleteButtons();
      document.getElementById('btn-reset-surat-filter')?.addEventListener('click', () => {
        _activeType = 'all';
        _searchQuery = '';
        const input = document.getElementById('letter-search-input');
        if (input) input.value = '';
        loadLettersData();
      });
      refreshIcons(container);
    }
  } catch (err) {
    console.error('Failed to load letters:', err);
    showToast('Terjadi kesalahan jaringan saat memuat arsip', 'error');
    if (container) {
      container.innerHTML = `<div class="lg:col-span-2">${renderErrorState({ title: 'Gagal Memuat Arsip', description: 'Koneksi ke server gagal. Silakan coba lagi.', retryId: 'btn-retry-surat' })}</div>`;
      document.getElementById('btn-retry-surat')?.addEventListener('click', () => loadLettersData({ initial: true }));
    }
  } finally {
    _isLoading = false;
  }
}

function attachDeleteButtons() {
  document.querySelectorAll('.btn-delete-letter').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!(await showConfirmModal({ title: 'Hapus Arsip Dokumen', message: 'Yakin ingin menghapus dokumen arsip ini?', confirmText: 'Hapus' }))) return;
      setButtonProcessState(btn, 'loading', '');
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-letters&id=${id}`, {
          method: 'DELETE'
        });
        if (res?.success) {
          showToast('Dokumen arsip dihapus', 'success');
          loadLettersData();
        } else {
          setButtonProcessState(btn, 'error');
        }
      } catch {
        setButtonProcessState(btn, 'error');
        showToast('Gagal menghapus dokumen', 'error');
      }
    });
  });
}
