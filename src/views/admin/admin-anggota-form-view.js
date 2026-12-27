/**
 * Ormawa 2.0 - Admin Tambah / Edit Anggota View (Dedicated Page)
 * Rute: #/admin/anggota/tambah | #/admin/anggota/edit/:id
 */
import { escapeHtml, resolvePhotoUrl, compressImageFile } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { refreshIcons } from '../../core/icons.js';
import { bottomSheet } from '../../components/bottom-sheet.js';
import { isNfcSupported, startNfcListener, stopNfcListener, playSuccessChime, playErrorBuzz, triggerHaptic, normalizeRfidTag } from '../../core/nfc-engine.js';
import { renderCustomDropdown, initCustomDropdowns, updateCustomDropdownOptions } from '../../core/dropdown.js';
import { getAcademicLabels, DEFAULT_UNIVERSITY_FACULTIES } from '../../core/education-presets.js';

let _editingMemberId = null;

export function renderAdminAnggotaFormView(org, { id = null } = {}) {
  _editingMemberId = id ? String(id) : null;
  const isEdit = !!_editingMemberId;
  const title = isEdit ? 'Edit Data Anggota' : 'Tambah Anggota Baru';

  const acad = getAcademicLabels(org);
  const rawFacultyMajors = org?.meta?.faculty_majors || org?.labels?.faculty_majors;
  const facultyMajors = (rawFacultyMajors && typeof rawFacultyMajors === 'object' && Object.keys(rawFacultyMajors).length > 0)
    ? rawFacultyMajors
    : (acad.isSchool ? {} : DEFAULT_UNIVERSITY_FACULTIES);
  const faculties = Object.keys(facultyMajors);
  const allProdis = Object.values(facultyMajors).flat();

  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-anggota-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-4xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-member" class="flex flex-col gap-5">
          <input type="hidden" id="form-member-id" value="${_editingMemberId || ''}">

          <!-- CARD 1: FOTO PROFIL -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Foto Profil Anggota</span>

            <div class="flex items-center gap-4">
              <div class="size-20 rounded-2xl bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200 shadow-2xs shrink-0" id="form-member-photo-preview">
                <i data-lucide="user" class="text-3xl text-slate-400"></i>
              </div>
              <div class="flex flex-col gap-2 flex-1">
                <input type="file" id="form-member-photo-file" accept="image/*" class="hidden">
                <div class="flex items-center gap-2">
                  <button type="button" id="btn-choose-member-photo" class="px-3.5 py-2 rounded-xl bg-[var(--color-primary-10)] text-primary hover:bg-primary hover:text-white font-bold text-xs transition active:scale-95 flex items-center gap-1.5">
                    <i data-lucide="camera"></i>
                    <span>Pilih Foto</span>
                  </button>
                  <button type="button" id="btn-clear-member-photo" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-bold text-xs transition active:scale-95 hidden">
                    <i data-lucide="trash-2"></i>
                  </button>
                </div>
                <p class="text-[11px] text-slate-400">Format JPG, PNG (Maksimal 5MB)</p>
                <input type="hidden" id="form-member-photo-url" value="">
              </div>
            </div>
          </div>

          <!-- CARD 2: IDENTITAS ANGGOTA -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Identitas & Akademik</span>

            <!-- NAMA LENGKAP -->
            <div>
              <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-mem-name">Nama Lengkap *</label>
              <input type="text" id="form-mem-name" required placeholder="Contoh: Muhammad Farhan"
                class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
            </div>

            <!-- NIM / NIS & JABATAN -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-mem-nim">${escapeHtml(acad.student_id_label)}</label>
                <input type="text" id="form-mem-nim" placeholder="Contoh: ${escapeHtml(acad.student_id_placeholder)}"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>

              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[11px] font-bold text-slate-600 block" for="form-mem-position-id">Jabatan &amp; Divisi</label>
                  <span id="term-name-badge" class="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full hidden"></span>
                </div>
                <div id="jabatan-field-wrapper">
                  ${renderCustomDropdown({
                    id: 'form-mem-position-id',
                    value: '0',
                    placeholder: 'Pilih Jabatan & Divisi...',
                    options: [{ value: '0', label: 'Memuat data struktur...', icon: 'loader-2' }],
                    icon: 'briefcase'
                  })}
                </div>
                <input type="hidden" id="form-mem-jabatan" value="">
              </div>
            </div>

            <!-- FAKULTAS/JURUSAN & PRODI/KELAS -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-mem-faculty">${escapeHtml(acad.faculty_label)}</label>
                ${renderCustomDropdown({
                  id: 'form-mem-faculty',
                  name: 'faculty',
                  value: '',
                  placeholder: `Pilih ${acad.faculty_label}...`,
                  options: faculties,
                  icon: 'building-2'
                })}
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-mem-major">${escapeHtml(acad.major_label)}</label>
                ${renderCustomDropdown({
                  id: 'form-mem-major',
                  name: 'major',
                  value: '',
                  placeholder: `Pilih ${acad.major_label}...`,
                  options: allProdis,
                  icon: 'graduation-cap'
                })}
              </div>
            </div>
          </div>

          <!-- CARD 3: KONTAK -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-4">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Kontak Anggota</span>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-mem-phone">Nomor WhatsApp / Telepon</label>
                <input type="tel" id="form-mem-phone" placeholder="Contoh: 08123456789"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>

              <div>
                <label class="text-[11px] font-bold text-slate-600 block mb-1" for="form-mem-email">Email (Opsional)</label>
                <input type="email" id="form-mem-email" placeholder="Contoh: ${escapeHtml(acad.email_placeholder)}"
                  class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
            </div>
            <input type="hidden" id="form-mem-pin" value="123456">
          </div>

          <!-- CARD 4: KARTU AKSES -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <i data-lucide="credit-card" class="text-primary text-sm"></i>
                Kartu Akses
              </span>
              <span id="rfid-status-badge" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                Belum Terdaftar
              </span>
            </div>

            <div class="flex items-center gap-2">
              <div class="relative flex-1">
                <i data-lucide="radio" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm"></i>
                <input type="text" id="form-mem-rfid" placeholder="UID Kartu (contoh: 04:A2:3B:4C)"
                  autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false"
                  class="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-800 uppercase focus:bg-white focus:outline-none focus:border-primary transition">
              </div>
              <button type="button" id="btn-scan-rfid-form"
                class="h-11 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 active:scale-95 transition shrink-0 shadow-2xs"
                title="Pindai Kartu">
                <i data-lucide="scan" class="text-sm"></i>
                <span id="label-scan-rfid-btn">Tap Kartu</span>
              </button>
              <button type="button" id="btn-clear-rfid-form"
                class="h-11 px-3 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-bold text-xs flex items-center justify-center active:scale-95 transition shrink-0 hidden"
                title="Hapus Kartu">
                <i data-lucide="x" class="text-base"></i>
              </button>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/anggota" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-member-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="user-check" class="text-base"></i>
              <span class="truncate">${isEdit ? 'Perbarui Data' : 'Simpan Anggota'}</span>
            </button>
          </div>

          ${isEdit ? `
            <div class="pt-3 border-t border-slate-200/80">
              <button type="button" id="btn-delete-member-form"
                class="w-full h-11 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-95">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
                <span>Hapus Anggota Ini</span>
              </button>
            </div>
          ` : ''}

        </form>

      </div>
    </div>
  `;
}

export async function attachAdminAnggotaFormListeners(org = null) {
  const facultyMajors = org?.meta?.faculty_majors || org?.labels?.faculty_majors || {
    "Fakultas Hukum": ["Ilmu Hukum"],
    "Fakultas Ekonomi dan Bisnis": ["Akuntansi", "Manajemen"],
    "Fakultas Teknik": ["Teknik Industri", "Teknik Kimia", "Teknik Lingkungan", "Teknik Perminyakan"],
    "Fakultas Ilmu Komputer": ["Informatika"],
    "Fakultas Ilmu Komunikasi": ["Ilmu Komunikasi"],
    "Fakultas Psikologi": ["Psikologi"],
    "Fakultas Ilmu Pendidikan": ["Pendidikan Guru Sekolah Dasar", "Pendidikan Kepelatihan Olahraga"]
  };

  const facultyInput = document.getElementById('form-mem-faculty');
  if (facultyInput) {
    facultyInput.addEventListener('change', () => {
      const selected = facultyInput.value.trim();
      const prodis = (selected && facultyMajors[selected]) ? facultyMajors[selected] : Object.values(facultyMajors).flat();
      updateCustomDropdownOptions('form-mem-major', prodis, '');
    });
  }

  const photoInput = document.getElementById('form-member-photo-file');
  const chooseBtn = document.getElementById('btn-choose-member-photo');
  const clearBtn = document.getElementById('btn-clear-member-photo');
  const photoPreview = document.getElementById('form-member-photo-preview');
  const photoUrlInput = document.getElementById('form-member-photo-url');
  const form = document.getElementById('form-admin-member');
  const formRoot = document.getElementById('admin-anggota-form-root');
  if (formRoot) initCustomDropdowns(formRoot);

  chooseBtn?.addEventListener('click', () => photoInput?.click());

  photoInput?.addEventListener('change', async () => {
    const file = photoInput.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        showToast('Ukuran file maksimal 10MB', 'error');
        return;
      }
      try {
        showToast('Mengoptimalkan foto...', 'info');
        const compressedBase64 = await compressImageFile(file, 800, 0.82);
        photoPreview.innerHTML = `<img src="${compressedBase64}" class="w-full h-full object-cover">`;
        photoUrlInput.value = compressedBase64;
        clearBtn?.classList.remove('hidden');
      } catch (err) {
        console.error('Error compressing image:', err);
        showToast('Gagal memproses gambar', 'error');
      }
    }
  });

  clearBtn?.addEventListener('click', () => {
    photoPreview.innerHTML = `<i data-lucide="user" class="text-3xl text-slate-400"></i>`;
    photoUrlInput.value = '';
    if (photoInput) photoInput.value = '';
    clearBtn.classList.add('hidden');
  });

  // Load opsi jabatan dari struktur organisasi aktif
  let currentMemberPositionId = 0;
  let currentMemberJabatan = '';

  async function initJabatanOptions(selectedPosId = 0, selectedLabel = '') {
    const wrapper = document.getElementById('jabatan-field-wrapper');
    const badge = document.getElementById('term-name-badge');
    if (!wrapper) return;

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-structure-positions');
      const positions = res?.positions || [];

      if (badge && res?.termName) {
        badge.textContent = res.termName;
        badge.classList.remove('hidden');
      }

      if (!positions.length) {
        // Fallback: belum ada struktur jabatan
        wrapper.innerHTML = `
          <input type="text" id="form-mem-jabatan-text" value="${escapeHtml(selectedLabel || 'Anggota')}"
            placeholder="Contoh: Anggota / Staff Humas"
            class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">
          <p class="text-[10px] text-amber-600 mt-1 flex items-center gap-1 font-medium">
            <i data-lucide="info"></i>
            Struktur belum diisi di menu Struktur Organisasi. Menjalankan mode teks bebas.
          </p>`;
        const hiddenPos = document.getElementById('form-mem-position-id');
        if (hiddenPos) hiddenPos.value = '0';
        document.getElementById('form-mem-jabatan').value = selectedLabel || 'Anggota';

        document.getElementById('form-mem-jabatan-text')?.addEventListener('input', (e) => {
          document.getElementById('form-mem-jabatan').value = e.target.value;
        });
        refreshIcons(wrapper);
        return;
      }

      // Kelompokkan jabatan per divisi / grup
      const groups = {};
      positions.forEach(p => {
        const gName = p.group_name || 'Umum';
        if (!groups[gName]) groups[gName] = [];
        groups[gName].push(p);
      });

      // Resolusi Pos ID: jika 0 atau tidak ditemukan di daftar (akibat deduplikasi slot jabatan), cocokkan via label jabatan
      let resolvedPosId = Number(selectedPosId || 0);
      const hasExactPos = resolvedPosId > 0 && positions.some(p => Number(p.id) === resolvedPosId);
      if (!hasExactPos && selectedLabel && selectedLabel.toLowerCase() !== 'anggota') {
        const foundPos = positions.find(p => (p.title || '').trim().toLowerCase() === selectedLabel.trim().toLowerCase());
        if (foundPos) {
          resolvedPosId = Number(foundPos.id);
        }
      }

      const dropdownOptions = [
        {
          value: '0',
          label: '— Anggota Biasa (Non-Pengurus) —',
          subtitle: 'Tanpa jabatan struktural',
          icon: 'user'
        }
      ];

      for (const [groupName, posList] of Object.entries(groups)) {
        dropdownOptions.push({
          isHeader: true,
          label: groupName
        });
        posList.forEach(pos => {
          dropdownOptions.push({
            value: String(pos.id),
            label: pos.title,
            subtitle: groupName,
            icon: 'briefcase'
          });
        });
      }

      wrapper.innerHTML = renderCustomDropdown({
        id: 'form-mem-position-id',
        value: String(resolvedPosId),
        placeholder: 'Pilih Jabatan & Divisi...',
        options: dropdownOptions,
        icon: 'briefcase'
      });
      initCustomDropdowns(wrapper);
      refreshIcons(wrapper);

      const posInput = document.getElementById('form-mem-position-id');
      const hiddenJabatan = document.getElementById('form-mem-jabatan');

      function syncJabatanValue() {
        if (!posInput || !hiddenJabatan) return;
        const val = String(posInput.value || '0');
        if (val === '0' || !val) {
          hiddenJabatan.value = 'Anggota';
        } else {
          const matched = positions.find(p => String(p.id) === val);
          hiddenJabatan.value = matched?.title || 'Anggota';
        }
      }

      posInput?.addEventListener('change', syncJabatanValue);
      syncJabatanValue();

    } catch (err) {
      console.error('Error loading structure positions:', err);
      wrapper.innerHTML = `
        <input type="text" id="form-mem-jabatan-text" value="${escapeHtml(selectedLabel || 'Anggota')}"
          class="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-primary transition">`;
      const hiddenPos = document.getElementById('form-mem-position-id');
      if (hiddenPos) hiddenPos.value = '0';
      document.getElementById('form-mem-jabatan').value = selectedLabel || 'Anggota';
      refreshIcons(wrapper);
    }
  }

  // Elemen Kartu Akses (RFID / NFC)
  const rfidInput = document.getElementById('form-mem-rfid');
  const scanRfidBtn = document.getElementById('btn-scan-rfid-form');
  const clearRfidBtn = document.getElementById('btn-clear-rfid-form');
  const rfidStatusBadge = document.getElementById('rfid-status-badge');

  function updateRfidUI() {
    const val = rfidInput?.value?.trim() || '';
    if (val) {
      if (rfidStatusBadge) {
        rfidStatusBadge.textContent = 'Terdaftar';
        rfidStatusBadge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60 flex items-center gap-1';
        rfidStatusBadge.innerHTML = `<i data-lucide="check" class="size-2.5"></i> Terdaftar`;
      }
      clearRfidBtn?.classList.remove('hidden');
    } else {
      if (rfidStatusBadge) {
        rfidStatusBadge.textContent = 'Belum Terdaftar';
        rfidStatusBadge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500';
      }
      clearRfidBtn?.classList.add('hidden');
    }
    refreshIcons();
  }

  rfidInput?.addEventListener('input', () => {
    rfidInput.value = rfidInput.value.toUpperCase();
    updateRfidUI();
  });

  clearRfidBtn?.addEventListener('click', () => {
    if (rfidInput) rfidInput.value = '';
    updateRfidUI();
    showToast('Kartu akses dihapus', 'info');
  });

  // Deteksi kapabilitas NFC perangkat
  if (!isNfcSupported()) {
    if (scanRfidBtn) {
      scanRfidBtn.disabled = true;
      scanRfidBtn.classList.add('opacity-50', 'cursor-not-allowed', 'bg-slate-300', 'text-slate-500', 'hover:bg-slate-300');
      scanRfidBtn.title = 'Sensor NFC tidak tersedia di perangkat ini';
    }
  } else {
    scanRfidBtn?.addEventListener('click', async () => {
      bottomSheet.open({
        title: 'Tap Kartu Akses',
        content: `
          <div class="flex flex-col items-center text-center p-4 gap-3.5">
            <div class="size-16 rounded-full bg-slate-900 text-white flex items-center justify-center text-2xl animate-pulse shadow-md">
              <i data-lucide="radio" class="w-8 h-8"></i>
            </div>
            <div>
              <h4 class="font-extrabold text-slate-900 text-sm">Tempelkan Kartu</h4>
              <p class="text-xs text-slate-400 mt-0.5">Dekatkan kartu ke sensor NFC di belakang HP</p>
            </div>
            <div class="w-full p-2 rounded-xl bg-slate-100 text-[11px] text-slate-600 font-mono flex items-center justify-center gap-1.5">
              <span class="size-2 rounded-full bg-emerald-500 animate-ping"></span>
              <span>Menunggu kartu...</span>
            </div>
            <button type="button" id="btn-cancel-nfc-sheet" class="w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200 transition">
              Batal
            </button>
          </div>
        `,
        onClose: () => {
          stopNfcListener();
        }
      });
      refreshIcons();

      document.getElementById('btn-cancel-nfc-sheet')?.addEventListener('click', () => {
        stopNfcListener();
        bottomSheet.close();
      });

      try {
        await startNfcListener({
          onTagRead: (serialNumber) => {
            playSuccessChime();
            triggerHaptic('success');
            const normalized = normalizeRfidTag(serialNumber);
            if (rfidInput) rfidInput.value = normalized;
            updateRfidUI();
            stopNfcListener();
            bottomSheet.close();
            showToast(`✅ Kartu terdeteksi: ${normalized}`, 'success');
          },
          onError: (err) => {
            playErrorBuzz();
            triggerHaptic('error');
            console.warn('NFC read error:', err);
            showToast('Gagal membaca kartu NFC', 'error');
          }
        });
      } catch (err) {
        playErrorBuzz();
        bottomSheet.close();
        showToast('Sensor NFC tidak aktif atau tidak diizinkan', 'error');
      }
    });
  }

  window.addEventListener('hashchange', () => stopNfcListener(), { once: true });

  // If edit mode, load member data
  if (_editingMemberId) {
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-members');
      const found = res?.members?.find(m => String(m.id) === String(_editingMemberId));
      if (found) {
        document.getElementById('form-mem-name').value = found.name || '';
        document.getElementById('form-mem-nim').value = found.nim || '';
        const facVal = found.faculty || '';
        const majorVal = found.major || '';

        const facultiesList = Object.keys(facultyMajors);
        if (facVal && !facultiesList.includes(facVal)) {
          updateCustomDropdownOptions('form-mem-faculty', [facVal, ...facultiesList], facVal);
        } else {
          const facInput = document.getElementById('form-mem-faculty');
          if (facInput) facInput.value = facVal;
        }

        const currentFacultyProdis = (facVal && facultyMajors[facVal]) ? facultyMajors[facVal] : Object.values(facultyMajors).flat();
        const prodiOptions = [...new Set([...currentFacultyProdis, ...(majorVal ? [majorVal] : [])])];
        updateCustomDropdownOptions('form-mem-major', prodiOptions, majorVal);
        document.getElementById('form-mem-phone').value = found.phone || '';
        const emailEl = document.getElementById('form-mem-email');
        if (emailEl) emailEl.value = found.email || '';

        currentMemberPositionId = Number(found.position_id || 0);
        currentMemberJabatan = found.jabatan || 'Anggota';

        if (found.photo_path) {
          photoUrlInput.value = found.photo_path;
          photoPreview.innerHTML = `<img src="${escapeHtml(resolvePhotoUrl(found.photo_path))}" class="w-full h-full object-cover">`;
          clearBtn?.classList.remove('hidden');
        }

        if (found.rfid_tag && rfidInput) {
          rfidInput.value = found.rfid_tag;
          updateRfidUI();
        }
      }
    } catch (err) {
      console.error('Error fetching member:', err);
      showToast('Gagal memuat data anggota', 'error');
    }
  }

  // Inisialisasi dropdown jabatan dengan nilai yang sesuai
  await initJabatanOptions(currentMemberPositionId, currentMemberJabatan);

  // Hapus anggota dari halaman edit
  const deleteFormBtn = document.getElementById('btn-delete-member-form');
  deleteFormBtn?.addEventListener('click', async () => {
    if (!_editingMemberId) return;
    const memberName = document.getElementById('form-mem-name')?.value.trim() || 'anggota ini';
    const confirmed = await showConfirmModal({
      title: 'Hapus Anggota',
      message: `Apakah Anda yakin ingin menghapus "${memberName}"?\n\nJabatan struktur, keanggotaan panitia aktif, sesi login, kartu RFID, dan tagihan yang belum lunas akan dibersihkan. Jika anggota memiliki riwayat presensi atau transaksi lunas, data historis tersebut akan tetap diarsipkan dengan aman.`,
      confirmText: 'Hapus Anggota',
      variant: 'danger'
    });
    if (!confirmed) return;

    deleteFormBtn.disabled = true;
    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-member-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: _editingMemberId })
      });
      if (res?.success) {
        showToast(res.message || 'Anggota berhasil dihapus', 'success');
        router.navigate('/admin/anggota');
      } else {
        showToast(res?.message || 'Gagal menghapus anggota', 'error');
        deleteFormBtn.disabled = false;
      }
    } catch (err) {
      showToast(err.message || 'Terjadi kesalahan jaringan', 'error');
      deleteFormBtn.disabled = false;
    }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('form-member-id')?.value;
    const posIdInput = document.getElementById('form-mem-position-id');
    const selectedPositionId = posIdInput ? Number(posIdInput.value || 0) : 0;
    const jabatanVal = document.getElementById('form-mem-jabatan')?.value?.trim() || 'Anggota';

    const payload = {
      id: editId || null,
      name: document.getElementById('form-mem-name')?.value.trim(),
      nim: document.getElementById('form-mem-nim')?.value.trim(),
      position_id: selectedPositionId,
      jabatan: jabatanVal,
      faculty: document.getElementById('form-mem-faculty')?.value.trim(),
      major: document.getElementById('form-mem-major')?.value.trim(),
      phone: document.getElementById('form-mem-phone')?.value.trim(),
      email: document.getElementById('form-mem-email')?.value.trim() || '',
      pin: document.getElementById('form-mem-pin')?.value.trim() || '123456',
      photo_path: photoUrlInput?.value.trim() || '',
      rfid_tag: rfidInput?.value.trim() || null
    };

    if (!payload.name) {
      showToast('Nama anggota wajib diisi', 'error');
      return;
    }

    const saveBtn = document.getElementById('btn-save-member-bottom');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const url = editId ? 'api/index.php?action=admin-member-update' : 'api/index.php?action=admin-members';
      const data = await adminAuth.fetchApi(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (data && data.success) {
        showToast(editId ? 'Data anggota berhasil diperbarui!' : 'Anggota baru berhasil ditambahkan!', 'success');
        router.navigate('/admin/anggota');
      } else {
        showToast(data?.message || 'Gagal menyimpan anggota', 'error');
      }
    } catch (err) {
      console.error('Submit member error:', err);
      showToast('Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });
}
