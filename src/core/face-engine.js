/**
 * Ormawa 2.0 - Face Engine
 * Wrapper client-side untuk face-api.js (TensorFlow.js based).
 * Semua operasi berjalan di browser — tidak ada panggilan ke server AI eksternal.
 *
 * Tanggung jawab:
 *  - loadFaceModels()          : lazy-load model dari assets/models/
 *  - getDescriptorFromVideo()  : ambil 1 frame dari video, kembalikan Float32Array[128]
 *  - detectFaceInVideo()       : deteksi wajah di video (mengembalikan detection + descriptor)
 *  - findBestMatch()           : bandingkan descriptor live vs daftar kandidat
 *  - stopAllMediaStreams()     : mematikan seluruh track kamera yang sedang aktif
 *  - FACE_THRESHOLD            : jarak maksimal (0.55) untuk dinyatakan cocok
 */

export const FACE_THRESHOLD = 0.55;

// URL base assets yang aman untuk root domain, subfolder, maupun subpath
function getAssetsBase() {
  try {
    const baseHref = document.baseURI || window.location.href;
    const url = new URL('.', baseHref);
    let basePath = url.pathname;
    if (basePath.endsWith('/')) {
      basePath = basePath.slice(0, -1);
    }
    return basePath;
  } catch (_) {
    return '';
  }
}

const ASSETS_BASE = getAssetsBase();
const MODEL_URL = ASSETS_BASE + '/assets/models';

let _modelsLoaded = false;
let _loadingPromise = null;

// Registry pelacak stream kamera aktif untuk mencegah kebocoran kamera saat pindah halaman
const _activeStreams = new Set();

export function registerActiveStream(stream) {
  if (stream && typeof stream.getTracks === 'function') {
    _activeStreams.add(stream);
  }
}

export function unregisterActiveStream(stream) {
  _activeStreams.delete(stream);
}

/**
 * Matikan seluruh stream kamera yang sedang aktif di halaman.
 * Berguna saat berpindah rute (route change) agar lampu kamera HP/laptop mati.
 */
export function stopAllMediaStreams() {
  _activeStreams.forEach(stream => {
    try {
      if (typeof stream.getTracks === 'function') {
        stream.getTracks().forEach(track => {
          if (track && track.readyState === 'live') {
            track.stop();
          }
        });
      }
    } catch (_) {}
  });
  _activeStreams.clear();

  // Matikan juga elemen video yang masih terikat dengan MediaStream
  try {
    document.querySelectorAll('video').forEach(video => {
      if (video.srcObject && typeof video.srcObject.getTracks === 'function') {
        video.srcObject.getTracks().forEach(track => track.stop());
        video.srcObject = null;
      }
    });
  } catch (_) {}
}

/**
 * Lazy-load semua model face-api.js.
 * Aman dipanggil berkali-kali — hanya load 1x.
 */
export async function loadFaceModels() {
  if (_modelsLoaded) return;
  if (_loadingPromise) return _loadingPromise;

  _loadingPromise = (async () => {
    // face-api.js harus sudah tersedia di window via script tag
    if (typeof faceapi === 'undefined') {
      await ensureFaceApiScript();
    }

    try {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      _modelsLoaded = true;
    } catch (localErr) {
      console.warn('Gagal memuat model face-api lokal, mencoba CDN fallback...', localErr);
      const CDN_MODELS = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@0.22.2/weights';
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(CDN_MODELS),
        faceapi.nets.faceLandmark68Net.loadFromUri(CDN_MODELS),
        faceapi.nets.faceRecognitionNet.loadFromUri(CDN_MODELS),
      ]);
      _modelsLoaded = true;
    }
  })();

  return _loadingPromise;
}

/**
 * Ekstrak face descriptor dari sebuah elemen video (1 frame).
 * @param {HTMLVideoElement} videoEl
 * @returns {Float32Array|null} 128-dim descriptor atau null jika wajah tidak terdeteksi
 */
export async function getDescriptorFromVideo(videoEl) {
  const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
  const result = await faceapi
    .detectSingleFace(videoEl, options)
    .withFaceLandmarks()
    .withFaceDescriptor();
  return result ? result.descriptor : null;
}

/**
 * Deteksi apakah ada wajah di frame video beserta landmark dan descriptor.
 * @param {HTMLVideoElement} videoEl
 * @returns {object|null} deteksi face-api atau null
 */
export async function detectFaceInVideo(videoEl) {
  const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 });
  return faceapi.detectSingleFace(videoEl, options).withFaceLandmarks().withFaceDescriptor();
}

/**
 * Cari kecocokan terbaik antara descriptor live dan daftar kandidat.
 * @param {Float32Array} liveDescriptor   - descriptor dari kamera
 * @param {Array} candidates              - array of {member_id, member_number, name, descriptor: number[]}
 * @param {number} threshold              - jarak maksimal (default: FACE_THRESHOLD)
 * @returns {{ member_id, member_number, name, distance }|null}
 */
export function findBestMatch(liveDescriptor, candidates, threshold = FACE_THRESHOLD) {
  if (!liveDescriptor || !candidates?.length) return null;

  let bestMatch = null;
  let bestDistance = Infinity;

  for (const candidate of candidates) {
    if (!candidate.descriptor) continue;
    const storedDescriptor = candidate.descriptor instanceof Float32Array
      ? candidate.descriptor
      : new Float32Array(candidate.descriptor);

    const distance = faceapi.euclideanDistance(liveDescriptor, storedDescriptor);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestMatch = candidate;
    }
  }

  if (bestDistance <= threshold) {
    return { ...bestMatch, distance: bestDistance };
  }
  return null;
}

/**
 * Konversi Float32Array descriptor ke plain number[] untuk JSON serialization.
 * @param {Float32Array} descriptor
 * @returns {number[]}
 */
export function descriptorToArray(descriptor) {
  return Array.from(descriptor);
}

/**
 * Pastikan face-api.js script sudah ter-load di halaman.
 * Jika belum, inject script tag secara dinamis (lokal dengan fallback ke CDN).
 * @returns {Promise<void>}
 */
export async function ensureFaceApiScript() {
  if (typeof faceapi !== 'undefined') return;

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = ASSETS_BASE + '/assets/face-api.min.js';
    script.onload = () => resolve();
    script.onerror = () => {
      console.warn('Gagal memuat local face-api.min.js, mencoba CDN fallback...');
      const cdnScript = document.createElement('script');
      cdnScript.src = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js';
      cdnScript.onload = () => resolve();
      cdnScript.onerror = () => reject(new Error('Gagal memuat face-api.js dari lokal maupun CDN'));
      document.head.appendChild(cdnScript);
    };
    document.head.appendChild(script);
  });
}
