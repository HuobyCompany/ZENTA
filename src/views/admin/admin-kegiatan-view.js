/**
 * Ormawa 2.0 - Admin Kegiatan View (#/admin/kegiatan)
 * Manajemen Program Kerja & Acara Organisasi
 * Dilengkapi pembagian Proker vs Kegiatan, pengelolaan kepanitiaan, dan soft-delete aman
 */
import { escapeHtml, resolvePhotoUrl, secureFileUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal, showPromptModal } from '../../components/confirm-modal.js';
import { renderListSkeleton } from '../../components/skeleton.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { refreshIcons } from '../../core/icons.js';
import { exportMultiSheetXlsx, exportRowsToCsv } from '../../core/excel-export.js';

let _eventsList = [];
let _allOrgMembers = [];
let _activeCommitteeEventId = null;
let _activeParticipantsEventId = null;

export function renderAdminKegiatanView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-kegiatan-root">
      <div class="p-4 lg:p-6 flex flex-col gap-4 pb-14">
        
        <!-- TOP CONTROLS & FILTER -->
        <div class="bg-white rounded-2xl p-3.5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
          <!-- BARIS 1: FILTER TABS (Semua | Program Kerja | Kegiatan | Internal) -->
          <div class="grid grid-cols-4 gap-2 w-full">
            <button type="button" class="btn-filter-category py-2 px-1 rounded-xl text-xs font-bold bg-primary text-white text-center transition shadow-2xs" data-filter="all">Semua</button>
            <button type="button" class="btn-filter-category py-2 px-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 text-center transition" data-filter="proker">Program Kerja</button>
            <button type="button" class="btn-filter-category py-2 px-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 text-center transition" data-filter="kegiatan">Kegiatan</button>
            <button type="button" class="btn-filter-category py-2 px-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 text-center transition" data-filter="internal">Internal</button>
          </div>

          <!-- BARIS 2: SEARCH BAR & EXPORT KEUANGAN EVENT -->
          <div class="flex flex-col sm:flex-row gap-2 w-full">
            <div class="relative flex-1">
              <i data-lucide="search" class="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"></i>
              <input type="text" id="input-search-events" placeholder="Cari kegiatan atau program kerja..."
                class="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[#E6E9F2] text-xs bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
            </div>
            <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
              <a href="#/admin/kegiatan/pendaftaran"
                class="h-10 px-3 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary border border-primary/20 font-bold text-xs flex items-center gap-1.5 transition active:scale-95">
                <i data-lucide="ticket" class="w-4 h-4"></i>
                <span>Dashboard Pembayaran</span>
              </a>
              <button type="button" id="btn-export-events-xlsx"
                class="h-10 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs flex items-center gap-1.5 transition active:scale-95">
                <i data-lucide="file-spreadsheet" class="w-4 h-4"></i>
                <span>Export Keuangan (.xlsx)</span>
              </button>
              <button type="button" id="btn-export-events-csv"
                class="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition active:scale-95">
                <i data-lucide="download" class="w-4 h-4"></i>
                <span>CSV</span>
              </button>
            </div>
          </div>
        </div>

        <!-- EVENTS LIST CONTAINER -->
        <div class="flex flex-col lg:grid lg:grid-cols-2 gap-3 lg:gap-4" id="admin-events-container">
          <div class="lg:col-span-2">${renderListSkeleton(4)}</div>
        </div>

      </div>

      <!-- MODAL KELOLA PANITIA PROKER -->
      <div id="modal-manage-committee" class="hidden fixed inset-0 z-[80] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
        <div class="bg-white rounded-2xl border border-[#E6E9F2] w-full max-w-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] my-auto">
          <div class="p-4 border-b border-[#E6E9F2] flex items-center justify-between bg-slate-50">
            <div class="min-w-0">
              <span class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-700 text-[10px] font-extrabold uppercase tracking-wide">Struktur Kepanitiaan</span>
              <h3 id="modal-committee-event-title" class="text-sm sm:text-base font-black text-slate-900 truncate mt-0.5">Panitia Pelaksana</h3>
            </div>
            <button type="button" id="btn-close-committee-modal" class="w-8 h-8 rounded-lg bg-slate-200/70 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-sm transition">
              <i data-lucide="x"></i>
            </button>
          </div>

          <div class="p-4 overflow-y-auto flex flex-col gap-4">
            <!-- FORM ASSIGN PANITIA -->
            <form id="form-assign-committee" class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3">
              <span class="text-xs font-black uppercase text-slate-700 tracking-wider">Tugaskan Anggota ke Kepanitiaan</span>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Pilih Anggota *</label>
                  <select id="select-committee-member" required class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium bg-white focus:border-primary focus:outline-none">
                    <option value="">-- Pilih Anggota --</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Jabatan Panitia *</label>
                  <input type="text" id="input-committee-role" required placeholder="Mis: Ketua Pelaksana / Sie Acara"
                    class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium bg-white focus:border-primary focus:outline-none">
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Divisi / Seksi</label>
                  <select id="select-committee-division" class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium bg-white focus:border-primary focus:outline-none">
                    <option value="">Panitia Inti (Tanpa Divisi)</option>
                  </select>
                </div>
                <div class="flex items-end">
                  <button type="submit" id="btn-save-committee-member" class="w-full h-10 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95 shadow-xs">
                    <i data-lucide="user-plus"></i>
                    <span>Tugaskan Panitia</span>
                  </button>
                </div>
              </div>
            </form>

            <!-- DAFTAR PANITIA SAAT INI -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="text-xs font-bold text-slate-700 uppercase tracking-wider">Anggota Panitia Terdaftar</span>
                <span id="committee-count-badge" class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">0 Panitia</span>
              </div>
              <div id="committee-members-container" class="flex flex-col gap-2 max-h-60 overflow-y-auto">
                <div class="p-4 text-center text-slate-400 text-xs">Memuat data panitia...</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- MODAL KELOLA PESERTA, VERIFIKASI BAYAR & KEUANGAN EVENT -->
      <div id="modal-event-participants" class="hidden fixed inset-0 z-[80] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
        <div class="bg-white rounded-2xl border border-[#E6E9F2] w-full max-w-2xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] my-auto">
          <div class="p-4 border-b border-[#E6E9F2] flex items-center justify-between bg-slate-50 gap-2">
            <div class="min-w-0">
              <span class="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wide">Peserta, Tiket & Keuangan Event</span>
              <h3 id="modal-participants-event-title" class="text-sm sm:text-base font-black text-slate-900 truncate mt-0.5">Daftar Peserta</h3>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" id="btn-export-single-event-xlsx" class="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition">
                <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i>
                <span>Export Keuangan</span>
              </button>
              <button type="button" id="btn-close-participants-modal" class="w-8 h-8 rounded-lg bg-slate-200/70 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-sm transition">
                <i data-lucide="x"></i>
              </button>
            </div>
          </div>

          <div class="p-4 overflow-y-auto flex flex-col gap-3">
            <!-- RINGKASAN KEUANGAN & PESERTA -->
            <div id="event-participants-summary" class="grid grid-cols-2 sm:grid-cols-4 gap-2"></div>

            <!-- DAFTAR PESERTA -->
            <div id="event-participants-list" class="flex flex-col gap-2">
              <div class="p-6 text-center text-slate-400 text-xs">Memuat data peserta...</div>
            </div>
          </div>
        </div>
      </div>

      <!-- STICKY FAB -->
      <a href="#/admin/kegiatan/tambah" id="btn-fab-add"
        class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center text-2xl active:scale-95 transition"
        aria-label="Tambah Kegiatan" title="Tambah Kegiatan">
        <i data-lucide="plus"></i>
      </a>
    </div>
  `;
}

function renderEventsListCards(events) {
  if (!events || !events.length) {
    return `
      <div class="lg:col-span-2 p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
        <i data-lucide="calendar" class="text-3xl"></i>
        <p class="text-[13px] font-medium mt-2">Belum ada kegiatan yang dibuat</p>
      </div>
    `;
  }

  return events.map(ev => {
    const isPaid = ev.price > 0;
    const isProker = ev.category_type === 'proker';
    const isInternal = ev.category_type === 'internal';
    const sponsors = ev.sponsor_logos || [];
    const dateFormatted = ev.date ? new Date(ev.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
    const timeFormatted = (ev.start_time || '').slice(0, 5)
      ? (ev.start_time || '').slice(0, 5) + ((ev.end_time || '').slice(0, 5) ? ' - ' + (ev.end_time || '').slice(0, 5) : '')
      : '';

    return `
      <div class="bg-white rounded-[22px] border border-[#E6E9F2] p-4 flex flex-col gap-3 shadow-2xs hover:border-slate-300 transition">
        
        <!-- Header status, category & sponsors -->
        <div class="flex items-center justify-between gap-2 border-b border-[#E6E9F2] pb-2.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
              isProker ? 'bg-purple-50 text-purple-700 border-purple-200' : (isInternal ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-sky-50 text-sky-700 border-sky-200')
            }">
              <i class="bi ${isProker ? 'bi-diagram-3-fill' : (isInternal ? 'bi-calendar-event' : 'bi-calendar-event')}"></i>
              ${isProker ? 'Program Kerja' : (isInternal ? 'Kegiatan Internal' : 'Kegiatan')}
            </span>

            ${sponsors.length > 0 ? sponsors.map(s => `
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                <i data-lucide="star" class="text-[11px] text-amber-500"></i>
                ${escapeHtml(typeof s === 'string' ? s : (s.name || 'Sponsor'))}
              </span>
            `).join('') : ''}
          </div>

          ${!isInternal ? `
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${isPaid ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'}">
              ${isPaid ? 'Rp\u00a0' + Number(ev.price).toLocaleString('id-ID') : 'Gratis'}
            </span>
          ` : ''}
        </div>

        <div>
          <h3 class="text-sm sm:text-base font-black text-slate-900 leading-snug">${escapeHtml(ev.title)}</h3>
          <p class="text-xs text-slate-500 mt-0.5 line-clamp-2">${escapeHtml(ev.description || '')}</p>
        </div>

        <!-- TANGGAL & TEMPAT -->
        <div class="flex items-center gap-4 text-xs text-slate-600 pt-2 border-t border-slate-100 flex-wrap">
          <span class="flex items-center gap-1.5 font-semibold">
            <i data-lucide="calendar" class="w-3.5 h-3.5 text-slate-400"></i>
            <span>${dateFormatted}${timeFormatted ? ' • ' + timeFormatted : ''}</span>
          </span>
          <span class="flex items-center gap-1.5 font-semibold">
            <i data-lucide="map-pin" class="w-3.5 h-3.5 text-slate-400"></i>
            <span>${escapeHtml(ev.location || 'Kampus')}</span>
          </span>
        </div>

        <!-- TOMBOL AKSI: DELETE JAUH DARI JEMPOL (KIRI), PRESENSI DEKAT DENGAN JEMPOL (KANAN) -->
        <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
          <!-- DELETE (KIRI / JAUH DARI JEMPOL KANAN) -->
          <button type="button" class="btn-delete-event h-9 w-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition shrink-0 active:scale-95 border border-rose-200/60 shadow-2xs"
            data-event-id="${ev.id}" data-event-title="${escapeHtml(ev.title)}" title="Hapus Kegiatan" aria-label="Hapus Kegiatan">
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-rose-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6h18"></path>
              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
              <line x1="10" y1="11" x2="10" y2="17"></line>
              <line x1="14" y1="11" x2="14" y2="17"></line>
            </svg>
          </button>

          <!-- AKSI UTAMA (KANAN / DEKAT KE JEMPOL) -->
          <div class="flex items-center gap-1.5 ml-auto flex-wrap">
            <a href="#/admin/kegiatan/edit/${ev.id}" class="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition">
              <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
              <span>Edit</span>
            </a>

            ${isProker ? `
              <a href="#/admin/kegiatan/kepanitiaan/${ev.id}" class="h-9 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs flex items-center gap-1.5 transition shadow-2xs border border-purple-200/50" title="Kelola Struktur Kepanitiaan">
                <i data-lucide="users" class="w-3.5 h-3.5"></i>
                <span>Struktur Panitia</span>
              </a>
            ` : ''}

            ${isInternal ? '' : `
              <button type="button" class="btn-manage-participants h-9 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/60 font-bold text-xs flex items-center gap-1.5 transition"
                data-event-id="${ev.id}" data-event-title="${escapeHtml(ev.title)}">
                <i data-lucide="ticket" class="w-3.5 h-3.5"></i>
                <span>Peserta (${Number(ev.registered_count || 0)})</span>
                ${Number(ev.pending_verification_count || 0) > 0 ? `<span class="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black">${ev.pending_verification_count}</span>` : ''}
              </button>
            `}

            <a href="#/admin/kegiatan/presensi/${ev.id}" class="btn-event-attendance h-9 px-4 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs flex items-center gap-1.5 transition shadow-2xs">
              <i data-lucide="qr-code" class="w-3.5 h-3.5"></i>
              <span>Presensi</span>
            </a>
          </div>
        </div>

      </div>
    `;
  }).join('');
}

export function attachAdminKegiatanListeners(org) {
  attachAdminDrawerListeners();
  const container = document.getElementById('admin-events-container');
  const searchInput = document.getElementById('input-search-events');
  let currentCategory = 'all';
  let currentSearch = '';

  const filterAndRender = () => {
    let filtered = _eventsList;
    if (currentCategory !== 'all') {
      filtered = filtered.filter(e => (e.category_type || 'kegiatan') === currentCategory);
    }
    if (currentSearch) {
      filtered = filtered.filter(e => 
        (e.title || '').toLowerCase().includes(currentSearch) ||
        (e.location || '').toLowerCase().includes(currentSearch)
      );
    }
    if (container) {
      container.innerHTML = renderEventsListCards(filtered);
      attachCardActions();
      refreshIcons(container);
    }
  };

  const loadEvents = async () => {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-events');
      _eventsList = res.events || [];
      filterAndRender();
    } catch {
      if (container) container.innerHTML = `<div class="p-4 text-center text-rose-500 text-xs">Gagal memuat kegiatan</div>`;
    }
  };

  // Category filter buttons
  document.querySelectorAll('.btn-filter-category').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-filter-category').forEach(b => {
        b.className = 'btn-filter-category py-2 px-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 text-center transition';
      });
      btn.className = 'btn-filter-category py-2 px-1 rounded-xl text-xs font-bold bg-primary text-white text-center transition shadow-2xs';
      currentCategory = btn.dataset.filter;
      filterAndRender();
    });
  });

  // Search input
  searchInput?.addEventListener('input', () => {
    currentSearch = searchInput.value.toLowerCase().trim();
    filterAndRender();
  });

  const loadOrgMembers = async () => {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-members');
      _allOrgMembers = res?.members || [];
      const select = document.getElementById('select-committee-member');
      if (select) {
        select.innerHTML = '<option value="">-- Pilih Anggota --</option>' + 
          _allOrgMembers.map(m => `<option value="${m.id}">${escapeHtml(m.name)} (${escapeHtml(m.nim || m.member_number || '-')})</option>`).join('');
      }
    } catch (err) {
      console.error('Failed to load org members for committee:', err);
      showToast('Gagal memuat daftar anggota kepanitiaan', 'error');
    }
  };

  const loadCommitteeData = async (eventId) => {
    const listCont = document.getElementById('committee-members-container');
    const badge = document.getElementById('committee-count-badge');
    const divSelect = document.getElementById('select-committee-division');

    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${eventId}`);
      if (!res?.success) throw new Error(res?.message || 'Gagal');

      const divisions = res.divisions || [];
      const members = res.members || [];

      if (badge) badge.textContent = `${members.length} Panitia`;

      if (divSelect) {
        divSelect.innerHTML = '<option value="">Panitia Inti (Tanpa Divisi)</option>' +
          divisions.map(d => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
      }

      if (listCont) {
        if (!members.length) {
          listCont.innerHTML = `<div class="p-6 text-center text-slate-400 text-xs">Belum ada panitia yang ditugaskan pada proker ini.</div>`;
        } else {
          listCont.innerHTML = members.map(m => `
            <div class="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-3 shadow-2xs">
              <div class="min-w-0">
                <h4 class="text-xs font-bold text-slate-900 truncate">${escapeHtml(m.member_name)}</h4>
                <div class="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                  <span class="font-extrabold text-indigo-700">${escapeHtml(m.role_label)}</span>
                  <span>•</span>
                  <span>${escapeHtml(m.division_name || 'Panitia Inti')}</span>
                  ${m.nim ? `<span class="text-slate-400 font-mono">(${escapeHtml(m.nim)})</span>` : ''}
                </div>
              </div>
              <button type="button" class="btn-remove-committee h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition shrink-0"
                data-cm-id="${m.committee_member_id}" data-event-id="${eventId}" title="Hapus dari Panitia">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          `).join('');
          refreshIcons(listCont);

          // Bind remove buttons
          listCont.querySelectorAll('.btn-remove-committee').forEach(rb => {
            rb.addEventListener('click', async () => {
              const cmId = rb.dataset.cmId;
              try {
                const r = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${eventId}`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ sub_action: 'remove_member', committee_member_id: cmId })
                });
                if (r?.success) {
                  showToast('Panitia berhasil dihapus', 'success');
                  loadCommitteeData(eventId);
                } else {
                  showToast(r?.message || 'Gagal menghapus panitia', 'error');
                }
              } catch {
                showToast('Terjadi kesalahan jaringan', 'error');
              }
            });
          });
        }
      }
    } catch (err) {
      if (listCont) listCont.innerHTML = `<div class="p-4 text-center text-rose-500 text-xs">Gagal memuat panitia</div>`;
    }
  };

  const loadEventParticipants = async (eventId) => {
    const sumEl = document.getElementById('event-participants-summary');
    const listEl = document.getElementById('event-participants-list');
    if (listEl) listEl.innerHTML = `<div class="p-6 text-center text-slate-400 text-xs">Memuat data peserta...</div>`;

    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-participants&event_id=${eventId}`);
      if (!res?.success) throw new Error(res?.message || 'Gagal');
      const s = res.summary || {};
      const list = res.participants || [];

      if (sumEl) {
        sumEl.innerHTML = `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <span class="text-[10px] font-bold text-slate-400 uppercase block">Total Pendaftar</span>
            <span class="text-sm font-black text-slate-900">${s.total_registered || 0} <span class="text-[10px] font-normal text-slate-500">(${s.checked_in || 0} hadir)</span></span>
          </div>
          <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <span class="text-[10px] font-bold text-emerald-700 uppercase block">Pemasukan Tiket</span>
            <span class="text-sm font-black text-emerald-800">Rp ${Number(s.ticket_revenue || 0).toLocaleString('id-ID')}</span>
          </div>
          <div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
            <span class="text-[10px] font-bold text-rose-700 uppercase block">Pengeluaran Event</span>
            <span class="text-sm font-black text-rose-800">Rp ${Number(s.total_expense || 0).toLocaleString('id-ID')}</span>
          </div>
          <div class="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
            <span class="text-[10px] font-bold text-indigo-700 uppercase block">Saldo Bersih</span>
            <span class="text-sm font-black text-indigo-900">Rp ${Number(s.net_balance || 0).toLocaleString('id-ID')}</span>
          </div>
        `;
      }

      if (listEl) {
        if (!list.length) {
          listEl.innerHTML = `<div class="p-6 text-center text-slate-400 text-xs">Belum ada peserta yang mendaftar.</div>`;
        } else {
          listEl.innerHTML = list.map(pt => {
            const needAction = pt.payment_status === 'menunggu_verifikasi' || (pt.payment_status === 'gratis' && pt.status === 'menunggu') || pt.payment_status === 'menunggu';
            const badgeCls = pt.payment_status === 'lunas' || (pt.payment_status === 'gratis' && pt.status === 'disetujui')
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : (pt.payment_status === 'menunggu_verifikasi' ? 'bg-sky-50 text-sky-700 border-sky-200'
                : (pt.payment_status === 'ditolak' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-700 border-amber-200'));
            return `
              <div class="p-3 rounded-xl bg-white border border-slate-200 flex flex-col gap-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-xs font-black text-slate-900">${escapeHtml(pt.participant_name || '-')}</span>
                      <span class="text-[10px] font-mono text-slate-400">${escapeHtml(pt.registration_code || '')}</span>
                    </div>
                    <p class="text-[11px] text-slate-500 mt-0.5">
                      ${escapeHtml(pt.participant_phone || '-')} • ${escapeHtml(pt.participant_prodi || '-')}
                      ${Number(pt.amount) > 0 ? ` • <strong>Rp ${Number(pt.amount).toLocaleString('id-ID')}</strong> (${escapeHtml(pt.payment_method)})` : ' • Gratis'}
                    </p>
                  </div>
                  <span class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black border ${badgeCls}">
                    ${escapeHtml((pt.payment_status || '').replace('_', ' ').toUpperCase())}
                  </span>
                </div>

                <div class="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-slate-100">
                  <div class="flex items-center gap-2 text-[11px]">
                    ${pt.proof_path && pt.proof_path !== 'GATEWAY_VERIFIED' ? `
                      <a href="${escapeHtml(secureFileUrl(pt.proof_path))}" target="_blank" class="text-primary font-bold underline">Lihat Bukti Bayar</a>
                    ` : ''}
                    ${pt.checked_in_at ? `<span class="text-indigo-700 font-bold">✓ Hadir (${escapeHtml(pt.checked_in_at)})</span>` : ''}
                  </div>
                  ${needAction ? `
                    <div class="flex items-center gap-1.5 ml-auto">
                      <button type="button" class="btn-verify-ep h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                        data-ep-id="${pt.id}" data-decision="approve">Verifikasi / Setujui</button>
                      <button type="button" class="btn-verify-ep h-7 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[11px] font-bold"
                        data-ep-id="${pt.id}" data-decision="reject">Tolak</button>
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('');

          listEl.querySelectorAll('.btn-verify-ep').forEach(btn => {
            btn.addEventListener('click', async () => {
              const epId = btn.dataset.epId;
              const decision = btn.dataset.decision;
              let reason = '';
              if (decision === 'reject') {
                const inputReason = await showPromptModal({
                  title: 'Tolak Pendaftaran / Pembayaran',
                  message: 'Masukkan alasan penolakan untuk peserta ini.',
                  inputLabel: 'Alasan Penolakan',
                  inputPlaceholder: 'Bukti pembayaran tidak valid',
                  defaultValue: 'Bukti pembayaran tidak valid',
                  required: true,
                  requiredMessage: 'Alasan penolakan wajib diisi',
                  confirmText: 'Tolak',
                  cancelText: 'Batal',
                  variant: 'danger'
                });
                if (inputReason === null) return;
                reason = inputReason;
              }
              try {
                const vr = await adminAuth.fetchApi('api/index.php?action=admin-verify-event-payment', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ participant_id: epId, decision, reason })
                });
                if (!vr?.success) throw new Error(vr?.message || 'Gagal');
                showToast(vr.message, 'success');
                loadEventParticipants(eventId);
                loadEvents();
              } catch (err) {
                showToast(err.message || 'Gagal memproses verifikasi', 'error');
              }
            });
          });
        }
      }
    } catch (err) {
      if (listEl) listEl.innerHTML = `<div class="p-4 text-center text-rose-500 text-xs">${escapeHtml(err.message || 'Gagal memuat peserta')}</div>`;
    }
  };

  const exportEventFinance = async (eventId = 0, format = 'xlsx') => {
    try {
      showToast('Menyiapkan laporan keuangan event…', 'info');
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-finance-report${eventId ? `&event_id=${eventId}` : ''}`);
      if (!res?.success) throw new Error(res?.message || 'Gagal mengambil data');

      const s = res.summary || {};
      const evs = res.events || [];

      const summaryRows = [
        ['LAPORAN KEUANGAN EVENT ORGANISASI'],
        ['Tanggal Cetak', new Date().toLocaleString('id-ID')],
        [],
        ['Ringkasan Umum', 'Nominal / Jumlah'],
        ['Total Event', s.total_events || 0],
        ['Total Pemasukan Tiket (Lunas)', Number(s.ticket_income || 0)],
        ['Total Pemasukan Lain (Sponsor/Kas Event)', Number(s.other_income || 0)],
        ['Total Pengeluaran Event', Number(s.total_expense || 0)],
        ['Potensi Tertunda (Menunggu Verifikasi)', Number(s.pending_income || 0)],
        ['Saldo / Laba Bersih Event', Number(s.net_balance || 0)],
        [],
        ['Rincian Pemasukan per Metode Pembayaran', 'Jumlah Tiket', 'Total (Rp)']
      ];
      Object.entries(s.by_method || {}).forEach(([m, v]) => {
        summaryRows.push([m, v.count, Number(v.total || 0)]);
      });

      const eventRows = [
        ['No', 'Nama Event', 'Tanggal', 'Jenis', 'Harga Tiket (Rp)', 'Total Pendaftar', 'Tiket Lunas', 'Pemasukan Tiket (Rp)', 'Pemasukan Lain (Rp)', 'Pengeluaran (Rp)', 'Saldo Bersih (Rp)']
      ];
      const participantRows = [
        ['Nama Event', 'Kode Tiket', 'Nama Peserta', 'No. WhatsApp', 'Metode Bayar', 'Status Bayar', 'Nominal (Rp)', 'No. Kwitansi', 'Tgl Bayar']
      ];
      const expenseRows = [
        ['Nama Event', 'Tanggal', 'Judul Transaksi', 'Kategori', 'Jenis', 'Nominal (Rp)', 'Keterangan']
      ];

      evs.forEach((ev, idx) => {
        eventRows.push([
          idx + 1, ev.title, ev.event_date, ev.type, Number(ev.price || 0),
          ev.total_participants, ev.paid_count, Number(ev.ticket_income || 0),
          Number(ev.other_income || 0), Number(ev.total_expense || 0), Number(ev.net_balance || 0)
        ]);
        (ev.participants || []).forEach(pt => {
          participantRows.push([
            ev.title, pt.registration_code || '', pt.participant_name || '', pt.participant_phone || '',
            pt.payment_method || '', pt.payment_status || '', Number(pt.amount || 0),
            pt.receipt_no || '-', pt.paid_at || '-'
          ]);
        });
        (ev.finances || []).forEach(fn => {
          expenseRows.push([
            ev.title, fn.transaction_date || '', fn.title || '', fn.category || '',
            fn.transaction_type === 'income' ? 'Pemasukan' : 'Pengeluaran', Number(fn.amount || 0), fn.description || '-'
          ]);
        });
      });

      const dateTag = new Date().toISOString().slice(0, 10);
      if (format === 'csv') {
        exportRowsToCsv(`Laporan_Keuangan_Event_${dateTag}.csv`, [...summaryRows, [], ...eventRows]);
      } else {
        await exportMultiSheetXlsx(`Laporan_Keuangan_Event_${dateTag}.xlsx`, [
          { name: 'Ringkasan', rows: summaryRows, cols: [{ wch: 36 }, { wch: 20 }, { wch: 20 }] },
          { name: 'Rekap Per Event', rows: eventRows, cols: [{ wch: 5 }, { wch: 30 }, { wch: 12 }, { wch: 10 }, { wch: 15 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }] },
          { name: 'Transaksi Tiket', rows: participantRows, cols: [{ wch: 28 }, { wch: 20 }, { wch: 25 }, { wch: 16 }, { wch: 15 }, { wch: 18 }, { wch: 15 }, { wch: 22 }, { wch: 20 }] },
          { name: 'Kas Operasional Event', rows: expenseRows, cols: [{ wch: 28 }, { wch: 12 }, { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 15 }, { wch: 30 }] }
        ]);
      }
      showToast('Laporan keuangan event berhasil diunduh!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengekspor laporan', 'error');
    }
  };

  document.getElementById('btn-export-events-xlsx')?.addEventListener('click', () => exportEventFinance(0, 'xlsx'));
  document.getElementById('btn-export-events-csv')?.addEventListener('click', () => exportEventFinance(0, 'csv'));
  document.getElementById('btn-export-single-event-xlsx')?.addEventListener('click', () => {
    if (_activeParticipantsEventId) exportEventFinance(_activeParticipantsEventId, 'xlsx');
  });
  document.getElementById('btn-close-participants-modal')?.addEventListener('click', () => {
    document.getElementById('modal-event-participants')?.classList.add('hidden');
    _activeParticipantsEventId = null;
  });

  const attachCardActions = () => {
    // Kelola Peserta & Tiket
    container?.querySelectorAll('.btn-manage-participants').forEach(b => {
      b.addEventListener('click', () => {
        const evId = b.dataset.eventId;
        const evTitle = b.dataset.eventTitle;
        _activeParticipantsEventId = evId;
        const titleEl = document.getElementById('modal-participants-event-title');
        if (titleEl) titleEl.textContent = evTitle;
        document.getElementById('modal-event-participants')?.classList.remove('hidden');
        loadEventParticipants(evId);
        refreshIcons(document.getElementById('modal-event-participants'));
      });
    });

    // Kelola Panitia
    container?.querySelectorAll('.btn-manage-committee').forEach(b => {
      b.addEventListener('click', () => {
        const evId = b.dataset.eventId;
        const evTitle = b.dataset.eventTitle;
        _activeCommitteeEventId = evId;

        const modal = document.getElementById('modal-manage-committee');
        const titleEl = document.getElementById('modal-committee-event-title');
        if (titleEl) titleEl.textContent = evTitle;
        if (modal) modal.classList.remove('hidden');

        loadOrgMembers();
        loadCommitteeData(evId);
      });
    });

    // Hapus Kegiatan (Safe delete with soft-delete safeguard)
    container?.querySelectorAll('.btn-delete-event').forEach(b => {
      b.addEventListener('click', async () => {
        const evId = b.dataset.eventId;
        const evTitle = b.dataset.eventTitle;

        const confirmed = await showConfirmModal({
          title: 'Hapus Kegiatan',
          message: `Apakah Anda yakin ingin menghapus kegiatan "${evTitle}"?\n\nSistem Proteksi Presensi:\nJika kegiatan ini sudah memiliki data absensi, kegiatan akan DIARSIPKAN secara aman. Riwayat presensi dan portofolio anggota TIDAK akan hilang atau error.`,
          confirmText: 'Hapus Kegiatan'
        });

        if (!confirmed) return;

        try {
          const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-delete&id=${evId}`, {
            method: 'POST'
          });

          if (res?.success) {
            showToast(res.message || 'Kegiatan berhasil dihapus', 'success');
            loadEvents();
          } else {
            showToast(res?.message || 'Gagal menghapus kegiatan', 'error');
          }
        } catch {
          showToast('Terjadi kesalahan jaringan', 'error');
        }
      });
    });
  };

  // Close Committee Modal
  document.getElementById('btn-close-committee-modal')?.addEventListener('click', () => {
    document.getElementById('modal-manage-committee')?.classList.add('hidden');
    _activeCommitteeEventId = null;
  });

  // Assign Committee Member Form Submit
  const assignForm = document.getElementById('form-assign-committee');
  assignForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!_activeCommitteeEventId) return;

    const memberId = document.getElementById('select-committee-member')?.value;
    const roleLabel = document.getElementById('input-committee-role')?.value.trim();
    const divisionId = document.getElementById('select-committee-division')?.value || null;

    if (!memberId || !roleLabel) {
      showToast('Pilih anggota dan isi jabatan panitia', 'error');
      return;
    }

    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${_activeCommitteeEventId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sub_action: 'assign_member',
          member_id: memberId,
          role_label: roleLabel,
          division_id: divisionId
        })
      });

      if (res?.success) {
        showToast('Panitia berhasil ditugaskan!', 'success');
        document.getElementById('input-committee-role').value = '';
        document.getElementById('select-committee-member').value = '';
        loadCommitteeData(_activeCommitteeEventId);
      } else {
        showToast(res?.message || 'Gagal menugaskan panitia', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    }
  });

  loadEvents();
}
