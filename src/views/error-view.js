/**
 * Ormawa 2.0 - Error View
 */
import { escapeHtml } from '../core/utils.js';

export function renderErrorView({ title = 'Terjadi Kendala', message = 'Profil data organisasi tidak dapat dimuat atau format data tidak valid.' }) {
  return `
    <div class="mobile-section" style="padding-top: 60px; text-align: center;">
      <div class="card" style="padding: 36px 20px; display: flex; flex-direction: column; align-items: center; gap: 14px;">
        <div style="width: 52px; height: 52px; border-radius: 50%; background: #FEE2E2; color: #DC2626; display: flex; align-items: center; justify-content: center;">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        </div>
        <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--color-text); margin: 0;">${escapeHtml(title)}</h2>
        <p style="font-size: 0.95rem; color: var(--color-text-muted); line-height: 1.5; margin: 0; max-width: 320px;">
          ${escapeHtml(message)}
        </p>
        <button type="button" class="btn btn-primary btn-sm" onclick="window.location.reload();" style="margin-top: 8px;">
          Muat Ulang Halaman
        </button>
      </div>
    </div>
  `;
}
