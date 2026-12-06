/**
 * Ormawa 2.0 - Admin Jadwal Tagihan Otomatis View (Dedicated Page)
 * Rute: #/admin/kas/tagihan/otomatis
 * Fitur: Mengatur Penjadwalan Tagihan Kas Rutin Berkala (Mingguan / Bulanan)
 */
import { escapeHtml, formatRibuan, parseRibuan } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { refreshIcons } from '../../core/icons.js';

export function renderAdminTagihanOtomatisView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-tagihan-otomatis-root">
      <div class="max-w-xl lg:max-w-3xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-4 pb-12 pt-2">

        <form id="form-auto-billing-schedule-page" class="flex flex-col gap-3.5">
          <input type="hidden" id="auto-sched-id" value="">

          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3.5">
            <div class="flex items-center gap-2 pb-2 border-b border-slate-100">
              <div class="size-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-sm font-bold shrink-0">
                <i data-lucide="history" class="w-4 h-4"></i>
              </div>
              <div>
                <h3 class="text-sm font-black text-slate-900">Jadwal Tagihan Otomatis</h3>
                <p class="text-[11px] text-slate-500">Sistem akan otomatis menerbitkan tagihan sesuai jadwal</p>
              </div>
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Nama Tagihan *</label>
              <input type="text" id="auto-sched-title" required placeholder="Contoh: Uang Kas Rutin / Kas Mingguan"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Nominal (Rp) *</label>
                <input type="text" inputmode="numeric" data-format-ribuan id="auto-sched-amount" required placeholder="10.000"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-black text-slate-900 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
              <div>
                <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Jatuh Tempo (Hari)</label>
                <input type="number" id="auto-sched-due-offset" required min="1" max="60" value="7"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- PILIHAN INTERVAL MINGGUAN ATAU BULANAN -->
            <div class="bg-slate-50 rounded-xl p-3.5 border border-slate-200 flex flex-col gap-3">
              <span class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Rentang Waktu Penagihan Rutin *</span>
              
              <div class="grid grid-cols-2 gap-2">
                <label class="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-white cursor-pointer has-checked:border-primary has-checked:bg-primary/5 transition">
                  <input type="radio" name="auto_freq_unit_page" value="minggu" class="text-primary focus:ring-0">
                  <span class="text-xs font-bold text-slate-800">Mingguan</span>
                </label>
                <label class="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-white cursor-pointer has-checked:border-primary has-checked:bg-primary/5 transition">
                  <input type="radio" name="auto_freq_unit_page" value="bulan" checked class="text-primary focus:ring-0">
                  <span class="text-xs font-bold text-slate-800">Bulanan</span>
                </label>
              </div>

              <!-- CONFIG MINGGUAN -->
              <div id="wrap-freq-mingguan-page" class="hidden grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Setiap Berapa Minggu?</label>
                  <select id="auto-sched-interval-minggu" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    <option value="1">1 Minggu Sekali (Rutin)</option>
                    <option value="2">2 Minggu Sekali (Dua Mingguan)</option>
                    <option value="3">3 Minggu Sekali</option>
                    <option value="4">4 Minggu Sekali</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Pada Hari Apa?</label>
                  <select id="auto-sched-day-of-week" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    <option value="1">Setiap Senin</option>
                    <option value="2">Setiap Selasa</option>
                    <option value="3">Setiap Rabu</option>
                    <option value="4">Setiap Kamis</option>
                    <option value="5">Setiap Jumat</option>
                    <option value="6">Setiap Sabtu</option>
                    <option value="7">Setiap Minggu</option>
                  </select>
                </div>
              </div>

              <!-- CONFIG BULANAN -->
              <div id="wrap-freq-bulanan-page" class="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Setiap Berapa Bulan?</label>
                  <select id="auto-sched-interval-bulan" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    <option value="1">1 Bulan Sekali (Bulanan)</option>
                    <option value="2">2 Bulan Sekali</option>
                    <option value="3">3 Bulan Sekali (Triwulan)</option>
                    <option value="6">6 Bulan Sekali (Semester)</option>
                    <option value="12">12 Bulan Sekali (Tahunan)</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] font-bold text-slate-600 block mb-1">Pada Tanggal Berapa?</label>
                  <select id="auto-sched-day-of-month" class="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-bold bg-white">
                    ${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}">Tanggal ${i + 1}</option>`).join('')}
                  </select>
                  <p class="text-[10px] text-slate-400 mt-1">Maks. tanggal 28 agar konsisten setiap bulan.</p>
                </div>
              </div>
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">Catatan / Rincian Tagihan (Opsional)</label>
              <textarea id="auto-sched-notes" rows="2" placeholder="Contoh: Digunakan untuk kas operasional sekretariat & konsumsi rapat mingguan..."
                class="w-full p-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition"></textarea>
            </div>

            <!-- TOGGLE AKTIFKAN JADWAL -->
            <div class="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <span class="text-xs font-bold text-slate-900 block">Status Penagihan Otomatis</span>
                <span class="text-[10px] text-slate-500">Aktifkan agar sistem menerbitkan tagihan sesuai jadwal</span>
              </div>
              <label class="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" id="auto-sched-active" checked class="sr-only peer">
                <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>

          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="flex flex-col sm:flex-row gap-2.5 mt-1">
            <a href="#/admin/kas-tagihan"
              class="h-11 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition active:scale-95">
              <span>Batal</span>
            </a>
            <button type="button" id="btn-trigger-auto-now-page"
              class="h-11 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95">
              <i data-lucide="play-circle" class="w-4 h-4 text-amber-600"></i>
              <span>Terbitkan Sekarang</span>
            </button>
            <button type="submit" id="btn-save-auto-sched-page"
              class="flex-1 h-11 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition active:scale-95">
              <i data-lucide="save" class="w-4 h-4"></i>
              <span>Simpan Jadwal</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export async function attachAdminTagihanOtomatisListeners() {
  refreshIcons(document.getElementById('admin-tagihan-otomatis-root'));

  // Load existing schedule
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-billing-schedules');
    const schedules = res?.schedules || [];
    if (schedules.length > 0) {
      const s = schedules[0];
      const idEl = document.getElementById('auto-sched-id');
      const titleEl = document.getElementById('auto-sched-title');
      const amountEl = document.getElementById('auto-sched-amount');
      const notesEl = document.getElementById('auto-sched-notes');
      const dueEl = document.getElementById('auto-sched-due-offset');
      const activeEl = document.getElementById('auto-sched-active');

      if (idEl) idEl.value = s.id || '';
      if (titleEl) titleEl.value = s.title || '';
      if (amountEl) amountEl.value = s.amount ? formatRibuan(s.amount) : '';
      if (notesEl) notesEl.value = s.notes || '';
      if (dueEl) dueEl.value = s.due_days_offset || 7;
      if (activeEl) activeEl.checked = Boolean(Number(s.is_active));

      const isMinggu = (s.frequency_unit || 'bulan') === 'minggu';
      const rMinggu = document.querySelector('input[name="auto_freq_unit_page"][value="minggu"]');
      const rBulan = document.querySelector('input[name="auto_freq_unit_page"][value="bulan"]');
      if (isMinggu && rMinggu) rMinggu.checked = true;
      if (!isMinggu && rBulan) rBulan.checked = true;

      document.getElementById('wrap-freq-mingguan-page')?.classList.toggle('hidden', !isMinggu);
      document.getElementById('wrap-freq-bulanan-page')?.classList.toggle('hidden', isMinggu);

      if (isMinggu) {
        const intEl = document.getElementById('auto-sched-interval-minggu');
        const dayEl = document.getElementById('auto-sched-day-of-week');
        if (intEl) intEl.value = s.frequency_interval || 1;
        if (dayEl) dayEl.value = s.day_of_week || 1;
      } else {
        const intEl = document.getElementById('auto-sched-interval-bulan');
        const domEl = document.getElementById('auto-sched-day-of-month');
        if (intEl) intEl.value = s.frequency_interval || 1;
        if (domEl) domEl.value = s.day_of_month || 1;
      }
    }
  } catch (err) {
    console.error('Failed to load auto billing schedule:', err);
    showToast('Gagal memuat jadwal tagihan otomatis', 'error');
  }

  // Radio unit change (minggu vs bulan)
  document.querySelectorAll('input[name="auto_freq_unit_page"]').forEach(r => {
    r.addEventListener('change', (e) => {
      const isMinggu = e.target.value === 'minggu';
      document.getElementById('wrap-freq-mingguan-page')?.classList.toggle('hidden', !isMinggu);
      document.getElementById('wrap-freq-bulanan-page')?.classList.toggle('hidden', isMinggu);
    });
  });

  // Manual Trigger Auto Billing Now
  document.getElementById('btn-trigger-auto-now-page')?.addEventListener('click', async () => {
    if (!(await showConfirmModal({
      title: 'Terbitkan Tagihan Sekarang',
      message: 'Terbitkan tagihan kas rutin untuk seluruh anggota aktif hari ini juga?',
      confirmText: 'Ya, Terbitkan',
      variant: 'primary'
    }))) return;

    const trigBtn = document.getElementById('btn-trigger-auto-now-page');
    if (trigBtn) trigBtn.disabled = true;
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-billing-schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sub_action: 'trigger_now' })
      });
      if (res?.success) {
        showToast(res.message || 'Tagihan berhasil diterbitkan!', 'success');
        router.navigate('/admin/kas-tagihan');
      } else {
        showToast(res?.message || 'Gagal menerbitkan tagihan otomatis', 'error');
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (trigBtn) trigBtn.disabled = false;
    }
  });

  // Submit form
  document.getElementById('form-auto-billing-schedule-page')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-save-auto-sched-page');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Menyimpan...`;
    }

    const unit = document.querySelector('input[name="auto_freq_unit_page"]:checked')?.value || 'bulan';
    const interval = unit === 'minggu'
      ? Number(document.getElementById('auto-sched-interval-minggu')?.value || 1)
      : Number(document.getElementById('auto-sched-interval-bulan')?.value || 1);

    const payload = {
      id: document.getElementById('auto-sched-id')?.value || '',
      title: document.getElementById('auto-sched-title')?.value.trim(),
      amount: parseRibuan(document.getElementById('auto-sched-amount')?.value || 0),
      notes: document.getElementById('auto-sched-notes')?.value.trim(),
      frequency_unit: unit,
      frequency_interval: interval,
      day_of_week: Number(document.getElementById('auto-sched-day-of-week')?.value || 1),
      day_of_month: Number(document.getElementById('auto-sched-day-of-month')?.value || 1),
      due_days_offset: Number(document.getElementById('auto-sched-due-offset')?.value || 7),
      is_active: document.getElementById('auto-sched-active')?.checked ? 1 : 0
    };

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-billing-schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res?.success) {
        showToast(res.message || 'Jadwal otomatis tersimpan!', 'success');
        router.navigate('/admin/kas-tagihan');
      } else {
        showToast(res?.message || 'Gagal menyimpan jadwal', 'error');
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = `<i data-lucide="save" class="w-4 h-4"></i> Simpan Jadwal`;
          refreshIcons(btn);
        }
      }
    } catch {
      showToast('Terjadi kesalahan jaringan', 'error');
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i data-lucide="save" class="w-4 h-4"></i> Simpan Jadwal`;
        refreshIcons(btn);
      }
    }
  });
}
