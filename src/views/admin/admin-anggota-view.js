/**
 * Ormawa 2.0 - Admin Anggota View (#/admin/anggota)
 * Pendaftaran & Manajemen Anggota terpadu dengan Verifikasi Perubahan Data
 */
import { escapeHtml, getInitials, formatDateIndo, resolvePhotoUrl } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { bottomSheet } from '../../components/bottom-sheet.js';
import { refreshIcons } from '../../core/icons.js';
import { store } from '../../core/data-store.js';
import { renderEmptyState } from '../../components/empty-state.js';
import { renderListSkeleton } from '../../components/skeleton.js';
import { animateRollingNumber, animateLayoutChange, applyStagger } from '../../core/motion.js';

let _membersList = [];
let _activeTab = 'members'; // 'members' | 'verification'
let _verificationFilter = 'menunggu';
let _verificationRequests = [];

function formatRupiah(val) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(val || 0);
}

export function renderAdminAnggotaView() {
  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-7 pt-4 lg:pt-6 pb-20 lg:pb-10 gap-4 overflow-x-hidden" id="admin-anggota-root">

      <!-- TOP SEGMENTED NAVIGATION (DAFTAR ANGGOTA & VERIFIKASI DATA) -->
      <div class="grid grid-cols-2 p-1 bg-slate-100 rounded-2xl border border-slate-200/80 shadow-2xs w-full">
        <button type="button" id="tab-btn-members"
          class="tab-nav-btn py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${_activeTab === 'members' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}">
          <i data-lucide="users" class="w-3.5 h-3.5"></i>
          <span class="truncate">Daftar Anggota</span>
          <span id="admin-members-count-badge" class="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 shrink-0">0</span>
        </button>
        <button type="button" id="tab-btn-verification"
          class="tab-nav-btn py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${_activeTab === 'verification' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}">
          <i data-lucide="shield-check" class="w-3.5 h-3.5 text-primary"></i>
          <span class="truncate">Verifikasi Data</span>
          <span id="badge-count-pending-tab" class="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500 text-white shrink-0 hidden">0</span>
        </button>
      </div>

      <!-- ================= SECTION 1: DAFTAR ANGGOTA ================= -->
      <div id="section-members-container" class="flex flex-col gap-3.5 w-full min-w-0 ${_activeTab === 'members' ? '' : 'hidden'}">
        <!-- Search Bar -->
        <div class="relative lg:max-w-md">
          <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
            <i data-lucide="search" class="w-4 h-4"></i>
          </span>
          <input type="text" id="admin-member-search" placeholder="Cari nama, ${escapeHtml(store.getAcademicLabels().student_id_label)}, jabatan, atau ${escapeHtml(store.getAcademicLabels().major_label.toLowerCase())}..."
            class="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-xs sm:text-[13px] text-slate-900 transition shadow-2xs">
        </div>

        <!-- Member List Cards -->
        <div class="flex flex-col lg:grid lg:grid-cols-2 gap-2.5 lg:gap-3.5 w-full" id="admin-members-container">
          <div class="lg:col-span-2">${renderListSkeleton(4)}</div>
        </div>

        <!-- STICKY FAB STACK (EXPORT & TAMBAH ANGGOTA) -->
        <div class="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-40 flex flex-col items-center gap-3">
          <button type="button" id="btn-export-members"
            class="size-12 rounded-full bg-white text-slate-700 border border-slate-200 shadow-lg hover:bg-slate-50 hover:shadow-xl flex items-center justify-center active:scale-95 transition"
            aria-label="Export Data Anggota" title="Export Data Anggota (CSV)">
            <i data-lucide="download" class="w-5 h-5 text-primary"></i>
          </button>

          <a href="#/admin/anggota/tambah" id="btn-open-add-member"
            class="size-14 rounded-full bg-primary text-primary-contrast shadow-lg hover:shadow-xl flex items-center justify-center active:scale-95 transition"
            aria-label="Tambah Anggota" title="Tambah Anggota">
            <i data-lucide="user-plus" class="w-6 h-6"></i>
          </a>
        </div>
      </div>

      <!-- ================= SECTION 2: VERIFIKASI PERUBAHAN DATA ================= -->
      <div id="section-verification-container" class="flex flex-col gap-3.5 w-full min-w-0 ${_activeTab === 'verification' ? '' : 'hidden'}">
        
        <!-- Filter Pills Bar -->
        <div class="flex items-center justify-between gap-2 overflow-x-auto pb-1 w-full" style="scrollbar-width: none;">
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" data-vfilter="menunggu"
              class="vfilter-btn h-9 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 ${_verificationFilter === 'menunggu' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'}">
              <i data-lucide="clock" class="w-3.5 h-3.5"></i>
              <span>Menunggu ACC</span>
              <span id="badge-count-pending-filter" class="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono hidden">0</span>
            </button>
            <button type="button" data-vfilter="disetujui"
              class="vfilter-btn h-9 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 ${_verificationFilter === 'disetujui' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'}">
              <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-500"></i>
              <span>Disetujui</span>
            </button>
            <button type="button" data-vfilter="ditolak"
              class="vfilter-btn h-9 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 ${_verificationFilter === 'ditolak' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'}">
              <i data-lucide="x-circle" class="w-3.5 h-3.5 text-rose-500"></i>
              <span>Ditolak</span>
            </button>
            <button type="button" data-vfilter="all"
              class="vfilter-btn h-9 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 ${_verificationFilter === 'all' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'}">
              <i data-lucide="list" class="w-3.5 h-3.5"></i>
              <span>Semua</span>
            </button>
          </div>

          <button type="button" id="btn-refresh-verifikasi"
            class="size-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center active:scale-95 transition shrink-0"
            title="Muat Ulang Data">
            <i data-lucide="rotate-cw" class="w-4 h-4"></i>
          </button>
        </div>

        <!-- Verification Requests List -->
        <div id="verifikasi-requests-list" class="flex flex-col gap-3 min-h-[160px] w-full">
          ${renderListSkeleton(3)}
        </div>

      </div>

      <!-- MODAL TOLAK REQUEST -->
      <div id="modal-reject-request" class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[70] hidden flex items-center justify-center p-4">
        <div class="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl flex flex-col gap-4 animate-scale-up">
          <div class="flex items-center gap-3">
            <div class="size-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <i data-lucide="alert-circle" class="w-5 h-5"></i>
            </div>
            <div>
              <h3 class="font-extrabold text-slate-900 text-sm sm:text-base">Tolak Perubahan Data</h3>
              <p class="text-xs text-slate-500">Berikan catatan alasan penolakan</p>
            </div>
          </div>
          <input type="hidden" id="reject-request-id" value="">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Alasan Penolakan</label>
            <textarea id="reject-notes" rows="3" placeholder="Contoh: Bukti perubahan nama tidak sesuai identitas resmi"
              class="w-full p-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-primary resize-none"></textarea>
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" id="btn-cancel-reject" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition">Batal</button>
            <button type="button" id="btn-confirm-reject" class="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 active:scale-95 transition shadow-xs">Tolak Permintaan</button>
          </div>
        </div>
      </div>

    </div>
  `;
}

function renderMembersListCards(members) {
  if (!members || !members.length) {
    return `
      <div class="lg:col-span-2">
        ${renderEmptyState({
          icon: 'users',
          title: 'Tidak Ada Data Anggota',
          description: 'Belum ada anggota yang terdaftar atau sesuai dengan pencarian Anda.',
          actionText: 'Tambah Anggota',
          actionUrl: '#/admin/anggota/tambah',
          actionIcon: 'user-plus'
        })}
      </div>
    `;
  }

  return members.map(m => {
    const initials = getInitials(m.name || 'A');
    const unpaidCount = Number(m.unpaid_bills_count || 0);
    const totalCount = Number(m.total_bills_count || 0);
    const unpaidAmount = Number(m.total_tagihan_belum_lunas || 0);

    let billingBadge = '';
    if (totalCount === 0) {
      billingBadge = `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-500">
          <i data-lucide="wallet" class="w-3.5 h-3.5"></i>
          <span>Belum Ada Tagihan</span>
        </span>`;
    } else if (unpaidCount > 0) {
      billingBadge = `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <i data-lucide="alert-circle" class="w-3.5 h-3.5"></i>
          <span>Tagihan: ${formatRupiah(unpaidAmount)} (${unpaidCount} belum lunas)</span>
        </span>`;
    } else {
      billingBadge = `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
          <span>Semua Lunas (${totalCount} tagihan)</span>
        </span>`;
    }

    return `
      <div data-layout-id="member-${m.id}" class="bg-white rounded-2xl border border-slate-200/80 p-3.5 flex flex-col gap-3 shadow-2xs hover:border-slate-300 transition">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0 flex-1">
            <div class="size-11 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-2xs">
              ${m.photo_path ? `<img src="${escapeHtml(resolvePhotoUrl(m.photo_path))}" class="w-full h-full object-cover" onerror="this.onerror=null; this.parentElement.innerHTML='${escapeHtml(initials)}';">` : initials}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-sm font-bold text-slate-900 leading-snug truncate">${escapeHtml(m.name)}</span>
                ${m.status === 'pending' ? `
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                    <i data-lucide="clock" class="w-3 h-3"></i>
                    <span>Menunggu Verifikasi</span>
                  </span>
                ` : `
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${m.face_enrolled_at ? 'bg-primary/10 text-primary' : 'bg-slate-100 text-slate-500'}">
                    <i data-lucide="scan-face" class="w-3 h-3"></i>
                    <span>${m.face_enrolled_at ? 'Wajah Terdaftar' : 'Belum Wajah'}</span>
                  </span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${m.rfid_tag ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-400'}">
                    <i data-lucide="radio" class="w-3 h-3"></i>
                    <span>${m.rfid_tag ? 'RFID Aktif' : 'Belum RFID'}</span>
                  </span>
                `}
              </div>
              <div class="text-xs text-slate-500 font-mono mt-0.5">
                ${escapeHtml(m.id_label || m.id)} ${m.nim ? `· ${escapeHtml(m.nim)}` : ''}
              </div>
              <div class="text-xs text-primary font-bold mt-0.5 truncate">
                ${escapeHtml(m.jabatan || 'Anggota')}
              </div>
              ${m.divisi ? `
                <div class="text-xs text-slate-400 font-medium truncate flex items-center gap-1 mt-0.5">
                  <i data-lucide="git-branch" class="w-3 h-3"></i>
                  <span>${escapeHtml(m.divisi)}</span>
                </div>
              ` : ''}
            </div>
          </div>
        </div>

        <!-- Tagihan & Aksi -->
        <div class="pt-2 border-t border-slate-100 flex flex-col gap-2">
          <div class="flex items-center gap-1.5">
            ${billingBadge}
          </div>

          <div class="flex items-center justify-between gap-2">
            <button type="button" class="btn-delete-member p-1.5 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center justify-center active:scale-95 transition shrink-0"
              data-id="${escapeHtml(m.id)}" data-name="${escapeHtml(m.name)}" title="Hapus Anggota" aria-label="Hapus Anggota">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>

            <div class="flex items-center gap-1.5 shrink-0 ml-auto">
              ${m.status === 'pending' ? `
                <button type="button" class="btn-approve-member px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 active:scale-95 transition"
                  data-id="${escapeHtml(m.id)}" data-name="${escapeHtml(m.name)}" title="Setujui pendaftaran">
                  <i data-lucide="check" class="w-3.5 h-3.5"></i>
                  <span>Setujui</span>
                </button>
              ` : ''}

              <button type="button" class="btn-detail-tagihan px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition"
                data-id="${escapeHtml(m.id)}" title="Lihat rincian tagihan">
                <i data-lucide="receipt" class="w-3.5 h-3.5 text-primary"></i>
                <span>Detail Tagihan</span>
              </button>

              <a href="#/admin/anggota/edit/${escapeHtml(m.id)}" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition"
                title="Edit Data Anggota">
                <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                <span>Edit</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderMemberBillsBottomSheet(member) {
  const bills = member.bills || [];
  const unpaidCount = Number(member.unpaid_bills_count || 0);
  const unpaidAmount = Number(member.total_tagihan_belum_lunas || 0);
  const paidAmount = Number(member.total_tagihan_lunas || 0);

  return `
    <div class="flex flex-col gap-4 text-slate-800">
      <!-- Member Identity Header -->
      <div class="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
        <div class="size-11 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
          ${member.photo_path ? `<img src="${escapeHtml(resolvePhotoUrl(member.photo_path))}" class="w-full h-full object-cover" onerror="this.onerror=null; this.parentElement.innerHTML='${escapeHtml(getInitials(member.name || 'A'))}';">` : getInitials(member.name || 'A')}
        </div>
        <div class="min-w-0 flex-1">
          <h4 class="text-sm font-extrabold text-slate-900 leading-snug truncate">${escapeHtml(member.name)}</h4>
          <p class="text-xs text-slate-500 font-mono">${escapeHtml(member.id_label || member.id)} ${member.nim ? `· ${escapeHtml(member.nim)}` : ''}</p>
          <p class="text-xs font-bold text-primary truncate mt-0.5">${escapeHtml(member.jabatan || 'Anggota')}</p>
          ${member.divisi ? `<p class="text-xs text-slate-400 font-medium truncate mt-0.5"><i data-lucide="git-branch" class="w-3 h-3 inline mr-1"></i>${escapeHtml(member.divisi)}</p>` : ''}
        </div>
      </div>

      <!-- Ringkasan Keuangan -->
      <div class="grid grid-cols-2 gap-2.5">
        <div class="p-3 rounded-xl bg-rose-50 border border-rose-100 flex flex-col">
          <span class="text-xs font-bold text-rose-600 uppercase tracking-wider">Belum Lunas</span>
          <span class="text-base font-black text-rose-800 mt-1">${formatRupiah(unpaidAmount)}</span>
          <span class="text-xs text-rose-600 font-medium">${unpaidCount} item menunggu</span>
        </div>
        <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-100 flex flex-col">
          <span class="text-xs font-bold text-emerald-600 uppercase tracking-wider">Sudah Lunas</span>
          <span class="text-base font-black text-emerald-800 mt-1">${formatRupiah(paidAmount)}</span>
          <span class="text-xs text-emerald-600 font-medium">${bills.length - unpaidCount} item selesai</span>
        </div>
      </div>

      <!-- Daftar Tagihan -->
      <div class="flex flex-col gap-2 mt-1">
        <span class="text-xs font-bold uppercase tracking-wider text-slate-500">Rincian Daftar Tagihan</span>

        ${bills.length === 0 ? `
          <div class="py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-400">
            <i data-lucide="wallet" class="w-8 h-8 mx-auto text-slate-300"></i>
            <p class="text-xs font-semibold mt-2">Belum ada catatan tagihan untuk anggota ini</p>
          </div>
        ` : bills.map((b) => {
          const isLunas = b.status === 'lunas';
          return `
            <div class="p-3 rounded-xl border ${isLunas ? 'border-slate-200 bg-white' : 'border-amber-200 bg-amber-50/40'} flex flex-col gap-1.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-bold text-slate-900 leading-snug truncate">${escapeHtml(b.label)}</p>
                  <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(b.type_name)}</p>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${isLunas ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                  ${isLunas ? 'Lunas' : 'Belum Lunas'}
                </span>
              </div>
              <div class="flex items-center justify-between text-xs pt-1 border-t border-slate-100/80 mt-1">
                <span class="text-xs text-slate-400">Jatuh tempo: ${escapeHtml(formatDateIndo(b.due_date) || b.due_date || '-')}</span>
                <span class="font-bold ${isLunas ? 'text-slate-800' : 'text-rose-600'}">${formatRupiah(b.amount)}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Navigasi ke Kas / Tagihan -->
      <div class="mt-2 pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
        <a href="#/admin/kas" class="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold text-center transition">
          <i data-lucide="wallet" class="w-3.5 h-3.5 inline mr-1"></i> Ke Menu Kas
        </a>
        <a href="#/admin/tagihan" class="flex-1 py-2.5 rounded-xl bg-primary text-primary-contrast text-xs font-bold text-center transition">
          <i data-lucide="plus-circle" class="w-3.5 h-3.5 inline mr-1"></i> Buat Tagihan
        </a>
      </div>
    </div>
  `;
}

function getProfileRequestDiffRows(r) {
  const acad = store.getAcademicLabels();
  const defs = [
    { label: 'Nama Lengkap', before: r.current_name, after: r.requested_name },
    { label: acad.student_id_label, before: r.current_nim, after: r.requested_nim },
    { label: acad.faculty_label, before: r.current_faculty, after: r.requested_faculty },
    { label: acad.major_label, before: r.current_major, after: r.requested_major },
    { label: acad.batch_label, before: r.current_year ? String(r.current_year) : '', after: r.requested_year ? String(r.requested_year) : '', numeric: true },
    { label: 'Email', before: r.current_email, after: r.requested_email },
    { label: 'WhatsApp', before: r.current_phone, after: r.requested_phone }
  ];
  return defs
    .filter(d => d.before || d.after)
    .map(d => {
      const changed = Boolean(d.after) && (d.numeric ? Number(d.after) !== Number(d.before || 0) : d.after !== (d.before || ''));
      return {
        label: d.label,
        before: d.before || '-',
        after: d.after || d.before || '-',
        changed
      };
    });
}

function renderVerificationList(requests) {
  if (!requests || requests.length === 0) {
    const emptyMessages = {
      menunggu: 'Semua permintaan perubahan data anggota sudah ditinjau.',
      disetujui: 'Belum ada riwayat perubahan data yang disetujui.',
      ditolak: 'Belum ada riwayat perubahan data yang ditolak.',
      all: 'Belum ada riwayat permintaan perubahan data anggota.'
    };
    const subMsg = emptyMessages[_verificationFilter] || 'Tidak ada data permintaan.';

    return `
      <div class="p-10 rounded-2xl bg-white border border-slate-200 text-center flex flex-col items-center justify-center gap-2 shadow-2xs w-full">
        <div class="size-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl">
          <i data-lucide="shield-check" class="w-6 h-6"></i>
        </div>
        <h3 class="font-bold text-slate-800 text-sm">Tidak Ada Permintaan</h3>
        <p class="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">${subMsg}</p>
      </div>
    `;
  }

  return requests.map(r => {
    const isPending = r.status === 'menunggu';
    const isApproved = r.status === 'disetujui';

    const statusBadge = isPending
      ? `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1 shrink-0"><i data-lucide="clock" class="w-3.5 h-3.5"></i> Menunggu ACC</span>`
      : isApproved
      ? `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1 shrink-0"><i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> Disetujui</span>`
      : `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1 shrink-0"><i data-lucide="x-circle" class="w-3.5 h-3.5"></i> Ditolak</span>`;

    const changedFields = getProfileRequestDiffRows(r).filter(f => f.changed);

    return `
      <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col gap-3 transition hover:border-slate-300 w-full">
        
        <!-- Header Card -->
        <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div class="flex items-center gap-3 min-w-0">
            <div class="size-10 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
              ${escapeHtml((r.member_number || 'M').substring(0, 4))}
            </div>
            <div class="min-w-0">
              <div class="font-bold text-slate-900 text-sm truncate leading-snug">${escapeHtml(r.current_name || 'Anggota')}</div>
              <div class="text-xs text-slate-400 font-mono mt-0.5 truncate">
                ID: ${escapeHtml(r.member_number || '-')} ${r.nim ? `· ${escapeHtml(store.getAcademicLabels().student_id_label)}: ${escapeHtml(r.nim)}` : ''}
              </div>
            </div>
          </div>
          <div>${statusBadge}</div>
        </div>

        <!-- Ringkasan Perubahan & Tombol Modal Before/After -->
        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${changedFields.length > 0 ? changedFields.map(f => `
                <span class="px-2 py-0.5 rounded-md text-[11px] font-bold bg-primary/10 text-primary">${escapeHtml(f.label)}</span>
              `).join('') : `<span class="text-xs text-slate-400">Tidak ada perubahan terdeteksi</span>`}
            </div>
            <button type="button" class="btn-detail-req h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 transition active:scale-95 shrink-0"
              data-id="${r.id}">
              <i data-lucide="eye" class="w-3.5 h-3.5"></i>
              <span>Lihat Before / After</span>
            </button>
          </div>
          <span class="text-[11px] text-slate-400">Diajukan: ${escapeHtml(r.created_at || '-')}</span>
        </div>

        ${r.admin_notes ? `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 flex items-start gap-1.5">
            <i data-lucide="info" class="w-4 h-4 text-slate-400 shrink-0 mt-0.5"></i>
            <span><strong>Catatan (${escapeHtml(r.reviewer_name || 'Admin')}):</strong> ${escapeHtml(r.admin_notes)}</span>
          </div>
        ` : ''}

        ${isPending ? `
          <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
            <button type="button" class="btn-reject-req h-9 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs flex items-center gap-1.5 transition active:scale-95"
              data-id="${r.id}">
              <i data-lucide="x" class="w-3.5 h-3.5"></i>
              <span>Tolak</span>
            </button>
            <button type="button" class="btn-approve-req h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-xs"
              data-id="${r.id}" data-name="${escapeHtml(r.requested_name || r.current_name)}">
              <i data-lucide="check" class="w-3.5 h-3.5"></i>
              <span>Setujui (ACC)</span>
            </button>
          </div>
        ` : ''}

      </div>
    `;
  }).join('');
}

export async function attachAdminAnggotaListeners() {
  const container = document.getElementById('admin-members-container');
  const countBadge = document.getElementById('admin-members-count-badge');
  const searchInput = document.getElementById('admin-member-search');
  const vListContainer = document.getElementById('verifikasi-requests-list');
  const rejectModal = document.getElementById('modal-reject-request');
  const rejectIdInput = document.getElementById('reject-request-id');
  const rejectNotesInput = document.getElementById('reject-notes');
  const confirmRejectBtn = document.getElementById('btn-confirm-reject');
  const cancelRejectBtn = document.getElementById('btn-cancel-reject');

  // Check URL hash for tab hint
  const currentHash = window.location.hash || '';
  if (currentHash.includes('verifikasi')) {
    _activeTab = 'verification';
  }

  // Segmented Tabs Switching
  const tabBtnMembers = document.getElementById('tab-btn-members');
  const tabBtnVerification = document.getElementById('tab-btn-verification');
  const sectionMembers = document.getElementById('section-members-container');
  const sectionVerification = document.getElementById('section-verification-container');

  const updateTabUI = () => {
    if (_activeTab === 'members') {
      tabBtnMembers?.classList.add('bg-white', 'text-slate-900', 'shadow-xs');
      tabBtnMembers?.classList.remove('text-slate-500');
      tabBtnVerification?.classList.remove('bg-white', 'text-slate-900', 'shadow-xs');
      tabBtnVerification?.classList.add('text-slate-500');
      sectionMembers?.classList.remove('hidden');
      sectionVerification?.classList.add('hidden');
    } else {
      tabBtnVerification?.classList.add('bg-white', 'text-slate-900', 'shadow-xs');
      tabBtnVerification?.classList.remove('text-slate-500');
      tabBtnMembers?.classList.remove('bg-white', 'text-slate-900', 'shadow-xs');
      tabBtnMembers?.classList.add('text-slate-500');
      sectionVerification?.classList.remove('hidden');
      sectionMembers?.classList.add('hidden');
      loadVerificationRequests();
    }
    refreshIcons();
  };

  tabBtnMembers?.addEventListener('click', () => {
    _activeTab = 'members';
    updateTabUI();
  });

  tabBtnVerification?.addEventListener('click', () => {
    _activeTab = 'verification';
    updateTabUI();
  });

  // Verification Filter Buttons
  document.querySelectorAll('.vfilter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _verificationFilter = btn.dataset.vfilter || 'menunggu';
      document.querySelectorAll('.vfilter-btn').forEach(b => {
        const isAct = b.dataset.vfilter === _verificationFilter;
        b.classList.toggle('bg-primary', isAct);
        b.classList.toggle('text-primary-contrast', isAct);
        b.classList.toggle('shadow-2xs', isAct);
        b.classList.toggle('bg-white', !isAct);
        b.classList.toggle('text-slate-600', !isAct);
        b.classList.toggle('border', !isAct);
        b.classList.toggle('border-slate-200', !isAct);
      });
      loadVerificationRequests();
    });
  });

  document.getElementById('btn-refresh-verifikasi')?.addEventListener('click', () => {
    loadVerificationRequests();
  });

  const loadVerificationRequests = async () => {
    if (!vListContainer) return;
    vListContainer.innerHTML = `
      <div class="p-10 text-center text-slate-400 bg-white rounded-2xl border border-slate-200 flex flex-col items-center justify-center gap-2">
        <i data-lucide="loader-2" class="w-6 h-6 animate-spin text-primary"></i>
        <span class="text-xs">Memuat data verifikasi...</span>
      </div>
    `;
    refreshIcons();

    try {
      const res = await adminAuth.fetchApi(`api/index.php?action=admin-profile-requests&status=${_verificationFilter}`);
      _verificationRequests = res?.requests || [];

      // Check total pending count
      const pendingRes = await adminAuth.fetchApi('api/index.php?action=admin-profile-requests&status=menunggu');
      const pendingCount = (pendingRes?.requests || []).length;

      const badgeTab = document.getElementById('badge-count-pending-tab');
      const badgeFilter = document.getElementById('badge-count-pending-filter');
      if (badgeTab) {
        if (pendingCount > 0) {
          badgeTab.textContent = pendingCount;
          badgeTab.classList.remove('hidden');
        } else {
          badgeTab.classList.add('hidden');
        }
      }
      if (badgeFilter) {
        if (pendingCount > 0) {
          badgeFilter.textContent = pendingCount;
          badgeFilter.classList.remove('hidden');
        } else {
          badgeFilter.classList.add('hidden');
        }
      }

      vListContainer.innerHTML = renderVerificationList(_verificationRequests);
      refreshIcons();
      bindVerificationActions();
    } catch (e) {
      vListContainer.innerHTML = `
        <div class="p-8 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-center text-xs flex flex-col items-center gap-2">
          <i data-lucide="alert-triangle" class="w-6 h-6 text-rose-600"></i>
          <span>Gagal memuat permintaan verifikasi: ${escapeHtml(e.message)}</span>
        </div>
      `;
      refreshIcons();
    }
  };

  const handleApproveRequest = async (id, name, btn, { skipConfirm = false } = {}) => {
    if (!skipConfirm && !(await showConfirmModal({ title: 'Setujui Perubahan Data', message: `Setujui (ACC) perubahan data untuk ${name}?\nData profil anggota akan langsung diperbarui.`, confirmText: 'Setujui', variant: 'primary' }))) {
      return false;
    }
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Memproses...';
    }
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-approve-profile-request', {
        method: 'POST',
        body: JSON.stringify({ request_id: id, decision: 'approve' })
      });
      if (res?.success) {
        showToast(res.message || 'Perubahan data berhasil disetujui!', 'success');
        loadVerificationRequests();
        loadMembers();
        return true;
      }
      showToast(res?.message || 'Gagal menyetujui permintaan', 'error');
    } catch (e) {
      showToast(e.message || 'Terjadi kesalahan sistem', 'error');
    }
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5"></i> <span>Setujui (ACC)</span>';
      refreshIcons();
    }
    return false;
  };

  const openRejectPrompt = (id) => {
    if (rejectIdInput) rejectIdInput.value = id;
    if (rejectNotesInput) rejectNotesInput.value = '';
    rejectModal?.classList.remove('hidden');
  };

  const openComparisonModal = (reqId) => {
    const r = _verificationRequests.find(item => String(item.id) === String(reqId));
    if (!r) return;

    const rows = getProfileRequestDiffRows(r);

    const isPending = r.status === 'menunggu';
    bottomSheet.open({
      title: 'Detail Perubahan Data (Before / After)',
      content: `
        <div class="flex flex-col gap-3.5 pb-2">
          <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 text-sm truncate">${escapeHtml(r.current_name || 'Anggota')}</div>
              <div class="text-xs text-slate-400 font-mono">ID: ${escapeHtml(r.member_number || '-')}</div>
            </div>
            <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(r.created_at || '-')}</span>
          </div>

          <div class="flex flex-col gap-2.5">
            ${rows.map(row => `
              <div class="p-3 rounded-xl border ${row.changed ? 'bg-primary/5 border-primary/25' : 'bg-slate-50 border-slate-100'} flex flex-col gap-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-bold uppercase tracking-wider ${row.changed ? 'text-primary' : 'text-slate-400'}">${escapeHtml(row.label)}</span>
                  ${row.changed ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary text-primary-contrast">Diubah</span>` : `<span class="text-[10px] text-slate-400">Tetap</span>`}
                </div>
                ${row.changed ? `
                  <div class="text-xs text-slate-500 break-words">
                    <span class="text-slate-400">Sebelum:</span>
                    <span class="line-through">${escapeHtml(row.before)}</span>
                  </div>
                  <div class="text-xs text-slate-900 font-bold break-words">
                    <span class="text-primary font-semibold">Sesudah:</span>
                    <span>${escapeHtml(row.after)}</span>
                  </div>
                ` : `
                  <div class="text-xs text-slate-700 font-medium break-words">${escapeHtml(row.before)}</div>
                `}
              </div>
            `).join('')}
          </div>

          ${isPending ? `
            <div class="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button type="button" id="modal-btn-reject-req" class="h-10 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs flex items-center gap-1.5 transition active:scale-95">
                <i data-lucide="x" class="w-4 h-4"></i>
                <span>Tolak</span>
              </button>
              <button type="button" id="modal-btn-approve-req" class="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-xs">
                <i data-lucide="check" class="w-4 h-4"></i>
                <span>Setujui (ACC)</span>
              </button>
            </div>
          ` : ''}
        </div>
      `
    });

    if (isPending) {
      setTimeout(() => {
        const modalApprove = document.getElementById('modal-btn-approve-req');
        const modalReject = document.getElementById('modal-btn-reject-req');
        modalReject?.addEventListener('click', () => {
          bottomSheet.close();
          openRejectPrompt(r.id);
        });
        modalApprove?.addEventListener('click', async () => {
          const ok = await handleApproveRequest(r.id, r.requested_name || r.current_name, modalApprove, { skipConfirm: true });
          if (ok) bottomSheet.close();
        });
      }, 30);
    }
  };

  const bindVerificationActions = () => {
    vListContainer.querySelectorAll('.btn-detail-req').forEach(btn => {
      btn.addEventListener('click', () => {
        openComparisonModal(btn.getAttribute('data-id'));
      });
    });

    vListContainer.querySelectorAll('.btn-approve-req').forEach(btn => {
      btn.addEventListener('click', () => {
        handleApproveRequest(btn.getAttribute('data-id'), btn.getAttribute('data-name'), btn);
      });
    });

    vListContainer.querySelectorAll('.btn-reject-req').forEach(btn => {
      btn.addEventListener('click', () => {
        openRejectPrompt(btn.getAttribute('data-id'));
      });
    });
  };

  cancelRejectBtn?.addEventListener('click', () => {
    rejectModal?.classList.add('hidden');
  });

  confirmRejectBtn?.addEventListener('click', async () => {
    const id = rejectIdInput?.value;
    const notes = rejectNotesInput?.value.trim();

    if (!id) return;
    confirmRejectBtn.disabled = true;
    confirmRejectBtn.innerHTML = 'Menolak...';

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-approve-profile-request', {
        method: 'POST',
        body: JSON.stringify({ request_id: id, decision: 'reject', notes })
      });
      if (res?.success) {
        showToast(res.message || 'Permintaan berhasil ditolak', 'success');
        rejectModal?.classList.add('hidden');
        loadVerificationRequests();
      } else {
        showToast(res?.message || 'Gagal menolak permintaan', 'error');
      }
    } catch (e) {
      showToast(e.message || 'Terjadi kesalahan', 'error');
    } finally {
      confirmRejectBtn.disabled = false;
      confirmRejectBtn.innerHTML = 'Tolak Permintaan';
    }
  });

  const loadMembers = async () => {
    try {
      const res = await fetch('api/index.php?action=admin-members', {
        headers: { 'Authorization': `Bearer ${adminAuth.getToken()}`, 'X-Auth-Token': adminAuth.getToken() }
      });
      const data = await res.json();
      _membersList = data.members || [];
      if (countBadge) animateRollingNumber(countBadge, _membersList.length, { startValue: 0 });
      if (container) {
        container.innerHTML = renderMembersListCards(_membersList);
        applyStagger(container, '[data-layout-id]', { delayStep: 45, maxItems: 14 });
      }
      refreshIcons();
      bindMemberActionButtons();
    } catch (err) {
      if (container) container.innerHTML = `<div class="p-4 text-center text-rose-500 text-xs">Gagal memuat data anggota</div>`;
    }
  };

  const bindMemberActionButtons = () => {
    document.querySelectorAll('.btn-approve-member').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const name = btn.dataset.name || 'anggota';
        if (!(await showConfirmModal({ title: 'Setujui Pendaftaran', message: `Setujui pendaftaran ${name}? Anggota ini akan aktif dan dapat masuk ke aplikasi.`, confirmText: 'Setujui', variant: 'primary' }))) return;

        try {
          const res = await adminAuth.fetchApi('api/index.php?action=admin-member-update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, status: 'active' })
          });
          if (res?.success) {
            showToast(`Pendaftaran ${name} berhasil disetujui!`, 'success');
            loadMembers();
          } else {
            showToast(res?.message || 'Gagal menyetujui pendaftaran', 'error');
          }
        } catch (err) {
          showToast('Terjadi kesalahan jaringan', 'error');
        }
      });
    });

    document.querySelectorAll('.btn-detail-tagihan').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const member = _membersList.find(m => String(m.id) === String(id));
        if (member) {
          bottomSheet.open({
            title: `Rincian Tagihan`,
            content: renderMemberBillsBottomSheet(member)
          });
          refreshIcons();
        }
      });
    });

    document.querySelectorAll('.btn-delete-member').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const name = btn.dataset.name || 'anggota ini';
        const confirmed = await showConfirmModal({
          title: 'Hapus Anggota',
          message: `Apakah Anda yakin ingin menghapus "${name}"?\n\nJabatan struktur, keanggotaan panitia aktif, sesi login, kartu RFID, dan tagihan yang belum lunas akan dibersihkan. Jika anggota memiliki riwayat presensi atau transaksi lunas, data historis tersebut akan tetap diarsipkan dengan aman.`,
          confirmText: 'Hapus Anggota',
          variant: 'danger'
        });
        if (!confirmed) return;

        btn.disabled = true;
        try {
          const res = await adminAuth.fetchApi('api/index.php?action=admin-member-delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
          });
          if (res?.success) {
            showToast(res.message || `Anggota ${name} berhasil dihapus`, 'success');
            await loadMembers();
          } else {
            showToast(res?.message || 'Gagal menghapus anggota', 'error');
            btn.disabled = false;
          }
        } catch (err) {
          showToast(err.message || 'Terjadi kesalahan jaringan', 'error');
          btn.disabled = false;
        }
      });
    });
  };

  searchInput?.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    const filtered = _membersList.filter(m =>
      (m.name || '').toLowerCase().includes(q) ||
      (m.nim || '').toLowerCase().includes(q) ||
      (m.id_label || '').toLowerCase().includes(q) ||
      (String(m.id) || '').toLowerCase().includes(q) ||
      (m.jabatan || '').toLowerCase().includes(q) ||
      (m.faculty || '').toLowerCase().includes(q) ||
      (m.major || '').toLowerCase().includes(q) ||
      (m.rfid_tag || '').toLowerCase().includes(q)
    );
    if (container) {
      animateLayoutChange(container, () => {
        container.innerHTML = renderMembersListCards(filtered);
      }, '[data-layout-id]');
    }
    refreshIcons();
    bindMemberActionButtons();
  });

  const exportBtn = document.getElementById('btn-export-members');
  exportBtn?.addEventListener('click', async () => {
    if (exportBtn.disabled) return;
    exportBtn.disabled = true;
    const origHtml = exportBtn.innerHTML;
    exportBtn.innerHTML = '<i data-lucide="loader-2" class="w-5 h-5 text-primary animate-spin"></i>';
    refreshIcons();

    try {
      const token = adminAuth.getToken();
      const res = await fetch('api/index.php?action=admin-export-members-csv', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Auth-Token': token
        }
      });
      if (!res.ok) {
        let msg = 'Gagal mengekspor data anggota';
        try {
          const errJson = await res.json();
          if (errJson?.message) msg = errJson.message;
        } catch {}
        throw new Error(msg);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
      a.href = url;
      a.download = `data_anggota_${stamp}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Data anggota berhasil diekspor!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengekspor data anggota', 'error');
    } finally {
      exportBtn.disabled = false;
      exportBtn.innerHTML = origHtml;
      refreshIcons();
    }
  });

  updateTabUI();
  await loadMembers();
  // Also prefetch pending count for badge
  try {
    const pendingRes = await adminAuth.fetchApi('api/index.php?action=admin-profile-requests&status=menunggu');
    const pendingCount = (pendingRes?.requests || []).length;
    const badgeTab = document.getElementById('badge-count-pending-tab');
    if (badgeTab && pendingCount > 0) {
      badgeTab.textContent = pendingCount;
      badgeTab.classList.remove('hidden');
    }
  } catch (e) {
    // Ignore error
  }
}
