/**
 * Ormawa 2.0 - Modern Custom Dropdown Component
 * Replaces native OS <select> with a sleek, animated, soft-card UI.
 * Supports dynamic options, icons, subtitles, and two-way sync with standard .value and 'change' events.
 */

import { escapeHtml } from './utils.js';
import { refreshIcons } from './icons.js';

/**
 * Render custom dropdown HTML markup
 * @param {Object} config
 * @param {string} config.id - Element ID for hidden input
 * @param {string} [config.name] - Form field name (defaults to id)
 * @param {Array<string|Object>} config.options - List of options. Can be string or { value, label, icon, subtitle, isHeader }
 * @param {string} [config.value] - Currently selected value
 * @param {string} [config.placeholder] - Placeholder text
 * @param {string} [config.icon] - Leading icon for trigger button
 * @param {string} [config.extraClass] - Extra classes for root wrapper
 * @param {string} [config.buttonClass] - Extra classes for trigger button
 * @param {boolean} [config.required] - Required field
 * @returns {string} HTML markup
 */
export function renderCustomDropdown({
  id,
  name,
  options = [],
  value = '',
  placeholder = 'Pilih opsi...',
  icon = '',
  extraClass = 'w-full',
  buttonClass = '',
  required = false
}) {
  const fieldName = name || id;
  const normalizedOptions = options.map(opt => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return { value: String(opt), label: String(opt) };
    }
    if (opt.isHeader) {
      return {
        isHeader: true,
        label: String(opt.label || opt.title || '')
      };
    }
    return {
      value: String(opt.value ?? ''),
      label: String(opt.label ?? opt.value ?? ''),
      icon: opt.icon || '',
      subtitle: opt.subtitle || ''
    };
  });

  // Find active option
  const activeOpt = normalizedOptions.find(o => !o.isHeader && String(o.value) === String(value)) || null;
  const initialLabel = activeOpt ? activeOpt.label : placeholder;
  const initialIcon = (activeOpt && activeOpt.icon) ? activeOpt.icon : icon;

  const triggerIconHtml = initialIcon ? (
    initialIcon.startsWith('bi-')
      ? `<i class="dropdown-trigger-icon ${escapeHtml(initialIcon)} text-slate-400 group-hover:text-primary transition-colors text-sm shrink-0"></i>`
      : `<i data-lucide="${escapeHtml(initialIcon)}" class="dropdown-trigger-icon w-4 h-4 text-slate-400 group-hover:text-primary transition-colors shrink-0"></i>`
  ) : '';

  return `
    <div class="relative custom-dropdown ${extraClass}" data-custom-dropdown="${escapeHtml(id)}">
      <!-- Hidden input to maintain 100% compatibility with form submit & .value property -->
      <input type="hidden" id="${escapeHtml(id)}" name="${escapeHtml(fieldName)}" value="${escapeHtml(value)}" ${required ? 'required' : ''}>

      <!-- Dropdown Trigger Button -->
      <button type="button" class="dropdown-trigger w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-left focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition group cursor-pointer shadow-2xs ${buttonClass}"
        aria-haspopup="listbox" aria-expanded="false" data-placeholder="${escapeHtml(placeholder)}">
        <div class="flex items-center gap-2.5 min-w-0 pr-2">
          ${triggerIconHtml}
          <span class="dropdown-trigger-label text-xs font-bold ${activeOpt ? 'text-slate-800' : 'text-slate-400'} truncate">
            ${escapeHtml(initialLabel)}
          </span>
        </div>
        <i data-lucide="chevron-down" class="w-4 h-4 text-slate-400 transition-transform duration-200 group-data-[open=true]:rotate-180 shrink-0"></i>
      </button>

      <!-- Dropdown Popover Menu -->
      <div class="dropdown-menu hidden absolute left-0 right-0 top-[calc(100%+6px)] bg-white rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-900/10 p-1.5 z-[120] max-h-72 overflow-y-auto overscroll-contain transition-all"
        style="scrollbar-width: thin;" role="listbox">
        <div class="dropdown-options-list flex flex-col gap-0.5">
          ${renderOptionsHtml(normalizedOptions, value)}
        </div>
      </div>
    </div>
  `;
}

/**
 * Render options list HTML
 */
function renderOptionsHtml(options, activeValue) {
  if (!options || options.length === 0) {
    return `<div class="p-3 text-center text-xs text-slate-400">Tidak ada pilihan</div>`;
  }

  return options.map(opt => {
    if (opt.isHeader) {
      return `
        <div class="px-3 pt-2.5 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 select-none border-t border-slate-100 first:border-t-0 first:pt-1">
          ${escapeHtml(opt.label)}
        </div>
      `;
    }

    const isSelected = String(opt.value) === String(activeValue);
    const iconMarkup = opt.icon ? (
      opt.icon.startsWith('bi-')
        ? `<i class="${escapeHtml(opt.icon)} text-sm ${isSelected ? 'text-primary' : 'text-slate-400 group-hover:text-slate-600'} shrink-0"></i>`
        : `<i data-lucide="${escapeHtml(opt.icon)}" class="w-4 h-4 ${isSelected ? 'text-primary' : 'text-slate-400 group-hover:text-slate-600'} shrink-0"></i>`
    ) : '';

    return `
      <div class="dropdown-option group px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
        isSelected
          ? 'bg-primary/10 text-primary font-bold'
          : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
      }"
        role="option"
        aria-selected="${isSelected ? 'true' : 'false'}"
        data-val="${escapeHtml(opt.value)}"
        data-label="${escapeHtml(opt.label)}"
        ${opt.icon ? `data-icon="${escapeHtml(opt.icon)}"` : ''}>
        <div class="flex items-center gap-2.5 min-w-0 pr-2">
          ${iconMarkup}
          <div class="min-w-0">
            <span class="truncate block leading-snug">${escapeHtml(opt.label)}</span>
            ${opt.subtitle ? `<span class="text-[10px] font-normal text-slate-400 block truncate leading-tight mt-0.5">${escapeHtml(opt.subtitle)}</span>` : ''}
          </div>
        </div>
        ${isSelected ? `<i data-lucide="check" class="w-4 h-4 text-primary font-bold shrink-0"></i>` : ''}
      </div>
    `;
  }).join('');
}

/**
 * Update dropdown options dynamically
 * @param {string} id - Dropdown ID
 * @param {Array<string|Object>} options - New options array
 * @param {string} [selectedValue] - Selected value
 */
export function setDropdownOptions(id, options = [], selectedValue = null) {
  const root = document.querySelector(`[data-custom-dropdown="${id}"]`);
  if (!root) return;

  const normalizedOptions = options.map(opt => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return { value: String(opt), label: String(opt) };
    }
    if (opt.isHeader) {
      return {
        isHeader: true,
        label: String(opt.label || opt.title || '')
      };
    }
    return {
      value: String(opt.value ?? ''),
      label: String(opt.label ?? opt.value ?? ''),
      icon: opt.icon || '',
      subtitle: opt.subtitle || ''
    };
  });

  const input = root.querySelector(`input#${id}`);
  const currentVal = selectedValue !== null ? String(selectedValue) : (input ? input.value : '');
  const listEl = root.querySelector('.dropdown-options-list');
  if (listEl) {
    listEl.innerHTML = renderOptionsHtml(normalizedOptions, currentVal);
    refreshIcons(listEl);
  }

  // Update input and trigger UI
  if (input) {
    input.value = currentVal;
    syncDropdownUI(root, currentVal);
  }
}

/**
 * Set dropdown value programmatically
 * @param {string} id
 * @param {string} value
 */
export function setDropdownValue(id, value) {
  const root = document.querySelector(`[data-custom-dropdown="${id}"]`);
  if (!root) return;
  const input = root.querySelector(`input#${id}`);
  if (input) {
    input.value = String(value);
    syncDropdownUI(root, String(value));
  }
}

/**
 * Sync UI with current input value
 */
function syncDropdownUI(root, value) {
  const trigger = root.querySelector('.dropdown-trigger');
  const labelEl = root.querySelector('.dropdown-trigger-label');
  const iconEl = root.querySelector('.dropdown-trigger-icon');
  const options = root.querySelectorAll('.dropdown-option');

  let matchedOption = null;
  options.forEach(opt => {
    const isMatch = opt.dataset.val === String(value);
    opt.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    if (isMatch) {
      matchedOption = opt;
      opt.className = 'dropdown-option group px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer transition-colors bg-primary/10 text-primary';
      if (!opt.querySelector('[data-lucide="check"]')) {
        const check = document.createElement('i');
        check.setAttribute('data-lucide', 'check');
        check.className = 'w-4 h-4 text-primary font-bold shrink-0';
        opt.appendChild(check);
        refreshIcons(opt);
      }
    } else {
      opt.className = 'dropdown-option group px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors text-slate-700 hover:bg-slate-50 hover:text-slate-900';
      const check = opt.querySelector('[data-lucide="check"]');
      if (check) check.remove();
    }
  });

  if (labelEl) {
    if (matchedOption) {
      labelEl.textContent = matchedOption.dataset.label || matchedOption.textContent.trim();
      labelEl.classList.remove('text-slate-400');
      labelEl.classList.add('text-slate-800');
      if (iconEl && matchedOption.dataset.icon) {
        const iconName = matchedOption.dataset.icon;
        if (iconName.startsWith('bi-')) {
          iconEl.className = `dropdown-trigger-icon ${iconName} text-slate-400 group-hover:text-primary transition-colors text-sm shrink-0`;
        } else {
          iconEl.className = 'dropdown-trigger-icon w-4 h-4 text-slate-400 group-hover:text-primary transition-colors shrink-0';
          iconEl.setAttribute('data-lucide', iconName);
          refreshIcons(iconEl.parentElement);
        }
      }
    } else {
      labelEl.textContent = trigger?.dataset.placeholder || 'Pilih opsi...';
      labelEl.classList.add('text-slate-400');
      labelEl.classList.remove('text-slate-800');
    }
  }
}

/**
 * Initialize all custom dropdowns inside container
 * @param {HTMLElement|Document} container
 */
export function initCustomDropdowns(container = document) {
  const dropdowns = container.querySelectorAll('[data-custom-dropdown]');

  dropdowns.forEach(root => {
    if (root._dropdownInitialized) return;
    root._dropdownInitialized = true;

    const id = root.dataset.customDropdown;
    const input = root.querySelector(`input#${id}`);
    const trigger = root.querySelector('.dropdown-trigger');
    const menu = root.querySelector('.dropdown-menu');

    if (!input || !trigger || !menu) return;

    // Define property getter/setter on input so standard JS: input.value = 'xyz' automatically updates UI!
    let internalVal = input.getAttribute('value') || '';
    try {
      Object.defineProperty(input, 'value', {
        get() {
          return internalVal;
        },
        set(newVal) {
          internalVal = String(newVal ?? '');
          input.setAttribute('value', internalVal);
          syncDropdownUI(root, internalVal);
        },
        configurable: true
      });
    } catch (e) {
      // Fallback if redefine fails
    }

    // Toggle menu
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = !menu.classList.contains('hidden');
      closeAllDropdowns();
      if (!isOpen) {
        openDropdown(root);
      }
    });

    // Select option
    menu.addEventListener('click', (e) => {
      const opt = e.target.closest('.dropdown-option');
      if (!opt) return;
      e.stopPropagation();

      const newVal = opt.dataset.val ?? '';
      input.value = newVal; // triggers custom setter

      // Dispatch change & input events so existing event handlers trigger seamlessly
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('input', { bubbles: true }));

      closeDropdown(root);
    });
  });
}

function openDropdown(root) {
  const trigger = root.querySelector('.dropdown-trigger');
  const menu = root.querySelector('.dropdown-menu');
  if (!trigger || !menu) return;

  trigger.dataset.open = 'true';
  trigger.setAttribute('aria-expanded', 'true');
  menu.classList.remove('hidden', 'ormawa-dropdown-in');
  void menu.offsetWidth;
  menu.classList.add('ormawa-dropdown-in');
  refreshIcons(menu);
}

function closeDropdown(root) {
  const trigger = root.querySelector('.dropdown-trigger');
  const menu = root.querySelector('.dropdown-menu');
  if (!trigger || !menu) return;

  delete trigger.dataset.open;
  trigger.setAttribute('aria-expanded', 'false');
  menu.classList.add('hidden');
}

export function closeAllDropdowns() {
  document.querySelectorAll('[data-custom-dropdown]').forEach(root => {
    closeDropdown(root);
  });
}

/**
 * Update options of an initialized custom dropdown dynamically
 * @param {string} id - Hidden input ID
 * @param {Array<string|Object>} options - New list of options
 * @param {string} [selectedValue=''] - Optional value to set
 */
export function updateCustomDropdownOptions(id, options = [], selectedValue = '') {
  const root = document.querySelector(`[data-custom-dropdown="${id}"]`);
  if (!root) return;
  const listEl = root.querySelector('.dropdown-options-list');
  const input = root.querySelector(`input#${id}`);
  if (!listEl || !input) return;

  const normalizedOptions = options.map(opt => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return { value: String(opt), label: String(opt) };
    }
    if (opt.isHeader) {
      return {
        isHeader: true,
        label: String(opt.label || opt.title || '')
      };
    }
    return {
      value: String(opt.value ?? ''),
      label: String(opt.label ?? opt.value ?? ''),
      icon: opt.icon || '',
      subtitle: opt.subtitle || ''
    };
  });

  listEl.innerHTML = renderOptionsHtml(normalizedOptions, selectedValue);
  input.value = selectedValue;
  syncDropdownUI(root, selectedValue);
  refreshIcons(listEl);
}

// Global outside click & escape key listener
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-custom-dropdown]')) {
      closeAllDropdowns();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllDropdowns();
    }
  });
}
