/**
 * Ormawa 2.0 - Articles & News Views
 * 1. Articles List View: dilengkapi search bar di bawah header dengan real-time filter.
 * 2. Article Detail View: format situs berita CNN Indonesia mobile (judul, penerbit, waktu terbit,
 *    tombol bagikan: WA, IG, X, Salin Link, foto dengan caption, dan narasi berita profesional).
 */

import { escapeHtml, copyText } from '../core/utils.js';
import { renderEmptyState } from '../components/empty-state.js';
import { applyStagger } from '../core/motion.js';

/* ==========================================================================
   1. DAFTAR ARTIKEL DENGAN SEARCH BAR DI BAWAH HEADER
   ========================================================================== */
export function renderArticlesView(org) {
  const articles = org.articles || [];

  return `
    <div class="flex flex-col w-full min-w-0 pb-6" id="articles-view-root">

      <!-- Bar Pencarian Cepat Tepat di Bawah Header -->
      <div class="sticky top-14 z-30 bg-white/95 backdrop-blur-md px-4 lg:px-7 py-2.5 border-b border-slate-200/80 shadow-2xs">
        <div class="relative w-full lg:max-w-md">
          <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <i data-lucide="search" class="w-4 h-4"></i>
          </div>
          <input type="text"
                 id="article-search-input"
                 placeholder="Cari artikel atau berita..."
                 autocomplete="off"
                 class="w-full h-10 pl-10 pr-9 rounded-xl bg-slate-100/80 border border-slate-200/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-xs sm:text-sm text-slate-800 placeholder-slate-400 transition">
          <button type="button"
                  id="btn-search-clear"
                  class="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 hidden"
                  aria-label="Bersihkan pencarian">
            <i data-lucide="x-circle" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <!-- Container Daftar Artikel -->
      <div class="px-5 lg:px-7 flex flex-col lg:grid lg:grid-cols-2 xl:grid-cols-3 gap-3.5 lg:gap-4 pt-4 lg:pt-6" id="articles-list-container">
        ${renderArticleCards(articles)}
      </div>

    </div>
  `;
}

function renderArticleCards(articles) {
  if (!articles.length) {
    return `
      <div class="lg:col-span-full mt-2">
        ${renderEmptyState({
          icon: 'newspaper',
          title: 'Tidak Ada Artikel',
          description: 'Artikel yang kamu cari tidak ditemukan atau belum dipublikasikan.',
          actionText: 'Kembali ke Beranda',
          actionUrl: '#/',
          actionIcon: 'home'
        })}
      </div>
    `;
  }

  return articles.map(art => `
    <a href="#/artikel/${escapeHtml(art.id)}"
       class="bg-white rounded-[20px] p-4 border border-[#E6E9F2] shadow-xs hover:border-slate-300 active:scale-[0.99] transition-all flex flex-col gap-2.5 group"
       data-article-id="${escapeHtml(art.id)}"
       aria-label="${escapeHtml(art.title)}">
      ${art.cover ? `
        <div class="relative w-full rounded-xl overflow-hidden bg-slate-100">
          <img src="${escapeHtml(art.cover)}" alt="" loading="lazy"
               class="w-full h-auto block group-hover:scale-[1.02] transition-transform duration-300">
          ${Array.isArray(art.images) && art.images.length > 1 ? `
            <span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/55 text-white text-[10px] font-bold backdrop-blur-xs flex items-center gap-1">
              <i data-lucide="images" class="w-3 h-3"></i>${art.images.length}
            </span>
          ` : ''}
        </div>
      ` : ''}
      <div class="flex items-center justify-between text-[12px] font-medium text-slate-500">
        <span class="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-10)] text-primary font-bold text-[12px]">
          ${escapeHtml(art.category || 'Berita')}
        </span>
        <span class="text-slate-400">${escapeHtml(art.date || '')} ${art.readTime ? `• ${escapeHtml(art.readTime)}` : ''}</span>
      </div>

      <h2 class="font-bold text-slate-900 text-[16px] sm:text-[17px] leading-snug group-hover:text-primary transition-colors line-clamp-2">
        ${escapeHtml(art.title)}
      </h2>

      ${art.summary ? `
        <p class="text-[13px] text-slate-600 line-clamp-2 leading-relaxed">
          ${escapeHtml(art.summary)}
        </p>
      ` : ''}

      <div class="flex items-center justify-between text-[12px] text-slate-400 pt-2 border-t border-[#E6E9F2]/70 mt-0.5">
        <span class="font-medium text-slate-500">${escapeHtml(art.publisher || art.author || 'Redaksi')}</span>
        <span class="text-primary font-bold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
          <span>Baca</span>
          <i data-lucide="chevron-right" class="text-xs"></i>
        </span>
      </div>
    </a>
  `).join('');
}

/* ==========================================================================
   GALERI FOTO ARTIKEL — carousel geser (scroll-snap) ala Instagram
   1 postingan bisa berisi banyak foto; navigasi: swipe, panah, dots, keyboard
   ========================================================================== */
function renderArticleGallery(article) {
  const imgs = (Array.isArray(article.images) && article.images.length
    ? article.images
    : (article.cover ? [article.cover] : []))
    .map((s) => String(s || '').trim())
    .filter(Boolean);

  if (!imgs.length) {
    return `
      <div class="w-full aspect-[16/9] rounded-xl overflow-hidden bg-slate-900 flex flex-col items-center justify-center text-slate-500 p-4 relative shadow-xs">
        <i data-lucide="image" class="text-4xl mb-2 text-slate-600"></i>
        <span class="text-xs font-semibold text-slate-400 text-center px-4">${escapeHtml(article.title)}</span>
      </div>`;
  }

  const multi = imgs.length > 1;
  return `
    <div class="relative w-full rounded-xl overflow-hidden bg-slate-900 shadow-xs select-none" id="article-carousel" data-total="${imgs.length}">
      <div id="article-carousel-track" tabindex="0"
           class="flex overflow-x-auto snap-x snap-mandatory ${multi ? 'scroll-smooth' : ''} focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-xl"
           style="scrollbar-width:none;-ms-overflow-style:none;"
           role="region" aria-label="Galeri foto artikel" aria-roledescription="carousel">
        ${imgs.map((src, i) => `
          <div class="w-full shrink-0 snap-center" data-slide="${i}">
            <img src="${escapeHtml(src)}" alt="${escapeHtml(article.title)} — foto ${i + 1} dari ${imgs.length}"
                 ${i === 0 ? '' : 'loading="lazy"'} draggable="false"
                 class="w-full h-auto block">
          </div>`).join('')}
      </div>
      ${multi ? `
        <button type="button" id="article-carousel-prev" aria-label="Foto sebelumnya"
                class="absolute left-2 top-1/2 -translate-y-1/2 size-11 rounded-full bg-black/45 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-xs transition active:scale-95">
          <i data-lucide="chevron-left" class="w-5 h-5"></i>
        </button>
        <button type="button" id="article-carousel-next" aria-label="Foto berikutnya"
                class="absolute right-2 top-1/2 -translate-y-1/2 size-11 rounded-full bg-black/45 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-xs transition active:scale-95">
          <i data-lucide="chevron-right" class="w-5 h-5"></i>
        </button>
        <div id="article-carousel-dots" class="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
          ${imgs.map((_, i) => `
            <button type="button" data-dot="${i}" aria-label="Ke foto ${i + 1}"
                    class="h-2 rounded-full transition-all ${i === 0 ? 'w-5 bg-white' : 'w-2 bg-white/50'}"></button>`).join('')}
        </div>
        <div id="article-carousel-counter" aria-live="polite"
             class="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/55 text-white text-[11px] font-bold backdrop-blur-xs">
          1 / ${imgs.length}
        </div>
      ` : ''}
    </div>`;
}

function initArticleCarousel() {
  const root = document.getElementById('article-carousel');
  const track = document.getElementById('article-carousel-track');
  if (!root || !track) return;
  const total = Number(root.dataset.total || 0);
  if (total <= 1) return;

  const dots = [...root.querySelectorAll('[data-dot]')];
  const counter = document.getElementById('article-carousel-counter');
  let active = 0;

  const setActive = (i) => {
    active = Math.max(0, Math.min(total - 1, i));
    dots.forEach((d, idx) => {
      d.className = `h-2 rounded-full transition-all ${idx === active ? 'w-5 bg-white' : 'w-2 bg-white/50'}`;
    });
    if (counter) counter.textContent = `${active + 1} / ${total}`;
  };

  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
    if (i !== active) setActive(i);
  }, { passive: true });

  const go = (dir) => track.scrollTo({ left: track.clientWidth * (active + dir), behavior: 'smooth' });
  document.getElementById('article-carousel-prev')?.addEventListener('click', () => go(-1));
  document.getElementById('article-carousel-next')?.addEventListener('click', () => go(1));
  dots.forEach((d) => d.addEventListener('click', () => {
    track.scrollTo({ left: track.clientWidth * Number(d.dataset.dot), behavior: 'smooth' });
  }));

  // Keyboard: panah kiri/kanan saat carousel dalam fokus
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  });

  setActive(0);
}

/* ==========================================================================
   2. DETAIL ARTIKEL ALA SITUS BERITA CNN INDONESIA MOBILE
   - Judul berita utama
   - Penerbit / Redaksi
   - Waktu terbit
   - Tombol bagikan: WA, IG, X, Salin Link
   - Foto berita dengan caption
   - Narasi berita lengkap
   ========================================================================== */
export function renderArticleDetailView(org, articleId) {
  const articles = org.articles || [];
  const article = articles.find(a => a.id === articleId) || articles[0];

  if (!article) {
    return `
      <div class="p-6 text-center max-w-sm mx-auto">
        <div class="bg-white rounded-[20px] p-8 border border-[#E6E9F2] shadow-xs flex flex-col items-center gap-3">
          <h2 class="text-[18px] font-bold text-slate-900">Artikel Tidak Ditemukan</h2>
          <p class="text-[13px] text-slate-500">Artikel yang Anda cari mungkin telah dipindahkan atau dihapus.</p>
          <a href="#/artikel" class="mt-2 px-5 py-2.5 rounded-xl bg-primary text-primary-contrast text-[13px] font-bold shadow-xs">
            Kembali ke Daftar Artikel
          </a>
        </div>
      </div>
    `;
  }

  const publisher = article.publisher || org.meta?.shortName || 'Redaksi Ormawa';
  const publishedAt = article.publishedAt || (article.date ? `Selasa, ${article.date} 06:40 WIB` : 'Terbaru');
  const paragraphs = Array.isArray(article.paragraphs) && article.paragraphs.length > 0
    ? article.paragraphs
    : [
        article.summary || article.content || 'Informasi lengkap terkait artikel ini sedang disiapkan oleh tim redaksi.',
        'Pihak organisasi terus berkomitmen menghadirkan transparansi informasi dan publikasi edukatif secara berkala bagi seluruh sivitas akademika.'
      ];

  const shareUrl = window.location.href;
  const shareText = encodeURIComponent(`${article.title} - ${publisher}`);

  return `
    <article class="flex flex-col w-full min-w-0 bg-white pb-6 lg:bg-transparent lg:py-6 lg:px-6" id="article-detail-root">

      <div class="px-5 pt-5 lg:max-w-[780px] lg:mx-auto lg:w-full lg:bg-white lg:rounded-[24px] lg:border lg:border-[#E6E9F2] lg:p-8 lg:shadow-xs flex flex-col gap-3">

        <!-- 1. JUDUL BERITA UTAMA (Headline CNN Style) -->
        <h1 class="text-[22px] sm:text-[24px] font-extrabold text-slate-900 leading-[1.3] tracking-tight">
          ${escapeHtml(article.title)}
        </h1>

        <!-- 2. PENERBIT & WAKTU TERBIT (Khas CNN Indonesia) -->
        <div class="flex flex-col gap-0.5">
          <div class="text-[14px] font-bold text-red-600 uppercase tracking-wide">
            ${escapeHtml(publisher)}
          </div>
          <div class="text-[13px] text-slate-500 font-medium">
            ${escapeHtml(publishedAt)}
          </div>
          ${article.author ? `
            <div class="text-[12px] text-slate-400 mt-0.5">
              Penulis: ${escapeHtml(article.author)}
            </div>
          ` : ''}
        </div>

        <!-- 3. TOMBOL BAGIKAN (WA, IG, X, SALIN LINK) -->
        <div class="py-2.5 border-y border-[#E6E9F2] my-1">
          <div class="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-2">Bagikan Berita:</div>
          <div class="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none no-scrollbar flex-nowrap"
               style="scrollbar-width: none; -ms-overflow-style: none;">
            <!-- WhatsApp -->
            <a href="https://api.whatsapp.com/send?text=${shareText}%20${encodeURIComponent(shareUrl)}"
               target="_blank"
               rel="noopener noreferrer"
               class="shrink-0 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[12px] flex items-center gap-1.5 shadow-2xs active:scale-95 transition"
               aria-label="Bagikan ke WhatsApp">
              <i data-lucide="message-circle" class="text-[13px]"></i>
              <span>WhatsApp</span>
            </a>

            <!-- Instagram -->
            <button type="button"
                    class="btn-share-instagram shrink-0 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600 text-white font-bold text-[12px] flex items-center gap-1.5 shadow-2xs active:scale-95 transition"
                    aria-label="Bagikan ke Instagram Story">
              <i class="bi bi-instagram text-[13px]"></i>
              <span>Instagram</span>
            </button>

            <!-- X (Twitter) -->
            <a href="https://twitter.com/intent/tweet?text=${shareText}&url=${encodeURIComponent(shareUrl)}"
               target="_blank"
               rel="noopener noreferrer"
               class="shrink-0 px-3 py-1.5 rounded-full bg-black text-white font-bold text-[12px] flex items-center gap-1.5 shadow-2xs active:scale-95 transition"
               aria-label="Bagikan ke X (Twitter)">
              <i class="bi bi-twitter-x text-[12px]"></i>
              <span>X</span>
            </a>

            <!-- Salin Link -->
            <button type="button"
                    class="btn-copy-link shrink-0 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-[#E6E9F2] text-slate-700 font-bold text-[12px] flex items-center gap-1.5 shadow-2xs active:scale-95 transition"
                    aria-label="Salin Tautan">
              <i data-lucide="link-2" class="text-[15px]"></i>
              <span class="copy-label">Salin Link</span>
            </button>
          </div>
        </div>

        <!-- 4. GALERI FOTO ARTIKEL (Carousel geser ala Instagram) -->
        <div class="flex flex-col gap-2 my-1">
          ${renderArticleGallery(article)}

          <!-- Keterangan Foto / Caption -->
          <p class="text-[12px] text-slate-500 leading-relaxed italic">
            ${escapeHtml(article.caption || `${article.title}. Ilustrasi (${publisher}/ Dokumen)`)}
          </p>
        </div>

        <!-- 5. NARASI LENGKAP BERITA (Format Berita Jurnalistik) -->
        <div class="prose prose-slate max-w-none text-[16px] leading-[1.8] text-slate-800 font-normal space-y-4 pt-2">
          ${paragraphs.map((p, index) => {
            if (index === 0) {
              // Paragraf pembuka ala berita CNN (lead bold)
              return `
                <p class="text-slate-800 text-[16px] leading-[1.8]">
                  <strong class="font-bold text-slate-900">Jakarta, ${escapeHtml(publisher)} -- </strong>
                  ${escapeHtml(p.replace(/^(Jakarta|Bandung|Surabaya|Malang|Yogyakarta)[^–-]+[–-]+\s*/i, ''))}
                </p>
              `;
            }
            return `<p class="text-slate-800 text-[16px] leading-[1.8]">${escapeHtml(p)}</p>`;
          }).join('')}
        </div>

      </div>

      <!-- Toast Feedback Salin Link -->
      <div id="share-toast"
           class="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900/95 text-white text-[13px] font-semibold shadow-xl opacity-0 pointer-events-none transition-opacity duration-300 flex items-center gap-2">
        <i data-lucide="check-circle-2" class="text-emerald-400"></i>
        <span id="share-toast-msg">Tautan berhasil disalin!</span>
      </div>

    </article>
  `;
}

/* ==========================================================================
   EVENT LISTENERS
   ========================================================================== */
export function attachArticlesListeners(org) {
  const searchInput = document.getElementById('article-search-input');
  const clearBtn = document.getElementById('btn-search-clear');
  const container = document.getElementById('articles-list-container');
  const articles = org.articles || [];

  if (!searchInput || !container) return;

  function doSearch(query) {
    const q = (query || '').toLowerCase().trim();
    if (!q) {
      if (clearBtn) clearBtn.classList.add('hidden');
      container.innerHTML = renderArticleCards(articles);
      return;
    }

    if (clearBtn) clearBtn.classList.remove('hidden');

    const filtered = articles.filter(art => {
      const titleMatch = (art.title || '').toLowerCase().includes(q);
      const categoryMatch = (art.category || '').toLowerCase().includes(q);
      const summaryMatch = (art.summary || '').toLowerCase().includes(q);
      const authorMatch = (art.author || '').toLowerCase().includes(q);
      const contentMatch = Array.isArray(art.paragraphs)
        ? art.paragraphs.some(p => p.toLowerCase().includes(q))
        : (art.content || '').toLowerCase().includes(q);

      return titleMatch || categoryMatch || summaryMatch || authorMatch || contentMatch;
    });

    container.innerHTML = renderArticleCards(filtered);
  }

  searchInput.addEventListener('input', (e) => {
    doSearch(e.target.value);
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      doSearch('');
      searchInput.focus();
    });
  }
}

export function attachArticleDetailListeners() {
  initArticleCarousel();

  function showToast(msg = 'Tautan berhasil disalin!') {
    const toast = document.getElementById('share-toast');
    const toastMsg = document.getElementById('share-toast-msg');
    if (!toast) return;
    if (toastMsg) toastMsg.textContent = msg;
    toast.classList.remove('opacity-0', 'pointer-events-none');
    setTimeout(() => {
      toast.classList.add('opacity-0', 'pointer-events-none');
    }, 2500);
  }

  // Copy link handler
  const copyBtns = document.querySelectorAll('.btn-copy-link');
  copyBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      const ok = await copyText(window.location.href);
      showToast(ok ? 'Tautan berhasil disalin!' : 'Gagal menyalin tautan.', ok ? 'success' : 'error');
    });
  });

  // Instagram share handler (Copy link with advice for IG Story)
  const igBtns = document.querySelectorAll('.btn-share-instagram');
  igBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      const ok = await copyText(window.location.href);
      showToast(ok ? 'Link disalin! Tempel di Story Instagram kamu.' : 'Gagal menyalin tautan.', ok ? 'success' : 'error');
    });
  });
}
