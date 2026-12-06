/**
 * Ormawa 2.0 - Bottom Sheet Controller
 * Perbaikan:
 * - Kunci scroll yang BENAR-BENAR bekerja di Safari iOS (body: overflow hidden saja tidak cukup)
 * - Tarik ke bawah untuk menutup (handle & header)
 * - Fokus dipindah ke dialog saat dibuka dan dikembalikan saat ditutup
 * - Aman dipanggil berulang (open saat sudah terbuka tidak mengunci dua kali)
 */

import { refreshIcons } from '../core/icons.js';

export class BottomSheet {
  constructor() {
    this.backdrop = null;
    this.container = null;
    this.content = null;
    this.titleEl = null;
    this.isOpen = false;
    this._scrollY = 0;
    this._lastFocus = null;
    this._drag = null;
    this.init();
  }

  init() {
    if (typeof document === 'undefined') return;
    let existing = document.getElementById('global-bottom-sheet');
    if (!existing) {
      const wrapper = document.createElement('div');
      wrapper.id = 'global-bottom-sheet';
      wrapper.className = 'bottom-sheet-backdrop';
      wrapper.innerHTML = `
        <div class="bottom-sheet-container" role="dialog" aria-modal="true" aria-labelledby="bs-title" tabindex="-1">
          <div class="bottom-sheet-handle-wrap" id="bs-handle">
            <div class="bottom-sheet-handle"></div>
          </div>
          <div class="bottom-sheet-header" id="bs-header">
            <h3 class="bottom-sheet-title" id="bs-title">Detail</h3>
            <button type="button" class="btn-ghost tap-target" id="bs-close-btn" aria-label="Tutup">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="bottom-sheet-content" id="bs-content"></div>
        </div>
      `;
      document.body.appendChild(wrapper);
    }

    this.backdrop = document.getElementById('global-bottom-sheet');
    this.container = this.backdrop.querySelector('.bottom-sheet-container');
    this.titleEl = document.getElementById('bs-title');
    this.content = document.getElementById('bs-content');

    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    document.getElementById('bs-close-btn')?.addEventListener('click', () => this.close());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });

    // Tarik ke bawah untuk menutup
    ['bs-handle', 'bs-header'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('touchstart', (e) => this._dragStart(e), { passive: true });
      el.addEventListener('touchmove', (e) => this._dragMove(e), { passive: true });
      el.addEventListener('touchend', () => this._dragEnd());
      el.addEventListener('touchcancel', () => this._dragEnd());
    });
  }

  _dragStart(e) {
    if (window.innerWidth >= 1024 || !this.isOpen || e.touches.length !== 1) return;
    this._drag = { startY: e.touches[0].clientY, dy: 0, t: Date.now() };
    this.container.classList.add('is-dragging');
  }

  _dragMove(e) {
    if (!this._drag) return;
    const dy = Math.max(0, e.touches[0].clientY - this._drag.startY);
    this._drag.dy = dy;
    this.container.style.transform = `translate(-50%, ${dy}px)`;
  }

  _dragEnd() {
    if (!this._drag) return;
    const { dy, t } = this._drag;
    const velocity = dy / Math.max(1, Date.now() - t); // px per ms
    this._drag = null;
    this.container.classList.remove('is-dragging');
    this.container.style.transform = '';
    if (dy > 110 || velocity > 0.6) this.close();
  }

  _lockScroll() {
    this._scrollY = window.scrollY || window.pageYOffset || 0;
    const b = document.body;
    b.style.position = 'fixed';
    b.style.top = `-${this._scrollY}px`;
    b.style.left = '0';
    b.style.right = '0';
    b.style.width = '100%';
  }

  _unlockScroll() {
    const html = document.documentElement;
    const b = document.body;
    const prevHtmlScroll = html.style.scrollBehavior;
    const prevBodyScroll = b.style.scrollBehavior;

    html.style.scrollBehavior = 'auto';
    b.style.scrollBehavior = 'auto';
    b.style.position = '';
    b.style.top = '';
    b.style.left = '';
    b.style.right = '';
    b.style.width = '';
    window.scrollTo(0, this._scrollY);

    html.style.scrollBehavior = prevHtmlScroll;
    b.style.scrollBehavior = prevBodyScroll;
  }

  open({ title = 'Detail', contentHtml = '', content = '' }) {
    if (!this.backdrop) this.init();
    this.titleEl.textContent = title;
    this.content.innerHTML = contentHtml || content;
    this.content.scrollTop = 0;
    refreshIcons(this.content);

    if (!this.isOpen) {
      this._lastFocus = document.activeElement;
      this._lockScroll();
      this.isOpen = true;
      this.backdrop.classList.add('open');
      // fokus ke dialog agar pembaca layar & papan ketik mengikuti
      setTimeout(() => this.container?.focus({ preventScroll: true }), 50);
    }
  }

  close() {
    if (!this.backdrop || !this.isOpen) return;
    this.backdrop.classList.remove('open');
    this.isOpen = false;
    this._drag = null;
    this.container.classList.remove('is-dragging');
    this.container.style.transform = '';
    this._unlockScroll();
    const f = this._lastFocus;
    this._lastFocus = null;
    if (f && typeof f.focus === 'function' && document.contains(f)) {
      try { f.focus({ preventScroll: true }); } catch { /* abaikan */ }
    }
  }
}

export const bottomSheet = new BottomSheet();
