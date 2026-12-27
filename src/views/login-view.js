/**
 * Ormawa 2.0 - Login View
 * Desain sesuai referensi:
 * - Header ungu/gradient dengan Logo squircle, Nama Organisasi, & Tagline
 * - Card putih melayang (overlap) dengan form login
 * - Input Nomor Telepon dengan ikon telepon
 * - Input Kata Sandi dengan ikon gembok & toggle mata
 * - Tombol Masuk ungu/gradient & checkbox Ingat saya
 */
import { escapeHtml, getInitials } from '../core/utils.js';
import { getAcademicLabels } from '../core/education-presets.js';

// ─────────────────────────────────────────────
// REMEMBER ME UTILITIES (30 DAYS EXPIRY)
// ─────────────────────────────────────────────
const REMEMBER_ME_KEYS = {
  member: 'ormawa_remember_member',
  admin: 'ormawa_remember_admin'
};

function saveRememberMe(type, username) {
  try {
    const data = {
      username: username,
      timestamp: Date.now(),
      expiry: Date.now() + (30 * 24 * 60 * 60 * 1000) // 30 hari
    };
    localStorage.setItem(REMEMBER_ME_KEYS[type], JSON.stringify(data));
  } catch (e) {
    console.error('Failed to save remember me data:', e);
  }
}

function getRememberMe(type) {
  try {
    const raw = localStorage.getItem(REMEMBER_ME_KEYS[type]);
    if (!raw) return null;

    const data = JSON.parse(raw);
    if (Date.now() > data.expiry) {
      localStorage.removeItem(REMEMBER_ME_KEYS[type]);
      return null;
    }
    return data.username;
  } catch (e) {
    console.error('Failed to read remember me data:', e);
    return null;
  }
}

function clearRememberMe(type) {
  try {
    localStorage.removeItem(REMEMBER_ME_KEYS[type]);
  } catch (e) {
    console.error('Failed to clear remember me data:', e);
  }
}

export function renderLoginView(org, defaultTab = 'member') {
  const acad = getAcademicLabels(org);
  const shortName = org.meta?.shortName || org.meta?.name || 'Organisasi';
  const tagline = org.meta?.tagline || 'Sinergi Aksi, Wujudkan Inspirasi Nyata 🤝';
  const initials = getInitials(shortName);
  const coverImage = org.meta?.heroImage || org.meta?.bannerImage || org.meta?.banner || org.meta?.cover || '';
  const hasCover = !!coverImage;
  const bannerColor = org.branding?.bannerColor || org.branding?.primaryColor || 'var(--color-primary, #2347E0)';
  const isAdminTab = defaultTab === 'admin' || (typeof window !== 'undefined' && window.location.hash.includes('admin'));

  // Ambil kredensial yang tersimpan untuk pre-fill
  const rememberedMember = getRememberMe('member');
  const rememberedAdmin = getRememberMe('admin');

  return `
    <div class="flex flex-col w-full min-w-0 bg-[var(--color-bg,#F6F7FB)] min-h-screen lg:min-h-0 lg:bg-transparent lg:py-6 pb-20 lg:pb-6 overflow-y-auto lg:items-center lg:justify-center" id="login-view-root">
      <div class="w-full flex flex-col lg:max-w-[460px] lg:rounded-[32px] lg:bg-white lg:border lg:border-[#E6E9F2] lg:shadow-xl lg:overflow-hidden">

      <!-- HEADER WARNA MEREK / COVER SESUAI SETTINGAN HOME -->
      <div class="w-full text-white px-5 pt-9 pb-12 relative overflow-hidden flex flex-col items-center text-center z-0" style="background: ${bannerColor};">

        <!-- JIKA ADA GAMBAR BANNER / HERO IMAGE -->
        ${hasCover ? `
          <div class="absolute inset-0 w-full h-full z-0 overflow-hidden">
            <img src="${escapeHtml(coverImage)}" alt="Cover" class="w-full h-full object-cover">
            <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-[1px]"></div>
          </div>
        ` : `
          <!-- Ornamen lingkaran sudut jika tidak ada gambar (pakai warna/gradasi) -->
          <div class="w-44 h-44 rounded-full bg-white/10 absolute -top-12 -right-12 pointer-events-none z-0"></div>
          <div class="w-28 h-28 rounded-full bg-white/5 absolute -bottom-8 -left-8 pointer-events-none z-0"></div>
        `}

        <!-- Tombol Kembali Minimalis -->
        <a href="#/" id="btn-login-back" data-no-fx="1" class="absolute top-4 left-4 z-30 w-10 h-10 rounded-full bg-white/20 backdrop-blur-md text-white flex items-center justify-center hover:bg-white/30 transition cursor-pointer" aria-label="Kembali ke Beranda">
          <i data-lucide="chevron-left" class="w-5 h-5"></i>
        </a>

        <!-- Logo Container: Clean 1px border without bulky padding/rings, fits edge-to-edge -->
        <div class="w-20 h-20 sm:w-22 sm:h-22 rounded-2xl border border-white/20 shadow-lg flex items-center justify-center overflow-hidden relative z-10 mb-3 shrink-0 bg-slate-900/40 backdrop-blur-xs">
          ${org.meta?.logo ? `<img src="${escapeHtml(org.meta.logo)}" alt="Logo ${escapeHtml(shortName)}" class="w-full h-full object-cover">` : `<span class="font-black text-2xl text-white">${initials}</span>`}
        </div>

        <!-- Nama Organisasi -->
        <h1 class="text-xl sm:text-2xl font-black uppercase tracking-wide text-white relative z-10 leading-tight">
          ${escapeHtml(shortName)}
        </h1>

        <!-- Tagline -->
        <p class="text-xs sm:text-sm font-medium text-white/90 mt-1 max-w-xs relative z-10 leading-snug">
          ${escapeHtml(tagline)}
        </p>

      </div>

      <!-- KARTU PUTIH MELAYANG (OVERLAP HEADER) -->
      <div class="px-5 lg:px-0 -mt-6 lg:mt-0 relative z-20 w-full max-w-sm lg:max-w-none mx-auto">
        <div class="bg-white rounded-[28px] lg:rounded-none p-5 sm:p-6 shadow-xl lg:shadow-none border border-slate-100 lg:border-0 flex flex-col gap-4">

          <!-- Tab Switcher (Masuk Anggota / Masuk Admin) -->
          <div class="grid grid-cols-2 p-1 bg-slate-100 rounded-2xl text-[13px] font-bold" id="login-tabs">
            <button type="button" class="py-2.5 rounded-xl ${isAdminTab ? 'text-slate-500 hover:text-slate-800' : 'bg-white text-slate-900 shadow-xs'} transition" id="tab-btn-member">
              Masuk Anggota
            </button>
            <button type="button" class="py-2.5 rounded-xl ${isAdminTab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'} transition" id="tab-btn-admin">
              Masuk Admin
            </button>
          </div>

          <!-- FORM MASUK ANGGOTA -->
          <form id="form-member-login" class="flex flex-col gap-3.5 pt-1 ${isAdminTab ? 'hidden' : ''}">

            <!-- NOMOR ANGGOTA / NIM / NIS / NO. TELEPON -->
            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-800" for="member-no">No. Anggota / ${escapeHtml(acad.student_id_label)} / No. Telepon</label>
              <div class="h-12 px-3.5 rounded-2xl border border-slate-200/90 bg-white flex items-center gap-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition">
                <i data-lucide="badge" class="text-slate-400 text-base shrink-0"></i>
                <input type="text" id="member-no" required placeholder="Contoh: 24260003, ${escapeHtml(acad.student_id_label)}, atau 0812..." autocomplete="username" inputmode="text" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="next"
                  value="${escapeHtml(rememberedMember || '')}"
                  class="w-full text-[14px] text-slate-800 placeholder-slate-400 font-medium focus:outline-none bg-transparent">
              </div>
            </div>

            <!-- PASSWORD -->
            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-800" for="member-pin">Password</label>
              <div class="h-12 px-3.5 rounded-2xl border border-slate-200/90 bg-white flex items-center gap-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition">
                <i data-lucide="lock" class="text-slate-400 text-lg shrink-0"></i>
                <input type="password" id="member-pin" required placeholder="••••••" autocomplete="current-password" inputmode="numeric" pattern="[0-9]*" maxlength="12" enterkeyhint="go"
                  class="w-full text-[14px] text-slate-800 placeholder-slate-400 font-medium focus:outline-none bg-transparent">
                <button type="button" id="btn-toggle-password" class="text-slate-400 hover:text-slate-600 focus:outline-none shrink-0" aria-label="Lihat password">
                  <i data-lucide="eye" class="text-lg" id="icon-toggle-password"></i>
                </button>
              </div>
            </div>

            <!-- CHECKBOX INGAT SAYA -->
            <div class="flex items-center gap-2.5 mt-1">
              <input type="checkbox" id="member-remember-me" class="w-4.5 h-4.5 rounded border-slate-300 text-primary focus:ring-primary focus:ring-offset-0 cursor-pointer">
              <label for="member-remember-me" class="text-[13px] font-medium text-slate-600 cursor-pointer select-none">Ingat saya selama 30 hari</label>
            </div>

            <!-- TOMBOL MASUK -->
            <button type="submit" id="btn-submit-login"
              class="w-full h-12 rounded-2xl bg-primary text-primary-contrast font-bold text-[15px] shadow-md shadow-primary/25 hover:opacity-95 active:scale-[0.98] transition flex items-center justify-center mt-2">
              Masuk
            </button>

          </form>

          <!-- FORM MASUK ADMIN -->
          <form id="form-admin-login" class="flex flex-col gap-3.5 pt-1 ${isAdminTab ? '' : 'hidden'}">
            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-800" for="admin-login-email">Email atau Nomor Anggota</label>
              <div class="h-12 px-3.5 rounded-2xl border border-slate-200/90 bg-white flex items-center gap-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition">
                <i data-lucide="badge" class="text-slate-400 text-base shrink-0"></i>
                <input type="text" id="admin-login-email" required placeholder="nama@organisasi.id atau M001" autocomplete="username" inputmode="text" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next"
                  value="${escapeHtml(rememberedAdmin || '')}"
                  class="w-full text-[14px] text-slate-800 placeholder-slate-400 font-medium focus:outline-none bg-transparent">
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-[13px] font-bold text-slate-800" for="admin-login-password">Kata Sandi</label>
              <div class="h-12 px-3.5 rounded-2xl border border-slate-200/90 bg-white flex items-center gap-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition">
                <i data-lucide="lock" class="text-slate-400 text-lg shrink-0"></i>
                <input type="password" id="admin-login-password" required placeholder="Kata sandi admin atau PIN" autocomplete="current-password" enterkeyhint="go"
                  class="w-full text-[14px] text-slate-800 placeholder-slate-400 font-medium focus:outline-none bg-transparent">
                <button type="button" id="btn-toggle-admin-password" class="text-slate-400 hover:text-slate-600 focus:outline-none shrink-0" aria-label="Lihat kata sandi">
                  <i data-lucide="eye" class="text-lg" id="icon-toggle-admin-password"></i>
                </button>
              </div>
            </div>

            <!-- CHECKBOX INGAT SAYA -->
            <div class="flex items-center gap-2.5 mt-1">
              <input type="checkbox" id="admin-remember-me" class="w-4.5 h-4.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900 focus:ring-offset-0 cursor-pointer">
              <label for="admin-remember-me" class="text-[13px] font-medium text-slate-600 cursor-pointer select-none">Ingat saya selama 30 hari</label>
            </div>

            <button type="submit" id="btn-submit-admin-login-tab"
              class="w-full h-12 rounded-2xl bg-slate-900 text-white font-bold text-[15px] shadow-sm hover:bg-slate-800 active:scale-[0.98] transition flex items-center justify-center mt-2">
              Masuk Admin
            </button>
          </form>

        </div>
      </div>

      </div>
    </div>
  `;
}

export function attachLoginListeners(defaultTab = 'member') {
  const memberBtn = document.getElementById('tab-btn-member');
  const adminBtn = document.getElementById('tab-btn-admin');
  const memberForm = document.getElementById('form-member-login');
  const adminForm = document.getElementById('form-admin-login');

  const setTab = (tab) => {
    if (tab === 'admin') {
      adminBtn?.classList.remove('text-slate-500', 'hover:text-slate-800');
      adminBtn?.classList.add('bg-white', 'text-slate-900', 'shadow-xs');
      memberBtn?.classList.remove('bg-white', 'text-slate-900', 'shadow-xs');
      memberBtn?.classList.add('text-slate-500', 'hover:text-slate-800');
      adminForm?.classList.remove('hidden');
      memberForm?.classList.add('hidden');
    } else {
      memberBtn?.classList.remove('text-slate-500', 'hover:text-slate-800');
      memberBtn?.classList.add('bg-white', 'text-slate-900', 'shadow-xs');
      adminBtn?.classList.remove('bg-white', 'text-slate-900', 'shadow-xs');
      adminBtn?.classList.add('text-slate-500', 'hover:text-slate-800');
      memberForm?.classList.remove('hidden');
      adminForm?.classList.add('hidden');
    }
  };

  if (memberBtn && adminBtn && memberForm && adminForm) {
    memberBtn.addEventListener('click', () => setTab('member'));
    adminBtn.addEventListener('click', () => setTab('admin'));

    if (defaultTab === 'admin' || (typeof window !== 'undefined' && window.location.hash.includes('admin'))) {
      setTab('admin');
    }
  }

  // Toggle Password Visibility (Member)
  const toggleBtn = document.getElementById('btn-toggle-password');
  const passwordInput = document.getElementById('member-pin');

  if (toggleBtn && passwordInput) {
    toggleBtn.addEventListener('click', () => {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      toggleBtn.innerHTML = isPassword
        ? '<i data-lucide="eye-off" class="w-5 h-5"></i>'
        : '<i data-lucide="eye" class="w-5 h-5"></i>';
      toggleBtn.setAttribute('aria-label', isPassword ? 'Sembunyikan password' : 'Lihat password');
      if (window.lucide) window.lucide.createIcons();
    });
  }

  // Toggle Password Visibility (Admin)
  const toggleAdminBtn = document.getElementById('btn-toggle-admin-password');
  const adminPasswordInput = document.getElementById('admin-login-password');

  if (toggleAdminBtn && adminPasswordInput) {
    toggleAdminBtn.addEventListener('click', () => {
      const isPassword = adminPasswordInput.type === 'password';
      adminPasswordInput.type = isPassword ? 'text' : 'password';
      toggleAdminBtn.innerHTML = isPassword
        ? '<i data-lucide="eye-off" class="w-5 h-5"></i>'
        : '<i data-lucide="eye" class="w-5 h-5"></i>';
      toggleAdminBtn.setAttribute('aria-label', isPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi');
      if (window.lucide) window.lucide.createIcons();
    });
  }

  // Handle Login Anggota submit
  if (memberForm) {
    memberForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const idInput = document.getElementById('member-no')?.value.trim();
      const pinInput = document.getElementById('member-pin')?.value.trim();
      const rememberMe = document.getElementById('member-remember-me')?.checked || false;

      const { auth } = await import('../core/auth-store.js');
      const { router } = await import('../core/router.js');
      const { showToast } = await import('../components/toast.js');

      try {
        const member = await auth.login(idInput, pinInput);

        // Handle Remember Me
        if (rememberMe) {
          saveRememberMe('member', idInput);
        } else {
          clearRememberMe('member');
        }

        showToast(`Selamat datang, ${member.name.split(' ')[0]}!`, 'success');
        const redirectUrl = auth.getAndClearRedirectUrl();
        // Reload penuh agar data organisasi di-fetch ulang — kegiatan internal hanya
        // dikirim API untuk member yang sudah login (session cookie).
        window.location.hash = redirectUrl.startsWith('#') ? redirectUrl : '#' + redirectUrl;
        window.location.reload();
      } catch (err) {
        showToast(err.message || 'Nomor anggota atau PIN salah', 'error');
      }
    });
  }

  // Handle Login Admin submit
  if (adminForm) {
    adminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('admin-login-email')?.value.trim();
      const password = document.getElementById('admin-login-password')?.value;
      const rememberMe = document.getElementById('admin-remember-me')?.checked || false;

      const { adminAuth } = await import('../core/admin-auth-store.js');
      const { router } = await import('../core/router.js');
      const { showToast } = await import('../components/toast.js');

      const res = await adminAuth.login(email, password);
      if (!res.success) {
        showToast(res.message || 'Email atau kata sandi admin salah', 'error');
        return;
      }

      // Handle Remember Me
      if (rememberMe) {
        saveRememberMe('admin', email);
      } else {
        clearRememberMe('admin');
      }

      if (res.user?.mustChangePassword) {
        showToast('Demi keamanan, buat kata sandi baru terlebih dahulu', 'info');
        const { bottomSheet } = await import('../components/bottom-sheet.js');
        bottomSheet.open({
          title: 'Wajib Ganti Kata Sandi',
          content: `
            <div class="flex flex-col gap-4 py-2">
              <div class="flex items-center gap-3">
                <div class="size-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center font-bold text-lg">
                  <i data-lucide="alert-triangle"></i>
                </div>
                <div>
                  <h3 class="font-extrabold text-slate-900 text-sm">Ganti Kata Sandi Awal</h3>
                  <p class="text-[12px] text-slate-500">Buat kata sandi baru untuk mengamankan akun.</p>
                </div>
              </div>
              <div class="flex flex-col gap-2">
                <label class="text-[12px] font-bold text-slate-700" for="admin-sheet-new-password">Kata Sandi Baru</label>
                <input type="password" id="admin-sheet-new-password" placeholder="Minimal 6 karakter" autocomplete="new-password"
                  class="w-full h-11 px-4 rounded-xl border border-[#E6E9F2] text-[14px] bg-slate-50 focus:bg-white focus:outline-none focus:border-primary">
              </div>
              <button type="button" id="btn-submit-change-pwd-sheet"
                class="w-full h-11 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] active:scale-95 transition">
                Simpan & Masuk Panel Admin
              </button>
            </div>
          `
        });

        setTimeout(() => {
          document.getElementById('btn-submit-change-pwd-sheet')?.addEventListener('click', async () => {
            const newPwd = document.getElementById('admin-sheet-new-password')?.value.trim();
            if (!newPwd || newPwd.length < 8) {
              showToast('Kata sandi minimal 8 karakter', 'error');
              return;
            }
            const changeRes = await adminAuth.changePassword(newPwd);
            if (changeRes.success) {
              bottomSheet.close();
              showToast('Kata sandi baru berhasil disimpan', 'success');
              router.replace('/admin');
            } else {
              showToast(changeRes.message || 'Gagal menyimpan kata sandi', 'error');
            }
          });
        }, 50);
        return;
      }

      showToast('Berhasil masuk ke Panel Admin!', 'success');
      router.replace('/admin');
    });
  }
}
