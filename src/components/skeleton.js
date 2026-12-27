/**
 * Ormawa 2.0 - Reusable Skeleton Loading Presets
 * Menggantikan spinner generik dengan skeleton shimmer yang menyerupai layout konten.
 */

export function renderListSkeleton(count = 5, { showAvatar = true, containerClass = '' } = {}) {
  const items = Array.from({ length: count }, () => `
    <div class="bg-white rounded-2xl p-4 border border-[#E6E9F2] flex items-center gap-3">
      ${showAvatar ? `<div class="ormawa-skeleton size-11 rounded-xl shrink-0"></div>` : ''}
      <div class="flex-1 min-w-0 flex flex-col gap-2">
        <div class="ormawa-skeleton h-3 w-24 rounded-full"></div>
        <div class="ormawa-skeleton h-4 w-3/4 rounded-lg"></div>
        <div class="ormawa-skeleton h-3 w-1/2 rounded-lg"></div>
      </div>
      <div class="ormawa-skeleton h-8 w-16 rounded-lg shrink-0"></div>
    </div>
  `).join('');

  return `<div class="flex flex-col gap-2.5 w-full ${containerClass}" aria-busy="true" aria-label="Memuat daftar">${items}</div>`;
}

export function renderCardGridSkeleton(count = 4, {
  colsClass = 'grid grid-cols-2 lg:grid-cols-3 gap-3',
  aspectClass = 'aspect-[16/10]'
} = {}) {
  const cards = Array.from({ length: count }, () => `
    <div class="bg-white rounded-2xl border border-[#E6E9F2] overflow-hidden flex flex-col">
      <div class="ormawa-skeleton w-full ${aspectClass} rounded-none"></div>
      <div class="p-3.5 flex flex-col gap-2">
        <div class="ormawa-skeleton h-3 w-20 rounded-full"></div>
        <div class="ormawa-skeleton h-4 w-full rounded-lg"></div>
        <div class="ormawa-skeleton h-3.5 w-2/3 rounded-lg"></div>
      </div>
    </div>
  `).join('');

  return `<div class="${colsClass} w-full" aria-busy="true" aria-label="Memuat konten">${cards}</div>`;
}

export function renderDetailSkeleton() {
  return `
    <div class="flex flex-col gap-4 w-full p-4 lg:p-6 max-w-4xl mx-auto" aria-busy="true" aria-label="Memuat detail">
      <div class="ormawa-skeleton w-full aspect-[16/9] rounded-2xl"></div>
      <div class="bg-white rounded-2xl p-5 border border-[#E6E9F2] flex flex-col gap-3">
        <div class="ormawa-skeleton h-4 w-28 rounded-full"></div>
        <div class="ormawa-skeleton h-6 w-4/5 rounded-lg"></div>
        <div class="ormawa-skeleton h-4 w-1/2 rounded-lg"></div>
        <div class="pt-3 border-t border-slate-100 flex flex-col gap-2">
          <div class="ormawa-skeleton h-3.5 w-full rounded-lg"></div>
          <div class="ormawa-skeleton h-3.5 w-full rounded-lg"></div>
          <div class="ormawa-skeleton h-3.5 w-3/4 rounded-lg"></div>
        </div>
      </div>
    </div>
  `;
}

export function renderDashboardSkeleton() {
  return `
    <div class="flex flex-col gap-4 w-full" aria-busy="true" aria-label="Memuat dashboard">
      <div class="ormawa-skeleton h-40 w-full rounded-[24px]"></div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${Array.from({ length: 4 }, () => `<div class="ormawa-skeleton h-24 rounded-2xl"></div>`).join('')}
      </div>
      <div class="ormawa-skeleton h-52 w-full rounded-2xl"></div>
    </div>
  `;
}

export function renderProfileSkeleton(count = 4) {
  return `
    <div class="flex flex-col gap-3 w-full" aria-busy="true" aria-label="Memuat profil">
      <div class="bg-white rounded-2xl p-5 border border-[#E6E9F2] flex items-center gap-4">
        <div class="ormawa-skeleton size-16 rounded-2xl shrink-0"></div>
        <div class="flex-1 flex flex-col gap-2">
          <div class="ormawa-skeleton h-5 w-48 rounded-lg"></div>
          <div class="ormawa-skeleton h-3.5 w-32 rounded-lg"></div>
        </div>
      </div>
      ${renderListSkeleton(count, { showAvatar: false })}
    </div>
  `;
}
