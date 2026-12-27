/**
 * Ormawa 2.0 - Structure View
 * Halaman Struktur Pengurus Organisasi
 * Route: #/struktur
 */
import { escapeHtml, getInitials, resolvePhotoUrl } from '../core/utils.js';
import { bottomSheet } from '../components/bottom-sheet.js';

// ─────────────────────────────────────────────
// MODULE STATE
// ─────────────────────────────────────────────
let _activePeriodId = null;
let _orgRef = null; // referensi org untuk re-render

// ─────────────────────────────────────────────
// WARNA AVATAR PER DIVISI (cycling palette)
// ─────────────────────────────────────────────
const DIVISION_COLORS = [
  { bg: 'bg-blue-100',    text: 'text-blue-700',    ring: 'ring-blue-300' },
  { bg: 'bg-violet-100',  text: 'text-violet-700',  ring: 'ring-violet-300' },
  { bg: 'bg-rose-100',    text: 'text-rose-700',    ring: 'ring-rose-300' },
  { bg: 'bg-emerald-100', text: 'text-emerald-700', ring: 'ring-emerald-300' },
  { bg: 'bg-amber-100',   text: 'text-amber-700',   ring: 'ring-amber-300' },
  { bg: 'bg-cyan-100',    text: 'text-cyan-700',    ring: 'ring-cyan-300' },
  { bg: 'bg-pink-100',    text: 'text-pink-700',    ring: 'ring-pink-300' },
  { bg: 'bg-indigo-100',  text: 'text-indigo-700',  ring: 'ring-indigo-300' },
];

function getDivisionColor(index) {
  return DIVISION_COLORS[index % DIVISION_COLORS.length];
}

// ─────────────────────────────────────────────
// HELPER: AVATAR
// ─────────────────────────────────────────────
function renderAvatar(member, colorScheme, sizeCls = 'w-14 h-14 text-base') {
  const initials = getInitials(member.name);
  const isCore = member.isCore;
  const ringCls = isCore
    ? 'ring-2 ring-offset-2 ring-amber-400'
    : `ring-1 ring-offset-1 ${colorScheme.ring}`;

  if (member.avatar) {
    const photoSrc = resolvePhotoUrl(member.avatar);
    return `
      <div class="${sizeCls} rounded-full overflow-hidden ${ringCls} ${colorScheme.bg} flex items-center justify-center shrink-0">
        <img src="${escapeHtml(photoSrc)}" alt="${escapeHtml(member.name)}"
          class="w-full h-full object-cover"
          onerror="this.classList.add('hidden');if(this.nextElementSibling)this.nextElementSibling.classList.remove('hidden');">
        <span class="hidden font-bold ${colorScheme.text}">${escapeHtml(initials)}</span>
      </div>`;
  }

  return `
    <div class="${sizeCls} rounded-full ${colorScheme.bg} ${colorScheme.text} ${ringCls}
      flex items-center justify-center font-extrabold shrink-0 tracking-tight">
      ${escapeHtml(initials)}
    </div>`;
}

// ─────────────────────────────────────────────
// HERO
// ─────────────────────────────────────────────
function renderHero(period) {
  return `
    <div class="mx-5 lg:mx-7 mt-4 lg:mt-6 mb-5 rounded-[20px] overflow-hidden relative"
      style="background: linear-gradient(135deg, var(--color-primary) 0%, color-mix(in srgb, var(--color-primary) 70%, #1e1b4b) 100%)">
      <!-- Decorative circles -->
      <div class="absolute -top-6 -right-6 w-28 h-28 rounded-full opacity-10"
        style="background: var(--color-primary-contrast)"></div>
      <div class="absolute -bottom-8 -left-4 w-36 h-36 rounded-full opacity-[0.07]"
        style="background: var(--color-primary-contrast)"></div>

      <div class="relative px-5 py-5 flex items-center gap-4">
        <div class="w-12 h-12 rounded-[14px] bg-white/20 flex items-center justify-center shrink-0">
          <i data-lucide="network" class="w-6 h-6 text-white"></i>
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-white/70 text-xs font-semibold uppercase tracking-widest mb-0.5">Kepengurusan Resmi</p>
          <h1 class="text-white text-base sm:text-lg font-bold leading-snug truncate">
            ${escapeHtml(period.cabinetName || 'Struktur Organisasi')}
          </h1>
          <p class="text-white/80 text-xs font-medium mt-0.5">${escapeHtml(period.name)}</p>
        </div>
      </div>
    </div>`;
}

// ─────────────────────────────────────────────
// PERIOD CHIPS
// ─────────────────────────────────────────────
function renderPeriodChips(periods) {
  if (!periods || periods.length <= 1) return '';
  return `
    <div class="flex gap-2 px-5 lg:px-7 mb-5 overflow-x-auto no-scrollbar" style="scrollbar-width:none">
      ${periods.map(p => `
        <button type="button" data-period-id="${escapeHtml(p.id)}"
          class="structure-period-chip shrink-0 px-4 py-1.5 rounded-full text-[13px] font-semibold border transition active:scale-95
            ${p.id === _activePeriodId
              ? 'bg-primary text-primary-contrast border-primary'
              : 'bg-white text-slate-600 border-[#E6E9F2] hover:border-primary hover:text-primary'}">
          <i data-lucide="calendar" class="mr-1.5 text-[12px]"></i>${escapeHtml(p.name)}
        </button>
      `).join('')}
    </div>`;
}

// ─────────────────────────────────────────────
// STATS ROW
// ─────────────────────────────────────────────
function renderStats(period) {
  const divisions = period.divisions || [];
  const totalMembers = divisions.reduce((sum, d) => sum + (d.members?.length || 0), 0);
  const coreMembers = divisions.reduce((sum, d) =>
    sum + (d.members?.filter(m => m.isCore).length || 0), 0);

  const stats = [
    { icon: 'grid', label: 'Divisi', value: divisions.length, color: 'bg-slate-100 text-slate-700' },
    { icon: 'users', label: 'Anggota', value: totalMembers, color: 'bg-slate-100 text-slate-700' },
    { icon: 'award', label: 'Pengurus Inti', value: coreMembers, color: 'bg-slate-100 text-slate-700' },
  ];

  return `
    <div class="grid grid-cols-3 gap-2.5 lg:gap-4 px-4 lg:px-7 mb-6">
      ${stats.map(s => `
        <div class="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col items-center gap-1.5 text-center shadow-2xs">
          <div class="w-8 h-8 rounded-xl ${s.color} flex items-center justify-center">
            <i data-lucide="${s.icon}" class="w-4 h-4"></i>
          </div>
          <p class="text-lg font-bold text-slate-900 leading-none">${s.value}</p>
          <p class="text-xs font-medium text-slate-500 leading-tight">${s.label}</p>
        </div>
      `).join('')}
    </div>`;
}

// ─────────────────────────────────────────────
// MEMBER CARD
// ─────────────────────────────────────────────
function renderMemberCard(member, divIndex) {
  const color = getDivisionColor(divIndex);
  const isCore = member.isCore;

  return `
    <button type="button"
      class="structure-card bg-white rounded-[16px] border ${isCore ? 'border-amber-200' : 'border-[#E6E9F2]'}
        p-3 flex flex-col items-center text-center gap-2 w-full
        active:scale-[0.96] transition-all duration-200 hover:shadow-md
        opacity-0 translate-y-4"
      data-member-id="${escapeHtml(member.id)}"
      data-div-index="${divIndex}"
      aria-label="Lihat detail ${escapeHtml(member.name)}">

      <!-- Avatar -->
      <div class="relative">
        ${renderAvatar(member, color, 'w-14 h-14 text-[15px]')}
        ${isCore ? `
          <div class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-400 border-2 border-white
            flex items-center justify-center">
            <i data-lucide="star" class="text-white text-[12px]"></i>
          </div>` : ''}
      </div>

      <!-- Role Badge -->
      <span class="px-2 py-0.5 rounded-full text-[12px] font-bold leading-tight max-w-full truncate
        ${isCore ? 'bg-amber-50 text-amber-700' : 'bg-[var(--color-primary-10)] text-primary'}">
        ${escapeHtml(member.role)}
      </span>

      <!-- Name -->
      <p class="text-[12px] font-bold text-slate-900 leading-tight line-clamp-2 w-full">
        ${escapeHtml(member.name)}
      </p>

      <!-- Study Program -->
      <p class="text-[12px] text-slate-400 leading-tight line-clamp-1 w-full -mt-1">
        ${escapeHtml(member.studyProgram || '')}
      </p>
    </button>`;
}

// ─────────────────────────────────────────────
// DIVISION SECTION
// ─────────────────────────────────────────────
function renderDivisionSection(division, divIndex) {
  const color = getDivisionColor(divIndex);
  const members = division.members || [];

  return `
    <div class="px-5 lg:px-7 mb-6 lg:mb-8">
      <!-- Division Header -->
      <div class="flex items-start gap-3 mb-3">
        <div class="w-9 h-9 rounded-[12px] ${color.bg} ${color.text} flex items-center justify-center shrink-0 mt-0.5">
          <i data-lucide="users" class="text-sm"></i>
        </div>
        <div class="flex-1 min-w-0">
          <h2 class="text-[14px] font-extrabold text-slate-900 leading-snug">${escapeHtml(division.name)}</h2>
          ${division.description
            ? `<p class="text-[12px] text-slate-500 leading-relaxed mt-0.5 line-clamp-2">${escapeHtml(division.description)}</p>`
            : ''}
        </div>
      </div>

      <!-- Members Grid -->
      <div class="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 lg:gap-4" data-div-index="${divIndex}">
        ${members.map(m => renderMemberCard(m, divIndex)).join('')}
      </div>
    </div>`;
}

// ─────────────────────────────────────────────
// DIVISIONS CONTAINER (re-renderable)
// ─────────────────────────────────────────────
function renderDivisionsHtml(period) {
  const divisions = period.divisions || [];
  if (!divisions.length) {
    return `
      <div class="px-5 py-10 text-center">
        <i data-lucide="users" class="text-4xl text-slate-200"></i>
        <p class="text-slate-500 text-sm font-medium mt-2">Belum ada data anggota</p>
      </div>`;
  }
  return divisions.map((div, i) => renderDivisionSection(div, i)).join('');
}

// ─────────────────────────────────────────────
// MEMBER DETAIL (Bottom Sheet Content)
// ─────────────────────────────────────────────
function renderMemberDetailHtml(member, division, divIndex) {
  const color = getDivisionColor(divIndex);
  const contact = member.contact || {};
  const instagram = typeof contact === 'object' ? contact.instagram : null;

  return `
    <div class="flex flex-col items-center gap-4 pb-2">

      <!-- Avatar besar -->
      <div class="relative mt-1">
        ${renderAvatar(member, color, 'w-20 h-20 text-xl')}
        ${member.isCore ? `
          <div class="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-400 border-2 border-white
            flex items-center justify-center shadow-sm">
            <i data-lucide="star" class="text-white text-[12px]"></i>
          </div>` : ''}
      </div>

      <!-- Nama & Jabatan -->
      <div class="text-center">
        <h3 class="text-[18px] font-extrabold text-slate-900 leading-snug">${escapeHtml(member.name)}</h3>
        <span class="inline-flex mt-1.5 px-3 py-1 rounded-full text-[12px] font-bold
          ${member.isCore ? 'bg-amber-50 text-amber-700' : 'bg-[var(--color-primary-10)] text-primary'}">
          ${escapeHtml(member.role)}
        </span>
      </div>

      <!-- Divisi -->
      <div class="w-full flex items-center gap-2.5 px-4 py-3 bg-slate-50 rounded-[14px] border border-[#E6E9F2]">
        <div class="w-8 h-8 rounded-[10px] ${color.bg} ${color.text} flex items-center justify-center shrink-0">
          <i data-lucide="grid" class="text-sm"></i>
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-[12px] font-semibold text-slate-400 uppercase tracking-wider">Divisi</p>
          <p class="text-[13px] font-bold text-slate-900 leading-snug truncate">${escapeHtml(division.name)}</p>
        </div>
      </div>

      <!-- Info detail -->
      <div class="w-full flex flex-col gap-2">

        <!-- Prodi -->
        ${member.studyProgram ? `
          <div class="flex items-center gap-3 px-1">
            <div class="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
              <i data-lucide="graduation-cap" class="text-sm"></i>
            </div>
            <div>
              <p class="text-[12px] font-semibold text-slate-400 uppercase tracking-wider">Program Studi</p>
              <p class="text-[13px] font-semibold text-slate-800">${escapeHtml(member.studyProgram)}</p>
            </div>
          </div>` : ''}

        <!-- Bio -->
        ${member.bio ? `
          <div class="flex items-start gap-3 px-1 mt-1">
            <div class="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 mt-0.5">
              <i data-lucide="quote" class="text-sm"></i>
            </div>
            <p class="text-[13px] text-slate-600 leading-relaxed flex-1">${escapeHtml(member.bio)}</p>
          </div>` : ''}

      </div>

      <!-- Kontak -->
      ${instagram ? `
        <div class="w-full border-t border-[#E6E9F2] pt-3 mt-1">
          <p class="text-[12px] font-semibold text-slate-400 uppercase tracking-wider mb-2 px-1">Kontak</p>
          <a href="https://instagram.com/${encodeURIComponent(instagram)}" target="_blank" rel="noopener"
            class="flex items-center gap-3 px-3 py-2.5 rounded-[12px] border border-[#E6E9F2]
              hover:border-pink-300 hover:bg-pink-50 transition active:scale-95">
            <div class="w-8 h-8 rounded-lg bg-gradient-to-br from-pink-500 to-purple-600
              flex items-center justify-center shrink-0">
              <i class="bi bi-instagram text-white text-sm"></i>
            </div>
            <span class="text-[13px] font-semibold text-slate-800 flex-1">@${escapeHtml(instagram)}</span>
            <i data-lucide="external-link" class="text-slate-400 text-sm"></i>
          </a>
        </div>` : ''}

    </div>`;
}

// ─────────────────────────────────────────────
// MAIN RENDER
// ─────────────────────────────────────────────
export function renderStructureView(org) {
  _orgRef = org;
  const periods = org.periods || [];

  if (!periods.length) {
    return `
      <div class="p-6">
        <div class="empty-state ormawa-stagger-item bg-white rounded-[20px] p-8 border border-[#E6E9F2] text-center flex flex-col items-center gap-2 shadow-2xs">
          <div class="size-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-1">
            <i data-lucide="network" class="w-6 h-6"></i>
          </div>
          <p class="font-bold text-slate-800 text-sm">Belum Ada Data Kepengurusan</p>
          <p class="text-xs text-slate-500 max-w-xs">Informasi struktur organisasi akan segera tersedia.</p>
          <a href="#/" class="mt-2 h-9 px-4 rounded-xl bg-primary text-primary-contrast font-bold text-xs inline-flex items-center gap-1.5 active:scale-95 transition">
            <span>Kembali ke Beranda</span>
          </a>
        </div>
      </div>`;
  }

  // Set default period
  if (!_activePeriodId || !periods.find(p => p.id === _activePeriodId)) {
    _activePeriodId = periods[0].id;
  }

  const activePeriod = periods.find(p => p.id === _activePeriodId) || periods[0];

  // Animation style
  const animStyle = `
    <style>
      .structure-card {
        transition: opacity 0.4s ease, transform 0.4s ease, box-shadow 0.2s ease;
      }
      .structure-card.visible {
        opacity: 1 !important;
        transform: translateY(0) !important;
      }
    </style>`;

  return `
    ${animStyle}
    <div class="flex flex-col w-full min-w-0 pb-6" id="structure-view-root">

      ${renderHero(activePeriod)}

      ${renderPeriodChips(periods)}

      <!-- DIVISIONS CONTAINER (re-renderable on period switch) -->
      <div id="structure-divisions-container">
        ${renderDivisionsHtml(activePeriod)}
      </div>

    </div>`;
}

// ─────────────────────────────────────────────
// INTERSECTION OBSERVER (fade-in stagger)
// ─────────────────────────────────────────────
function attachObserver() {
  const cards = document.querySelectorAll('.structure-card');
  if (!cards.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const card = entry.target;
        const delay = parseInt(card.dataset.animDelay || '0');
        setTimeout(() => card.classList.add('visible'), delay);
        observer.unobserve(card);
      }
    });
  }, { threshold: 0.1 });

  cards.forEach((card, i) => {
    card.dataset.animDelay = String((i % 6) * 60); // stagger max 6 kartu, lalu reset
    observer.observe(card);
  });
}

// ─────────────────────────────────────────────
// EVENT LISTENERS
// ─────────────────────────────────────────────
export function attachStructureListeners(org) {
  _orgRef = org;
  const periods = org.periods || [];

  // Period chip switching
  document.querySelectorAll('.structure-period-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const periodId = btn.dataset.periodId;
      if (periodId === _activePeriodId) return;

      _activePeriodId = periodId;

      // Update chip styles
      document.querySelectorAll('.structure-period-chip').forEach(b => {
        const isActive = b.dataset.periodId === periodId;
        b.classList.toggle('bg-primary', isActive);
        b.classList.toggle('text-primary-contrast', isActive);
        b.classList.toggle('border-primary', isActive);
        b.classList.toggle('bg-white', !isActive);
        b.classList.toggle('text-slate-600', !isActive);
        b.classList.toggle('border-[#E6E9F2]', !isActive);
      });

      // Re-render hero, stats, divisions
      const activePeriod = periods.find(p => p.id === periodId) || periods[0];

      const heroEl = document.querySelector('#structure-view-root > div:first-of-type');
      if (heroEl) heroEl.outerHTML = renderHero(activePeriod);

      // Re-render stats
      const statsEl = document.querySelector('.grid.grid-cols-3');
      if (statsEl) {
        const newStats = document.createElement('div');
        newStats.innerHTML = renderStats(activePeriod);
        statsEl.replaceWith(newStats.firstElementChild);
      }

      // Re-render divisions
      const container = document.getElementById('structure-divisions-container');
      if (container) {
        container.innerHTML = renderDivisionsHtml(activePeriod);
        attachCardListeners(activePeriod);
        attachObserver();
      }
    });
  });

  // Member card click listeners
  const activePeriod = periods.find(p => p.id === _activePeriodId) || periods[0];
  attachCardListeners(activePeriod);

  // Initial animation
  requestAnimationFrame(() => attachObserver());
}

function attachCardListeners(activePeriod) {
  document.querySelectorAll('.structure-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const memberId = btn.dataset.memberId;
      const divIndex = parseInt(btn.dataset.divIndex || '0');
      const division = activePeriod.divisions?.[divIndex];
      if (!division) return;
      const member = division.members?.find(m => m.id === memberId);
      if (!member) return;

      bottomSheet.open({
        title: member.name,
        contentHtml: renderMemberDetailHtml(member, division, divIndex)
      });
    });
  });
}
