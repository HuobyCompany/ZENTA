/**
 * Ormawa 2.0 - Profile View (Tentang Kami / Profil Organisasi)
 * Rute: #/tentang atau #/profil
 * Berisi:
 *   - Header Branding Organisasi (Logo/Inisial, Nama, Tagline, Kampus)
 *   - Deskripsi Organisasi (About)
 *   - Visi & Misi
 *   - Nilai-Nilai Utama (Values) jika tersedia
 *   - Media Sosial & Kontak Resmi Organisasi
 */
import { escapeHtml, getInitials } from '../core/utils.js';

function getSocialUrl(platform, rawVal) {
  if (!rawVal) return '#';
  const val = String(rawVal).trim();
  if (val.startsWith('http://') || val.startsWith('https://')) return val;

  const handle = val.replace(/^@/, '');
  switch (platform.toLowerCase()) {
    case 'instagram':
      return `https://instagram.com/${handle}`;
    case 'youtube':
      return `https://youtube.com/@${handle}`;
    case 'tiktok':
      return `https://tiktok.com/@${handle}`;
    case 'linkedin':
      return `https://linkedin.com/company/${handle}`;
    case 'github':
      return `https://github.com/${handle}`;
    case 'twitter':
    case 'x':
      return `https://x.com/${handle}`;
    case 'threads':
      return `https://threads.net/@${handle}`;
    case 'telegram':
      return `https://t.me/${handle}`;
    case 'line':
      return `https://line.me/R/ti/p/@${handle}`;
    case 'discord':
      return `https://discord.gg/${handle}`;
    case 'facebook':
      return `https://facebook.com/${handle}`;
    case 'website':
      return val.startsWith('http') ? val : `https://${val}`;
    default:
      return `https://${platform}.com/${handle}`;
  }
}

function getSocialMeta(platform) {
  const p = platform.toLowerCase();
  switch (p) {
    case 'instagram':
      return {
        label: 'Instagram',
        icon: 'bi-instagram',
        bg: 'bg-rose-50',
        text: 'text-rose-600',
        border: 'hover:border-rose-300'
      };
    case 'youtube':
      return {
        label: 'YouTube',
        icon: 'bi-youtube',
        bg: 'bg-red-50',
        text: 'text-red-600',
        border: 'hover:border-red-300'
      };
    case 'tiktok':
      return {
        label: 'TikTok',
        icon: 'bi-tiktok',
        bg: 'bg-slate-100',
        text: 'text-slate-900',
        border: 'hover:border-slate-400'
      };
    case 'linkedin':
      return {
        label: 'LinkedIn',
        icon: 'bi-linkedin',
        bg: 'bg-sky-50',
        text: 'text-sky-600',
        border: 'hover:border-sky-300'
      };
    case 'github':
      return {
        label: 'GitHub',
        icon: 'bi-github',
        bg: 'bg-slate-100',
        text: 'text-slate-800',
        border: 'hover:border-slate-400'
      };
    case 'twitter':
    case 'x':
      return {
        label: 'X / Twitter',
        icon: 'bi-twitter-x',
        bg: 'bg-slate-100',
        text: 'text-slate-900',
        border: 'hover:border-slate-400'
      };
    case 'threads':
      return {
        label: 'Threads',
        icon: 'bi-threads',
        bg: 'bg-slate-100',
        text: 'text-slate-900',
        border: 'hover:border-slate-400'
      };
    case 'whatsapp_channel':
      return {
        label: 'Saluran WhatsApp',
        icon: 'bi-whatsapp',
        bg: 'bg-emerald-50',
        text: 'text-emerald-600',
        border: 'hover:border-emerald-300'
      };
    case 'telegram':
      return {
        label: 'Telegram',
        icon: 'bi-telegram',
        bg: 'bg-sky-50',
        text: 'text-sky-500',
        border: 'hover:border-sky-300'
      };
    case 'line':
      return {
        label: 'LINE Official',
        icon: 'bi-line',
        bg: 'bg-emerald-50',
        text: 'text-emerald-600',
        border: 'hover:border-emerald-300'
      };
    case 'spotify':
      return {
        label: 'Spotify / Podcast',
        icon: 'bi-spotify',
        bg: 'bg-emerald-50',
        text: 'text-emerald-600',
        border: 'hover:border-emerald-300'
      };
    case 'discord':
      return {
        label: 'Discord',
        icon: 'bi-discord',
        bg: 'bg-indigo-50',
        text: 'text-indigo-600',
        border: 'hover:border-indigo-300'
      };
    case 'facebook':
      return {
        label: 'Facebook',
        icon: 'bi-facebook',
        bg: 'bg-blue-50',
        text: 'text-blue-600',
        border: 'hover:border-blue-300'
      };
    case 'website':
      return {
        label: 'Website Resmi',
        icon: 'bi-globe2',
        bg: 'bg-slate-100',
        text: 'text-slate-700',
        border: 'hover:border-slate-400'
      };
    default:
      return {
        label: platform,
        icon: 'bi-globe2',
        bg: 'bg-blue-50',
        text: 'text-blue-600',
        border: 'hover:border-blue-300'
      };
  }
}

function formatSocialDisplay(platform, rawVal) {
  const val = String(rawVal || '').trim();
  const p = platform.toLowerCase();
  if (!val) return '';

  // Bersihkan URL dari protocol, query string (?...), hash (#...), dan trailing slash
  if (val.startsWith('http://') || val.startsWith('https://')) {
    try {
      const parsed = new URL(val);
      const host = parsed.hostname.replace(/^www\./, '');
      const cleanPath = parsed.pathname.replace(/^\/+|\/+$/g, '');

      if (p === 'website') return host;
      if (p === 'whatsapp_channel') return 'Saluran WhatsApp Resmi';
      if (p === 'spotify') return 'Podcast & Audio Resmi';
      if (p === 'discord') return 'Komunitas Discord';
      if (p === 'line') return 'Akun Resmi LINE';

      if (cleanPath) {
        const firstSeg = cleanPath.split('/').filter(Boolean).pop();
        if (firstSeg && !firstSeg.startsWith('channel') && firstSeg.length <= 32) {
          return firstSeg.startsWith('@') ? firstSeg : `@${firstSeg}`;
        }
      }
      return 'Kunjungi Kanal Resmi';
    } catch {
      return 'Kunjungi Kanal Resmi';
    }
  }

  if (p === 'website') return val.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return val.startsWith('@') ? val : `@${val}`;
}

function stripHtmlTags(val) {
  const s = String(val || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]*>/g, '').trim();
  return s;
}

export function renderProfileView(org) {
  const profile = org.profile || {};
  const meta = org.meta || {};
  const initials = getInitials(meta.name || meta.shortName || 'Ormawa');
  const orgName = meta.name || 'Organisasi Mahasiswa';
  const tagline = meta.tagline || '';
  const campus = meta.campus || '';

  const aboutText = stripHtmlTags(profile.about || meta.about || meta.description) || 'Informasi deskripsi organisasi belum ditambahkan.';
  const vision = stripHtmlTags(profile.vision || meta.vision);
  const rawMission = profile.mission || meta.mission || '';
  const missions = Array.isArray(rawMission)
    ? rawMission.map(m => stripHtmlTags(m)).filter(Boolean)
    : stripHtmlTags(rawMission).split(/\r?\n/).map(s => s.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
  const values = Array.isArray(profile.values) ? profile.values : [];

  // Gabungkan data kontak & media sosial dari profile.contact maupun org.meta
  const profileContact = profile.contact || {};
  const contact = {
    email: profileContact.email || meta.email || '',
    whatsapp: profileContact.whatsapp || meta.whatsapp || meta.phone || '',
    address: profileContact.address || meta.address || ''
  };
  const labelSocials = org?.labels?.socials || {};
  const socialsObj = {
    ...(meta.instagram ? { instagram: meta.instagram } : {}),
    ...(meta.tiktok ? { tiktok: meta.tiktok } : {}),
    ...(meta.youtube ? { youtube: meta.youtube } : {}),
    ...(labelSocials.twitter ? { twitter: labelSocials.twitter } : {}),
    ...(labelSocials.threads ? { threads: labelSocials.threads } : {}),
    ...(meta.facebook ? { facebook: meta.facebook } : {}),
    ...(labelSocials.whatsapp_channel ? { whatsapp_channel: labelSocials.whatsapp_channel } : {}),
    ...(labelSocials.telegram ? { telegram: labelSocials.telegram } : {}),
    ...(labelSocials.line ? { line: labelSocials.line } : {}),
    ...(meta.linkedin ? { linkedin: meta.linkedin } : {}),
    ...(labelSocials.spotify ? { spotify: labelSocials.spotify } : {}),
    ...(labelSocials.discord ? { discord: labelSocials.discord } : {}),
    ...(labelSocials.github ? { github: labelSocials.github } : {}),
    ...(meta.website ? { website: meta.website } : {}),
    ...(profileContact.socials || profileContact.social || {})
  };
  const socialEntries = Object.entries(socialsObj).filter(([_, val]) => !!(val && String(val).trim()));

  return `
    <div class="flex flex-col w-full min-w-0 pb-6 lg:pb-10 lg:px-7 lg:pt-6" id="profile-view-root">

      <!-- 1. HERO BRANDING CARD -->
      <div class="mx-5 lg:mx-0 mt-4 lg:mt-0 mb-5 rounded-[24px] overflow-hidden relative border border-[#E6E9F2] bg-white shadow-2xs">
        <!-- Banner Top Background -->
        <div class="w-full h-28 lg:h-44 relative overflow-hidden bg-slate-100">
          ${(meta.banner || meta.heroImage) ? `
            <img src="${escapeHtml(meta.banner || meta.heroImage)}" alt="Banner" class="w-full h-full object-cover">
          ` : `
            <div class="w-full h-full relative" style="background: linear-gradient(135deg, var(--color-primary) 0%, color-mix(in srgb, var(--color-primary) 70%, #1e1b4b) 100%)">
              <div class="absolute -top-4 -right-4 w-24 h-24 rounded-full opacity-15" style="background: var(--color-primary-contrast)"></div>
              <div class="absolute -bottom-6 -left-4 w-28 h-28 rounded-full opacity-10" style="background: var(--color-primary-contrast)"></div>
            </div>
          `}
        </div>

        <!-- Avatar & Identitas -->
        <div class="px-5 pb-5 pt-0 relative flex flex-col items-center text-center">
          <!-- Logo Circle Floating -->
          <div class="-mt-12 mb-3">
            ${meta.logo ? `
              <div class="w-20 h-20 rounded-full overflow-hidden bg-white ring-4 ring-white shadow-md flex items-center justify-center">
                <img src="${escapeHtml(meta.logo)}" alt="${escapeHtml(orgName)}" class="w-full h-full object-cover">
              </div>
            ` : `
              <div class="w-20 h-20 rounded-full bg-primary text-primary-contrast ring-4 ring-white shadow-md flex items-center justify-center font-black text-2xl tracking-tight">
                ${escapeHtml(initials)}
              </div>
            `}
          </div>

          <h1 class="text-[18px] font-extrabold text-slate-900 leading-snug">
            ${escapeHtml(orgName)}
          </h1>

          ${tagline ? `
            <p class="text-[13px] font-medium text-primary mt-1 leading-snug">
              "${escapeHtml(tagline)}"
            </p>
          ` : ''}

          ${campus ? `
            <div class="flex items-center gap-1.5 text-slate-400 text-[12px] font-medium mt-2">
              <i data-lucide="map-pin" class="text-[12px] text-slate-400"></i>
              <span>${escapeHtml(campus)}</span>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- 2. DESKRIPSI ORGANISASI -->
      <div class="px-5 lg:px-0 mb-5">
        <div class="bg-white rounded-[20px] border border-[#E6E9F2] p-5 shadow-2xs">
          <div class="flex items-center gap-2.5 mb-3">
            <div class="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200/60">
              <i data-lucide="info" class="w-5 h-5"></i>
            </div>
            <h2 class="text-base font-bold text-slate-900">Tentang Organisasi</h2>
          </div>
          <p class="text-[13.5px] text-slate-600 leading-relaxed font-normal">
            ${escapeHtml(aboutText)}
          </p>
        </div>
      </div>

      <!-- 3. VISI & MISI -->
      ${(vision || missions.length > 0) ? `
        <div class="px-5 lg:px-0 mb-5 flex flex-col lg:grid ${vision && missions.length > 0 ? 'lg:grid-cols-2' : 'lg:grid-cols-1'} gap-3.5 lg:gap-5">
          <!-- VISI -->
          ${vision ? `
            <div class="bg-white rounded-[20px] border border-[#E6E9F2] p-5 shadow-2xs">
              <div class="flex items-center gap-2.5 mb-2.5">
                <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg shrink-0">
                  <i data-lucide="eye"></i>
                </div>
                <div>
                  <h3 class="text-[15px] font-bold text-slate-900 leading-none">Visi</h3>
                  <span class="text-[12px] text-slate-400 font-medium">Arah & pandangan masa depan</span>
                </div>
              </div>
              <p class="text-[13.5px] text-slate-700 font-medium leading-relaxed italic bg-slate-50/80 p-3.5 rounded-xl border border-slate-100">
                "${escapeHtml(vision)}"
              </p>
            </div>
          ` : ''}

          <!-- MISI -->
          ${missions.length > 0 ? `
            <div class="bg-white rounded-[20px] border border-[#E6E9F2] p-5 shadow-2xs">
              <div class="flex items-center gap-2.5 mb-3.5">
                <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg shrink-0">
                  <i data-lucide="flag"></i>
                </div>
                <div>
                  <h3 class="text-[15px] font-bold text-slate-900 leading-none">Misi</h3>
                  <span class="text-[12px] text-slate-400 font-medium">Langkah strategis operasional</span>
                </div>
              </div>

              <div class="flex flex-col gap-2.5">
                ${missions.map((m, idx) => `
                  <div class="flex items-start gap-3">
                    <div class="w-6 h-6 rounded-full bg-[var(--color-primary-10)] text-primary text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      ${idx + 1}
                    </div>
                    <p class="text-[13px] text-slate-600 leading-snug flex-1">
                      ${escapeHtml(m)}
                    </p>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- 4. MEDIA SOSIAL & KONTAK ORGANISASI -->
      <div class="px-5 lg:px-0 mb-2">
        <div class="bg-white rounded-[20px] border border-[#E6E9F2] p-5 shadow-2xs">
          <div class="flex items-center justify-between mb-3.5">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center text-lg shrink-0">
                <i data-lucide="share-2"></i>
              </div>
              <div>
                <h3 class="text-[15px] font-bold text-slate-900 leading-none">Media Sosial Resmi</h3>
                <span class="text-[12px] text-slate-400 font-medium">Ikuti kanal informasi kami</span>
              </div>
            </div>
          </div>

          ${socialEntries.length > 0 ? `
            <div class="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 lg:gap-3">
              ${socialEntries.map(([platform, val]) => {
                const meta = getSocialMeta(platform);
                const url = getSocialUrl(platform, val);
                const displayHandle = formatSocialDisplay(platform, val);

                return `
                  <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"
                     class="flex items-center justify-between p-3 rounded-[16px] border border-[#E6E9F2] ${meta.border} bg-white hover:bg-slate-50 active:scale-[0.98] transition-all duration-200 group">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-10 h-10 rounded-xl ${meta.bg} ${meta.text} flex items-center justify-center text-lg shrink-0">
                        <i class="bi ${meta.icon}"></i>
                      </div>
                      <div class="min-w-0">
                        <p class="text-[13px] font-bold text-slate-900 leading-snug group-hover:text-primary transition-colors">
                          ${escapeHtml(meta.label)}
                        </p>
                        <p class="text-[12px] text-slate-400 truncate">
                          ${escapeHtml(displayHandle)}
                        </p>
                      </div>
                    </div>
                    <div class="w-7 h-7 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-primary transition-colors">
                      <i data-lucide="arrow-up-right" class="text-xs"></i>
                    </div>
                  </a>
                `;
              }).join('')}
            </div>
          ` : `
            <p class="text-[13px] text-slate-500 text-center py-4">
              Belum ada media sosial yang ditautkan.
            </p>
          `}

          <!-- EMAIL / WHATSAPP / ALAMAT -->
          ${(contact.email || contact.whatsapp || contact.address) ? `
            <div id="kontak-resmi" class="mt-4 pt-4 border-t border-[#E6E9F2] flex flex-col gap-2.5">
              ${contact.email ? `
                <a href="mailto:${escapeHtml(contact.email)}"
                   class="flex items-center gap-3 text-slate-600 hover:text-primary transition-colors text-[12.5px] p-1">
                  <i data-lucide="mail" class="text-slate-400 text-sm"></i>
                  <span class="truncate font-medium">${escapeHtml(contact.email)}</span>
                </a>
              ` : ''}
              ${contact.whatsapp ? `
                <a href="https://wa.me/${escapeHtml(String(contact.whatsapp).replace(/[^0-9]/g, ''))}" target="_blank" rel="noopener noreferrer"
                   class="flex items-center gap-3 text-slate-600 hover:text-emerald-600 transition-colors text-[12.5px] p-1">
                  <i data-lucide="message-circle" class="text-emerald-500 text-sm"></i>
                  <span class="truncate font-medium">WhatsApp: ${escapeHtml(contact.whatsapp)}</span>
                </a>
              ` : ''}
              ${contact.address ? `
                <div class="flex items-start gap-3 text-slate-500 text-[12px] p-1">
                  <i data-lucide="map-pin" class="text-slate-400 text-sm mt-0.5 shrink-0"></i>
                  <span class="leading-relaxed">${escapeHtml(contact.address)}</span>
                </div>
              ` : ''}
            </div>
          ` : ''}

        </div>
      </div>

    </div>
  `;
}

export function attachProfileListeners(org) {
  // Profil view interaktif murni dengan link eksternal & styling
}
