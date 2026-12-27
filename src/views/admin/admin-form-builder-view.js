/**
 * Ormawa 2.0 - Google Form Builder & Responses Management View (#/admin/form-pendaftaran)
 * Antarmuka Form Builder & Responses Table persis Google Forms untuk Pendaftaran Mahasiswa
 */
import { escapeHtml, formatDateIndo, secureFileUrl } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { store } from '../../core/data-store.js';
import { showToast } from '../../components/toast.js';
import { showConfirmModal } from '../../components/confirm-modal.js';
import { refreshIcons } from '../../core/icons.js';

let _activeTab = 'questions'; // 'questions' | 'responses'
let _formData = null;
let _fields = [];
let _submissions = [];
let _activeQuestionId = null;
let _statusFilter = 'all';
let _searchQuery = '';
let _isSaving = false;

export const QUESTION_TYPES = [
  { value: 'short_text', label: 'Jawaban singkat', icon: 'align-left' },
  { value: 'paragraph', label: 'Paragraf', icon: 'align-justify' },
  { value: 'multiple_choice', label: 'Pilihan ganda', icon: 'circle-dot' },
  { value: 'checkboxes', label: 'Kotak centang', icon: 'check-square' },
  { value: 'dropdown', label: 'Drop-down', icon: 'chevron-down-circle' },
  { value: 'file_upload', label: 'Upload file / Foto', icon: 'upload-cloud' },
  { value: 'date', label: 'Tanggal', icon: 'calendar' },
  { value: 'number', label: 'Angka', icon: 'hash' }
];

export function getTypeLabel(val) {
  const found = QUESTION_TYPES.find(t => t.value === val);
  return found ? found.label : 'Jawaban singkat';
}

export function getTypeIcon(val) {
  const found = QUESTION_TYPES.find(t => t.value === val);
  return found ? found.icon : 'align-left';
}

/**
 * Sync state from current DOM inputs into in-memory _fields & _formData
 * Prevents text typed by the user from being overwritten when questions change
 */
function syncFieldsFromDom() {
  const titleInp = document.getElementById('builder-form-title');
  const descInp = document.getElementById('builder-form-desc');
  if (titleInp && _formData) _formData.title = titleInp.value;
  if (descInp && _formData) _formData.description = descInp.value;

  const cards = document.querySelectorAll('.question-card');
  cards.forEach((card, idx) => {
    if (!_fields[idx]) return;
    const labelInp = card.querySelector('.question-label-input');
    const descInp = card.querySelector('.question-desc-input');
    const reqToggle = card.querySelector('.question-required-toggle');

    if (labelInp && !_fields[idx].is_system) _fields[idx].label = labelInp.value;
    if (descInp) _fields[idx].description = descInp.value;
    if (reqToggle && !_fields[idx].is_system) _fields[idx].is_required = reqToggle.checked ? 1 : 0;

    const optInputs = card.querySelectorAll('.option-item-input');
    if (optInputs.length > 0) {
      const opts = [];
      optInputs.forEach(i => {
        const v = i.value.trim();
        if (v) opts.push(v);
      });
      _fields[idx].options = opts.length > 0 ? opts : ['Opsi 1'];
    }

    if (_fields[idx].field_type === 'file_upload') {
      const allowed = [];
      card.querySelectorAll('.file-type-checkbox:checked').forEach(cb => allowed.push(cb.value));
      const maxSize = Number(card.querySelector('.file-max-size-select')?.value || 5);
      _fields[idx].file_config = {
        allowed_types: allowed.length > 0 ? allowed : ['image', 'pdf'],
        max_size_mb: maxSize
      };
    }
  });
}

export function renderAdminFormBuilderView() {
  const isOpen = _formData ? Boolean(_formData.is_open) : true;
  return `
    <div class="flex flex-col w-full min-w-0 bg-slate-50 min-h-screen pb-24" id="form-builder-root">
      
      <!-- STICKY COMPACT TAB BAR (Directly below admin top-bar h-14) -->
      <div class="sticky top-14 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs">
        <div class="px-2.5 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2">

          <!-- Navigation Tabs -->
          <div class="flex items-center gap-1 sm:gap-3 shrink-0">
            <button type="button" data-tab="questions"
              class="tab-btn py-3 px-1.5 sm:px-2 text-xs font-bold border-b-2 transition flex items-center gap-1 sm:gap-1.5 ${
                _activeTab === 'questions' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-800'
              }">
              <i data-lucide="list-checks" class="w-3.5 h-3.5"></i>
              <span>Pertanyaan</span>
            </button>
            <button type="button" data-tab="responses"
              class="tab-btn py-3 px-1.5 sm:px-2 text-xs font-bold border-b-2 transition flex items-center gap-1 sm:gap-1.5 ${
                _activeTab === 'responses' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-800'
              }">
              <i data-lucide="inbox" class="w-3.5 h-3.5"></i>
              <span>Jawaban</span>
              <span id="tab-response-count" class="px-1.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary">0</span>
            </button>
          </div>

          <!-- Action Buttons (compact, right-aligned) -->
          <div class="flex items-center gap-2 py-2 shrink-0">
            <!-- Registration Status Toggle Switch (Direct toggle, NO popup) -->
            <label class="flex items-center gap-1.5 h-8 px-2.5 rounded-xl ${isOpen ? 'bg-emerald-50/70 border-emerald-300 hover:bg-emerald-100/70' : 'bg-rose-50/70 border-rose-300 hover:bg-rose-100/70'} border cursor-pointer select-none transition-colors shrink-0"
              title="${isOpen ? 'Pendaftaran Dibuka (Klik untuk menutup)' : 'Pendaftaran Ditutup (Klik untuk membuka)'}">
              <span id="header-status-label" class="text-xs font-bold ${isOpen ? 'text-emerald-700' : 'text-rose-600'}">
                ${isOpen ? 'Dibuka' : 'Ditutup'}
              </span>
              <input type="checkbox" id="header-toggle-status" class="sr-only" ${isOpen ? 'checked' : ''}>
              <div id="header-toggle-track" class="w-9 h-5 rounded-full transition-colors duration-200 relative ${isOpen ? 'bg-emerald-500' : 'bg-rose-500'}">
                <div id="header-toggle-thumb" class="w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-200 absolute top-0.5 left-0.5 ${isOpen ? 'translate-x-4' : 'translate-x-0'}"></div>
              </div>
            </label>
          </div>

        </div>
      </div>

      <!-- MAIN TAB CONTENT AREA -->
      <div class="w-full px-4 pt-4 flex flex-col gap-4 lg:max-w-4xl lg:mx-auto" id="form-tab-container">
        <!-- Content will be rendered dynamically based on active tab -->
        <div class="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200 flex flex-col items-center justify-center gap-2">
          <i data-lucide="loader-2" class="w-6 h-6 animate-spin text-primary"></i>
          <p class="text-xs font-medium">Memuat data formulir...</p>
        </div>
      </div>

      <!-- FLOATING SAVE BUTTON (STICKY DI BAWAH KANAN) -->
      <div id="builder-floating-bar" class="${_activeTab === 'questions' ? 'flex' : 'hidden'} fixed bottom-6 left-1/2 -translate-x-1/2 w-full max-w-[430px] lg:left-auto lg:right-8 lg:translate-x-0 lg:w-auto lg:max-w-none px-4 pointer-events-none justify-end z-30">
        <button type="button" id="btn-save-form"
          class="pointer-events-auto h-12 px-5 rounded-full bg-primary hover:bg-primary/90 text-primary-contrast shadow-xl hover:shadow-2xl active:scale-95 flex items-center gap-2 transition cursor-pointer font-bold text-sm"
          title="Simpan Perubahan Formulir">
          <i data-lucide="save" class="w-5 h-5"></i>
          <span>Simpan</span>
        </button>
      </div>

      <!-- MODAL DETAIL JAWABAN INDIVIDU -->
      <div id="modal-submission-detail" class="hidden fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        <div class="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto" id="modal-submission-content">
          <!-- Populated by JS -->
        </div>
      </div>

    </div>
  `;
}

/**
 * Render Content for Tab "Pertanyaan"
 */
function renderQuestionsTab() {
  const form = _formData || {};
  const fields = _fields || [];
  const acad = store.getAcademicLabels();

  return `
    <div class="flex flex-col gap-4 animate-fade-in">

      <!-- GOOGLE FORMS TITLE HEADER CARD -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-xs relative overflow-hidden transition-all focus-within:shadow-md">
        <!-- Top Primary Color Stripe -->
        <div class="h-2 bg-primary w-full"></div>
        
        <div class="p-4 sm:p-5 flex flex-col gap-3">
          <div>
            <label class="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Judul Formulir</label>
            <input type="text" id="builder-form-title" value="${escapeHtml(form.title || `Formulir Pendaftaran ${acad.member_type_label} Baru`)}"
              placeholder="Judul Formulir Pendaftaran"
              class="w-full text-base sm:text-lg font-bold text-slate-900 border-b-2 border-transparent hover:border-slate-200 focus:border-primary focus:outline-none pb-1 transition">
          </div>

          <div>
            <label class="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Deskripsi &amp; Panduan Pendaftaran</label>
            <textarea id="builder-form-desc" rows="2"
              placeholder="Deskripsi formulir, syarat pendaftaran, atau petunjuk pengisian..."
              class="w-full text-xs text-slate-600 border-b-2 border-transparent hover:border-slate-200 focus:border-primary focus:outline-none p-1 transition resize-none">${escapeHtml(form.description || '')}</textarea>
          </div>

          <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-rose-600 font-semibold">
            <span>* Menunjukkan pertanyaan yang wajib diisi</span>
            <span class="text-slate-400 font-normal">Format Form Ormawa</span>
          </div>
        </div>
      </div>

      <!-- QUESTION CARDS LIST -->
      <div class="flex flex-col gap-3.5" id="builder-questions-list">
        ${fields.map((field, idx) => renderQuestionCard(field, idx, fields.length)).join('')}
      </div>

      <!-- BOTTOM HELPER CARD -->
      <div class="bg-white/80 rounded-2xl border border-dashed border-slate-300 p-4 text-center flex flex-col items-center gap-2">
        <p class="text-xs text-slate-500 font-medium">Klik tombol tambah untuk menyisipkan pertanyaan kustom baru</p>
        <button type="button" id="btn-add-question-bottom"
          class="h-10 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-2 border border-slate-200 active:scale-95 transition cursor-pointer">
          <i data-lucide="plus-circle" class="w-4 h-4 text-primary"></i>
          <span>Tambah Pertanyaan Kustom</span>
        </button>
      </div>

    </div>
  `;
}

/**
 * Render Individual Question Card
 */
function renderQuestionCard(field, index, totalCount) {
  const isSystem = Boolean(field.is_system);
  const isRequired = isSystem || Boolean(field.is_required);
  const key = field.field_key || `field_${index}`;
  const type = field.field_type || 'short_text';
  const label = field.label || '';
  const desc = field.description || '';
  const options = Array.isArray(field.options) ? field.options : [];
  const fileConfig = field.file_config || { allowed_types: ['image', 'pdf'], max_size_mb: 5 };

  return `
    <div class="question-card bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 transition-all relative ${
      _activeQuestionId === key ? 'border-l-4 border-l-primary shadow-md' : 'hover:shadow-sm'
    }" data-key="${escapeHtml(key)}" data-index="${index}">
      
      <!-- Row 1: Index + Badge (Left) & Type Dropdown (Right) -->
      <div class="flex items-center justify-between gap-2 pb-2.5">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-xs font-mono font-bold text-slate-400 shrink-0">Pertanyaan ${index + 1}</span>
          ${isSystem ? `
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
              <i data-lucide="lock" class="w-3.5 h-3.5 text-slate-500"></i>
              <span>Sistem · Wajib</span>
            </span>
          ` : ''}
        </div>

        <!-- Custom Sleek Type Selector -->
        <div class="shrink-0 relative type-dropdown-container">
          ${isSystem ? `
            <div class="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <i data-lucide="align-left" class="w-3.5 h-3.5 text-primary"></i>
              <span>Jawaban singkat</span>
            </div>
          ` : `
            <button type="button" class="btn-type-dropdown h-9 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition cursor-pointer select-none"
              data-index="${index}" aria-haspopup="listbox" aria-expanded="false">
              <i data-lucide="${getTypeIcon(type)}" class="w-3.5 h-3.5 text-primary shrink-0"></i>
              <span>${escapeHtml(getTypeLabel(type))}</span>
              <i data-lucide="chevron-down" class="w-3 h-3 text-slate-400 shrink-0"></i>
            </button>
            <div class="type-dropdown-menu hidden absolute right-0 mt-1.5 w-48 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-30 flex flex-col">
              ${QUESTION_TYPES.map(t => `
                <button type="button" class="type-option-item px-3 py-2 text-xs font-medium text-slate-700 hover:bg-primary/10 hover:text-primary flex items-center justify-between transition cursor-pointer text-left ${t.value === type ? 'bg-primary/5 text-primary font-bold' : ''}"
                  data-index="${index}" data-type="${t.value}">
                  <div class="flex items-center gap-2">
                    <i data-lucide="${t.icon}" class="w-3.5 h-3.5"></i>
                    <span>${t.label}</span>
                  </div>
                  ${t.value === type ? '<i data-lucide="check" class="w-3.5 h-3.5 text-primary"></i>' : ''}
                </button>
              `).join('')}
            </div>
          `}
        </div>
      </div>

      <!-- Row 2: Question Label Input (100% full width!) -->
      <div class="pb-2">
        <input type="text" value="${escapeHtml(label)}"
          class="question-label-input w-full text-sm font-bold text-slate-900 border-b border-slate-200 focus:border-primary focus:outline-none pb-1.5 transition placeholder:text-slate-400 placeholder:font-normal"
          placeholder="Tuliskan judul pertanyaan..." ${isSystem ? 'readonly' : ''}>
      </div>

      <!-- Row 3: Description Input (100% full width!) -->
      <div class="pb-3">
        <input type="text" value="${escapeHtml(desc)}"
          class="question-desc-input w-full text-xs text-slate-500 border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none pb-1 transition placeholder:text-slate-400"
          placeholder="Keterangan bantuan di bawah pertanyaan (opsional)...">
      </div>

      <!-- Row 4: Question Body Preview & Options Editor -->
      <div class="py-2 question-body-container">
        ${renderQuestionBody(type, options, fileConfig, isSystem)}
      </div>

      <!-- Row 5: Footer Actions -->
      <div class="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2 text-slate-500">
        
        <!-- Reorder Buttons -->
        <div class="flex items-center gap-1">
          <button type="button" class="btn-move-up size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center transition disabled:opacity-30 disabled:pointer-events-none"
            data-index="${index}" ${index === 0 ? 'disabled' : ''} title="Geser ke Atas">
            <i data-lucide="arrow-up" class="w-4 h-4"></i>
          </button>
          <button type="button" class="btn-move-down size-8 rounded-lg hover:bg-slate-100 flex items-center justify-center transition disabled:opacity-30 disabled:pointer-events-none"
            data-index="${index}" ${index === totalCount - 1 ? 'disabled' : ''} title="Geser ke Bawah">
            <i data-lucide="arrow-down" class="w-4 h-4"></i>
          </button>
        </div>

        <!-- Action Items: Duplicate, Delete, Required Toggle -->
        <div class="flex items-center gap-3">
          ${!isSystem ? `
            <button type="button" class="btn-duplicate-question size-8 rounded-lg hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
              data-index="${index}" title="Duplikasikan Pertanyaan">
              <i data-lucide="copy" class="w-4 h-4"></i>
            </button>
            <button type="button" class="btn-delete-question size-8 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center transition"
              data-index="${index}" title="Hapus Pertanyaan">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
            <div class="h-4 w-px bg-slate-200"></div>
          ` : ''}

          <!-- Wajib Diisi (Required) Toggle Switch -->
          <label class="flex items-center gap-2 cursor-pointer select-none">
            <span class="text-xs font-bold ${isRequired ? 'text-slate-800' : 'text-slate-500'}">Wajib diisi</span>
            <input type="checkbox" class="question-required-toggle sr-only" ${isRequired ? 'checked' : ''} ${isSystem ? 'disabled' : ''}>
            <div class="w-9 h-5 bg-slate-200 rounded-full transition-colors relative ${isRequired ? '!bg-primary' : ''}">
              <div class="w-4 h-4 rounded-full bg-white transition-transform absolute top-0.5 left-0.5 ${isRequired ? 'translate-x-4' : ''}"></div>
            </div>
          </label>
        </div>

      </div>

    </div>
  `;
}

/**
 * Render Question Body Area according to Type
 */
function renderQuestionBody(type, options, fileConfig, isSystem) {
  if (type === 'short_text' || isSystem) {
    return `
      <div class="w-full sm:w-2/3 border-b border-dashed border-slate-300 py-2 text-xs text-slate-400 italic">
        Teks jawaban singkat
      </div>
    `;
  }

  if (type === 'paragraph') {
    return `
      <div class="w-full border-b border-dashed border-slate-300 py-3 text-xs text-slate-400 italic">
        Teks jawaban panjang / paragraf
      </div>
    `;
  }

  if (type === 'multiple_choice' || type === 'checkboxes' || type === 'dropdown') {
    const iconName = type === 'multiple_choice' ? 'circle' : (type === 'checkboxes' ? 'square' : 'chevron-down');
    const opts = options && options.length > 0 ? options : ['Opsi 1'];

    return `
      <div class="flex flex-col gap-2 options-editor-container">
        ${opts.map((opt, oIdx) => `
          <div class="flex items-center gap-2 group">
            <i data-lucide="${iconName}" class="w-4 h-4 text-slate-400 shrink-0"></i>
            <input type="text" value="${escapeHtml(opt)}"
              class="option-item-input flex-1 h-8 px-2 text-xs text-slate-800 border-b border-slate-200 focus:border-primary focus:outline-none transition"
              placeholder="Nama opsi...">
            <button type="button" class="btn-remove-option size-7 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 flex items-center justify-center transition shrink-0"
              data-opt-index="${oIdx}" title="Hapus opsi">
              <i data-lucide="x" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        `).join('')}
        <div class="flex items-center gap-2 pt-1">
          <i data-lucide="${iconName}" class="w-4 h-4 text-slate-300 shrink-0"></i>
          <button type="button" class="btn-add-option text-xs text-primary font-bold hover:underline py-1 cursor-pointer">
            + Tambahkan opsi
          </button>
        </div>
      </div>
    `;
  }

  if (type === 'file_upload') {
    const isImage = fileConfig.allowed_types?.includes('image');
    const isPdf = fileConfig.allowed_types?.includes('pdf');
    const maxSize = fileConfig.max_size_mb || 5;

    return `
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3">
        <div class="flex items-center gap-2 text-xs font-bold text-slate-800">
          <i data-lucide="upload-cloud" class="w-4 h-4 text-primary"></i>
          <span>Pengaturan Berkas &amp; Dokumen</span>
        </div>
        
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <!-- Allowed Types -->
          <div class="flex flex-col gap-1.5">
            <span class="font-bold text-slate-700">Jenis Berkas yang Diizinkan:</span>
            <div class="flex items-center gap-3">
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" class="file-type-checkbox" value="image" ${isImage ? 'checked' : ''}>
                <span class="text-slate-700">Foto / Gambar (JPG, PNG)</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" class="file-type-checkbox" value="pdf" ${isPdf ? 'checked' : ''}>
                <span class="text-slate-700">Dokumen PDF</span>
              </label>
            </div>
          </div>

          <!-- Max Size -->
          <div class="flex flex-col gap-1.5">
            <span class="font-bold text-slate-700">Batas Ukuran Maksimal:</span>
            <select class="file-max-size-select h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800">
              <option value="2" ${maxSize === 2 ? 'selected' : ''}>2 MB</option>
              <option value="5" ${maxSize === 5 ? 'selected' : ''}>5 MB</option>
              <option value="10" ${maxSize === 10 ? 'selected' : ''}>10 MB</option>
              <option value="20" ${maxSize === 20 ? 'selected' : ''}>20 MB</option>
            </select>
          </div>
        </div>

        <div class="border-t border-slate-200 pt-2 flex items-center gap-2 text-xs text-slate-500">
          <i data-lucide="info" class="w-4 h-4 text-primary shrink-0"></i>
          <span>Pendaftar akan melihat kotak unggah berkas resmi dengan pratinjau thumbnail.</span>
        </div>
      </div>
    `;
  }

  if (type === 'date') {
    return `
      <div class="flex items-center gap-2 py-2 text-xs text-slate-400">
        <i data-lucide="calendar" class="w-4 h-4"></i>
        <span class="border-b border-dashed border-slate-300 pb-1">hh / bb / tttt (Pilihan tanggal)</span>
      </div>
    `;
  }

  if (type === 'number') {
    return `
      <div class="w-full sm:w-1/3 border-b border-dashed border-slate-300 py-2 text-xs text-slate-400 italic">
        Jawaban berupa angka
      </div>
    `;
  }

  return '';
}

/**
 * Render Content for Tab "Jawaban"
 */
function renderResponsesTab() {
  const form = _formData || {};
  const isOpen = Boolean(form.is_open);
  const submissions = _submissions || [];

  // Filtered submissions
  let filtered = submissions;
  if (_statusFilter !== 'all') {
    filtered = filtered.filter(s => s.status === _statusFilter);
  }
  if (_searchQuery) {
    const q = _searchQuery.toLowerCase();
    filtered = filtered.filter(s => 
      (s.full_name && s.full_name.toLowerCase().includes(q)) ||
      (s.nim && s.nim.toLowerCase().includes(q)) ||
      (s.phone && s.phone.includes(q)) ||
      (s.email && s.email.toLowerCase().includes(q))
    );
  }

  const acad = store.getAcademicLabels();
  const countPending = submissions.filter(s => s.status === 'pending').length;
  const countApproved = submissions.filter(s => s.status === 'approved').length;
  const countRejected = submissions.filter(s => s.status === 'rejected').length;

  return `
    <div class="flex flex-col gap-4 animate-fade-in">

      <!-- TOP SUMMARY & CONTROL CARD -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col gap-4">
        
        <div class="flex items-center justify-between flex-wrap gap-4 border-b border-slate-100 pb-4">
          <!-- Total Responses Counter -->
          <div class="flex items-center gap-3">
            <h2 class="text-xl sm:text-2xl font-black text-slate-900 font-mono">
              ${submissions.length} <span class="text-xs sm:text-sm font-sans font-bold text-slate-500">Tanggapan Pendaftar</span>
            </h2>
          </div>

          <!-- Status Registration Toggle Switch: "Menerima Tanggapan" -->
          <div class="flex items-center gap-3 bg-slate-50 p-2 sm:px-3 rounded-2xl border border-slate-200">
            <div class="flex flex-col text-right">
              <span class="text-xs font-bold ${isOpen ? 'text-emerald-700' : 'text-rose-600'}">
                ${isOpen ? 'Menerima tanggapan' : 'Tidak menerima tanggapan'}
              </span>
              <span class="text-xs text-slate-400">
                ${isOpen ? `Pendaftaran ${escapeHtml(acad.member_type_label)} DIBUKA` : 'Pendaftaran DITUTUP'}
              </span>
            </div>

            <label class="relative inline-flex items-center cursor-pointer select-none">
              <input type="checkbox" id="toggle-registration-status" class="sr-only peer" ${isOpen ? 'checked' : ''}>
              <div class="w-11 h-6 ${isOpen ? 'bg-emerald-500' : 'bg-rose-500'} peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500 transition-colors"></div>
            </label>
          </div>
        </div>

        <!-- Actions Row: CSV Export & Refresh -->
        <div class="flex items-center justify-between flex-wrap gap-2 pt-1">
          <p class="text-xs text-slate-500">Tabel pendaftar tersimpan secara aman meskipun pendaftaran ditutup.</p>
          <div class="flex items-center gap-2">
            <a href="api/index.php?action=admin-export-submissions-csv" target="_blank"
              class="h-9 px-3.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition flex items-center gap-1.5 active:scale-95">
              <i data-lucide="file-spreadsheet" class="w-4 h-4"></i>
              <span>Ekspor CSV</span>
            </a>
            <button type="button" id="btn-refresh-submissions"
              class="size-9 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center transition active:scale-95 cursor-pointer"
              title="Segarkan Data">
              <i data-lucide="rotate-cw" class="w-4 h-4"></i>
            </button>
          </div>
        </div>

      </div>

      <!-- SEARCH & FILTER PILLS -->
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <!-- Search -->
        <div class="relative flex-1">
          <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
            <i data-lucide="search" class="w-4 h-4"></i>
          </span>
          <input type="text" id="submissions-search" value="${escapeHtml(_searchQuery)}"
            placeholder="Cari berdasarkan ${escapeHtml(acad.student_id_label)}, nama lengkap, atau kontak..."
            class="w-full h-10 pl-9 pr-4 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-primary transition shadow-2xs">
        </div>

        <!-- Status Filter Tabs -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button type="button" data-filter="all"
            class="filter-btn h-9 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              _statusFilter === 'all' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }">
            Semua (${submissions.length})
          </button>
          <button type="button" data-filter="pending"
            class="filter-btn h-9 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              _statusFilter === 'pending' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }">
            Menunggu (${countPending})
          </button>
          <button type="button" data-filter="approved"
            class="filter-btn h-9 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              _statusFilter === 'approved' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }">
            Diterima (${countApproved})
          </button>
          <button type="button" data-filter="rejected"
            class="filter-btn h-9 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              _statusFilter === 'rejected' ? 'bg-primary text-primary-contrast shadow-2xs' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }">
            Ditolak (${countRejected})
          </button>
        </div>
      </div>

      <!-- RESPONSES TABLE CONTAINER -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <th class="py-3 px-3.5 w-12 text-center">No</th>
                <th class="py-3 px-3.5">Waktu Daftar</th>
                <th class="py-3 px-3.5">${escapeHtml(acad.student_id_label)}</th>
                <th class="py-3 px-3.5">Nama Lengkap</th>
                <th class="py-3 px-3.5">Berkas / Foto</th>
                <th class="py-3 px-3.5">Kontak</th>
                <th class="py-3 px-3.5 text-center">Status</th>
                <th class="py-3 px-3.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100" id="submissions-table-body">
              ${renderTableRows(filtered)}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  `;
}

/**
 * Render Table Rows for Responses
 */
function renderTableRows(submissions) {
  if (!submissions || submissions.length === 0) {
    return `
      <tr>
        <td colspan="8" class="py-12 text-center text-slate-400">
          <i data-lucide="inbox" class="w-8 h-8 mx-auto text-slate-300 mb-1 block"></i>
          <span>Belum ada data pendaftaran yang sesuai</span>
        </td>
      </tr>
    `;
  }

  return submissions.map((sub, idx) => {
    const answers = sub.answers || [];
    const fileAns = answers.find(a => a.file_path);

    let statusBadge = '';
    if (sub.status === 'approved') {
      statusBadge = '<span class="px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">Diterima</span>';
    } else if (sub.status === 'rejected') {
      statusBadge = '<span class="px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">Ditolak</span>';
    } else {
      statusBadge = '<span class="px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">Menunggu</span>';
    }

    return `
      <tr class="hover:bg-slate-50/80 transition group" data-sub-id="${sub.id}">
        <td class="py-3 px-3.5 text-center font-mono text-slate-400 font-medium">${idx + 1}</td>
        <td class="py-3 px-3.5 text-slate-500 whitespace-nowrap">${formatDateIndo(sub.created_at)}</td>
        <td class="py-3 px-3.5 font-mono font-bold text-slate-900">${escapeHtml(sub.nim || '-')}</td>
        <td class="py-3 px-3.5 font-bold text-slate-900">${escapeHtml(sub.full_name || '-')}</td>
        <td class="py-3 px-3.5">
          ${fileAns ? `
            <a href="${escapeHtml(secureFileUrl(fileAns.file_path))}" target="_blank"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold hover:bg-slate-200 transition"
              title="Buka Berkas: ${escapeHtml(fileAns.file_name || 'Berkas')}">
              <i data-lucide="${fileAns.file_path.endsWith('.pdf') ? 'file-text' : 'image'}" class="w-3.5 h-3.5 text-primary"></i>
              <span class="max-w-[120px] truncate">${escapeHtml(fileAns.file_name || 'Lihat Berkas')}</span>
            </a>
          ` : `
            <span class="text-slate-400 italic">Tidak ada</span>
          `}
        </td>
        <td class="py-3 px-3.5 text-slate-600">
          <div>${escapeHtml(sub.phone || '-')}</div>
          ${sub.email ? `<div class="text-xs text-slate-400 truncate max-w-[150px]">${escapeHtml(sub.email)}</div>` : ''}
        </td>
        <td class="py-3 px-3.5 text-center">${statusBadge}</td>
        <td class="py-3 px-3.5 text-center">
          <div class="flex items-center justify-center gap-1">
            <button type="button" class="btn-view-detail size-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition active:scale-95 cursor-pointer"
              data-id="${sub.id}" title="Detail Lengkap">
              <i data-lucide="eye" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" class="btn-approve size-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center transition active:scale-95 cursor-pointer"
              data-id="${sub.id}" title="Terima sebagai Anggota Resmi">
              <i data-lucide="check" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" class="btn-reject size-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center transition active:scale-95 cursor-pointer"
              data-id="${sub.id}" title="Tolak Pendaftaran">
              <i data-lucide="x" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" class="btn-delete-sub size-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-rose-600 flex items-center justify-center transition active:scale-95 cursor-pointer"
              data-id="${sub.id}" title="Hapus Data">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

/**
 * Open Submission Detail Dossier
 */
function openSubmissionModal(subId) {
  const sub = _submissions.find(s => Number(s.id) === Number(subId));
  if (!sub) return;

  const modal = document.getElementById('modal-submission-detail');
  const content = document.getElementById('modal-submission-content');
  if (!modal || !content) return;

  const answers = sub.answers || [];

  content.innerHTML = `
    <!-- Modal Header -->
    <div class="flex items-center justify-between border-b border-slate-100 pb-3">
      <div class="flex items-center gap-2.5">
        <div class="size-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold">
          <i data-lucide="id-card" class="w-5 h-5"></i>
        </div>
        <div>
          <h3 class="text-sm sm:text-base font-bold text-slate-900">${escapeHtml(sub.full_name || 'Detail Pendaftar')}</h3>
          <p class="text-xs font-mono text-slate-500">${escapeHtml(store.getAcademicLabels().student_id_label)}: ${escapeHtml(sub.nim || '-')} &bull; Terdaftar: ${formatDateIndo(sub.created_at)}</p>
        </div>
      </div>
      <button type="button" id="btn-close-modal" class="size-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    </div>

    <!-- Applicant Answers Dossier -->
    <div class="flex flex-col gap-3 py-2">
      <!-- Primary Data Card -->
      <div class="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 flex flex-col gap-2">
        <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Data Identitas Utama</span>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span class="text-slate-400 block text-xs">Nama Lengkap</span>
            <span class="font-bold text-slate-900">${escapeHtml(sub.full_name)}</span>
          </div>
          <div>
            <span class="text-slate-400 block text-xs">${escapeHtml(store.getAcademicLabels().student_id_full)}</span>
            <span class="font-mono font-bold text-slate-900">${escapeHtml(sub.nim)}</span>
          </div>
          <div>
            <span class="text-slate-400 block text-xs">Nomor WhatsApp</span>
            <span class="font-semibold text-slate-900">${escapeHtml(sub.phone || '-')}</span>
          </div>
          <div>
            <span class="text-slate-400 block text-xs">Email</span>
            <span class="font-semibold text-slate-900">${escapeHtml(sub.email || '-')}</span>
          </div>
        </div>
      </div>

      <!-- Dynamic Question Answers -->
      ${answers.map(ans => {
        const isFile = Boolean(ans.file_path);
        let valDisplay = '';
        if (isFile) {
          const isImg = ans.file_path.match(/\.(jpg|jpeg|png|webp)$/i);
          valDisplay = `
            <div class="flex flex-col gap-2 mt-1">
              ${isImg ? `
                <a href="${escapeHtml(secureFileUrl(ans.file_path))}" target="_blank" rel="noopener noreferrer"
                  class="block max-w-xs rounded-xl overflow-hidden border border-slate-200 shadow-xs">
                  <img src="${escapeHtml(secureFileUrl(ans.file_path))}" alt="Berkas Unggahan" class="w-full max-h-56 object-cover cursor-pointer hover:opacity-95 transition">
                </a>
              ` : ''}
              <a href="${escapeHtml(secureFileUrl(ans.file_path))}" target="_blank"
                class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold w-max transition">
                <i data-lucide="${ans.file_path.endsWith('.pdf') ? 'file-text' : 'download'}" class="w-3.5 h-3.5 text-primary"></i>
                <span>Unduh Berkas: ${escapeHtml(ans.file_name || 'Dokumen')}</span>
              </a>
            </div>
          `;
        } else {
          valDisplay = `<p class="text-xs text-slate-800 font-medium whitespace-pre-wrap">${escapeHtml(ans.answer_text || '-')}</p>`;
        }

        return `
          <div class="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col gap-1">
            <span class="text-xs font-bold text-slate-500">${escapeHtml(ans.label || ans.field_key)}</span>
            ${valDisplay}
          </div>
        `;
      }).join('')}
    </div>

    <!-- Modal Actions Footer -->
    <div class="pt-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
      <div class="text-xs text-slate-500">
        Status Saat Ini: <span class="font-bold uppercase text-slate-900">${escapeHtml(sub.status)}</span>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" class="btn-modal-action h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          data-id="${sub.id}" data-action="approved">
          <i data-lucide="check" class="w-3.5 h-3.5"></i>
          <span>Terima sebagai Anggota</span>
        </button>
        <button type="button" class="btn-modal-action h-9 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          data-id="${sub.id}" data-action="rejected">
          <i data-lucide="x" class="w-3.5 h-3.5"></i>
          <span>Tolak</span>
        </button>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  refreshIcons();

  document.getElementById('btn-close-modal')?.addEventListener('click', () => {
    modal.classList.add('hidden');
  });

  content.querySelectorAll('.btn-modal-action').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      await updateSubmissionStatus(id, action);
      modal.classList.add('hidden');
    });
  });
}

/**
 * Update Submission Status API
 */
async function updateSubmissionStatus(subId, status) {
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-update-submission-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submission_id: subId, status })
    });
    if (!res || res.error || res.success === false) {
      throw new Error(res?.message || 'Gagal mengubah status pendaftaran');
    }

    showToast(res.message || 'Status pendaftaran berhasil diperbarui', 'success');
    await loadSubmissions();
    renderActiveTab();
  } catch (err) {
    showToast(err.message || 'Terjadi kesalahan', 'error');
  }
}

/**
 * Delete Submission API
 */
async function deleteSubmission(subId) {
  if (!(await showConfirmModal({ title: 'Hapus Data Pendaftaran', message: 'Apakah Anda yakin ingin menghapus data pendaftaran ini beserta seluruh berkasnya?', confirmText: 'Hapus' }))) {
    return;
  }

  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-delete-submission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submission_id: subId })
    });
    if (!res || res.error || res.success === false) {
      throw new Error(res?.message || 'Gagal menghapus data pendaftaran');
    }

    showToast('Data pendaftaran berhasil dihapus', 'success');
    await loadSubmissions();
    renderActiveTab();
  } catch (err) {
    showToast(err.message || 'Terjadi kesalahan', 'error');
  }
}

/**
 * Toggle Registration Status
 */
async function toggleRegistrationStatus(isOpen) {
  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-toggle-registration-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_open: isOpen ? 1 : 0 })
    });
    if (!res || res.error || res.success === false) {
      throw new Error(res?.message || 'Gagal mengubah status pendaftaran');
    }

    if (_formData) _formData.is_open = isOpen;
    showToast(res.message || (isOpen ? 'Pendaftaran Dibuka!' : 'Pendaftaran Ditutup!'), 'success');
    
    await store.reloadActiveOrg();
    renderActiveTab();
  } catch (err) {
    showToast(err.message || 'Terjadi kesalahan', 'error');
  }
}

/**
 * Save Entire Registration Form to API
 */
async function saveRegistrationForm() {
  if (_isSaving) return;
  syncFieldsFromDom();

  const acad = store.getAcademicLabels();
  const title = (_formData?.title || '').trim() || `Formulir Pendaftaran ${acad.member_type_label} Baru`;
  const description = (_formData?.description || '').trim();

  // Validate and build clean fields
  const fields = _fields.map((f, idx) => ({
    field_key: f.field_key || `field_${idx}`,
    label: (f.label || '').trim() || `Pertanyaan ${idx + 1}`,
    description: (f.description || '').trim(),
    field_type: f.field_type || 'short_text',
    options: Array.isArray(f.options) ? f.options : [],
    file_config: f.file_config || { allowed_types: ['image', 'pdf'], max_size_mb: 5 },
    is_required: f.is_required ? 1 : 0,
    is_system: f.is_system ? 1 : 0,
    sort_order: idx + 1
  }));

  _isSaving = true;
  const saveBtn = document.getElementById('btn-save-form');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i data-lucide="loader-2" class="w-5 h-5 animate-spin"></i><span>Menyimpan...</span>';
  }
  refreshIcons();

  try {
    const res = await adminAuth.fetchApi('api/index.php?action=admin-save-registration-form', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        is_open: _formData?.is_open ? 1 : 0,
        fields
      })
    });
    
    if (!res || res.error || res.success === false) {
      throw new Error(res?.message || 'Gagal menyimpan formulir');
    }

    showToast(res.message || 'Formulir pendaftaran berhasil disimpan!', 'success');
    _fields = fields;
    if (_formData) {
      _formData.title = title;
      _formData.description = description;
    }
  } catch (err) {
    console.error('Save registration form error:', err);
    showToast(err.message || 'Terjadi kesalahan saat menyimpan formulir', 'error');
  } finally {
    _isSaving = false;
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<i data-lucide="save" class="w-5 h-5"></i><span>Simpan</span>';
    }
    refreshIcons();
  }
}

/**
 * Load Initial Form Data & Fields from API
 */
async function loadFormData() {
  try {
    const res = await fetch('api/index.php?action=registration-form', { cache: 'no-store' });
    const data = await res.json();
    if (data.success && data.form) {
      _formData = data.form;
      _fields = data.fields || [];
    }
  } catch (err) {
    console.error('Error loading form data:', err);
    showToast('Gagal memuat konfigurasi formulir pendaftaran', 'error');
  }
}

/**
 * Load Submissions List from API
 */
async function loadSubmissions() {
  try {
    const res = await adminAuth.fetchApi(`api/index.php?action=admin-registration-submissions&status=${_statusFilter}&search=${encodeURIComponent(_searchQuery)}`, { cache: 'no-store' });
    if (res && res.success) {
      _submissions = res.submissions || [];
      const badge = document.getElementById('tab-response-count');
      if (badge) badge.textContent = _submissions.length;
    }
  } catch (err) {
    console.error('Error loading submissions:', err);
    showToast('Gagal memuat daftar pendaftar', 'error');
  }
}

/**
 * Render the Current Active Tab Container
 */
function renderActiveTab() {
  const container = document.getElementById('form-tab-container');
  const floatingBar = document.getElementById('builder-floating-bar');
  const headerToggle = document.getElementById('header-toggle-status');
  const headerContainer = headerToggle?.closest('label');
  const headerLabel = document.getElementById('header-status-label');
  const headerTrack = document.getElementById('header-toggle-track');
  const headerThumb = document.getElementById('header-toggle-thumb');

  if (headerToggle && _formData) {
    const isOpen = Boolean(_formData.is_open);
    headerToggle.checked = isOpen;
    if (headerContainer) {
      headerContainer.className = `flex items-center gap-2 h-8 px-2.5 rounded-xl ${isOpen ? 'bg-emerald-50/70 border-emerald-300 hover:bg-emerald-100/70' : 'bg-rose-50/70 border-rose-300 hover:bg-rose-100/70'} border cursor-pointer select-none transition-colors shrink-0`;
      headerContainer.title = isOpen ? 'Pendaftaran Dibuka (Klik untuk menutup)' : 'Pendaftaran Ditutup (Klik untuk membuka)';
    }
    if (headerLabel) {
      headerLabel.textContent = isOpen ? 'Dibuka' : 'Ditutup';
      headerLabel.className = `text-xs font-bold ${isOpen ? 'text-emerald-700' : 'text-rose-600'}`;
    }
    if (headerTrack) {
      headerTrack.className = `w-9 h-5 rounded-full transition-colors duration-200 relative ${isOpen ? 'bg-emerald-500' : 'bg-rose-500'}`;
    }
    if (headerThumb) {
      headerThumb.className = `w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-200 absolute top-0.5 left-0.5 ${isOpen ? 'translate-x-4' : 'translate-x-0'}`;
    }
  }

  if (floatingBar) {
    floatingBar.className = _activeTab === 'questions'
      ? 'flex fixed bottom-6 left-1/2 -translate-x-1/2 w-full max-w-[430px] lg:left-auto lg:right-8 lg:translate-x-0 lg:w-auto lg:max-w-none px-4 pointer-events-none justify-end z-30'
      : 'hidden';
  }

  if (!container) return;

  if (_activeTab === 'questions') {
    container.innerHTML = renderQuestionsTab();
    attachQuestionEvents();
  } else {
    container.innerHTML = renderResponsesTab();
    attachResponseEvents();
  }
  refreshIcons();
}

/**
 * Attach Events for Questions Tab
 */
function attachQuestionEvents() {
  const addButtons = [
    document.getElementById('btn-add-question'),
    document.getElementById('btn-add-question-bottom')
  ];
  addButtons.forEach(btn => {
    btn?.addEventListener('click', () => {
      syncFieldsFromDom();
      const newKey = 'custom_' + Date.now();
      _fields.push({
        field_key: newKey,
        label: 'Pertanyaan Baru',
        description: '',
        field_type: 'short_text',
        options: ['Opsi 1', 'Opsi 2'],
        file_config: { allowed_types: ['image', 'pdf'], max_size_mb: 5 },
        is_required: 0,
        is_system: 0,
        sort_order: _fields.length + 1
      });
      _activeQuestionId = newKey;
      renderActiveTab();
      const newCard = document.querySelector(`[data-key="${newKey}"]`);
      if (newCard) newCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  const cards = document.querySelectorAll('.question-card');
  cards.forEach(card => {
    const key = card.getAttribute('data-key');
    const idx = Number(card.getAttribute('data-index'));

    card.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('select') || e.target.closest('input')) return;
      _activeQuestionId = key;
      cards.forEach(c => c.classList.remove('border-l-4', 'border-l-primary', 'shadow-md'));
      card.classList.add('border-l-4', 'border-l-primary', 'shadow-md');
    });

    // Custom Type Dropdown Toggle
    const typeBtn = card.querySelector('.btn-type-dropdown');
    const typeMenu = card.querySelector('.type-dropdown-menu');

    typeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = !typeMenu.classList.contains('hidden');
      document.querySelectorAll('.type-dropdown-menu').forEach(m => m.classList.add('hidden'));
      document.querySelectorAll('.btn-type-dropdown').forEach(b => b.setAttribute('aria-expanded', 'false'));
      if (!isOpen) {
        typeMenu.classList.remove('hidden');
        typeBtn.setAttribute('aria-expanded', 'true');
        refreshIcons();
      }
    });

    card.querySelectorAll('.type-option-item').forEach(opt => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        syncFieldsFromDom();
        const newType = opt.getAttribute('data-type');
        if (_fields[idx]) {
          _fields[idx].field_type = newType;
          if (['multiple_choice', 'checkboxes', 'dropdown'].includes(newType)) {
            if (!_fields[idx].options || _fields[idx].options.length === 0) {
              _fields[idx].options = ['Opsi 1', 'Opsi 2'];
            }
          }
          renderActiveTab();
        }
      });
    });

    card.querySelector('.btn-move-up')?.addEventListener('click', () => {
      syncFieldsFromDom();
      if (idx > 0) {
        const temp = _fields[idx];
        _fields[idx] = _fields[idx - 1];
        _fields[idx - 1] = temp;
        renderActiveTab();
      }
    });

    card.querySelector('.btn-move-down')?.addEventListener('click', () => {
      syncFieldsFromDom();
      if (idx < _fields.length - 1) {
        const temp = _fields[idx];
        _fields[idx] = _fields[idx + 1];
        _fields[idx + 1] = temp;
        renderActiveTab();
      }
    });

    card.querySelector('.btn-duplicate-question')?.addEventListener('click', () => {
      syncFieldsFromDom();
      const orig = _fields[idx];
      const copy = JSON.parse(JSON.stringify(orig));
      copy.field_key = 'custom_' + Date.now();
      copy.is_system = 0;
      copy.label = copy.label + ' (Salinan)';
      _fields.splice(idx + 1, 0, copy);
      _activeQuestionId = copy.field_key;
      renderActiveTab();
    });

    card.querySelector('.btn-delete-question')?.addEventListener('click', () => {
      syncFieldsFromDom();
      if (_fields[idx]?.is_system) {
        showToast('Pertanyaan sistem wajib tidak dapat dihapus', 'warning');
        return;
      }
      _fields.splice(idx, 1);
      renderActiveTab();
    });

    card.querySelector('.btn-add-option')?.addEventListener('click', () => {
      syncFieldsFromDom();
      if (!_fields[idx].options) _fields[idx].options = [];
      _fields[idx].options.push(`Opsi ${_fields[idx].options.length + 1}`);
      renderActiveTab();
    });

    card.querySelectorAll('.btn-remove-option').forEach(rmBtn => {
      rmBtn.addEventListener('click', () => {
        syncFieldsFromDom();
        const oIdx = Number(rmBtn.getAttribute('data-opt-index'));
        if (_fields[idx]?.options && _fields[idx].options.length > 1) {
          _fields[idx].options.splice(oIdx, 1);
          renderActiveTab();
        } else {
          showToast('Minimal harus ada 1 opsi pilihan', 'warning');
        }
      });
    });
  });

  // Global click outside to dismiss open dropdown menus
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.type-dropdown-container')) {
      document.querySelectorAll('.type-dropdown-menu').forEach(m => m.classList.add('hidden'));
      document.querySelectorAll('.btn-type-dropdown').forEach(b => b.setAttribute('aria-expanded', 'false'));
    }
  });
}

/**
 * Attach Events for Responses Tab
 */
function attachResponseEvents() {
  const toggleStatus = document.getElementById('toggle-registration-status');
  toggleStatus?.addEventListener('change', async (e) => {
    const isChecked = e.target.checked;
    await toggleRegistrationStatus(isChecked);
  });

  document.getElementById('btn-refresh-submissions')?.addEventListener('click', async () => {
    await loadSubmissions();
    renderActiveTab();
    showToast('Data pendaftaran berhasil disegarkan', 'info');
  });

  const searchInput = document.getElementById('submissions-search');
  searchInput?.addEventListener('input', (e) => {
    _searchQuery = e.target.value;
    renderActiveTab();
  });

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      _statusFilter = btn.getAttribute('data-filter') || 'all';
      renderActiveTab();
    });
  });

  document.querySelectorAll('.btn-view-detail').forEach(btn => {
    btn.addEventListener('click', () => openSubmissionModal(btn.getAttribute('data-id')));
  });

  document.querySelectorAll('.btn-approve').forEach(btn => {
    btn.addEventListener('click', () => updateSubmissionStatus(btn.getAttribute('data-id'), 'approved'));
  });

  document.querySelectorAll('.btn-reject').forEach(btn => {
    btn.addEventListener('click', () => updateSubmissionStatus(btn.getAttribute('data-id'), 'rejected'));
  });

  document.querySelectorAll('.btn-delete-sub').forEach(btn => {
    btn.addEventListener('click', () => deleteSubmission(btn.getAttribute('data-id')));
  });
}

/**
 * Main Controller Listeners
 */
export async function attachAdminFormBuilderListeners() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      syncFieldsFromDom();
      _activeTab = btn.getAttribute('data-tab');
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.className = 'tab-btn py-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 border-transparent text-slate-500 hover:text-slate-800';
      });
      btn.className = 'tab-btn py-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 border-primary text-primary';
      renderActiveTab();
    });
  });

  document.getElementById('btn-save-form')?.addEventListener('click', saveRegistrationForm);

  document.getElementById('header-toggle-status')?.addEventListener('change', async (e) => {
    syncFieldsFromDom();
    const isChecked = e.target.checked;

    // Immediate visual update on switch knob
    const headerContainer = e.target.closest('label');
    const headerLabel = document.getElementById('header-status-label');
    const headerTrack = document.getElementById('header-toggle-track');
    const headerThumb = document.getElementById('header-toggle-thumb');
    if (headerContainer) {
      headerContainer.className = `flex items-center gap-2 h-8 px-2.5 rounded-xl ${isChecked ? 'bg-emerald-50/70 border-emerald-300 hover:bg-emerald-100/70' : 'bg-rose-50/70 border-rose-300 hover:bg-rose-100/70'} border cursor-pointer select-none transition-colors shrink-0`;
      headerContainer.title = isChecked ? 'Pendaftaran Dibuka (Klik untuk menutup)' : 'Pendaftaran Ditutup (Klik untuk membuka)';
    }
    if (headerLabel) {
      headerLabel.textContent = isChecked ? 'Dibuka' : 'Ditutup';
      headerLabel.className = `text-xs font-bold ${isChecked ? 'text-emerald-700' : 'text-rose-600'}`;
    }
    if (headerTrack) {
      headerTrack.className = `w-9 h-5 rounded-full transition-colors duration-200 relative ${isChecked ? 'bg-emerald-500' : 'bg-rose-500'}`;
    }
    if (headerThumb) {
      headerThumb.className = `w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-200 absolute top-0.5 left-0.5 ${isChecked ? 'translate-x-4' : 'translate-x-0'}`;
    }

    await toggleRegistrationStatus(isChecked);
  });

  await Promise.all([loadFormData(), loadSubmissions()]);
  renderActiveTab();
}
