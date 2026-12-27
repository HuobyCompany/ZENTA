/**
 * Ormawa 2.0 - Member Hub (Pusat Anggota) View
 * 
 * Sesuai arahan user & referensi Canva:
 * - 1. Kepala: avatar inisial/foto, nama, nomor anggota, status, jabatan
 * - 2. Ringkasan Kas/Tagihan
 * - 3. Menu list dari atas ke bawah (ala Canva: Merek, Katalog Cetak, Aplikasi...)
 *      dalam satu kartu putih bergaris pemisah dengan ikon warna & panah >
 * - 4. Tombol Keluar dengan Bottom Sheet konfirmasi
 */
import { auth } from '../../core/auth-store.js';
import { router } from '../../core/router.js';
import { store } from '../../core/data-store.js';
import { escapeHtml, getInitials } from '../../core/utils.js';
import { bottomSheet } from '../../components/bottom-sheet.js';
import { showToast } from '../../components/toast.js';

export function renderMemberHubView(org) {
  const member = auth.getMember();
  if (!member) return '';

  const initials = getInitials(member.name || 'A');
  const orgName = org.meta?.name || 'Organisasi';
  const shortName = org.meta?.shortName || 'Ormawa';

  // Fitur dinamis dari organisasi
  const canDues = store.isFeatureEnabled('kas') !== false;
  const canAbsen = store.isFeatureEnabled('absen') !== false;
  const canPanitia = store.isFeatureEnabled('panitia') !== false;

  const menuItems = [
    {
      id: 'kartu',
      title: 'Kartu Anggota',
      sub: 'Lihat QR & kartu identitas digital',
      icon: 'badge-check',
      href: '#/anggota/kartu',
      show: true
    },
    {
      id: 'absen',
      title: 'Presensi & Kehadiran',
      sub: 'Pindai QR acara atau tampilkan QR presensi',
      icon: 'qr-code',
      href: '#/anggota/absen',
      show: canAbsen
    },
    {
      id: 'kas',
      title: 'Kas & Iuran Anggota',
      sub: 'Lihat riwayat dan status iuran kas organisasi',
      icon: 'wallet',
      badge: (member.unpaidBillsCount && member.unpaidBillsCount > 0) ? `${member.unpaidBillsCount} Belum Lunas` : null,
      badgeColor: 'bg-rose-50 text-rose-700 border border-rose-200',
      href: '#/anggota/kas',
      show: canDues
    },
    {
      id: 'rekam-jejak',
      title: 'Rekam Jejak & Kepanitiaan',
      sub: 'Histori kepanitiaan proker & riwayat presensi',
      icon: 'award',
      href: '#/anggota/rekam-jejak',
      show: true
    },
    {
      id: 'data-diri',
      title: 'Data Diri & Profil',
      sub: 'Informasi akademik, kontak, & nomor anggota',
      icon: 'user',
      href: '#/anggota/data-diri',
      show: true
    },
    {
      id: 'pengaturan',
      title: 'Pengaturan & Keamanan',
      sub: 'Ganti PIN, passkey, & sesi perangkat',
      icon: 'settings',
      href: '#/anggota/pengaturan',
      show: true
    }
  ].filter(item => item.show);

  return `
    <div class="flex flex-col w-full min-w-0 px-5 lg:px-7 pt-4 lg:pt-6 pb-6 lg:pb-10 gap-5 lg:max-w-5xl lg:mx-auto" id="member-hub-root">

      <!-- 1. KEPALA PROFIL (ALA CARD CANVA) -->
      <div class="w-full bg-white rounded-[22px] p-4 border border-[#E6E9F2] shadow-xs flex items-center justify-between">
        <div class="flex items-center gap-3.5 min-w-0">
          <div class="w-14 h-14 rounded-full bg-primary text-primary-contrast flex items-center justify-center font-black text-xl shadow-xs shrink-0">
            ${initials}
          </div>
          <div class="min-w-0">
            <h1 class="text-[17px] font-extrabold text-slate-900 truncate leading-snug">${escapeHtml(member.name)}</h1>
            <p class="text-[13px] text-slate-500 truncate">${escapeHtml(member.id)} · ${escapeHtml(member.jabatan || 'Anggota')}</p>
            <div class="flex items-center gap-2 mt-1">
              <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[12px] font-bold">
                ● ${escapeHtml(member.status || 'Aktif')}
              </span>
              ${member.divisi ? `
                <span class="text-[12px] text-slate-500 font-medium flex items-center gap-1">
                  <i data-lucide="git-fork" class="text-primary"></i> ${escapeHtml(member.divisi)}
                </span>
              ` : `
                <span class="text-[12px] text-slate-400 font-medium">${escapeHtml(shortName)}</span>
              `}
            </div>
          </div>
        </div>
      </div>

      <!-- 3. LIST MENU DARI ATAS KE BAWAH (PERSIS REFERENSI CANVA) -->
      <div>
        <h2 class="text-[13px] font-bold text-slate-400 uppercase tracking-wider mb-2.5 px-1">Layanan Anggota</h2>
        <div class="w-full bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden divide-y divide-slate-100 lg:divide-y-0 lg:grid lg:grid-cols-2 lg:gap-3 lg:bg-transparent lg:border-0 lg:shadow-none lg:overflow-visible">
          ${menuItems.map(item => `
            <a href="${item.href}"
              class="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50/80 active:bg-slate-100 transition group lg:bg-white lg:rounded-2xl lg:border lg:border-slate-200/80 lg:shadow-2xs lg:hover:border-primary/40">
              <div class="flex items-center gap-3.5 min-w-0">
                <div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200/60 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                  <i data-lucide="${item.icon}" class="w-5 h-5"></i>
                </div>
                <div class="min-w-0">
                  <div class="text-sm font-bold text-slate-900 leading-snug truncate group-hover:text-primary transition">${escapeHtml(item.title)}</div>
                  <div class="text-xs text-slate-500 truncate mt-0.5">${escapeHtml(item.sub)}</div>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                ${item.badge ? `
                  <span class="px-2 py-0.5 rounded-full ${item.badgeColor} text-xs font-bold">
                    ${item.badge}
                  </span>
                ` : ''}
                <i data-lucide="chevron-right" class="w-4 h-4 text-slate-300 group-hover:text-primary transition"></i>
              </div>
            </a>
          `).join('')}
        </div>
      </div>

      <!-- 4. TOMBOL KELUAR -->
      <div class="pt-1">
        <button type="button" id="btn-member-logout"
          class="w-full h-11 rounded-xl bg-white border border-rose-200/80 text-rose-600 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-rose-50 active:scale-95 transition shadow-2xs">
          <i data-lucide="log-out" class="w-4 h-4"></i>
          <span>Keluar dari Akun</span>
        </button>
      </div>

    </div>
  `;
}

export function attachMemberHubListeners() {
  const logoutBtn = document.getElementById('btn-member-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      bottomSheet.open({
        title: 'Konfirmasi Keluar',
        content: `
          <div class="flex flex-col gap-4 py-2 text-center items-center">
            <div class="w-14 h-14 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center text-2xl shrink-0">
              <i data-lucide="log-out" class="w-7 h-7"></i>
            </div>
            <div>
              <h3 class="text-[17px] font-bold text-slate-900">Keluar dari Akun?</h3>
              <p class="text-[13px] text-slate-500 mt-1 leading-relaxed">
                Anda perlu memasukkan Nomor Anggota dan PIN kembali untuk masuk ke area anggota.
              </p>
            </div>
            <div class="w-full flex flex-col gap-2 pt-2">
              <button type="button" id="btn-confirm-logout-action"
                class="w-full h-12 rounded-xl bg-rose-600 text-white font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
                <span>Ya, Keluar</span>
              </button>
              <button type="button" id="btn-cancel-logout-action"
                class="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[13px] flex items-center justify-center active:scale-95 transition">
                <span>Batal</span>
              </button>
            </div>
          </div>
        `
      });

      setTimeout(() => {
        const confirmBtn = document.getElementById('btn-confirm-logout-action');
        const cancelBtn = document.getElementById('btn-cancel-logout-action');

        if (confirmBtn) {
          confirmBtn.onclick = async () => {
            await auth.logout();
            bottomSheet.close();
            showToast('Berhasil keluar dari akun.', 'info');
            // Reload agar cache organisasi tidak lagi memuat kegiatan internal
            window.location.hash = '#/';
            window.location.reload();
          };
        }

        if (cancelBtn) {
          cancelBtn.onclick = () => {
            bottomSheet.close();
          };
        }
      }, 50);
    });
  }
}
