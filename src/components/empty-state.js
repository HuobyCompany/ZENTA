/**
 * Ormawa 2.0 - Empty State & Error State Component
 * Mendukung aksi lanjutan (CTA utama & sekunder) serta ikon Lucide dinamis.
 */
import { escapeHtml } from '../core/utils.js';

export function renderEmptyState({
  icon = 'inbox',
  title = 'Tidak Ada Data',
  description = 'Belum ada informasi yang dapat ditampilkan saat ini.',
  actionText = '',
  actionUrl = '',
  actionId = '',
  actionIcon = 'arrow-right',
  secondaryText = '',
  secondaryUrl = '',
  secondaryId = '',
  containerClass = ''
} = {}) {
  const primaryBtn = actionText
    ? (actionUrl
        ? `<a href="${escapeHtml(actionUrl)}" class="h-9 px-4 rounded-xl bg-primary hover:opacity-95 text-primary-contrast font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition">
             <i data-lucide="${escapeHtml(actionIcon)}" class="w-3.5 h-3.5"></i>
             <span>${escapeHtml(actionText)}</span>
           </a>`
        : actionId
        ? `<button type="button" id="${escapeHtml(actionId)}" class="h-9 px-4 rounded-xl bg-primary hover:opacity-95 text-primary-contrast font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition">
             <i data-lucide="${escapeHtml(actionIcon)}" class="w-3.5 h-3.5"></i>
             <span>${escapeHtml(actionText)}</span>
           </button>`
        : '')
    : '';

  const secondaryBtn = secondaryText
    ? (secondaryUrl
        ? `<a href="${escapeHtml(secondaryUrl)}" class="h-9 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 active:scale-95 transition">
             <span>${escapeHtml(secondaryText)}</span>
           </a>`
        : secondaryId
        ? `<button type="button" id="${escapeHtml(secondaryId)}" class="h-9 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 active:scale-95 transition">
             <span>${escapeHtml(secondaryText)}</span>
           </button>`
        : '')
    : '';

  return `
    <div class="empty-state ormawa-stagger-item bg-white rounded-[20px] border border-[#E6E9F2] p-8 text-center flex flex-col items-center justify-center gap-2 shadow-2xs ${containerClass}">
      <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-1">
        <i data-lucide="${escapeHtml(icon)}" class="w-6 h-6"></i>
      </div>
      <h3 class="text-sm font-extrabold text-slate-800">${escapeHtml(title)}</h3>
      <p class="text-xs text-slate-500 max-w-xs leading-relaxed">${escapeHtml(description)}</p>
      ${(primaryBtn || secondaryBtn) ? `
        <div class="flex flex-wrap items-center justify-center gap-2 mt-2">
          ${primaryBtn}
          ${secondaryBtn}
        </div>
      ` : ''}
    </div>
  `;
}

export function renderErrorState({
  title = 'Gagal Memuat Data',
  description = 'Terjadi kesalahan saat menghubungi server. Silakan coba lagi.',
  retryId = '',
  retryText = 'Coba Lagi'
} = {}) {
  return `
    <div class="bg-white rounded-2xl border border-rose-200/80 p-6 text-center flex flex-col items-center justify-center gap-2.5 shadow-2xs ormawa-stagger-item">
      <div class="size-11 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center">
        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
      </div>
      <div class="text-sm font-extrabold text-slate-800">${escapeHtml(title)}</div>
      <p class="text-xs text-slate-500 max-w-xs">${escapeHtml(description)}</p>
      ${retryId ? `
        <button type="button" id="${escapeHtml(retryId)}"
          class="mt-1 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition active:scale-95">
          ${escapeHtml(retryText)}
        </button>
      ` : ''}
    </div>
  `;
}
