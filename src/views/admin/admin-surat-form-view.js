/**
 * Ormawa 2.0 - Admin Upload Surat View (Dedicated Page)
 * Rute: #/admin/surat/upload
 */
import { showToast } from '../../components/toast.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { router } from '../../core/router.js';
import { setButtonProcessState } from '../../core/button-effects.js';

export function renderAdminSuratFormView(org) {
  return `
    <div class="flex flex-col w-full flex-1 bg-[var(--color-bg,#F6F7FB)]" id="admin-surat-form-root">
      <!-- MAIN FORM CONTAINER -->
      <div class="max-w-2xl lg:max-w-3xl mx-auto w-full p-4 lg:p-6 flex flex-col gap-5 pb-6 pt-5">
        <form id="form-admin-surat" class="flex flex-col gap-5">

          <!-- CARD 1: JENIS DOKUMEN -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Jenis Dokumen Kesekretariatan *</span>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label class="flex items-center gap-3 p-3.5 rounded-xl border-2 border-slate-200 cursor-pointer hover:border-primary transition has-[:checked]:border-primary has-[:checked]:bg-[var(--color-primary-10)]">
                <input type="radio" name="letter-type" value="incoming" class="accent-primary" checked>
                <div class="size-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <i data-lucide="inbox" class="text-base"></i>
                </div>
                <div class="min-w-0">
                  <span class="text-xs font-black text-slate-800 block">Surat Masuk</span>
                  <span class="text-[10px] text-slate-400 block truncate">Dari instansi luar</span>
                </div>
              </label>

              <label class="flex items-center gap-3 p-3.5 rounded-xl border-2 border-slate-200 cursor-pointer hover:border-emerald-500 transition has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50">
                <input type="radio" name="letter-type" value="outgoing" class="accent-emerald-600">
                <div class="size-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <i data-lucide="send" class="text-base"></i>
                </div>
                <div class="min-w-0">
                  <span class="text-xs font-black text-slate-800 block">Surat Keluar</span>
                  <span class="text-[10px] text-slate-400 block truncate">Dikeluarkan organisasi</span>
                </div>
              </label>

              <label class="flex items-center gap-3 p-3.5 rounded-xl border-2 border-slate-200 cursor-pointer hover:border-violet-500 transition has-[:checked]:border-violet-500 has-[:checked]:bg-violet-50">
                <input type="radio" name="letter-type" value="other" class="accent-violet-600">
                <div class="size-9 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                  <i data-lucide="notebook-pen" class="text-base"></i>
                </div>
                <div class="min-w-0">
                  <span class="text-xs font-black text-slate-800 block">Pemberkasan Lainnya</span>
                  <span class="text-[10px] text-slate-400 block truncate">Notulensi, Proposal, LPJ</span>
                </div>
              </label>
            </div>
          </div>

          <!-- CARD 1B: KETERANGAN OPSIONAL -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Detail Dokumen (Opsional)</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="form-surat-subject" class="text-[11px] font-bold text-slate-600 block mb-1">Perihal / Nama Berkas</label>
                <input type="text" id="form-surat-subject" placeholder="Contoh: Notulensi Rapat Pleno I"
                  class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary">
              </div>
              <div>
                <label for="form-surat-notes" class="text-[11px] font-bold text-slate-600 block mb-1">Catatan Singkat</label>
                <input type="text" id="form-surat-notes" placeholder="Contoh: Rapat Evaluasi Bidang PSDM"
                  class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-primary">
              </div>
            </div>
          </div>

          <!-- CARD 2: BERKAS FILE -->
          <div class="bg-white rounded-2xl p-4 sm:p-5 border border-[#E6E9F2] shadow-2xs flex flex-col gap-3">
            <span class="text-xs font-black uppercase tracking-wider text-slate-700">Berkas File Dokumen *</span>

            <div class="border-2 border-dashed border-slate-200 hover:border-primary/50 rounded-2xl p-6 text-center bg-slate-50/70 hover:bg-slate-50 transition cursor-pointer relative" id="form-surat-drop-zone">
              <input type="file" id="form-surat-file-input" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp" class="hidden" multiple>

              <div class="flex flex-col items-center gap-2" id="form-surat-placeholder">
                <div class="size-12 rounded-2xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center text-2xl shadow-2xs">
                  <i data-lucide="file-up"></i>
                </div>
                <div>
                  <p class="text-xs font-bold text-slate-800">Klik atau tarik file surat ke area ini</p>
                  <p class="text-[11px] text-slate-400 mt-0.5">Bisa pilih lebih dari 1 file. Format PDF, DOC, DOCX, JPG, PNG (Maks 10MB/file)</p>
                </div>
              </div>

              <div id="form-surat-file-display" class="hidden flex-col items-center gap-2 w-full">
                <div id="form-surat-file-list" class="flex flex-col gap-1.5 w-full"></div>
                <button type="button" id="btn-change-surat-file" class="text-xs text-rose-500 font-bold hover:underline">
                  Ganti File
                </button>
              </div>
            </div>
          </div>

          <!-- BOTTOM ACTIONS -->
          <div class="grid grid-cols-2 gap-3 mt-3">
            <a href="#/admin/surat" class="h-12 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs transition active:scale-95">
              <i data-lucide="x-circle" class="text-base text-slate-400"></i>
              <span>Batal</span>
            </a>
            <button type="submit" id="btn-save-surat-bottom" class="h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition active:scale-95">
              <i data-lucide="upload-cloud" class="text-base"></i>
              <span class="truncate">Unggah Surat</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  `;
}

export function attachAdminSuratFormListeners() {
  const dropZone = document.getElementById('form-surat-drop-zone');
  const fileInput = document.getElementById('form-surat-file-input');
  const placeholder = document.getElementById('form-surat-placeholder');
  const fileDisplay = document.getElementById('form-surat-file-display');
  const fileListEl = document.getElementById('form-surat-file-list');
  const changeBtn = document.getElementById('btn-change-surat-file');
  const form = document.getElementById('form-admin-surat');
  let selectedFiles = [];

  const fmtSize = (bytes) => bytes > 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`;

  const renderFileList = () => {
    if (!fileListEl) return;
    fileListEl.innerHTML = selectedFiles.map((f, i) => `
      <div class="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/10 text-primary font-bold text-xs w-full">
        <i data-lucide="file-check" class="text-base shrink-0"></i>
        <span class="truncate flex-1 text-left">${f.name} (${fmtSize(f.size)})</span>
        <button type="button" class="btn-remove-surat-file text-rose-500 hover:text-rose-600 shrink-0" data-index="${i}" aria-label="Hapus file">
          <i data-lucide="x" class="text-sm"></i>
        </button>
      </div>
    `).join('');
    if (window.lucide) window.lucide.createIcons();

    fileListEl.querySelectorAll('.btn-remove-surat-file').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedFiles.splice(Number(btn.dataset.index), 1);
        syncInputFiles();
        updateFileDisplay();
      });
    });
  };

  const syncInputFiles = () => {
    const dt = new DataTransfer();
    selectedFiles.forEach(f => dt.items.add(f));
    fileInput.files = dt.files;
  };

  const updateFileDisplay = () => {
    if (selectedFiles.length) {
      renderFileList();
      placeholder?.classList.add('hidden');
      fileDisplay?.classList.remove('hidden');
      fileDisplay?.classList.add('flex');
    } else {
      if (fileListEl) fileListEl.innerHTML = '';
      placeholder?.classList.remove('hidden');
      fileDisplay?.classList.add('hidden');
      fileDisplay?.classList.remove('flex');
    }
  };

  const addFiles = (files) => {
    const incoming = Array.from(files || []);
    const valid = [];
    for (const f of incoming) {
      if (f.size > 10 * 1024 * 1024) {
        showToast(`File "${f.name}" melebihi 10MB`, 'error');
        continue;
      }
      valid.push(f);
    }
    if (!valid.length) return;
    selectedFiles = selectedFiles.concat(valid);
    syncInputFiles();
    updateFileDisplay();
  };

  if (dropZone && fileInput) {
    dropZone.addEventListener('click', (e) => {
      if (e.target === changeBtn || e.target.closest('.btn-remove-surat-file')) return;
      fileInput.click();
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('border-primary', 'bg-primary/5');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('border-primary', 'bg-primary/5');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-primary', 'bg-primary/5');
      if (e.dataTransfer?.files?.length) {
        addFiles(e.dataTransfer.files);
      }
    });

    fileInput.addEventListener('change', () => {
      addFiles(fileInput.files);
      fileInput.value = '';
    });
  }

  changeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput?.click();
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedFiles.length) {
      showToast('Pilih minimal 1 file surat terlebih dahulu', 'error');
      return;
    }

    const type = document.querySelector('input[name="letter-type"]:checked')?.value || 'incoming';
    const subjectVal = document.getElementById('form-surat-subject')?.value?.trim() || '';
    const notesVal = document.getElementById('form-surat-notes')?.value?.trim() || '';
    const saveBtn = document.getElementById('btn-save-surat-bottom');
    setButtonProcessState(saveBtn, 'loading', 'Mengunggah...');

    let successCount = 0;
    let lastError = '';
    try {
      for (const file of selectedFiles) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('type', type);
        formData.append('original_filename', file.name);
        if (subjectVal && selectedFiles.length === 1) {
          formData.append('subject', subjectVal);
        } else if (subjectVal) {
          formData.append('subject', `${subjectVal} - ${file.name}`);
        }
        if (notesVal) formData.append('notes', notesVal);

        try {
          const res = await adminAuth.fetchApi('api/index.php?action=admin-letters', {
            method: 'POST',
            body: formData
          });
          if (res?.success) {
            successCount++;
          } else {
            lastError = res?.message || `Gagal mengunggah "${file.name}"`;
          }
        } catch {
          lastError = `Gagal mengunggah "${file.name}"`;
        }
      }

      if (successCount === selectedFiles.length) {
        setButtonProcessState(saveBtn, 'success', 'Tersimpan!');
        showToast(`${successCount} dokumen berhasil diarsipkan!`, 'success');
        setTimeout(() => router.navigate('/admin/surat'), 380);
      } else if (successCount > 0) {
        setButtonProcessState(saveBtn, 'idle');
        showToast(`${successCount}/${selectedFiles.length} dokumen berhasil diarsipkan. ${lastError}`, 'error');
        router.navigate('/admin/surat');
      } else {
        setButtonProcessState(saveBtn, 'error');
        showToast(lastError || 'Gagal menyimpan dokumen', 'error');
      }
    } catch {
      setButtonProcessState(saveBtn, 'error');
    }
  });
}
