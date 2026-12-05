/**
 * Ormawa 2.0 - Web NFC Engine
 * Modul terisolasi untuk Web NFC API (NDEFReader), deteksi sensor perangkat,
 * audio chime sintetis, dan haptic feedback (getaran).
 */

let _activeNfcReader = null;
let _activeAbortController = null;
let _isScanning = false;

/**
 * Memeriksa apakah browser dan sistem operasi mendukung Web NFC API
 * Standard: 'NDEFReader' in window (didukung resmi pada Chrome Android dengan HTTPS / localhost)
 */
export function isNfcSupported() {
  return typeof window !== 'undefined' && 'NDEFReader' in window;
}

/**
 * Mengetahui status pemindaian NFC yang sedang aktif
 */
export function isNfcScanning() {
  return _isScanning;
}

/**
 * Memulai mendengarkan tap kartu NFC / RFID
 * @param {Object} options
 * @param {Function} options.onTagRead - Callback(serialNumber, event)
 * @param {Function} options.onError - Callback(error)
 */
export async function startNfcListener({ onTagRead, onError } = {}) {
  if (!isNfcSupported()) {
    const notSupportedError = new Error('Perangkat atau browser ini tidak mendukung Web NFC. Gunakan Google Chrome pada HP Android ber-NFC.');
    notSupportedError.name = 'NotSupportedError';
    if (onError) onError(notSupportedError);
    throw notSupportedError;
  }

  // Hentikan sesi lama jika ada
  stopNfcListener();

  try {
    _activeAbortController = new AbortController();
    _activeNfcReader = new window.NDEFReader();

    await _activeNfcReader.scan({ signal: _activeAbortController.signal });
    _isScanning = true;

    _activeNfcReader.onreading = (event) => {
      // Ambil serial number / UID dari kartu NFC/RFID
      let serialNumber = event.serialNumber ? String(event.serialNumber).trim() : null;

      // Jika serial number kosong tetapi terdapat payload pesan teks/URI di records
      if (!serialNumber && event.message && event.message.records && event.message.records.length > 0) {
        for (const record of event.message.records) {
          if (record.recordType === 'text') {
            const textDecoder = new TextDecoder(record.encoding || 'utf-8');
            serialNumber = textDecoder.decode(record.data).trim();
            if (serialNumber) break;
          }
        }
      }

      if (serialNumber && onTagRead) {
        onTagRead(serialNumber, event);
      }
    };

    _activeNfcReader.onreadingerror = (err) => {
      console.warn('NFC Reading error:', err);
      if (onError) onError(err);
    };

    return true;
  } catch (err) {
    stopNfcListener();
    if (onError) onError(err);
    throw err;
  }
}

/**
 * Menghentikan pemindai NFC dan melepaskan listener sinyal
 */
export function stopNfcListener() {
  if (_activeAbortController) {
    try {
      _activeAbortController.abort();
    } catch (_) {}
    _activeAbortController = null;
  }
  _activeNfcReader = null;
  _isScanning = false;
}

/**
 * Normalisasi format string UID kartu RFID / NFC
 * Misal: "04:A2:3B:4C" -> "04:A2:3B:4C", membersihkan spasi berlebih
 */
export function normalizeRfidTag(raw) {
  if (!raw) return '';
  return String(raw).trim().toUpperCase();
}

/**
 * Audio chime sukses menggunakan Web Audio API murni (tanpa file mp3 eksternal)
 */
export function playSuccessChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    // Nada 1: 880Hz (A5)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (e) {
    // Web audio blocked or not supported
  }
}

/**
 * Audio peringatan / gagal
 */
export function playErrorBuzz() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    osc.frequency.setValueAtTime(160, ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (e) {}
}

/**
 * Haptic Vibration Feedback untuk HP Android
 */
export function triggerHaptic(type = 'success') {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    if (type === 'success') {
      navigator.vibrate([80, 40, 100]);
    } else if (type === 'error') {
      navigator.vibrate([150, 60, 150]);
    } else {
      navigator.vibrate(60);
    }
  }
}
