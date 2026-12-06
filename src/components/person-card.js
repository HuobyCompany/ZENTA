/**
 * Ormawa 2.0 - Person Card Component
 * Desain: Kartu putih minimalis tanpa gradien, sudut 20px, border 1px #E6E9F2
 */
import { escapeHtml, getInitials } from '../core/utils.js';

export function renderPersonCard({ member, divisionId = '', mode = 'grid' }) {
  if (!member) return '';

  const initials = getInitials(member.name);
  const avatarHtml = member.avatar
    ? `<img src="${escapeHtml(member.avatar)}" alt="${escapeHtml(member.name)}" class="w-full h-full object-cover">`
    : `<span class="text-base font-bold text-primary">${initials}</span>`;

  if (mode === 'carousel') {
    return `
      <div class="card-person-item shrink-0 w-[150px] lg:w-full bg-white rounded-[20px] p-3.5 border border-[#E6E9F2] shadow-xs hover:border-slate-300 transition-all flex flex-col items-center text-center cursor-pointer active:scale-95 snap-start"
           data-member-id="${escapeHtml(member.id || '')}"
           data-division-id="${escapeHtml(divisionId)}"
           role="button"
           tabindex="0"
           aria-label="Detail ${escapeHtml(member.name)}">
        <div class="w-14 h-14 rounded-full bg-[var(--color-primary-10)] flex items-center justify-center overflow-hidden mb-2.5 shrink-0">
          ${avatarHtml}
        </div>
        <div class="font-bold text-slate-900 text-[15px] leading-snug line-clamp-1 w-full">
          ${escapeHtml(member.name)}
        </div>
        <div class="text-[13px] font-medium text-slate-500 mt-0.5 leading-snug line-clamp-2 w-full">
          ${escapeHtml(member.role || 'Pengurus')}
        </div>
      </div>
    `;
  }

  return `
    <div class="card-person-item bg-white rounded-[20px] p-4 border border-[#E6E9F2] shadow-xs hover:border-slate-300 transition-all flex flex-col items-center text-center cursor-pointer active:scale-95"
         data-member-id="${escapeHtml(member.id || '')}"
         data-division-id="${escapeHtml(divisionId)}"
         role="button"
         tabindex="0"
         aria-label="Detail ${escapeHtml(member.name)}">
      <div class="w-14 h-14 rounded-full bg-[var(--color-primary-10)] flex items-center justify-center overflow-hidden mb-2.5 shrink-0">
        ${avatarHtml}
      </div>
      <div class="font-bold text-slate-900 text-[16px] leading-snug line-clamp-2 w-full">
        ${escapeHtml(member.name)}
      </div>
      <div class="text-[13px] font-medium text-slate-500 mt-1 leading-tight line-clamp-1 w-full">
        ${escapeHtml(member.role || 'Pengurus')}
      </div>
    </div>
  `;
}
