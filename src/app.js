/**
 * Ormawa 2.0 - Main Application Controller (Tailwind CSS Stack)
 */
import { router } from './core/router.js';
import { store } from './core/data-store.js';
import { applyOrgTheme } from './core/theme-engine.js';
import { initGlobalButtonEffects } from './core/button-effects.js';
import { animatePageEnter, initScrollReveal, bindSharedTargets, notifyRouteRenderedForTransition } from './core/motion.js';
import { stopAllMediaStreams } from './core/face-engine.js';
import { attachPhoneInputSanitizer, attachRibuanInputs, waPhoneNumber } from './core/utils.js';

// Components
import { renderTopBar } from './components/top-bar.js';
import { renderBottomNav, openMoreSheet, attachBottomNavScrub } from './components/bottom-nav.js';
import { openPublicSidebar, renderPublicDesktopSidebar, getPublicMenuItems } from './components/public-sidebar.js';
import { attachHoldMenu } from './components/hold-menu.js';
import { bottomSheet } from './components/bottom-sheet.js';

// Views
import { renderErrorView } from './views/error-view.js';
import { renderHomeView, attachHomeListeners } from './views/home-view.js';
import { renderArticlesView, renderArticleDetailView, attachArticlesListeners, attachArticleDetailListeners } from './views/articles-view.js';
import {
  renderMarketView,
  attachMarketListeners,
  renderProductDetailView,
  attachProductDetailListeners,
  renderCartView,
  attachCartListeners,
  renderCheckoutView,
  attachCheckoutListeners,
  renderPaymentView,
  attachPaymentListeners,
  renderTransactionResultView,
  attachTransactionResultListeners
} from './views/market-view.js';
import { renderEventsView, attachEventsListeners, renderEventDetailView, attachEventDetailListeners, renderEventRegistrationView, attachEventRegistrationListeners, renderEventPaymentView, attachEventPaymentListeners, renderEventTicketView, attachEventTicketListeners } from './views/events-view.js';
import { renderLoginView, attachLoginListeners } from './views/login-view.js';
import { renderStructureView, attachStructureListeners } from './views/structure-view.js';
import { renderGalleryView, attachGalleryListeners, renderAlbumDetailView, attachAlbumDetailListeners } from './views/gallery-view.js';
import { renderProfileView, attachProfileListeners } from './views/profile-view.js';
import { renderPublicKasView, attachPublicKasListeners } from './views/kas-public-view.js';
import { renderOrderStatusView, attachOrderStatusListeners } from './views/order-status-view.js';
import { renderJoinView, attachJoinListeners } from './views/join-view.js';

// Member Views
import { auth } from './core/auth-store.js';
import { renderMemberHubView, attachMemberHubListeners } from './views/member/member-hub-view.js';
import { renderMemberCardView, attachMemberCardListeners } from './views/member/member-card-view.js';
import { renderMemberAbsenView, attachMemberAbsenListeners } from './views/member/member-absen-view.js?v=2.0.2';
import { renderMemberKasView, attachMemberKasListeners } from './views/member/member-kas-view.js';
import { renderMemberDataDiriView, attachMemberDataDiriListeners } from './views/member/member-datadiri-view.js';
import { renderMemberRekamJejakView, attachMemberRekamJejakListeners } from './views/member/member-rekamjejak-view.js';
import { renderMemberSettingsView, attachMemberSettingsListeners } from './views/member/member-settings-view.js';
import { renderNotificationView, attachNotificationListeners } from './views/notification-view.js';
import { renderNotificationDetailView, attachNotificationDetailListeners } from './views/notification-detail-view.js';
import { showToast } from './components/toast.js';
import { escapeHtml } from './core/utils.js';
import { refreshIcons, initIconObserver } from './core/icons.js';

// Admin Imports
import { adminAuth } from './core/admin-auth-store.js';
import { renderAdminHeader, renderAdminBottomNav, attachAdminShellListeners, renderAdminDesktopSidebar, attachAdminDesktopSidebarListeners, attachAdminBottomNavShortcuts } from './components/admin-shell.js';
import { openAnnouncementsSheet } from './components/announcements-sheet.js';
import { renderAdminDashboardView, attachAdminDashboardListeners } from './views/admin/admin-dashboard-view.js';
import { renderAdminSuratView, attachAdminSuratListeners } from './views/admin/admin-surat-view.js';
import { renderAdminSuratFormView, attachAdminSuratFormListeners } from './views/admin/admin-surat-form-view.js';
import { renderAdminStrukturView, attachAdminStrukturListeners } from './views/admin/admin-struktur-view.js';
import { renderAdminProdukView, attachAdminProdukListeners } from './views/admin/admin-produk-view.js';
import { renderAdminProdukFormView, attachAdminProdukFormListeners } from './views/admin/admin-produk-form-view.js';
import { renderAdminPesananView, attachAdminPesananListeners } from './views/admin/admin-pesanan-view.js';
import { renderAdminAnggotaView, attachAdminAnggotaListeners } from './views/admin/admin-anggota-view.js';
import { renderAdminAnggotaFormView, attachAdminAnggotaFormListeners } from './views/admin/admin-anggota-form-view.js';
import { renderAdminKegiatanView, attachAdminKegiatanListeners } from './views/admin/admin-kegiatan-view.js';
import { renderAdminEventRegistrationsView, attachAdminEventRegistrationsListeners } from './views/admin/admin-event-registrations-view.js';
import { renderAdminKegiatanFormView, attachAdminKegiatanFormListeners } from './views/admin/admin-kegiatan-form-view.js';
import { renderAdminPresensiView, attachAdminPresensiListeners } from './views/admin/admin-presensi-view.js';
import { renderAdminKepanitiaanView, attachAdminKepanitiaanListeners } from './views/admin/admin-kepanitiaan-view.js';
import { renderAdminKasView, attachAdminKasListeners } from './views/admin/admin-kas-view.js';
import { renderAdminTagihanView, attachAdminTagihanListeners } from './views/admin/admin-tagihan-view.js';
import { renderAdminKasFormView, attachAdminKasFormListeners } from './views/admin/admin-kas-form-view.js';
import { renderAdminTagihanFormView, attachAdminTagihanFormListeners } from './views/admin/admin-tagihan-form-view.js';
import { renderAdminTagihanOtomatisView, attachAdminTagihanOtomatisListeners } from './views/admin/admin-tagihan-otomatis-view.js';
import { renderAdminKasPengaturanView, attachAdminKasPengaturanListeners } from './views/admin/admin-kas-pengaturan-view.js';
import { renderAdminPengumumanView, attachAdminPengumumanListeners } from './views/admin/admin-pengumuman-view.js';
import { renderAdminPengumumanFormView, attachAdminPengumumanFormListeners } from './views/admin/admin-pengumuman-form-view.js';
import { renderAdminArtikelView, attachAdminArtikelListeners } from './views/admin/admin-artikel-view.js';
import { renderAdminArtikelFormView, attachAdminArtikelFormListeners } from './views/admin/admin-artikel-form-view.js';
import { renderAdminGaleriView, attachAdminGaleriListeners } from './views/admin/admin-galeri-view.js';
import { renderAdminGaleriAlbumFormView, attachAdminGaleriAlbumFormListeners } from './views/admin/admin-galeri-album-form-view.js';
import { renderAdminOrganisasiView, attachAdminOrganisasiListeners } from './views/admin/admin-organisasi-view.js';
import { renderAdminTemaView, attachAdminTemaListeners } from './views/admin/admin-tema-view.js';
import { renderAdminUsersView, attachAdminUsersListeners } from './views/admin/admin-users-view.js';
import { renderAdminUserFormView, attachAdminUserFormListeners } from './views/admin/admin-user-form-view.js';
import { renderAdminFormBuilderView, attachAdminFormBuilderListeners } from './views/admin/admin-form-builder-view.js';
import { renderAdminPanduanView, attachAdminPanduanListeners } from './views/admin/admin-panduan-view.js';

class App {
  constructor() {
    this.shell = document.getElementById('app-shell');
    this.desktopSidebarContainer = document.getElementById('desktop-sidebar-container');
    this.topBarContainer = document.getElementById('top-bar-container');
    this.contentContainer = document.getElementById('content-container');
    this.bottomNavContainer = document.getElementById('bottom-nav-container');

    this.activeOrg = null;
    this.init();
  }

  async init() {
    try {
      // 0. Inisialisasi pengamat otomatis ikon Lucide & efek tombol global
      initIconObserver();
      initGlobalButtonEffects();

      // 1. Muat SATU profil organisasi aktif
      this.activeOrg = await store.loadActiveOrg();

      // 2. Terapkan branding & tema (CSS variables, kontras, browser theme-color, title)
      applyOrgTheme(this.activeOrg.branding, this.activeOrg.meta);

      // 3. Daftarkan router listener
      router.onRouteChange((route) => this.renderRoute(route));

      // 4. Register Service Worker dasar untuk PWA
      if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
        const registerSW = () => {
          navigator.serviceWorker.register('sw.js').catch(err => {
            console.log('SW registration note:', err);
          });
        };
        if (document.readyState === 'complete') {
          registerSW();
        } else {
          window.addEventListener('load', registerSW);
        }
      }
    } catch (err) {
      console.error('Fatal initialization error:', err);
      this.renderFatalError(err);
      // Force render error even if containers not ready
      setTimeout(() => {
        if (!this.topBarContainer) this.topBarContainer = document.getElementById('top-bar-container');
        if (!this.bottomNavContainer) this.bottomNavContainer = document.getElementById('bottom-nav-container');
        if (!this.contentContainer) this.contentContainer = document.getElementById('content-container');
        this.renderFatalError(err);
      }, 100);
    }
  }

  renderRoute(route) {
    if (!this.activeOrg) return;

    // Tutup bottom sheet jika masih terbuka & hentikan kamera aktif
    bottomSheet.close();
    stopAllMediaStreams();

    // Lightbox foto menempel di <body> di luar container view — pastikan
    // tidak tertinggal saat pindah route (overlay opaque z-70 akan
    // menelan semua klik header/footer/tombol di halaman berikutnya).
    document.getElementById('fullscreen-lightbox')?.remove();
    document.getElementById('album-photo-lightbox')?.remove();

    const org = this.activeOrg;

    // ===== GUARD AKSES (dijalankan sebelum merender apa pun) =====
    // replace() dipakai agar tombol Kembali tidak terjebak memutar ke halaman yang baru dialihkan.
    // Catatan: ini hanya pengaman tampilan. Perlindungan data yang sesungguhnya WAJIB di server/API.
    if (route.view.startsWith('member-') && !auth.isAuthenticated()) {
      auth.setRedirectUrl(window.location.hash || '#/anggota');
      router.replace('/masuk');
      return;
    }
    if (route.view === 'login') {
      if (adminAuth.isAdmin()) {
        router.replace('/admin');
        return;
      }
      if (auth.isAuthenticated()) {
        router.replace('/anggota');
        return;
      }
    }
    if (route.view.startsWith('admin-')) {
      const adminUser = adminAuth.getAdmin();
      if (!adminAuth.isAdmin() || !adminUser) {
        router.replace('/masuk/admin');
        return;
      }
      // Admin dengan sandi awal WAJIB menggantinya sebelum mengakses panel apa pun
      if (adminUser.mustChangePassword) {
        router.replace('/masuk/admin');
        return;
      }

      // RBAC Guard: Periksa apakah admin memiliki hak akses ke fitur yang dituju
      const requiredFeature = {
        'admin-surat': 'surat',
        'admin-surat-form': 'surat',
        'admin-kas': 'kas',
        'admin-kas-tagihan': 'kas',
        'admin-kas-riwayat': 'kas',
        'admin-kas-form': 'kas',
        'admin-tagihan-form': 'kas',
        'admin-tagihan-otomatis': 'kas',
        'admin-kas-pengaturan': 'kas',
        'admin-kegiatan': 'kegiatan',
        'admin-kegiatan-pendaftaran': 'kegiatan',
        'admin-kegiatan-form': 'kegiatan',
        'admin-presensi': 'kegiatan',
        'admin-kepanitiaan': 'kegiatan',
        'admin-struktur': 'struktur',
        'admin-anggota': 'anggota',
        'admin-anggota-form': 'anggota',
        'admin-form-builder': 'anggota',
        'admin-verifikasi-profil': 'verifikasi_profil',
        'admin-produk': 'produk',
        'admin-produk-form': 'produk',
        'admin-pesanan': 'produk',
        'admin-pengumuman': 'pengumuman',
        'admin-pengumuman-form': 'pengumuman',
        'admin-artikel': 'artikel',
        'admin-artikel-form': 'artikel',
        'admin-galeri': 'galeri',
        'admin-galeri-form': 'galeri',
        'admin-users': 'admin_users',
        'admin-user-form': 'admin_users',
        'admin-organisasi': 'admin_users',
        'admin-tema': 'admin_users'
      }[route.view];

      if (requiredFeature) {
        const allowed = Array.isArray(adminUser.permissions) && (
          adminUser.permissions.includes(requiredFeature) ||
          (requiredFeature === 'verifikasi_profil' && adminUser.permissions.includes('anggota'))
        );
        if (!allowed) {
          showToast('Akses ditolak: Anda tidak memiliki izin untuk mengakses halaman ini.', 'error');
          router.replace('/admin');
          return;
        }
      }
    }

    // Bersihkan scroll lock & z-index drawer jika pindah route
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    if (this.topBarContainer) {
      this.topBarContainer.classList.remove('z-[90]', 'z-40');
      this.topBarContainer.classList.add('z-[45]');
    }
    if (this.bottomNavContainer) {
      this.bottomNavContainer.classList.remove('pointer-events-none');
    }

    // Render Desktop Persistent Sidebar (>= 1024px) & Top Bar
    if (!this.desktopSidebarContainer) {
      this.desktopSidebarContainer = document.getElementById('desktop-sidebar-container');
    }
    if (this.desktopSidebarContainer) {
      if (route.view === 'login') {
        this.desktopSidebarContainer.classList.remove('lg:flex');
        this.desktopSidebarContainer.classList.add('lg:hidden');
        this.desktopSidebarContainer.innerHTML = '';
        this.shell?.setAttribute('data-pc-auth', 'true');
      } else {
        const prevScrollEl = this.desktopSidebarContainer.querySelector('[data-sidebar-scroll]');
        const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
        const wasAdminSidebar = this.desktopSidebarContainer.dataset.sidebarMode === 'admin';
        const isAdminRoute = route.view.startsWith('admin-');

        this.shell?.removeAttribute('data-pc-auth');
        this.desktopSidebarContainer.classList.remove('lg:hidden');
        this.desktopSidebarContainer.classList.add('lg:flex');
        if (isAdminRoute) {
          this.desktopSidebarContainer.dataset.sidebarMode = 'admin';
          this.desktopSidebarContainer.innerHTML = renderAdminDesktopSidebar(org);
          attachAdminDesktopSidebarListeners();
        } else {
          this.desktopSidebarContainer.dataset.sidebarMode = 'public';
          this.desktopSidebarContainer.innerHTML = renderPublicDesktopSidebar(org);
        }

        const nextScrollEl = this.desktopSidebarContainer.querySelector('[data-sidebar-scroll]');
        if (nextScrollEl) {
          if (wasAdminSidebar === isAdminRoute && prevScrollTop > 0) {
            nextScrollEl.scrollTop = prevScrollTop;
          } else {
            const activeItem = nextScrollEl.querySelector('a[style*="var(--color-footer-active)"]');
            activeItem?.scrollIntoView({ block: 'nearest' });
          }
        }
      }
    }

    // Render Top Bar Khusus Admin vs Publik/Anggota
    if (route.view.startsWith('admin-')) {
      this.topBarContainer.innerHTML = renderAdminHeader(route.view, org);
      attachAdminShellListeners();
    } else {
      // Render Top Bar Publik & Anggota
      this.topBarContainer.innerHTML = renderTopBar({ org, view: route.view, param: route.param });

      // Pemicu Sidebar Publik (grup Icon Menu + Logo + Nama Organisasi)
      const sidebarToggleBtn = document.getElementById('btn-public-sidebar-toggle');
      if (sidebarToggleBtn) {
        sidebarToggleBtn.addEventListener('click', () => openPublicSidebar(org));
        attachHoldMenu(sidebarToggleBtn, () => getPublicMenuItems(org));
      }

      // Lonceng: anggota -> Notifikasi anggota; admin -> Notifikasi admin; pengunjung -> arahkan ke login
      const bellBtn = document.getElementById('btn-topbar-bell');
      if (bellBtn) {
        bellBtn.addEventListener('click', (e) => {
          e.preventDefault();
          if (auth.isAuthenticated()) {
            router.navigate('/notifikasi');
          } else if (adminAuth.isAdmin()) {
            router.navigate('/admin/notifikasi');
          } else {
            router.navigate('/login');
          }
        });

        // Cek notifikasi belum dibaca dari database (hanya jika anggota sudah login)
        if (auth.isAuthenticated()) {
          auth.fetchApi('api/index.php?action=notifications-unread-count')
            .then(d => {
              const existingDot = bellBtn.querySelector('[data-bell-dot]');
              if (d?.unread_count > 0) {
                if (!existingDot) {
                  const dot = document.createElement('span');
                  dot.setAttribute('data-bell-dot', '');
                  dot.className = 'absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white';
                  bellBtn.appendChild(dot);
                }
              } else if (existingDot) {
                existingDot.remove();
              }
            })
            .catch(() => {});
        }
      }
    }

    // Tombol kembali: kembali ke halaman SEBELUMNYA bila pengguna datang dari dalam aplikasi
    // (mis. Beranda -> Detail Kegiatan -> Kembali = Beranda). Jika tidak (tautan langsung/refresh),
    // gunakan halaman induk. Halaman hasil transaksi selalu kembali ke induk agar tidak mengulang pembayaran.
    const backBtn = document.getElementById('btn-topbar-back');
    if (backBtn) {
      let lastBackAt = 0;
      backBtn.addEventListener('click', () => {
        // Abaikan ketukan beruntun selama transisi agar tidak melompati halaman
        const now = Date.now();
        if (now - lastBackAt < 350) return;
        lastBackAt = now;

        const forceParent = route.view === 'market-result';
        if (!forceParent && router.canGoBack()) {
          window.history.back();
          return;
        }
        // Tidak ada riwayat dalam aplikasi: arahkan ke halaman induk.
        // Lewati bila hash sudah sama — mengeset hash identik tidak
        // memicu hashchange sehingga tombol akan tampak "mati".
        const target = this.getParentPath(route);
        const targetHash = target.startsWith('#') ? target : `#${target}`;
        if (targetHash !== (window.location.hash || '#/')) {
          router.navigate(targetHash);
        }
      });
    }

    // Render View Berdasarkan Rute
    if (route.view === 'home') {
      this.contentContainer.innerHTML = renderHomeView(org);
      attachHomeListeners(org);
    } else if (route.view === 'articles') {
      this.contentContainer.innerHTML = renderArticlesView(org);
      attachArticlesListeners(org);
    } else if (route.view === 'article-detail') {
      this.contentContainer.innerHTML = renderArticleDetailView(org, route.param);
      attachArticleDetailListeners();
    } else if (route.view === 'market') {
      this.contentContainer.innerHTML = renderMarketView(org);
      attachMarketListeners(org);
    } else if (route.view === 'product-detail') {
      this.contentContainer.innerHTML = renderProductDetailView(org, route.param);
      attachProductDetailListeners(org, route.param);
    } else if (route.view === 'market-cart') {
      this.contentContainer.innerHTML = renderCartView(org);
      attachCartListeners(org);
    } else if (route.view === 'market-checkout') {
      this.contentContainer.innerHTML = renderCheckoutView(org, route.param);
      attachCheckoutListeners(org, route.param);
    } else if (route.view === 'market-payment') {
      this.contentContainer.innerHTML = renderPaymentView(org, route.param);
      attachPaymentListeners(org, route.param);
    } else if (route.view === 'market-result') {
      this.contentContainer.innerHTML = renderTransactionResultView(org, route.action, route.param);
      attachTransactionResultListeners(org, route.param);
    } else if (route.view === 'events') {
      this.contentContainer.innerHTML = renderEventsView(org);
      attachEventsListeners(org);
    } else if (route.view === 'event-detail') {
      this.contentContainer.innerHTML = renderEventDetailView(org, route.param);
      attachEventDetailListeners(org);
    } else if (route.view === 'event-registration') {
      this.contentContainer.innerHTML = renderEventRegistrationView(org, route.param);
      attachEventRegistrationListeners(org, route.param);
    } else if (route.view === 'event-payment') {
      this.contentContainer.innerHTML = renderEventPaymentView(org, route.param);
      attachEventPaymentListeners(org, route.param);
    } else if (route.view === 'event-ticket') {
      this.contentContainer.innerHTML = renderEventTicketView(org, route.param);
      attachEventTicketListeners(org, route.param);
    } else if (route.view === 'login') {
      this.contentContainer.innerHTML = renderLoginView(org, route.param);
      attachLoginListeners(route.param);
    } else if (route.view === 'structure') {
      this.contentContainer.innerHTML = renderStructureView(org);
      attachStructureListeners(org);
    } else if (route.view === 'gallery') {
      this.contentContainer.innerHTML = renderGalleryView(org);
      attachGalleryListeners(org);
    } else if (route.view === 'album-detail') {
      this.contentContainer.innerHTML = renderAlbumDetailView(org, route.param);
      attachAlbumDetailListeners(org);
    } else if (route.view === 'about') {
      this.contentContainer.innerHTML = renderProfileView(org);
      attachProfileListeners(org);
    } else if (route.view === 'public-kas') {
      this.contentContainer.innerHTML = renderPublicKasView(org);
      attachPublicKasListeners();
    } else if (route.view === 'order-status') {
      this.contentContainer.innerHTML = renderOrderStatusView(org);
      attachOrderStatusListeners();
    } else if (route.view === 'member-hub') {
      this.contentContainer.innerHTML = renderMemberHubView(org);
      attachMemberHubListeners(org);
    } else if (route.view === 'member-card') {
      this.contentContainer.innerHTML = renderMemberCardView(org);
      attachMemberCardListeners(org);
    } else if (route.view === 'member-absen') {
      this.contentContainer.innerHTML = renderMemberAbsenView(org);
      attachMemberAbsenListeners(org);
    } else if (route.view === 'member-kas' || route.view === 'member-kas-detail') {
      this.contentContainer.innerHTML = renderMemberKasView(org, route.param);
      attachMemberKasListeners(org);
    } else if (route.view === 'member-panitia') {
      this.contentContainer.innerHTML = renderMemberRekamJejakView(org);
      attachMemberRekamJejakListeners(org);
    } else if (route.view === 'member-datadiri') {
      this.contentContainer.innerHTML = renderMemberDataDiriView(org);
      attachMemberDataDiriListeners(org);
    } else if (route.view === 'member-rekamjejak') {
      this.contentContainer.innerHTML = renderMemberRekamJejakView(org);
      attachMemberRekamJejakListeners(org);
    } else if (route.view === 'member-settings') {
      this.contentContainer.innerHTML = renderMemberSettingsView(org);
      attachMemberSettingsListeners(org);
    } else if (route.view === 'notification') {
      this.contentContainer.innerHTML = renderNotificationView(org, { scope: 'member' });
      attachNotificationListeners({ scope: 'member' });
    } else if (route.view === 'notification-detail') {
      this.contentContainer.innerHTML = renderNotificationDetailView(org, route.param, { scope: 'member' });
      attachNotificationDetailListeners(org, route.param, { scope: 'member' });
    } else if (route.view === 'admin-notifikasi') {
      this.contentContainer.innerHTML = renderNotificationView(org, { scope: 'admin' });
      attachNotificationListeners({ scope: 'admin' });
    } else if (route.view === 'admin-notifikasi-detail') {
      this.contentContainer.innerHTML = renderNotificationDetailView(org, route.param, { scope: 'admin' });
      attachNotificationDetailListeners(org, route.param, { scope: 'admin' });
    } else if (route.view === 'admin-dashboard') {
      this.contentContainer.innerHTML = renderAdminDashboardView(org);
      attachAdminDashboardListeners();
    } else if (route.view === 'admin-surat') {
      this.contentContainer.innerHTML = renderAdminSuratView(org);
      attachAdminSuratListeners(org);
    } else if (route.view === 'admin-surat-form') {
      this.contentContainer.innerHTML = renderAdminSuratFormView(org);
      attachAdminSuratFormListeners();
    } else if (route.view === 'admin-struktur') {
      this.contentContainer.innerHTML = renderAdminStrukturView(org);
      attachAdminStrukturListeners(org);
    } else if (route.view === 'admin-produk') {
      this.contentContainer.innerHTML = renderAdminProdukView(org);
      attachAdminProdukListeners(org);
    } else if (route.view === 'admin-produk-form') {
      this.contentContainer.innerHTML = renderAdminProdukFormView(org, { id: route.param });
      attachAdminProdukFormListeners();
    } else if (route.view === 'admin-pesanan') {
      this.contentContainer.innerHTML = renderAdminPesananView(org);
      attachAdminPesananListeners(org);
    } else if (route.view === 'admin-anggota') {
      this.contentContainer.innerHTML = renderAdminAnggotaView();
      attachAdminAnggotaListeners();
    } else if (route.view === 'admin-anggota-form') {
      this.contentContainer.innerHTML = renderAdminAnggotaFormView(org, { id: route.param });
      attachAdminAnggotaFormListeners(org);
    } else if (route.view === 'admin-kegiatan') {
      this.contentContainer.innerHTML = renderAdminKegiatanView(org);
      attachAdminKegiatanListeners(org);
    } else if (route.view === 'admin-kegiatan-pendaftaran') {
      this.contentContainer.innerHTML = renderAdminEventRegistrationsView(org, { eventId: route.param });
      attachAdminEventRegistrationsListeners();
    } else if (route.view === 'admin-kegiatan-form') {
      this.contentContainer.innerHTML = renderAdminKegiatanFormView(org, { id: route.param });
      attachAdminKegiatanFormListeners();
    } else if (route.view === 'admin-presensi') {
      this.contentContainer.innerHTML = renderAdminPresensiView(org, { id: route.param });
      attachAdminPresensiListeners();
    } else if (route.view === 'admin-kepanitiaan') {
      this.contentContainer.innerHTML = renderAdminKepanitiaanView(org, { id: route.param });
      attachAdminKepanitiaanListeners(org);
    } else if (route.view === 'admin-kas') {
      this.contentContainer.innerHTML = renderAdminKasView(org);
      attachAdminKasListeners(org);
    } else if (route.view === 'admin-kas-tagihan') {
      this.contentContainer.innerHTML = renderAdminTagihanView(org);
      attachAdminTagihanListeners(org);
    } else if (route.view === 'admin-kas-riwayat') {
      this.contentContainer.innerHTML = renderAdminKasView(org);
      attachAdminKasListeners(org);
    } else if (route.view === 'admin-kas-form') {
      this.contentContainer.innerHTML = renderAdminKasFormView(org, { type: route.param });
      attachAdminKasFormListeners();
    } else if (route.view === 'admin-tagihan-form') {
      this.contentContainer.innerHTML = renderAdminTagihanFormView(org);
      attachAdminTagihanFormListeners();
    } else if (route.view === 'admin-tagihan-otomatis') {
      this.contentContainer.innerHTML = renderAdminTagihanOtomatisView(org);
      attachAdminTagihanOtomatisListeners();
    } else if (route.view === 'admin-kas-pengaturan') {
      this.contentContainer.innerHTML = renderAdminKasPengaturanView(org);
      attachAdminKasPengaturanListeners();
    } else if (route.view === 'admin-pengumuman') {
      this.contentContainer.innerHTML = renderAdminPengumumanView();
      attachAdminPengumumanListeners();
    } else if (route.view === 'admin-pengumuman-form') {
      this.contentContainer.innerHTML = renderAdminPengumumanFormView(org, { id: route.param });
      attachAdminPengumumanFormListeners();
    } else if (route.view === 'admin-artikel') {
      this.contentContainer.innerHTML = renderAdminArtikelView(org);
      attachAdminArtikelListeners(org);
    } else if (route.view === 'admin-artikel-form') {
      this.contentContainer.innerHTML = renderAdminArtikelFormView(org, { id: route.param });
      attachAdminArtikelFormListeners();
    } else if (route.view === 'admin-galeri') {
      this.contentContainer.innerHTML = renderAdminGaleriView(org);
      attachAdminGaleriListeners(org);
    } else if (route.view === 'admin-galeri-form') {
      this.contentContainer.innerHTML = renderAdminGaleriAlbumFormView(org);
      attachAdminGaleriAlbumFormListeners();
    } else if (route.view === 'admin-verifikasi-profil') {
      this.contentContainer.innerHTML = renderAdminAnggotaView();
      attachAdminAnggotaListeners();
    } else if (route.view === 'admin-users') {
      this.contentContainer.innerHTML = renderAdminUsersView();
      attachAdminUsersListeners();
    } else if (route.view === 'admin-user-form') {
      this.contentContainer.innerHTML = renderAdminUserFormView(org, { id: route.param });
      attachAdminUserFormListeners();
    } else if (route.view === 'admin-organisasi') {
      this.contentContainer.innerHTML = renderAdminOrganisasiView(org);
      attachAdminOrganisasiListeners(org);
    } else if (route.view === 'admin-tema') {
      this.contentContainer.innerHTML = renderAdminTemaView(org);
      attachAdminTemaListeners(org);
    } else if (route.view === 'admin-panduan') {
      this.contentContainer.innerHTML = renderAdminPanduanView(org);
      attachAdminPanduanListeners(org);
    } else if (route.view === 'admin-form-builder') {
      this.contentContainer.innerHTML = renderAdminFormBuilderView();
      attachAdminFormBuilderListeners();
    } else if (route.view === 'join') {
      this.contentContainer.innerHTML = renderJoinView(org);
      attachJoinListeners(org);
    } else {
      // Halaman di luar daftar akses resmi diarahkan ke Beranda
      router.replace('/');
      return;
    }

    // Render Bottom Nav (5 Slots)
    if (route.view.startsWith('admin-')) {
      if (['admin-surat-form', 'admin-produk-form', 'admin-artikel-form', 'admin-anggota-form', 'admin-pengumuman-form', 'admin-kegiatan-form', 'admin-presensi', 'admin-kepanitiaan', 'admin-kas-form', 'admin-tagihan-form', 'admin-tagihan-otomatis', 'admin-kas-pengaturan', 'admin-user-form', 'admin-galeri-form', 'admin-panduan', 'admin-form-builder', 'admin-notifikasi', 'admin-notifikasi-detail'].includes(route.view)) {
        this.bottomNavContainer.classList.add('hidden');
        this.bottomNavContainer.innerHTML = '';
        this.contentContainer.classList.add('no-nav');
      } else {
        this.bottomNavContainer.classList.remove('hidden');
        this.bottomNavContainer.innerHTML = renderAdminBottomNav(route.view, org);
        this.contentContainer.classList.remove('no-nav');
        attachBottomNavScrub();
        attachAdminBottomNavShortcuts();
        document.getElementById('btn-admin-bottom-menu')?.addEventListener('click', () => {
          document.getElementById('btn-admin-drawer-toggle')?.click();
        });
      }
    } else {
      const bottomNavHtml = renderBottomNav({
        org,
        currentView: route.view
      });
      if (!bottomNavHtml) {
        this.bottomNavContainer.classList.add('hidden');
        this.bottomNavContainer.innerHTML = '';
        this.contentContainer.classList.add('no-nav');
      } else {
        this.bottomNavContainer.classList.remove('hidden');
        this.bottomNavContainer.innerHTML = bottomNavHtml;
        this.contentContainer.classList.remove('no-nav');
        attachBottomNavScrub();
      }
    }

    // Listener Tombol "Lainnya" di Bottom Nav
    const moreBtn = document.getElementById('btn-bottomnav-more');
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        openPublicSidebar(org);
      });
    }

    // Scroll ke paling atas (atau ke bagian yang dituju, mis. #/kontak)
    window.scrollTo(0, 0);
    if (route.anchor === 'open-sidebar') {
      openPublicSidebar(org);
    } else if (route.anchor) {
      const target = document.getElementById(route.anchor === 'kontak' ? 'kontak-resmi' : route.anchor);
      if (target) target.scrollIntoView();
    }

    // Refresh ikon modern Lucide & input helpers di seluruh DOM
    refreshIcons();
    attachPhoneInputSanitizer(this.contentContainer);
    attachRibuanInputs(this.contentContainer);

    // Unified Motion: Page Enter, Scroll Reveal & Shared Element Target Binding
    bindSharedTargets(this.contentContainer);
    notifyRouteRenderedForTransition();
    animatePageEnter(this.contentContainer);
    initScrollReveal(this.contentContainer);
  }

  getParentPath(route) {
    const p = route.param;
    switch (route.view) {
      case 'market-cart': return '/market';
      case 'market-checkout': return p ? `/market/${p}` : '/market/keranjang';
      case 'market-payment': return p ? `/market/${p}/checkout` : '/market/checkout';
      case 'market-result':
      case 'product-detail': return '/market';
      case 'event-registration': return p ? `/kegiatan/${p}` : '/kegiatan';
      case 'event-payment': return p ? `/kegiatan/${p}/daftar` : '/kegiatan';
      case 'event-ticket': return '/kegiatan';
      case 'event-detail': return '/kegiatan';
      case 'article-detail': return '/artikel';
      case 'album-detail': return '/galeri';
      case 'notification-detail': return '/notifikasi';
      case 'join': return '/';
      case 'member-hub': return '/';
      default:
        return route.view.startsWith('member-') ? '/anggota' : '/';
    }
  }

  /**
   * Halaman #/gabung belum memiliki formulir online. Daripada jalan buntu ("dijadwalkan rilis berikutnya"),
   * arahkan calon anggota ke kanal resmi organisasi.
   */
  renderJoinFallback(org) {
    const c = org.contact || {};
    const wa = waPhoneNumber(c.whatsapp);
    const btn = 'flex items-center justify-center gap-2 w-full min-h-[48px] rounded-2xl font-bold text-[15px] transition active:scale-[.98]';
    this.contentContainer.innerHTML = `
      <div class="px-5 pt-6">
        <div class="bg-white rounded-[20px] p-6 border border-[#E6E9F2] flex flex-col items-center text-center gap-3">
          <div class="w-12 h-12 rounded-[16px] bg-[var(--color-primary-10)] text-primary flex items-center justify-center text-xl"><i data-lucide="user-plus" aria-hidden="true"></i></div>
          <h2 class="text-[20px] font-bold text-slate-900">Pendaftaran Anggota</h2>
          <p class="text-[14px] text-slate-600 leading-relaxed">Formulir pendaftaran online sedang disiapkan. Sementara itu, hubungi pengurus melalui kanal resmi di bawah ini.</p>
          <div class="flex flex-col gap-2.5 w-full mt-2">
            ${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer" class="${btn} bg-primary text-primary-contrast"><i data-lucide="message-circle" aria-hidden="true"></i>Hubungi via WhatsApp</a>` : ''}
            ${c.email ? `<a href="mailto:${escapeHtml(c.email)}" class="${btn} border border-[#E6E9F2] text-slate-800"><i data-lucide="mail" aria-hidden="true"></i>Kirim Email</a>` : ''}
            <a href="#/kontak" class="${btn} border border-[#E6E9F2] text-slate-800"><i data-lucide="map-pin" aria-hidden="true"></i>Lihat Semua Kontak</a>
          </div>
        </div>
      </div>
    `;
  }

  renderComingSoonView(org, route) {
    if (route.view === 'join') {
      this.renderJoinFallback(org);
      return;
    }
    const titles = {
      events: 'Kegiatan Organisasi',
      'event-detail': 'Detail Kegiatan',
      'event-registration': 'Pendaftaran Kegiatan',
      'event-payment': 'Pembayaran Kegiatan',
      'event-ticket': 'E-Ticket & Pembayaran',
      structure: 'Struktur Pengurus',
      gallery: 'Galeri Dokumentasi',
      'album-detail': 'Detail Album Galeri',
      about: 'Tentang Kami',
      contact: 'Kontak & Sekretariat',
      join: 'Pendaftaran Anggota'
    };

    const title = titles[route.view] || 'Halaman';
    this.contentContainer.innerHTML = `
      <div class="p-6 text-center max-w-sm mx-auto">
        <div class="bg-white rounded-[20px] p-8 border border-[#E6E9F2] shadow-xs flex flex-col items-center gap-3">
          <div class="w-12 h-12 rounded-[16px] bg-[var(--color-primary-10)] text-primary flex items-center justify-center font-bold text-xl">
            <i data-lucide="history"></i>
          </div>
          <h2 class="text-[20px] font-bold text-slate-900">${title}</h2>
          <p class="text-[13px] text-slate-500 leading-relaxed font-normal">
            Halaman ini dijadwalkan pada rilis tahap pengerjaan berikutnya.
          </p>
          <a href="#/" class="mt-2 px-5 py-2.5 rounded-xl bg-primary text-primary-contrast text-[13px] font-bold shadow-xs hover:opacity-95 active:scale-95 transition">
            Kembali ke Beranda
          </a>
        </div>
      </div>
    `;
  }

  renderFatalError(err) {
    this.topBarContainer.innerHTML = '';
    this.bottomNavContainer.innerHTML = '';
    this.contentContainer.innerHTML = renderErrorView({
      title: 'Gagal Memuat Profil',
      message: err.message || 'File profil data/org.json tidak dapat dimuat atau format tidak sesuai.'
    });
    this.contentContainer.querySelector('#btn-error-reload')?.addEventListener('click', () => window.location.reload());
  }
}

// Inisialisasi aplikasi saat DOM siap
function startApp() {
  new App();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}
