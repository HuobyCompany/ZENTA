/**
 * Ormawa 2.0 - Admin Arsip Surat View (Kesekretariatan)
 * Mengelola surat masuk & surat keluar organisasi
 */
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderErrorState } from '../../components/empty-state.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { renderAdminHeader, attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { refreshIcons } from '../../core/icons.js';

let _lettersData = { letters: [], counts: { total: 0, incoming: 0, outgoing: 0 } };
let _activeType = 'all'; // all | incoming | outgoing
let _searchQuery = '';

export function renderAdminSuratView(org) {
  const shortName = org?.meta?.shortName || 'Ormawa';

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-surat-root">
      <div class="p-4 lg:p-6 flex flex-col gap-4 pb-14 lg:pb-10">
        
        <!-- CATEGORY STAT CARDS (3 Kolom Sejajar Sesuai Pola Referensi) -->
        <div class="grid grid-cols-3 gap-2">
          <button type="button" data-type="all"
            class="stat-type-btn p-3 rounded-2xl bg-white border text-left transition active:scale-95 ${_activeType === 'all' ? 'border-primary ring-2 ring-primary/20 shadow-xs' : 'border-[#E6E9F2]'}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px] font-bold text-slate-600">Semua</span>
              <div class="size-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-[12px]">
                <i data-lucide="archive"></i>
              </div>
            </div>
            <div class="text-lg font-black text-slate-900 leading-tight" id="count-total">${_lettersData.counts.total}</div>
            <div class="text-[12px] text-slate-400 mt-0.5">Semua arsip</div>
          </button>

          <button type="button" data-type="incoming"
            class="stat-type-btn p-3 rounded-2xl bg-white border text-left transition active:scale-95 ${_activeType === 'incoming' ? 'border-primary ring-2 ring-primary/20 shadow-xs' : 'border-[#E6E9F2]'}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px] font-bold text-primary">Masuk</span>
              <div class="size-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[12px]">
                <i data-lucide="inbox"></i>
              </div>
            </div>
            <div class="text-lg font-black text-primary leading-tight" id="count-incoming">${_lettersData.counts.incoming}</div>
            <div class="text-[12px] text-slate-400 mt-0.5">Surat masuk</div>
          </button>

          <button type="button" data-type="outgoing"
            class="stat-type-btn p-3 rounded-2xl bg-white border text-left transition active:scale-95 ${_activeType === 'outgoing' ? 'border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs' : 'border-[#E6E9F2]'}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[12px] font-bold text-emerald-600">Keluar</span>
              <div class="size-6 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-[12px]">
                <i data-lucide="send"></i>
              </div>
            </div>
            <div class="text-lg font-black text-emerald-600 leading-tight" id="count-outgoing">${_lettersData.counts.outgoing}</div>
            <div class="text-[12px] text-slate-400 mt-0.5">Surat keluar</div>
          </button>
        </div>

        <!-- SEARCH BAR -->
        <div class="relative lg:max-w-md">
          <i data-lucide="search" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
          <input type="text" id="letter-search-input" value="${escapeHtml(_searchQuery)}"
            placeholder="Cari perihal, nomor surat, instansi..."
            class="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#E6E9F2] text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary shadow-2xs">
        </div>

        <!-- DAFTAR SURAT -->
        <div class="flex flex-col lg:grid lg:grid-cols-2 gap-2.5 lg:gap-3.5" id="letters-list-container">
          ${renderLettersList()}
        </div>

      </div>

      <!-- STICKY FAB -->
      <a href="#/admin/surat/upload" id="btn-fab-add"
        class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center text-2xl active:scale-95 transition"
        aria-label="Upload Surat">
        <i data-lucide="upload-cloud"></i>
      </a>
    </div>

    <style>
      @keyframes slideUp {
        0% {
          opacity: 0;
          transform: translateY(100%);
        }
        100% {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .animate-slide-up {
        animation: slideUp 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      }
    </style>
  `;
}

function renderLettersList() {
  const letters = _lettersData.letters || [];
  if (!letters.length) {
    return `
      <div class="bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="file-x" class="text-2xl"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Tidak Ada Dokumen Surat</p>
        <p class="text-xs text-slate-500 mt-1">Belum ada arsip surat masuk atau keluar yang sesuai.</p>
      </div>
    `;
  }

  return letters.map(l => {
    const isIncoming = l.type === 'incoming';
    const badgeColor = isIncoming ? 'bg-primary/10 text-primary' : 'bg-emerald-50 text-emerald-600';
    const typeLabel = isIncoming ? 'Surat Masuk' : 'Surat Keluar';
    const icon = l.original_filename?.toLowerCase().endsWith('.pdf') ? 'bi-file-earmark-pdf-fill text-rose-500' : 'bi-file-earmark-word-fill text-blue-500';

    const displayName = l.subject || l.original_filename || 'Dokumen Surat';
    const displayDate = l.created_at ? new Date(l.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : (l.letter_date || '');

    return `
      <div class="bg-white rounded-[18px] p-4 border border-[#E6E9F2] shadow-2xs flex items-center gap-3">
        <div class="size-10 rounded-xl bg-slate-100 flex items-center justify-center text-lg shrink-0">
          <i class="bi ${icon}"></i>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2 py-0.5 rounded-full text-[12px] font-bold ${badgeColor}">${typeLabel}</span>
          </div>
          <h4 class="font-extrabold text-slate-900 text-sm leading-snug truncate" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}</h4>
          <p class="text-[12px] text-slate-400 mt-0.5 truncate">${escapeHtml(l.original_filename || '')} • ${escapeHtml(displayDate)}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" class="btn-delete-letter size-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center transition active:scale-95" data-id="${l.id}" title="Hapus Surat" aria-label="Hapus Surat">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
          <a href="${escapeHtml(l.file_path || '#')}" download="${escapeHtml(l.original_filename || 'surat.pdf')}" target="_blank"
            class="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 transition">
            <i data-lucide="download" class="w-3.5 h-3.5"></i>
            <span>Unduh</span>
          </a>
        </div>
      </div>
    `;
  }).join('');
}

export function attachAdminSuratListeners(org) {
  attachAdminDrawerListeners();
  loadLettersData();

  // Filter category buttons
  document.querySelectorAll('.stat-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _activeType = btn.dataset.type;
      loadLettersData();
    });
  });

  // Search input
  const searchInput = document.getElementById('letter-search-input');
  if (searchInput) {
    let debounce;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        _searchQuery = searchInput.value.trim();
        loadLettersData();
      }, 300);
    });
  }
}

async function loadLettersData() {
  const container = document.getElementById('letters-list-container');
  try {
    let url = 'api/index.php?action=admin-letters';
    if (_activeType !== 'all') url += `&type=${_activeType}`;
    if (_searchQuery) url += `&q=${encodeURIComponent(_searchQuery)}`;

    const res = await adminAuth.fetchApi(url);
    if (!res || res.error || !res.letters) {
      const msg = res?.message || 'Gagal memuat arsip surat.';
      showAdminToast(msg, 'error');
      if (container) {
        container.innerHTML = renderErrorState({ title: 'Gagal Memuat Arsip Surat', description: msg, retryId: 'btn-retry-surat' });
        document.getElementById('btn-retry-surat')?.addEventListener('click', loadLettersData);
      }
      return;
    }
    _lettersData = res;
    // Update UI counts
    const totalEl = document.getElementById('count-total');
    const incEl = document.getElementById('count-incoming');
    const outEl = document.getElementById('count-outgoing');
    if (totalEl) totalEl.textContent = res.counts.total;
    if (incEl) incEl.textContent = res.counts.incoming;
    if (outEl) outEl.textContent = res.counts.outgoing;

    // Update stat buttons active styling
    document.querySelectorAll('.stat-type-btn').forEach(btn => {
      const isAct = btn.dataset.type === _activeType;
      btn.classList.toggle('ring-2', isAct);
      btn.classList.toggle('shadow-xs', isAct);
    });

    // Update list
    if (container) {
      container.innerHTML = renderLettersList();
      attachDeleteButtons();
      refreshIcons(container);
    }
  } catch (err) {
    console.error('Failed to load letters:', err);
    showAdminToast('Terjadi kesalahan jaringan saat memuat surat', 'error');
    if (container) {
      container.innerHTML = renderErrorState({ title: 'Gagal Memuat Arsip Surat', description: 'Koneksi ke server gagal. Silakan coba lagi.', retryId: 'btn-retry-surat' });
      document.getElementById('btn-retry-surat')?.addEventListener('click', loadLettersData);
    }
  }
}

function attachDeleteButtons() {
  document.querySelectorAll('.btn-delete-letter').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!(await showConfirmModal({ title: 'Hapus Arsip Surat', message: 'Yakin ingin menghapus arsip surat ini?', confirmText: 'Hapus' }))) return;
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-letters&id=${id}`, {
          method: 'DELETE'
        });
        if (res?.success) {
          showAdminToast('Surat dihapus');
          loadLettersData();
        }
      } catch (err) {
        showAdminToast('Gagal menghapus');
      }
    });
  });
}

function showAdminToast(msg) {
  // Toast bersama (di atas bar navigasi, mengikuti safe-area)
  showToast(msg);
}
