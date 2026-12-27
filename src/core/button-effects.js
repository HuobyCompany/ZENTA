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

  document.addEventListener('click', (e) => {
    const effect = document.documentElement.dataset.btnEffect || 'ripple';
    if (effect === 'none') return;

    const target = e.target?.closest?.(BUTTON_SELECTOR);
    if (!target || target.hasAttribute('disabled') || target.dataset.noFx === '1') return;
    // Hindari mutasi DOM/style pada tombol header, tombol fixed/FAB, atau tautan navigasi agar klik di PC selalu instan
    if (target.closest('header') || window.getComputedStyle(target).position === 'fixed') return;

    if (effect === 'ripple' || effect === 'liquid') {
      requestAnimationFrame(() => spawnRippleOrLiquid(target, e.clientX, e.clientY, effect));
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

/**
 * Mengatur state visual tombol proses (idle | loading | success | error)
 * untuk meningkatkan daya tarik & kejelasan feedback aksi.
 */
export function setButtonProcessState(btn, state = 'idle', labelText = '') {
  if (!btn) return;

  if (!btn.dataset.origHtml) {
    btn.dataset.origHtml = btn.innerHTML;
  }

  clearTimeout(btn._processResetTimer);
  btn.classList.remove('btn-process-loading', 'btn-process-success', 'btn-process-error');

  if (state === 'loading') {
    btn.disabled = true;
    btn.classList.add('btn-process-loading');
    const text = labelText || 'Memproses...';
    btn.innerHTML = `
      <span class="inline-flex items-center justify-center gap-2">
        <span class="size-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0"></span>
        <span>${text}</span>
      </span>
    `;
  } else if (state === 'success') {
    btn.disabled = true;
    btn.classList.add('btn-process-success');
    const text = labelText || 'Berhasil';
    btn.innerHTML = `
      <span class="inline-flex items-center justify-center gap-1.5">
        <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        <span>${text}</span>
      </span>
    `;
  } else if (state === 'error') {
    btn.disabled = false;
    btn.classList.add('btn-process-error');
    if (labelText) {
      btn.innerHTML = `<span>${labelText}</span>`;
    }
    btn._processResetTimer = setTimeout(() => {
      setButtonProcessState(btn, 'idle');
    }, 1100);
  } else {
    btn.disabled = false;
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
    }
  }
}

/**
 * Wrapper praktis untuk menjalankan task async pada tombol proses
 */
export async function withButtonProcess(btn, taskFn, {
  loadingText = 'Memproses...',
  successText = 'Berhasil',
  resetDelay = 1000
} = {}) {
  if (!btn || btn.disabled) return;
  setButtonProcessState(btn, 'loading', loadingText);
  try {
    const result = await taskFn();
    setButtonProcessState(btn, 'success', successText);
    if (resetDelay > 0) {
      await new Promise(r => setTimeout(r, resetDelay));
      setButtonProcessState(btn, 'idle');
    }
    return result;
  } catch (err) {
    setButtonProcessState(btn, 'error');
    throw err;
  }
}
