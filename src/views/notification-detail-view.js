/**
 * Ormawa 2.0 - Dedicated Notification Detail View (#/notifikasi/:id & #/admin/notifikasi/:id)
 * Menampilkan rincian lengkap sesuai kriteria notifikasi:
 * 1. Pesanan Toko (order) + Kwitansi
 * 2. Tagihan Kas & Denda (billing) + Riwayat Pembayaran + Kwitansi
 * 3. Kegiatan, Rekam Presensi & Kepanitiaan (event)
 * 4. Perubahan Data Diri (Before vs After), Pendaftaran Baru (Admin) & Keamanan Akun (profile)
 * 5. Pengumuman & Pemberitahuan Umum (announcement / general)
 */
import { escapeHtml, formatDateIndo, resolvePhotoUrl, secureFileUrl, sanitizeUrl } from '../core/utils.js';
import { auth } from '../core/auth-store.js';
import { adminAuth } from '../core/admin-auth-store.js';
import { refreshIcons } from '../core/icons.js';
import { showToast } from '../components/toast.js';
import { store } from '../core/data-store.js';

let _currentNotif = null;

function formatDateTimeIndo(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(String(dateStr).replace(' ', 'T'));
    if (isNaN(d.getTime())) return String(dateStr);
    const datePart = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    const timePart = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    return `${datePart}, ${timePart} WIB`;
  } catch {
    return String(dateStr);
  }
}

function cleanEmojiTitle(title) {
  return String(title || '').replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}✅❌📢💳🛍️🔔]+\s*/u, '');
}

function renderProofSection(proofPath) {
  if (!proofPath || proofPath === 'GATEWAY_VERIFIED' || proofPath === 'CASH_ADMIN') return '';
  const url = sanitizeUrl(secureFileUrl(proofPath));
  const isPdf = proofPath.toLowerCase().endsWith('.pdf');
  return `
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 flex flex-col gap-3 shadow-2xs">
      <div class="flex items-center justify-between">
        <span class="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
          <i data-lucide="${isPdf ? 'file-text' : 'image'}" class="w-4 h-4 text-primary"></i>
          <span>Bukti Pembayaran Terlampir</span>
        </span>
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
           class="text-xs font-bold text-primary hover:underline flex items-center gap-1">
          <span>Buka Penuh</span>
          <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
        </a>
      </div>
      ${isPdf ? `
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
           class="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 hover:bg-slate-100 transition">
          <div class="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <i data-lucide="file-text" class="w-5 h-5"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-xs font-bold text-slate-800 truncate">Dokumen Bukti Transfer (PDF)</div>
            <div class="text-[11px] text-slate-500">Ketuk untuk membuka dokumen di tab baru</div>
          </div>
        </a>
      ` : `
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
           class="block rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-72">
          <img src="${escapeHtml(url)}" alt="Bukti Transfer" class="w-full max-h-72 object-contain mx-auto">
        </a>
      `}
    </div>
  `;
}

function renderOrderDetail(item, org, isAdminScope) {
  const ord = item.order_detail;
  const items = ord.items || [];
  const isPaid = ['dibayar', 'diproses', 'dikirim', 'selesai'].includes(ord.status);
  const isCancelled = ord.status === 'dibatalkan';
  const statusLabels = {
    menunggu: { text: 'Menunggu Pembayaran', cls: 'bg-amber-100 text-amber-800 border-amber-200', icon: 'clock' },
    dibayar: { text: 'Sudah Dibayar (Lunas)', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: 'check-circle-2' },
    diproses: { text: 'Sedang Dipersiapkan', cls: 'bg-blue-100 text-blue-800 border-blue-200', icon: 'package' },
    dikirim: { text: 'Siap Diambil / Dikirim', cls: 'bg-purple-100 text-purple-800 border-purple-200', icon: 'truck' },
    selesai: { text: 'Pesanan Selesai', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: 'badge-check' },
    dibatalkan: { text: 'Dibatalkan', cls: 'bg-rose-100 text-rose-800 border-rose-200', icon: 'x-circle' }
  };
  const st = statusLabels[ord.status] || { text: ord.status || '-', cls: 'bg-slate-100 text-slate-700 border-slate-200', icon: 'circle' };

  return `
    <!-- KARTU STATUS & PROGRES PESANAN -->
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
      <div class="flex items-start justify-between gap-3">
        <div>
          <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Pesanan Merchandise</span>
          <h2 class="text-base font-black text-slate-900 mt-0.5">${escapeHtml(cleanEmojiTitle(item.title))}</h2>
          <p class="text-xs text-slate-500 mt-1 leading-relaxed">${escapeHtml(item.body || '')}</p>
        </div>
        <span class="px-2.5 py-1 rounded-full text-[11px] font-black border shrink-0 flex items-center gap-1 ${st.cls}">
          <i data-lucide="${st.icon}" class="w-3.5 h-3.5"></i>
          <span>${escapeHtml(st.text)}</span>
        </span>
      </div>

      ${!isCancelled ? `
        <div class="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold pt-1">
          <div class="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">Dipesan</div>
          <div class="p-2 rounded-xl ${isPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-50 text-slate-400 border border-slate-200'}">Terbayar</div>
          <div class="p-2 rounded-xl ${['diproses', 'dikirim', 'selesai'].includes(ord.status) ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-50 text-slate-400 border border-slate-200'}">Diproses</div>
          <div class="p-2 rounded-xl ${ord.status === 'selesai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-50 text-slate-400 border border-slate-200'}">Selesai</div>
        </div>
      ` : ''}

      ${ord.receipt_no ? `
        <div class="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-col items-center text-center gap-1">
          <span class="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Nomor Kwitansi Resmi (20 Digit)</span>
          <span class="font-mono font-black text-sm sm:text-base tracking-wider text-amber-300 select-all">${escapeHtml(ord.receipt_no)}</span>
        </div>
      ` : ''}
    </div>

    <!-- RINCIAN ITEM PRODUK -->
    <div class="bg-white rounded-2xl border border-[#E6E9F2] overflow-hidden shadow-2xs">
      <div class="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
        <span class="text-xs font-extrabold uppercase tracking-wider text-slate-700">Rincian Item Pesanan</span>
        <span class="text-xs font-mono font-bold text-slate-500">#${escapeHtml(ord.order_code || ord.id)}</span>
      </div>
      <div class="divide-y divide-slate-100">
        ${items.length ? items.map(it => `
          <div class="p-3.5 flex items-center gap-3">
            <div class="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0">
              ${it.product_image
                ? `<img src="${escapeHtml(resolvePhotoUrl(it.product_image))}" alt="${escapeHtml(it.product_name)}" class="w-full h-full object-cover">`
                : `<i data-lucide="shopping-cart" class="w-5 h-5 text-slate-400"></i>`}
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-xs sm:text-sm font-bold text-slate-900 truncate">${escapeHtml(it.product_name)}</div>
              ${it.options_selected ? `<div class="text-[11px] text-slate-400">Varian: ${escapeHtml(it.options_selected)}</div>` : ''}
              <div class="text-xs text-slate-500 mt-0.5">${it.qty} × Rp\u00a0${Number(it.price).toLocaleString('id-ID')}</div>
            </div>
            <div class="text-xs sm:text-sm font-black text-slate-900 shrink-0">Rp\u00a0${Number(it.subtotal).toLocaleString('id-ID')}</div>
          </div>
        `).join('') : `<div class="p-4 text-xs text-slate-500">Data item tersimpan pada arsip pesanan.</div>`}
      </div>
      <div class="px-4 py-3.5 bg-emerald-50/60 border-t border-emerald-100 flex items-center justify-between">
        <span class="text-xs font-bold text-slate-700">Total Tagihan</span>
        <span class="text-base font-black text-emerald-700">Rp\u00a0${Number(ord.total).toLocaleString('id-ID')}</span>
      </div>
    </div>

    <!-- INFORMASI PENGIRIMAN & PEMBAYARAN -->
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 flex flex-col gap-2.5 text-xs shadow-2xs">
      <span class="text-xs font-extrabold uppercase tracking-wider text-slate-700 pb-1 border-b border-slate-100">Informasi Penerima &amp; Pembayaran</span>
      <div class="flex justify-between gap-3"><span class="text-slate-500">Nama Penerima</span><span class="font-bold text-slate-900 text-right">${escapeHtml(ord.buyer_name || '-')}</span></div>
      <div class="flex justify-between gap-3"><span class="text-slate-500">No. WhatsApp</span><span class="font-mono font-bold text-slate-900 text-right">${escapeHtml(ord.buyer_phone || '-')}</span></div>
      <div class="flex justify-between gap-3"><span class="text-slate-500 shrink-0">Alamat / Pengambilan</span><span class="font-semibold text-slate-800 text-right">${escapeHtml(ord.shipping_address || '-')}</span></div>
      ${ord.notes ? `<div class="flex justify-between gap-3"><span class="text-slate-500 shrink-0">Catatan Pembeli</span><span class="font-medium text-slate-700 text-right">${escapeHtml(ord.notes)}</span></div>` : ''}
      <div class="flex justify-between gap-3 pt-1 border-t border-slate-100"><span class="text-slate-500">Metode Bayar</span><span class="font-bold text-slate-900 text-right">${escapeHtml(ord.payment_method || 'Transfer Bank / QRIS')}</span></div>
      <div class="flex justify-between gap-3"><span class="text-slate-500">Waktu Pemesanan</span><span class="font-semibold text-slate-800 text-right">${escapeHtml(formatDateTimeIndo(ord.created_at))}</span></div>
      ${ord.paid_at ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Waktu Lunas</span><span class="font-semibold text-emerald-700 text-right">${escapeHtml(formatDateTimeIndo(ord.paid_at))}</span></div>` : ''}
    </div>

    ${renderProofSection(ord.proof_path)}

    <!-- AKSI -->
    <div class="flex flex-col gap-2.5">
      ${isPaid && ord.receipt_no ? `
        <button type="button" id="btn-notif-print-receipt"
          class="w-full h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
          <i data-lucide="printer" class="w-4 h-4 shrink-0"></i>
          <span>Cetak / Simpan Kwitansi</span>
        </button>
      ` : ''}
      ${isAdminScope ? `
        <a href="#/admin/produk"
           class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
          <i data-lucide="package" class="w-4 h-4 shrink-0"></i>
          <span>Kelola Pesanan di Admin</span>
        </a>
      ` : `
        <a href="#/market"
           class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
          <i data-lucide="shopping-cart" class="w-4 h-4 shrink-0"></i>
          <span>Buka Toko</span>
        </a>
        <a href="#/order-status"
           class="w-full h-11 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
          <i data-lucide="package-search" class="w-4 h-4 text-primary shrink-0"></i>
          <span>Lacak Pesanan</span>
        </a>
      `}
    </div>
  `;
}

function renderBillingDetail(item, isAdminScope) {
  const bill = item.billing_detail;
  const isLunas = bill.status === 'lunas';
  const isRejected = !isLunas && bill.payment_status === 'ditolak';
  const isPending = !isLunas && (bill.status === 'menunggu_konfirmasi' || bill.payment_status === 'menunggu_konfirmasi');
  const payments = bill.payments || [];

  const badge = isLunas
    ? { text: 'Lunas', cls: 'bg-emerald-100 text-emerald-700', icon: 'check-circle-2' }
    : isRejected
      ? { text: 'Pembayaran Ditolak', cls: 'bg-rose-100 text-rose-700', icon: 'x-circle' }
      : isPending
        ? { text: 'Menunggu Verifikasi', cls: 'bg-amber-100 text-amber-700', icon: 'clock' }
        : { text: 'Belum Dibayar', cls: 'bg-slate-100 text-slate-700', icon: 'receipt' };

  return `
    <!-- HERO TAGIHAN -->
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-5 flex flex-col items-center text-center gap-2 shadow-2xs">
      <div class="w-12 h-12 rounded-full ${badge.cls} flex items-center justify-center">
        <i data-lucide="${badge.icon}" class="w-6 h-6"></i>
      </div>
      <span class="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
        ${escapeHtml(bill.billing_type_name || 'Tagihan Organisasi')} ${bill.period_type ? `· ${escapeHtml(bill.period_type)}` : ''}
      </span>
      <h2 class="text-base font-black text-slate-900">${escapeHtml(bill.label)}</h2>
      <div class="text-2xl font-black ${isLunas ? 'text-emerald-600' : (isRejected ? 'text-rose-600' : 'text-primary')}">
        Rp\u00a0${Number(bill.amount).toLocaleString('id-ID')}
      </div>
      <span class="px-3 py-1 rounded-full text-xs font-bold ${badge.cls}">${escapeHtml(badge.text)}</span>
      <p class="text-xs text-slate-500 mt-1 leading-relaxed">${escapeHtml(item.body || '')}</p>
    </div>

    ${isRejected && bill.reject_note ? `
      <div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
        <i data-lucide="alert-triangle" class="w-4 h-4 text-rose-600 shrink-0 mt-0.5"></i>
        <div>
          <span class="font-extrabold block mb-0.5">Alasan Penolakan Bendahara:</span>
          <span>${escapeHtml(bill.reject_note)}</span>
        </div>
      </div>
    ` : ''}

    ${isLunas && bill.receipt_no ? `
      <div class="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-col items-center text-center gap-1">
        <span class="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Nomor Kwitansi Resmi (20 Digit)</span>
        <span class="font-mono font-black text-sm sm:text-base tracking-wider text-amber-300 select-all">${escapeHtml(bill.receipt_no)}</span>
      </div>
    ` : ''}

    <!-- RINCIAN TAGIHAN & VERIFIKASI -->
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 flex flex-col gap-2.5 text-xs shadow-2xs">
      <span class="text-xs font-extrabold uppercase tracking-wider text-slate-700 pb-1 border-b border-slate-100">Rincian Tagihan &amp; Verifikasi</span>
      <div class="flex justify-between gap-3"><span class="text-slate-500">Nama Anggota</span><span class="font-bold text-slate-900 text-right">${escapeHtml(bill.member_name || '-')} ${bill.member_nim ? `(${escapeHtml(bill.member_nim)})` : ''}</span></div>
      <div class="flex justify-between gap-3"><span class="text-slate-500">Jatuh Tempo</span><span class="font-semibold text-slate-800 text-right">${escapeHtml(bill.due_date ? formatDateIndo(bill.due_date) : '-')}</span></div>
      ${bill.notes ? `<div class="flex justify-between gap-3"><span class="text-slate-500 shrink-0">Catatan Tagihan</span><span class="font-medium text-slate-700 text-right">${escapeHtml(bill.notes)}</span></div>` : ''}
      ${bill.payment_method ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Metode Bayar</span><span class="font-bold text-slate-900 text-right">${escapeHtml(bill.payment_method)}</span></div>` : ''}
      ${bill.amount_paid ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Nominal Dibayar</span><span class="font-bold text-slate-900 text-right">Rp\u00a0${Number(bill.amount_paid).toLocaleString('id-ID')}</span></div>` : ''}
      ${bill.paid_at ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Waktu Bayar</span><span class="font-semibold text-slate-800 text-right">${escapeHtml(formatDateTimeIndo(bill.paid_at))}</span></div>` : ''}
      ${bill.verified_at ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Waktu Verifikasi</span><span class="font-semibold text-emerald-700 text-right">${escapeHtml(formatDateTimeIndo(bill.verified_at))}</span></div>` : ''}
      ${bill.verified_by_name ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Diverifikasi Oleh</span><span class="font-bold text-slate-900 text-right">${escapeHtml(bill.verified_by_name)}</span></div>` : ''}
    </div>

    ${renderProofSection(bill.proof_path)}

    ${payments.length > 1 ? `
      <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 flex flex-col gap-2.5 text-xs shadow-2xs">
        <span class="text-xs font-extrabold uppercase tracking-wider text-slate-700 pb-1 border-b border-slate-100">Riwayat Pengajuan Pembayaran</span>
        ${payments.map(p => `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-bold text-slate-800">${escapeHtml(p.payment_method || 'Transfer')} · Rp\u00a0${Number(p.amount_paid || 0).toLocaleString('id-ID')}</div>
              <div class="text-[11px] text-slate-500">${escapeHtml(formatDateTimeIndo(p.paid_at))}${p.reject_note ? ` · ${escapeHtml(p.reject_note)}` : ''}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${p.status === 'disetujui' ? 'bg-emerald-100 text-emerald-700' : (p.status === 'ditolak' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700')}">${escapeHtml(p.status)}</span>
          </div>
        `).join('')}
      </div>
    ` : ''}

    <!-- AKSI -->
    <div class="flex flex-col gap-2.5">
      ${isLunas && bill.receipt_no ? `
        <button type="button" id="btn-notif-print-receipt"
          class="w-full h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
          <i data-lucide="printer" class="w-4 h-4 shrink-0"></i>
          <span>Cetak / Simpan Kwitansi</span>
        </button>
      ` : ''}
      <a href="${isAdminScope ? '#/admin/kas' : '#/anggota/kas'}"
         class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
        <i data-lucide="wallet" class="w-4 h-4 shrink-0"></i>
        <span>${isAdminScope ? 'Kelola Kas & Tagihan' : (isRejected ? 'Unggah Ulang di Kas' : 'Buka Kas & Iuran')}</span>
      </a>
    </div>
  `;
}

function renderEventDetail(item, isAdminScope) {
  const ev = item.event_detail;
  const att = item.attendance_detail;
  const cm = item.committee_detail;
  const titleLower = (item.title || '').toLowerCase();
  const isAttendanceContext = Boolean(att) && (titleLower.includes('presensi') || (item.action_url || '').includes('rekam-jejak'));
  const isCommitteeContext = Boolean(cm) && (titleLower.includes('kepanitiaan') || (item.action_url || '').includes('panitia'));

  const methodLabels = {
    face: 'Scan Wajah Biometrik',
    qr: 'Pemindaian QR Code',
    nfc: 'Kartu RFID / NFC',
    manual: 'Input Manual Panitia'
  };

  return `
    ${isAttendanceContext && att ? `
      <!-- SUB-KRITERIA 3B: BUKTI PRESENSI -->
      <div class="bg-white rounded-2xl border border-emerald-200 p-4 sm:p-5 flex flex-col gap-3 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <i data-lucide="scan-face" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">Bukti Pencatatan Presensi</span>
              <h2 class="text-sm sm:text-base font-black text-slate-900">${escapeHtml(cleanEmojiTitle(item.title))}</h2>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-black uppercase ${att.status === 'hadir' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
            ${escapeHtml(att.status)}
          </span>
        </div>

        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(item.body || '')}</p>

        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col gap-2 text-xs">
          <div class="flex justify-between gap-3"><span class="text-slate-500">Metode Presensi</span><span class="font-bold text-slate-900 text-right">${escapeHtml(methodLabels[att.method] || att.method || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Waktu Tercatat</span><span class="font-semibold text-slate-800 text-right">${escapeHtml(formatDateTimeIndo(att.recorded_at))}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Peran Tercatat</span><span class="font-bold text-slate-900 text-right">${escapeHtml(att.recorded_role || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Divisi / Seksi</span><span class="font-semibold text-slate-800 text-right">${escapeHtml(att.recorded_division || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Petugas Pencatat</span><span class="font-bold text-slate-900 text-right">${escapeHtml(att.scanned_by_name || 'Mandiri oleh Anggota')}</span></div>
          ${att.notes ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Catatan</span><span class="font-medium text-slate-700 text-right">${escapeHtml(att.notes)}</span></div>` : ''}
        </div>
      </div>
    ` : ''}

    ${isCommitteeContext && cm ? `
      <!-- SUB-KRITERIA 3C: PENUGASAN KEPANITIAAN -->
      <div class="bg-white rounded-2xl border border-indigo-200 p-4 sm:p-5 flex flex-col gap-3 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <i data-lucide="users" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-700 block">Penugasan Kepanitiaan</span>
              <h2 class="text-sm sm:text-base font-black text-slate-900">${escapeHtml(cm.committee_name || cleanEmojiTitle(item.title))}</h2>
            </div>
          </div>
          ${Number(cm.is_committee_admin) === 1 ? `<span class="px-2.5 py-1 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800">Admin Panitia</span>` : ''}
        </div>

        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col gap-2 text-xs">
          <div class="flex justify-between gap-3"><span class="text-slate-500">Jabatan Anda</span><span class="font-bold text-slate-900">${escapeHtml(cm.role_label || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Divisi / Seksi</span><span class="font-semibold text-slate-800">${escapeHtml(cm.division_name || 'Umum / Inti')}</span></div>
        </div>

        ${Array.isArray(cm.peers) && cm.peers.length ? `
          <div class="flex flex-col gap-1.5 pt-1">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Rekan Kepanitiaan</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              ${cm.peers.slice(0, 6).map(pr => `
                <div class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between gap-2">
                  <span class="font-bold text-slate-800 truncate">${escapeHtml(pr.name)}</span>
                  <span class="text-[11px] text-slate-500 shrink-0">${escapeHtml(pr.role_label)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    ` : ''}

    <!-- SUB-KRITERIA 3A: INFORMASI KEGIATAN -->
    <div class="bg-white rounded-2xl border border-[#E6E9F2] overflow-hidden shadow-2xs">
      ${ev.poster_image ? `
        <div class="w-full aspect-video bg-slate-100 border-b border-slate-100">
          <img src="${escapeHtml(resolvePhotoUrl(ev.poster_image))}" alt="${escapeHtml(ev.title)}" class="w-full h-full object-cover">
        </div>
      ` : ''}
      <div class="p-4 sm:p-5 flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200/70">
            ${ev.category_type === 'proker' ? 'Program Kerja' : (escapeHtml(ev.category_tag || 'Kegiatan Organisasi'))}
          </span>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-slate-100 text-slate-700">
            ${escapeHtml(ev.status || 'terbuka')}
          </span>
        </div>

        <h3 class="text-base sm:text-lg font-black text-slate-900 leading-snug">${escapeHtml(ev.title)}</h3>

        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col gap-2.5 text-xs">
          <div class="flex items-start gap-2.5">
            <i data-lucide="calendar" class="w-4 h-4 text-primary shrink-0 mt-0.5"></i>
            <div>
              <span class="font-bold text-slate-800 block">Jadwal Pelaksanaan</span>
              <span class="text-slate-600">${escapeHtml(formatDateIndo(ev.event_date))}${ev.end_date && ev.end_date !== ev.event_date ? ` – ${escapeHtml(formatDateIndo(ev.end_date))}` : ''}</span>
              ${ev.start_time ? `<span class="text-slate-600 block">${escapeHtml(ev.start_time.slice(0, 5))}${ev.end_time ? ` - ${escapeHtml(ev.end_time.slice(0, 5))}` : ''} WIB</span>` : ''}
            </div>
          </div>
          <div class="flex items-start gap-2.5 pt-2 border-t border-slate-200/60">
            <i data-lucide="map-pin" class="w-4 h-4 text-rose-500 shrink-0 mt-0.5"></i>
            <div>
              <span class="font-bold text-slate-800 block">Lokasi / Tempat</span>
              <span class="text-slate-600">${escapeHtml(ev.location || 'Area Kampus')}</span>
            </div>
          </div>
          <div class="flex items-start gap-2.5 pt-2 border-t border-slate-200/60">
            <i data-lucide="ticket" class="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"></i>
            <div>
              <span class="font-bold text-slate-800 block">Biaya Pendaftaran</span>
              <span class="text-slate-600">${Number(ev.price || 0) > 0 ? `Rp\u00a0${Number(ev.price).toLocaleString('id-ID')}` : 'Gratis'}</span>
            </div>
          </div>
        </div>

        ${ev.description ? `
          <div class="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line pt-1">
            ${escapeHtml(ev.description)}
          </div>
        ` : ''}
      </div>
    </div>

    <!-- AKSI -->
    <div class="flex flex-col gap-2.5">
      <a href="${isAdminScope ? '#/admin/kegiatan' : `#/kegiatan/${ev.id}`}"
         class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
        <i data-lucide="external-link" class="w-4 h-4 shrink-0"></i>
        <span>${isAdminScope ? 'Kelola Kegiatan' : 'Buka Halaman Kegiatan'}</span>
      </a>
      ${!isAdminScope && (isAttendanceContext || isCommitteeContext) ? `
        <a href="#/anggota/rekam-jejak"
           class="w-full h-11 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition whitespace-nowrap">
          <i data-lucide="award" class="w-4 h-4 text-primary shrink-0"></i>
          <span>Lihat Rekam Jejak</span>
        </a>
      ` : ''}
    </div>
  `;
}

function renderProfileDetail(item, isAdminScope) {
  const pr = item.profile_request_detail;
  const reg = item.registration_detail;
  const summary = item.member_profile_summary;
  const isPinNotif = (item.title || '').toLowerCase().includes('pin');

  if (pr) {
    const acad = store.getAcademicLabels();
    const isApproved = pr.status === 'disetujui';
    const isRejected = pr.status === 'ditolak';
    const fields = [
      { label: 'Nama Lengkap', before: pr.current_name, after: pr.requested_name },
      { label: acad.student_id_label, before: pr.current_nim, after: pr.requested_nim },
      { label: 'Email', before: pr.current_email, after: pr.requested_email },
      { label: 'No. WhatsApp', before: pr.current_phone, after: pr.requested_phone },
      { label: acad.faculty_label, before: pr.current_faculty, after: pr.requested_faculty },
      { label: acad.major_label, before: pr.current_major, after: pr.requested_major },
      { label: acad.batch_label, before: pr.current_year, after: pr.requested_year }
    ].filter(f => String(f.after || '').trim() !== '' && String(f.after || '') !== String(f.before || ''));

    return `
      <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-3 shadow-2xs">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-sky-700 block">Pengajuan Perubahan Data Diri</span>
            <h2 class="text-base font-black text-slate-900 mt-0.5">${escapeHtml(cleanEmojiTitle(item.title))}</h2>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-black uppercase ${isApproved ? 'bg-emerald-100 text-emerald-800' : (isRejected ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800')}">
            ${escapeHtml(pr.status)}
          </span>
        </div>
        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(item.body || '')}</p>
        ${pr.admin_notes ? `
          <div class="p-3 rounded-xl ${isRejected ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-50 border-slate-200 text-slate-700'} border text-xs">
            <span class="font-bold block mb-0.5">Catatan Pengurus:</span>
            <span>${escapeHtml(pr.admin_notes)}</span>
          </div>
        ` : ''}
      </div>

      <!-- TABEL PERBANDINGAN SEBELUM VS SESUDAH -->
      <div class="bg-white rounded-2xl border border-[#E6E9F2] overflow-hidden shadow-2xs">
        <div class="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <span class="text-xs font-extrabold uppercase tracking-wider text-slate-700">Rincian Data yang Diubah</span>
        </div>
        <div class="divide-y divide-slate-100">
          ${fields.length ? fields.map(f => `
            <div class="p-3.5 flex flex-col gap-1.5 text-xs">
              <span class="font-bold text-slate-500">${escapeHtml(f.label)}</span>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                  <span class="text-[10px] font-bold uppercase text-slate-400 block">Sebelumnya</span>
                  <span class="text-slate-600 line-through">${escapeHtml(f.before || '-')}</span>
                </div>
                <div class="p-2.5 rounded-xl ${isRejected ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50/70 border-emerald-200'} border">
                  <span class="text-[10px] font-bold uppercase ${isRejected ? 'text-rose-600' : 'text-emerald-700'} block">${isRejected ? 'Diajukan' : 'Pembaruan Baru'}</span>
                  <span class="font-bold text-slate-900">${escapeHtml(f.after || '-')}</span>
                </div>
              </div>
            </div>
          `).join('') : `<div class="p-4 text-xs text-slate-500">Perubahan data telah disinkronkan ke profil anggota.</div>`}
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 flex flex-col gap-2 text-xs shadow-2xs">
        <div class="flex justify-between gap-3"><span class="text-slate-500">Ditinjau Oleh</span><span class="font-bold text-slate-900">${escapeHtml(pr.reviewed_by_name || item.sender_name || 'Pengurus')}</span></div>
        <div class="flex justify-between gap-3"><span class="text-slate-500">Waktu Keputusan</span><span class="font-semibold text-slate-800">${escapeHtml(formatDateTimeIndo(pr.reviewed_at || item.sent_at))}</span></div>
      </div>

      <a href="${isAdminScope ? '#/admin/anggota' : '#/anggota/data-diri'}"
         class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
        <i data-lucide="user-check" class="w-4 h-4"></i>
        <span>${isAdminScope ? 'Buka Manajemen Anggota' : 'Lihat Data Diri Terbaru'}</span>
      </a>
    `;
  }

  if (reg) {
    const answers = reg.answers || [];
    return `
      <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-3 shadow-2xs">
        <span class="text-[11px] font-bold uppercase tracking-wider text-primary">Pendaftaran Anggota Baru</span>
        <h2 class="text-base font-black text-slate-900">${escapeHtml(cleanEmojiTitle(item.title))}</h2>
        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(item.body || '')}</p>
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col gap-2 text-xs">
          <div class="flex justify-between gap-3"><span class="text-slate-500">Nama Lengkap</span><span class="font-bold text-slate-900">${escapeHtml(reg.full_name || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">${escapeHtml(store.getAcademicLabels().student_id_label)}</span><span class="font-mono font-bold text-slate-900">${escapeHtml(reg.nim || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">No. WhatsApp</span><span class="font-mono font-semibold text-slate-800">${escapeHtml(reg.phone || '-')}</span></div>
          ${reg.email ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Email</span><span class="font-semibold text-slate-800">${escapeHtml(reg.email)}</span></div>` : ''}
          <div class="flex justify-between gap-3"><span class="text-slate-500">Status</span><span class="font-bold uppercase text-amber-700">${escapeHtml(reg.status || 'pending')}</span></div>
        </div>
        ${answers.length ? `
          <div class="flex flex-col gap-2 pt-1">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Jawaban Formulir</span>
            <div class="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              ${answers.map(a => `
                <div class="p-3 bg-white text-xs flex flex-col gap-0.5">
                  <span class="font-bold text-slate-500">${escapeHtml(a.label || 'Pertanyaan')}</span>
                  ${a.file_path
                    ? `<a href="${escapeHtml(sanitizeUrl(secureFileUrl(a.file_path)))}" target="_blank" rel="noopener noreferrer" class="font-bold text-primary hover:underline">${escapeHtml(a.file_name || 'Lihat Berkas Lampiran')}</a>`
                    : `<span class="font-semibold text-slate-800">${escapeHtml(a.answer_text || '-')}</span>`}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <a href="${escapeHtml(sanitizeUrl(item.action_url || '#/admin/anggota'))}"
         class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
        <i data-lucide="user-plus" class="w-4 h-4"></i>
        <span>Tinjau &amp; Verifikasi Pendaftar</span>
      </a>
    `;
  }

  // Fallback: Keamanan PIN / Pembaruan Jabatan / Status Keanggotaan
  return `
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-3 shadow-2xs">
      <div class="flex items-center gap-3">
        <div class="w-11 h-11 rounded-xl ${item.type === 'warning' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'} flex items-center justify-center shrink-0">
          <i data-lucide="${isPinNotif ? 'shield-alert' : 'user-check'}" class="w-5 h-5"></i>
        </div>
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Akun &amp; Keamanan Anggota</span>
          <h2 class="text-base font-black text-slate-900">${escapeHtml(cleanEmojiTitle(item.title))}</h2>
        </div>
      </div>

      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
        ${escapeHtml(item.body || '')}
      </div>

      ${summary ? `
        <div class="p-3.5 rounded-xl border border-slate-200/80 flex flex-col gap-2 text-xs">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Status Profil Terkini</span>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Nomor Anggota</span><span class="font-mono font-bold text-slate-900">${escapeHtml(summary.member_number || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Nama Lengkap</span><span class="font-bold text-slate-900">${escapeHtml(summary.full_name || '-')}</span></div>
          <div class="flex justify-between gap-3"><span class="text-slate-500">Jabatan Aktif</span><span class="font-bold text-primary">${escapeHtml(summary.jabatan || 'Anggota')}</span></div>
          ${summary.divisi ? `<div class="flex justify-between gap-3"><span class="text-slate-500">Divisi</span><span class="font-semibold text-slate-800">${escapeHtml(summary.divisi)}</span></div>` : ''}
          <div class="flex justify-between gap-3"><span class="text-slate-500">Status Akun</span><span class="font-bold uppercase text-emerald-700">${escapeHtml(summary.status || 'active')}</span></div>
        </div>
      ` : ''}
    </div>

    <a href="${escapeHtml(sanitizeUrl(item.action_url || (isPinNotif ? '#/anggota/pengaturan' : '#/anggota')))}"
       class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
      <i data-lucide="${isPinNotif ? 'key-round' : 'user'}" class="w-4 h-4"></i>
      <span>${isPinNotif ? 'Buka Pengaturan & Keamanan PIN' : 'Buka Pusat Anggota'}</span>
    </a>
  `;
}

function renderAnnouncementOrGeneralDetail(item) {
  const ann = item.announcement_detail;
  const tag = ann?.tag || item.type || 'Pemberitahuan';
  const content = ann?.content || item.body || '';
  const hasAction = item.action_url && item.action_url !== '#' && item.action_url !== '';

  return `
    <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-3.5 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200/70">
          ${escapeHtml(tag)}
        </span>
        <span class="text-[11px] text-slate-400 font-medium">${escapeHtml(formatDateTimeIndo(ann?.created_at || item.sent_at))}</span>
      </div>

      <h2 class="text-base sm:text-lg font-black text-slate-900 leading-snug">${escapeHtml(ann?.title || cleanEmojiTitle(item.title))}</h2>

      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
        ${escapeHtml(content)}
      </div>

      ${ann?.author_name ? `
        <div class="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
          <span class="text-slate-500">Diterbitkan oleh</span>
          <span class="font-bold text-slate-800">${escapeHtml(ann.author_name)}</span>
        </div>
      ` : ''}
    </div>

    ${hasAction ? `
      <a href="${escapeHtml(sanitizeUrl(item.action_url))}"
         class="w-full h-11 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
        <span>Buka Halaman Terkait</span>
        <i data-lucide="chevron-right" class="w-4 h-4"></i>
      </a>
    ` : ''}
  `;
}

function printOfficialReceiptFromNotif(item, org) {
  const orgName = org?.meta?.name || org?.meta?.shortName || 'Ormawa';
  const win = window.open('', '_blank', 'width=720,height=820');
  if (!win) {
    showToast('Izinkan pop-up di peramban untuk mencetak kwitansi', 'warning');
    return;
  }

  let receiptNo = '-';
  let payer = '-';
  let purpose = '-';
  let method = '-';
  let dateText = '-';
  let amount = 0;
  let verifier = '';

  if (item.order_detail) {
    const o = item.order_detail;
    receiptNo = o.receipt_no || o.order_code || '-';
    payer = `${o.buyer_name || '-'} (${o.buyer_phone || '-'})`;
    purpose = `Pembelian Merchandise #${o.order_code || o.id}`;
    method = o.payment_method || 'Transfer Bank / QRIS';
    dateText = formatDateTimeIndo(o.paid_at || o.created_at);
    amount = Number(o.total || 0);
  } else if (item.billing_detail) {
    const b = item.billing_detail;
    receiptNo = b.receipt_no || '-';
    payer = `${b.member_name || '-'} (${b.member_nim || b.member_number || '-'})`;
    purpose = `${b.billing_type_name || 'Iuran'}: ${b.label}`;
    method = b.payment_method || 'Transfer Bank / QRIS';
    dateText = formatDateTimeIndo(b.verified_at || b.paid_at);
    amount = Number(b.amount_paid || b.amount || 0);
    verifier = b.verified_by_name || '';
  }

  win.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Kwitansi - ${escapeHtml(receiptNo)}</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; padding: 28px; color: #0f172a; }
        .card { max-width: 560px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 16px; padding: 24px; }
        .head { background: #0f172a; color: #fff; padding: 18px; border-radius: 12px; margin-bottom: 18px; }
        .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 13px; gap: 12px; }
        .total { font-size: 18px; font-weight: 800; color: #059669; padding-top: 12px; display: flex; justify-content: space-between; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="head">
          <div style="font-size:11px;color:#34d399;font-weight:700;text-transform:uppercase;">Tanda Terima Pembayaran Sah</div>
          <div style="font-size:18px;font-weight:800;margin-top:4px;">${escapeHtml(orgName)}</div>
          <div style="font-size:12px;color:#cbd5e1;margin-top:8px;">No. Kwitansi: <strong style="color:#fde68a;">${escapeHtml(receiptNo)}</strong></div>
        </div>
        <div class="row"><span>Nama</span><strong>${escapeHtml(payer)}</strong></div>
        <div class="row"><span>Peruntukan</span><strong>${escapeHtml(purpose)}</strong></div>
        <div class="row"><span>Metode Pembayaran</span><strong>${escapeHtml(method)}</strong></div>
        <div class="row"><span>Waktu Pelunasan</span><strong>${escapeHtml(dateText)}</strong></div>
        ${verifier ? `<div class="row"><span>Diverifikasi Oleh</span><strong>${escapeHtml(verifier)}</strong></div>` : ''}
        <div class="row"><span>Status</span><strong style="color:#059669;">LUNAS</strong></div>
        <div class="total"><span>Total Pembayaran</span><span>Rp ${amount.toLocaleString('id-ID')}</span></div>
      </div>
      <script>window.onload = function(){ window.print(); setTimeout(function(){ window.close(); }, 400); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
}

export function renderNotificationDetailView(org, notifId, { scope = 'member' } = {}) {
  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-7 pt-4 lg:pt-6 pb-10 gap-4 lg:max-w-3xl lg:mx-auto" id="notification-detail-root" data-notif-id="${escapeHtml(notifId || '')}" data-scope="${escapeHtml(scope)}">
      <div id="notification-detail-content" class="flex flex-col gap-3.5">
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-8 text-center text-slate-400">
          <i data-lucide="loader-2" class="w-6 h-6 animate-spin mx-auto"></i>
          <p class="text-xs mt-2">Memuat rincian notifikasi...</p>
        </div>
      </div>
    </div>
  `;
}

export async function attachNotificationDetailListeners(org, notifId, { scope = 'member' } = {}) {
  const container = document.getElementById('notification-detail-content');
  if (!container) return;

  const isAdminScope = scope === 'admin';
  const apiClient = isAdminScope ? adminAuth : auth;

  if (!notifId) {
    container.innerHTML = `<div class="bg-white rounded-2xl border border-rose-200 p-6 text-center text-xs font-bold text-rose-700">ID notifikasi tidak ditemukan.</div>`;
    return;
  }

  try {
    const res = await apiClient.fetchApi(`api/index.php?action=notification-detail&id=${encodeURIComponent(notifId)}&scope=${encodeURIComponent(scope)}`);
    if (!res?.success || !res.notification) {
      container.innerHTML = `
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-6 text-center flex flex-col items-center gap-3">
          <i data-lucide="bell-off" class="w-8 h-8 text-slate-400"></i>
          <p class="text-xs font-bold text-slate-700">${escapeHtml(res?.message || 'Notifikasi tidak ditemukan atau akses ditolak.')}</p>
          <a href="${isAdminScope ? '#/admin/notifikasi' : '#/notifikasi'}" class="px-4 py-2 rounded-xl bg-primary text-primary-contrast text-xs font-bold">Kembali ke Daftar</a>
        </div>
      `;
      refreshIcons(container);
      return;
    }

    const item = res.notification;
    _currentNotif = item;

    let bodyHtml = '';
    if (item.order_detail) {
      bodyHtml = renderOrderDetail(item, org, isAdminScope);
    } else if (item.billing_detail) {
      bodyHtml = renderBillingDetail(item, isAdminScope);
    } else if (item.event_detail) {
      bodyHtml = renderEventDetail(item, isAdminScope);
    } else if (item.entity_type === 'profile' || item.profile_request_detail || item.registration_detail) {
      bodyHtml = renderProfileDetail(item, isAdminScope);
    } else {
      bodyHtml = renderAnnouncementOrGeneralDetail(item);
    }

    container.innerHTML = bodyHtml;
    refreshIcons(container);

    document.getElementById('btn-notif-print-receipt')?.addEventListener('click', () => {
      if (_currentNotif) printOfficialReceiptFromNotif(_currentNotif, org);
    });
  } catch (err) {
    console.error('Error loading notification detail:', err);
    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-rose-200 p-6 text-center text-xs font-bold text-rose-700">
        Gagal memuat rincian notifikasi dari server.
      </div>
    `;
  }
}
