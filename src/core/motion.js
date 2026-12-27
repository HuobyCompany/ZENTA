/**
 * Ormawa 2.0 - Unified Motion & Micro-Interaction Engine
 * Menyediakan:
 * 1. Page Enter Animation & Scroll Reveal
 * 2. Staggered List/Grid Reveal
 * 3. Rolling Number (Count-Up) untuk angka & mata uang
 * 4. Shared Element Transition (View Transitions API + FLIP fallback)
 * 5. Layout Animation (FLIP) untuk perubahan filter/tab/list
 */

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Animasi masuk halaman saat rute berpindah
 */
export function animatePageEnter(container) {
  if (!container || prefersReducedMotion()) return;
  clearTimeout(container._pageEnterTimer);
  container.classList.remove('ormawa-page-enter');
  void container.offsetWidth;
  container.classList.add('ormawa-page-enter');
  const cleanup = () => {
    container.classList.remove('ormawa-page-enter');
  };
  container.addEventListener('animationend', cleanup, { once: true });
  container._pageEnterTimer = setTimeout(cleanup, 340);
}

/**
 * Scroll-reveal untuk elemen bertanda [data-reveal]
 */
let _revealObserver = null;
export function initScrollReveal(root = document) {
  if (!root) return;
  const targets = root.querySelectorAll('[data-reveal]');
  if (!targets.length) return;

  if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
    targets.forEach(el => el.classList.add('is-revealed'));
    return;
  }

  if (_revealObserver) {
    _revealObserver.disconnect();
  }

  _revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

  targets.forEach(el => {
    el.classList.remove('is-revealed');
    _revealObserver.observe(el);
  });
}

/**
 * Animasi Stagger bertahap untuk daftar/grid item
 */
export function applyStagger(container, selector = ':scope > *', { delayStep = 55, baseDelay = 20, maxItems = 16 } = {}) {
  if (!container || prefersReducedMotion()) return;
  const items = Array.from(container.querySelectorAll(selector));
  if (!items.length) return;

  items.forEach((item, index) => {
    item.classList.remove('ormawa-stagger-item');
    const delay = index < maxItems ? baseDelay + index * delayStep : baseDelay + maxItems * delayStep;
    item.style.setProperty('--stagger-delay', `${Math.min(delay, 850)}ms`);
    void item.offsetWidth;
    item.classList.add('ormawa-stagger-item');
  });
}

/**
 * Animasi Rolling Number (Count-Up) dengan format angka atau Rupiah
 */
export function animateRollingNumber(el, targetValue, {
  duration = 900,
  prefix = '',
  suffix = '',
  format = 'number', // 'number' | 'currency' | 'raw'
  startValue = null
} = {}) {
  if (!el) return;
  const numericTarget = Number(targetValue || 0);
  if (!Number.isFinite(numericTarget)) return;

  const formatVal = (val) => {
    const rounded = Math.round(val);
    if (format === 'currency') {
      const absStr = Math.abs(rounded).toLocaleString('id-ID');
      const sign = rounded < 0 ? '-' : '';
      return `${prefix || `${sign}Rp\u00a0`}${prefix ? Math.abs(rounded).toLocaleString('id-ID') : absStr}${suffix}`;
    }
    if (format === 'raw') {
      return `${prefix}${rounded}${suffix}`;
    }
    return `${prefix}${rounded.toLocaleString('id-ID')}${suffix}`;
  };

  if (prefersReducedMotion() || duration <= 0) {
    el.textContent = formatVal(numericTarget);
    el.dataset.rollingValue = String(numericTarget);
    return;
  }

  const prevStored = el.dataset.rollingValue !== undefined ? Number(el.dataset.rollingValue) : null;
  const from = startValue !== null
    ? Number(startValue)
    : (prevStored !== null && Number.isFinite(prevStored) ? prevStored : 0);

  if (from === numericTarget) {
    el.textContent = formatVal(numericTarget);
    el.dataset.rollingValue = String(numericTarget);
    return;
  }

  if (el._rollingRaf) cancelAnimationFrame(el._rollingRaf);

  const startTime = performance.now();
  const diff = numericTarget - from;

  const step = (now) => {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    // easeOutExpo agar perubahan angka terasa cepat di awal lalu melambat mulus di akhir
    const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
    const current = from + diff * eased;

    el.textContent = formatVal(current);

    if (progress < 1) {
      el._rollingRaf = requestAnimationFrame(step);
    } else {
      el.textContent = formatVal(numericTarget);
      el.dataset.rollingValue = String(numericTarget);
      el._rollingRaf = null;
    }
  };

  el._rollingRaf = requestAnimationFrame(step);
}

/**
 * Helper Shared Element Transition (View Transitions API + fallback)
 * Simpan identitas elemen sumber sebelum navigasi, lalu pasang di halaman tujuan.
 */
let _pendingShared = null;
let _pendingTransitionResolve = null;

export function notifyRouteRenderedForTransition() {
  if (typeof _pendingTransitionResolve === 'function') {
    const resolve = _pendingTransitionResolve;
    _pendingTransitionResolve = null;
    resolve();
  }
}

export function setPendingSharedElements(entries = []) {
  _pendingShared = {
    entries: entries.filter(e => e && e.name),
    timestamp: Date.now()
  };
}

export function consumePendingSharedElements() {
  if (!_pendingShared) return [];
  if (Date.now() - _pendingShared.timestamp > 2500) {
    _pendingShared = null;
    return [];
  }
  const data = _pendingShared.entries;
  _pendingShared = null;
  return data;
}

export function navigateWithSharedElement(targetHash, sourceMappings = []) {
  if (prefersReducedMotion()) {
    window.location.hash = targetHash;
    return;
  }

  const applied = [];
  sourceMappings.forEach(({ el, name }) => {
    if (el && name) {
      el.style.viewTransitionName = name;
      applied.push({ el, name });
    }
  });

  if (applied.length) {
    setPendingSharedElements(applied.map(a => ({ name: a.name })));
  }

  if (typeof document.startViewTransition === 'function') {
    const transition = document.startViewTransition(() => {
      return new Promise((resolve) => {
        _pendingTransitionResolve = resolve;
        // Safety fallback jika hash sudah sama dan tidak memicu hashchange
        setTimeout(() => notifyRouteRenderedForTransition(), 180);
        window.location.hash = targetHash;
      });
    });
    transition.finished.finally(() => {
      applied.forEach(({ el }) => {
        if (el && el.style) el.style.viewTransitionName = '';
      });
    });
  } else {
    window.location.hash = targetHash;
  }
}

export function bindSharedTargets(root = document, selectorsMap = {}) {
  const pending = consumePendingSharedElements();
  if (!pending.length || !root) return;

  const cleanupEls = [];
  pending.forEach(({ name }) => {
    const targetEl = selectorsMap[name] || root.querySelector(`[data-shared-id="${name}"]`);
    if (targetEl) {
      targetEl.style.viewTransitionName = name;
      cleanupEls.push(targetEl);
      if (typeof document.startViewTransition !== 'function' && !prefersReducedMotion()) {
        targetEl.classList.add('ormawa-shared-fallback-in');
      }
    }
  });

  if (cleanupEls.length) {
    setTimeout(() => {
      cleanupEls.forEach(el => {
        if (el && el.style) el.style.viewTransitionName = '';
        el.classList.remove('ormawa-shared-fallback-in');
      });
    }, 520);
  }
}

/**
 * Layout Animation (FLIP) saat daftar/grid berubah filter, tab, atau urutan
 */
export function animateLayoutChange(container, updateDomFn, itemSelector = '[data-layout-id]') {
  if (!container || typeof updateDomFn !== 'function') return;

  if (prefersReducedMotion()) {
    updateDomFn();
    return;
  }

  const oldRects = new Map();
  container.querySelectorAll(itemSelector).forEach(el => {
    const key = el.dataset.layoutId;
    if (key) oldRects.set(key, el.getBoundingClientRect());
  });

  updateDomFn();

  const newItems = Array.from(container.querySelectorAll(itemSelector));
  const animating = [];

  newItems.forEach((el, idx) => {
    const key = el.dataset.layoutId;
    const oldRect = key ? oldRects.get(key) : null;
    if (oldRect) {
      const newRect = el.getBoundingClientRect();
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        el.style.transform = `translate(${dx}px, ${dy}px)`;
        el.style.transition = 'none';
        animating.push(el);
      }
    } else {
      el.classList.add('ormawa-stagger-item');
      el.style.setProperty('--stagger-delay', `${Math.min(idx * 35, 320)}ms`);
    }
  });

  if (animating.length) {
    requestAnimationFrame(() => {
      animating.forEach(el => {
        el.style.transition = 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate(0, 0)';
      });
      setTimeout(() => {
        animating.forEach(el => {
          el.style.transition = '';
          el.style.transform = '';
        });
      }, 420);
    });
  }
}
