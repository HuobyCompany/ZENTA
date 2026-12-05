/**
 * Ormawa 2.0 - Global Button Animation Effects Engine
 * Menangani efek dinamis berbasis koordinat klik (Ripple & Bubble, Liquid / Gooey)
 * secara otomatis untuk seluruh tombol dan tautan interaktif di aplikasi.
 */

let _initialized = false;

const BUTTON_SELECTOR = 'button:not(:disabled), a[class*="rounded-"], [role="button"]:not([aria-disabled="true"]), .btn';

function spawnRippleOrLiquid(target, clientX, clientY, effect) {
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  // Pastikan kontainer bisa menampung efek tanpa bocor keluar
  const computedPos = window.getComputedStyle(target).position;
  if (computedPos === 'static') {
    target.style.position = 'relative';
  }
  if (window.getComputedStyle(target).overflow !== 'hidden') {
    target.style.overflow = 'hidden';
  }

  const size = Math.max(rect.width, rect.height) * 1.85;
  const x = (clientX ? clientX - rect.left : rect.width / 2) - size / 2;
  const y = (clientY ? clientY - rect.top : rect.height / 2) - size / 2;

  const wave = document.createElement('span');
  wave.className = effect === 'liquid' ? 'ormawa-fx-liquid-wave' : 'ormawa-fx-ripple-wave';
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;
  target.appendChild(wave);
  setTimeout(() => wave.remove(), 650);

  // Tambahan partikel gelembung halus khusus efek Ripple & Bubble
  if (effect === 'ripple') {
    const cx = clientX ? clientX - rect.left : rect.width / 2;
    const cy = clientY ? clientY - rect.top : rect.height / 2;
    for (let i = 0; i < 3; i++) {
      const bubble = document.createElement('span');
      const bSize = 6 + i * 3;
      bubble.className = 'ormawa-fx-bubble';
      bubble.style.width = `${bSize}px`;
      bubble.style.height = `${bSize}px`;
      bubble.style.left = `${cx + (i - 1) * 12}px`;
      bubble.style.top = `${cy}px`;
      bubble.style.animationDelay = `${i * 45}ms`;
      target.appendChild(bubble);
      setTimeout(() => bubble.remove(), 680);
    }
  }
}

export function initGlobalButtonEffects() {
  if (_initialized || typeof document === 'undefined') return;
  _initialized = true;

  document.addEventListener('pointerdown', (e) => {
    const effect = document.documentElement.dataset.btnEffect || 'ripple';
    if (effect === 'none') return;

    const target = e.target?.closest?.(BUTTON_SELECTOR);
    if (!target || target.hasAttribute('disabled') || target.dataset.noFx === '1') return;

    if (effect === 'ripple' || effect === 'liquid') {
      spawnRippleOrLiquid(target, e.clientX, e.clientY, effect);
      return;
    }

    // Untuk squishy, jelly, glow, magnetic: picu kelas animasi penuh agar tap cepat tetap tuntas
    target.classList.remove('ormawa-fx-animating');
    void target.offsetWidth; // Force reflow agar animasi dapat dipicu ulang berturut-turut
    target.classList.add('ormawa-fx-animating');
    clearTimeout(target._ormawaFxTimer);
    target._ormawaFxTimer = setTimeout(() => {
      target.classList.remove('ormawa-fx-animating');
    }, 480);
  }, { passive: true });
}
