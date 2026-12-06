/**
 * Ormawa 2.0 - Admin Users & RBAC Management View (#/admin/users)
 * Mengelola daftar akun admin dan hak akses fitur dashboard berbasis checkbox.
 */
import { adminAuth } from '../../core/admin-auth-store.js';
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal } from '../../components/confirm-modal.js';

function canManageAdmins(admin) {
  return Array.isArray(admin?.permissions) && admin.permissions.includes('admin_users');
}

export function renderAdminUsersView() {
  const currentAdmin = adminAuth.getAdmin();
  if (!canManageAdmins(currentAdmin)) {
    return `
      <div class="p-8 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
        <i data-lucide="shield-x" class="text-4xl text-rose-500"></i>
        <h2 class="font-extrabold text-slate-800 text-lg">Akses Ditolak</h2>
        <p class="text-xs text-slate-400 max-w-sm">Anda tidak memiliki hak akses Kelola Admin &amp; Akses.</p>
        <a href="#/admin" class="mt-2 px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl">Kembali ke Dasbor</a>
      </div>
    `;
  }

  return `
    <div class="flex flex-col w-full min-w-0 max-w-2xl lg:max-w-5xl mx-auto p-4 sm:p-6 pb-24 lg:pb-10 gap-4" id="admin-users-root">

      <!-- DAFTAR ADMIN -->
      <div id="admin-users-list" class="flex flex-col lg:grid lg:grid-cols-2 gap-3 lg:gap-4 min-h-[160px]">
        <div class="lg:col-span-2 p-8 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
          <i data-lucide="loader-2" class="animate-spin text-2xl text-primary"></i>
          <span class="text-sm">Memuat daftar admin...</span>
        </div>
      </div>

      <!-- STICKY FAB -->
      <a href="#/admin/users/tambah" id="btn-open-add-admin"
        class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 size-14 rounded-full bg-primary text-white shadow-xl flex items-center justify-center text-2xl active:scale-95 transition"
        aria-label="Tambah Admin Baru" title="Tambah Admin Baru">
        <i data-lucide="user-plus"></i>
      </a>

    </div>
  `;
}

export function attachAdminUsersListeners() {
  const currentAdmin = adminAuth.getAdmin();
  if (!canManageAdmins(currentAdmin)) return;

  const listContainer = document.getElementById('admin-users-list');

  // Load all admin users + feature labels in parallel
  async function loadUsers() {
    if (!listContainer) return;
    listContainer.innerHTML = `
      <div class="p-8 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
        <i data-lucide="loader-2" class="animate-spin text-2xl text-primary"></i>
        <span class="text-sm">Memuat daftar admin...</span>
      </div>
    `;

    try {
      const [userRes, featRes] = await Promise.all([
        adminAuth.fetchApi('api/index.php?action=admin-users'),
        adminAuth.fetchApi('api/index.php?action=admin-features')
      ]);
      if (!userRes || userRes.error) {
        throw new Error(userRes?.message || 'Gagal memuat daftar admin');
      }
      const allUsers = userRes?.users || [];
      const features = featRes?.features || [];
      renderUsersList(allUsers, features);
    } catch (e) {
      listContainer.innerHTML = `
        <div class="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-center text-sm flex flex-col items-center gap-2">
          <span>Gagal memuat admin: ${escapeHtml(e.message)}</span>
          <button type="button" id="btn-retry-users" class="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold">Coba Lagi</button>
        </div>
      `;
      document.getElementById('btn-retry-users')?.addEventListener('click', loadUsers);
    }
  }

  function renderPermissionSummary(perms, featureMap, totalFeatures) {
    if (!perms || perms.length === 0) {
      return `<span class="text-[11px] text-rose-500 font-medium">Belum ada fitur yang dicentang</span>`;
    }
    if (totalFeatures > 0 && perms.length >= totalFeatures) {
      return '';
    }

    const labels = perms.map(k => featureMap[k] || k);
    const visible = labels.slice(0, 3);
    const remaining = labels.length - visible.length;

    return `
      <div class="flex items-center gap-1.5 flex-wrap" title="${escapeHtml(labels.join(', '))}">
        ${visible.map(lbl => `
          <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">${escapeHtml(lbl)}</span>
        `).join('')}
        ${remaining > 0 ? `
          <span class="px-2 py-0.5 rounded-md text-[11px] font-bold bg-primary/10 text-primary">+${remaining} lainnya</span>
        ` : ''}
      </div>
    `;
  }

  function renderUsersList(users, features) {
    if (!users || users.length === 0) {
      listContainer.innerHTML = `
        <div class="p-8 rounded-2xl bg-white border border-[#E6E9F2] text-center text-slate-400">
          Belum ada admin yang terdaftar.
        </div>
      `;
      return;
    }

    const featureMap = {};
    features.forEach(f => {
      if (f.feature_key) featureMap[f.feature_key] = f.label || f.feature_key;
    });
    const totalFeatures = features.length;
    const currentId = Number(currentAdmin?.id || 0);

    listContainer.innerHTML = users.map(u => {
      const isSelf = Number(u.id) === currentId;
      const isCommittee = Boolean(u.member_id);
      const isActive = Boolean(u.is_active);
      const perms = Array.isArray(u.permissions) ? u.permissions : [];

      return `
        <div class="p-4 rounded-2xl bg-white border border-[#E6E9F2] shadow-2xs flex flex-col gap-3 transition hover:border-slate-300">
          
          <!-- Header: Identitas Ringkas -->
          <div class="flex items-start gap-3 min-w-0">
            <div class="size-10 rounded-xl ${isCommittee ? 'bg-indigo-50 text-indigo-600' : 'bg-primary/10 text-primary'} flex items-center justify-center shrink-0 mt-0.5">
              <i class="bi ${isCommittee ? 'bi-person-badge-fill' : 'bi-person-gear'} text-base"></i>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="font-black text-slate-900 text-sm truncate">${escapeHtml(u.name)}</span>
                ${isSelf ? `
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 shrink-0">Anda</span>
                ` : ''}
                ${isCommittee ? `
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 text-indigo-800 shrink-0">Panitia Acara (${escapeHtml(u.member_number || 'M001')})</span>
                ` : ''}
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">
                  ${isActive ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <div class="text-xs text-slate-400 truncate mt-0.5">${escapeHtml(u.email)}</div>
            </div>
          </div>

          <!-- Ringkasan Hak Akses -->
          <div class="pt-0.5">
            ${renderPermissionSummary(perms, featureMap, totalFeatures)}
          </div>

          <!-- Footer Aksi -->
          <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
            <span class="text-[11px] font-semibold text-slate-400">
              ${perms.length} hak akses
            </span>
            <div class="flex items-center gap-2">
              <a href="#/admin/users/edit/${u.id}" class="btn-edit-user h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition whitespace-nowrap">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4Z"/></svg>
                <span>Atur Akses</span>
              </a>
              ${!isSelf ? `
                <button type="button" class="btn-delete-user size-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center transition shrink-0"
                  data-id="${u.id}" data-name="${escapeHtml(u.name)}" title="Hapus Admin">
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                </button>
              ` : ''}
            </div>
          </div>

        </div>
      `;
    }).join('');

    // Attach delete listeners
    listContainer.querySelectorAll('.btn-delete-user').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const name = btn.getAttribute('data-name');
        if (!(await showConfirmModal({ title: 'Hapus Akun Admin', message: `Hapus akun admin ${name}? Tindakan ini tidak dapat dibatalkan.`, confirmText: 'Hapus' }))) return;

        try {
          const res = await adminAuth.fetchApi(`api/index.php?action=admin-users&id=${id}`, {
            method: 'DELETE'
          });
          if (res.success) {
            showToast('Akun admin berhasil dihapus', 'success');
            loadUsers();
          } else {
            showToast(res.message || 'Gagal menghapus admin', 'error');
          }
        } catch (e) {
          showToast(e.message || 'Terjadi kesalahan sistem', 'error');
        }
      });
    });
  }

  loadUsers();
}
