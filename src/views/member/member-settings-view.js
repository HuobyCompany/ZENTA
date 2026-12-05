/**
 * Ormawa 2.0 - Member Settings View (#/anggota/pengaturan)
 * - Ganti PIN 6 digit
 * - Kelola Passkey (biometrik)
 * - Preferensi Notifikasi
 * - Kebijakan Privasi & Bantuan
 * - Tombol Keluar
 */
import { auth } from '../../core/auth-store.js';
import { bottomSheet } from '../../components/bottom-sheet.js';
import { showToast } from '../../components/toast.js';

export function renderMemberSettingsView(org) {
  const member = auth.getMember();
  if (!member) return '';

  let notifPrefs = { kas: true, event: true };
  try {
    const raw = localStorage.getItem('ormawa_notif_prefs');
    if (raw) notifPrefs = { ...notifPrefs, ...JSON.parse(raw) };
  } catch {}

  // Cek apakah Face ID / Passkey sudah terdaftar
  const isPasskeyEnrolled = !!(member.face_enrolled_at || member.passkey_enrolled_at || member.biometric_enrolled_at);
  const passkeyBadge = isPasskeyEnrolled
    ? `<span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1"><i data-lucide="check" class="w-3 h-3"></i>Aktif</span>`
    : `<span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-500 border border-slate-200">Segera Hadir</span>`;

  return `
    <div class="flex flex-col w-full min-w-0 px-5 pt-4 pb-6 gap-5" id="member-settings-root">

      <!-- KELOMPOK KEAMANAN -->
      <div>
        <h2 class="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">Keamanan & Masuk</h2>
        <div class="bg-white rounded-[22px] border border-[#E6E9F2] overflow-hidden divide-y divide-[#E6E9F2] shadow-xs">
          
          <button type="button" id="btn-change-pin"
            class="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition text-left cursor-pointer">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-lg">
                <i data-lucide="key"></i>
              </div>
              <div>
                <div class="text-[14px] font-bold text-slate-900">Ganti PIN 6 Digit</div>
                <div class="text-[12px] text-slate-500">Perbarui PIN keamanan akun Anda</div>
              </div>
            </div>
            <i data-lucide="chevron-right" class="text-slate-400 text-sm"></i>
          </button>

          <button type="button" id="btn-manage-passkey"
            class="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition text-left cursor-pointer">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg">
                <i data-lucide="fingerprint"></i>
              </div>
              <div>
                <div class="text-[14px] font-bold text-slate-900">Passkey / Biometrik</div>
                <div class="text-[12px] text-slate-500">Sidik jari atau Face ID perangkat</div>
              </div>
            </div>
            ${passkeyBadge}
          </button>

        </div>
      </div>

      <!-- KELOMPOK PREFERENSI -->
      <div>
        <h2 class="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">Preferensi & Notifikasi</h2>
        <div class="bg-white rounded-[22px] border border-[#E6E9F2] p-4 shadow-xs flex flex-col gap-4">
          
          <label class="flex items-center justify-between cursor-pointer" for="checkbox-notif-kas">
            <div>
              <div class="text-[14px] font-bold text-slate-900">Pengingat Tagihan Kas</div>
              <div class="text-[12px] text-slate-500">Notifikasi sebelum jatuh tempo</div>
            </div>
            <input type="checkbox" id="checkbox-notif-kas" ${notifPrefs.kas ? 'checked' : ''} class="w-5 h-5 accent-primary rounded cursor-pointer">
          </label>

          <div class="h-px bg-[#E6E9F2]"></div>

          <label class="flex items-center justify-between cursor-pointer" for="checkbox-notif-event">
            <div>
              <div class="text-[14px] font-bold text-slate-900">Pengingat Acara & Rapat</div>
              <div class="text-[12px] text-slate-500">Kabar kegiatan H-1</div>
            </div>
            <input type="checkbox" id="checkbox-notif-event" ${notifPrefs.event ? 'checked' : ''} class="w-5 h-5 accent-primary rounded cursor-pointer">
          </label>

        </div>
      </div>

      <!-- BANTUAN & KEBIJAKAN -->
      <div>
        <h2 class="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">Informasi & Bantuan</h2>
        <div class="bg-white rounded-[22px] border border-[#E6E9F2] overflow-hidden divide-y divide-[#E6E9F2] shadow-xs">
          
          <button type="button" id="btn-privacy-policy"
            class="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition text-left">
            <span class="text-[13px] font-semibold text-slate-700">Kebijakan Privasi Anggota</span>
            <i data-lucide="chevron-right" class="text-slate-400 text-sm"></i>
          </button>

          <button type="button" id="btn-help-center"
            class="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition text-left">
            <span class="text-[13px] font-semibold text-slate-700">Pusat Bantuan & Admin</span>
            <i data-lucide="chevron-right" class="text-slate-400 text-sm"></i>
          </button>

        </div>
      </div>

    </div>
  `;
}

export function attachMemberSettingsListeners() {
  document.getElementById('btn-change-pin')?.addEventListener('click', () => {
    const currMember = auth.getMember();
    const isFirstLogin = Boolean(currMember?.isFirstLogin);
    bottomSheet.open({
      title: 'Ganti PIN',
      content: `
        <div class="flex flex-col gap-3 py-2 text-slate-800">
          <p class="text-[13px] text-slate-600">Masukkan ${isFirstLogin ? '' : 'PIN saat ini dan '}PIN baru 6 digit untuk memperbarui kode keamanan akun Anda.</p>
          ${isFirstLogin ? '' : `
            <input type="password" id="input-current-pin-setting" maxlength="6" placeholder="PIN saat ini (6 angka)"
              class="w-full h-12 px-4 rounded-xl border border-[#E6E9F2] text-center text-[18px] tracking-widest font-mono">
          `}
          <input type="password" id="input-new-pin-setting" maxlength="6" placeholder="PIN baru (6 angka)"
            class="w-full h-12 px-4 rounded-xl border border-[#E6E9F2] text-center text-[18px] tracking-widest font-mono">
          <button type="button" id="btn-save-new-pin"
            class="w-full h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] active:scale-95 transition mt-2">
            Simpan PIN Baru
          </button>
        </div>
      `
    });

    setTimeout(() => {
      document.getElementById('btn-save-new-pin')?.addEventListener('click', async () => {
        const currentPin = document.getElementById('input-current-pin-setting')?.value || '';
        const pin = document.getElementById('input-new-pin-setting')?.value;
        if (!isFirstLogin && (!currentPin || currentPin.length !== 6 || !/^\d+$/.test(currentPin))) {
          showToast('Masukkan PIN saat ini (6 digit angka)!', 'warning');
          return;
        }
        if (!pin || pin.length !== 6 || !/^\d+$/.test(pin)) {
          showToast('PIN baru harus berupa 6 digit angka!', 'warning');
          return;
        }
        const ok = await auth.updatePin(pin, currentPin);
        bottomSheet.close();
        if (ok) {
          showToast('PIN berhasil diperbarui di database!', 'success');
        } else {
          showToast('Gagal memperbarui PIN. Periksa PIN saat ini Anda.', 'error');
        }
      });
    }, 50);
  });

  document.getElementById('btn-manage-passkey')?.addEventListener('click', () => {
    bottomSheet.open({
      title: 'Passkey & Biometrik',
      content: `
        <div class="flex flex-col items-center text-center gap-3 py-3 text-slate-800">
          <div class="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <i data-lucide="fingerprint" class="w-7 h-7"></i>
          </div>
          <h3 class="text-base font-black text-slate-900">Autentikasi Biometrik</h3>
          <p class="text-[13px] text-slate-600 leading-relaxed max-w-xs">
            Dukungan WebAuthn (Touch ID, Face ID, & Windows Hello) sedang dipersiapkan agar Anda dapat masuk instan tanpa perlu mengingat nomor PIN.
          </p>
          <button type="button" onclick="document.querySelector('#bottom-sheet-overlay')?.click()"
            class="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[13px] mt-2 transition">
            Saya Mengerti
          </button>
        </div>
      `
    });
  });

  // Listener simpan preferensi notifikasi
  const saveNotifPrefs = () => {
    const kas = document.getElementById('checkbox-notif-kas')?.checked ?? true;
    const event = document.getElementById('checkbox-notif-event')?.checked ?? true;
    try {
      localStorage.setItem('ormawa_notif_prefs', JSON.stringify({ kas, event }));
      showToast('Preferensi notifikasi disimpan!', 'success');
    } catch {}
  };

  document.getElementById('checkbox-notif-kas')?.addEventListener('change', saveNotifPrefs);
  document.getElementById('checkbox-notif-event')?.addEventListener('change', saveNotifPrefs);

  document.getElementById('btn-privacy-policy')?.addEventListener('click', () => {
    bottomSheet.open({
      title: 'Kebijakan Privasi Anggota',
      content: `
        <div class="flex flex-col gap-3 py-2 text-[13px] text-slate-600 leading-relaxed">
          <p>Seluruh data pribadi anggota dienkripsi dan hanya digunakan untuk keperluan internal organisasi, presensi acara, dan pencatatan iuran kas resmi.</p>
          <p>Organisasi tidak pernah membagikan nomor kontak, NIM, atau data pribadi anggota kepada pihak ketiga tanpa persetujuan.</p>
        </div>
      `
    });
  });

  document.getElementById('btn-help-center')?.addEventListener('click', () => {
    bottomSheet.open({
      title: 'Pusat Bantuan',
      content: `
        <div class="flex flex-col gap-3 py-2 text-[13px] text-slate-600 leading-relaxed">
          <p>Butuh bantuan seputar akun, iuran kas, atau kepanitiaan? Hubungi Administrator melalui WhatsApp Sekretariat Organisasi.</p>
          <a href="https://wa.me/6281234567890" target="_blank"
            class="w-full h-11 rounded-xl bg-emerald-600 text-white font-bold text-[13px] flex items-center justify-center gap-2 mt-2">
            <i data-lucide="message-circle"></i> Hubungi Admin di WhatsApp
          </a>
        </div>
      `
    });
  });
}
