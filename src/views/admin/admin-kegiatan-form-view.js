/**
 * Ormawa 2.0 - Admin Buat / Edit Kegiatan View (Dedicated Page)
 * Rute: #/admin/kegiatan/tambah | #/admin/kegiatan/edit/:id
 */
import { escapeHtml, formatRibuan, parseRibuan } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';

let _editingEventId = null;

export function renderAdminKegiatanFormView(org, { id = null } = {}) {
  _editingEventId = id ? String(id) : null;
  const isEdit = !!_editingEventId;
  const title = isEdit ? 'Edit Data Kegiatan' : 'Buat Kegiatan Baru';

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-kegiatan-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-event" class="flex flex-col gap-5">
          <input type="hidden" id="form-event-id" value="${_editingEventId || ''}">

          <!-- CARD 1: INFORMASI UTAMA ACARA -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Informasi & Jadwal Kegiatan</span>

            <!-- JUDUL ACARA -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-title">Judul Acara / Program Kerja *</label>
              <input type="text" id="form-ev-title" required placeholder="Contoh: Seminar Nasional Kepemimpinan & Inovasi 2026"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <!-- KATEGORI KEGIATAN: PROKER VS KEGIATAN BIASA -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1">Kategori Kegiatan *</label>
              ${renderCustomDropdown({
                id: 'form-ev-category',
                value: 'kegiatan',
                icon: 'bi-tags-fill',
                options: [
                  { value: 'kegiatan', label: 'Kegiatan (Jabatan Pengurus Ormawa)', icon: 'bi-calendar-event' },
                  { value: 'proker', label: 'Program Kerja (Kepanitiaan & Portofolio)', icon: 'bi-diagram-3-fill' },
                  { value: 'internal', label: 'Kegiatan Internal (Hanya Anggota/Admin)', icon: 'bi-calendar-event' }
                ]
              })}
              <div class="mt-1.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2" id="category-help-box">
                <i data-lucide="info" class="text-primary text-xs shrink-0 mt-0.5"></i>
                <span id="category-help-desc">Kegiatan: Tanpa struktur panitia. Saat presensi, jabatan anggota dicatat sesuai struktur organisasi resmi.</span>
              </div>
            </div>

            <!-- TANGGAL & LOKASI -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-date">Tanggal Pelaksanaan *</label>
                <input type="date" id="form-ev-date" required value="${new Date().toISOString().slice(0, 10)}"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-location">Lokasi / Tempat *</label>
                <input type="text" id="form-ev-location" required placeholder="Contoh: Aula Rektorat / Zoom Meeting"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- JAM PELAKSANAAN -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-start-time">Jam Mulai *</label>
                <input type="time" id="form-ev-start-time" required
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-end-time">Jam Selesai <span class="font-normal text-slate-400">(Opsional)</span></label>
                <input type="time" id="form-ev-end-time"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- JENIS TIKET & BIAYA -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1">Jenis Tiket</label>
                ${renderCustomDropdown({
                  id: 'form-ev-type',
                  value: 'gratis',
                  icon: 'bi-ticket-perforated',
                  options: [
                    { value: 'gratis', label: 'Gratis (Free Entry)', icon: 'bi-gift' },
                    { value: 'berbayar', label: 'Berbayar / HTM', icon: 'bi-cash-coin' }
                  ]
                })}
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-price">Biaya Pendaftaran / HTM (Rp)</label>
                <input type="text" inputmode="numeric" data-format-ribuan id="form-ev-price" value="0" placeholder="0"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>

            <!-- KUOTA & APPROVAL -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-capacity">Kuota Peserta (Kosong = Tanpa Batas)</label>
                <input type="number" min="0" id="form-ev-capacity" placeholder="Contoh: 100"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
              <div class="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 mt-auto">
                <input type="checkbox" id="form-ev-require-approval" class="w-4 h-4 accent-primary rounded">
                <label for="form-ev-require-approval" class="text-xs font-bold text-slate-700 cursor-pointer">
                  Event Gratis Butuh Persetujuan Panitia
                  <span class="block text-[10px] font-normal text-slate-500">Jika tidak dicentang, QR Tiket langsung terbit otomatis</span>
                </label>
              </div>
            </div>

            <!-- DESKRIPSI KEGIATAN -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-desc">Deskripsi & Rincian Kegiatan</label>
              <textarea id="form-ev-desc" rows="4" placeholder="Jelaskan tujuan, pembicara/narasumber, benefit peserta (sertifikat, relasi, konsumsi), dll..."
                class="w-full p-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition leading-relaxed"></textarea>
            </div>
          </div>

          <!-- CARD 2: SPONSOR & TAUTAN -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Sponsor & Media Partner</span>

            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-ev-sponsors">URL Logo Sponsor (Pisahkan Koma)</label>
              <input type="text" id="form-ev-sponsors" placeholder="https://domain.com/logo1.png, https://domain.com/logo2.png"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              <p class="text-[11px] text-slate-400 mt-1">Logo sponsor akan ditampilkan di kartu dan halaman publik kegiatan.</p>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/kegiatan" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-event-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="calendar-check" class="text-base"></i>
              <span class="truncate">${isEdit ? 'Perbarui Kegiatan' : 'Simpan Kegiatan'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export async function attachAdminKegiatanFormListeners() {
  initCustomDropdowns(document);
  const form = document.getElementById('form-admin-event');
  const catInput = document.getElementById('form-ev-category');
  const catHelpDesc = document.getElementById('category-help-desc');

  const updateCategoryHelp = (val) => {
    if (!catHelpDesc) return;
    if (val === 'proker') {
      catHelpDesc.textContent = 'Program Kerja: Memiliki struktur kepanitiaan baru. Anggota yang terdaftar sebagai panitia akan dicatat dengan jabatannya (mis: Ketua Pelaksana, Sie Acara) dan otomatis masuk ke portofolio rekam jejak anggota. Anggota non-panitia dicatat sebagai Peserta.';
    } else if (val === 'internal') {
      catHelpDesc.textContent = 'Kegiatan Internal: Hanya tampil untuk anggota & admin di panel dashboard. Tidak ada form pendaftaran publik dan tiket. Cocok untuk rapat internal, koordinasi, atau pelatihan tertutup.';
    } else {
      catHelpDesc.textContent = 'Kegiatan: Tanpa kepanitiaan terpisah. Saat presensi, jabatan anggota dicatat sesuai struktur resmi organisasi saat ini.';
    }
  };

  // Observe category dropdown value change
  const catDropdown = document.querySelector('[data-dropdown-id="form-ev-category"]');
  const ticketFields = document.getElementById('form-ev-type')?.closest('.grid');
  const capacityField = document.getElementById('form-ev-capacity')?.closest('.grid');

  const toggleTicketFields = (val) => {
    if (val === 'internal') {
      if (ticketFields) ticketFields.classList.add('hidden');
      if (capacityField) capacityField.classList.add('hidden');
    } else {
      if (ticketFields) ticketFields.classList.remove('hidden');
      if (capacityField) capacityField.classList.remove('hidden');
    }
  };

  if (catDropdown) {
    catDropdown.querySelectorAll('[data-dropdown-value]').forEach(opt => {
      opt.addEventListener('click', () => {
        updateCategoryHelp(opt.dataset.dropdownValue);
        toggleTicketFields(opt.dataset.dropdownValue);
      });
    });
  }

  if (_editingEventId) {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-events');
      const found = res?.events?.find(e => String(e.id) === String(_editingEventId));
      if (found) {
        document.getElementById('form-ev-title').value = found.title || '';
        document.getElementById('form-ev-date').value = (found.date || found.event_date || '').slice(0, 10);
        document.getElementById('form-ev-location').value = found.location || '';
        document.getElementById('form-ev-start-time').value = (found.start_time || '').slice(0, 5);
        document.getElementById('form-ev-end-time').value = (found.end_time || '').slice(0, 5);
        document.getElementById('form-ev-price').value = formatRibuan(found.price || 0);
        if (document.getElementById('form-ev-capacity')) {
          document.getElementById('form-ev-capacity').value = found.capacity || '';
        }
        if (document.getElementById('form-ev-require-approval')) {
          document.getElementById('form-ev-require-approval').checked = !!Number(found.require_approval || 0);
        }
        document.getElementById('form-ev-desc').value = found.description || '';

        if (Array.isArray(found.sponsors)) {
          document.getElementById('form-ev-sponsors').value = found.sponsors.join(', ');
        }

        const typeDropdown = document.querySelector('[data-dropdown-id="form-ev-type"]');
        if (typeDropdown && found.type) {
          const item = typeDropdown.querySelector(`[data-dropdown-value="${found.type}"]`);
          if (item) item.click();
        }

        const categoryVal = found.category_type || 'kegiatan';
        if (catDropdown) {
          const catItem = catDropdown.querySelector(`[data-dropdown-value="${categoryVal}"]`);
          if (catItem) {
            catItem.click();
            updateCategoryHelp(categoryVal);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching event for edit:', err);
      showToast('Gagal memuat data kegiatan', 'error');
    }
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const id = document.getElementById('form-event-id')?.value;
    const sponsorRaw = document.getElementById('form-ev-sponsors')?.value.trim();
    const sponsors = sponsorRaw ? sponsorRaw.split(',').map(s => s.trim()).filter(Boolean) : [];
    const categoryType = document.getElementById('form-ev-category')?.value || 'kegiatan';

    const startTime = document.getElementById('form-ev-start-time')?.value || '';
    const endTime = document.getElementById('form-ev-end-time')?.value || '';

    const isInternal = categoryType === 'internal';
    const payload = {
      id: id || undefined,
      title: document.getElementById('form-ev-title')?.value.trim(),
      date: document.getElementById('form-ev-date')?.value,
      start_time: startTime,
      end_time: endTime,
      location: document.getElementById('form-ev-location')?.value.trim(),
      type: isInternal ? 'gratis' : (document.getElementById('form-ev-type')?.value || 'gratis'),
      price: isInternal ? 0 : parseRibuan(document.getElementById('form-ev-price')?.value || 0),
      capacity: isInternal ? '' : (document.getElementById('form-ev-capacity')?.value ? Number(document.getElementById('form-ev-capacity').value) : ''),
      require_approval: isInternal ? 0 : (document.getElementById('form-ev-require-approval')?.checked ? 1 : 0),
      description: document.getElementById('form-ev-desc')?.value.trim(),
      category_type: categoryType,
      sponsors
    };

    if (!payload.title || !payload.date || !payload.location) {
      showToast('Judul, tanggal, dan lokasi wajib diisi', 'error');
      return;
    }

    if (!startTime) {
      showToast('Jam mulai kegiatan wajib diisi', 'error');
      return;
    }

    if (endTime && endTime <= startTime) {
      showToast('Jam selesai harus lebih lambat dari jam mulai', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-event-bottom');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const endpoint = id ? 'api/index.php?action=admin-event-update' : 'api/index.php?action=admin-events';
      const res = await adminAuth.fetchApi(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res?.success) {
        showToast(id ? 'Kegiatan berhasil diperbarui!' : 'Kegiatan berhasil diterbitkan!', 'success');
        router.navigate('/admin/kegiatan');
      } else {
        showToast(res?.message || 'Gagal menyimpan kegiatan', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });
}
