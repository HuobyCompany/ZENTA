/**
 * Ormawa 2.0 - Event Card Component
 * Desain: Kartu putih minimalis tanpa gradien, sudut 20px, border 1px #E6E9F2
 */
import { escapeHtml, formatDateRange } from '../core/utils.js';

export function renderEventCard({ event, mode = 'carousel' }) {
  if (!event) return '';

  const isPaid = typeof event.price === 'number' && event.price > 0;
  const isInternal = event.category_type === 'internal';
  const rawPriceText = isInternal
    ? 'Internal'
    : isPaid
      ? (event.priceFormatted || ('Rp\u00a0' + Number(event.price).toLocaleString('id-ID')))
      : 'Gratis';
  // Pastikan spasi tidak menyebabkan kata terpisah ke baris baru
  const priceText = rawPriceText.replace(/\s+/g, '\u00a0');

  let statusInfo;
  if (event.status === 'completed' || event.status === 'selesai') {
    statusInfo = {
      label: 'Selesai',
      class: 'bg-slate-100 text-slate-600 border border-slate-200'
    };
  } else if (isInternal) {
    statusInfo = {
      label: 'Internal',
      class: 'bg-rose-50 text-rose-700 border border-rose-200'
    };
  } else if (isPaid) {
    statusInfo = {
      label: priceText,
      class: 'bg-[var(--color-primary-10)] text-primary border border-primary/20'
    };
  } else {
    statusInfo = {
      label: 'Gratis',
      class: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
    };
  }

  // Tentukan ukuran teks secara dinamis berdasarkan panjang teks agar mengecil jika semakin panjang dan tidak turun baris
  const labelLength = statusInfo.label.length;
  let textSizeClass = 'text-[12px]';
  if (labelLength >= 13) {
    textSizeClass = 'text-[9.5px]';
  } else if (labelLength >= 10) {
    textSizeClass = 'text-[12px]';
  } else if (labelLength >= 7) {
    textSizeClass = 'text-[12px]';
  }

  const dateText = formatDateRange(event.startDate, event.endDate);
  const detailUrl = `#/kegiatan/${event.id}`;
  const hasPoster = !!event.poster;

  // Helper render sponsor logos di pojok kiri atas
  const renderSponsors = (sponsors) => {
    if (!sponsors || !sponsors.length) return '<div></div>';
    return `
      <div class="relative z-10 flex items-center gap-1 max-w-[65%] overflow-hidden">
        ${sponsors.map(sp => {
          const logo = typeof sp === 'string' ? sp : (sp.logo || '');
          const name = typeof sp === 'string' ? 'Sponsor' : (sp.name || 'Sponsor');
          return `
            <span class="inline-flex items-center justify-center h-6 px-2 rounded-md bg-white/95 backdrop-blur-xs border border-white/80 shadow-2xs">
              ${logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(name)}" class="h-3.5 max-w-[50px] object-contain">` : `<span class="text-[12px] font-bold text-slate-700">${escapeHtml(name)}</span>`}
            </span>
          `;
        }).join('')}
      </div>
    `;
  };

  if (mode === 'carousel') {
    return `
      <a href="${detailUrl}" data-event-card data-id="${escapeHtml(event.id)}"
         class="shrink-0 w-[260px] lg:w-full bg-white rounded-[20px] border border-[#E6E9F2] shadow-xs hover:border-slate-300 transition-all overflow-hidden flex flex-col group snap-start active:scale-[.98]"
         aria-label="${escapeHtml(event.title)}">
        <!-- Area Poster / Banner Foto (Tanpa Gradien) -->
        <div class="h-32 bg-slate-100 relative p-3 flex items-start justify-between overflow-hidden border-b border-[#E6E9F2]" data-shared-cover="event-cover-${escapeHtml(event.id)}">
          ${hasPoster ? `
            <img src="${escapeHtml(event.poster)}" alt="${escapeHtml(event.title)}" class="absolute inset-0 w-full h-full object-cover">
          ` : `
            <div class="w-full h-full flex items-center justify-center text-slate-300 absolute inset-0">
              <i data-lucide="calendar-days" class="text-4xl"></i>
            </div>
          `}
          <!-- Sponsor Logos (Pojok Kiri Atas) -->
          ${renderSponsors(event.sponsors)}
          <!-- Status Badge -->
          <span class="relative z-10 inline-flex items-center justify-center px-2.5 py-1 rounded-lg ${textSizeClass} font-bold ${statusInfo.class} whitespace-nowrap shrink-0 leading-none shadow-2xs">
            ${statusInfo.label}
          </span>
        </div>

        <div class="p-4 flex flex-col gap-2 flex-1 justify-between">
          <div class="flex flex-col gap-1.5">
            <div class="flex items-center gap-1.5 text-[13px] font-medium text-primary">
              <i data-lucide="calendar" class="text-xs shrink-0"></i>
              <span class="truncate">${escapeHtml(dateText)}</span>
              ${event.time ? `<span class="text-slate-500 shrink-0">• ${escapeHtml(event.time)}</span>` : ''}
            </div>
            <h3 class="font-bold text-slate-900 text-[16px] leading-snug line-clamp-2 group-hover:text-primary transition-colors" data-shared-title="event-title-${escapeHtml(event.id)}">
              ${escapeHtml(event.title)}
            </h3>
          </div>
          <div class="flex items-center gap-1.5 text-[13px] font-medium text-slate-500 pt-1 border-t border-[#E6E9F2]/60 truncate">
            <i data-lucide="map-pin" class="text-xs shrink-0 text-slate-400"></i>
            <span class="truncate">${escapeHtml(event.location || 'Kampus')}</span>
          </div>
        </div>
      </a>
    `;
  }

  // Mode List card
  return `
    <a href="${detailUrl}" data-event-card data-id="${escapeHtml(event.id)}"
       class="w-full bg-white rounded-[20px] border border-[#E6E9F2] shadow-xs hover:border-slate-300 transition-all overflow-hidden flex flex-col mb-3.5 lg:mb-0 group active:scale-[.98]"
       aria-label="${escapeHtml(event.title)}">
      <div class="h-36 bg-slate-100 relative p-3 flex items-start justify-between overflow-hidden border-b border-[#E6E9F2]" data-shared-cover="event-cover-${escapeHtml(event.id)}">
        ${hasPoster ? `
          <img src="${escapeHtml(event.poster)}" alt="${escapeHtml(event.title)}" class="absolute inset-0 w-full h-full object-cover">
        ` : `
          <div class="w-full h-full flex items-center justify-center text-slate-300 absolute inset-0">
            <i data-lucide="calendar-days" class="text-5xl"></i>
          </div>
        `}
        <!-- Sponsor Logos (Pojok Kiri Atas) -->
        ${renderSponsors(event.sponsors)}
        <span class="relative z-10 inline-flex items-center justify-center px-2.5 py-1 rounded-lg ${textSizeClass} font-bold ${statusInfo.class} whitespace-nowrap shrink-0 leading-none shadow-2xs">
          ${statusInfo.label}
        </span>
      </div>

      <div class="p-4 flex flex-col gap-2">
        <div class="flex items-center gap-2 text-[13px] font-medium text-primary">
          <i data-lucide="calendar" class="text-xs shrink-0"></i>
          <span>${escapeHtml(dateText)}</span>
          ${event.time ? `<span>• ${escapeHtml(event.time)}</span>` : ''}
        </div>
        <h3 class="font-bold text-slate-900 text-[18px] leading-snug group-hover:text-primary transition-colors" data-shared-title="event-title-${escapeHtml(event.id)}">
          ${escapeHtml(event.title)}
        </h3>
        ${event.summary ? `<p class="text-[14px] text-slate-600 line-clamp-2 leading-relaxed mt-0.5">${escapeHtml(event.summary)}</p>` : ''}
        <div class="flex items-center gap-1.5 text-[13px] font-medium text-slate-500 pt-2 border-t border-[#E6E9F2]/60 mt-1">
          <i data-lucide="map-pin" class="text-xs shrink-0 text-slate-400"></i>
          <span class="truncate">${escapeHtml(event.location || 'Lokasi Kegiatan')}</span>
        </div>
      </div>
    </a>
  `;
}
