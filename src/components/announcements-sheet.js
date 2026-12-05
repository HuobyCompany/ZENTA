/**
 * Ormawa 2.0 - Lembar Pengumuman (bersama)
 * Sebelumnya lonceng di bar atas berperilaku BERBEDA di tiap halaman (Beranda membuka lembar,
 * halaman lain memaksa login). Sekarang satu perilaku di mana pun:
 *   - sudah masuk  -> halaman Notifikasi pribadi
 *   - belum masuk  -> lembar pengumuman publik (tanpa memaksa login)
 * Penanda "belum dibaca" disimpan per perangkat (localStorage, aman jika diblokir).
 */
import { escapeHtml } from '../core/utils.js';
import { bottomSheet } from './bottom-sheet.js';

const SEEN_KEY = 'ormawa_ann_seen';

function signature(org) {
  const list = org?.announcements || [];
  if (!list.length) return '';
  return `${list.length}:${list[0].id ?? list[0].title ?? ''}:${list[0].date ?? ''}`;
}

export function hasUnreadAnnouncements(org) {
  const sig = signature(org);
  if (!sig) return false;
  try {
    return localStorage.getItem(SEEN_KEY) !== sig;
  } catch {
    return true;
  }
}

export function markAnnouncementsSeen(org) {
  try {
    localStorage.setItem(SEEN_KEY, signature(org));
  } catch { /* penyimpanan diblokir: abaikan */ }
  document.querySelectorAll('[data-bell-dot]').forEach((el) => el.remove());
}

export function openAnnouncementsSheet(org) {
  const announcements = org?.announcements || [];
  const content = announcements.length > 0 ? `
    <div class="flex flex-col gap-3">
      ${announcements.map((item) => `
        <article class="p-4 rounded-2xl border border-[#E6E9F2] bg-white">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-[12px] font-bold text-primary bg-[var(--color-primary-10)] px-2 py-0.5 rounded-full">${escapeHtml(item.tag || 'Pengumuman')}</span>
            <span class="text-[12px] text-slate-500">${escapeHtml(item.date || '')}</span>
          </div>
          <h4 class="text-[15px] font-bold text-slate-900 leading-snug">${escapeHtml(item.title || '')}</h4>
          <p class="text-[14px] text-slate-600 leading-relaxed mt-1">${escapeHtml(item.content || '')}</p>
        </article>
      `).join('')}
    </div>
  ` : `
    <div class="py-8 text-center text-[14px] text-slate-500">Belum ada pengumuman terbaru saat ini.</div>
  `;
  bottomSheet.open({ title: 'Pengumuman Organisasi', content });
  markAnnouncementsSeen(org);
}
