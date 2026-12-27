/**
 * Ormawa 2.0 - Admin Tema & Tampilan View (#/admin/tema)
 * Mengatur warna Primer, Aksen, Background, Header, Footer, Ikon, Font,
 * serta menyediakan Preset Siap Pakai referensi ColorHunt dengan Live Preview.
 */
import { escapeHtml } from '../../core/utils.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { store } from '../../core/data-store.js';
import { applyOrgTheme, getOptimalTextColor } from '../../core/theme-engine.js';
import { showToast } from '../../components/toast.js';
import { renderCustomDropdown, initCustomDropdowns } from '../../core/dropdown.js';

const THEME_PRESETS = [
  {
    id: 'default',
    label: 'Default Ormawa',
    tag: 'Resmi & Bersih',
    primary: '#2347E0',
    accent: '#FFC53D',
    background: '#F6F7FB',
    header: '#FFFFFF',
    footer: '#FFFFFF',
    icon: '#2347E0'
  },
  {
    id: 'navy-cream',
    label: 'Navy & Cream Classic',
    tag: 'ColorHunt',
    primary: '#22396F',
    accent: '#EAB308',
    background: '#FCF1D0',
    header: '#0D1C42',
    footer: '#0D1C42',
    icon: '#22396F'
  },
  {
    id: 'sage-terracotta',
    label: 'Sage & Terracotta',
    tag: 'ColorHunt',
    primary: '#97A87A',
    accent: '#DB9558',
    background: '#FCF9EA',
    header: '#FFFFFF',
    footer: '#FFFFFF',
    icon: '#7A8D5E'
  },
  {
    id: 'coral-blue',
    label: 'Coral & Classic Blue',
    tag: 'ColorHunt',
    primary: '#315B8C',
    accent: '#F2765E',
    background: '#F5EBDD',
    header: '#315B8C',
    footer: '#FFFFFF',
    icon: '#F2765E'
  },
  {
    id: 'crimson-sand',
    label: 'Crimson & Warm Sand',
    tag: 'ColorHunt',
    primary: '#790D16',
    accent: '#E5D3AF',
    background: '#F5EFE1',
    header: '#790D16',
    footer: '#FFFFFF',
    icon: '#790D16'
  },
  {
    id: 'sage-plum',
    label: 'Pastel Sage & Plum',
    tag: 'ColorHunt',
    primary: '#774D78',
    accent: '#AF8EB1',
    background: '#F8F4EC',
    header: '#FFFFFF',
    footer: '#FFFFFF',
    icon: '#774D78'
  },
  {
    id: 'mint-teal',
    label: 'Mint & Teal Fresh',
    tag: 'ColorHunt',
    primary: '#2F8F9D',
    accent: '#FF7171',
    background: '#F3FAF8',
    header: '#FFFFFF',
    footer: '#FFFFFF',
    icon: '#2F8F9D'
  },
  {
    id: 'midnight-cyan',
    label: 'Midnight Navy (Dark)',
    tag: 'ColorHunt',
    primary: '#3A506B',
    accent: '#5BC0BE',
    background: '#0B132B',
    header: '#1C2541',
    footer: '#1C2541',
    icon: '#5BC0BE'
  }
];

const COLOR_FIELDS = [
  { key: 'primary', label: 'Warna Primer', desc: 'Tombol utama & sorotan aktif', fallback: '#2347E0' },
  { key: 'accent', label: 'Warna Aksen', desc: 'Badge, sorotan & kontras', fallback: '#FFC53D' },
  { key: 'background', label: 'Warna Background', desc: 'Latar belakang halaman', fallback: '#F6F7FB' },
  { key: 'header', label: 'Warna Header', desc: 'Bilah navigasi atas', fallback: '#FFFFFF' },
  { key: 'footer', label: 'Warna Footer', desc: 'Bilah navigasi bawah', fallback: '#FFFFFF' },
  { key: 'icon', label: 'Warna Ikon', desc: 'Ikon pintasan & menu fitur', fallback: '#2347E0' }
];

const BUTTON_EFFECTS = [
  { id: 'ripple', label: 'Ripple & Bubble', desc: 'Gelombang radial & gelembung halus', icon: 'waves' },
  { id: 'liquid', label: 'Liquid / Gooey', desc: 'Gelombang cairan fluida elastis', icon: 'droplets' },
  { id: 'squishy', label: 'Squishy / Pulse', desc: 'Tekan kenyal & denyut lembut', icon: 'circle-dot' },
  { id: 'jelly', label: 'Jelly Bounce', desc: 'Pantulan pegas kenyal saat ditekan', icon: 'sparkles' },
  { id: 'glow', label: 'Neon Glow & Lift', desc: 'Terangkat halus dengan pendar warna', icon: 'sun' },
  { id: 'magnetic', label: '3D Tactile Press', desc: 'Sensasi tekan tombol fisik', icon: 'mouse-pointer-click' },
  { id: 'none', label: 'Standar Minimal', desc: 'Transisi polos tanpa efek ekstra', icon: 'minus' }
];

export function renderAdminTemaView(org) {
  const branding = org?.branding || {};
  const shortName = org?.meta?.shortName || 'Ormawa';
  const values = {
    primary: branding.primaryColor || '#2347E0',
    accent: branding.accentColor || '#FFC53D',
    background: branding.backgroundColor || '#F6F7FB',
    header: branding.headerColor || '#FFFFFF',
    footer: branding.footerColor || '#FFFFFF',
    icon: branding.iconColor || branding.primaryColor || '#2347E0'
  };

  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-6 pt-4 lg:pt-6 pb-10 gap-5 bg-[var(--color-bg,#F6F7FB)] lg:max-w-4xl lg:mx-auto" id="admin-tema-root">
      <form id="form-theme-settings" class="flex flex-col gap-5">

        <!-- 1. MINI LIVE PREVIEW -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-3.5 shadow-2xs">
          <div class="flex items-center justify-between border-b border-[#E6E9F2] pb-2.5">
            <div class="flex items-center gap-2 text-[14px] font-extrabold text-slate-900">
              <i data-lucide="smartphone" class="w-4 h-4 text-primary"></i>
              <span>Pratinjau Tampilan</span>
            </div>
            <button type="button" id="btn-reset-theme"
              class="h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center gap-1.5 transition active:scale-95">
              <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
              <span>Reset Default</span>
            </button>
          </div>

          <div id="theme-live-preview" class="rounded-2xl border border-slate-200 overflow-hidden shadow-sm max-w-xs mx-auto w-full flex flex-col transition-colors">
            <!-- Mock Header -->
            <div id="preview-header" class="px-3.5 py-2.5 flex items-center justify-between border-b">
              <div class="flex items-center gap-2 min-w-0">
                <div id="preview-header-badge" class="size-6 rounded-lg flex items-center justify-center text-[10px] font-black shrink-0">OR</div>
                <span class="text-xs font-extrabold truncate">${escapeHtml(shortName)}</span>
              </div>
              <i data-lucide="bell" class="w-4 h-4 shrink-0"></i>
            </div>

            <!-- Mock Background Body -->
            <div id="preview-body" class="p-3.5 flex flex-col gap-3">
              <!-- Mock Icons Row -->
              <div class="grid grid-cols-4 gap-2">
                ${['calendar', 'users', 'wallet', 'grid'].map((ic, idx) => `
                  <div class="flex flex-col items-center gap-1">
                    <div class="preview-icon-box size-9 rounded-xl flex items-center justify-center border">
                      <i data-lucide="${ic}" class="w-4 h-4"></i>
                    </div>
                    <span class="preview-bg-label text-[9px] font-semibold">${['Agenda', 'Struktur', 'Kas', 'Menu'][idx]}</span>
                  </div>
                `).join('')}
              </div>

              <!-- Mock Card -->
              <div class="rounded-xl bg-white p-3 border border-slate-200/80 shadow-2xs flex flex-col gap-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-extrabold text-slate-900">Contoh Kartu Konten</span>
                  <span id="preview-accent-pill" class="px-2 py-0.5 rounded-full text-[9px] font-bold">Aksen</span>
                </div>
                <div class="text-[10px] text-slate-500">Teks kartu tetap terang &amp; jelas dibaca.</div>
                <div id="preview-primary-btn" class="h-7 rounded-lg text-[10px] font-bold flex items-center justify-center">Tombol Primer</div>
              </div>
            </div>

            <!-- Mock Footer (Floating Pill ala Instagram) -->
            <div class="px-3 pb-2.5 pt-1">
              <div id="preview-footer" class="px-3 py-1.5 rounded-full border shadow-sm grid grid-cols-4 gap-1 text-center">
                <div class="flex items-center justify-center py-1 rounded-full bg-primary/10" id="preview-footer-active">
                  <i data-lucide="home" class="w-3.5 h-3.5"></i>
                </div>
                ${['newspaper', 'shopping-cart', 'user'].map((ic) => `
                  <div class="preview-footer-muted flex items-center justify-center py-1">
                    <i data-lucide="${ic}" class="w-3.5 h-3.5"></i>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- 2. PRESET SIAP PAKAI (REFERENSI COLORHUNT) -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-3.5 shadow-2xs">
          <div class="flex items-center justify-between gap-2 border-b border-[#E6E9F2] pb-2.5 flex-wrap">
            <div class="flex items-center gap-2 text-[14px] font-extrabold text-slate-900">
              <i data-lucide="sparkles" class="w-4 h-4 text-primary"></i>
              <span>Preset Warna Siap Pakai</span>
            </div>
            <a href="https://colorhunt.co" target="_blank" rel="noopener noreferrer"
              class="text-[11px] font-bold text-primary hover:underline flex items-center gap-1">
              <span>Referensi: ColorHunt</span>
              <i data-lucide="external-link" class="w-3 h-3"></i>
            </a>
          </div>
          <p class="text-[12px] text-slate-500">Pilih template palet yang sudah teruji kontrasnya. Anda tetap bisa mengubah tiap warna setelah memilih preset.</p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            ${THEME_PRESETS.map(p => `
              <button type="button"
                class="btn-theme-preset p-3 rounded-xl border border-[#E6E9F2] hover:border-slate-400 bg-slate-50/50 hover:bg-white flex items-center justify-between gap-2.5 text-left transition active:scale-[0.98]"
                data-primary="${p.primary}"
                data-accent="${p.accent}"
                data-background="${p.background}"
                data-header="${p.header}"
                data-footer="${p.footer}"
                data-icon="${p.icon}">
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(p.label)}</div>
                  <div class="text-[10px] font-semibold text-slate-400">${escapeHtml(p.tag)}</div>
                </div>
                <div class="flex items-center -space-x-1.5 shrink-0">
                  ${[p.primary, p.accent, p.background, p.header, p.footer, p.icon].map(c => `
                    <span class="size-4 rounded-full border border-slate-300/80 shadow-2xs" style="background-color: ${c};"></span>
                  `).join('')}
                </div>
              </button>
            `).join('')}
          </div>
        </div>

        <!-- 3. KUSTOMISASI WARNA MANUAL & FONT -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
          <div class="flex items-center justify-between border-b border-[#E6E9F2] pb-2.5">
            <div class="flex items-center gap-2 text-[14px] font-extrabold text-slate-900">
              <i data-lucide="palette" class="w-4 h-4 text-primary"></i>
              <span>Kustomisasi Warna Manual</span>
            </div>
            <span class="text-[11px] font-bold text-slate-400">6 Elemen</span>
          </div>

          <div class="grid grid-cols-1 gap-2.5">
            ${COLOR_FIELDS.map(f => `
              <div class="p-3 rounded-xl border border-[#E6E9F2] bg-slate-50/70 flex items-center justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <label for="theme-${f.key}-color" class="block text-[12px] text-slate-800 font-extrabold tracking-tight">${f.label}</label>
                  <div class="text-[11px] text-slate-500 leading-snug mt-0.5">${f.desc}</div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <input type="color" id="theme-${f.key}-picker" value="${escapeHtml(values[f.key])}" class="size-9 rounded-lg border border-slate-200 cursor-pointer p-0.5 bg-white shrink-0">
                  <input type="text" id="theme-${f.key}-color" value="${escapeHtml(values[f.key])}" maxlength="7"
                    class="w-[88px] h-9 px-2 rounded-lg border border-[#E6E9F2] bg-white font-mono text-[12px] font-bold text-slate-800 uppercase focus:outline-none focus:border-primary text-center">
                </div>
              </div>
            `).join('')}
          </div>

          <!-- Font Family -->
          <div class="pt-1">
            <label class="block text-[12px] font-bold text-slate-700 mb-1">Font Utama Platform</label>
            ${renderCustomDropdown({
              id: 'theme-font-family',
              value: branding.fontFamily || 'Plus Jakarta Sans',
              icon: 'bi-type',
              options: [
                { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', subtitle: 'Modern & Bersih', icon: 'bi-fonts' },
                { value: 'Inter', label: 'Inter', subtitle: 'Netral & Profesional', icon: 'bi-fonts' },
                { value: 'Poppins', label: 'Poppins', subtitle: 'Karakter Kuat & Geometris', icon: 'bi-fonts' },
                { value: 'Outfit', label: 'Outfit', subtitle: 'Dinamis & Ramah', icon: 'bi-fonts' },
                { value: 'Roboto', label: 'Roboto', subtitle: 'Kompak & Terstruktur', icon: 'bi-fonts' }
              ]
            })}
          </div>
        </div>

        <!-- 4. KUSTOMISASI EFEK ANIMASI BUTTON -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-3.5 shadow-2xs">
          <div class="flex items-center justify-between gap-2 border-b border-[#E6E9F2] pb-2.5 flex-wrap">
            <div class="flex items-center gap-2 text-[14px] font-extrabold text-slate-900">
              <i data-lucide="wand-2" class="w-4 h-4 text-primary"></i>
              <span>Efek Animasi Button</span>
            </div>
            <button type="button" id="btn-test-effect"
              class="h-8 px-3.5 rounded-full bg-primary text-primary-contrast font-bold text-[11px] flex items-center gap-1.5 shadow-xs">
              <i data-lucide="hand-metal" class="w-3.5 h-3.5"></i>
              <span>Klik Uji Coba Efek</span>
            </button>
          </div>
          <p class="text-[12px] text-slate-500">Efek ini otomatis diterapkan pada seluruh tombol di halaman umum, anggota, maupun panel admin.</p>

          <input type="hidden" id="theme-button-effect" value="${escapeHtml(branding.buttonEffect || 'ripple')}">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5" id="button-effect-grid">
            ${BUTTON_EFFECTS.map(fx => {
              const isSelected = (branding.buttonEffect || 'ripple') === fx.id;
              return `
                <button type="button" data-effect-id="${fx.id}"
                  class="btn-effect-option p-3 rounded-2xl border text-left flex items-center gap-3 transition ${isSelected ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-[#E6E9F2] bg-slate-50/60 hover:bg-white hover:border-slate-300'}">
                  <div class="w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${isSelected ? 'bg-primary text-primary-contrast' : 'bg-white border border-slate-200 text-slate-600'}">
                    <i data-lucide="${fx.icon}" class="w-4 h-4"></i>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(fx.label)}</div>
                    <div class="text-[11px] text-slate-500 truncate">${escapeHtml(fx.desc)}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- SUBMIT -->
        <button type="submit" id="btn-save-theme"
          class="w-full h-12 rounded-2xl bg-primary hover:bg-primary/90 text-primary-contrast font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 transition active:scale-[0.98]">
          <i data-lucide="check-circle-2" class="w-5 h-5"></i>
          <span>Simpan Tema &amp; Tampilan</span>
        </button>

      </form>
    </div>
  `;
}

export function attachAdminTemaListeners(org) {
  initCustomDropdowns(document);

  const form = document.getElementById('form-theme-settings');
  const saveBtn = document.getElementById('btn-save-theme');
  const fontSelect = document.getElementById('theme-font-family');

  const getColors = () => {
    const out = {};
    COLOR_FIELDS.forEach(f => {
      out[f.key] = document.getElementById(`theme-${f.key}-color`)?.value.trim() || f.fallback;
    });
    return out;
  };

  const updatePreviewCard = (c) => {
    const headerEl = document.getElementById('preview-header');
    const headerBadge = document.getElementById('preview-header-badge');
    const bodyEl = document.getElementById('preview-body');
    const footerEl = document.getElementById('preview-footer');
    const footerActive = document.getElementById('preview-footer-active');
    const primaryBtn = document.getElementById('preview-primary-btn');
    const accentPill = document.getElementById('preview-accent-pill');

    const headerText = getOptimalTextColor(c.header);
    const bodyText = getOptimalTextColor(c.background);
    const footerText = getOptimalTextColor(c.footer);
    const primaryText = getOptimalTextColor(c.primary);
    const accentText = getOptimalTextColor(c.accent);

    if (headerEl) {
      headerEl.style.backgroundColor = c.header;
      headerEl.style.color = headerText;
      headerEl.style.borderColor = headerText === '#FFFFFF' ? 'rgba(255,255,255,0.16)' : '#E2E8F0';
    }
    if (headerBadge) {
      headerBadge.style.backgroundColor = c.primary;
      headerBadge.style.color = primaryText;
    }
    if (bodyEl) {
      bodyEl.style.backgroundColor = c.background;
    }
    document.querySelectorAll('.preview-bg-label').forEach(el => {
      el.style.color = bodyText;
    });
    document.querySelectorAll('.preview-icon-box').forEach(el => {
      el.style.color = c.icon;
      el.style.borderColor = c.icon + '33';
      el.style.backgroundColor = c.icon + '1A';
    });
    if (primaryBtn) {
      primaryBtn.style.backgroundColor = c.primary;
      primaryBtn.style.color = primaryText;
    }
    if (accentPill) {
      accentPill.style.backgroundColor = c.accent;
      accentPill.style.color = accentText;
    }
    if (footerEl) {
      footerEl.style.backgroundColor = c.footer;
      footerEl.style.borderColor = footerText === '#FFFFFF' ? 'rgba(255,255,255,0.16)' : '#E2E8F0';
    }
    if (footerActive) {
      footerActive.style.color = getOptimalTextColor(c.footer) === '#FFFFFF' ? '#FFFFFF' : c.icon;
    }
    document.querySelectorAll('.preview-footer-muted').forEach(el => {
      el.style.color = footerText === '#FFFFFF' ? 'rgba(255,255,255,0.65)' : '#64748B';
    });
  };

  const applyLiveTheme = () => {
    const c = getColors();
    const font = fontSelect?.value || 'Plus Jakarta Sans';
    const buttonEffect = document.getElementById('theme-button-effect')?.value || 'ripple';
    updatePreviewCard(c);
    applyOrgTheme({
      primaryColor: c.primary,
      accentColor: c.accent,
      backgroundColor: c.background,
      headerColor: c.header,
      footerColor: c.footer,
      iconColor: c.icon,
      fontFamily: font,
      buttonEffect
    }, org?.meta);
  };

  // Button Effect Option Cards
  const effectInput = document.getElementById('theme-button-effect');
  document.querySelectorAll('.btn-effect-option').forEach(btn => {
    btn.addEventListener('click', () => {
      const fxId = btn.getAttribute('data-effect-id') || 'ripple';
      if (effectInput) effectInput.value = fxId;
      document.querySelectorAll('.btn-effect-option').forEach(b => {
        const active = b.getAttribute('data-effect-id') === fxId;
        b.className = `btn-effect-option p-3 rounded-2xl border text-left flex items-center gap-3 transition ${active ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-[#E6E9F2] bg-slate-50/60 hover:bg-white hover:border-slate-300'}`;
        const iconBox = b.querySelector('div:first-child');
        if (iconBox) {
          iconBox.className = `w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${active ? 'bg-primary text-primary-contrast' : 'bg-white border border-slate-200 text-slate-600'}`;
        }
      });
      applyLiveTheme();
    });
  });

  // Sync each color picker <-> text input uniformly
  COLOR_FIELDS.forEach(f => {
    const picker = document.getElementById(`theme-${f.key}-picker`);
    const text = document.getElementById(`theme-${f.key}-color`);
    picker?.addEventListener('input', (e) => {
      if (text) text.value = e.target.value.toUpperCase();
      applyLiveTheme();
    });
    text?.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
        if (picker) picker.value = val;
        applyLiveTheme();
      }
    });
  });

  // Preset buttons
  const applyPresetValues = (vals) => {
    COLOR_FIELDS.forEach(f => {
      const val = (vals[f.key] || f.fallback).toUpperCase();
      const picker = document.getElementById(`theme-${f.key}-picker`);
      const text = document.getElementById(`theme-${f.key}-color`);
      if (picker) picker.value = val;
      if (text) text.value = val;
    });
    applyLiveTheme();
  };

  document.querySelectorAll('.btn-theme-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      applyPresetValues({
        primary: btn.getAttribute('data-primary'),
        accent: btn.getAttribute('data-accent'),
        background: btn.getAttribute('data-background'),
        header: btn.getAttribute('data-header'),
        footer: btn.getAttribute('data-footer'),
        icon: btn.getAttribute('data-icon')
      });
      showToast('Preset warna diterapkan ke pratinjau!', 'info');
    });
  });

  document.getElementById('btn-reset-theme')?.addEventListener('click', () => {
    applyPresetValues(THEME_PRESETS[0]);
    showToast('Warna dikembalikan ke default. Klik Simpan untuk menerapkan permanen.', 'info');
  });

  fontSelect?.addEventListener('change', applyLiveTheme);

  // Render initial preview
  updatePreviewCard(getColors());

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = getColors();
    const font_family = fontSelect?.value || 'Plus Jakarta Sans';
    const button_effect = document.getElementById('theme-button-effect')?.value || 'ripple';

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i data-lucide="loader-2" class="w-5 h-5 animate-spin"></i> <span>Menyimpan...</span>';
    }

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-theme-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          primary_color: c.primary,
          accent_color: c.accent,
          background_color: c.background,
          header_color: c.header,
          footer_color: c.footer,
          icon_color: c.icon,
          font_family,
          button_effect
        })
      });

      if (res?.success) {
        showToast(res.message || 'Tema & tampilan berhasil disimpan!', 'success');
        await store.reloadActiveOrg();
        applyLiveTheme();
      } else {
        showToast(res?.message || 'Gagal menyimpan tema', 'error');
      }
    } catch (err) {
      showToast(err?.message || 'Terjadi kesalahan jaringan', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i data-lucide="check-circle-2" class="w-5 h-5"></i> <span>Simpan Tema &amp; Tampilan</span>';
      }
    }
  });
}
