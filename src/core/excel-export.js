/**
 * Ormawa 2.0 - Shared Excel (.xlsx) & CSV Export Helper
 */
const XLSX_CDN = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';

export function ensureXlsxLoaded() {
  return new Promise((resolve, reject) => {
    if (window.XLSX) { resolve(); return; }
    const existing = document.querySelector(`script[src="${XLSX_CDN}"]`);
    if (existing) {
      const t = setInterval(() => {
        if (window.XLSX) { clearInterval(t); resolve(); }
      }, 50);
      return;
    }
    const s = document.createElement('script');
    s.src = XLSX_CDN;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Gagal memuat pustaka Excel'));
    document.head.appendChild(s);
  });
}

export async function exportMultiSheetXlsx(filename, sheets) {
  await ensureXlsxLoaded();
  const wb = window.XLSX.utils.book_new();
  sheets.forEach(({ name, rows, cols }) => {
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    if (cols) ws['!cols'] = cols;
    const safeName = String(name || 'Sheet').slice(0, 31).replace(/[\\/?*[\]]/g, '_');
    window.XLSX.utils.book_append_sheet(wb, ws, safeName);
  });
  window.XLSX.writeFile(wb, filename);
}

export function exportRowsToCsv(filename, rows) {
  const csvContent = '\uFEFF' + rows.map(r =>
    r.map(cell => {
      const s = String(cell ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
      return '"' + safe.replace(/"/g, '""') + '"';
    }).join(',')
  ).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
