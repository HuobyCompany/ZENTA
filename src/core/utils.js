/**
 * Ormawa 2.0 - Core Utilities
 */

/**
 * Escape HTML to prevent XSS
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  const s = typeof str === 'string' ? str : String(str);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Sanitize URLs to block javascript:, vbscript:, and data:text/html XSS vectors.
 */
export function sanitizeUrl(url, allowRelative = true) {
  if (!url || typeof url !== 'string') return '#';
  const trimmed = url.trim();
  if (!trimmed) return '#';
  const lower = trimmed.toLowerCase().replace(/[\x00-\x20]/g, '');
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
    return '#';
  }
  if (allowRelative && (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('uploads/') || trimmed.startsWith('assets/'))) {
    return trimmed;
  }
  if (lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('mailto:') || lower.startsWith('tel:')) {
    return trimmed;
  }
  return allowRelative ? trimmed : '#';
}

/**
 * Generate 1 or 2 letter initials from a person's or organization's name
 */
export function getInitials(name) {
  if (!name || typeof name !== 'string') return '??';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase();
  }
  // Ambil huruf pertama kata pertama dan kata kedua (jika kata pertama adalah inisial seperti "M.", ambil kata kedua & ketiga)
  let first = parts[0].replace(/[^a-zA-Z]/g, '');
  let second = parts[1].replace(/[^a-zA-Z]/g, '');
  if (!first && parts.length > 1) first = parts[1][0];
  if (!second && parts.length > 2) second = parts[2][0];
  return ((first[0] || '') + (second[0] || '')).toUpperCase() || name.substring(0, 2).toUpperCase();
}

/**
 * Format date string (YYYY-MM-DD) into Indonesian localized text
 */
export function formatDateIndo(dateStr) {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const months = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      return `${day} ${months[month]} ${year}`;
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

/**
 * Format date range for events
 */
export function formatDateRange(startDate, endDate) {
  if (!startDate) return '';
  if (!endDate || startDate === endDate) {
    return formatDateIndo(startDate);
  }
  const sParts = startDate.split('-');
  const eParts = endDate.split('-');
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  
  if (sParts.length === 3 && eParts.length === 3) {
    const sDay = parseInt(sParts[2], 10);
    const eDay = parseInt(eParts[2], 10);
    const sMonth = parseInt(sParts[1], 10) - 1;
    const eMonth = parseInt(eParts[1], 10) - 1;
    const sYear = sParts[0];
    const eYear = eParts[0];

    if (sMonth === eMonth && sYear === eYear) {
      return `${sDay} - ${eDay} ${monthsShort[sMonth]} ${sYear}`;
    }
    return `${sDay} ${monthsShort[sMonth]} - ${eDay} ${monthsShort[eMonth]} ${eYear}`;
  }
  return `${formatDateIndo(startDate)} - ${formatDateIndo(endDate)}`;
}

/**
 * Salin teks ke clipboard. Mengembalikan true/false (jangan menampilkan toast "berhasil" tanpa memeriksa).
 * navigator.clipboard hanya tersedia di HTTPS; di HTTP (mis. uji lewat IP lokal) dipakai cadangan execCommand.
 */
export async function copyText(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* lanjut ke cadangan */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, value.length); // iOS Safari
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch {
    return false;
  }
}

/**
 * Muat skrip pihak ketiga HANYA saat dibutuhkan (mis. jsQR untuk pemindai, SheetJS untuk ekspor Excel),
 * agar halaman awal tidak memuat ~1 MB skrip yang jarang dipakai.
 */
const _scriptPromises = {};
export function loadScript(src) {
  if (_scriptPromises[src]) return _scriptPromises[src];
  _scriptPromises[src] = new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      delete _scriptPromises[src];
      el.remove();
      reject(new Error('Gagal memuat pustaka: ' + src));
    };
    document.head.appendChild(el);
  });
  return _scriptPromises[src];
}

/**
 * Trigger Native Web Share or copy link to clipboard fallback
 */
export async function shareContent({ title, text, url }) {
  const shareUrl = url || window.location.href;
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url: shareUrl });
      return { success: true, method: 'native' };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { success: false, cancelled: true };
      }
      console.warn('Share error:', err);
    }
  }
  const ok = await copyText(shareUrl);
  return ok ? { success: true, method: 'clipboard' } : { success: false };
}

/**
 * Generate & download an .ics file for adding event to mobile calendar (iOS / Android)
 */
export function downloadIcsFile(event, orgName) {
  if (!event || !event.startDate) return false;

  const ymd = (str) => String(str).slice(0, 10).replace(/-/g, '');
  // DTEND untuk acara seharian bersifat EKSKLUSIF: tambah 1 hari agar acara tampil di kalender
  const addOneDay = (str) => {
    const [y, m, d] = String(str).slice(0, 10).split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
  };
  const esc = (t) => String(t ?? '')
    .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

  const dtStart = ymd(event.startDate);
  const dtEnd = addOneDay(event.endDate || event.startDate);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ormawa 2.0//NONSGML v1.0//ID',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.id || dtStart}-${dtStart}@ormawa`,
    `DTSTAMP:${stamp}`,
    `SUMMARY:${esc(event.title)}${orgName ? esc(' - ' + orgName) : ''}`,
    `DESCRIPTION:${esc(event.summary || event.description || '')}`,
    `LOCATION:${esc(event.location || '')}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${event.id || 'kegiatan'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Safari membutuhkan jeda sebelum URL dicabut
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

/**
 * Resolves local upload photo paths into fully qualified browser URLs.
 * Handles subfolder paths like /ormawa2.0/ or root domain hosting seamlessly.
 */
export function resolvePhotoUrl(photoPath) {
  if (!photoPath) return '';
  if (photoPath.startsWith('http://') || photoPath.startsWith('https://') || photoPath.startsWith('data:') || photoPath.startsWith('blob:')) {
    return photoPath;
  }
  const cleanPath = photoPath.replace(/^\/+/, '');
  const path = window.location.pathname || '';
  const match = path.match(/^(.*\/ormawa2(?:\.0)?)/i);
  if (match) {
    return `${match[1]}/${cleanPath}`;
  }
  const lastSlash = path.lastIndexOf('/');
  if (lastSlash > 0) {
    return `${path.substring(0, lastSlash)}/${cleanPath}`;
  }
  return `/${cleanPath}`;
}

// Direktori upload privat — diakses lewat endpoint secure-file (bukan URL statis)
const PRIVATE_FILE_PREFIXES = ['uploads/registration/', 'uploads/payments/', 'uploads/event_proofs/', 'uploads/letters/'];

/**
 * URL aman untuk berkas upload: direktori privat dialihkan ke api secure-file
 * (dengan otorisasi admin/member di server), direktori publik tetap statis.
 */
export function secureFileUrl(filePath) {
  if (!filePath || typeof filePath !== 'string') return '';
  const clean = filePath.replace(/^\/+/, '');
  if (PRIVATE_FILE_PREFIXES.some((p) => clean.startsWith(p))) {
    return `api/index.php?action=secure-file&path=${encodeURIComponent(clean)}`;
  }
  return resolvePhotoUrl(clean);
}

/**
 * Compresses an image file (File object) using an off-screen HTML5 Canvas.
 * Returns a Promise that resolves to a lightweight base64 Data URL (~100-200KB).
 */
export function compressImageFile(file, maxWidth = 800, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('File yang dipilih bukan gambar valid.'));
    }
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedDataUrl);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Hapus karakter non-digit dan semua angka 0 di awalan nomor telepon.
 * Contoh: "08123456789" -> "8123456789"
 */
export function normalizePhoneNoLeadingZero(val) {
  return String(val || '').replace(/\D/g, '').replace(/^0+/, '');
}

/**
 * Normalisasi nomor telepon untuk link wa.me / api.whatsapp.com (format internasional 62xxx).
 * Menangani semua format tersimpan: "0812...", "8123...", "62812...", "+62 812...".
 */
export function waPhoneNumber(val) {
  const digits = String(val || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  return '62' + digits;
}

/**
 * Pasang sanitizer otomatis pada input nomor telepon agar awalan 0 langsung terhapus saat diketik.
 */
export function attachPhoneInputSanitizer(root = document) {
  const inputs = root.querySelectorAll('input[type="tel"], input[data-phone-input]');
  inputs.forEach((input) => {
    if (input.dataset.phoneSanitized) return;
    input.dataset.phoneSanitized = '1';
    if (input.value) {
      input.value = normalizePhoneNoLeadingZero(input.value);
    }
    input.addEventListener('input', () => {
      const cleaned = normalizePhoneNoLeadingZero(input.value);
      if (input.value !== cleaned) {
        input.value = cleaned;
      }
    });
  });
}

/**
 * Format angka menjadi string dengan pemisah titik setiap 3 digit.
 * Contoh: 200000 -> "200.000"
 */
export function formatRibuan(val) {
  const digits = String(val ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Ubah string berformat ribuan ("200.000") menjadi Number (200000).
 */
export function parseRibuan(val) {
  const digits = String(val ?? '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

/**
 * Pasang auto-formatter ribuan (titik setiap 3 digit) pada input bertanda [data-format-ribuan].
 */
export function attachRibuanInputs(root = document) {
  const inputs = root.querySelectorAll('input[data-format-ribuan]');
  inputs.forEach((input) => {
    if (input.dataset.ribuanBound) return;
    input.dataset.ribuanBound = '1';
    if (input.value) {
      input.value = formatRibuan(input.value);
    }
    input.addEventListener('input', () => {
      const formatted = formatRibuan(input.value);
      if (input.value !== formatted) {
        input.value = formatted;
      }
    });
  });
}

