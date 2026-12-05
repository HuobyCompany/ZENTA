/**
 * Ormawa 2.0 - Service Worker
 *
 * Aturan penting:
 * - Permintaan ke API (api/…) TIDAK PERNAH disimpan di cache: data anggota, kas, dan admin harus
 *   selalu segar dan tidak boleh tersisa di perangkat bersama.
 * - Aset statis milik situs sendiri memakai strategi "jaringan dulu, cache cadangan" sehingga
 *   pembaruan kode langsung terlihat saat online dan tetap bisa dibuka saat offline.
 * - Permintaan lintas-asal (CDN: Tailwind, ikon, font) dibiarkan ke cache bawaan peramban.
 */
const CACHE_NAME = 'ormawa-v4';

// Hanya berkas yang benar-benar ada. Gagal memuat satu berkas tidak membatalkan pemasangan.
const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/icons/app-icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/apple-touch-icon.png',
  'assets/css/reset.css',
  'assets/css/tokens.css',
  'assets/css/mobile-shell.css',
  'assets/css/components.css',
  'assets/css/pages.css',
  'src/app.js'
];

function isInfinityFreeChallengeHtml(text) {
  return typeof text === 'string' && (text.includes('/aes.js') || text.includes('__test='));
}

async function isCacheableResponse(req, res) {
  if (!res || !res.ok || res.type !== 'basic' || res.redirected) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const pathname = new URL(req.url).pathname.toLowerCase();

  // Tolak halaman HTML anti-bot InfinityFree yang menyamar sebagai JS/CSS/gambar/manifest
  if (req.mode !== 'navigate' && !pathname.endsWith('.html') && !pathname.endsWith('/') && ct.includes('text/html')) {
    return false;
  }
  if (ct.includes('text/html')) {
    try {
      const body = await res.clone().text();
      if (isInfinityFreeChallengeHtml(body)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        PRECACHE.map(async (url) => {
          const req = new Request(url, { credentials: 'same-origin' });
          const res = await fetch(req);
          if (await isCacheableResponse(req, res)) {
            await cache.put(req, res);
          }
        })
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isApiRequest(url) {
  return url.pathname.includes('/api/') || url.searchParams.has('action');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // CDN: biarkan peramban yang menangani
  if (isApiRequest(url)) return;                    // API: selalu jaringan langsung, tanpa cache

  event.respondWith(
    fetch(req)
      .then(async (res) => {
        if (await isCacheableResponse(req, res)) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('index.html');
          return Response.error();
        })
      )
  );
});
