/**
 * Ormawa 2.0 - Join / Student Registration View (#/gabung)
 * Formulir Pendaftaran Mahasiswa Baru Online dengan Tampilan & UI/UX Google Forms
 */
import { escapeHtml, waPhoneNumber } from '../core/utils.js';
import { showToast } from '../components/toast.js';
import { showConfirmModal } from '../components/confirm-modal.js';
import { getAcademicLabels } from '../core/education-presets.js';
import { renderProfileSkeleton } from '../components/skeleton.js';

let _activeUploadedFiles = {}; // { [fieldKey]: { data: base64, name: string, size: number, mime: string } }

export function renderJoinView(org) {
  return `
    <div class="flex flex-col w-full min-w-0 bg-[#F0EBF8]/60 min-h-screen px-4 pt-6 pb-16 lg:py-8" id="join-view-root">
      <div class="max-w-2xl lg:max-w-3xl mx-auto w-full flex flex-col gap-4" id="join-dynamic-container">
        
        <!-- SKELETON / LOADING CARD -->
        ${renderProfileSkeleton(3)}

      </div>
    </div>
  `;
}

/**
 * Render Google Forms Public Filling Page
 */
function renderOpenFormHtml(org, form, fields) {
  const acad = getAcademicLabels(org);
  const shortName = org?.meta?.shortName || org?.meta?.name || 'Organisasi';
  const logo = org?.meta?.logo || '';
  const requirePin = Boolean(form.require_pin !== false);

  return `
    <form id="form-google-registration" class="flex flex-col gap-4 animate-fade-in" novalidate>
      
      <!-- 1. HEADER CARD ALA GOOGLE FORMS -->
      <div class="bg-white rounded-2xl border border-[#DADCE0] shadow-xs relative overflow-hidden">
        <!-- Iconic Purple Stripe -->
        <div class="h-2.5 bg-[#673AB7] w-full"></div>
        
        <div class="p-6 sm:p-7 flex flex-col gap-3">
          <div class="flex items-center gap-3">
            ${logo ? `
              <img src="${escapeHtml(logo)}" alt="Logo" class="size-12 rounded-xl object-cover border border-slate-200">
            ` : `
              <div class="size-12 rounded-xl bg-purple-100 text-[#673AB7] flex items-center justify-center font-black text-xl">
                <i data-lucide="list-checks"></i>
              </div>
            `}
            <div>
              <span class="text-[11px] font-black uppercase tracking-wider text-[#673AB7]">Pendaftaran ${escapeHtml(acad.member_type_label)} Baru</span>
              <h1 class="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                ${escapeHtml(form.title || `Formulir Pendaftaran ${acad.member_type_label}`)}
              </h1>
            </div>
          </div>

          <p class="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium whitespace-pre-wrap">
            ${escapeHtml(form.description || `Silakan lengkapi seluruh isian formulir pendaftaran ini untuk bergabung bersama ${shortName}.`)}
          </p>

          <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-[#D93025] font-semibold">
            <span>* Menunjukkan pertanyaan yang wajib diisi</span>
            <span class="text-slate-400 font-normal">Privasi Data Terjamin</span>
          </div>
        </div>
      </div>

      <!-- 2. QUESTION CARDS LIST -->
      <div class="flex flex-col gap-3.5" id="public-questions-container">
        ${fields.map((f, idx) => renderPublicQuestionCard(f, idx)).join('')}
      </div>

      <!-- 3. PEMBUATAN PIN 6 DIGIT UNTUK AKUN ANGGOTA -->
      ${requirePin ? `
        <div class="question-card bg-white rounded-2xl border border-[#DADCE0] p-5 sm:p-6 shadow-xs flex flex-col gap-3">
          <div class="flex items-center gap-2">
            <i data-lucide="shield-alert" class="text-[#673AB7] text-lg"></i>
            <h3 class="text-sm font-bold text-slate-900">Buat PIN Akses Anggota (6 Digit) <span class="text-[#D93025]">*</span></h3>
          </div>
          <p class="text-[11px] text-slate-500 leading-snug">
            PIN ini akan menjadi kata sandi Anda untuk masuk ke sistem dasbor anggota setelah pendaftaran disetujui.
          </p>
          <div class="grid grid-cols-2 gap-2.5 max-w-sm mt-1">
            <input type="password" id="public-join-pin" required maxlength="6" pattern="[0-9]*" inputmode="numeric" placeholder="PIN 6 Angka"
              class="h-11 px-3 rounded-xl border border-slate-200 bg-white text-center text-base tracking-widest font-mono text-slate-900 focus:outline-none focus:border-[#673AB7] transition">
            <input type="password" id="public-join-pin-confirm" required maxlength="6" pattern="[0-9]*" inputmode="numeric" placeholder="Ulangi PIN"
              class="h-11 px-3 rounded-xl border border-slate-200 bg-white text-center text-base tracking-widest font-mono text-slate-900 focus:outline-none focus:border-[#673AB7] transition">
          </div>
        </div>
      ` : ''}

      <!-- 4. BOTTOM ACTION BUTTONS -->
      <div class="flex items-center justify-between flex-wrap gap-3 pt-2">
        <button type="submit" id="btn-submit-registration"
          class="h-12 px-8 rounded-xl bg-[#673AB7] hover:bg-[#5E35B1] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md active:scale-98 transition cursor-pointer">
          <i data-lucide="send" class="text-xs"></i>
          <span>Kirim Tanggapan</span>
        </button>

        <button type="button" id="btn-reset-form"
          class="text-xs font-bold text-slate-500 hover:text-slate-800 py-2 px-3 rounded-xl hover:bg-slate-200/50 transition">
          Kosongkan formulir
        </button>
      </div>

      <!-- TAUTAN MASUK -->
      <div class="text-center pt-4">
        <p class="text-xs text-slate-500">
          Sudah memiliki akun anggota? 
          <a href="#/masuk" class="text-[#673AB7] font-bold hover:underline">Masuk ke Portal</a>
        </p>
      </div>

    </form>
  `;
}

/**
 * Render Individual Question Card for Public View
 */
function renderPublicQuestionCard(field, index) {
  const isRequired = Boolean(field.is_required || field.is_system);
  const key = field.field_key;
  const type = field.field_type || 'short_text';
  const label = field.label || 'Pertanyaan';
  const desc = field.description || '';
  const options = Array.isArray(field.options) ? field.options : [];
  const fileConfig = field.file_config || { allowed_types: ['image', 'pdf'], max_size_mb: 5 };

  return `
    <div class="public-question-card bg-white rounded-2xl border border-[#DADCE0] p-5 sm:p-6 shadow-xs flex flex-col gap-3 transition-all focus-within:shadow-md focus-within:border-l-4 focus-within:border-l-[#673AB7]"
      data-key="${escapeHtml(key)}" data-type="${type}" data-required="${isRequired ? '1' : '0'}">
      
      <!-- Question Label & Required Asterisk -->
      <div>
        <label class="block text-sm font-bold text-slate-900 leading-snug">
          ${escapeHtml(label)}
          ${isRequired ? '<span class="text-[#D93025] font-bold ml-0.5">*</span>' : ''}
        </label>
        ${desc ? `
          <p class="text-[11px] text-slate-500 mt-1 leading-snug">${escapeHtml(desc)}</p>
        ` : ''}
      </div>

      <!-- Input Field by Type -->
      <div class="pt-1">
        ${renderPublicInputField(key, type, options, fileConfig, isRequired)}
      </div>

    </div>
  `;
}

/**
 * Render Input Element by Type
 */
function renderPublicInputField(key, type, options, fileConfig, isRequired) {
  if (type === 'short_text') {
    return `
      <input type="text" name="${escapeHtml(key)}" id="input-${escapeHtml(key)}"
        placeholder="Jawaban Anda" ${isRequired ? 'required' : ''}
        class="w-full sm:w-3/4 h-11 px-3 border-b-2 border-slate-200 focus:border-[#673AB7] focus:outline-none text-xs sm:text-sm text-slate-900 bg-transparent transition">
    `;
  }

  if (type === 'paragraph') {
    return `
      <textarea name="${escapeHtml(key)}" id="input-${escapeHtml(key)}" rows="3"
        placeholder="Jawaban Anda" ${isRequired ? 'required' : ''}
        class="w-full p-3 rounded-xl border border-slate-200 focus:border-[#673AB7] focus:outline-none text-xs sm:text-sm text-slate-900 bg-white transition resize-none"></textarea>
    `;
  }

  if (type === 'multiple_choice') {
    return `
      <div class="flex flex-col gap-2.5">
        ${options.map((opt, oIdx) => `
          <label class="flex items-center gap-3 cursor-pointer group">
            <input type="radio" name="${escapeHtml(key)}" value="${escapeHtml(opt)}"
              class="size-4.5 text-[#673AB7] focus:ring-[#673AB7] border-slate-300" ${isRequired && oIdx === 0 ? 'required' : ''}>
            <span class="text-xs sm:text-sm text-slate-700 group-hover:text-slate-900">${escapeHtml(opt)}</span>
          </label>
        `).join('')}
      </div>
    `;
  }

  if (type === 'checkboxes') {
    return `
      <div class="flex flex-col gap-2.5">
        ${options.map(opt => `
          <label class="flex items-center gap-3 cursor-pointer group">
            <input type="checkbox" name="${escapeHtml(key)}[]" value="${escapeHtml(opt)}"
              class="size-4.5 rounded text-[#673AB7] focus:ring-[#673AB7] border-slate-300">
            <span class="text-xs sm:text-sm text-slate-700 group-hover:text-slate-900">${escapeHtml(opt)}</span>
          </label>
        `).join('')}
      </div>
    `;
  }

  if (type === 'dropdown') {
    return `
      <select name="${escapeHtml(key)}" id="input-${escapeHtml(key)}" ${isRequired ? 'required' : ''}
        class="w-full sm:w-2/3 h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:border-[#673AB7] focus:outline-none transition cursor-pointer">
        <option value="">-- Pilih salah satu --</option>
        ${options.map(opt => `<option value="${escapeHtml(opt)}">${escapeHtml(opt)}</option>`).join('')}
      </select>
    `;
  }

  if (type === 'file_upload') {
    const isImage = fileConfig.allowed_types?.includes('image');
    const isPdf = fileConfig.allowed_types?.includes('pdf');
    const maxSize = fileConfig.max_size_mb || 5;

    let acceptAttr = '*/*';
    if (isImage && isPdf) {
      acceptAttr = 'image/*,application/pdf';
    } else if (isImage) {
      acceptAttr = 'image/*';
    } else if (isPdf) {
      acceptAttr = 'application/pdf';
    }

    return `
      <div class="file-upload-wrapper flex flex-col gap-2.5" data-key="${escapeHtml(key)}" data-max-mb="${maxSize}">
        
        <!-- File Picker Box Ala Google Forms -->
        <div class="file-picker-box border-2 border-dashed border-slate-200 hover:border-[#673AB7] rounded-2xl p-4 text-center flex flex-col items-center gap-2 transition cursor-pointer bg-slate-50/50 hover:bg-purple-50/30">
          <input type="file" class="hidden public-file-input" accept="${acceptAttr}">
          <div class="size-11 rounded-full bg-purple-100 text-[#673AB7] flex items-center justify-center text-xl">
            <i data-lucide="upload-cloud"></i>
          </div>
          <div>
            <span class="text-xs font-bold text-[#673AB7]">Pilih Berkas atau Tarik ke Sini</span>
            <p class="text-[11px] text-slate-400 mt-0.5">
              Format: ${isImage && isPdf ? 'Foto / PDF' : (isImage ? 'Foto / Gambar' : 'Dokumen PDF')} (Maks. ${maxSize} MB)
            </p>
          </div>
        </div>

        <!-- File Preview Card (Hidden initially) -->
        <div class="file-preview-card hidden bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3 shadow-2xs">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="file-thumb-container size-10 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center text-slate-500 shrink-0">
              <i data-lucide="file" class="text-lg"></i>
            </div>
            <div class="min-w-0">
              <span class="file-name-text text-xs font-bold text-slate-800 truncate block">nama_file.jpg</span>
              <span class="file-size-text text-[10px] text-slate-400 font-mono">1.2 MB</span>
            </div>
          </div>
          <button type="button" class="btn-remove-file size-8 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center transition" title="Hapus Berkas">
            <i data-lucide="x" class="text-xs"></i>
          </button>
        </div>

      </div>
    `;
  }

  if (type === 'date') {
    return `
      <input type="date" name="${escapeHtml(key)}" id="input-${escapeHtml(key)}" ${isRequired ? 'required' : ''}
        class="h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:border-[#673AB7] focus:outline-none transition">
    `;
  }

  if (type === 'number') {
    return `
      <input type="number" name="${escapeHtml(key)}" id="input-${escapeHtml(key)}"
        placeholder="0" ${isRequired ? 'required' : ''}
        class="w-full sm:w-1/2 h-11 px-3 border-b-2 border-slate-200 focus:border-[#673AB7] focus:outline-none text-xs sm:text-sm text-slate-900 bg-transparent transition font-mono">
    `;
  }

  return '';
}

/**
 * Render Closed State Card (Ala Google Forms Inactive State)
 */
function renderClosedFormHtml(org, form) {
  const shortName = org?.meta?.shortName || org?.meta?.name || 'Organisasi';
  const c = org?.contact || {};
  const wa = org?.treasury?.whatsapp_admin || org?.meta?.whatsapp || c.whatsapp || '';
  const cleanWa = waPhoneNumber(wa);

  return `
    <div class="max-w-xl mx-auto w-full bg-white rounded-2xl border border-[#DADCE0] shadow-xs overflow-hidden animate-fade-in">
      <!-- Gray Top Stripe for Closed Form -->
      <div class="h-2.5 bg-slate-400 w-full"></div>
      
      <div class="p-6 sm:p-8 flex flex-col items-center text-center gap-4">
        <div class="size-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center">
          <i data-lucide="ban" class="w-8 h-8"></i>
        </div>

        <div class="flex flex-col gap-1.5">
          <h2 class="text-xl font-black text-slate-900">${escapeHtml(form.title || `Pendaftaran ${getAcademicLabels(org).member_type_label}`)}</h2>
          <p class="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mt-1">
            ${escapeHtml(form.closed_message || `Formulir pendaftaran ${getAcademicLabels(org).member_type_label.toLowerCase()} saat ini sudah tidak menerima tanggapan. Silakan hubungi pengurus jika Anda merasa ini adalah kekeliruan.`)}
          </p>
        </div>

        <div class="w-full flex flex-col gap-2.5 pt-3 max-w-xs">
          ${cleanWa ? `
            <a href="https://wa.me/${cleanWa}?text=Halo%20Admin%20${encodeURIComponent(shortName)},%20apakah%20pendaftaran%20anggota%20masih%20tersedia?" target="_blank"
              class="w-full h-11 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition shadow-xs">
              <i data-lucide="message-circle"></i> Hubungi Pengurus via WhatsApp
            </a>
          ` : ''}
          <a href="#/" class="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
            <i data-lucide="arrow-left"></i> Kembali ke Beranda
          </a>
        </div>
      </div>
    </div>
  `;
}

/**
 * Render Success Submission Screen (Ala Google Forms Confirmation Card)
 */
function renderSuccessSubmissionHtml(org, regNumber) {
  const shortName = org?.meta?.shortName || org?.meta?.name || 'Organisasi';
  const c = org?.contact || {};
  const wa = org?.treasury?.whatsapp_admin || org?.meta?.whatsapp || c.whatsapp || '';
  const cleanWa = waPhoneNumber(wa);

  return `
    <div class="max-w-xl mx-auto w-full bg-white rounded-2xl border border-[#DADCE0] shadow-xs overflow-hidden animate-fade-in">
      <div class="h-2.5 bg-[#673AB7] w-full"></div>

      <div class="p-6 sm:p-8 flex flex-col items-center text-center gap-4">
        <div class="size-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
          <i data-lucide="check-circle-2" class="w-8 h-8"></i>
        </div>

        <div class="flex flex-col gap-1.5">
          <h2 class="text-xl font-black text-slate-900">Tanggapan Anda Telah Direkam</h2>
          <p class="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-sm">
            Terima kasih telah mendaftar di <strong>${escapeHtml(shortName)}</strong>. Nomor registrasi Anda adalah:
          </p>
          <div class="py-2">
            <span class="px-4 py-1.5 rounded-xl bg-purple-50 text-[#673AB7] border border-purple-200 font-mono font-black text-base tracking-wider">
              ${escapeHtml(regNumber || 'REG-SUCCESS')}
            </span>
          </div>
          <p class="text-[11px] text-slate-400">
            Pengurus akan segera meninjau berkas pendaftaran Anda.
          </p>
        </div>

        <div class="w-full flex flex-col gap-2.5 pt-3 max-w-xs">
          ${cleanWa ? `
            <a href="https://wa.me/${cleanWa}?text=Halo%20Admin,%20saya%20sudah%20mengisi%20formulir%20pendaftaran%20${encodeURIComponent(getAcademicLabels(org).member_type_label.toLowerCase())}%20(ID:%20${encodeURIComponent(regNumber)})." target="_blank"
              class="w-full h-11 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition shadow-xs">
              <i data-lucide="message-circle"></i> Konfirmasi ke WhatsApp Pengurus
            </a>
          ` : ''}
          <a href="#/" class="w-full h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition">
            <i data-lucide="arrow-left"></i> Kembali ke Beranda
          </a>
        </div>
      </div>
    </div>
  `;
}

/**
 * Controller & Listeners
 */
export async function attachJoinListeners(org) {
  const container = document.getElementById('join-dynamic-container');
  _activeUploadedFiles = {};

  try {
    const res = await fetch('api/index.php?action=registration-form', { cache: 'no-store' });
    const data = await res.json();
    if (!data.success || !data.form) {
      throw new Error('Gagal memuat formulir');
    }

    const form = data.form;
    const fields = data.fields || [];

    // Jika pendaftaran ditutup: render closed form banner
    if (!form.is_open) {
      if (container) container.innerHTML = renderClosedFormHtml(org, form);
      return;
    }

    // Jika pendaftaran terbuka: render formulir pendaftaran
    if (container) {
      container.innerHTML = renderOpenFormHtml(org, form, fields);
      attachPublicFormInteractions(org, form, fields);
    }
  } catch (err) {
    if (container) {
      container.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-600">
          <p class="text-xs">Terjadi kesalahan saat memuat formulir pendaftaran.</p>
          <a href="#/" class="text-xs font-bold text-primary mt-2 inline-block">Kembali ke Beranda</a>
        </div>
      `;
    }
  }
}

/**
 * Public Form Interactions: File Chooser, Submit, Reset
 */
function attachPublicFormInteractions(org, form, fields) {
  const formEl = document.getElementById('form-google-registration');
  const submitBtn = document.getElementById('btn-submit-registration');
  const resetBtn = document.getElementById('btn-reset-form');

  // File Upload Handlers
  document.querySelectorAll('.file-upload-wrapper').forEach(wrapper => {
    const key = wrapper.getAttribute('data-key');
    const maxMb = Number(wrapper.getAttribute('data-max-mb') || 5);
    const pickerBox = wrapper.querySelector('.file-picker-box');
    const fileInput = wrapper.querySelector('.public-file-input');
    const previewCard = wrapper.querySelector('.file-preview-card');
    const thumbContainer = wrapper.querySelector('.file-thumb-container');
    const nameEl = wrapper.querySelector('.file-name-text');
    const sizeEl = wrapper.querySelector('.file-size-text');
    const removeBtn = wrapper.querySelector('.btn-remove-file');

    pickerBox?.addEventListener('click', () => fileInput?.click());

    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > maxMb * 1024 * 1024) {
        showToast(`Ukuran berkas melebihi batas maksimal ${maxMb} MB!`, 'warning');
        fileInput.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = (re) => {
        const base64Data = re.target.result;
        _activeUploadedFiles[key] = {
          data: base64Data,
          name: file.name,
          size: file.size,
          mime: file.type
        };

        // Update preview card
        if (nameEl) nameEl.textContent = file.name;
        if (sizeEl) sizeEl.textContent = (file.size / (1024 * 1024)).toFixed(2) + ' MB';

        if (file.type.startsWith('image/')) {
          thumbContainer.innerHTML = `<img src="${base64Data}" class="w-full h-full object-cover">`;
        } else {
          thumbContainer.innerHTML = `<i data-lucide="file-text" class="text-rose-600 text-lg"></i>`;
        }

        pickerBox.classList.add('hidden');
        previewCard.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });

    removeBtn?.addEventListener('click', () => {
      delete _activeUploadedFiles[key];
      if (fileInput) fileInput.value = '';
      previewCard.classList.add('hidden');
      pickerBox.classList.remove('hidden');
    });
  });

  // Reset Form
  resetBtn?.addEventListener('click', async () => {
    if (await showConfirmModal({ title: 'Reset Formulir', message: 'Kosongkan semua isian formulir?', confirmText: 'Kosongkan' })) {
      formEl?.reset();
      _activeUploadedFiles = {};
      document.querySelectorAll('.file-preview-card').forEach(pc => pc.classList.add('hidden'));
      document.querySelectorAll('.file-picker-box').forEach(pb => pb.classList.remove('hidden'));
    }
  });

  // Submit Handler
  formEl?.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Gather answers
    const answers = {};
    let hasError = false;

    fields.forEach(f => {
      const key = f.field_key;
      const isReq = Boolean(f.is_required || f.is_system);
      const type = f.field_type;

      if (type === 'file_upload') {
        const uploaded = _activeUploadedFiles[key];
        if (isReq && !uploaded) {
          showToast(`Berkas untuk '${f.label}' wajib diunggah!`, 'warning');
          hasError = true;
          return;
        }
        if (uploaded) answers[key] = uploaded;
      } else if (type === 'checkboxes') {
        const checked = [];
        formEl.querySelectorAll(`input[name="${key}[]"]:checked`).forEach(c => checked.push(c.value));
        if (isReq && checked.length === 0) {
          showToast(`Pertanyaan '${f.label}' wajib dipilih!`, 'warning');
          hasError = true;
          return;
        }
        answers[key] = checked;
      } else if (type === 'multiple_choice') {
        const selected = formEl.querySelector(`input[name="${key}"]:checked`)?.value;
        if (isReq && !selected) {
          showToast(`Pertanyaan '${f.label}' wajib dipilih!`, 'warning');
          hasError = true;
          return;
        }
        answers[key] = selected || '';
      } else {
        const input = formEl.querySelector(`[name="${key}"]`);
        const val = input ? input.value.trim() : '';
        if (isReq && !val) {
          showToast(`Pertanyaan '${f.label}' wajib diisi!`, 'warning');
          hasError = true;
          return;
        }
        answers[key] = val;
      }
    });

    if (hasError) return;

    // PIN Validation if required
    let pin = '';
    const pinEl = document.getElementById('public-join-pin');
    const pinConfirmEl = document.getElementById('public-join-pin-confirm');
    if (pinEl) {
      pin = pinEl.value.trim();
      const pinConfirm = pinConfirmEl?.value.trim();
      if (!pin || pin.length !== 6 || !/^\d+$/.test(pin)) {
        showToast('PIN harus berupa 6 digit angka!', 'warning');
        return;
      }
      if (pin !== pinConfirm) {
        showToast('Konfirmasi PIN tidak cocok!', 'warning');
        return;
      }
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i data-lucide="loader-2" class="animate-spin"></i><span>Mengirim Tanggapan...</span>';

    try {
      const res = await fetch('api/index.php?action=submit-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: answers.full_name || '',
          nim: answers.nim || '',
          phone: answers.phone || '',
          email: answers.email || '',
          pin,
          answers
        })
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.message || 'Gagal mengirimkan formulir');
      }

      showToast('Tanggapan Anda berhasil direkam!', 'success');
      const container = document.getElementById('join-dynamic-container');
      if (container) {
        container.innerHTML = renderSuccessSubmissionHtml(org, data.reg_number);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });

    } catch (err) {
      showToast(err.message || 'Terjadi kesalahan saat pendaftaran', 'error');
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i data-lucide="send" class="text-xs"></i><span>Kirim Tanggapan</span>';
    }
  });
}
