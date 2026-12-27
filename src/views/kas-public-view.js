/**
 * Ormawa 2.0 - Transparansi Kas Publik
 * Rute: #/kas (alias: #/transparansi-kas)
 */
import { escapeHtml } from '../core/utils.js';
import { animateRollingNumber } from '../core/motion.js';

export function renderPublicKasView(org) {
  const meta = org?.meta || {};
  const orgName = meta.shortName || meta.name || 'Organisasi';
  const finance = org?.finance || {};
  const balance = Number(finance.balance || 0);

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)] pb-6" id="public-kas-root">
      
      <!-- HERO CARD -->
      <div class="bg-gradient-to-br from-primary to-primary-hover text-primary-contrast p-6 lg:p-8 shadow-md relative overflow-hidden">
        <div class="max-w-2xl lg:max-w-4xl mx-auto flex flex-col gap-4 relative z-10">
          <div class="flex items-center gap-2 text-white/80 text-xs font-bold uppercase tracking-wider">
            <i data-lucide="shield-check"></i>
            <span>Akuntabilitas & Integritas Publik</span>
          </div>

          <div>
            <div class="text-xs font-medium text-white/80">Saldo Kas Aktif Organisasi</div>
            <div id="public-kas-balance" data-target="${balance}" class="text-3xl sm:text-4xl font-black tracking-tight mt-1">
              Rp\u00a0${balance.toLocaleString('id-ID')}
            </div>
            <p class="text-xs text-white/90 mt-2 leading-relaxed">
              Dikelola secara transparan dan terdata digital oleh bendahara kepengurusan ${escapeHtml(orgName)}.
            </p>
          </div>
        </div>

        <div class="absolute -right-8 -bottom-10 text-white/10 text-9xl pointer-events-none select-none">
          <i data-lucide="wallet"></i>
        </div>
      </div>

      <!-- MAIN CONTENT -->
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-7 flex flex-col lg:grid lg:grid-cols-2 gap-4 lg:gap-5">
        
        <!-- CARD PRINSIP TRANSPARANSI -->
        <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
          <div class="flex items-center gap-3">
            <div class="size-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-lg shrink-0">
              <i data-lucide="check-circle-2"></i>
            </div>
            <div>
              <h2 class="text-xs sm:text-sm font-black text-slate-900">Sistem Pembukuan Terbuka</h2>
              <p class="text-[11px] text-slate-500">Transparansi pemasukan iuran anggota & pengeluaran program kerja</p>
            </div>
          </div>
          <p class="text-xs text-slate-600 leading-relaxed">
            Seluruh transaksi kas masuk dan keluar dicatat secara real-time ke dalam buku kas digital. Bagi anggota fungsionaris, rekapitulasi iuran wajib dan tanda terima dapat diakses langsung melalui portal anggota.
          </p>
        </div>

        <!-- QUICK ACCESS FOR MEMBERS -->
        <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-black text-slate-900">Menu Kas Anggota</span>
            <span class="text-[11px] font-bold text-primary">Portal Anggota</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a href="#/anggota/kas" class="p-3 rounded-xl border border-slate-200 hover:border-primary/50 hover:bg-slate-50 transition flex items-center gap-3 group">
              <div class="size-9 rounded-lg bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
                <i data-lucide="receipt"></i>
              </div>
              <div class="min-w-0">
                <div class="text-xs font-bold text-slate-900 group-hover:text-primary transition truncate">Status Iuran Pribadi</div>
                <div class="text-[10px] text-slate-500 truncate">Periksa tagihan & bukti lunas</div>
              </div>
            </a>

            <a href="#/kontak" class="p-3 rounded-xl border border-slate-200 hover:border-primary/50 hover:bg-slate-50 transition flex items-center gap-3 group">
              <div class="size-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <i data-lucide="message-square"></i>
              </div>
              <div class="min-w-0">
                <div class="text-xs font-bold text-slate-900 group-hover:text-primary transition truncate">Hubungi Bendahara</div>
                <div class="text-[10px] text-slate-500 truncate">Konfirmasi pembayaran tunai / bank</div>
              </div>
            </a>
          </div>
        </div>

      </div>
    </div>
  `;
}

export function attachPublicKasListeners() {
  const balEl = document.getElementById('public-kas-balance');
  if (balEl) {
    animateRollingNumber(balEl, Number(balEl.dataset.target || 0), { format: 'currency', startValue: 0 });
  }
}
