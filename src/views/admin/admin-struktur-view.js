/**
 * Ormawa 2.0 - Admin Struktur Organisasi View (Keorganisasian & SDM)
 * Mengelola Periode, Divisi/Biro, Jabatan, dan Penugasan Pengurus
 */
import { escapeHtml, getInitials, resolvePhotoUrl } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderErrorState } from '../../components/empty-state.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { renderAdminHeader, attachAdminDrawerListeners } from '../../components/admin-shell.js';
import { renderCustomDropdown, initCustomDropdowns, setDropdownOptions } from '../../core/dropdown.js';
import { refreshIcons } from '../../core/icons.js';

let _structureData = { terms: [], activeTermId: null, units: [], availableMembers: [] };

export function renderAdminStrukturView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-struktur-root">
      <div class="p-4 lg:p-6 flex flex-col gap-4 pb-14 lg:pb-10">

        <!-- PERIODE SWITCHER -->
        <div class="bg-white rounded-2xl p-3 border border-[#E6E9F2] shadow-2xs flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="size-8 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
              <i data-lucide="calendar-check" class="text-sm"></i>
            </div>
            <div class="min-w-0">
              <span class="text-[12px] font-bold text-slate-400 uppercase tracking-wider block">Periode Aktif</span>
              ${renderCustomDropdown({
                id: 'select-term',
                value: String(_structureData.activeTermId || ''),
                placeholder: 'Pilih Periode',
                icon: 'bi-calendar2',
                extraClass: 'w-auto',
                buttonClass: '!h-auto !px-0 !rounded-none !border-0 !bg-transparent !ring-0 !focus:ring-0 hover:!bg-transparent gap-1.5',
                options: (_structureData.terms && _structureData.terms.length)
                  ? _structureData.terms.map(t => ({ value: String(t.id), label: `Periode ${t.label || t.name}`, icon: 'bi-calendar-check' }))
                  : [{ value: '2', label: 'Periode 2026-2027', icon: 'bi-calendar-check' }, { value: '1', label: 'Periode 2025/2026', icon: 'bi-calendar-check' }]
              })}
            </div>
          </div>
          <button type="button" id="btn-add-term"
            class="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[12px] flex items-center gap-1 transition">
            <i data-lucide="plus"></i>
            <span>Periode Baru</span>
          </button>
        </div>

        <!-- UNITS & POSITIONS LIST CONTAINER -->
        <div id="units-container" class="flex flex-col lg:grid lg:grid-cols-2 lg:items-start gap-4">
          ${renderUnitsList()}
        </div>

      </div>

      <!-- STICKY FAB -->
      <button type="button" id="btn-add-unit"
        class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-primary-contrast shadow-xl flex items-center justify-center text-2xl active:scale-95 transition"
        aria-label="Tambah ${escapeHtml(org?.labels?.division || 'Divisi')}">
        <i data-lucide="plus"></i>
      </button>
    </div>

    <!-- MODAL / BOTTOM SHEET TAMBAH DIVISI -->
    <div id="modal-add-unit" class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[70] hidden flex items-end lg:items-center justify-center lg:p-4 transition-opacity">
      <div class="w-full max-w-lg bg-white rounded-t-[28px] lg:rounded-[28px] p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh]">
        <div class="flex items-center justify-between pb-2 border-b border-[#E6E9F2]">
          <h3 class="text-base font-black text-slate-900">Tambah Kelompok / Divisi</h3>
          <button type="button" id="btn-close-unit-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <i data-lucide="x" class="text-sm"></i>
          </button>
        </div>
        <form id="form-add-unit" class="flex flex-col gap-3">
          <div>
            <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Nama Divisi / Kelompok *</label>
            <input type="text" id="input-unit-name" required placeholder="Contoh: Divisi Minat & Bakat"
              class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary">
          </div>
          <button type="submit" class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition mt-2">
            <span>Simpan Divisi</span>
          </button>
        </form>
      </div>
    </div>

    <!-- MODAL / BOTTOM SHEET TAMBAH JABATAN -->
    <div id="modal-add-position" class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[70] hidden flex items-end justify-center transition-opacity">
      <div class="w-full max-w-lg bg-white rounded-t-[28px] p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh]">
        <div class="flex items-center justify-between pb-2 border-b border-[#E6E9F2]">
          <h3 class="text-base font-black text-slate-900">Tambah Jabatan Baru</h3>
          <button type="button" id="btn-close-pos-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <i data-lucide="x" class="text-sm"></i>
          </button>
        </div>
        <form id="form-add-position" class="flex flex-col gap-3">
          <input type="hidden" id="pos-unit-id-input">
          <div>
            <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Nama Jabatan *</label>
            <input type="text" id="input-pos-name" required placeholder="Contoh: Koordinator Divisi / Staf Ahli"
              class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary">
          </div>
          <button type="submit" class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition mt-2">
            <span>Tambah Jabatan</span>
          </button>
        </form>
      </div>
    </div>

    <!-- MODAL / BOTTOM SHEET TUGASKAN ANGGOTA -->
    <div id="modal-assign-member" class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[70] hidden flex items-end justify-center transition-opacity">
      <div class="w-full max-w-lg bg-white rounded-t-[28px] p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh]">
        <div class="flex items-center justify-between pb-2 border-b border-[#E6E9F2]">
          <div>
            <h3 class="text-base font-black text-slate-900">Tugaskan Pengurus</h3>
            <p class="text-xs text-slate-500 mt-0.5" id="assign-position-label">-</p>
          </div>
          <button type="button" id="btn-close-assign-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <i data-lucide="x" class="text-sm"></i>
          </button>
        </div>
        <form id="form-assign-member" class="flex flex-col gap-3">
          <input type="hidden" id="assign-pos-id-input">
          <input type="hidden" id="assign-unit-id-input">
          <div>
            <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Pilih Anggota dari Database</label>
            ${renderCustomDropdown({
              id: 'select-assign-member',
              value: '',
              placeholder: '-- Pilih Anggota --',
              icon: 'bi-person',
              required: true,
              options: (_structureData.availableMembers || []).map(m => ({
                value: String(m.id),
                label: `${m.name} (${m.nim || m.id})`,
                subtitle: m.faculty || '',
                icon: 'bi-person-badge'
              }))
            })}
          </div>
          <button type="submit" class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition mt-2">
            <i data-lucide="user-check"></i>
            <span>Tetapkan Pengurus</span>
          </button>
        </form>
      </div>
    </div>

    <!-- MODAL TAMBAH PERIODE -->
    <div id="modal-add-term" class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[70] hidden flex items-end justify-center transition-opacity">
      <div class="w-full max-w-lg bg-white rounded-t-[28px] p-5 shadow-2xl flex flex-col gap-4">
        <div class="flex items-center justify-between pb-2 border-b border-[#E6E9F2]">
          <h3 class="text-base font-black text-slate-900">Tambah Periode Kepengurusan</h3>
          <button type="button" id="btn-close-term-modal" class="size-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <i data-lucide="x" class="text-sm"></i>
          </button>
        </div>
        <form id="form-add-term" class="flex flex-col gap-3">
          <div>
            <label class="text-[12px] font-bold text-slate-700 uppercase tracking-wider mb-1 block">Nama / Tahun Periode *</label>
            <input type="text" id="input-term-label" required placeholder="Contoh: 2026/2027"
              class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary">
          </div>
          <button type="submit" class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition mt-2">
            <span>Buat Periode</span>
          </button>
        </form>
      </div>
    </div>
  `;
}

function renderUnitsList() {
  const units = _structureData.units || [];
  if (!units.length) {
    return `
      <div class="bg-white rounded-[20px] p-8 text-center border border-[#E6E9F2]">
        <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="network" class="text-2xl"></i>
        </div>
        <p class="font-extrabold text-slate-800 text-sm">Belum Ada Struktur Organisasi</p>
        <p class="text-xs text-slate-500 mt-1">Tambahkan divisi atau badan pengurus pertama Anda.</p>
      </div>
    `;
  }

  return units.map(u => {
    const posList = u.positions || [];

    return `
      <div class="bg-white rounded-[22px] border border-[#E6E9F2] shadow-2xs overflow-hidden flex flex-col">
        <!-- UNIT CARD HEADER -->
        <div class="p-4 bg-slate-50/70 border-b border-[#E6E9F2] flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
              <i data-lucide="git-fork" class="text-base"></i>
            </div>
            <div class="min-w-0">
              <h3 class="font-extrabold text-slate-900 text-sm leading-tight truncate">${escapeHtml(u.name)}</h3>
              <span class="text-[12px] font-bold text-slate-400">${posList.length} Jabatan</span>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" class="btn-open-add-pos h-7 px-2 rounded-lg bg-primary text-primary-contrast font-bold text-[12px] flex items-center gap-1 transition" data-unit-id="${u.id}">
              <i data-lucide="plus"></i>
              <span>Jabatan</span>
            </button>
            <button type="button" class="btn-delete-unit size-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition" data-id="${u.id}" title="Hapus Divisi">
              <i data-lucide="trash-2" class="text-xs"></i>
            </button>
          </div>
        </div>

        <!-- POSITIONS IN THIS UNIT -->
        <div class="p-3 flex flex-col gap-2">
          ${posList.length ? posList.map(p => {
            const hasMember = !!p.member_name;
            const initials = getInitials(p.member_name || '?');

            return `
              <div class="p-3 rounded-xl bg-slate-50/80 border border-slate-100 flex items-center justify-between gap-2.5">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="size-9 rounded-full ${hasMember ? 'bg-primary text-primary-contrast' : 'bg-slate-200 text-slate-400'} flex items-center justify-center font-black text-xs shrink-0 overflow-hidden">
                    ${hasMember
                      ? (p.member_photo ? `<img src="${escapeHtml(resolvePhotoUrl(p.member_photo))}" alt="" class="w-full h-full object-cover">` : initials)
                      : '<i data-lucide="user"></i>'}
                  </div>
                  <div class="min-w-0">
                    <span class="text-[12px] font-bold text-primary block leading-tight">${escapeHtml(p.name || p.title || 'Jabatan')}</span>
                    <h4 class="font-black text-slate-900 text-xs leading-tight truncate mt-0.5">
                      ${hasMember ? escapeHtml(p.member_name) : '<span class="text-slate-400 font-semibold italic">Belum Ditugaskan</span>'}
                    </h4>
                    ${hasMember ? `<span class="text-[12px] text-slate-400">${escapeHtml(p.member_nim || '')}</span>` : ''}
                  </div>
                </div>

                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" class="btn-open-assign h-7 px-2.5 rounded-lg ${hasMember ? 'bg-white border border-[#E6E9F2] text-slate-700' : 'bg-emerald-600 text-white'} font-bold text-[12px] flex items-center gap-1 active:scale-95 transition"
                    data-pos-id="${p.id}" data-pos-name="${escapeHtml(p.name || p.title || 'Jabatan')}" data-unit-id="${u.id}">
                    <i class="bi ${hasMember ? 'bi-pencil-fill' : 'bi-plus'}"></i>
                    <span>${hasMember ? 'Ganti' : 'Pilih'}</span>
                  </button>
                  <button type="button" class="btn-delete-pos size-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition" data-id="${p.id}" title="Hapus Jabatan">
                    <i data-lucide="x" class="text-xs"></i>
                  </button>
                </div>
              </div>
            `;
          }).join('') : `
            <div class="p-4 text-center text-xs text-slate-400">
              Belum ada jabatan di divisi ini. Tekan "+ Jabatan" di atas.
            </div>
          `}
        </div>
      </div>
    `;
  }).join('');
}

export function attachAdminStrukturListeners(org) {
  attachAdminDrawerListeners();
  initCustomDropdowns(document);
  loadStructureData();

  // Term select change — dipanggil dari hidden input via custom dropdown
  document.getElementById('select-term')?.addEventListener('change', (e) => {
    _structureData.activeTermId = Number(e.target.value);
    loadStructureData();
  });

  // Modal Divisi
  const modalUnit = document.getElementById('modal-add-unit');
  document.getElementById('btn-add-unit')?.addEventListener('click', () => modalUnit?.classList.remove('hidden'));
  document.getElementById('btn-close-unit-modal')?.addEventListener('click', () => modalUnit?.classList.add('hidden'));

  document.getElementById('form-add-unit')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('input-unit-name')?.value.trim();
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-structure&sub=add-unit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, term_id: _structureData.activeTermId })
      });
      if (res?.success) {
        modalUnit?.classList.add('hidden');
        document.getElementById('form-add-unit')?.reset();
        showStrukturToast('Divisi baru berhasil dibuat!');
        await loadStructureData();
      }
    } catch (err) {
      showStrukturToast('Gagal menambah divisi');
    }
  });

  // Modal Periode
  const modalTerm = document.getElementById('modal-add-term');
  document.getElementById('btn-add-term')?.addEventListener('click', () => modalTerm?.classList.remove('hidden'));
  document.getElementById('btn-close-term-modal')?.addEventListener('click', () => modalTerm?.classList.add('hidden'));

  document.getElementById('form-add-term')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const label = document.getElementById('input-term-label')?.value.trim();
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-structure&sub=add-term', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label })
      });
      if (res?.success) {
        modalTerm?.classList.add('hidden');
        document.getElementById('form-add-term')?.reset();
        showStrukturToast('Periode baru dibuat!');
        await loadStructureData();
      }
    } catch (err) {
      showStrukturToast('Gagal menambah periode');
    }
  });

  // Modal Jabatan
  const modalPos = document.getElementById('modal-add-position');
  document.getElementById('btn-close-pos-modal')?.addEventListener('click', () => modalPos?.classList.add('hidden'));

  document.getElementById('form-add-position')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const unitId = Number(document.getElementById('pos-unit-id-input')?.value || 0);
    const name = document.getElementById('input-pos-name')?.value.trim();
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-structure&sub=add-position', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit_id: unitId, name })
      });
      if (res?.success) {
        modalPos?.classList.add('hidden');
        document.getElementById('form-add-position')?.reset();
        showStrukturToast('Jabatan ditambahkan!');
        await loadStructureData();
      }
    } catch (err) {
      showStrukturToast('Gagal menambah jabatan');
    }
  });

  // Modal Penugasan Anggota
  const modalAssign = document.getElementById('modal-assign-member');
  document.getElementById('btn-close-assign-modal')?.addEventListener('click', () => modalAssign?.classList.add('hidden'));

  document.getElementById('form-assign-member')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const posId = Number(document.getElementById('assign-pos-id-input')?.value || 0);
    const unitId = Number(document.getElementById('assign-unit-id-input')?.value || 0);
    const memberId = document.getElementById('select-assign-member')?.value;

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-structure&sub=assign-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          position_id: posId,
          unit_id: unitId,
          member_id: memberId,
          term_id: _structureData.activeTermId
        })
      });
      if (res?.success) {
        modalAssign?.classList.add('hidden');
        showStrukturToast('Pengurus berhasil ditetapkan!');
        await loadStructureData();
      }
    } catch (err) {
      showStrukturToast('Gagal menetapkan pengurus');
    }
  });
}

async function loadStructureData() {
  try {
    const url = `api/index.php?action=admin-structure${_structureData.activeTermId ? `&term_id=${_structureData.activeTermId}` : ''}`;
    const res = await adminAuth.fetchApi(url);
    if (res?.units) {
      _structureData = res;
      _structureData.activeTermId = res.activeTermId;

      // Update dropdown periode jika ada daftar periode dari backend
      if (res.terms && res.terms.length) {
        const termOpts = res.terms.map(t => ({
          value: String(t.id),
          label: `Periode ${t.label || t.name}`,
          icon: 'bi-calendar-check'
        }));
        setDropdownOptions('select-term', termOpts, String(res.activeTermId));
      }

      const container = document.getElementById('units-container');
      if (container) {
        container.innerHTML = renderUnitsList();
        attachInteractiveButtons();
        refreshIcons(container);
      }

      // Update options in assign modal
      if (res.availableMembers) {
        const memberOpts = [
          { value: '', label: '-- Pilih Anggota --', icon: 'bi-person' },
          ...res.availableMembers.map(m => ({
            value: String(m.id),
            label: `${m.name} (${m.nim || m.id})`,
            subtitle: m.faculty || '',
            icon: 'bi-person-badge'
          }))
        ];
        setDropdownOptions('select-assign-member', memberOpts, '');
      }
    }
  } catch (err) {
    console.error('Failed loadStructureData:', err);
    showStrukturToast('Gagal memuat struktur organisasi', 'error');
    const container = document.getElementById('units-container');
    if (container) {
      container.innerHTML = renderErrorState({ title: 'Gagal Memuat Struktur', description: 'Terjadi kesalahan saat mengambil data struktur organisasi.', retryId: 'btn-retry-struktur' });
      document.getElementById('btn-retry-struktur')?.addEventListener('click', () => loadStructureData(termId));
    }
  }
}

function attachInteractiveButtons() {
  // Add position button
  document.querySelectorAll('.btn-open-add-pos').forEach(btn => {
    btn.addEventListener('click', () => {
      const unitId = btn.dataset.unitId;
      const inputUnit = document.getElementById('pos-unit-id-input');
      if (inputUnit) inputUnit.value = unitId;
      document.getElementById('modal-add-position')?.classList.remove('hidden');
    });
  });

  // Assign member button
  document.querySelectorAll('.btn-open-assign').forEach(btn => {
    btn.addEventListener('click', () => {
      const posId = btn.dataset.posId;
      const posName = btn.dataset.posName;
      const unitId = btn.dataset.unitId;

      const inputPos = document.getElementById('assign-pos-id-input');
      const inputUnit = document.getElementById('assign-unit-id-input');
      const label = document.getElementById('assign-position-label');

      if (inputPos) inputPos.value = posId;
      if (inputUnit) inputUnit.value = unitId;
      if (label) label.textContent = `Jabatan: ${posName}`;

      document.getElementById('modal-assign-member')?.classList.remove('hidden');
    });
  });

  // Delete unit
  document.querySelectorAll('.btn-delete-unit').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!(await showConfirmModal({ title: 'Hapus Divisi', message: 'Hapus divisi ini beserta jabatan di dalamnya?', confirmText: 'Hapus' }))) return;
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-structure&target=unit&id=${id}`, { method: 'DELETE' });
        if (res?.success) {
          showStrukturToast('Divisi dihapus');
          await loadStructureData();
        }
      } catch (err) {
        showStrukturToast('Gagal menghapus');
      }
    });
  });

  // Delete position
  document.querySelectorAll('.btn-delete-pos').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      if (!(await showConfirmModal({ title: 'Hapus Jabatan', message: 'Hapus jabatan ini?', confirmText: 'Hapus' }))) return;
      try {
        const res = await adminAuth.fetchApi(`api/index.php?action=admin-structure&target=position&id=${id}`, { method: 'DELETE' });
        if (res?.success) {
          showStrukturToast('Jabatan dihapus');
          await loadStructureData();
        }
      } catch (err) {
        showStrukturToast('Gagal menghapus');
      }
    });
  });
}

function showStrukturToast(msg) {
  // Toast bersama (di atas bar navigasi, mengikuti safe-area)
  showToast(msg);
}
