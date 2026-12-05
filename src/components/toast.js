/**
 * Ormawa 2.0 - Toast Notification Component
 * - Teks disisipkan sebagai textContent (aman dari XSS, tidak lagi memakai innerHTML untuk pesan)
 * - Mengikuti safe-area (notch iPhone) dan tampil di atas bar navigasi/modal
 * - Dibaca pembaca layar (role="status", aria-live)
 */
const MAX_VISIBLE = 3;

export function showToast(message, type = 'info', duration = 3000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    container.className = 'fixed left-1/2 -translate-x-1/2 flex flex-col gap-2 w-[90%] max-w-[380px] pointer-events-none';
    container.style.top = 'calc(env(safe-area-inset-top, 0px) + 12px)';
    container.style.zIndex = '300';
    document.body.appendChild(container);
  }

  // Batasi jumlah toast bertumpuk
  while (container.children.length >= MAX_VISIBLE) {
    container.firstElementChild.remove();
  }

  const icons = {
    success: 'bi-check-circle-fill text-emerald-500',
    error: 'bi-exclamation-triangle-fill text-rose-500',
    warning: 'bi-exclamation-circle-fill text-amber-500',
    info: 'bi-info-circle-fill text-blue-500'
  };

  const toast = document.createElement('div');
  toast.className = 'flex items-center gap-3 px-4 py-3 rounded-2xl bg-white border border-[#E6E9F2] shadow-lg text-slate-800 text-[13px] font-semibold transform transition-all duration-300 -translate-y-3 opacity-0 pointer-events-auto';

  const icon = document.createElement('i');
  icon.className = `bi ${icons[type] || icons.info} text-lg shrink-0`;
  icon.setAttribute('aria-hidden', 'true');

  const text = document.createElement('span');
  text.className = 'flex-1 leading-snug';
  text.textContent = String(message ?? '');

  toast.append(icon, text);
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('-translate-y-3', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');
  });

  setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('-translate-y-3', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}
