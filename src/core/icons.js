/**
 * Ormawa 2.0 - Modern Icon System (Lucide Icons Engine)
 * Clean, balanced 1.75px stroke outline icons replacing outdated heavy glyphs.
 */

export function renderIcon(name, className = 'w-5 h-5', strokeWidth = 1.75) {
  return `<i data-lucide="${name}" class="${className}" data-stroke-width="${strokeWidth}" aria-hidden="true"></i>`;
}

/**
 * Scan DOM and render Lucide SVG icons.
 * Can be called after any innerHTML update.
 */
export function refreshIcons(root = document) {
  try {
    if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({
        root: root,
        attrs: {
          'stroke-width': 1.75
        }
      });
    }
  } catch (err) {
    console.warn('Lucide icon refresh warning:', err);
  }
}

let _iconObserver = null;
let _debounceTimer = null;

/**
 * True hanya jika node benar-benar memuat ikon yang BELUM dirender.
 * - Node yang sudah dilepas dari DOM (mis. <i data-lucide> yang baru saja
 *   digantikan jadi <svg> oleh createIcons) diabaikan.
 * - <svg data-lucide> adalah hasil konversi lucide itu sendiri; tanpa filter
 *   ini observer akan terpicu oleh outputnya sendiri dan memicu
 *   createIcons() berulang tanpa henti (antrean mutasi -> render -> mutasi).
 */
function isPendingIconNode(node) {
  if (node.nodeType !== 1 || node.isConnected === false) return false;
  if (node.tagName === 'SVG') return false;
  if (node.hasAttribute?.('data-lucide')) return true;
  return !!node.querySelector?.('[data-lucide]:not(svg)');
}

/**
 * Automatically observe DOM mutations and refresh Lucide icons.
 * Whenever any view, modal, bottom-sheet, tab, or async fetch updates innerHTML,
 * any new [data-lucide] elements will automatically and instantly be rendered into SVGs!
 */
export function initIconObserver() {
  if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
  if (_iconObserver) return;

  _iconObserver = new MutationObserver((mutations) => {
    let hasIcons = false;
    for (const m of mutations) {
      if (m.addedNodes && m.addedNodes.length > 0) {
        for (const node of m.addedNodes) {
          if (isPendingIconNode(node)) {
            hasIcons = true;
            break;
          }
        }
      }
      if (hasIcons) break;
    }

    if (hasIcons) {
      if (_debounceTimer) clearTimeout(_debounceTimer);
      _debounceTimer = setTimeout(() => {
        refreshIcons();
      }, 16);
    }
  });

  _iconObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}
