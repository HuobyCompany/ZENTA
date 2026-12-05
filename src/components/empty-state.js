/**
 * Ormawa 2.0 - Empty State Component
 */
import { escapeHtml } from '../core/utils.js';

export function renderEmptyState({ title = 'Tidak Ada Data', description = 'Belum ada informasi yang dapat ditampilkan saat ini.', actionText = '', actionUrl = '' }) {
  return `
    <div class="empty-state">
      <div class="empty-state-icon">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" x2="12" y1="8" y2="12"/>
          <line x1="12" x2="12.01" y1="16" y2="16"/>
        </svg>
      </div>
      <h3 class="empty-state-title">${escapeHtml(title)}</h3>
      <p class="empty-state-desc">${escapeHtml(description)}</p>
      ${actionText && actionUrl ? `
        <a href="${actionUrl}" class="btn btn-outline btn-sm" style="margin-top: 8px;">
          ${escapeHtml(actionText)}
        </a>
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
    <div class="bg-white rounded-2xl border border-rose-200/80 p-6 text-center flex flex-col items-center justify-center gap-2.5 shadow-2xs">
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
