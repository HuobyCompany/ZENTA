/**
 * Ormawa 2.0 - Admin Terbitkan Tagihan View (Dedicated Page)
 * Rute: #/admin/kas/tagihan/buat
 * Fitur: Multi-select anggota (1, beberapa, atau semua), input catatan/alasan (denda/sanksi/kas), & estimasi nominal.
 */
import { escapeHtml, parseRibuan } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';

let _membersList = [];
let _selectedMemberIds = new Set();

export function renderAdminTagihanFormView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-tagihan-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-xl lg:max-w-3xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-4 pb-6 pt-2">

        <form id="form-admin-tagihan" class="flex flex-col gap-3.5">

          <!-- CARD 1: RINCIAN TAGIHAN -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <span class="text-xs font-bold text-slate-700">Rincian Tagihan</span>

            <div>
              <label class="text-[11px] font-semibold text-slate-600 block mb-1">Kategori *</label>
              ${renderCustomDropdown({
                id: 'form-bill-type',
                value: '1',
                icon: 'bi-receipt',
                options: [
                  { value: '1', label: 'Iuran Kas Rutin', icon: 'bi-wallet2' },
                  { value: '2', label: 'Denda / Sanksi', icon: 'bi-exclamation-triangle-fill' },
                  { value: '3', label: 'Pembelian Atribut', icon: 'bi-bag-check' },
                  { value: '4', label: 'Iuran Kegiatan', icon: 'bi-calendar-event' },
                  { value: '5', label: 'Lain-lain', icon: 'bi-three-dots' }
                ]
              })}
            </div>

            <div>
              <label class="text-[11px] font-semibold text-slate-600 block mb-1" for="form-bill-label">Nama Tagihan *</label>
              <input type="text" id="form-bill-label" required placeholder="Misal: Iuran Kas November 2026"
                class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-semibold text-slate-600 block mb-1" for="form-bill-amount">Nominal (Rp) *</label>
                <div class="relative">
                  <span class="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                  <input type="text" inputmode="numeric" data-format-ribuan id="form-bill-amount" required placeholder="15.000"
                    class="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-primary transition">
                </div>
              </div>

              <div>
                <label class="text-[11px] font-semibold text-slate-600 block mb-1" for="form-bill-due-date">Jatuh Tempo *</label>
                <input type="date" id="form-bill-due-date" required value="${new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)}"
                  class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- CATATAN -->
            <div>
              <label class="text-[11px] font-semibold text-slate-600 block mb-1" for="form-bill-notes">
                Catatan (Opsional)
              </label>
              <textarea id="form-bill-notes" rows="2" placeholder="Keterangan tambahan..."
                class="w-full p-2.5 rounded-xl border border-slate-200 text-xs font-normal text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:border-primary transition resize-none"></textarea>
            </div>
          </div>

          <!-- CARD 2: PENERIMA TAGIHAN -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-700">Penerima Tagihan</span>
              <span class="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full" id="target-summary-badge">Semua Anggota</span>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <label class="flex items-center gap-2 p-2.5 rounded-xl border-2 border-primary bg-primary/5 cursor-pointer transition select-none target-mode-card" data-mode="all">
                <input type="radio" name="target_mode" value="all" checked class="text-primary focus:ring-0">
                <div class="min-w-0">
                  <span class="text-xs font-bold text-slate-900 block truncate">Semua Anggota</span>
                  <span class="text-[10px] text-slate-400 block truncate" id="count-all-members">Seluruh aktif</span>
                </div>
              </label>

              <label class="flex items-center gap-2 p-2.5 rounded-xl border-2 border-slate-200 hover:border-slate-300 bg-white cursor-pointer transition select-none target-mode-card" data-mode="specific">
                <input type="radio" name="target_mode" value="specific" class="text-primary focus:ring-0">
                <div class="min-w-0">
                  <span class="text-xs font-bold text-slate-900 block truncate">Pilih Anggota</span>
                  <span class="text-[10px] text-slate-400 block truncate">Pilih manual</span>
                </div>
              </label>
            </div>

            <!-- MULTI-SELECT CHECKLIST WRAPPER -->
            <div id="form-target-member-wrap" class="hidden flex-col gap-2 pt-2 border-t border-slate-100">
              <div class="flex items-center justify-between gap-2">
                <div class="relative flex-1">
                  <i data-lucide="search" class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5 pointer-events-none"></i>
                  <input type="text" id="input-search-members" placeholder="Cari anggota..."
                    class="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:border-primary transition">
                </div>
                <div class="flex items-center gap-1">
                  <button type="button" id="btn-select-all-members" class="h-8 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold transition active:scale-95">
                    Semua
                  </button>
                  <button type="button" id="btn-clear-members" class="h-8 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold transition active:scale-95">
                    Reset
                  </button>
                </div>
              </div>

              <div class="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50 p-1" id="members-checklist-container">
                <div class="p-3 text-center text-xs text-slate-400">Memuat anggota...</div>
              </div>

              <div class="text-[10px] font-semibold text-slate-500 flex items-center justify-between px-1">
                <span>Terpilih:</span>
                <span class="text-primary font-bold" id="selected-members-counter">0 Anggota</span>
              </div>
            </div>

          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-2.5 mt-1">
            <a href="#/admin/kas-tagihan" class="h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition active:scale-95">
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-bill-bottom" class="h-10 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition active:scale-95">
              <i data-lucide="send" class="text-xs"></i>
              <span>Terbitkan Tagihan</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export async function attachAdminTagihanFormListeners() {
  initCustomDropdowns(document);
  _selectedMemberIds.clear();

  const targetWrap = document.getElementById('form-target-member-wrap');
  const summaryBadge = document.getElementById('target-summary-badge');
  const form = document.getElementById('form-admin-tagihan');

  // Load active members
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-members');
    _membersList = (res?.members || []).filter(m => (m.status || 'active') === 'active');
    
    const countAll = document.getElementById('count-all-members');
    if (countAll) countAll.textContent = `${_membersList.length} anggota aktif`;
    
    renderMembersChecklist();
  } catch (err) {
    console.error('Error loading members for billing:', err);
    showToast('Gagal memuat daftar anggota untuk tagihan', 'error');
  }

  // Handle radio target mode change
  document.querySelectorAll('input[name="target_mode"]').forEach(r => {
    r.addEventListener('change', (e) => {
      const isSpecific = e.target.value === 'specific';
      if (targetWrap) {
        targetWrap.classList.toggle('hidden', !isSpecific);
        targetWrap.classList.toggle('flex', isSpecific);
      }

      document.querySelectorAll('.target-mode-card').forEach(c => {
        const isSelected = c.dataset.mode === e.target.value;
        c.className = `flex items-center gap-2 p-3 rounded-xl border-2 transition select-none target-mode-card ${
          isSelected ? 'border-primary bg-primary/5 text-primary-dark shadow-2xs' : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
        }`;
      });

      if (summaryBadge) {
        summaryBadge.textContent = isSpecific ? `${_selectedMemberIds.size} Anggota Terpilih` : 'Semua Anggota';
      }
    });
  });

  // Search members
  document.getElementById('input-search-members')?.addEventListener('input', (e) => {
    renderMembersChecklist(e.target.value.toLowerCase());
  });

  // Select all members
  document.getElementById('btn-select-all-members')?.addEventListener('click', () => {
    _membersList.forEach(m => _selectedMemberIds.add(Number(m.id)));
    renderMembersChecklist();
    updateCounter();
  });

  // Clear members
  document.getElementById('btn-clear-members')?.addEventListener('click', () => {
    _selectedMemberIds.clear();
    renderMembersChecklist();
    updateCounter();
  });

  // Submit form
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const typeId = document.getElementById('form-bill-type')?.value || '1';
    const label = document.getElementById('form-bill-label')?.value.trim();
    const notes = document.getElementById('form-bill-notes')?.value.trim();
    const amount = parseRibuan(document.getElementById('form-bill-amount')?.value || 0);
    const dueDate = document.getElementById('form-bill-due-date')?.value;
    const targetMode = document.querySelector('input[name="target_mode"]:checked')?.value || 'all';

    if (!label || !amount || amount <= 0 || !dueDate) {
      showToast('Label, nominal, dan tanggal jatuh tempo wajib diisi', 'error');
      return;
    }

    let targetPayload = 'all';
    if (targetMode === 'specific') {
      if (_selectedMemberIds.size === 0) {
        showToast('Pilih minimal 1 anggota penerima tagihan', 'warning');
        return;
      }
      targetPayload = Array.from(_selectedMemberIds);
    }

    const saveBtn = document.getElementById('btn-save-bill-bottom');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = `<i data-lucide="loader-2" class="animate-spin text-base"></i> Menerbitkan...`;
    }

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-billing-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          billing_type_id: typeId,
          label,
          notes,
          amount,
          due_date: dueDate,
          target: targetPayload
        })
      });

      if (res?.success) {
        showToast(res.message || 'Tagihan berhasil diterbitkan!', 'success');
        router.navigate('/admin/kas-tagihan');
      } else {
        showToast(res?.message || 'Gagal menerbitkan tagihan', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = `<i data-lucide="send" class="text-base"></i> <span>Terbitkan Tagihan</span>`;
      }
    }
  });
}

function renderMembersChecklist(query = '') {
  const container = document.getElementById('members-checklist-container');
  if (!container) return;

  let list = _membersList;
  if (query) {
    list = list.filter(m => 
      (m.name || m.full_name || '').toLowerCase().includes(query) ||
      (m.nim || '').toLowerCase().includes(query)
    );
  }

  if (!list.length) {
    container.innerHTML = '<div class="p-3 text-center text-xs text-slate-400">Tidak ada anggota yang cocok</div>';
    return;
  }

  container.innerHTML = list.map(m => {
    const isChecked = _selectedMemberIds.has(Number(m.id));
    const name = m.name || m.full_name || 'Anggota';
    const nim = m.nim || '-';
    const jabatan = m.jabatan || 'Anggota';

    return `
      <label class="flex items-center gap-3 p-2.5 rounded-lg hover:bg-white cursor-pointer transition select-none">
        <input type="checkbox" value="${m.id}" ${isChecked ? 'checked' : ''}
          class="member-checkbox size-4 text-primary rounded border-slate-300 focus:ring-0">
        <div class="min-w-0 flex-1">
          <span class="text-xs font-bold text-slate-800 block truncate">${escapeHtml(name)}</span>
          <span class="text-[10px] text-slate-400 block truncate font-mono">NIM: ${escapeHtml(nim)} • ${escapeHtml(jabatan)}</span>
        </div>
      </label>
    `;
  }).join('');

  // Attach checkbox listeners
  container.querySelectorAll('.member-checkbox').forEach(cb => {
    cb.addEventListener('change', (e) => {
      const id = Number(e.target.value);
      if (e.target.checked) {
        _selectedMemberIds.add(id);
      } else {
        _selectedMemberIds.delete(id);
      }
      updateCounter();
    });
  });
}

function updateCounter() {
  const counter = document.getElementById('selected-members-counter');
  const summaryBadge = document.getElementById('target-summary-badge');
  const count = _selectedMemberIds.size;

  if (counter) counter.textContent = `${count} Anggota Terpilih`;
  if (summaryBadge && document.querySelector('input[name="target_mode"]:checked')?.value === 'specific') {
    summaryBadge.textContent = `${count} Anggota Terpilih`;
  }
}
