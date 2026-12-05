/**
 * Ormawa 2.0 - Admin Login View (#/admin/masuk)
 */
import { adminAuth } from '../../core/admin-auth-store.js';
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';

export function renderAdminLoginView(org) {
  const shortName = org?.meta?.shortName || 'Ormawa';

  return `
    <div class="flex flex-col w-full min-w-0 min-h-screen bg-slate-50 items-center justify-center p-4">
      <div class="w-full max-w-[390px] bg-white rounded-[24px] border border-[#E6E9F2] shadow-xl p-6 flex flex-col gap-5">
        
        <!-- Header -->
        <div class="flex flex-col items-center text-center gap-2">
          <div class="w-16 h-16 rounded-2xl border border-[#E6E9F2] shadow-sm flex items-center justify-center overflow-hidden shrink-0 bg-slate-50">
            ${org?.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" alt="Logo" class="w-full h-full object-cover">` : `<div class="w-full h-full rounded-2xl bg-primary text-primary-contrast flex items-center justify-center text-xl shadow-xs"><i data-lucide="shield-alert" class="w-6 h-6"></i></div>`}
          </div>
          <div>
            <h1 class="text-[20px] font-black text-slate-900 tracking-tight">Portal Pengelola</h1>
            <p class="text-[13px] text-slate-500 mt-0.5">Masuk untuk mengelola ${escapeHtml(shortName)}</p>
          </div>
        </div>

        <!-- Form Login -->
        <form id="admin-login-form" class="flex flex-col gap-4">
          <div id="admin-login-alert" class="hidden p-3 rounded-xl bg-rose-50 border border-rose-200 text-[12px] text-rose-700 font-medium"></div>

          <div>
            <label class="block text-[12px] font-bold text-slate-700 mb-1.5">Email atau Nomor Anggota</label>
            <div class="relative">
              <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <i data-lucide="badge" class="text-base"></i>
              </span>
              <input type="text" id="admin-email" required
                placeholder="nama@organisasi.id atau M001" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next"
                class="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-[14px] text-slate-900 transition">
            </div>
            <p class="text-[11px] text-slate-400 mt-1">Admin / Pengurus gunakan email, Admin Panitia Acara gunakan Nomor Anggota.</p>
          </div>

          <div>
            <label class="block text-[12px] font-bold text-slate-700 mb-1.5">Kata Sandi / PIN</label>
            <div class="relative">
              <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <i data-lucide="key" class="text-base"></i>
              </span>
              <input type="password" id="admin-password" required
                placeholder="Kata sandi admin atau PIN anggota" autocomplete="current-password" enterkeyhint="go"
                class="w-full h-11 pl-10 pr-10 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-[14px] text-slate-900 transition">
              <button type="button" id="btn-toggle-admin-pwd" class="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600">
                <i data-lucide="eye"></i>
              </button>
            </div>
          </div>

          <button type="submit" id="btn-submit-admin-login"
            class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm mt-2">
            <span>Masuk ke Panel Admin</span>
            <i data-lucide="arrow-right"></i>
          </button>
        </form>

        <!-- Link Kembali -->
        <div class="text-center pt-2 border-t border-[#E6E9F2]">
          <a href="#/" class="text-[12px] text-slate-500 hover:text-primary font-semibold flex items-center justify-center gap-1.5">
            <i data-lucide="arrow-left"></i>
            <span>Kembali ke Halaman Publik</span>
          </a>
        </div>

      </div>

      <!-- MODAL GANTI PASSWORD JIKA LOGIN PERTAMA -->
      <div id="modal-change-password" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] hidden flex items-center justify-center p-4">
        <div class="w-full max-w-sm bg-white rounded-[24px] p-6 shadow-2xl flex flex-col gap-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center font-bold text-lg">
              <i data-lucide="alert-triangle"></i>
            </div>
            <div>
              <h3 class="font-extrabold text-slate-900 text-base">Wajib Ganti Kata Sandi</h3>
              <p class="text-[12px] text-slate-500">Buat kata sandi baru untuk mengamankan akun.</p>
            </div>
          </div>

          <div class="flex flex-col gap-3">
            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Kata Sandi Baru</label>
              <input type="password" id="admin-new-password" placeholder="Minimal 6 karakter" autocomplete="new-password" enterkeyhint="done"
                class="w-full h-11 px-4 rounded-xl border border-[#E6E9F2] text-[14px]">
            </div>
            <button type="button" id="btn-save-new-password"
              class="w-full h-11 rounded-xl bg-primary text-primary-contrast font-bold text-[14px]">
              Simpan & Lanjutkan
            </button>
          </div>
        </div>
      </div>

    </div>
  `;
}

export function attachAdminLoginListeners() {
  // Jika halaman dibuka dengan sesi yang masih WAJIB ganti sandi, tampilkan formnya langsung
  if (adminAuth.isAdmin() && adminAuth.getAdmin()?.mustChangePassword) {
    document.getElementById('modal-change-password')?.classList.remove('hidden');
  }
  const form = document.getElementById('admin-login-form');
  const alertBox = document.getElementById('admin-login-alert');
  const pwdInput = document.getElementById('admin-password');
  const toggleBtn = document.getElementById('btn-toggle-admin-pwd');

  toggleBtn?.addEventListener('click', () => {
    const isPwd = pwdInput.type === 'password';
    pwdInput.type = isPwd ? 'text' : 'password';
    toggleBtn.innerHTML = isPwd ? '<i data-lucide="eye-off"></i>' : '<i data-lucide="eye"></i>';
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox?.classList.add('hidden');
    const email = document.getElementById('admin-email')?.value.trim();
    const password = document.getElementById('admin-password')?.value;

    const res = await adminAuth.login(email, password);
    if (!res.success) {
      if (alertBox) {
        alertBox.textContent = res.message;
        alertBox.classList.remove('hidden');
      }
      showToast(res.message, 'error');
      return;
    }

    if (res.user?.mustChangePassword) {
      document.getElementById('modal-change-password')?.classList.remove('hidden');
    } else {
      showToast('Berhasil masuk ke panel admin', 'success');
      window.location.replace(window.location.pathname + window.location.search + '#/admin');
    }
  });

  document.getElementById('btn-save-new-password')?.addEventListener('click', async () => {
    const newPwd = document.getElementById('admin-new-password')?.value.trim();
    if (!newPwd || newPwd.length < 6) {
      showToast('Kata sandi minimal 6 karakter', 'error');
      return;
    }
    const res = await adminAuth.changePassword(newPwd);
    if (res.success) {
      showToast('Kata sandi baru berhasil disimpan', 'success');
      window.location.replace(window.location.pathname + window.location.search + '#/admin');
    } else {
      showToast(res.message || 'Gagal menyimpan kata sandi', 'error');
    }
  });
}
