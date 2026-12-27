/**
 * Ormawa 2.0 - Admin Organisasi View (#/admin/organisasi)
 * Konfigurasi dinamis identitas, logo, banner sampul (16:9), warna branding, kamus istilah, dan fitur aktif untuk semua jenis ormawa.
 */
import { escapeHtml } from '../../core/utils.js';
import { EDUCATION_PRESETS, SCHOOL_ACADEMIC_TEMPLATES, DEFAULT_UNIVERSITY_FACULTIES, getAcademicLabels } from '../../core/education-presets.js';
import { adminAuth } from '../../core/admin-auth-store.js';
import { store } from '../../core/data-store.js';
import { updateFavicon } from '../../core/theme-engine.js';
import { showToast } from '../../components/toast.js';
import { refreshIcons } from '../../core/icons.js';

const SOCIAL_TEMPLATES = [
  { key: 'instagram', label: 'Instagram', placeholder: '@bem_official atau https://instagram.com/...', type: 'text', isColumn: true },
  { key: 'tiktok', label: 'TikTok', placeholder: '@bem_official atau https://tiktok.com/@...', type: 'text', isColumn: true },
  { key: 'youtube', label: 'YouTube', placeholder: '@bem_official atau https://youtube.com/...', type: 'text', isColumn: true },
  { key: 'twitter', label: 'X (Twitter)', placeholder: '@bem_official atau https://x.com/...', type: 'text', isColumn: false },
  { key: 'threads', label: 'Threads', placeholder: '@bem_official atau https://threads.net/@...', type: 'text', isColumn: false },
  { key: 'facebook', label: 'Facebook', placeholder: 'bem_official atau https://facebook.com/...', type: 'text', isColumn: true },
  { key: 'whatsapp_channel', label: 'Saluran WhatsApp', placeholder: 'https://whatsapp.com/channel/...', type: 'url', isColumn: false },
  { key: 'telegram', label: 'Telegram', placeholder: '@bem_official atau https://t.me/...', type: 'text', isColumn: false },
  { key: 'line', label: 'LINE Official', placeholder: '@bem_official atau https://line.me/...', type: 'text', isColumn: false },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'nama-organisasi atau https://linkedin.com/company/...', type: 'text', isColumn: true },
  { key: 'spotify', label: 'Spotify / Podcast', placeholder: 'https://open.spotify.com/show/...', type: 'url', isColumn: false },
  { key: 'discord', label: 'Discord Server', placeholder: 'https://discord.gg/...', type: 'url', isColumn: false },
  { key: 'github', label: 'GitHub', placeholder: 'bem-org atau https://github.com/...', type: 'text', isColumn: false },
  { key: 'website', label: 'Website Resmi', placeholder: 'https://ormawa.id', type: 'url', isColumn: true }
];

function cleanEditorText(val) {
  const s = String(val || '').trim();
  const stripped = s.replace(/<[^>]*>/g, '').trim();
  return stripped ? s.replace(/<\/?p>/gi, '').replace(/<br\s*\/?>/gi, '\n').trim() : '';
}

export function renderAdminOrganisasiView(org) {
  const meta = org?.meta || {};
  const labels = org?.labels || {};
  const acad = getAcademicLabels(org);
  const extraSocials = labels?.socials || {};
  const features = org?.features || {};

  const featureList = [
    { key: 'events', label: 'Agenda & Presensi Kegiatan', desc: 'Jadwal acara, QR presensi, dan kepanitiaan' },
    { key: 'structure', label: 'Struktur Pengurus & Divisi', desc: 'Bagan organisasi, hierarki, dan profil pimpinan' },
    { key: 'gallery', label: 'Galeri & Album Dokumentasi', desc: 'Foto kegiatan dan arsip visual organisasi' },
    { key: 'join', label: 'Pendaftaran Terbuka (Open Recruitment)', desc: 'Formulir online penerimaan anggota baru' },
    { key: 'finance', label: 'Transparansi Kas & Keuangan', desc: 'Pencatatan pemasukan, pengeluaran, dan kas publik' },
    { key: 'market', label: 'Toko / Merchandise Kewirausahaan', desc: 'Katalog produk dan pesanan merchandise' },
    { key: 'articles', label: 'Artikel, Opini & Berita', desc: 'Publikasi tulisan dan kabar ormawa' },
    { key: 'letters', label: 'Arsip Surat Masuk & Keluar', desc: 'Penomoran surat dan berkas kesekretariatan' }
  ];

  const currentBanner = meta.banner || meta.heroImage || '';
  const currentLogo = meta.logo || '';

  return `
    <div class="flex flex-col w-full min-w-0 px-4 lg:px-6 pt-4 lg:pt-6 pb-8 gap-5 lg:max-w-4xl lg:mx-auto" id="admin-organisasi-root">
      
      <form id="form-org-settings" class="flex flex-col gap-5">

        <!-- 1. IDENTITAS ORGANISASI -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
          <div class="text-[14px] font-extrabold text-slate-900 border-b border-[#E6E9F2] pb-2.5 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="building" class="text-primary"></i>
              <span>Identitas Organisasi</span>
            </div>
            <span class="text-[11px] font-bold text-slate-400">Profil Utama</span>
          </div>

          <div class="flex flex-col gap-3.5">
            <!-- JENJANG PENDIDIKAN (PRESET MODE) -->
            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1.5">Jenjang Pendidikan (Preset Istilah)</label>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label class="flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition ${!acad.isSchool ? 'border-primary bg-[var(--color-primary-10)]' : 'border-[#E6E9F2] hover:border-slate-300'} has-[:checked]:border-primary has-[:checked]:bg-[var(--color-primary-10)]">
                  <input type="radio" name="education-level" value="university" class="mt-0.5 accent-primary" ${!acad.isSchool ? 'checked' : ''}>
                  <div class="min-w-0">
                    <div class="text-[12px] font-extrabold text-slate-900">Perguruan Tinggi (Kampus)</div>
                    <div class="text-[11px] text-slate-500 leading-snug mt-0.5">BEM, HIMA, UKM · NIM, Fakultas, Program Studi</div>
                  </div>
                </label>
                <label class="flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition ${acad.isSchool ? 'border-primary bg-[var(--color-primary-10)]' : 'border-[#E6E9F2] hover:border-slate-300'} has-[:checked]:border-primary has-[:checked]:bg-[var(--color-primary-10)]">
                  <input type="radio" name="education-level" value="school" class="mt-0.5 accent-primary" ${acad.isSchool ? 'checked' : ''}>
                  <div class="min-w-0">
                    <div class="text-[12px] font-extrabold text-slate-900">SMA / SMK / MA Sederajat</div>
                    <div class="text-[11px] text-slate-500 leading-snug mt-0.5">OSIS, MPK, Ekskul · NIS, Jurusan, Kelas</div>
                  </div>
                </label>
              </div>
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Nama Lengkap Organisasi</label>
              <input type="text" id="org-name" required value="${escapeHtml(meta.name || '')}" placeholder="Contoh: Badan Eksekutif Mahasiswa / OSIS SMA..."
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-medium">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[12px] font-bold text-slate-700 mb-1">Nama Singkat / Singkatan</label>
                <input type="text" id="org-short-name" required value="${escapeHtml(meta.shortName || '')}" placeholder="Contoh: BEM, HMTI, OSIS, MPK"
                  class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold">
              </div>
              <div>
                <label class="block text-[12px] font-bold text-slate-700 mb-1" id="label-org-campus-title">Nama ${escapeHtml(acad.institution_label)}</label>
                <input type="text" id="org-campus" value="${escapeHtml(meta.campus || acad.institution_label)}" placeholder="${escapeHtml(acad.campus_placeholder)}"
                  class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-medium">
              </div>
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Tagline / Slogan</label>
              <input type="text" id="org-tagline" value="${escapeHtml(meta.tagline || '')}" placeholder="Contoh: Sinergi Berkarya, Nyata Mengabdi"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary italic">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Deskripsi Singkat Organisasi</label>
              <textarea id="org-description" rows="2" placeholder="Jelaskan secara singkat mengenai organisasi ini..."
                class="w-full p-3 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary">${escapeHtml(meta.description || '')}</textarea>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[12px] font-bold text-slate-700 mb-1">Visi Organisasi</label>
                <textarea id="org-vision" rows="3" placeholder="Visi organisasi..."
                  class="w-full p-3 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary">${escapeHtml(cleanEditorText(meta.vision))}</textarea>
              </div>
              <div>
                <label class="block text-[12px] font-bold text-slate-700 mb-1">Misi Organisasi (pisahkan per baris)</label>
                <textarea id="org-mission" rows="3" placeholder="Misi 1&#10;Misi 2&#10;Misi 3"
                  class="w-full p-3 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary">${escapeHtml(cleanEditorText(meta.mission))}</textarea>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[12px] font-bold text-slate-700 mb-1">Email Resmi</label>
                <input type="email" id="org-email" value="${escapeHtml(meta.email || '')}" placeholder="kontak@ormawa.id"
                  class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary">
              </div>
              <div>
                <label class="block text-[12px] font-bold text-slate-700 mb-1">No. WhatsApp / Telepon</label>
                <input type="tel" id="org-phone" value="${escapeHtml(meta.phone || meta.whatsapp || '')}" placeholder="08123456789"
                  class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary">
              </div>
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Alamat Sekretariat</label>
              <input type="text" id="org-address" value="${escapeHtml(meta.address || '')}" placeholder="Gedung Pusat Kegiatan Mahasiswa Lt. 2..."
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary">
            </div>

            <div class="pt-3 border-t border-[#E6E9F2] flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-[12px] font-extrabold uppercase tracking-wider text-slate-500">Media Sosial &amp; Website Resmi</span>
                <span class="text-[11px] text-slate-400 font-medium">Hanya kanal yang diisi yang tampil di halaman publik</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                ${SOCIAL_TEMPLATES.map(tpl => {
                  const val = tpl.isColumn ? (meta[tpl.key] || '') : (extraSocials[tpl.key] || meta[tpl.key] || '');
                  return `
                    <div>
                      <label class="block text-[12px] font-bold text-slate-700 mb-1" for="org-social-${tpl.key}">${escapeHtml(tpl.label)}</label>
                      <input type="${tpl.type}" id="org-social-${tpl.key}" value="${escapeHtml(val)}" placeholder="${escapeHtml(tpl.placeholder)}"
                        class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary">
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

          </div>
        </div>

        <!-- 1B. FAKULTAS/JURUSAN & PRODI/KELAS INTERAKTIF -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
          <div class="text-[14px] font-extrabold text-slate-900 border-b border-[#E6E9F2] pb-2.5 flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <i data-lucide="graduation-cap" class="text-primary"></i>
              <span id="acad-section-title">${escapeHtml(acad.faculty_label)} &amp; ${escapeHtml(acad.major_label)}</span>
            </div>
            <span id="acad-section-badge" class="text-[11px] font-bold text-slate-400">${acad.isSchool ? 'Akademik Sekolah' : 'Akademik Kampus'}</span>
          </div>
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <p class="text-[12px] text-slate-500 leading-relaxed flex-1 min-w-[220px]" id="acad-section-desc">
              Kelola daftar ${escapeHtml(acad.faculty_label.toLowerCase())} dan ${escapeHtml(acad.major_label.toLowerCase())} secara terstruktur.
            </p>
            <div class="flex items-center gap-1.5 flex-wrap" id="acad-template-actions">
              <button type="button" id="btn-apply-template-sma" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-primary/10 hover:text-primary text-slate-700 text-[11px] font-bold transition cursor-pointer ${acad.isSchool ? '' : 'hidden'}">
                Template SMA
              </button>
              <button type="button" id="btn-apply-template-smk" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-primary/10 hover:text-primary text-slate-700 text-[11px] font-bold transition cursor-pointer ${acad.isSchool ? '' : 'hidden'}">
                Template SMK
              </button>
            </div>
          </div>

          <!-- List Container -->
          <div id="faculty-prodi-container" class="flex flex-col gap-3">
            <!-- Diisi secara dinamis via JS -->
          </div>

          <!-- Form Tambah Level 1 Baru -->
          <div class="p-3.5 rounded-xl border border-dashed border-primary/40 bg-primary/5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div class="relative flex-1">
              <i data-lucide="building-2" class="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2"></i>
              <input type="text" id="input-new-faculty" placeholder="Nama ${escapeHtml(acad.faculty_label)} Baru (${acad.isSchool ? 'Contoh: RPL, TKJ, MIPA' : 'Contoh: Fakultas Teknik'})..."
                class="w-full h-10 pl-9 pr-3 rounded-lg border border-[#E6E9F2] bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-primary">
            </div>
            <button type="button" id="btn-add-faculty"
              class="h-10 px-4 rounded-lg bg-primary hover:bg-primary/95 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs transition active:scale-95 shrink-0 cursor-pointer">
              <i data-lucide="plus" class="w-4 h-4"></i>
              <span id="btn-add-faculty-label">Tambah ${escapeHtml(acad.faculty_label)}</span>
            </button>
          </div>
        </div>

        <!-- 2. LOGO & BANNER SAMPUL (16:9) -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
          <div class="text-[14px] font-extrabold text-slate-900 border-b border-[#E6E9F2] pb-2.5 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="images" class="text-primary"></i>
              <span>Logo & Banner Sampul (16:9)</span>
            </div>
            <span class="text-[11px] font-bold text-slate-400">Media Branding</span>
          </div>

          <div class="flex flex-col gap-4">
            <!-- 2A. LOGO RESMI ORGANISASI CARD -->
            <div class="rounded-xl border border-[#E6E9F2] bg-slate-50/70 p-3.5 flex flex-col gap-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="text-[13px] font-extrabold text-slate-900">Logo Resmi Organisasi</div>
                  <div class="text-[11px] text-slate-400">Rasio 1:1, format PNG transparan atau SVG direkomendasikan (Maks 8MB)</div>
                </div>
                <span class="text-[11px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-[#E6E9F2] shrink-0">1 : 1</span>
              </div>

              <div class="flex items-center gap-3.5">
                <!-- Preview Box -->
                <div id="preview-logo-box" class="size-20 rounded-2xl bg-white border border-[#E6E9F2] shadow-2xs overflow-hidden flex items-center justify-center p-1.5 shrink-0">
                  ${currentLogo ? `
                    <img src="${escapeHtml(currentLogo)}" class="w-full h-full object-contain" alt="Logo">
                  ` : `
                    <div class="size-full flex flex-col items-center justify-center text-slate-300">
                      <i data-lucide="shield" class="text-2xl"></i>
                      <span class="text-[9px] font-bold text-slate-400 mt-0.5">Kosong</span>
                    </div>
                  `}
                </div>

                <!-- Action Controls -->
                <input type="hidden" id="org-logo" value="${escapeHtml(currentLogo)}">
                <input type="file" id="input-logo-file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="hidden">
                <div class="flex flex-col gap-2 min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <button type="button" id="btn-browse-logo"
                      class="px-4 py-2 rounded-xl bg-primary text-white hover:bg-primary/90 text-[12px] font-bold shadow-xs transition active:scale-95 flex items-center gap-1.5 cursor-pointer">
                      <i data-lucide="upload-cloud" class="text-sm"></i>
                      <span>Pilih Logo</span>
                    </button>
                    <button type="button" id="btn-remove-logo"
                      class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/60 text-[12px] font-bold transition active:scale-95 flex items-center gap-1 cursor-pointer ${currentLogo ? '' : 'hidden'}">
                      <i data-lucide="trash-2" class="text-xs"></i>
                      <span>Hapus</span>
                    </button>
                  </div>
                  <p class="text-[11px] text-slate-400 leading-tight">Logo tampil pada bilah atas, kartu anggota, dan profil resmi.</p>
                </div>
              </div>
            </div>

            <!-- 2B. BANNER SAMPUL UTAMA (16:9) CARD -->
            <div class="rounded-xl border border-[#E6E9F2] bg-slate-50/70 p-3.5 flex flex-col gap-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="text-[13px] font-extrabold text-slate-900">Banner Sampul Utama (16:9)</div>
                  <div class="text-[11px] text-slate-400">Rasio 16:9 (resolusi 1920x1080 atau 1280x720 px, PNG/JPG/WebP Maks 8MB)</div>
                </div>
                <span class="text-[11px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-[#E6E9F2] shrink-0">16 : 9</span>
              </div>

              <!-- 16:9 Aspect Ratio Preview Container -->
              <div id="preview-banner-box" class="w-full aspect-[16/9] rounded-xl bg-white border border-[#E6E9F2] shadow-2xs overflow-hidden flex items-center justify-center relative">
                ${currentBanner ? `
                  <img src="${escapeHtml(currentBanner)}" class="w-full h-full object-cover" alt="Banner">
                ` : `
                  <div class="size-full flex flex-col items-center justify-center text-slate-400 gap-1.5 p-4 text-center">
                    <i data-lucide="proportions" class="text-3xl text-slate-300"></i>
                    <span class="text-[12px] font-bold text-slate-600">Belum ada banner sampul (16:9)</span>
                    <span class="text-[11px] text-slate-400">Klik tombol di bawah untuk mengunggah gambar</span>
                  </div>
                `}
              </div>

              <!-- Action Controls -->
              <input type="hidden" id="org-banner" value="${escapeHtml(currentBanner)}">
              <input type="file" id="input-banner-file" accept="image/png,image/jpeg,image/webp" class="hidden">
              <div class="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                <div class="flex items-center gap-2">
                  <button type="button" id="btn-browse-banner"
                    class="px-4 py-2.5 rounded-xl bg-primary text-white hover:bg-primary/90 text-[12px] font-bold shadow-xs transition active:scale-95 flex items-center gap-2 cursor-pointer">
                    <i data-lucide="upload-cloud" class="text-sm"></i>
                    <span>Pilih Banner (16:9)</span>
                  </button>
                  <button type="button" id="btn-remove-banner"
                    class="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/60 text-[12px] font-bold transition active:scale-95 flex items-center gap-1.5 cursor-pointer ${currentBanner ? '' : 'hidden'}">
                    <i data-lucide="trash-2" class="text-xs"></i>
                    <span>Hapus Banner</span>
                  </button>
                </div>
                <span class="text-[11px] font-medium text-slate-400">Tampil di Beranda & Profil</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. PINTASAN KE HALAMAN TEMA & TAMPILAN -->
        <a href="#/admin/tema" class="bg-white rounded-2xl border border-[#E6E9F2] hover:border-primary/40 p-4 flex items-center justify-between gap-3 shadow-2xs transition active:scale-[0.99]">
          <div class="flex items-center gap-3 min-w-0">
            <div class="size-10 rounded-xl bg-[var(--color-primary-10)] text-primary flex items-center justify-center shrink-0">
              <i data-lucide="palette" class="w-5 h-5"></i>
            </div>
            <div class="min-w-0">
              <div class="text-[13px] font-extrabold text-slate-900">Tema &amp; Tampilan Warna</div>
              <div class="text-[11px] text-slate-500 truncate">Atur warna background, header, footer, ikon &amp; preset siap pakai</div>
            </div>
          </div>
          <i data-lucide="chevron-right" class="w-5 h-5 text-slate-400 shrink-0"></i>
        </a>

        <!-- 4. KAMUS ISTILAH DINAMIS (LABELS) -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
          <div class="text-[14px] font-extrabold text-slate-900 border-b border-[#E6E9F2] pb-2.5 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="languages" class="text-primary"></i>
              <span>Kamus Istilah Dinamis</span>
            </div>
            <span class="text-[11px] font-bold text-slate-400">Personalisasi Teks</span>
          </div>
          <p class="text-[12px] text-slate-500">Sesuaikan sebutan internal agar cocok dengan kultur ormawa Anda (misal: Kader, Relawan, Musisi, Atlet, Departemen, Proker).</p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Nomor Induk</label>
              <input type="text" id="label-student-id" value="${escapeHtml(acad.student_id_label)}" placeholder="Contoh: NIM / NIS / NISN"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Institusi</label>
              <input type="text" id="label-institution" value="${escapeHtml(acad.institution_label)}" placeholder="Contoh: Kampus / Sekolah"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Unit Level 1 (Fakultas / Jurusan)</label>
              <input type="text" id="label-faculty" value="${escapeHtml(acad.faculty_label)}" placeholder="Contoh: Fakultas / Jurusan / Peminatan"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Unit Level 2 (Prodi / Kelas)</label>
              <input type="text" id="label-major" value="${escapeHtml(acad.major_label)}" placeholder="Contoh: Program Studi / Kelas"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Peserta (Mahasiswa / Siswa)</label>
              <input type="text" id="label-member-type" value="${escapeHtml(acad.member_type_label)}" placeholder="Contoh: Mahasiswa / Siswa / Pelajar"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Tahun Masuk</label>
              <input type="text" id="label-batch" value="${escapeHtml(acad.batch_label)}" placeholder="Contoh: Angkatan / Tahun Masuk"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Anggota</label>
              <input type="text" id="label-member" value="${escapeHtml(acad.member)}" placeholder="Contoh: Anggota / Warga / Kader / Relawan"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Divisi / Sekbid</label>
              <input type="text" id="label-division" value="${escapeHtml(acad.division)}" placeholder="Contoh: Divisi / Sekbid / Departemen / Bidang"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Pengurus</label>
              <input type="text" id="label-leadership" value="${escapeHtml(acad.leadership)}" placeholder="Contoh: Pengurus / BPH / Kabinet / Presidium"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>

            <div>
              <label class="block text-[12px] font-bold text-slate-700 mb-1">Sebutan Acara / Agenda</label>
              <input type="text" id="label-event" value="${escapeHtml(acad.event)}" placeholder="Contoh: Kegiatan / Program Kerja / Proker / Event"
                class="w-full h-11 px-3.5 rounded-xl border border-[#E6E9F2] text-[13px] focus:outline-none focus:border-primary font-bold text-slate-800">
            </div>
          </div>
        </div>

        <!-- 5. FITUR AKTIF ORGANISASI -->
        <div class="bg-white rounded-2xl border border-[#E6E9F2] p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
          <div class="text-[14px] font-extrabold text-slate-900 border-b border-[#E6E9F2] pb-2.5 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="toggle-right" class="text-primary"></i>
              <span>Status Fitur Aktif Organisasi</span>
            </div>
            <span class="text-[11px] font-bold text-slate-400">Modul Sistem</span>
          </div>
          <p class="text-[12px] text-slate-500">Nyalakan atau matikan modul platform sesuai kebutuhan ormawa Anda. Modul yang dimatikan tidak akan tampil di situs publik maupun dasbor.</p>

          <div class="flex flex-col divide-y divide-slate-100">
            ${featureList.map(f => {
              const isEnabled = features[f.key] !== false;
              return `
                <div class="flex items-center justify-between py-3 gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="text-[13px] font-bold text-slate-800">${escapeHtml(f.label)}</div>
                    <div class="text-[11px] text-slate-400">${escapeHtml(f.desc)}</div>
                  </div>
                  <label class="relative inline-flex items-center cursor-pointer shrink-0">
                    <input type="checkbox" name="feature_${f.key}" id="feat-${f.key}" class="sr-only peer" ${isEnabled ? 'checked' : ''}>
                    <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                  </label>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- TOMBOL SIMPAN -->
        <div class="pt-2">
          <button type="submit" id="btn-save-org-settings"
            class="w-full h-12 rounded-xl bg-primary hover:bg-primary/95 text-white font-extrabold text-[14px] flex items-center justify-center gap-2 shadow-sm transition active:scale-95">
            <i data-lucide="check-circle-2" class="text-xl"></i>
            <span>Simpan Pengaturan Organisasi</span>
          </button>
        </div>

      </form>

    </div>
  `;
}

export function attachAdminOrganisasiListeners(org = null) {
  const form = document.getElementById('form-org-settings');
  const saveBtn = document.getElementById('btn-save-org-settings');
  let activeAcad = getAcademicLabels(org);

  // --- FAKULTAS/JURUSAN & PRODI/KELAS INTERAKTIF ---
  const rawFacultyMajors = org?.labels?.faculty_majors || org?.meta?.faculty_majors;
  const fallbackMajors = activeAcad.isSchool ? SCHOOL_ACADEMIC_TEMPLATES.smk : DEFAULT_UNIVERSITY_FACULTIES;
  let stateFacultyMajors = (rawFacultyMajors && typeof rawFacultyMajors === 'object' && Object.keys(rawFacultyMajors).length > 0)
    ? JSON.parse(JSON.stringify(rawFacultyMajors))
    : JSON.parse(JSON.stringify(fallbackMajors));

  const container = document.getElementById('faculty-prodi-container');
  const getLiveAcadLabels = () => {
    const level = document.querySelector('input[name="education-level"]:checked')?.value === 'school' ? 'school' : 'university';
    const preset = EDUCATION_PRESETS[level];
    return {
      level,
      isSchool: level === 'school',
      facultyLabel: document.getElementById('label-faculty')?.value.trim() || preset.faculty_label,
      majorLabel: document.getElementById('label-major')?.value.trim() || preset.major_label,
      institutionLabel: document.getElementById('label-institution')?.value.trim() || preset.institution_label
    };
  };

  function syncAcademicSectionUi() {
    const live = getLiveAcadLabels();
    const titleEl = document.getElementById('acad-section-title');
    const badgeEl = document.getElementById('acad-section-badge');
    const descEl = document.getElementById('acad-section-desc');
    const campusTitleEl = document.getElementById('label-org-campus-title');
    const addFacBtnLabel = document.getElementById('btn-add-faculty-label');
    const inpNewFac = document.getElementById('input-new-faculty');
    const btnSma = document.getElementById('btn-apply-template-sma');
    const btnSmk = document.getElementById('btn-apply-template-smk');

    if (titleEl) titleEl.textContent = `${live.facultyLabel} & ${live.majorLabel}`;
    if (badgeEl) badgeEl.textContent = live.isSchool ? 'Akademik Sekolah' : 'Akademik Kampus';
    if (descEl) descEl.textContent = `Kelola daftar ${live.facultyLabel.toLowerCase()} dan ${live.majorLabel.toLowerCase()} secara terstruktur.`;
    if (campusTitleEl) campusTitleEl.textContent = `Nama ${live.institutionLabel}`;
    if (addFacBtnLabel) addFacBtnLabel.textContent = `Tambah ${live.facultyLabel}`;
    if (inpNewFac) {
      inpNewFac.placeholder = `Nama ${live.facultyLabel} Baru (${live.isSchool ? 'Contoh: RPL, TKJ, MIPA' : 'Contoh: Fakultas Teknik'})...`;
    }
    btnSma?.classList.toggle('hidden', !live.isSchool);
    btnSmk?.classList.toggle('hidden', !live.isSchool);
  }

  function renderFacultyCards() {
    if (!container) return;
    const { facultyLabel, majorLabel } = getLiveAcadLabels();
    const facNames = Object.keys(stateFacultyMajors);
    if (facNames.length === 0) {
      container.innerHTML = `
        <div class="p-6 text-center text-slate-400 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
          Belum ada ${escapeHtml(facultyLabel.toLowerCase())}. Silakan tambahkan ${escapeHtml(facultyLabel.toLowerCase())} baru di bawah.
        </div>
      `;
      return;
    }

    container.innerHTML = facNames.map((facName) => {
      const prodis = stateFacultyMajors[facName] || [];
      return `
        <div class="faculty-card rounded-xl border border-[#E6E9F2] bg-slate-50/70 p-3.5 flex flex-col gap-2.5 transition hover:border-slate-300" data-fac-name="${escapeHtml(facName)}">
          <!-- Header Level 1 -->
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <div class="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                <i data-lucide="building-2" class="w-4 h-4"></i>
              </div>
              <span class="font-extrabold text-[13px] text-slate-900 truncate">${escapeHtml(facName)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-full">
                ${prodis.length} ${escapeHtml(majorLabel)}
              </span>
              <button type="button" class="btn-delete-faculty size-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition cursor-pointer" data-fac-name="${escapeHtml(facName)}" title="Hapus ${escapeHtml(facultyLabel)}">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>

          <!-- Level 2 Chips List -->
          <div class="flex flex-wrap gap-1.5 min-h-[30px] items-center">
            ${prodis.length === 0 ? `
              <span class="text-[11px] text-slate-400 italic">Belum ada ${escapeHtml(majorLabel.toLowerCase())} di ${escapeHtml(facultyLabel.toLowerCase())} ini</span>
            ` : prodis.map((p, pIdx) => `
              <span class="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-white border border-[#E6E9F2] shadow-2xs text-xs font-semibold text-slate-800 transition">
                <span>${escapeHtml(p)}</span>
                <button type="button" class="btn-delete-prodi size-4 rounded-full text-slate-400 hover:text-white hover:bg-rose-500 flex items-center justify-center transition cursor-pointer" data-fac-name="${escapeHtml(facName)}" data-prodi-idx="${pIdx}" title="Hapus ${escapeHtml(majorLabel)}">
                  <i data-lucide="x" class="w-3 h-3"></i>
                </button>
              </span>
            `).join('')}
          </div>

          <!-- Form Tambah Level 2 -->
          <div class="flex items-center gap-2 pt-2 border-t border-slate-200/70">
            <input type="text" class="input-new-prodi flex-1 h-8 px-2.5 rounded-lg border border-[#E6E9F2] bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary" placeholder="Tambah ${escapeHtml(majorLabel.toLowerCase())} ke ${escapeHtml(facName)}..." data-fac-name="${escapeHtml(facName)}">
            <button type="button" class="btn-add-prodi h-8 px-3 rounded-lg bg-white hover:bg-primary hover:text-white text-slate-700 border border-slate-200 text-[11px] font-bold flex items-center gap-1 transition active:scale-95 shrink-0 cursor-pointer" data-fac-name="${escapeHtml(facName)}">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              <span>Tambah ${escapeHtml(majorLabel)}</span>
            </button>
          </div>
        </div>
      `;
    }).join('');

    refreshIcons(container);
  }

  renderFacultyCards();

  // Preset Jenjang Switcher
  document.querySelectorAll('input[name="education-level"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      const level = radio.value === 'school' ? 'school' : 'university';
      const preset = EDUCATION_PRESETS[level];
      const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.value = v;
      };
      setVal('label-student-id', preset.student_id_label);
      setVal('label-institution', preset.institution_label);
      setVal('label-faculty', preset.faculty_label);
      setVal('label-major', preset.major_label);
      setVal('label-member-type', preset.member_type_label);
      setVal('label-batch', preset.batch_label);
      setVal('label-member', preset.member);
      setVal('label-division', preset.division);
      setVal('label-leadership', preset.leadership);
      setVal('label-event', preset.event);

      syncAcademicSectionUi();
      renderFacultyCards();
      showToast(`Preset istilah "${level === 'school' ? 'SMA / SMK / MA' : 'Perguruan Tinggi'}" diterapkan. Klik Simpan untuk menyimpan perubahan.`, 'info');
    });
  });

  // Template SMA / SMK buttons
  const applyTemplate = (tplKey, label) => {
    if (Object.keys(stateFacultyMajors).length > 0 && !confirm(`Ganti daftar saat ini dengan template ${label}?`)) {
      return;
    }
    stateFacultyMajors = JSON.parse(JSON.stringify(SCHOOL_ACADEMIC_TEMPLATES[tplKey]));
    renderFacultyCards();
    showToast(`Template ${label} diterapkan`, 'success');
  };
  document.getElementById('btn-apply-template-sma')?.addEventListener('click', () => applyTemplate('sma', 'SMA (MIPA / IPS / Bahasa)'));
  document.getElementById('btn-apply-template-smk')?.addEventListener('click', () => applyTemplate('smk', 'SMK (RPL / TKJ / DKV / AKL)'));

  // Add Level 1 handler
  const inputNewFaculty = document.getElementById('input-new-faculty');
  const btnAddFaculty = document.getElementById('btn-add-faculty');

  const handleAddFaculty = () => {
    const { facultyLabel } = getLiveAcadLabels();
    const val = inputNewFaculty?.value.trim();
    if (!val) {
      showToast(`Masukkan nama ${facultyLabel.toLowerCase()}`, 'warning');
      return;
    }
    if (stateFacultyMajors[val]) {
      showToast(`${facultyLabel} tersebut sudah ada dalam daftar`, 'warning');
      return;
    }
    stateFacultyMajors[val] = [];
    inputNewFaculty.value = '';
    renderFacultyCards();
    showToast(`${facultyLabel} "${val}" berhasil ditambahkan`, 'success');
  };

  btnAddFaculty?.addEventListener('click', handleAddFaculty);
  inputNewFaculty?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddFaculty();
    }
  });

  // Delegated events for faculty container (Delete Faculty, Add Prodi, Delete Prodi)
  container?.addEventListener('click', (e) => {
    const { facultyLabel, majorLabel } = getLiveAcadLabels();
    // 1. Delete Level 1
    const btnDelFac = e.target.closest('.btn-delete-faculty');
    if (btnDelFac) {
      const facName = btnDelFac.dataset.facName;
      if (facName && confirm(`Hapus "${facName}" beserta seluruh ${majorLabel.toLowerCase()}nya?`)) {
        delete stateFacultyMajors[facName];
        renderFacultyCards();
        showToast(`${facultyLabel} "${facName}" dihapus`, 'info');
      }
      return;
    }

    // 2. Add Level 2 button
    const btnAddP = e.target.closest('.btn-add-prodi');
    if (btnAddP) {
      const facName = btnAddP.dataset.facName;
      const card = btnAddP.closest('.faculty-card');
      const inputP = card?.querySelector('.input-new-prodi');
      const val = inputP?.value.trim();
      if (!val) {
        showToast(`Masukkan nama ${majorLabel.toLowerCase()}`, 'warning');
        return;
      }
      if (!stateFacultyMajors[facName]) stateFacultyMajors[facName] = [];
      if (stateFacultyMajors[facName].includes(val)) {
        showToast(`${majorLabel} sudah ada di ${facultyLabel.toLowerCase()} ini`, 'warning');
        return;
      }
      stateFacultyMajors[facName].push(val);
      renderFacultyCards();
      showToast(`Prodi "${val}" berhasil ditambahkan ke ${facName}`, 'success');
      return;
    }

    // 3. Delete Prodi button
    const btnDelP = e.target.closest('.btn-delete-prodi');
    if (btnDelP) {
      const facName = btnDelP.dataset.facName;
      const pIdx = parseInt(btnDelP.dataset.prodiIdx, 10);
      if (facName && stateFacultyMajors[facName] && !isNaN(pIdx)) {
        const removed = stateFacultyMajors[facName].splice(pIdx, 1);
        renderFacultyCards();
        showToast(`Prodi "${removed[0]}" dihapus`, 'info');
      }
      return;
    }
  });

  // Enter key inside .input-new-prodi
  container?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.classList.contains('input-new-prodi')) {
      e.preventDefault();
      const facName = e.target.dataset.facName;
      const val = e.target.value.trim();
      if (!val) return;
      if (!stateFacultyMajors[facName]) stateFacultyMajors[facName] = [];
      if (stateFacultyMajors[facName].includes(val)) {
        showToast('Program studi sudah ada di fakultas ini', 'warning');
        return;
      }
      stateFacultyMajors[facName].push(val);
      renderFacultyCards();
      showToast(`Prodi "${val}" berhasil ditambahkan ke ${facName}`, 'success');
    }
  });

  // --- LOGO UPLOAD & REMOVE ---
  const inputLogoFile = document.getElementById('input-logo-file');
  const btnBrowseLogo = document.getElementById('btn-browse-logo');
  const btnRemoveLogo = document.getElementById('btn-remove-logo');
  const previewLogoBox = document.getElementById('preview-logo-box');
  const orgLogoInput = document.getElementById('org-logo');

  btnBrowseLogo?.addEventListener('click', () => {
    inputLogoFile?.click();
  });

  inputLogoFile?.addEventListener('change', async () => {
    const file = inputLogoFile.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      showToast('Ukuran logo maksimal 8MB', 'error');
      inputLogoFile.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', 'logo');
    formData.append('auto_save', '1');

    btnBrowseLogo.disabled = true;
    btnBrowseLogo.innerHTML = '<i data-lucide="loader-2" class="animate-spin"></i> Mengunggah...';

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-upload-branding', {
        method: 'POST',
        body: formData
      });

      if (res.success && res.url) {
        orgLogoInput.value = res.url;
        previewLogoBox.innerHTML = `<img src="${res.url}?t=${Date.now()}" class="w-full h-full object-contain" alt="Logo">`;
        btnRemoveLogo?.classList.remove('hidden');
        showToast('Logo berhasil diunggah & disimpan!', 'success');
        updateFavicon(res.url);
        await store.reloadActiveOrg();
      } else {
        showToast(res.message || 'Gagal mengunggah logo', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Terjadi kesalahan saat unggah logo', 'error');
    } finally {
      btnBrowseLogo.disabled = false;
      btnBrowseLogo.innerHTML = '<i data-lucide="upload-cloud" class="text-sm"></i> <span>Pilih Logo</span>';
      inputLogoFile.value = '';
    }
  });

  btnRemoveLogo?.addEventListener('click', () => {
    orgLogoInput.value = '';
    previewLogoBox.innerHTML = `
      <div class="size-full flex flex-col items-center justify-center text-slate-400">
        <i data-lucide="shield" class="text-3xl"></i>
        <span class="text-[10px] font-bold mt-1">Logo Kosong</span>
      </div>
    `;
    btnRemoveLogo.classList.add('hidden');
    updateFavicon('');
    showToast('Logo dihapus. Klik "Simpan Pengaturan Organisasi" untuk konfirmasi.', 'info');
  });

  // --- BANNER UPLOAD & REMOVE ---
  const inputBannerFile = document.getElementById('input-banner-file');
  const btnBrowseBanner = document.getElementById('btn-browse-banner');
  const btnRemoveBanner = document.getElementById('btn-remove-banner');
  const previewBannerBox = document.getElementById('preview-banner-box');
  const orgBannerInput = document.getElementById('org-banner');

  btnBrowseBanner?.addEventListener('click', () => {
    inputBannerFile?.click();
  });

  inputBannerFile?.addEventListener('change', async () => {
    const file = inputBannerFile.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      showToast('Ukuran banner maksimal 8MB', 'error');
      inputBannerFile.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', 'banner');
    formData.append('auto_save', '1');

    btnBrowseBanner.disabled = true;
    btnBrowseBanner.innerHTML = '<i data-lucide="loader-2" class="animate-spin"></i> Mengunggah...';

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-upload-branding', {
        method: 'POST',
        body: formData
      });

      if (res.success && res.url) {
        orgBannerInput.value = res.url;
        previewBannerBox.innerHTML = `<img src="${res.url}?t=${Date.now()}" class="w-full h-full object-cover" alt="Banner">`;
        btnRemoveBanner?.classList.remove('hidden');
        showToast('Banner sampul (16:9) berhasil diunggah & disimpan!', 'success');
        await store.reloadActiveOrg();
      } else {
        showToast(res.message || 'Gagal mengunggah banner', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Terjadi kesalahan saat unggah banner', 'error');
    } finally {
      btnBrowseBanner.disabled = false;
      btnBrowseBanner.innerHTML = '<i data-lucide="upload-cloud" class="text-sm"></i> <span>Pilih Banner (16:9)</span>';
      inputBannerFile.value = '';
    }
  });

  btnRemoveBanner?.addEventListener('click', () => {
    orgBannerInput.value = '';
    previewBannerBox.innerHTML = `
      <div class="size-full flex flex-col items-center justify-center text-slate-400 gap-1.5 p-4 text-center">
        <i data-lucide="proportions" class="text-3xl"></i>
        <span class="text-[12px] font-semibold">Belum ada banner sampul (16:9)</span>
      </div>
    `;
    btnRemoveBanner.classList.add('hidden');
    showToast('Banner dihapus. Klik "Simpan Pengaturan Organisasi" untuk konfirmasi.', 'info');
  });

  // --- FORM SUBMISSION ---
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i data-lucide="loader-2" class="animate-spin text-lg"></i> Menyimpan...';
    }

    const name = document.getElementById('org-name')?.value.trim();
    const short_name = document.getElementById('org-short-name')?.value.trim();
    const campus = document.getElementById('org-campus')?.value.trim();
    const tagline = document.getElementById('org-tagline')?.value.trim();
    const description = document.getElementById('org-description')?.value.trim();
    const vision = document.getElementById('org-vision')?.value.trim();
    const mission = document.getElementById('org-mission')?.value.trim();
    const email = document.getElementById('org-email')?.value.trim();
    const phone = document.getElementById('org-phone')?.value.trim();
    const address = document.getElementById('org-address')?.value.trim();
    const socialValues = {};
    const extraSocialsPayload = {};
    SOCIAL_TEMPLATES.forEach(tpl => {
      const v = document.getElementById(`org-social-${tpl.key}`)?.value.trim() || '';
      if (tpl.isColumn) {
        socialValues[tpl.key] = v;
      } else if (v) {
        extraSocialsPayload[tpl.key] = v;
      }
    });

    const instagram = socialValues.instagram || '';
    const tiktok = socialValues.tiktok || '';
    const youtube = socialValues.youtube || '';
    const linkedin = socialValues.linkedin || '';
    const facebook = socialValues.facebook || '';
    const website = socialValues.website || '';

    const logo = orgLogoInput?.value.trim() || '';
    const banner = orgBannerInput?.value.trim() || '';

    const faculties = Object.keys(stateFacultyMajors).map(s => s.trim()).filter(Boolean);
    const majors = [...new Set(Object.values(stateFacultyMajors).flat().map(s => s.trim()).filter(Boolean))];
    const faculty_majors = stateFacultyMajors;

    const selectedLevel = document.querySelector('input[name="education-level"]:checked')?.value === 'school' ? 'school' : 'university';
    const preset = EDUCATION_PRESETS[selectedLevel];
    const studentIdLabel = document.getElementById('label-student-id')?.value.trim() || preset.student_id_label;
    const memberTypeLabel = document.getElementById('label-member-type')?.value.trim() || preset.member_type_label;

    const labels = {
      ...(org?.labels || {}),
      education_level: selectedLevel,
      campus,
      tagline,
      faculties,
      majors,
      faculty_majors,
      socials: extraSocialsPayload,
      student_id_label: studentIdLabel,
      student_id_full: selectedLevel === 'school'
        ? `Nomor Induk ${memberTypeLabel} (${studentIdLabel})`
        : `Nomor Induk ${memberTypeLabel} (${studentIdLabel})`,
      institution_label: document.getElementById('label-institution')?.value.trim() || preset.institution_label,
      faculty_label: document.getElementById('label-faculty')?.value.trim() || preset.faculty_label,
      major_label: document.getElementById('label-major')?.value.trim() || preset.major_label,
      member_type_label: memberTypeLabel,
      batch_label: document.getElementById('label-batch')?.value.trim() || preset.batch_label,
      card_photo_label: preset.card_photo_label,
      org_type_label: preset.org_type_label,
      secretariat_label: preset.secretariat_label,
      member: document.getElementById('label-member')?.value.trim() || preset.member,
      division: document.getElementById('label-division')?.value.trim() || preset.division,
      leadership: document.getElementById('label-leadership')?.value.trim() || preset.leadership,
      event: document.getElementById('label-event')?.value.trim() || preset.event
    };

    const features = {
      events: document.getElementById('feat-events')?.checked ?? true,
      structure: document.getElementById('feat-structure')?.checked ?? true,
      gallery: document.getElementById('feat-gallery')?.checked ?? true,
      join: document.getElementById('feat-join')?.checked ?? true,
      finance: document.getElementById('feat-finance')?.checked ?? true,
      market: document.getElementById('feat-market')?.checked ?? true,
      articles: document.getElementById('feat-articles')?.checked ?? true,
      letters: document.getElementById('feat-letters')?.checked ?? true,
      about: true,
      contact: true,
      login: true
    };

    const payload = {
      name,
      short_name,
      logo,
      banner,
      campus,
      tagline,
      description,
      vision,
      mission,
      email,
      phone,
      whatsapp: phone,
      address,
      instagram,
      tiktok,
      youtube,
      linkedin,
      facebook,
      website,
      labels,
      features
    };

    try {
      const res = await adminAuth.fetchApi('api/index.php?action=admin-organization-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.success) {
        showToast('Pengaturan organisasi berhasil disimpan!', 'success');
        // Reload active organization data into store
        await store.reloadActiveOrg();
        updateFavicon(logo);
      } else {
        showToast(res.message || 'Gagal menyimpan pengaturan', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Terjadi kesalahan sistem', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i data-lucide="check-circle-2" class="text-xl"></i> <span>Simpan Pengaturan Organisasi</span>';
      }
    }
  });
}
