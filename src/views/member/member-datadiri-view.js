/**
 * Ormawa 2.0 - Member Data Diri View (#/anggota/data-diri)
 * Anggota dapat mengajukan perubahan Nama, No HP, dan Email.
 * Perubahan data hanya akan aktif setelah disetujui (ACC) oleh Admin.
 */
import { auth } from '../../core/auth-store.js';
import { escapeHtml } from '../../core/utils.js';
import { showToast } from '../../components/toast.js';
import { renderCustomDropdown, initCustomDropdowns, updateCustomDropdownOptions } from '../../core/dropdown.js';
import { getAcademicLabels, DEFAULT_UNIVERSITY_FACULTIES } from '../../core/education-presets.js';

const DEFAULT_FACULTY_MAJORS = {
  "Fakultas Hukum": ["Ilmu Hukum"],
  "Fakultas Ekonomi dan Bisnis": ["Akuntansi", "Manajemen"],
  "Fakultas Teknik": ["Teknik Industri", "Teknik Kimia", "Teknik Lingkungan", "Teknik Perminyakan"],
  "Fakultas Ilmu Komputer": ["Informatika"],
  "Fakultas Ilmu Komunikasi": ["Ilmu Komunikasi"],
  "Fakultas Psikologi": ["Psikologi"],
  "Fakultas Ilmu Pendidikan": ["Pendidikan Guru Sekolah Dasar", "Pendidikan Kepelatihan Olahraga"]
};

export function renderMemberDataDiriView(org) {
  const member = auth.getMember();
  if (!member) return '';

  const acad = getAcademicLabels(org);
  const rawFacultyMajors = org?.meta?.faculty_majors || org?.labels?.faculty_majors;
  const facultyMajors = (rawFacultyMajors && typeof rawFacultyMajors === 'object' && Object.keys(rawFacultyMajors).length > 0)
    ? rawFacultyMajors
    : (acad.isSchool ? {} : DEFAULT_UNIVERSITY_FACULTIES);

  const rawFaculties = Array.isArray(org?.meta?.faculties) && org.meta.faculties.length
    ? org.meta.faculties
    : Object.keys(facultyMajors);
  const facultyOptions = [...new Set([...rawFaculties, ...(member.faculty ? [member.faculty] : [])])].filter(Boolean);

  const currentFaculty = member.faculty || '';
  const allowedMajors = currentFaculty && facultyMajors[currentFaculty]
    ? facultyMajors[currentFaculty]
    : (Array.isArray(org?.meta?.majors) && org.meta.majors.length ? org.meta.majors : Object.values(facultyMajors).flat());
  const majorOptions = [...new Set([...allowedMajors, ...(member.major ? [member.major] : [])])].filter(Boolean);

  const fields = [
    { key: 'name', label: 'Nama Lengkap', value: member.name, type: 'text', policy: 'approval' },
    { key: 'id', label: 'Nomor Anggota', value: member.id, type: 'text', policy: 'admin-only' },
    { key: 'nim', label: acad.student_id_full, value: member.nim, type: 'text', policy: 'approval' },
    {
      key: 'faculty',
      label: acad.faculty_label,
      value: member.faculty,
      type: facultyOptions.length ? 'dropdown' : 'text',
      options: facultyOptions,
      placeholder: `Pilih ${acad.faculty_label}...`,
      policy: 'approval'
    },
    {
      key: 'major',
      label: acad.major_label,
      value: member.major,
      type: majorOptions.length ? 'dropdown' : 'text',
      options: majorOptions,
      placeholder: `Pilih ${acad.major_label}...`,
      policy: 'approval'
    },
    { key: 'year', label: acad.batch_label, value: member.year, type: 'number', policy: 'approval' },
    { key: 'phone', label: 'Nomor WhatsApp / Kontak', value: member.phone, type: 'tel', policy: 'approval' },
    { key: 'email', label: `Email ${acad.member_type_label}`, value: member.email, type: 'email', policy: 'approval' }
  ];

  return `
    <div class="flex flex-col w-full min-w-0 px-5 lg:px-7 pt-4 lg:pt-6 pb-6 gap-5 lg:max-w-4xl lg:mx-auto" id="member-datadiri-root">

      <!-- BANNER STATUS PENGAJUAN PERUBAHAN DATA DIRI -->
      <div id="datadiri-request-status-container"></div>

      <!-- KARTU POSISI ORGANISASI RESMI -->
      <div class="bg-white rounded-[22px] border border-[#E6E9F2] p-4 shadow-xs flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <i data-lucide="git-fork" class="text-primary text-sm"></i>
            Struktur &amp; Jabatan Organisasi
          </span>
        </div>

        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="size-11 rounded-xl bg-primary text-primary-contrast flex items-center justify-center text-lg font-black shrink-0 shadow-2xs">
              <i data-lucide="badge"></i>
            </div>
            <div class="min-w-0">
              <span class="text-[14px] font-extrabold text-slate-900 block truncate leading-snug">
                ${escapeHtml(member.jabatan || 'Anggota')}
              </span>
              <span class="text-[12px] text-slate-500 font-medium block truncate mt-0.5">
                ${member.divisi ? escapeHtml(member.divisi) : 'Anggota Umum'}
              </span>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold shrink-0 border border-emerald-200/60">
            ● ${escapeHtml(member.status || 'Aktif')}
          </span>
        </div>
      </div>

      <!-- FORM DATA DIRI -->
      <form id="form-edit-datadiri" class="bg-white rounded-[22px] border border-[#E6E9F2] p-4 lg:p-6 shadow-xs flex flex-col lg:grid lg:grid-cols-2 gap-4">
        ${fields.map(f => {
          const isLocked = f.policy === 'admin-only';

          return `
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-[12px] font-bold text-slate-700">${escapeHtml(f.label)}</label>
                ${isLocked ? `
                  <span class="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                    <i data-lucide="lock"></i> Terkunci
                  </span>
                ` : ''}
              </div>
              ${f.type === 'dropdown' ? renderCustomDropdown({
                id: `field-${f.key}`,
                name: f.key,
                value: f.value || '',
                placeholder: f.placeholder || 'Pilih...',
                options: f.options || [],
                buttonClass: 'h-11 rounded-xl border-slate-300 text-[14px]'
              }) : `
                <input type="${f.type}" name="${f.key}" id="field-${f.key}" value="${escapeHtml(String(f.value || ''))}"
                  ${isLocked ? 'readonly' : ''}
                  class="w-full h-11 px-3.5 rounded-xl border border-solid text-[14px] transition
                    ${isLocked ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed select-none' : 'bg-white text-slate-900 border-slate-300 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'}">
              `}
            </div>
          `;
        }).join('')}

        <!-- TOMBOL SIMPAN -->
        <div class="pt-3 border-t border-[#E6E9F2] lg:col-span-2 lg:flex lg:justify-end">
          <button type="submit" id="btn-save-datadiri"
            class="w-full lg:w-auto lg:px-7 h-12 rounded-xl bg-primary text-primary-contrast font-bold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition shadow-sm">
            <i data-lucide="send" class="text-lg"></i>
            <span>Ajukan Perubahan Data</span>
          </button>
        </div>
      </form>

    </div>
  `;
}

export async function attachMemberDataDiriListeners(org = null) {
  initCustomDropdowns(document);
  const form = document.getElementById('form-edit-datadiri');
  const statusContainer = document.getElementById('datadiri-request-status-container');

  const acad = getAcademicLabels(org);
  const rawFacultyMajors = org?.meta?.faculty_majors || org?.labels?.faculty_majors;
  const facultyMajors = (rawFacultyMajors && typeof rawFacultyMajors === 'object' && Object.keys(rawFacultyMajors).length > 0)
    ? rawFacultyMajors
    : (acad.isSchool ? {} : DEFAULT_UNIVERSITY_FACULTIES);

  // Interactivity: when faculty changes, update major dropdown options
  const facultyInput = document.getElementById('field-faculty');
  if (facultyInput) {
    facultyInput.addEventListener('change', () => {
      const selectedFaculty = facultyInput.value.trim();
      const availableProdis = selectedFaculty && facultyMajors[selectedFaculty]
        ? facultyMajors[selectedFaculty]
        : Object.values(facultyMajors).flat();
      updateCustomDropdownOptions('field-major', availableProdis, '');
    });
  }

  // Load status pengajuan saat ini
  async function loadRequestStatus() {
    if (!statusContainer) return;
    const req = await auth.getProfileRequestStatus();
    if (!req) {
      statusContainer.innerHTML = '';
      return;
    }

    if (req.status === 'menunggu') {
      statusContainer.innerHTML = `
        <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex flex-col gap-2">
          <div class="flex items-center gap-2">
            <i data-lucide="hourglass" class="text-lg text-amber-600"></i>
            <span class="font-extrabold text-[13px]">Permintaan Sedang Menunggu ACC Admin</span>
          </div>
          <div class="text-[12px] text-amber-800 leading-relaxed">
            Anda telah mengajukan perubahan data diri:
            <ul class="list-disc list-inside mt-1 font-medium">
              ${req.requested_name ? `<li>Nama Baru: <strong>${escapeHtml(req.requested_name)}</strong></li>` : ''}
              ${req.requested_nim ? `<li>${escapeHtml(acad.student_id_label)} Baru: <strong>${escapeHtml(req.requested_nim)}</strong></li>` : ''}
              ${req.requested_faculty ? `<li>${escapeHtml(acad.faculty_label)} Baru: <strong>${escapeHtml(req.requested_faculty)}</strong></li>` : ''}
              ${req.requested_major ? `<li>${escapeHtml(acad.major_label)} Baru: <strong>${escapeHtml(req.requested_major)}</strong></li>` : ''}
              ${req.requested_year ? `<li>${escapeHtml(acad.batch_label)} Baru: <strong>${escapeHtml(String(req.requested_year))}</strong></li>` : ''}
              ${req.requested_email ? `<li>Email Baru: <strong>${escapeHtml(req.requested_email)}</strong></li>` : ''}
              ${req.requested_phone ? `<li>No. HP Baru: <strong>${escapeHtml(req.requested_phone)}</strong></li>` : ''}
            </ul>
            <p class="mt-1 text-[11px] text-amber-600">Diajukan pada: ${escapeHtml(req.created_at)}. Anda dapat mengirim formulir lagi untuk memperbarui pengajuan.</p>
          </div>
        </div>
      `;
    } else if (req.status === 'ditolak') {
      statusContainer.innerHTML = `
        <div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex flex-col gap-1.5">
          <div class="flex items-center gap-2">
            <i data-lucide="x-circle" class="text-lg text-rose-600"></i>
            <span class="font-extrabold text-[13px]">Pengajuan Terakhir Ditolak Admin</span>
          </div>
          <p class="text-[12px] text-rose-700 leading-relaxed">
            ${escapeHtml(req.admin_notes || 'Silakan periksa kembali data yang Anda kirimkan atau hubungi pengurus.')}
          </p>
        </div>
      `;
    }
  }

  loadRequestStatus();

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('btn-save-datadiri');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i data-lucide="loader-2" class="animate-spin"></i> Mengirim Pengajuan...';
      }

      const formData = new FormData(form);
      const updated = {
        name: formData.get('name'),
        nim: formData.get('nim'),
        faculty: formData.get('faculty'),
        major: formData.get('major'),
        year: formData.get('year'),
        phone: formData.get('phone'),
        email: formData.get('email')
      };

      const res = await auth.updateProfile(updated);
      if (res && res.success) {
        showToast(res.message || 'Permintaan perubahan data diri berhasil diajukan!', 'success');
        await loadRequestStatus();
      } else {
        showToast(res?.message || 'Gagal mengajukan perubahan data diri.', 'error');
      }

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i data-lucide="send" class="text-lg"></i> <span>Ajukan Perubahan Data</span>';
      }
    });
  }
}
