/**
 * Ormawa 2.0 - Admin User & RBAC Form View (Dedicated Page)
 * Rute: #/admin/users/tambah & #/admin/users/edit/:id
 */
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns, setDropdownValue } from '../../core/dropdown.js';

let _userId = null;
let _allFeatures = [];
let _userData = null;

export function renderAdminUserFormView(org, { id } = {}) {
  _userId = id ? parseInt(id, 10) : null;
  const isEdit = Boolean(_userId);

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-user-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-user" class="flex flex-col gap-5">
          <input type="hidden" id="admin-user-id" value="${_userId || ''}">

          <!-- CARD 1: INFORMASI AKUN -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Informasi Akun Pengurus</span>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Nama Lengkap Pengurus *</label>
              <input type="text" id="admin-name" required placeholder="Contoh: Budi Santoso"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Alamat Email Login *</label>
              <input type="email" id="admin-email" required placeholder="Contoh: budi@organisasi.id"
                ${isEdit ? 'readonly disabled class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs bg-slate-100 text-slate-500 cursor-not-allowed"' : 'class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition"'} >
              ${isEdit ? '<p class="text-[10px] text-slate-400 mt-1">Alamat email login akun yang sudah dibuat tidak dapat diubah.</p>' : ''}
            </div>

            <div class="grid grid-cols-1 ${isEdit ? 'sm:grid-cols-2' : ''} gap-3.5">
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">
                  ${isEdit ? 'Ganti Kata Sandi (Opsional)' : 'Kata Sandi Awal *'}
                </label>
                <input type="password" id="admin-password" ${isEdit ? '' : 'required'} minlength="6" placeholder="${isEdit ? 'Kosongkan jika sandi tidak diubah' : 'Minimal 6 karakter'}"
                  class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-xs bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition">
              </div>

              ${isEdit ? `
                <div>
                  <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Status Akun</label>
                  ${renderCustomDropdown({
                    id: 'admin-status',
                    value: '1',
                    buttonClass: 'h-11 text-xs',
                    options: [
                      { value: '1', label: 'Aktif (Dapat Login)' },
                      { value: '0', label: 'Nonaktif (Dibekukan)' }
                    ]
                  })}
                </div>
              ` : ''}
            </div>
          </div>

          <!-- CARD 2: HAK AKSES FITUR (RBAC) -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4" id="section-permissions">
            <div class="flex items-center justify-between pb-3 border-b border-[#E6E9F2]">
              <div>
                <span class="text-xs font-black uppercase tracking-wider text-slate-800 block">Hak Akses Fitur Dashboard</span>
                <p class="text-[11px] text-slate-400 mt-0.5">Tentukan fitur mana saja yang boleh dilihat dan dikelola oleh admin ini.</p>
              </div>
              <button type="button" id="btn-toggle-select-all" class="text-xs text-primary font-bold hover:underline shrink-0">
                Centang Semua
              </button>
            </div>

            <div id="features-checkbox-container" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div class="col-span-2 p-6 text-center text-slate-400">
                <i data-lucide="loader-2" class="animate-spin text-lg"></i>
                <p class="text-xs mt-1">Memuat daftar fitur...</p>
              </div>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/users" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-user-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="check-circle-2" class="text-base"></i>
              <span class="truncate">${isEdit ? 'Simpan Akses' : 'Simpan Akun'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export function attachAdminUserFormListeners() {
  initCustomDropdowns();
  const form = document.getElementById('form-admin-user');
  const container = document.getElementById('features-checkbox-container');
  const selectAllBtn = document.getElementById('btn-toggle-select-all');

  let allSelected = false;
  selectAllBtn?.addEventListener('click', () => {
    const checkboxes = container?.querySelectorAll('input[type="checkbox"]');
    if (!checkboxes) return;
    allSelected = !allSelected;
    checkboxes.forEach(cb => { cb.checked = allSelected; });
    selectAllBtn.textContent = allSelected ? 'Hapus Semua Centang' : 'Centang Semua';
  });

  loadForm();

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('admin-name')?.value.trim();
    const email = document.getElementById('admin-email')?.value.trim();
    const password = document.getElementById('admin-password')?.value;
    const status = document.getElementById('admin-status')?.value || '1';

    const checkedBoxes = Array.from(container?.querySelectorAll('input[type="checkbox"]:checked') || []);
    const permissions = checkedBoxes.map(cb => cb.value);

    const currentAdmin = adminAuth.getAdmin();
    if (_userId && Number(currentAdmin?.id) === Number(_userId)) {
      if (status !== '1') {
        showToast('Anda tidak dapat menonaktifkan akun yang sedang digunakan untuk login.', 'error');
        return;
      }
      if (!permissions.includes('admin_users')) {
        showToast('Anda tidak dapat mencabut izin Kelola Admin & Akses dari akun Anda sendiri.', 'error');
        return;
      }
    }

    const saveBtn = document.getElementById('btn-save-user-bottom');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.classList.add('opacity-70');
    }

    try {
      if (_userId) {
        // UPDATE
        const payload = {
          id: _userId,
          name,
          is_active: status === '1' ? 1 : 0,
          permissions
        };
        if (password) payload.password = password;

        const res = await adminAuth.fetchApi(`api/index.php?action=admin-users&id=${_userId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res?.success) {
          showToast('Data admin berhasil diperbarui!', 'success');
          router.navigate('/admin/users');
        } else {
          showToast(res?.message || 'Gagal memperbarui admin', 'error');
        }
      } else {
        // CREATE
        const payload = {
          name,
          email,
          password,
          permissions
        };

        const res = await adminAuth.fetchApi('api/index.php?action=admin-users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res?.success) {
          showToast('Akun admin baru berhasil dibuat!', 'success');
          router.navigate('/admin/users');
        } else {
          showToast(res?.message || 'Gagal membuat admin baru', 'error');
        }
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.classList.remove('opacity-70');
      }
    }
  });
}

async function loadForm() {
  const container = document.getElementById('features-checkbox-container');
  try {
    // 1. Fetch available features
    const featRes = await adminAuth.fetchApi('api/index.php?action=admin-features');
    _allFeatures = featRes?.features || [];

    let selectedPerms = [];

    // 2. If edit mode, fetch user details
    if (_userId) {
      const userRes = await adminAuth.fetchApi('api/index.php?action=admin-users');
      const users = userRes?.users || [];
      _userData = users.find(u => u.id === _userId);

      if (_userData) {
        const nameInput = document.getElementById('admin-name');
        const emailInput = document.getElementById('admin-email');
        const statusInput = document.getElementById('admin-status');
        const titleEl = document.getElementById('user-form-page-title');
        const subtitleEl = document.getElementById('user-form-page-subtitle');

        if (nameInput) nameInput.value = _userData.name;
        if (emailInput) emailInput.value = _userData.email;
        if (statusInput) setDropdownValue('admin-status', _userData.is_active ? '1' : '0');
        if (titleEl) titleEl.textContent = `Atur Akses: ${_userData.name}`;
        if (subtitleEl) subtitleEl.textContent = _userData.email;

        selectedPerms = _userData.permissions || [];
      }
    }

    if (container) {
      container.innerHTML = _allFeatures.map(f => {
        const isChecked = selectedPerms.includes(f.feature_key);
        return `
          <label class="p-3 rounded-xl border border-slate-200 hover:border-primary/50 hover:bg-slate-50/70 flex items-start gap-2.5 cursor-pointer transition select-none">
            <input type="checkbox" name="feature_permissions" value="${escapeHtml(f.feature_key)}"
              ${isChecked ? 'checked' : ''} class="mt-0.5 rounded text-primary focus:ring-primary size-4">
            <div class="min-w-0">
              <div class="text-xs font-bold text-slate-800 leading-tight">${escapeHtml(f.label)}</div>
              <div class="text-[10px] text-slate-400 mt-0.5 truncate">${escapeHtml(f.description || f.group_name || '')}</div>
            </div>
          </label>
        `;
      }).join('');

      const selectAllBtn = document.getElementById('btn-toggle-select-all');
      if (selectAllBtn && _allFeatures.length > 0 && selectedPerms.length >= _allFeatures.length) {
        selectAllBtn.textContent = 'Hapus Semua Centang';
      }
    }
  } catch (err) {
    console.error('Failed to load user form data:', err);
    if (container) {
      container.innerHTML = `<div class="col-span-2 p-4 text-center text-rose-500 text-xs">Gagal memuat data fitur</div>`;
    }
  }
}
