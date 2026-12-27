/**
 * Ormawa 2.0 - Midtrans Snap.js & QRIS SVG Renderer Helper
 */

const QRCODE_GEN_URL = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';

function ensureQrGeneratorScript() {
  return new Promise((resolve, reject) => {
    if (typeof window.qrcode === 'function') { resolve(); return; }
    if (document.querySelector(`script[src="${QRCODE_GEN_URL}"]`)) {
      const check = setInterval(() => {
        if (typeof window.qrcode === 'function') { clearInterval(check); resolve(); }
      }, 50);
      return;
    }
    const s = document.createElement('script');
    s.src = QRCODE_GEN_URL;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

/**
 * Render QRIS langsung dari qr_string resmi Midtrans menjadi SVG lokal.
 * Menghindari kegagalan muat gambar eksternal akibat Brave Shields / CORS / adblocker.
 */
export async function renderQrisSvg(container, qrString, fallbackUrl = '') {
  if (!container) return;
  if (qrString) {
    try {
      await ensureQrGeneratorScript();
      const qr = window.qrcode(0, 'M');
      qr.addData(String(qrString));
      qr.make();
      const svg = qr.createSvgTag(4, 2);
      container.innerHTML = svg.replace('<svg ', '<svg class="w-full h-full" ');
      return;
    } catch (_) {
      // Fallback ke img URL jika CDN qrcode-generator gagal dimuat
    }
  }
  if (fallbackUrl) {
    container.innerHTML = `<img src="${fallbackUrl}" alt="QRIS Pembayaran" class="w-full h-full object-contain rounded-xl">`;
  }
}

let _snapPromise = null;
let _loadedKey = '';
let _loadedMode = '';

export function loadMidtransSnap(clientKey, mode = 'sandbox') {
  const cleanKey = String(clientKey || '').trim();
  const cleanMode = String(mode || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';

  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window tidak tersedia'));
  }

  if (window.snap && _loadedKey === cleanKey && _loadedMode === cleanMode) {
    return Promise.resolve(window.snap);
  }

  if (_snapPromise && _loadedKey === cleanKey && _loadedMode === cleanMode) {
    return _snapPromise;
  }

  if (!cleanKey) {
    return Promise.reject(new Error('Client Key Midtrans belum dikonfigurasi oleh admin'));
  }

  const existing = document.getElementById('ormawa-midtrans-snap-js');
  if (existing) {
    existing.remove();
    try { delete window.snap; } catch (_) { window.snap = undefined; }
  }

  const src = cleanMode === 'production'
    ? 'https://app.midtrans.com/snap/snap.js'
    : 'https://app.sandbox.midtrans.com/snap/snap.js';

  _loadedKey = cleanKey;
  _loadedMode = cleanMode;

  _snapPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.id = 'ormawa-midtrans-snap-js';
    script.src = src;
    script.setAttribute('data-client-key', cleanKey);
    script.async = true;
    script.onload = () => {
      if (window.snap) {
        resolve(window.snap);
      } else {
        _snapPromise = null;
        reject(new Error('Midtrans Snap gagal diinisialisasi'));
      }
    };
    script.onerror = () => {
      _snapPromise = null;
      reject(new Error('Gagal memuat Midtrans Snap.js. Periksa koneksi internet Anda.'));
    };
    document.head.appendChild(script);
  });

  return _snapPromise;
}

/**
 * Fallback ke Midtrans Snap apabila channel Core API QRIS belum diaktifkan di merchant.
 */
export async function openMidtransSnapFallback({
  type = 'order',
  orderId = 0,
  orderCode = '',
  phone = '',
  headers = { 'Content-Type': 'application/json' },
  onSettled = () => {},
  onPending = () => {},
  onError = () => {}
} = {}) {
  const res = await fetch('api/index.php?action=payment-gateway-token', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify({
      type,
      order_id: Number(orderId || 0),
      order_code: orderCode,
      registration_code: orderCode,
      phone
    })
  });
  const gw = await res.json();
  if (!res.ok || !gw?.success || (!gw?.snap_token && !gw?.redirect_url)) {
    throw new Error(gw?.message || 'Gagal membuka Midtrans Snap');
  }
  if (gw.snap_token && gw.client_key) {
    try {
      const snap = await loadMidtransSnap(gw.client_key, gw.gateway_mode || 'sandbox');
      snap.pay(gw.snap_token, {
        onSuccess: () => onSettled(),
        onPending: () => onPending(),
        onError: () => onError(new Error('Pembayaran Snap gagal diproses')),
        onClose: () => onPending()
      });
      return;
    } catch (_) {
      // Fallback ke redirect_url jika snap.js gagal dimuat
    }
  }
  if (gw.redirect_url) {
    window.open(gw.redirect_url, '_blank', 'noopener');
    onPending();
    return;
  }
  throw new Error('Client Key atau URL Snap Midtrans tidak tersedia');
}
