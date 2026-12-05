/**
 * Ormawa 2.0 - Theme Engine & WCAG AA Contrast Calculator
 */

/**
 * Convert Hex color string (#RRGGBB or #RGB) to RGB object {r, g, b}
 */
export function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return { r: 35, g: 71, b: 224 };
  let c = hex.replace('#', '').trim();
  if (c.length === 3) {
    c = c.split('').map(x => x + x).join('');
  }
  if (c.length !== 6) return { r: 35, g: 71, b: 224 };
  const num = parseInt(c, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

/**
 * Calculate relative luminance of an sRGB color (0.0 to 1.0)
 * Per WCAG 2.1 specifications: https://www.w3.org/WAI/GL/wiki/Relative_luminance
 */
export function getRelativeLuminance({ r, g, b }) {
  const srgb = [r / 255, g / 255, b / 255].map(val => {
    return val <= 0.04045 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

/**
 * Calculate contrast ratio between two relative luminances
 */
export function getContrastRatio(lum1, lum2) {
  const l1 = Math.max(lum1, lum2);
  const l2 = Math.min(lum1, lum2);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Determine accessible text color (black #0F1B3D or white #FFFFFF)
 * to guarantee WCAG AA contrast (ratio >= 4.5:1)
 */
export function getOptimalTextColor(bgColorHex) {
  const bgRgb = hexToRgb(bgColorHex);
  const bgLum = getRelativeLuminance(bgRgb);
  
  const whiteLum = 1.0;
  const darkLum = getRelativeLuminance({ r: 15, g: 27, b: 61 }); // #0F1B3D
  
  const contrastWithWhite = getContrastRatio(whiteLum, bgLum);
  const contrastWithDark = getContrastRatio(darkLum, bgLum);
  
  return contrastWithWhite >= contrastWithDark ? '#FFFFFF' : '#0F1B3D';
}

/**
 * Update favicon dynamically with organization logo (or fallback to platform default)
 */
export function updateFavicon(logoUrl) {
  // 1. Hapus semua elemen icon lama agar tidak ada bentrok prioritas format (terutama SVG default)
  const oldIcons = document.querySelectorAll('link[rel*="icon"], link[rel="apple-touch-icon"]');
  oldIcons.forEach(el => el.remove());

  // 2. Jika logo organisasi tersedia, gunakan logo tersebut
  if (logoUrl && typeof logoUrl === 'string' && logoUrl.trim()) {
    const cleanUrl = logoUrl.trim();
    let mimeType = 'image/png';
    const lower = cleanUrl.toLowerCase().split('?')[0];
    if (lower.endsWith('.svg')) {
      mimeType = 'image/svg+xml';
    } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
      mimeType = 'image/jpeg';
    } else if (lower.endsWith('.webp')) {
      mimeType = 'image/webp';
    } else if (lower.endsWith('.ico')) {
      mimeType = 'image/x-icon';
    }

    // Cache buster ringan agar browser tab segera merefresh favicon
    const bustUrl = cleanUrl + (cleanUrl.includes('?') ? '&' : '?') + 't=' + Date.now();

    // Standard Favicon
    const iconLink = document.createElement('link');
    iconLink.rel = 'icon';
    iconLink.type = mimeType;
    iconLink.href = bustUrl;
    document.head.appendChild(iconLink);

    // Shortcut Icon (dukungan browser legacy)
    const shortcutLink = document.createElement('link');
    shortcutLink.rel = 'shortcut icon';
    shortcutLink.type = mimeType;
    shortcutLink.href = bustUrl;
    document.head.appendChild(shortcutLink);

    // Apple Touch Icon
    const appleLink = document.createElement('link');
    appleLink.rel = 'apple-touch-icon';
    appleLink.href = bustUrl;
    document.head.appendChild(appleLink);
    return;
  }

  // 3. Fallback: Kembalikan ke favicon default platform jika logo belum diupload/kosong
  const defaultSvg = document.createElement('link');
  defaultSvg.rel = 'icon';
  defaultSvg.type = 'image/svg+xml';
  defaultSvg.href = 'assets/icons/app-icon.svg';
  document.head.appendChild(defaultSvg);

  const defaultPng = document.createElement('link');
  defaultPng.rel = 'icon';
  defaultPng.type = 'image/png';
  defaultPng.sizes = '192x192';
  defaultPng.href = 'assets/icons/icon-192.png';
  document.head.appendChild(defaultPng);

  const defaultApple = document.createElement('link');
  defaultApple.rel = 'apple-touch-icon';
  defaultApple.sizes = '180x180';
  defaultApple.href = 'assets/icons/apple-touch-icon.png';
  document.head.appendChild(defaultApple);
}

/**
 * Apply organization branding data into root CSS Custom Properties
 */
export function applyOrgTheme(branding, meta) {
  const root = document.documentElement;

  const primaryHex = branding?.primaryColor || '#2347E0';
  const primaryRgb = hexToRgb(primaryHex);
  const primaryContrast = getOptimalTextColor(primaryHex);

  const accentHex = branding?.accentColor || '#FFC53D';
  const accentRgb = hexToRgb(accentHex);
  const accentContrast = getOptimalTextColor(accentHex);

  const bgHex = branding?.backgroundColor || '#F6F7FB';
  const bgText = getOptimalTextColor(bgHex);
  const isBgDark = bgText === '#FFFFFF';
  const bgTextMuted = isBgDark ? '#CBD5E1' : '#64748B';

  const headerHex = branding?.headerColor || '#FFFFFF';
  const headerText = getOptimalTextColor(headerHex);
  const isHeaderDark = headerText === '#FFFFFF';
  const headerTextMuted = isHeaderDark ? 'rgba(255, 255, 255, 0.72)' : '#64748B';
  const headerPillBg = isHeaderDark ? 'rgba(255, 255, 255, 0.14)' : '#F1F5F9';
  const headerBorder = isHeaderDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.85)';

  const footerHex = branding?.footerColor || '#FFFFFF';
  const footerText = getOptimalTextColor(footerHex);
  const isFooterDark = footerText === '#FFFFFF';
  const footerTextMuted = isFooterDark ? 'rgba(255, 255, 255, 0.65)' : '#64748B';
  const footerBorder = isFooterDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.85)';

  const iconHex = branding?.iconColor || primaryHex;
  const iconRgb = hexToRgb(iconHex);
  const iconContrast = getOptimalTextColor(iconHex);

  // Pastikan ikon/teks aktif footer tetap kontras di atas warna footer
  const footerLum = getRelativeLuminance(hexToRgb(footerHex));
  const iconLum = getRelativeLuminance(iconRgb);
  const footerActiveContrast = getContrastRatio(footerLum, iconLum);
  const footerActiveColor = footerActiveContrast >= 3.0 ? iconHex : footerText;
  const footerActiveRgb = hexToRgb(footerActiveColor);
  const footerActiveBg = `rgba(${footerActiveRgb.r}, ${footerActiveRgb.g}, ${footerActiveRgb.b}, ${isFooterDark ? '0.18' : '0.10'})`;

  const surfaceHex = branding?.surfaceColor || '#FFFFFF';
  const textHex = branding?.textColor || '#0F1B3D';
  const textMutedHex = branding?.textMutedColor || '#64748B';
  const radius = branding?.borderRadius || '16px';
  const font = branding?.fontFamily || "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

  // Set CSS Custom Properties
  root.style.setProperty('--color-primary', primaryHex);
  root.style.setProperty('--color-primary-rgb', `${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}`);
  root.style.setProperty('--color-primary-10', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.10)`);
  root.style.setProperty('--color-primary-15', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.15)`);
  root.style.setProperty('--color-primary-contrast', primaryContrast);

  root.style.setProperty('--color-accent', accentHex);
  root.style.setProperty('--color-accent-rgb', `${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}`);
  root.style.setProperty('--color-accent-contrast', accentContrast);

  root.style.setProperty('--color-bg', bgHex);
  root.style.setProperty('--color-bg-text', bgText);
  root.style.setProperty('--color-bg-text-muted', bgTextMuted);

  root.style.setProperty('--color-header-bg', headerHex);
  root.style.setProperty('--color-header-text', headerText);
  root.style.setProperty('--color-header-text-muted', headerTextMuted);
  root.style.setProperty('--color-header-pill-bg', headerPillBg);
  root.style.setProperty('--color-header-border', headerBorder);

  root.style.setProperty('--color-footer-bg', footerHex);
  root.style.setProperty('--color-footer-text', footerText);
  root.style.setProperty('--color-footer-text-muted', footerTextMuted);
  root.style.setProperty('--color-footer-active', footerActiveColor);
  root.style.setProperty('--color-footer-active-bg', footerActiveBg);
  root.style.setProperty('--color-footer-border', footerBorder);

  root.style.setProperty('--color-icon', iconHex);
  root.style.setProperty('--color-icon-rgb', `${iconRgb.r}, ${iconRgb.g}, ${iconRgb.b}`);
  root.style.setProperty('--color-icon-10', `rgba(${iconRgb.r}, ${iconRgb.g}, ${iconRgb.b}, 0.10)`);
  root.style.setProperty('--color-icon-contrast', iconContrast);

  root.style.setProperty('--color-surface', surfaceHex);
  root.style.setProperty('--color-text', textHex);
  root.style.setProperty('--color-text-muted', textMutedHex);
  root.style.setProperty('--radius-theme', radius);
  root.style.setProperty('--font-family', font);

  // Terapkan Efek Animasi Button Global
  const allowedEffects = ['none', 'ripple', 'liquid', 'squishy', 'jelly', 'glow', 'magnetic'];
  const btnEffect = allowedEffects.includes(branding?.buttonEffect) ? branding.buttonEffect : 'ripple';
  root.dataset.btnEffect = btnEffect;

  // Sync Mobile Browser Theme Color Meta Tag
  let metaTheme = document.querySelector('meta[name="theme-color"]');
  if (!metaTheme) {
    metaTheme = document.createElement('meta');
    metaTheme.name = 'theme-color';
    document.head.appendChild(metaTheme);
  }
  metaTheme.content = headerHex;

  // Sync Document Title — ikuti nama organisasi saja
  if (meta?.shortName) {
    document.title = meta.shortName;
  } else if (meta?.name) {
    document.title = meta.name;
  } else {
    document.title = 'Ormawa';
  }

  // Update Favicon with Organization Logo (or fallback to default)
  const logoUrl = meta?.logo || branding?.logo || '';
  updateFavicon(logoUrl);
}

/**
 * Reset theme to standard platform defaults
 */
export function resetDefaultTheme() {
  applyOrgTheme({
    primaryColor: '#2347E0',
    accentColor: '#FFC53D',
    backgroundColor: '#F6F7FB',
    headerColor: '#FFFFFF',
    footerColor: '#FFFFFF',
    iconColor: '#2347E0',
    surfaceColor: '#FFFFFF',
    textColor: '#0F1B3D',
    textMutedColor: '#64748B',
    borderRadius: '16px',
    buttonEffect: 'ripple'
  }, {
    name: 'Ormawa 2.0',
    shortName: 'Ormawa 2.0'
  });
}
