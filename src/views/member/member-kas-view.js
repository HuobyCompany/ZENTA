/**
 * Ormawa 2.0 - Member Kas & Tagihan View (#/anggota/kas)
 * Mengambil data tagihan dinamis (Iuran Kas, Denda, Pembelian Wajib, dll) langsung dari database
 */
import { auth } from '../../core/auth-store.js';
import { escapeHtml, copyText, waPhoneNumber, secureFileUrl } from '../../core/utils.js';
import { bottomSheet } from '../../components/bottom-sheet.js';
import { showToast } from '../../components/toast.js';

let _cachedBillingData = null;

export function renderMemberKasView(org) {
  const member = auth.getMember();
  if (!member) return '';

  return `
    <div class="flex flex-col w-full min-w-0 px-5 lg:px-7 pt-4 lg:pt-6 pb-6 gap-5 lg:max-w-5xl lg:mx-auto" id="member-kas-root">
      
      <!-- Container Loading / Konten Kas -->
      <div id="member-kas-content" class="flex flex-col gap-5">
        <div class="p-8 text-center text-slate-400 bg-white rounded-2xl border border-[#E6E9F2]">
          <i data-lucide="loader-2" class="animate-spin text-2xl"></i>
          <p class="text-xs mt-2">Memuat tagihan organisasi...</p>
        </div>
      </div>

    </div>
  `;
}

async function loadBillingData() {
  const container = document.getElementById('member-kas-content');
  if (!container) return;

  try {
    const res = await auth.fetchApi('api/index.php?action=member-billing');
    if (!res.success) {
      container.innerHTML = `
        <div class="p-6 bg-white rounded-2xl border border-rose-200 text-center text-rose-600 text-sm">
          Gagal memuat data tagihan: ${escapeHtml(res.message || 'Terjadi kesalahan')}
        </div>
      `;
      return;
    }

    _cachedBillingData = res;
    const { dues: duesList, paidTotal, unpaidTotal, unpaidCount, treasury } = res;
    const paymentMode = treasury?.payment_mode || (Number(treasury?.payment_gateway_enabled) === 1 ? 'gateway' : 'wa_manual');
    const isGateway = paymentMode === 'gateway';

    // Status label helper
    const getStatusBadge = (status) => {
      if (status === 'lunas') {
        return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
          <i data-lucide="check-circle-2"></i> Lunas
        </span>`;
      }
      if (status === 'menunggu_konfirmasi') {
        return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
          <i data-lucide="hourglass" class="animate-pulse"></i> Menunggu Verifikasi
        </span>`;
      }
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
        <i data-lucide="alert-circle"></i> Belum Bayar
      </span>`;
    };

    container.innerHTML = `
      <!-- KARTU RINGKASAN SALDO & STATUS -->
      <div class="grid grid-cols-2 gap-3">
        <div class="bg-white rounded-[20px] p-4 border border-[#E6E9F2] shadow-xs flex flex-col justify-between">
          <span class="text-[12px] font-bold text-slate-400 uppercase tracking-wider">Tanggungan Aktif</span>
          <div class="text-[17px] font-black ${unpaidTotal > 0 ? 'text-amber-600' : 'text-slate-800'} mt-1">
            Rp\u00a0${unpaidTotal.toLocaleString('id-ID')}
          </div>
          <span class="text-[12px] text-slate-400 mt-1">${unpaidCount} tagihan belum lunas</span>
        </div>

        <div class="bg-white rounded-[20px] p-4 border border-[#E6E9F2] shadow-xs flex flex-col justify-between">
          <span class="text-[12px] font-bold text-slate-400 uppercase tracking-wider">Sudah Terbayar</span>
          <div class="text-[17px] font-black text-emerald-600 mt-1">
            Rp\u00a0${paidTotal.toLocaleString('id-ID')}
          </div>
          <span class="text-[12px] text-slate-400 mt-1">Lunas terverifikasi</span>
        </div>
      </div>

      <!-- BANNER INFORMASI METODE PEMBAYARAN -->
      <div class="rounded-2xl p-3.5 border ${
        isGateway ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 
        (paymentMode === 'wa_business' ? 'bg-indigo-50 border-indigo-200 text-indigo-900' : 'bg-blue-50 border-blue-200 text-blue-900')
      } flex items-start gap-3">
        <div class="size-8 rounded-xl ${
          isGateway ? 'bg-emerald-500 text-white' : 
          (paymentMode === 'wa_business' ? 'bg-indigo-600 text-white' : 'bg-blue-600 text-white')
        } flex items-center justify-center shrink-0 mt-0.5">
          <i class="bi ${isGateway ? 'bi-lightning-charge-fill' : (paymentMode === 'wa_business' ? 'bi-robot' : 'bi-whatsapp')} text-sm"></i>
        </div>
        <div class="text-xs leading-relaxed">
          <span class="font-black uppercase tracking-wider block mb-0.5">
            ${isGateway ? 'Pembayaran Otomatis Gateway' : (paymentMode === 'wa_business' ? 'WhatsApp Business Otomatis' : 'Pembayaran Transfer Manual & WhatsApp')}
          </span>
          ${isGateway 
            ? 'Pembayaran instan via Virtual Account atau QRIS langsung terkonfirmasi seketika oleh payment gateway.'
            : (paymentMode === 'wa_business'
              ? 'Konfirmasi pembayaran didukung notifikasi otomatis WhatsApp Business resmi organisasi.'
              : 'Transfer ke rekening resmi organisasi, lalu kirim foto bukti transfer langsung ke chat WhatsApp bendahara di bawah.')}
        </div>
      </div>

      <!-- DAFTAR TAGIHAN -->
      <div class="flex flex-col gap-3">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-[13px] font-bold text-slate-400 uppercase tracking-wider">Daftar Tagihan & Iuran</h2>
          <span class="text-xs font-semibold text-slate-500">${duesList.length} total tagihan</span>
        </div>

        ${duesList.length === 0 ? `
          <div class="bg-white rounded-[22px] border border-[#E6E9F2] p-8 text-center flex flex-col items-center gap-2">
            <div class="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <i data-lucide="shield-check" class="w-6 h-6"></i>
            </div>
            <h3 class="text-[15px] font-bold text-slate-800">Tidak Ada Tagihan</h3>
            <p class="text-[12px] text-slate-500">Anda belum memiliki tagihan iuran kas atau denda aktif saat ini.</p>
          </div>
        ` : ''}

        ${duesList.map(item => {
          const isLunas = item.status === 'lunas';
          const isPending = item.status === 'menunggu_konfirmasi';
          const cat = item.category || 'Tagihan';
          const isDenda = cat.toLowerCase().includes('denda') || cat.toLowerCase().includes('sanksi');
          const isWajib = cat.toLowerCase().includes('wajib') || cat.toLowerCase().includes('pdh');

          return `
            <div class="bg-white rounded-[20px] border border-[#E6E9F2] p-4 shadow-xs flex flex-col gap-3 transition hover:border-slate-300">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5 flex-wrap mb-1.5">
                    ${getStatusBadge(item.status)}
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold
                      ${isDenda ? 'bg-rose-100 text-rose-700' : (isWajib ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-700')}">
                      ${escapeHtml(cat)}
                    </span>
                  </div>
                  <h3 class="text-[14px] font-bold text-slate-900 leading-snug">${escapeHtml(item.title)}</h3>
                  
                  ${item.notes ? `
                    <div class="mt-1.5 p-2 rounded-xl bg-amber-50/70 border border-amber-200/60 text-[11px] text-amber-900 leading-relaxed flex items-start gap-1.5">
                      <i data-lucide="info" class="text-amber-600 mt-0.5 shrink-0"></i>
                      <div><strong class="font-semibold">Catatan / Rincian:</strong> ${escapeHtml(item.notes)}</div>
                    </div>
                  ` : ''}

                  <p class="text-[11px] text-slate-400 mt-1.5 flex items-center gap-1">
                    <i data-lucide="calendar"></i> Jatuh tempo: ${escapeHtml(item.dueDate || '-')}
                  </p>
                </div>

                <div class="text-right shrink-0">
                  <span class="text-[11px] text-slate-400 uppercase font-bold block">Nominal</span>
                  <div class="text-[15px] font-black ${isLunas ? 'text-slate-800' : 'text-primary'}">
                    Rp\u00a0${Number(item.amount).toLocaleString('id-ID')}
                  </div>
                </div>
              </div>

              <!-- ACTIONS -->
              <div class="flex items-center justify-between pt-2.5 border-t border-[#E6E9F2]">
                <span class="text-[11px] text-slate-400 font-mono">#TAG-${item.dbId}</span>

                ${isLunas ? `
                  <button type="button" class="btn-view-receipt px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[12px] font-bold transition active:scale-95 flex items-center gap-1.5"
                    data-id="${item.dbId}"
                    data-title="${escapeHtml(item.title)}"
                    data-amount="${item.amount}"
                    data-category="${escapeHtml(cat)}"
                    data-date="${item.paidAt || '-'}"
                    data-no="${item.receiptNo || 'KAS-LUNAS'}"
                    data-notes="${escapeHtml(item.notes || '')}"
                    data-proof="${item.proofPath || ''}">
                    <i data-lucide="receipt" class="text-primary"></i> <span>Kwitansi Resmi</span>
                  </button>
                ` : (isPending ? `
                  <div class="flex items-center gap-2">
                    <span class="text-[11px] text-amber-600 font-semibold italic flex items-center gap-1">
                      <i data-lucide="history"></i> Bukti sedang ditinjau
                    </span>
                    <button type="button" class="btn-pay-dues px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-[12px] font-bold transition active:scale-95 flex items-center gap-1"
                      data-id="${item.dbId}" data-title="${escapeHtml(item.title)}" data-amount="${item.amount}" data-category="${escapeHtml(cat)}" data-pending="true"
                      data-proof="${escapeHtml(item.proofPath || '')}" data-paid-at="${escapeHtml(item.paidAt || '-')}"
                      data-notes="${escapeHtml(item.paymentNotes || '')}" data-method="${escapeHtml(item.paymentMethod || 'Transfer Bank / QRIS')}">
                      <i data-lucide="eye"></i> Detail
                    </button>
                  </div>
                ` : `
                  <button type="button" class="btn-pay-dues px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-primary-contrast text-[12px] font-bold transition active:scale-95 shadow-xs flex items-center gap-1.5"
                    data-id="${item.dbId}" data-title="${escapeHtml(item.title)}" data-amount="${item.amount}" data-category="${escapeHtml(cat)}" data-pending="false">
                    <i class="bi ${isGateway ? 'bi-lightning-charge-fill' : 'bi-credit-card-2-front'}"></i>
                    <span>${isGateway ? 'Bayar Sekarang' : 'Bayar / Konfirmasi'}</span>
                  </button>
                `)}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    bindActionButtons();
  } catch (err) {
    console.error('Error loadBillingData:', err);
    container.innerHTML = `
      <div class="p-6 bg-white rounded-2xl border border-rose-200 text-center text-rose-600 text-sm">
        Gagal memuat data tagihan. Periksa koneksi ke server.
      </div>
    `;
  }
}

function bindActionButtons() {
  const member = auth.getMember();
  const treasury = _cachedBillingData?.treasury || {};
  const paymentMode = treasury?.payment_mode || (Number(treasury?.payment_gateway_enabled) === 1 ? 'gateway' : 'wa_manual');
  const isGateway = paymentMode === 'gateway';
  const isWaBiz = paymentMode === 'wa_business';

  // 1. TOMBOL BAYAR / KONFIRMASI PEMBAYARAN
  document.querySelectorAll('.btn-pay-dues').forEach(btn => {
    btn.addEventListener('click', () => {
      const dbId = btn.dataset.id;
      const title = btn.dataset.title;
      const amount = Number(btn.dataset.amount);
      const category = btn.dataset.category || 'Tagihan';
      const isPending = btn.dataset.pending === 'true';

      if (isPending) {
        const proofUrl = secureFileUrl(btn.dataset.proof || '');
        const paidAt = btn.dataset.paidAt || '-';
        const paymentNotes = btn.dataset.notes || '';
        const paymentMethod = btn.dataset.method || 'Transfer Bank / QRIS';
        const waNum = waPhoneNumber(treasury.whatsapp_admin || '6281234567890');
        const memberName = member?.name || member?.full_name || 'Anggota';
        const memberNim = member?.nim || '';
        const waText = `Halo Pengurus Ormawa,\nSaya ${memberName} (${memberNim}) ingin menindaklanjuti konfirmasi pembayaran tagihan #${dbId} (${title}) sebesar Rp ${amount.toLocaleString('id-ID')}.`;
        const waLink = `https://wa.me/${waNum}?text=${encodeURIComponent(waText)}`;

        bottomSheet.open({
          title: 'Detail Pembayaran',
          content: `
            <div class="flex flex-col gap-4 py-2 text-slate-800">
              <div class="p-3.5 bg-amber-50/70 rounded-2xl border border-amber-200 flex items-center gap-3">
                <div class="size-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <i data-lucide="hourglass" class="w-4 h-4"></i>
                </div>
                <div class="text-xs leading-snug">
                  <span class="font-bold text-amber-900 block">Menunggu Verifikasi Bendahara</span>
                  <span class="text-amber-700">Bukti pembayaran Anda sudah diterima dan sedang ditinjau.</span>
                </div>
              </div>

              <div class="p-3.5 bg-slate-50 rounded-2xl border border-[#E6E9F2] flex flex-col gap-2 text-xs">
                <div class="flex justify-between items-start gap-2 pb-2 border-b border-slate-200/70">
                  <div>
                    <span class="text-[11px] font-bold text-primary uppercase tracking-wider">${escapeHtml(category)}</span>
                    <h3 class="text-sm font-bold text-slate-900 mt-0.5">${escapeHtml(title)}</h3>
                  </div>
                  <div class="text-right shrink-0">
                    <span class="text-[10px] text-slate-400 font-bold uppercase">Nominal</span>
                    <div class="text-base font-black text-slate-900">Rp\u00a0${amount.toLocaleString('id-ID')}</div>
                  </div>
                </div>
                <div class="flex justify-between"><span class="text-slate-500">ID Tagihan</span><span class="font-mono font-semibold text-slate-700">#TAG-${escapeHtml(dbId)}</span></div>
                <div class="flex justify-between"><span class="text-slate-500">Metode</span><span class="font-semibold text-slate-700">${escapeHtml(paymentMethod)}</span></div>
                <div class="flex justify-between"><span class="text-slate-500">Waktu Kirim</span><span class="font-semibold text-slate-700">${escapeHtml(paidAt)}</span></div>
                ${paymentNotes ? `<div class="flex justify-between gap-3"><span class="text-slate-500 shrink-0">Catatan</span><span class="font-semibold text-slate-700 text-right">${escapeHtml(paymentNotes)}</span></div>` : ''}
              </div>

              <div class="p-3.5 bg-white rounded-2xl border border-[#E6E9F2] flex flex-col gap-2">
                <span class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Bukti Pembayaran Terunggah</span>
                ${proofUrl ? `
                  <a href="${escapeHtml(proofUrl)}" target="_blank" rel="noopener noreferrer" class="block rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                    <img src="${escapeHtml(proofUrl)}" alt="Bukti Pembayaran" class="w-full max-h-72 object-contain mx-auto">
                  </a>
                  <span class="text-[11px] text-slate-400 text-center">Ketuk gambar untuk memperbesar</span>
                ` : `
                  <div class="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    File bukti pembayaran tidak tersedia.
                  </div>
                `}
              </div>

              <a href="${waLink}" target="_blank" rel="noopener noreferrer"
                class="w-full h-11 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition border border-emerald-200">
                <i data-lucide="message-circle" class="text-emerald-600 text-base"></i>
                <span>Hubungi Bendahara via WhatsApp</span>
              </a>
            </div>
          `
        });
        return;
      }

      if (isGateway) {
        // MODE 1: PAYMENT GATEWAY
        bottomSheet.open({
          title: 'Pembayaran Online Otomatis',
          content: `
            <div class="flex flex-col gap-4 py-2 text-slate-800">
              <div class="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span class="text-[11px] font-bold text-primary uppercase tracking-wider">${escapeHtml(category)}</span>
                <h3 class="text-base font-extrabold text-slate-900 mt-0.5">${escapeHtml(title)}</h3>
                <p class="text-xl font-black text-primary mt-1">Rp\u00a0${amount.toLocaleString('id-ID')}</p>
              </div>

              <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex flex-col gap-1.5 leading-relaxed">
                <span class="font-bold flex items-center gap-1.5 text-emerald-800">
                  <i data-lucide="shield-check" class="text-base"></i> Gateway Terhubung (${escapeHtml(treasury.payment_gateway_provider || 'Midtrans')})
                </span>
                <p>Pembayaran akan langsung diverifikasi otomatis oleh sistem secara realtime tanpa menunggu validasi manual bendahara.</p>
              </div>

              <button type="button" id="btn-pay-gateway-action"
                class="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-primary-contrast font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
                <i data-lucide="zap" class="text-base"></i>
                <span>Bayar Sekarang (Simulasi Lunas)</span>
              </button>
            </div>
          `
        });

        setTimeout(() => {
          document.getElementById('btn-pay-gateway-action')?.addEventListener('click', async () => {
            bottomSheet.close();
            showToast('Menghubungkan ke gateway pembayaran...');
            try {
              const res = await auth.fetchApi('api/index.php?action=payment-gateway-mock-pay', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'bill', id: Number(dbId), amount })
              });
              if (res?.success) {
                showToast('✅ Pembayaran LUNAS otomatis! Kwitansi 20 digit telah diterbitkan.', 'success', 4000);
                await loadBillingData();
              } else {
                showToast(res?.message || 'Gagal memproses pembayaran');
              }
            } catch (e) {
              showToast('Terjadi kesalahan jaringan');
            }
          });
        }, 50);

      } else {
        // MODE 2 & 3: TRANSFER MANUAL DENGAN UPLOAD BUKTI STRUK ATAU KONFIRMASI WHATSAPP
        const waNum = waPhoneNumber(treasury.whatsapp_admin || '6281234567890');
        const memberName = member?.name || member?.full_name || 'Anggota';
        const memberNim = member?.nim || '';

        const waText = `Halo Pengurus Ormawa,\n` +
          `Saya ingin mengonfirmasi pembayaran tagihan:\n` +
          `- ID Tagihan: #${dbId}\n` +
          `- Jenis: ${category}\n` +
          `- Rincian: ${title}\n` +
          `- Anggota: ${memberName} (${memberNim})\n` +
          `- Total: Rp ${amount.toLocaleString('id-ID')}\n\n` +
          `Berikut saya lampirkan foto bukti transfer. Mohon dicek dan divalidasi. Terima kasih!`;

        const waLink = `https://wa.me/${waNum}?text=${encodeURIComponent(waText)}`;

        bottomSheet.open({
          title: isPending ? 'Status Pembayaran' : 'Bayar & Konfirmasi',
          content: `
            <div class="flex flex-col gap-4 py-2 text-slate-800">
              <div class="p-3.5 bg-slate-50 rounded-2xl border border-[#E6E9F2]">
                <div class="flex justify-between items-start">
                  <div>
                    <span class="text-[11px] font-bold text-primary uppercase tracking-wider">${escapeHtml(category)}</span>
                    <h3 class="text-sm font-bold text-slate-900 mt-0.5">${escapeHtml(title)}</h3>
                  </div>
                  <div class="text-right">
                    <span class="text-[10px] text-slate-400 font-bold uppercase">Total Tagihan</span>
                    <div class="text-base font-black text-slate-900">Rp\u00a0${amount.toLocaleString('id-ID')}</div>
                  </div>
                </div>
              </div>

              ${treasury.bank_info ? `
                <div class="p-3.5 rounded-2xl bg-slate-50 border border-[#E6E9F2] text-xs">
                  <div class="flex items-center justify-between mb-1.5">
                    <span class="font-bold text-slate-700 flex items-center gap-1.5">
                      <i data-lucide="landmark" class="text-primary"></i> Rekening Resmi Organisasi
                    </span>
                    <button type="button" class="btn-copy-bank text-primary hover:underline text-[11px] font-bold">Salin</button>
                  </div>
                  <div id="bank-info-text" class="font-mono text-slate-800 font-semibold leading-relaxed whitespace-pre-line bg-white p-2.5 rounded-xl border border-slate-200">
                    ${escapeHtml(treasury.bank_info)}
                  </div>
                </div>
              ` : ''}

              ${isWaBiz ? `
              <!-- FORM UNGGAH BUKTI TRANSFER (khusus mode WA Business) -->
              <div class="p-4 rounded-2xl bg-white border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
                <span class="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                  <i data-lucide="upload-cloud" class="text-primary"></i> ${isPending ? 'Kirim Ulang Bukti Transfer' : 'Unggah Bukti Struk Transfer'}
                </span>
                
                <div>
                  <label class="block text-[11px] font-bold text-slate-500 mb-1">Foto Struk / Screenshot Bukti Transfer *</label>
                  <input type="file" id="input-member-proof-file" accept="image/*"
                    class="w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer border border-slate-200 rounded-xl p-1 bg-slate-50" />
                </div>

                <div>
                  <label class="block text-[11px] font-bold text-slate-500 mb-1">Catatan Tambahan (Opsional)</label>
                  <input type="text" id="input-member-payment-notes" placeholder="Contoh: Transfer via BCA a.n. Budi"
                    class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-primary focus:outline-hidden" />
                </div>

                <button type="button" id="btn-submit-member-proof"
                  class="w-full h-11 rounded-xl bg-primary hover:bg-primary-hover text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition shadow-xs">
                  <i data-lucide="send"></i>
                  <span>Kirim Konfirmasi Pembayaran</span>
                </button>
              </div>
              ` : `
              <!-- ALOH WA BIASA: bukti bayar dikirim langsung ke chat pengurus -->
              <div class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col gap-2">
                <span class="font-bold text-xs text-emerald-900 flex items-center gap-1.5">
                  <i data-lucide="message-circle" class="text-emerald-600"></i> Konfirmasi via WhatsApp
                </span>
                <p class="text-[11px] text-emerald-800 leading-relaxed">
                  Setelah transfer, tekan tombol WhatsApp di bawah lalu <strong>lampirkan foto bukti transfer</strong> di chat tersebut. Tidak perlu mengunggah apa pun di aplikasi ini.
                </p>
              </div>
              `}

              <!-- PILIHAN CHAT BENDOHARA WA -->
              <div class="pt-1">
                <a href="${waLink}" target="_blank" rel="noopener noreferrer"
                  class="w-full h-11 rounded-xl ${isWaBiz ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'} font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
                  <i data-lucide="message-circle" class="text-base"></i>
                  <span>${isPending ? 'Tanya Status ke Bendahara' : 'Kirim Bukti Bayar via WhatsApp'}</span>
                </a>
              </div>
            </div>
          `
        });

        setTimeout(() => {
          // Copy bank info
          document.querySelector('.btn-copy-bank')?.addEventListener('click', () => {
            const text = document.getElementById('bank-info-text')?.innerText || '';
            copyText(text);
            showToast('Informasi rekening berhasil disalin!');
          });

          // Submit proof file
          document.getElementById('btn-submit-member-proof')?.addEventListener('click', async () => {
            const fileInput = document.getElementById('input-member-proof-file');
            const notesInput = document.getElementById('input-member-payment-notes');

            if (!fileInput?.files || fileInput.files.length === 0) {
              showToast('Harap pilih foto struk / bukti transfer terlebih dahulu!', 'warning');
              return;
            }

            const formData = new FormData();
            formData.append('billing_item_id', dbId);
            formData.append('amount_paid', amount);
            formData.append('notes', notesInput?.value?.trim() || '');
            formData.append('proof_file', fileInput.files[0]);

            const submitBtn = document.getElementById('btn-submit-member-proof');
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i data-lucide="loader-2" class="animate-spin"></i> Mengunggah bukti...`;

            try {
              const res = await auth.fetchApi('api/index.php?action=member-submit-billing-payment', {
                method: 'POST',
                body: formData
              });

              if (res?.success) {
                bottomSheet.close();
                showToast('✅ Bukti pembayaran berhasil dikirim! Menunggu verifikasi pengurus.', 'success', 4000);
                await loadBillingData();
              } else {
                showToast(res?.message || 'Gagal mengirim bukti pembayaran', 'error');
                submitBtn.disabled = false;
                submitBtn.innerHTML = `<i data-lucide="send"></i> Kirim Konfirmasi Pembayaran`;
              }
            } catch (err) {
              showToast('Terjadi kesalahan koneksi server');
              submitBtn.disabled = false;
              submitBtn.innerHTML = `<i data-lucide="send"></i> Kirim Konfirmasi Pembayaran`;
            }
          });
        }, 50);
      }
    });
  });

  // 2. TANDA TERIMA RESMI (KWITANSI 20 DIGIT)
  document.querySelectorAll('.btn-view-receipt').forEach(btn => {
    btn.addEventListener('click', () => {
      const dbId = btn.dataset.id;
      const title = btn.dataset.title;
      const amount = Number(btn.dataset.amount);
      const category = btn.dataset.category || 'Tagihan';
      const date = btn.dataset.date;
      const no = btn.dataset.no || '20000000000000000000';
      const notes = btn.dataset.notes;
      const proof = btn.dataset.proof;
      const orgName = auth.getOrg()?.name || 'Organisasi Mahasiswa';
      const memberName = member?.name || member?.full_name || 'Anggota';
      const memberNim = member?.nim || '-';

      bottomSheet.open({
        title: 'Kwitansi Resmi Digital',
        content: `
          <div class="flex flex-col gap-4 py-2 text-slate-800" id="receipt-printable-area">
            
            <!-- HEADER KWITANSI -->
            <div class="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-md relative overflow-hidden">
              <div class="flex items-start justify-between relative z-10">
                <div>
                  <span class="text-[10px] uppercase tracking-widest text-emerald-400 font-bold block mb-0.5">Tanda Terima Pembayaran Sah</span>
                  <h2 class="text-base font-black tracking-tight">${escapeHtml(orgName)}</h2>
                  <p class="text-[11px] text-slate-300">Sistem Keuangan & Kas Ormawa</p>
                </div>
                <div class="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xl shrink-0 border border-emerald-400/30">
                  <i data-lucide="shield-check"></i>
                </div>
              </div>

              <div class="mt-4 pt-3 border-t border-slate-700/80 flex items-center justify-between text-xs relative z-10">
                <div>
                  <span class="text-[10px] text-slate-400 block">Nomor Kwitansi (20 Digit)</span>
                  <span class="font-mono font-bold tracking-wider text-emerald-300 text-[13px]">${escapeHtml(no)}</span>
                </div>
                <div class="text-right">
                  <span class="text-[10px] text-slate-400 block">Status Transaksi</span>
                  <span class="font-bold text-emerald-400 uppercase tracking-wider text-[11px]">Lunas</span>
                </div>
              </div>
            </div>

            <!-- RINCIAN KWITANSI -->
            <div class="bg-slate-50 rounded-2xl p-4 border border-[#E6E9F2] text-xs flex flex-col gap-2.5">
              <div class="flex justify-between items-center py-1 border-b border-slate-200">
                <span class="text-slate-500">Nama Pembayar:</span>
                <span class="font-bold text-slate-800">${escapeHtml(memberName)} (${escapeHtml(memberNim)})</span>
              </div>
              <div class="flex justify-between items-center py-1 border-b border-slate-200">
                <span class="text-slate-500">Peruntukan:</span>
                <span class="font-bold text-slate-800">${escapeHtml(title)}</span>
              </div>
              <div class="flex justify-between items-center py-1 border-b border-slate-200">
                <span class="text-slate-500">Kategori Tagihan:</span>
                <span class="font-bold text-slate-800">${escapeHtml(category)}</span>
              </div>
              ${notes ? `
                <div class="flex justify-between items-start py-1 border-b border-slate-200">
                  <span class="text-slate-500 shrink-0">Catatan / Alasan:</span>
                  <span class="font-semibold text-amber-800 text-right pl-3">${escapeHtml(notes)}</span>
                </div>
              ` : ''}
              <div class="flex justify-between items-center py-1 border-b border-slate-200">
                <span class="text-slate-500">Tanggal Pelunasan:</span>
                <span class="font-bold text-slate-800">${escapeHtml(date || '-')}</span>
              </div>
              <div class="flex justify-between items-center pt-2">
                <span class="text-xs font-bold text-slate-600">Jumlah Dibayar:</span>
                <span class="text-lg font-black text-emerald-600">Rp\u00a0${amount.toLocaleString('id-ID')}</span>
              </div>
            </div>

            ${proof && proof !== 'GATEWAY_VERIFIED' ? `
              <div class="p-3 bg-white rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                <span class="text-slate-500 flex items-center gap-1.5">
                  <i data-lucide="image" class="text-slate-400"></i> Bukti Transfer Tersimpan
                </span>
                <a href="${escapeHtml(secureFileUrl(proof))}" target="_blank" class="font-bold text-primary hover:underline flex items-center gap-1">
                  Buka Gambar <i data-lucide="external-link" class="text-[10px]"></i>
                </a>
              </div>
            ` : ''}

            <!-- ACTION BUTTONS -->
            <div class="grid grid-cols-2 gap-2 pt-1">
              <button type="button" id="btn-print-receipt-action"
                class="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
                <i data-lucide="printer"></i>
                <span>Cetak / PDF</span>
              </button>

              <button type="button" id="btn-close-receipt-action"
                class="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs active:scale-95 transition">
                Tutup
              </button>
            </div>

          </div>
        `
      });

      setTimeout(() => {
        document.getElementById('btn-close-receipt-action')?.addEventListener('click', () => {
          bottomSheet.close();
        });

        document.getElementById('btn-print-receipt-action')?.addEventListener('click', () => {
          printReceiptPopup({
            orgName,
            receiptNo: no,
            title,
            category,
            memberName,
            memberNim,
            notes,
            date,
            amount
          });
        });
      }, 50);
    });
  });
}

function printReceiptPopup(data) {
  const printWindow = window.open('', '_blank', 'width=700,height=800');
  if (!printWindow) {
    showToast('Izinkan pop-up di browser untuk mencetak kwitansi');
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Kwitansi ${data.receiptNo} - ${data.orgName}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 40px; color: #1e293b; line-height: 1.5; }
        .receipt-card { border: 2px solid #0f172a; border-radius: 12px; padding: 32px; max-width: 620px; margin: 0 auto; }
        .header { border-bottom: 2px solid #0f172a; padding-bottom: 20px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-start; }
        .org-title { font-size: 20px; font-weight: 900; text-transform: uppercase; margin: 0 0 4px 0; color: #0f172a; }
        .sub-title { font-size: 13px; color: #64748b; margin: 0; }
        .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; background-color: #dcfce7; color: #15803d; font-weight: bold; font-size: 12px; border: 1px solid #86efac; }
        .info-row { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 14px; }
        .info-label { color: #64748b; font-weight: 500; }
        .info-value { font-weight: 700; color: #0f172a; text-align: right; }
        .amount-box { margin-top: 24px; padding: 20px; background-color: #f8fafc; border: 1px dashed #94a3b8; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
        .amount-val { font-size: 22px; font-weight: 900; color: #16a34a; }
        .footer { margin-top: 36px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center; }
        @media print {
          body { margin: 0; }
          .receipt-card { border: 1px solid #000; box-shadow: none; }
        }
      </style>
    </head>
    <body>
      <div class="receipt-card">
        <div class="header">
          <div>
            <h1 class="org-title">${escapeHtml(data.orgName)}</h1>
            <p class="sub-title">TANDA TERIMA PEMBAYARAN KAS & IURAN SAH</p>
          </div>
          <div class="badge">LUNAS</div>
        </div>

        <div class="info-row">
          <span class="info-label">Nomor Kwitansi Resmi:</span>
          <span class="info-value" style="font-family: monospace; letter-spacing: 1px;">${escapeHtml(data.receiptNo)}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Tanggal Pelunasan:</span>
          <span class="info-value">${escapeHtml(data.date || '-')}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Nama Anggota:</span>
          <span class="info-value">${escapeHtml(data.memberName)} (${escapeHtml(data.memberNim)})</span>
        </div>
        <div class="info-row">
          <span class="info-label">Peruntukan:</span>
          <span class="info-value">${escapeHtml(data.title)}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Kategori:</span>
          <span class="info-value">${escapeHtml(data.category)}</span>
        </div>
        ${data.notes ? `
          <div class="info-row">
            <span class="info-label">Catatan / Rincian:</span>
            <span class="info-value" style="color: #b45309;">${escapeHtml(data.notes)}</span>
          </div>
        ` : ''}

        <div class="amount-box">
          <span style="font-size: 13px; font-weight: bold; text-transform: uppercase;">Total Pembayaran</span>
          <span class="amount-val">Rp ${Number(data.amount).toLocaleString('id-ID')}</span>
        </div>

        <div class="footer">
          Kwitansi ini diterbitkan secara sah dan otomatis oleh Sistem Informasi Keuangan Ormawa 2.0.<br>
          Simpan tanda terima ini sebagai bukti pembayaran resmi Anda.
        </div>
      </div>
      <script>
        window.onload = function() {
          window.print();
        };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

export function attachMemberKasListeners(org) {
  loadBillingData();
}
