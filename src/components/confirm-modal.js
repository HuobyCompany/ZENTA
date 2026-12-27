/**
 * Ormawa 2.0 - Reusable Confirmation Modal
 * Menggantikan native browser confirm() / alert() dengan modal UI yang konsisten.
 */
import { escapeHtml } from '../core/utils.js';

/**
 * Tampilkan modal konfirmasi modern dan kembalikan Promise<boolean>.
 * @param {Object|string} optionsOrMessage
 * @returns {Promise<boolean>}
 */
export function showConfirmModal(optionsOrMessage) {
  const opts = typeof optionsOrMessage === 'string'
    ? { message: optionsOrMessage }
    : (optionsOrMessage || {});

  const {
    title = 'Konfirmasi Tindakan',
    message = 'Apakah Anda yakin ingin melanjutkan?',
    confirmText = 'Ya, Lanjutkan',
    cancelText = 'Batal',
    variant = 'danger' // 'danger' | 'primary' | 'warning'
  } = opts;

  return new Promise((resolve) => {
    const existing = document.getElementById('ormawa-confirm-modal');
    if (existing) existing.remove();

    const iconBg = variant === 'primary'
      ? 'bg-primary/10 text-primary'
      : variant === 'warning'
        ? 'bg-amber-100 text-amber-600'
        : 'bg-rose-100 text-rose-600';

    const confirmBtnClass = variant === 'primary'
      ? 'bg-primary hover:bg-primary-hover text-primary-contrast'
      : variant === 'warning'
        ? 'bg-amber-500 hover:bg-amber-600 text-white'
        : 'bg-rose-600 hover:bg-rose-700 text-white';

    const iconName = variant === 'primary' ? 'check-circle-2' : 'alert-triangle';

    const overlay = document.createElement('div');
    overlay.id = 'ormawa-confirm-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.className = 'fixed inset-0 z-[1100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in';

    overlay.innerHTML = `
      <div class="bg-white rounded-2xl w-full max-w-sm shadow-2xl border border-[#E6E9F2] p-5 flex flex-col gap-4">
        <div class="flex items-start gap-3">
          <div class="size-10 rounded-xl ${iconBg} flex items-center justify-center shrink-0">
            <i data-lucide="${iconName}" class="w-5 h-5"></i>
          </div>
          <div class="min-w-0 flex-1">
            <h3 class="text-sm font-black text-slate-900 leading-snug">${escapeHtml(title)}</h3>
            <p class="text-xs text-slate-600 mt-1 leading-relaxed whitespace-pre-line">${escapeHtml(message)}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <button type="button" id="ormawa-confirm-cancel"
            class="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition active:scale-95">
            ${escapeHtml(cancelText)}
          </button>
          <button type="button" id="ormawa-confirm-ok"
            class="h-10 rounded-xl ${confirmBtnClass} text-xs font-bold transition active:scale-95 shadow-xs">
            ${escapeHtml(confirmText)}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    if (window.lucide?.createIcons) {
      window.lucide.createIcons({ attrs: { class: 'w-5 h-5' }, nameAttr: 'data-lucide', root: overlay });
    }

    const cleanup = (result) => {
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
      resolve(result);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') cleanup(false);
    };

    document.addEventListener('keydown', onKeyDown);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) cleanup(false);
    });
    overlay.querySelector('#ormawa-confirm-cancel')?.addEventListener('click', () => cleanup(false));
    overlay.querySelector('#ormawa-confirm-ok')?.addEventListener('click', () => cleanup(true));
    overlay.querySelector('#ormawa-confirm-ok')?.focus();
  });
}

/**
 * Tampilkan modal input/konfirmasi modern pengganti window.prompt().
 * Mengembalikan string nilai input jika dikonfirmasi, atau null jika dibatalkan.
 * @param {Object} options
 * @returns {Promise<string|null>}
 */
export function showPromptModal(options = {}) {
  const {
    title = 'Masukkan Keterangan',
    message = '',
    inputLabel = 'Keterangan',
    inputPlaceholder = 'Tulis keterangan di sini...',
    defaultValue = '',
    required = false,
    requiredMessage = 'Kolom ini wajib diisi',
    confirmText = 'Simpan',
    cancelText = 'Batal',
    variant = 'primary' // 'danger' | 'primary' | 'warning'
  } = options;

  return new Promise((resolve) => {
    const existing = document.getElementById('ormawa-confirm-modal');
    if (existing) existing.remove();

    const iconBg = variant === 'primary'
      ? 'bg-primary/10 text-primary'
      : variant === 'warning'
        ? 'bg-amber-100 text-amber-600'
        : 'bg-rose-100 text-rose-600';

    const confirmBtnClass = variant === 'primary'
      ? 'bg-primary hover:bg-primary-hover text-primary-contrast'
      : variant === 'warning'
        ? 'bg-amber-500 hover:bg-amber-600 text-white'
        : 'bg-rose-600 hover:bg-rose-700 text-white';

    const iconName = variant === 'primary' ? 'message-square-text' : 'alert-triangle';

    const overlay = document.createElement('div');
    overlay.id = 'ormawa-confirm-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.className = 'fixed inset-0 z-[1100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in';

    overlay.innerHTML = `
      <div class="bg-white rounded-2xl w-full max-w-sm shadow-2xl border border-[#E6E9F2] p-5 flex flex-col gap-4">
        <div class="flex items-start gap-3">
          <div class="size-10 rounded-xl ${iconBg} flex items-center justify-center shrink-0">
            <i data-lucide="${iconName}" class="w-5 h-5"></i>
          </div>
          <div class="min-w-0 flex-1">
            <h3 class="text-sm font-black text-slate-900 leading-snug">${escapeHtml(title)}</h3>
            ${message ? `<p class="text-xs text-slate-600 mt-1 leading-relaxed whitespace-pre-line">${escapeHtml(message)}</p>` : ''}
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="ormawa-prompt-input" class="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
            ${escapeHtml(inputLabel)}${required ? ' *' : ''}
          </label>
          <textarea id="ormawa-prompt-input" rows="3" placeholder="${escapeHtml(inputPlaceholder)}"
            class="w-full px-3 py-2.5 rounded-xl border border-[#E6E9F2] text-xs font-medium text-slate-900 bg-slate-50 focus:bg-white focus:border-primary focus:outline-none transition resize-none">${escapeHtml(defaultValue)}</textarea>
          <p id="ormawa-prompt-error" class="hidden text-[11px] font-semibold text-rose-600"></p>
        </div>
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <button type="button" id="ormawa-confirm-cancel"
            class="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition active:scale-95">
            ${escapeHtml(cancelText)}
          </button>
          <button type="button" id="ormawa-confirm-ok"
            class="h-10 rounded-xl ${confirmBtnClass} text-xs font-bold transition active:scale-95 shadow-xs">
            ${escapeHtml(confirmText)}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    if (window.lucide?.createIcons) {
      window.lucide.createIcons({ attrs: { class: 'w-5 h-5' }, nameAttr: 'data-lucide', root: overlay });
    }

    const inputEl = overlay.querySelector('#ormawa-prompt-input');
    const errorEl = overlay.querySelector('#ormawa-prompt-error');

    const cleanup = (result) => {
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
      resolve(result);
    };

    const submit = () => {
      const val = (inputEl?.value ?? '').trim();
      if (required && !val) {
        if (errorEl) {
          errorEl.textContent = requiredMessage;
          errorEl.classList.remove('hidden');
        }
        inputEl?.focus();
        return;
      }
      cleanup(val);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') cleanup(null);
    };

    document.addEventListener('keydown', onKeyDown);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) cleanup(null);
    });
    overlay.querySelector('#ormawa-confirm-cancel')?.addEventListener('click', () => cleanup(null));
    overlay.querySelector('#ormawa-confirm-ok')?.addEventListener('click', submit);
    inputEl?.focus();
  });
}
