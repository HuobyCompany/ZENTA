/**
 * Ormawa 2.0 - Hold-Down Dropdown Menu (Long-Press-and-Hold)
 *
 * Tap biasa -> perilaku normal tombol (klik biasa tetap jalan).
 * Long-press (~380ms) -> panel dropdown muncul di bawah tombol; geser pointer
 * untuk highlight item (terangkat + haptic), auto-scroll saat pointer masuk
 * zona ambang tepi atas/bawah panel, lepas pointer -> navigasi ke item aktif.
 * Lepas di luar item / batal -> tutup tanpa pindah.
 */
import { escapeHtml } from '../core/utils.js';
import { refreshIcons } from '../core/icons.js';

const HOLD_MS = 380;
const MOVE_TOLERANCE_PX = 14;
const EDGE_ZONE_PX = 64;
const MAX_SCROLL_SPEED = 18; // px per frame

let _hmSeq = 0;
let _hmActive = null; // instance hold-menu yang sedang terbuka (untuk Escape global)

// Listener document-level sekali saja: cegah context menu, native drag, dan Escape selama panel hold-menu terbuka
let _hmDocBound = false;
function _bindHoldMenuDocListeners() {
  if (_hmDocBound) return;
  _hmDocBound = true;
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest?.('.hm-panel')) e.preventDefault();
  });
  document.addEventListener('dragstart', (e) => {
    if (e.target.closest?.('.hm-panel')) e.preventDefault();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !_hmActive) return;
    e.preventDefault();
    _hmActive.close(true);
  });
  // Scroll di luar panel selama gesture -> batalkan popover.
  // Scroll internal .hm-panel (daftar shortcut) tetap diizinkan.
  document.addEventListener('scroll', (e) => {
    if (!_hmActive) return;
    const t = e.target;
    if (t instanceof Element && t.closest?.('.hm-panel')) return;
    _hmActive.close();
  }, true);
}

function _injectHoldMenuStyles() {
  if (document.getElementById('hold-menu-styles')) return;
  const s = document.createElement('style');
  s.id = 'hold-menu-styles';
  s.textContent = `
    .hm-panel {
      position: fixed;
      z-index: 95;
      width: 288px;
      max-width: calc(100vw - 24px);
      top: calc(env(safe-area-inset-top, 0px) + 10px);
      bottom: calc(env(safe-area-inset-bottom, 0px) + 10px);
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: none;
      -ms-overflow-style: none;
      border-radius: 26px;
      padding: 8px 8px 22px;
      background: rgba(255,255,255,.10);
      -webkit-backdrop-filter: blur(26px) saturate(190%);
      backdrop-filter: blur(26px) saturate(190%);
      border: 1px solid rgba(255,255,255,.55);
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.65),
        inset 0 -1px 0 rgba(15,23,42,.04),
        0 24px 60px rgba(15,23,42,.28);
      user-select: none;
      -webkit-user-select: none;
      animation: hm-panel-in .28s cubic-bezier(.34,1.4,.64,1);
    }
    .hm-panel::-webkit-scrollbar { display: none; }
    @keyframes hm-panel-in {
      from { opacity: 0; transform: translateY(-10px) scale(.96); }
      to   { opacity: 1; transform: translateY(0) scale(1); }
    }
    .hm-item {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 10px 12px 10px 24px;
      border-radius: 14px;
      font-size: 13px;
      font-weight: 700;
      color: #334155;
      text-align: left;
      cursor: pointer;
      text-shadow: 0 1px 2px rgba(255,255,255,.55);
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      -webkit-user-drag: none;
      touch-action: none;
      draggable: false;
      transition: transform .3s cubic-bezier(.34,1.56,.64,1), background-color .18s ease, color .18s ease;
    }
    .hm-item.hm-on {
      transform: translateX(8px) scale(1.03);
      background: var(--color-primary-10, rgba(35,71,224,.08));
      color: var(--color-primary, #2347E0);
    }
    .hm-panel.hm-anchored {
      top: auto;
      bottom: 0;
      width: 264px;
      max-height: min(360px, 52vh);
      border-radius: 22px;
      padding: 10px 6px 14px;
      transform: translateX(-50%);
      animation: hm-panel-in-x .28s cubic-bezier(.34,1.4,.64,1);
    }
    @keyframes hm-panel-in-x {
      from { opacity: 0; transform: translate(-50%, -10px) scale(.96); }
      to   { opacity: 1; transform: translate(-50%, 0) scale(1); }
    }
    .hm-head {
      padding: 4px 12px 8px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: .08em;
      text-transform: uppercase;
      color: #64748B;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .hm-head::after {
      content: '';
      flex: 1;
      height: 1px;
      background: rgba(148,163,184,.25);
    }
    /* Sembunyikan chip label scrub footer selama popover shortcut anchored aktif —
       nama section sudah tampil sebagai header di dalam popover */
    body:has(.hm-panel.hm-anchored) #bottom-nav-container .bn-label {
      opacity: 0 !important;
      transform: translate(-50%, 8px) scale(.75) !important;
    }
    .hm-item.hm-on i { color: inherit !important; }
    .hm-sep {
      height: 1px;
      margin: 4px 8px;
      background: rgba(226,232,240,.8);
    }
    @media (prefers-reduced-motion: reduce) {
      .hm-item { transition-duration: .01ms !important; }
    }
  `;
  document.head.appendChild(s);
}

/**
 * @param {HTMLElement} trigger  tombol pemicu (tap -> click normal)
 * @param {() => Array<{href:string,label:string,icon?:string}>} getItems
 */
export function attachHoldMenu(trigger, getItems, { holdMs = HOLD_MS, placement = 'dropdown' } = {}) {
  if (!trigger || trigger.dataset.holdBound === '1') return;
  trigger.dataset.holdBound = '1';
  trigger.style.touchAction = 'none';
  trigger.setAttribute('aria-expanded', 'false');
  if (trigger.tagName === 'BUTTON') trigger.setAttribute('aria-haspopup', 'menu');
  _injectHoldMenuStyles();
  _bindHoldMenuDocListeners();

  const inst = { trigger, close: (restoreFocus) => close(restoreFocus) };
  let mode = 'idle'; // idle | pending | hold
  let timer = null;
  let startX = 0, startY = 0;
  let lastX = 0, lastY = 0;
  let panel = null;
  let listEl = null;
  let rafId = 0;
  let activeUrl = null; // url slot footer yang sedang aktif (mode anchored)

  const vibrate = (ms) => { if (navigator.vibrate) navigator.vibrate(ms); };

  function close(restoreFocus = false) {
    mode = 'idle';
    clearTimeout(timer);
    cancelAnimationFrame(rafId);
    rafId = 0;
    panel?.remove();
    panel = null;
    listEl = null;
    trigger.setAttribute('aria-expanded', 'false');
    if (_hmActive === inst) _hmActive = null;
    if (restoreFocus) {
      try { trigger.focus({ preventScroll: true }); } catch (_) { trigger.focus(); }
    }
  }

  function resolveItems() {
    return ((typeof getItems === 'function' ? getItems({ activeUrl }) : getItems) || [])
      .filter(it => it && it.href && it.label);
  }

  function sectionLabelFor(url) {
    if (!url) return '';
    return document.querySelector(`#bottom-nav-container .bn-item[data-url="${url}"]`)?.dataset?.label || '';
  }

  function renderPanelContent() {
    if (!panel) return;
    const items = resolveItems();
    const head = placement === 'anchored'
      ? `<div class="hm-head">${escapeHtml(sectionLabelFor(activeUrl) || 'Shortcut')}</div>`
      : '';
    panel.innerHTML = head + items.map((it, i) => `
      <button type="button" class="hm-item" role="menuitem" data-hold-index="${i}"
              data-hold-href="${escapeHtml(it.href)}" data-hold-label="${escapeHtml(it.label)}">
        ${it.icon ? `<i data-lucide="${escapeHtml(it.icon)}" class="w-4 h-4 shrink-0"></i>` : ''}
        <span class="truncate">${escapeHtml(it.label)}</span>
      </button>
    `).join('');
    refreshIcons(panel);
  }

  // Posisikan panel tepat di atas center-X slot footer yang aktif.
  // Clamp minimal ke batas shell nav (mobile max-w) — bukan menggeser jauh.
  function positionAnchoredPanel(url) {
    if (!panel || placement !== 'anchored') return;
    const slot = url
      ? document.querySelector(`#bottom-nav-container .bn-item[data-url="${url}"]`)
      : null;
    const r = (slot || trigger).getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const half = panel.offsetWidth / 2 || 132;
    const navRect = document.querySelector('#bottom-nav-container nav')?.getBoundingClientRect();
    const min = (navRect ? navRect.left : 12) + half;
    const max = (navRect ? navRect.right : window.innerWidth - 12) - half;
    panel.style.left = Math.max(min, Math.min(cx, max)) + 'px';
  }

  // Ganti konten popover mengikuti slot footer yang sedang di-scrub.
  // Slot tanpa shortcut -> popover disembunyikan (bukan dihancurkan) agar
  // state gesture tetap konsisten sampai pointerup.
  function syncActiveSlot() {
    if (mode !== 'hold' || placement !== 'anchored' || !panel) return;
    const under = document.elementFromPoint(lastX, lastY)?.closest?.('#bottom-nav-container .bn-item');
    const url = under?.dataset?.url;
    if (!url || url === activeUrl) return;
    activeUrl = url;
    positionAnchoredPanel(url);
    if (!resolveItems().length) {
      panel.style.display = 'none';
      panel.querySelectorAll('.hm-item').forEach(r => r.classList.remove('hm-on'));
      return;
    }
    if (panel.style.display === 'none') panel.style.display = '';
    const st = panel.scrollTop;
    renderPanelContent();
    panel.scrollTop = st;
    updateHighlight();
  }

  function open() {
    activeUrl = trigger.dataset?.url || null;
    if (!resolveItems().length) {
      mode = 'idle';
      activeUrl = null;
      if (_hmActive === inst) _hmActive = null;
      return;
    }

    mode = 'hold';
    _hmActive = inst;
    trigger.setAttribute('aria-expanded', 'true');
    const rect = trigger.getBoundingClientRect();
    panel = document.createElement('div');
    panel.className = 'hm-panel' + (placement === 'anchored' ? ' hm-anchored' : '');
    panel.setAttribute('role', 'menu');
    if (placement === 'anchored') {
      // Posisi horizontal diatur positionAnchoredPanel() mengikuti slot aktif
      panel.style.bottom = Math.max(8, window.innerHeight - rect.top + 10) + 'px';
    } else {
      // Full-height: top/bottom diatur via CSS (safe-area aware); horizontal mengikuti tombol
      panel.style.left = Math.max(12, Math.min(rect.left, window.innerWidth - 312)) + 'px';
    }
    renderPanelContent();

    document.body.appendChild(panel);
    if (placement === 'anchored') positionAnchoredPanel(activeUrl);

    listEl = panel;
    vibrate(14);
    updateHighlight();
    rafId = requestAnimationFrame(autoScrollLoop);
  }

  function itemAtPoint(x, y) {
    if (!panel) return -1;
    const el = document.elementFromPoint(x, y);
    const row = el?.closest?.('.hm-item');
    return (row && panel.contains(row)) ? Number(row.dataset.holdIndex) : -1;
  }

  function updateHighlight() {
    if (!panel) return;
    const idx = itemAtPoint(lastX, lastY);
    panel.querySelectorAll('.hm-item').forEach((row) => {
      const on = Number(row.dataset.holdIndex) === idx;
      row.classList.toggle('hm-on', on);
    });
  }

  function autoScrollLoop() {
    if (mode !== 'hold' || !panel) return;
    // Panel disembunyikan (slot tanpa shortcut) -> lewati hit-test/scroll,
    // tapi loop tetap hidup agar langsung aktif lagi saat panel tampil
    if (panel.style.display === 'none') {
      rafId = requestAnimationFrame(autoScrollLoop);
      return;
    }
    const rect = panel.getBoundingClientRect();
    const py = lastY - rect.top;
    let vel = 0;
    if (py > rect.height - EDGE_ZONE_PX) {
      vel = Math.min(MAX_SCROLL_SPEED, ((py - (rect.height - EDGE_ZONE_PX)) / EDGE_ZONE_PX) * MAX_SCROLL_SPEED);
    } else if (py < EDGE_ZONE_PX && py >= 0) {
      vel = -Math.min(MAX_SCROLL_SPEED, ((EDGE_ZONE_PX - py) / EDGE_ZONE_PX) * MAX_SCROLL_SPEED);
    } else if (py < 0 || py > rect.height) {
      vel = 0;
    }
    if (vel !== 0) {
      const before = panel.scrollTop;
      panel.scrollTop += vel;
      if (panel.scrollTop !== before) updateHighlight();
    } else {
      updateHighlight();
    }
    rafId = requestAnimationFrame(autoScrollLoop);
  }

  trigger.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    mode = 'pending';
    _hmActive = inst; // daftarkan sejak pending agar scroll/Escape ikut membatalkan
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    try { trigger.setPointerCapture(e.pointerId); } catch (_) {}
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (mode === 'pending') open();
    }, holdMs);
  });

  trigger.addEventListener('pointermove', (e) => {
    if (mode === 'pending') {
      if (Math.abs(e.clientX - startX) > MOVE_TOLERANCE_PX || Math.abs(e.clientY - startY) > MOVE_TOLERANCE_PX) {
        clearTimeout(timer);
        mode = 'idle';
      }
      return;
    }
    if (mode === 'hold') {
      lastX = e.clientX;
      lastY = e.clientY;
      syncActiveSlot();
    }
  });

  trigger.addEventListener('pointerup', (e) => {
    if (mode === 'pending') {
      clearTimeout(timer);
      mode = 'idle';
      if (_hmActive === inst) _hmActive = null;
      return; // tap biasa: biarkan click normal
    }
    if (mode === 'hold') {
      e.preventDefault();
      const idx = itemAtPoint(e.clientX, e.clientY);
      const items = resolveItems();
      const target = idx >= 0 ? items[idx] : null;

      // Gesture "ditangani" hold-menu hanya bila pointer dilepas di area panel
      // (item shortcut / area panel). Lepas di area footer -> scrub footer yang navigasi.
      let insidePanel = false;
      if (panel && panel.style.display !== 'none') {
        const pr = panel.getBoundingClientRect();
        insidePanel = e.clientX >= pr.left && e.clientX <= pr.right && e.clientY >= pr.top && e.clientY <= pr.bottom;
      }
      if (insidePanel) {
        document.documentElement.setAttribute('data-hm-handled', '1');
      } else if (placement === 'anchored') {
        // Celah gesture: panel sudah terbuka tapi scrub footer belum aktif
        // (pointerup <320ms). Bila scrub memang sedang jalan, biarkan scrub
        // yang navigasi; jika tidak, commit ke slot footer di bawah pointer.
        const navEl = document.querySelector('#bottom-nav-container nav');
        const scrubActive = navEl && navEl.classList.contains('bn-scrubbing');
        if (!scrubActive) {
          const slot = document.elementFromPoint(e.clientX, e.clientY)
            ?.closest?.('#bottom-nav-container .bn-item');
          const url = slot?.dataset?.url;
          if (url && url !== window.location.hash) window.location.hash = url;
        }
      }

      trigger.addEventListener('click', (ce) => {
        ce.preventDefault();
        ce.stopPropagation();
      }, { once: true, capture: true });

      close();
      if (target && target.href !== window.location.hash) {
        window.location.hash = target.href;
      }
    }
  });

  trigger.addEventListener('pointercancel', () => {
    clearTimeout(timer);
    close();
  });

  trigger.addEventListener('contextmenu', (e) => {
    if (mode !== 'idle') e.preventDefault();
  });
}
