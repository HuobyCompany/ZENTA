/**
 * Ormawa 2.0 - Admin Struktur Kepanitiaan Program Kerja (Dedicated Page)
 * Rute: #/admin/kegiatan/kepanitiaan/:id atau #/admin/kepanitiaan/:id
 * Mengelola Struktur Panitia Pelaksana per Program Kerja untuk Absensi Terpadu
 */
import { escapeHtml, getInitials } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { refreshIcons } from '../../core/icons.js';
import { renderCustomDropdown, initCustomDropdowns, setDropdownOptions } from '../../core/dropdown.js';

let _activeEventId = null;
let _eventsList = [];
let _committeeData = null;
let _allMembers = [];

export function renderAdminKepanitiaanView(org, { id } = {}) {
  _activeEventId = id ? Number(id) : null;

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-kepanitiaan-root">
      <div class="max-w-2xl lg:max-w-5xl mx-auto w-full p-4 lg:p-6 pt-4 flex flex-col gap-4 pb-16 lg:pb-10">

        <!-- TOP ACTIONS: DROPDOWN PROKER & TOMBOL PRESENSI -->
        <div class="flex items-center justify-between gap-2.5 flex-wrap">
          <div class="flex-1 min-w-[220px] max-w-sm relative">
            ${renderCustomDropdown({
              id: 'select-top-proker',
              value: _activeEventId ? String(_activeEventId) : '',
              placeholder: 'Memuat Program Kerja...',
              icon: 'bi-calendar2-event',
              buttonClass: 'h-9 text-xs font-bold bg-white border-[#E6E9F2]',
              options: []
            })}
          </div>
          <a href="#/admin/kegiatan/presensi/${_activeEventId || ''}" id="btn-top-presensi"
            class="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-2xs shrink-0">
            <i data-lucide="qr-code" class="w-4 h-4"></i>
            <span>Presensi Kegiatan</span>
          </a>
        </div>

        <!-- MAIN CONTENT CONTAINER -->
        <div id="kepanitiaan-content-container" class="flex flex-col gap-4">
          <div class="p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
            <i data-lucide="loader-2" class="animate-spin text-2xl mx-auto mb-2 text-primary"></i>
            <p class="text-xs font-semibold">Memuat struktur kepanitiaan...</p>
          </div>
        </div>

      </div>

      <!-- MODAL TAMBAH DIVISI KEPANITIAAN -->
      <div id="modal-add-division" class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[70] hidden flex items-end lg:items-center justify-center lg:p-4 transition-opacity">
        <div class="w-full max-w-lg bg-white rounded-t-[28px] lg:rounded-[28px] p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh]">
          <div class="flex items-center justify-between pb-2 border-b border-[#E6E9F2]">
            <h3 class="text-base font-black text-slate-900">Tambah Divisi Panitia</h3>
            <button type="button" id="btn-close-division-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>
          <form id="form-add-division" class="flex flex-col gap-3">
            <div>
              <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Nama Divisi Panitia *</label>
              <input type="text" id="input-division-name" required placeholder="Contoh: Divisi Acara, Divisi Konsumsi, Divisi Perlengkapan"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary">
            </div>
            <button type="submit" class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition mt-2">
              <i data-lucide="plus"></i>
              <span>Simpan Divisi</span>
            </button>
          </form>
        </div>
      </div>

      <!-- MODAL TUGASKAN PANITIA -->
      <div id="modal-assign-panitia" class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[70] hidden flex items-end justify-center transition-opacity">
        <div class="w-full max-w-lg bg-white rounded-t-[28px] p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-2 border-b border-[#E6E9F2]">
            <div>
              <h3 class="text-base font-black text-slate-900">Tugaskan Anggota Panitia</h3>
              <p class="text-xs text-slate-500 mt-0.5">Jabatan ini akan otomatis tercatat saat absensi kegiatan proker</p>
            </div>
            <button type="button" id="btn-close-panitia-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>
          <form id="form-assign-panitia" class="flex flex-col gap-3">
            <div>
              <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Pilih Anggota *</label>
              ${renderCustomDropdown({
                id: 'select-panitia-member',
                value: '',
                placeholder: '-- Pilih Anggota Organisasi --',
                icon: 'bi-person',
                required: true,
                options: []
              })}
            </div>

            <div>
              <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Jabatan dalam Proker *</label>
              <input type="text" id="input-panitia-role" required placeholder="Contoh: Ketua Pelaksana, Sekretaris Panitia, Divisi Acara"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary">
              <span class="text-[11px] text-slate-400 mt-0.5 block">Jabatan ini yang akan disimpan di riwayat kehadiran kegiatan</span>
            </div>

            <div>
              <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Penempatan Divisi (Opsional)</label>
              ${renderCustomDropdown({
                id: 'select-panitia-division',
                value: '',
                placeholder: '-- Tanpa Divisi (Pengurus Inti Acara) --',
                icon: 'bi-grid',
                options: []
              })}
            </div>

            <label class="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input type="checkbox" id="check-panitia-admin" class="size-4 rounded text-primary focus:ring-primary">
              <div class="min-w-0">
                <span class="text-xs font-bold text-slate-800 block">Akses Operator Scanner Panitia</span>
                <span class="text-[11px] text-slate-400 block">Beri izin anggota ini untuk memindai QR code absensi pada acara ini</span>
              </div>
            </label>

            <button type="submit" class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition mt-2">
              <i data-lucide="user-plus"></i>
              <span>Tetapkan ke Kepanitiaan</span>
            </button>
          </form>
        </div>
      </div>

    </div>
  `;
}

export async function attachAdminKepanitiaanListeners(org) {
  initCustomDropdowns(document);
  await loadEventsAndMembers();

  populateProkerDropdown();

  if (_activeEventId) {
    updateTopPresensiLink(_activeEventId);
    await loadCommitteeData(_activeEventId);
  } else if (_eventsList.length > 0) {
    _activeEventId = Number(_eventsList[0].id);
    updateTopPresensiLink(_activeEventId);
    syncProkerDropdownSelection();
    await loadCommitteeData(_activeEventId);
  } else {
    renderEmptyEventsState();
  }

  setupModalHandlers();
}

function populateProkerDropdown() {
  const select = document.getElementById('select-top-proker');
  if (!select) return;

  if (!_eventsList.length) {
    setDropdownOptions('select-top-proker', [], '');
    const label = select.closest('[data-custom-dropdown]')?.querySelector('.dropdown-label');
    if (label) label.textContent = 'Tidak ada kegiatan/proker';
    return;
  }

  const options = _eventsList.map(e => {
    const t = (e.start_time || '').slice(0, 5);
    const et = (e.end_time || '').slice(0, 5);
    const timeTxt = t ? ` ${t}${et ? ' - ' + et : ''}` : '';
    return {
      value: String(e.id),
      label: `${e.title || 'Kegiatan'} (${e.event_date || 'Tanpa Tanggal'}${timeTxt})`,
      icon: 'bi-calendar2-event'
    };
  });

  const selectedVal = _activeEventId ? String(_activeEventId) : '';
  setDropdownOptions('select-top-proker', options, selectedVal);

  select.onchange = null;
  if (!select.dataset.prokerBound) {
    select.dataset.prokerBound = '1';
    select.addEventListener('change', async (e) => {
      const val = Number(e.target.value);
      if (val && val !== _activeEventId) {
        _activeEventId = val;
        updateTopPresensiLink(_activeEventId);
        window.location.hash = `#/admin/kegiatan/kepanitiaan/${_activeEventId}`;
        await loadCommitteeData(_activeEventId);
      }
    });
  }
}

function syncProkerDropdownSelection() {
  if (!_eventsList.length || !_activeEventId) return;
  const options = _eventsList.map(e => {
    const t = (e.start_time || '').slice(0, 5);
    const et = (e.end_time || '').slice(0, 5);
    const timeTxt = t ? ` ${t}${et ? ' - ' + et : ''}` : '';
    return {
      value: String(e.id),
      label: `${e.title || 'Kegiatan'} (${e.event_date || 'Tanpa Tanggal'}${timeTxt})`,
      icon: 'bi-calendar2-event'
    };
  });
  setDropdownOptions('select-top-proker', options, String(_activeEventId));
}

function updateTopPresensiLink(eventId) {
  const btn = document.getElementById('btn-top-presensi');
  if (btn) {
    btn.href = `#/admin/kegiatan/presensi/${eventId}`;
  }
}

async function loadEventsAndMembers() {
  try {
    const [eventsRes, membersRes] = await Promise.all([
      adminAuth.fetchApi('api/index.php?action=admin-events'),
      adminAuth.fetchApi('api/index.php?action=admin-members')
    ]);

    _eventsList = Array.isArray(eventsRes) ? eventsRes : (eventsRes?.events || []);
    if (membersRes?.members && Array.isArray(membersRes.members)) {
      _allMembers = membersRes.members;
    } else if (Array.isArray(membersRes)) {
      _allMembers = membersRes;
    }
  } catch (err) {
    console.error('Failed to load events/members:', err);
    showToast('Gagal memuat data kegiatan dan anggota', 'error');
  }
}

async function loadCommitteeData(eventId) {
  const contentContainer = document.getElementById('kepanitiaan-content-container');
  if (!contentContainer) return;

  contentContainer.innerHTML = `
    <div class="p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
      <i data-lucide="loader-2" class="animate-spin text-2xl mx-auto mb-2 text-primary"></i>
      <p class="text-xs font-semibold">Memuat struktur kepanitiaan...</p>
    </div>
  `;
  refreshIcons(contentContainer);

  try {
    const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${eventId}`);
    if (res?.success) {
      _committeeData = res;
      // Gunakan available_members yang disediakan langsung oleh API database anggota
      if (res.available_members && Array.isArray(res.available_members) && res.available_members.length > 0) {
        _allMembers = res.available_members;
      }
      renderCommitteeView();
    } else {
      contentContainer.innerHTML = `
        <div class="p-8 text-center text-rose-500 bg-white rounded-2xl border border-rose-200">
          <p class="text-xs font-bold">Gagal memuat struktur kepanitiaan: ${escapeHtml(res?.message || 'Error')}</p>
        </div>
      `;
    }
  } catch (err) {
    console.error('Failed to load committee data:', err);
    contentContainer.innerHTML = `
      <div class="p-8 text-center text-rose-500 bg-white rounded-2xl border border-rose-200">
        <p class="text-xs font-bold">Terjadi kesalahan koneksi server saat memuat kepanitiaan.</p>
      </div>
    `;
  }
}

function renderCommitteeView() {
  const container = document.getElementById('kepanitiaan-content-container');
  if (!container || !_committeeData) return;

  const currentEvent = _eventsList.find(e => Number(e.id) === Number(_activeEventId));
  const divisions = _committeeData.divisions || [];
  const members = _committeeData.members || [];

  // Hitung anggota tanpa divisi (BPH / Panitia Inti)
  const coreMembers = members.filter(m => !m.division_id);

  container.innerHTML = `
    <!-- INFO BANNER & STATS -->
    <div class="bg-gradient-to-br from-purple-700 to-indigo-800 rounded-2xl p-4 text-white shadow-md relative overflow-hidden">
      <div class="relative z-10">
        <span class="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/20 text-white inline-block mb-1">
          Kepanitiaan Program Kerja
        </span>
        <h2 class="text-base sm:text-lg font-black leading-snug truncate">
          ${escapeHtml(currentEvent?.title || 'Program Kerja')}
        </h2>
        <p class="text-xs text-purple-100 mt-0.5">
          ${escapeHtml(currentEvent?.event_date || '')}${(() => { const t = (currentEvent?.start_time || '').slice(0, 5); const et = (currentEvent?.end_time || '').slice(0, 5); return t ? ' • ' + t + (et ? ' - ' + et : '') : ''; })()} &bull; Struktur jabatan di bawah dipakai otomatis saat absensi panitia & peserta kegiatan.
        </p>

        <!-- STATS PILLS -->
        <div class="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-white/15 text-center">
          <div class="bg-white/10 rounded-xl p-2">
            <span class="text-base font-black block">${members.length}</span>
            <span class="text-[10px] text-purple-200 font-semibold uppercase">Total Panitia</span>
          </div>
          <div class="bg-white/10 rounded-xl p-2">
            <span class="text-base font-black block">${divisions.length}</span>
            <span class="text-[10px] text-purple-200 font-semibold uppercase">Divisi</span>
          </div>
          <div class="bg-white/10 rounded-xl p-2">
            <span class="text-base font-black block">${coreMembers.length}</span>
            <span class="text-[10px] text-purple-200 font-semibold uppercase">Panitia Inti</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ACTION BUTTONS ROW (HANYA TAMBAH DIVISI) -->
    <div class="flex items-center justify-between gap-2 flex-wrap">
      <h3 class="text-sm font-black text-slate-800 flex items-center gap-1.5">
        <i data-lucide="layers" class="w-4 h-4 text-primary"></i>
        <span>Bagan & Jabatan Panitia</span>
      </h3>
      <div class="flex items-center gap-2">
        <button type="button" id="btn-open-add-division"
          class="h-8 px-3 rounded-xl bg-white border border-[#E6E9F2] hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1 transition shadow-2xs">
          <i data-lucide="folder-plus" class="w-3.5 h-3.5"></i>
          <span>Tambah Divisi</span>
        </button>
      </div>
    </div>

    <!-- SEKSI 1: PENGURUS INTI ACARA (TANPA DIVISI) -->
    <div class="bg-white rounded-2xl border border-[#E6E9F2] shadow-2xs overflow-hidden">
      <div class="p-3.5 bg-slate-50 border-b border-[#E6E9F2] flex items-center justify-between">
        <div class="flex items-center gap-2 min-w-0">
          <div class="size-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
            <i data-lucide="crown" class="w-4 h-4"></i>
          </div>
          <div class="min-w-0">
            <h4 class="font-bold text-slate-900 text-xs truncate">Badan Pengurus Inti Acara</h4>
            <span class="text-[11px] text-slate-400">Ketua Pelaksana, Sekretaris, Bendahara</span>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="text-xs font-bold text-slate-500">${coreMembers.length} Orang</span>
          <button type="button" class="btn-assign-core-panitia h-7 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] flex items-center gap-1 transition active:scale-95 shadow-2xs"
            title="Tugaskan Pengurus Inti">
            <i data-lucide="user-plus" class="w-3 h-3"></i>
            <span>Tugaskan</span>
          </button>
        </div>
      </div>
      <div class="p-3 flex flex-col gap-2">
        ${coreMembers.length ? coreMembers.map(m => renderPanitiaItemHtml(m)).join('') : `
          <div class="py-4 text-center text-xs text-slate-400">
            Belum ada panitia inti yang ditugaskan. Tekan "Tugaskan" di atas untuk menambah Ketua, Sekretaris, dll.
          </div>
        `}
      </div>
    </div>

    <!-- SEKSI 2: DIVISI-DIVISI KEPANITIAAN -->
    ${divisions.map(div => {
      const divMembers = members.filter(m => Number(m.division_id) === Number(div.id));

      return `
        <div class="bg-white rounded-2xl border border-[#E6E9F2] shadow-2xs overflow-hidden">
          <div class="p-3.5 bg-slate-50 border-b border-[#E6E9F2] flex items-center justify-between">
            <div class="flex items-center gap-2 min-w-0">
              <div class="size-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs shrink-0">
                <i data-lucide="folder" class="w-4 h-4"></i>
              </div>
              <div class="min-w-0">
                <h4 class="font-bold text-slate-900 text-xs truncate">${escapeHtml(div.name)}</h4>
                <span class="text-[11px] text-slate-400">${divMembers.length} Anggota Ditugaskan</span>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" class="btn-assign-to-div h-7 px-2.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[11px] flex items-center gap-1 transition"
                data-div-id="${div.id}" data-div-name="${escapeHtml(div.name)}">
                <i data-lucide="user-plus" class="w-3 h-3"></i>
                <span>Tugaskan</span>
              </button>
              <button type="button" class="btn-delete-div size-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition"
                data-div-id="${div.id}" title="Hapus Divisi">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
          <div class="p-3 flex flex-col gap-2">
            ${divMembers.length ? divMembers.map(m => renderPanitiaItemHtml(m)).join('') : `
              <div class="py-4 text-center text-xs text-slate-400">
                Belum ada anggota di divisi ini. Tekan "+ Tugaskan" di atas.
              </div>
            `}
          </div>
        </div>
      `;
    }).join('')}

    ${!divisions.length && !coreMembers.length ? `
      <div class="bg-white rounded-2xl p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="users-round" class="w-6 h-6"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Struktur Panitia Masih Kosong</p>
        <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Mulai susun kepanitiaan dengan menambahkan divisi atau langsung menugaskan panitia pelaksana.
        </p>
      </div>
    ` : ''}
  `;

  refreshIcons(container);
  attachInteractiveCommitteeButtons();
}

function renderPanitiaItemHtml(m) {
  const initials = getInitials(m.member_name || '?');
  const isAdminScanner = Boolean(m.is_committee_admin);

  return `
    <div class="p-3 rounded-xl bg-slate-50/80 border border-slate-100 flex items-center justify-between gap-2.5">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="size-9 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xs shrink-0 overflow-hidden">
          ${m.photo_path ? `<img src="${escapeHtml(m.photo_path)}" alt="" class="w-full h-full object-cover">` : initials}
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[12px] font-bold text-primary block leading-tight">${escapeHtml(m.role_label || 'Panitia')}</span>
            ${isAdminScanner ? `
              <span class="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800" title="Memiliki hak memindai absensi">
                Scanner
              </span>
            ` : ''}
          </div>
          <h5 class="font-black text-slate-900 text-xs leading-tight truncate mt-0.5">
            ${escapeHtml(m.member_name)}
          </h5>
          <span class="text-[11px] text-slate-400">${escapeHtml(m.nim || '')}</span>
        </div>
      </div>

      <button type="button" class="btn-remove-panitia size-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition shrink-0"
        data-cm-id="${m.committee_member_id}" data-member-name="${escapeHtml(m.member_name)}" title="Hapus dari Panitia">
        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
      </button>
    </div>
  `;
}

function attachInteractiveCommitteeButtons() {
  // Tambah Divisi
  document.getElementById('btn-open-add-division')?.addEventListener('click', () => {
    document.getElementById('modal-add-division')?.classList.remove('hidden');
    document.getElementById('input-division-name')?.focus();
  });

  // Hapus Divisi
  document.querySelectorAll('.btn-delete-div').forEach(btn => {
    btn.addEventListener('click', async () => {
      const divId = btn.dataset.divId;
      if (!(await showConfirmModal({ title: 'Hapus Divisi', message: 'Hapus divisi ini beserta penugasan anggotanya?', confirmText: 'Hapus' }))) return;

      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${_activeEventId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sub_action: 'delete_division', division_id: divId })
        });
        if (res?.success) {
          showToast('Divisi kepanitiaan berhasil dihapus', 'success');
          await loadCommitteeData(_activeEventId);
        } else {
          showToast(res?.message || 'Gagal menghapus divisi', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat menghapus divisi', 'error');
      }
    });
  });

  // Tugaskan panitia inti
  document.querySelectorAll('.btn-assign-core-panitia').forEach(btn => {
    btn.addEventListener('click', () => {
      openAssignModal('');
    });
  });

  // Tugaskan langsung ke divisi tertentu
  document.querySelectorAll('.btn-assign-to-div').forEach(btn => {
    btn.addEventListener('click', () => {
      const divId = btn.dataset.divId;
      openAssignModal(divId);
    });
  });

  // Hapus panitia dari event
  document.querySelectorAll('.btn-remove-panitia').forEach(btn => {
    btn.addEventListener('click', async () => {
      const cmId = btn.dataset.cmId;
      const name = btn.dataset.memberName;
      if (!(await showConfirmModal({ title: 'Lepas Panitia', message: `Hapus ${name} dari kepanitiaan acara ini?`, confirmText: 'Hapus' }))) return;

      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${_activeEventId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sub_action: 'remove_member', committee_member_id: cmId })
        });
        if (res?.success) {
          showToast(`${name} telah dilepas dari kepanitiaan`, 'success');
          await loadCommitteeData(_activeEventId);
        } else {
          showToast(res?.message || 'Gagal menghapus anggota', 'error');
        }
      } catch (err) {
        showToast('Terjadi kesalahan saat melepas panitia', 'error');
      }
    });
  });
}

function openAssignModal(preselectedDivId = '') {
  const modal = document.getElementById('modal-assign-panitia');
  if (!modal) return;

  // Siapkan options anggota dari database anggota
  const memberOpts = [
    { value: '', label: '-- Pilih Anggota Organisasi --', icon: 'bi-person' },
    ..._allMembers.map(m => ({
      value: String(m.id),
      label: `${m.name || m.full_name} (${m.nim || m.id})`,
      subtitle: m.faculty || m.faculty_name || '',
      icon: 'bi-person-badge'
    }))
  ];
  setDropdownOptions('select-panitia-member', memberOpts, '');

  // Siapkan options divisi
  const divisions = _committeeData?.divisions || [];
  const divOpts = [
    { value: '', label: '-- Tanpa Divisi (Pengurus Inti Acara) --', icon: 'bi-grid' },
    ...divisions.map(d => ({
      value: String(d.id),
      label: d.name,
      icon: 'bi-folder'
    }))
  ];
  setDropdownOptions('select-panitia-division', divOpts, String(preselectedDivId || ''));

  document.getElementById('input-panitia-role').value = '';
  document.getElementById('check-panitia-admin').checked = false;

  modal.classList.remove('hidden');
  initCustomDropdowns(modal);
}

function setupModalHandlers() {
  // Close Modals
  document.getElementById('btn-close-division-modal')?.addEventListener('click', () => {
    document.getElementById('modal-add-division')?.classList.add('hidden');
  });

  document.getElementById('btn-close-panitia-modal')?.addEventListener('click', () => {
    document.getElementById('modal-assign-panitia')?.classList.add('hidden');
  });

  // Submit Add Division
  document.getElementById('form-add-division')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('input-division-name')?.value.trim();
    if (!name || !_activeEventId) return;

    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${_activeEventId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sub_action: 'add_division', name })
      });
      if (res?.success) {
        showToast('Divisi kepanitiaan berhasil dibuat', 'success');
        document.getElementById('form-add-division')?.reset();
        document.getElementById('modal-add-division')?.classList.add('hidden');
        await loadCommitteeData(_activeEventId);
      } else {
        showToast(res?.message || 'Gagal membuat divisi', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan saat menyimpan divisi', 'error');
    }
  });

  // Submit Assign Panitia
  document.getElementById('form-assign-panitia')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const memberId = document.getElementById('select-panitia-member')?.value;
    const roleLabel = document.getElementById('input-panitia-role')?.value.trim();
    const divisionId = document.getElementById('select-panitia-division')?.value || null;
    const isCommitteeAdmin = document.getElementById('check-panitia-admin')?.checked ? 1 : 0;

    if (!memberId) {
      showToast('Pilih anggota terlebih dahulu', 'error');
      return;
    }
    if (!roleLabel) {
      showToast('Jabatan panitia wajib diisi', 'error');
      return;
    }

    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-event-committee&event_id=${_activeEventId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sub_action: 'assign_member',
          member_id: memberId,
          role_label: roleLabel,
          division_id: divisionId,
          is_committee_admin: isCommitteeAdmin
        })
      });

      if (res?.success) {
        showToast('Panitia berhasil ditugaskan', 'success');
        document.getElementById('modal-assign-panitia')?.classList.add('hidden');
        await loadCommitteeData(_activeEventId);
      } else {
        showToast(res?.message || 'Gagal menugaskan panitia', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan saat menugaskan panitia', 'error');
    }
  });
}

function renderEmptyEventsState() {
  const container = document.getElementById('kepanitiaan-content-container');
  if (container) {
    container.innerHTML = `
      <div class="bg-white rounded-2xl p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="calendar-x" class="w-6 h-6"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Belum Ada Program Kerja</p>
        <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Silakan buat kegiatan atau program kerja terlebih dahulu melalui menu Kegiatan.
        </p>
        <a href="#/admin/kegiatan" class="mt-4 inline-flex h-9 px-4 rounded-xl bg-primary text-white font-bold text-xs items-center gap-1.5 transition">
          <i data-lucide="plus"></i>
          <span>Buat Kegiatan Baru</span>
        </a>
      </div>
    `;
    refreshIcons(container);
  }
}
