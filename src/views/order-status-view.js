/**
 * Ormawa 2.0 - Lacak Pesanan Publik & Kwitansi Digital (Guest Friendly)
 * Rute: #/order-status atau #/order-status/:code
 */
import { escapeHtml, resolvePhotoUrl, secureFileUrl, waPhoneNumber } from '../core/utils.js';
import { showToast } from '../components/toast.js';
import { showConfirmModal } from '../components/confirm-modal.js';
import { refreshIcons } from '../core/icons.js';

function fmtPrice(n) {
  return 'Rp\u00a0' + Number(n || 0).toLocaleString('id-ID');
}

export function renderOrderStatusView(org, orderCodeFromUrl = '') {
  const shortName = org?.meta?.shortName || org?.meta?.name || 'Ormawa';

  return `
    <div class="flex flex-col w-full min-w-0 bg-[var(--color-bg,#F6F7FB)] flex-1 pb-6 lg:pb-10" id="order-status-root">

      <div class="p-4 lg:p-7 max-w-lg lg:max-w-5xl mx-auto w-full flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start gap-4 pt-4">

        <!-- SEARCH BOX CARD -->
        <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex flex-col gap-3 lg:col-span-5 lg:sticky lg:top-20">
          <div class="flex items-center gap-2.5">
            <div class="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <i data-lucide="package-search" class="w-5 h-5"></i>
            </div>
            <div>
              <h2 class="text-sm sm:text-base font-bold text-slate-900">Masukkan Kode Pesanan</h2>
              <p class="text-xs text-slate-500">Cek status pengiriman barang dan unduh kuitansi digital.</p>
            </div>
          </div>

          <form id="form-search-order" class="flex flex-col gap-3 pt-2">
            <div>
              <label class="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 block">Kode Pesanan (Order Code) *</label>
              <input type="text" id="input-order-code" placeholder="Contoh: ORD-20261105-XXXXXX" value="${escapeHtml(orderCodeFromUrl || '')}"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-xs font-mono font-bold text-slate-900 uppercase transition">
            </div>

            <div>
              <label class="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">4 Digit Terakhir No. WhatsApp (Opsional Verifikasi)</label>
              <input type="text" id="input-phone-last4" placeholder="Misal: 7890" maxlength="4"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-xs font-mono text-slate-900 transition">
            </div>

            <button type="submit" id="btn-submit-order-search"
              class="w-full h-11 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-95 transition">
              <i data-lucide="search"></i>
              <span>Cari Informasi Pesanan</span>
            </button>
          </form>
        </div>

        <!-- RESULT CONTAINER -->
        <div id="order-search-result-wrap" class="flex flex-col gap-4 lg:col-span-7">
          <!-- Filled dynamically via JS -->
          <div id="order-search-placeholder" class="bg-white rounded-2xl p-8 text-center border border-[#E6E9F2]">
            <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3 text-xl">
              <i data-lucide="receipt"></i>
            </div>
            <p class="font-bold text-slate-800 text-sm">Cari Pesanan Anda</p>
            <p class="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Ketikkan kode pesanan yang Anda terima setelah checkout untuk melihat status pesanan dan kwitansi resmi.
            </p>
          </div>
        </div>

      </div>
    </div>
  `;
}

export function attachOrderStatusListeners(org, orderCodeFromUrl = '') {
  const form = document.getElementById('form-search-order');
  const codeInput = document.getElementById('input-order-code');
  const phoneInput = document.getElementById('input-phone-last4');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeInput?.value.trim();
    const phone = phoneInput?.value.trim();
    if (!code) {
      showToast('Masukkan kode pesanan terlebih dahulu', 'warning');
      return;
    }
    fetchAndRenderOrder(code, phone, org);
  });

  // Jika URL memiliki kode pesanan langsung, otomatis fetch
  if (orderCodeFromUrl) {
    fetchAndRenderOrder(orderCodeFromUrl, '', org);
  }
}

async function fetchAndRenderOrder(code, phone, org) {
  const resultWrap = document.getElementById('order-search-result-wrap');
  const btn = document.getElementById('btn-submit-order-search');

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="animate-spin"></i> Memuat Pesanan...`;
  }

  try {
    const url = `api/index.php?action=store-order-status&code=${encodeURIComponent(code)}&phone=${encodeURIComponent(phone)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (!data?.success || !data?.order) {
      if (resultWrap) {
        resultWrap.innerHTML = `
          <div class="bg-white rounded-2xl p-6 text-center border border-rose-200 bg-rose-50/30">
            <div class="size-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-2 text-xl">
              <i data-lucide="alert-triangle"></i>
            </div>
            <h3 class="font-bold text-slate-900 text-sm">Pesanan Tidak Ditemukan</h3>
            <p class="text-xs text-slate-500 mt-1">${escapeHtml(data?.message || 'Pastikan kode pesanan sudah benar.')}</p>
          </div>
        `;
      }
      return;
    }

    renderOrderDetailCard(data.order, data.items || [], org, resultWrap, data.organization || null, phone);
  } catch (err) {
    console.error(err);
    showToast('Terjadi kesalahan koneksi', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="search"></i> Cari Informasi Pesanan`;
    }
  }
}

function renderOrderDetailCard(order, items, org, container, orgApiMeta = null, verifiedPhone = '') {
  const isPaid = ['dibayar', 'diproses', 'dikirim', 'selesai'].includes(order.status);
  const shortName = org?.meta?.shortName || org?.meta?.name || orgApiMeta?.short_name || 'Ormawa';
  const orgLogo = resolvePhotoUrl(org?.meta?.logo || orgApiMeta?.logo || 'ubhara-logo.png');

  const statusMap = {
    menunggu: { label: 'Menunggu Pembayaran', badge: 'bg-amber-100 text-amber-800', icon: 'clock' },
    menunggu_verifikasi: { label: 'Menunggu Verifikasi Pengurus', badge: 'bg-orange-100 text-orange-800', icon: 'shield-check' },
    dibayar: { label: 'Sudah Dibayar (Lunas)', badge: 'bg-indigo-100 text-indigo-800', icon: 'check-circle-2' },
    diproses: { label: 'Sedang Dipersiapkan', badge: 'bg-blue-100 text-blue-800', icon: 'package' },
    dikirim: { label: 'Siap Diambil / Dikirim', badge: 'bg-purple-100 text-purple-800', icon: 'truck' },
    selesai: { label: 'Pesanan Selesai', badge: 'bg-emerald-100 text-emerald-800', icon: 'badge-check' },
    dibatalkan: { label: 'Dibatalkan', badge: 'bg-rose-100 text-rose-800', icon: 'x-circle' }
  };

  const st = statusMap[order.status] || { label: order.status, badge: 'bg-slate-100 text-slate-700', icon: 'circle' };
  const stepOrder = { menunggu: 1, menunggu_verifikasi: 1, dibayar: 2, diproses: 3, dikirim: 4, selesai: 5, dibatalkan: 0 };
  const curStep = stepOrder[order.status] ?? 1;

  const stepCardCls = (stepNum) => {
    if (order.status === 'dibatalkan') return 'bg-slate-50 text-slate-400 border border-slate-100';
    if (curStep >= stepNum) return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    return 'bg-slate-50 text-slate-400 border border-slate-100';
  };

  const adminWaRaw = org?.treasury?.whatsapp_admin || orgApiMeta?.whatsapp_admin || '';
  const adminWaClean = waPhoneNumber(adminWaRaw);
  const bankInfo = orgApiMeta?.bank_info || org?.treasury?.bank_info || '';
  const qrisImg = orgApiMeta?.manual_qris_image || org?.treasury?.manual_qris_image || '';
  const payMode = orgApiMeta?.payment_mode || org?.treasury?.payment_mode || 'wa_biasa';
  const isWaBiz = payMode === 'wa_business';
  const orderWaPayUrl = adminWaClean
    ? `https://wa.me/${adminWaClean}?text=${encodeURIComponent(`Halo Pengurus ${shortName}, saya ingin mengonfirmasi pembayaran pesanan #${order.order_code} sebesar ${fmtPrice(order.total)}.\n\nBerikut saya lampirkan foto bukti transfer di chat ini. Mohon dicek dan divalidasi. Terima kasih!`)}`
    : '#';

  container.innerHTML = `
    <!-- STATUS CARD -->
    <div class="bg-white rounded-[22px] p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div class="min-w-0">
          <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Status Pesanan</span>
          <div class="flex items-center gap-2 mt-1">
            <span class="px-2.5 py-1 rounded-full text-[11px] font-black uppercase inline-flex items-center gap-1.5 ${st.badge}">
              <i data-lucide="${st.icon}" class="w-3.5 h-3.5 shrink-0"></i>
              <span>${st.label}</span>
            </span>
          </div>
        </div>
        <div class="text-right shrink-0">
          <span class="text-[11px] font-bold text-slate-400 block">Total Tagihan</span>
          <span class="text-base font-black text-primary whitespace-nowrap">${fmtPrice(order.total)}</span>
        </div>
      </div>

      <!-- TIMELINE 5 LANGKAH E-COMMERCE -->
      <div class="grid grid-cols-5 gap-1.5 text-center text-[10px] font-bold">
        <div class="p-2 rounded-xl flex flex-col items-center gap-1 ${stepCardCls(1)}">
          <i data-lucide="shopping-cart" class="w-3.5 h-3.5"></i>
          <span>Dipesan</span>
        </div>
        <div class="p-2 rounded-xl flex flex-col items-center gap-1 ${stepCardCls(2)}">
          <i data-lucide="credit-card" class="w-3.5 h-3.5"></i>
          <span>Dibayar</span>
        </div>
        <div class="p-2 rounded-xl flex flex-col items-center gap-1 ${stepCardCls(3)}">
          <i data-lucide="package" class="w-3.5 h-3.5"></i>
          <span>Diproses</span>
        </div>
        <div class="p-2 rounded-xl flex flex-col items-center gap-1 ${stepCardCls(4)}">
          <i data-lucide="truck" class="w-3.5 h-3.5"></i>
          <span>Dikirim</span>
        </div>
        <div class="p-2 rounded-xl flex flex-col items-center gap-1 ${stepCardCls(5)}">
          <i data-lucide="badge-check" class="w-3.5 h-3.5"></i>
          <span>Selesai</span>
        </div>
      </div>

      ${order.status === 'menunggu' ? `
        <div class="flex flex-col gap-3 pt-2 border-t border-slate-100">
          ${order.reject_reason ? `
            <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <i data-lucide="alert-circle" class="w-4 h-4 shrink-0 mt-0.5 text-rose-600"></i>
              <div>
                <span class="font-bold block">Bukti Pembayaran Sebelumnya Ditolak</span>
                <span class="text-[11px]">Alasan: ${escapeHtml(order.reject_reason)}. Silakan unggah ulang bukti transfer yang valid.</span>
              </div>
            </div>
          ` : ''}

          ${(bankInfo || qrisImg) ? `
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs flex flex-col gap-2">
              <span class="font-bold text-slate-700">Informasi Pembayaran</span>
              ${bankInfo ? `<p class="text-[11px] text-slate-600 whitespace-pre-line">${escapeHtml(bankInfo)}</p>` : ''}
              ${qrisImg ? `<img src="${escapeHtml(resolvePhotoUrl(qrisImg))}" alt="QRIS" class="w-40 h-40 object-contain rounded-lg border border-slate-200 bg-white p-1">` : ''}
            </div>
          ` : ''}

          ${isWaBiz ? `
          <form id="form-track-upload-proof" class="flex flex-col gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
            <label class="text-xs font-bold text-amber-900">Unggah Bukti Pembayaran (JPG/PNG/WebP/PDF, maks 5MB)</label>
            <input type="file" id="track-proof-file" accept="image/jpeg,image/png,image/webp,application/pdf" required
              class="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary file:text-primary-contrast">
            <div class="flex items-center gap-2 pt-1">
              <button type="submit" id="btn-track-upload-proof"
                class="flex-1 h-10 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition">
                <i data-lucide="upload-cloud" class="w-4 h-4"></i>
                <span>Kirim Bukti Bayar</span>
              </button>
              <button type="button" id="btn-buyer-cancel-order"
                class="h-10 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs active:scale-95 transition">
                Batalkan
              </button>
            </div>
          </form>
          ` : `
          <div class="flex flex-col gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
            <p class="text-[11px] text-emerald-800 leading-relaxed">
              <strong>Bayar via WhatsApp:</strong> transfer sesuai nominal di atas, lalu tekan tombol di bawah dan <strong>lampirkan foto bukti transfer langsung di chat</strong>. Tidak perlu mengunggah apa pun di aplikasi.
            </p>
            <div class="flex items-center gap-2">
              <a href="${orderWaPayUrl}" target="_blank" rel="noopener noreferrer"
                class="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition">
                <i data-lucide="message-circle" class="w-4 h-4"></i>
                <span>Kirim Bukti Bayar via WA</span>
              </a>
              <button type="button" id="btn-buyer-cancel-order"
                class="h-10 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs active:scale-95 transition">
                Batalkan
              </button>
            </div>
          </div>
          `}
        </div>
      ` : ''}

      ${order.status === 'menunggu_verifikasi' ? `
        <div class="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-900 flex items-start gap-2.5">
          <i data-lucide="shield-check" class="w-4 h-4 shrink-0 mt-0.5 text-orange-600"></i>
          <div class="flex-1">
            <span class="font-bold block">Bukti Pembayaran Sedang Diverifikasi</span>
            <span class="text-[11px] text-orange-800">Pengurus sedang memeriksa bukti transfer Anda. Status akan otomatis berubah ke Dibayar setelah dikonfirmasi.</span>
            ${order.proof_path && order.proof_path !== 'GATEWAY_VERIFIED' ? `
              <a href="${escapeHtml(secureFileUrl(order.proof_path))}" target="_blank" rel="noopener noreferrer"
                 class="inline-flex items-center gap-1 mt-1.5 text-[11px] font-bold text-orange-700 underline">
                <i data-lucide="image" class="w-3.5 h-3.5"></i> Lihat Bukti yang Diunggah
              </a>
            ` : ''}
          </div>
        </div>
      ` : ''}

      ${order.status === 'dikirim' ? `
        <div class="p-3.5 rounded-xl bg-purple-50 border border-purple-200 flex flex-col gap-2.5">
          <div class="text-xs text-purple-900">
            <span class="font-bold block">Pesanan Siap Diambil / Sedang Dikirim</span>
            ${order.shipping_note ? `<span class="text-[11px] text-purple-800 block mt-0.5">Catatan: ${escapeHtml(order.shipping_note)}</span>` : ''}
          </div>
          <button type="button" id="btn-buyer-confirm-received"
            class="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-95 transition">
            <i data-lucide="check-circle-2" class="w-4 h-4"></i>
            <span>Pesanan Diterima</span>
          </button>
        </div>
      ` : ''}

      ${order.status === 'dibatalkan' ? `
        <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          <span class="font-bold block">Pesanan Dibatalkan</span>
          <span class="text-[11px]">${escapeHtml(order.cancel_reason || 'Pesanan dibatalkan.')}</span>
        </div>
      ` : ''}
    </div>

    <!-- PRINTABLE DIGITAL RECEIPT CARD -->
    <div id="kwitansi-print-area" class="bg-white rounded-[24px] p-5 sm:p-6 border-2 border-slate-200 shadow-md flex flex-col gap-4 relative overflow-hidden bg-gradient-to-b from-white to-slate-50/50">

      <!-- KOP KWITANSI -->
      <div class="flex items-center justify-between pb-4 border-b-2 border-dashed border-slate-200">
        <div class="flex items-center gap-3">
          <img src="${escapeHtml(orgLogo)}" alt="Logo" class="size-11 object-contain rounded-lg" onerror="this.style.display='none'">
          <div>
            <h3 class="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-tight">${escapeHtml(shortName)}</h3>
            <p class="text-[10px] text-slate-500 font-bold">Kwitansi Resmi Transaksi Merchandise</p>
          </div>
        </div>
        <div class="text-right">
          <span class="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">Dokumen Resmi</span>
          <span class="text-[11px] font-mono font-bold text-slate-800">${escapeHtml(order.created_at ? order.created_at.slice(0, 10) : '')}</span>
        </div>
      </div>

      <!-- NO KWITANSI 20 DIGIT MURNI (HERO BANNER) -->
      <div class="p-3.5 rounded-xl bg-slate-900 text-white flex flex-col items-center text-center gap-1 shadow-xs">
        <span class="text-[10px] font-bold uppercase tracking-widest text-slate-400">Nomor Kwitansi Resmi (Pure 20 Digits)</span>
        <span class="text-sm sm:text-base font-mono font-black tracking-wider text-amber-300 select-all" id="print-receipt-no">
          ${escapeHtml(order.receipt_no || ('GEN-' + (order.order_code || order.id)))}
        </span>
      </div>

      <!-- DATA PEMBELI & PESANAN -->
      <div class="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-100">
        <div>
          <span class="text-[11px] text-slate-400 block">Nama Penerima</span>
          <span class="font-bold text-slate-900">${escapeHtml(order.buyer_name || '-')}</span>
        </div>
        <div>
          <span class="text-[11px] text-slate-400 block">No. WhatsApp</span>
          <span class="font-mono font-bold text-slate-900">${escapeHtml(order.buyer_phone || '-')}</span>
        </div>
        <div class="col-span-2 pt-2 border-t border-slate-200/60">
          <span class="text-[11px] text-slate-400 block">Alamat / Lokasi Pengambilan</span>
          <span class="font-medium text-slate-800">${escapeHtml(order.shipping_address || 'Ruang Sekretariat Ormawa')}</span>
        </div>
      </div>

      <!-- RINCIAN BARANG -->
      <div class="flex flex-col gap-2 pt-1">
        <span class="text-[11px] font-black uppercase tracking-wider text-slate-500">Rincian Pembelian</span>
        <div class="flex flex-col divide-y divide-slate-100 border-y border-slate-100 py-1">
          ${items.map(it => `
            <div class="py-2 flex items-center justify-between text-xs">
              <div class="flex flex-col">
                <span class="font-bold text-slate-800">${escapeHtml(it.product_name)}</span>
                ${it.options_selected ? `<span class="text-[10px] text-slate-400">Varian: ${escapeHtml(it.options_selected)}</span>` : ''}
              </div>
              <div class="text-right shrink-0">
                <span class="text-slate-500 text-[11px]">${it.qty}x ${fmtPrice(it.price)}</span>
                <span class="font-bold text-slate-900 block">${fmtPrice(it.subtotal)}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- TOTAL BIAYA -->
      <div class="flex flex-col gap-1.5 pt-1 text-xs">
        <div class="flex items-center justify-between text-slate-500">
          <span>Subtotal Produk</span>
          <span class="font-medium text-slate-800">${fmtPrice(order.subtotal || order.total)}</span>
        </div>
        <div class="flex items-center justify-between text-slate-500">
          <span>Biaya Layanan & Admin</span>
          <span class="font-bold text-emerald-600">Gratis (Rp\u00a00)</span>
        </div>
        <div class="flex items-center justify-between pt-2 border-t-2 border-slate-200 text-sm font-black">
          <span class="text-slate-900">Total Pembayaran</span>
          <span class="text-primary text-base">${fmtPrice(order.total)}</span>
        </div>
      </div>

      <!-- STEMPEL & FOOTER JAMINAN -->
      <div class="pt-3 border-t border-dashed border-slate-200 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <div class="size-8 rounded-full ${isPaid ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'} flex items-center justify-center text-sm">
            <i class="bi ${isPaid ? 'bi-patch-check-fill' : 'bi-clock-history'}"></i>
          </div>
          <div>
            <span class="text-[10px] font-black uppercase block ${isPaid ? 'text-emerald-700' : 'text-amber-700'}">
              ${isPaid ? 'STATUS: LUNAS & TERVERIFIKASI' : 'STATUS: MENUNGGU VERIFIKASI'}
            </span>
            <span class="text-[10px] text-slate-400">Tercatat di Buku Kas Resmi Organisasi</span>
          </div>
        </div>
      </div>

    </div>

    <!-- ACTION BUTTONS: DOWNLOAD PDF & SHARE WA -->
    <div class="flex flex-col sm:flex-row gap-2.5">
      ${isPaid ? `
        <button type="button" id="btn-download-pdf-receipt"
          class="flex-1 h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 transition">
          <i data-lucide="file-text" class="text-rose-400 text-base"></i>
          <span>Unduh Kwitansi PDF</span>
        </button>
      ` : ''}

      <a href="https://wa.me/${adminWaClean}?text=${encodeURIComponent(`Halo Pengurus ${shortName}, saya ingin menanyakan pesanan #${order.order_code}`)}"
        target="_blank" rel="noopener noreferrer"
        class="flex-1 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 transition">
        <i data-lucide="message-circle" class="text-base"></i>
        <span>Hubungi Pengurus di WA</span>
      </a>
    </div>
  `;

  // Listener untuk download/print PDF kwitansi
  document.getElementById('btn-download-pdf-receipt')?.addEventListener('click', () => {
    printReceiptElement('kwitansi-print-area', order.receipt_no || order.order_code);
  });

  // Upload bukti bayar langsung dari halaman lacak pesanan
  document.getElementById('form-track-upload-proof')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('track-proof-file');
    if (!fileInput?.files?.length) {
      showToast('Pilih file bukti transfer terlebih dahulu', 'warning');
      return;
    }
    const btnUp = document.getElementById('btn-track-upload-proof');
    if (btnUp) {
      btnUp.disabled = true;
      btnUp.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Mengunggah...</span>`;
    }
    try {
      const fd = new FormData();
      fd.append('order_id', order.id);
      fd.append('order_code', order.order_code);
      fd.append('phone', verifiedPhone || order.buyer_phone || '');
      fd.append('proof_file', fileInput.files[0]);
      const res = await fetch('api/index.php?action=store-upload-proof', {
        method: 'POST',
        credentials: 'same-origin',
        body: fd
      });
      const data = await res.json();
      if (data?.success) {
        showToast('Bukti pembayaran terkirim! Menunggu verifikasi pengurus.', 'success');
        fetchAndRenderOrder(order.order_code, verifiedPhone, org);
      } else {
        showToast(data?.message || 'Gagal mengunggah bukti pembayaran', 'error');
      }
    } catch (err) {
      showToast('Gagal menghubungi server', 'error');
    } finally {
      if (btnUp) {
        btnUp.disabled = false;
        btnUp.innerHTML = `<i data-lucide="upload-cloud" class="w-4 h-4"></i><span>Kirim Bukti Bayar</span>`;
      }
    }
  });

  // Batalkan pesanan oleh pembeli (hanya saat menunggu)
  document.getElementById('btn-buyer-cancel-order')?.addEventListener('click', async () => {
    if (!(await showConfirmModal({
      title: 'Batalkan Pesanan',
      message: 'Yakin ingin membatalkan pesanan ini? Stok produk akan dikembalikan otomatis.',
      confirmText: 'Ya, Batalkan'
    }))) return;
    try {
      const res = await fetch('api/index.php?action=store-cancel-order', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: order.order_code, phone: verifiedPhone || order.buyer_phone || '' })
      });
      const data = await res.json();
      if (data?.success) {
        showToast(data.message || 'Pesanan dibatalkan', 'info');
        fetchAndRenderOrder(order.order_code, verifiedPhone, org);
      } else {
        showToast(data?.message || 'Gagal membatalkan pesanan', 'error');
      }
    } catch (err) {
      showToast('Koneksi bermasalah', 'error');
    }
  });

  // Konfirmasi pesanan diterima oleh pembeli (dikirim -> selesai)
  document.getElementById('btn-buyer-confirm-received')?.addEventListener('click', async () => {
    if (!(await showConfirmModal({
      title: 'Konfirmasi Pesanan Diterima',
      message: 'Pastikan barang yang Anda terima sudah sesuai dan lengkap. Status pesanan akan ditandai Selesai.',
      confirmText: 'Ya, Sudah Diterima'
    }))) return;
    try {
      const res = await fetch('api/index.php?action=store-confirm-received', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: order.order_code, phone: verifiedPhone || order.buyer_phone || '' })
      });
      const data = await res.json();
      if (data?.success) {
        showToast(data.message || 'Pesanan selesai!', 'success');
        fetchAndRenderOrder(order.order_code, verifiedPhone, org);
      } else {
        showToast(data?.message || 'Gagal mengonfirmasi penerimaan', 'error');
      }
    } catch (err) {
      showToast('Koneksi bermasalah', 'error');
    }
  });

  refreshIcons();
}

/**
 * Fungsi print / simpan PDF kwitansi dengan styling print yang presisi & bersih
 */
function printReceiptElement(elementId, receiptTitle) {
  const el = document.getElementById(elementId);
  if (!el) return;

  const printWindow = window.open('', '_blank', 'width=700,height=850');
  if (!printWindow) {
    showToast('Izinkan popup browser untuk mengunduh/mencetak kwitansi', 'warning');
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Kwitansi - ${escapeHtml(receiptTitle || 'Ormawa')}</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          margin: 0;
          padding: 24px;
          background: #fff;
          color: #0f172a;
        }
        .receipt-card {
          max-width: 580px;
          margin: 0 auto;
          border: 1px solid #cbd5e1;
          padding: 24px;
          border-radius: 16px;
        }
        @media print {
          body { padding: 0; }
          .receipt-card { border: none; padding: 0; }
        }
      </style>
      <link rel="stylesheet" href="assets/css/main.css">
    </head>
    <body>
      <div class="receipt-card">
        ${el.innerHTML}
      </div>
      <script>
        window.onload = function() {
          window.print();
          setTimeout(function() { window.close(); }, 500);
        };
      <\/script>
    </body>
    </html>
  `);
  printWindow.document.close();
}
