/**
 * Ormawa 2.0 - Client-side Hash Router
 * Rute Utama:
 * #/ (home), #/artikel, #/artikel/{id}, #/market, #/market/{id}, #/kegiatan, #/kegiatan/{id}, #/masuk (login)
 * Serta halaman pelengkap: #/struktur, #/galeri, #/tentang, #/kontak, #/gabung
 */

export class Router {
  constructor() {
    this.currentRoute = null;
    this.previousRoute = null;
    this.listener = null;

    // Jejak hash yang benar-benar menempati entri history browser.
    // Dipakai canGoBack() agar tombol Kembali tidak pernah memanggil
    // history.back() ketika tidak ada halaman dalam aplikasi sebelumnya.
    this._stack = [];
    this._stackIndex = -1;
    this._replacing = false;

    window.addEventListener('hashchange', () => this.handleRouting());
  }

  /**
   * Parse current hash string into route segments and parameters
   */
  parseLocation() {
    let hash = window.location.hash.slice(1); // remove '#'

    if (!hash || hash === '' || hash === '/') {
      return {
        path: '/',
        view: 'home',
        param: null
      };
    }

    if (!hash.startsWith('/')) {
      hash = '/' + hash;
    }

    const segments = hash.split('/').filter(Boolean);
    const subPage = segments[0] || 'beranda';
    let param = segments[1] || null;
    let action = segments[2] || null;
    const extra = segments[3] || null;

    let view = 'home';
    let anchor = null;
    if (subPage === 'menu' || subPage === 'layanan' || subPage === 'fitur' || subPage === 'lainnya') {
      view = 'home';
      anchor = 'open-sidebar';
    } else if (subPage === 'kas' || subPage === 'transparansi' || subPage === 'transparansi-kas') {
      view = 'public-kas';
    } else if (subPage === 'artikel' || subPage === 'article') {
      view = param ? 'article-detail' : 'articles';
    } else if (subPage === 'market' || subPage === 'toko') {
      if (param === 'keranjang' || param === 'cart') {
        view = 'market-cart';
        param = null;
      } else if (param === 'checkout') {
        view = 'market-checkout';
        param = null;
      } else if (param === 'pembayaran') {
        view = 'market-payment';
        if (action) {
          param = action;
          action = null;
        } else {
          param = null;
        }
      } else if (param === 'sukses' || param === 'gagal') {
        view = 'market-result';
        action = param;
        param = null;
      } else if (param && action === 'checkout') {
        view = 'market-checkout';
      } else if (param && action === 'pembayaran') {
        view = 'market-payment';
      } else if (param && (action === 'sukses' || action === 'gagal')) {
        view = 'market-result';
      } else if (param) {
        view = 'product-detail';
      } else {
        view = 'market';
      }
    } else if (subPage === 'kegiatan') {
      if (param === 'tiket' && action) {
        view = 'event-ticket';
        param = action;
      } else if (param && action === 'daftar') {
        view = 'event-registration';
      } else if (param && action === 'pembayaran') {
        view = 'event-payment';
      } else {
        view = param ? 'event-detail' : 'events';
      }
    } else if (subPage === 'order-status' || subPage === 'lacak-pesanan') {
      view = 'order-status';
    } else if (subPage === 'masuk' || subPage === 'login') {
      view = 'login';
    } else if (subPage === 'notifikasi') {
      view = param ? 'notification-detail' : 'notification';
    } else if (subPage === 'admin') {
      if (param === 'masuk' || param === 'login') {
        // Rute /admin/masuk dialihkan langsung ke halaman login terpadu #/masuk (tab admin)
        return {
          path: '/masuk/admin',
          view: 'login',
          param: 'admin',
          action: null,
          anchor: null
        };
      } else if (param === 'surat') {
        if (action === 'upload' || action === 'tambah' || action === 'baru') {
          view = 'admin-surat-form';
          param = null;
        } else {
          view = 'admin-surat';
        }
      } else if (param === 'struktur') {
        view = 'admin-struktur';
      } else if (param === 'produk') {
        if (action === 'tambah' || action === 'baru') {
          view = 'admin-produk-form';
          param = null;
        } else if (action === 'edit') {
          view = 'admin-produk-form';
          param = extra || null;
        } else {
          view = 'admin-produk';
        }
      } else if (param === 'pesanan') {
        view = 'admin-pesanan';
      } else if (param === 'anggota') {
        if (action === 'tambah' || action === 'baru') {
          view = 'admin-anggota-form';
          param = null;
        } else if (action === 'edit') {
          view = 'admin-anggota-form';
          param = extra || null;
        } else {
          view = 'admin-anggota';
        }
      } else if (param === 'kegiatan') {
        if (action === 'tambah' || action === 'baru') {
          view = 'admin-kegiatan-form';
          param = null;
        } else if (action === 'edit') {
          view = 'admin-kegiatan-form';
          param = extra || null;
        } else if (action === 'kepanitiaan') {
          view = 'admin-kepanitiaan';
          param = extra || null;
        } else if (action === 'presensi' || action === 'absensi') {
          view = 'admin-presensi';
          param = extra || null;
        } else if (action === 'pendaftaran' || action === 'pembayaran') {
          view = 'admin-kegiatan-pendaftaran';
          param = extra || null;
        } else {
          view = 'admin-kegiatan';
        }
      } else if (param === 'pendaftaran' || param === 'pembayaran') {
        view = 'admin-kegiatan-pendaftaran';
        param = action || null;
      } else if (param === 'kepanitiaan') {
        view = 'admin-kepanitiaan';
        param = action || null;
      } else if (param === 'kas' || param === 'keuangan') {
        if (action === 'catat' || action === 'tambah') {
          view = 'admin-kas-form';
          param = extra || null;
        } else if (action === 'tagihan' && (extra === 'buat' || extra === 'tambah' || extra === 'baru')) {
          view = 'admin-tagihan-form';
          param = null;
        } else if (action === 'tagihan' && (extra === 'otomatis' || extra === 'jadwal')) {
          view = 'admin-tagihan-otomatis';
          param = null;
        } else if (action === 'tagihan' || action === 'iuran') {
          view = 'admin-kas-tagihan';
          param = null;
        } else if (action === 'riwayat' || action === 'kwitansi') {
          view = 'admin-kas';
          param = 'riwayat';
        } else if (action === 'pengaturan' || action === 'setting' || action === 'settings') {
          view = 'admin-kas-pengaturan';
          param = null;
        } else {
          view = 'admin-kas';
        }
      } else if (param === 'kas-tagihan') {
        view = 'admin-kas-tagihan';
      } else if (param === 'kas-tagihan-otomatis') {
        view = 'admin-tagihan-otomatis';
      } else if (param === 'kas-riwayat') {
        view = 'admin-kas';
        param = 'riwayat';
      } else if (param === 'kas-pengaturan') {
        view = 'admin-kas-pengaturan';
      } else if (param === 'pengumuman') {
        if (action === 'tambah' || action === 'baru') {
          view = 'admin-pengumuman-form';
          param = null;
        } else if (action === 'edit') {
          view = 'admin-pengumuman-form';
          param = extra || null;
        } else {
          view = 'admin-pengumuman';
        }
      } else if (param === 'artikel') {
        if (action === 'tambah' || action === 'tulis' || action === 'baru') {
          view = 'admin-artikel-form';
          param = null;
        } else if (action === 'edit') {
          view = 'admin-artikel-form';
          param = extra || null;
        } else {
          view = 'admin-artikel';
        }
      } else if (param === 'galeri') {
        if ((action === 'album' && (extra === 'tambah' || extra === 'baru')) || action === 'tambah' || action === 'baru') {
          view = 'admin-galeri-form';
          param = null;
        } else {
          view = 'admin-galeri';
        }
      } else if (param === 'verifikasi-profil' || param === 'verifikasi') {
        view = 'admin-anggota';
        param = 'verifikasi';
      } else if (param === 'users' || param === 'pengguna' || param === 'rbac') {
        if (action === 'tambah' || action === 'baru') {
          view = 'admin-user-form';
          param = null;
        } else if (action === 'edit') {
          view = 'admin-user-form';
          param = extra || null;
        } else {
          view = 'admin-users';
        }
      } else if (param === 'organisasi') {
        view = 'admin-organisasi';
      } else if (param === 'tema') {
        view = 'admin-tema';
      } else if (param === 'form-pendaftaran' || param === 'form-builder' || param === 'pendaftaran') {
        view = 'admin-form-builder';
        param = action || null;
      } else if (param === 'panduan' || param === 'sop') {
        view = 'admin-panduan';
        param = null;
      } else if (param === 'notifikasi') {
        view = action ? 'admin-notifikasi-detail' : 'admin-notifikasi';
        param = action || null;
      } else {
        view = 'admin-dashboard';
      }
    } else if (subPage === 'anggota') {
      if (param === 'kartu') {
        view = 'member-card';
      } else if (param === 'absen') {
        view = 'member-absen';
      } else if (param === 'kas') {
        view = action ? 'member-kas-detail' : 'member-kas';
      } else if (param === 'panitia') {
        view = 'member-rekamjejak';
      } else if (param === 'data-diri') {
        view = 'member-datadiri';
      } else if (param === 'rekam-jejak' || param === 'portofolio') {
        view = 'member-rekamjejak';
      } else if (param === 'pengaturan') {
        view = 'member-settings';
      } else {
        view = 'member-hub';
      }
    } else if (subPage === 'struktur') {
      view = 'structure';
    } else if (subPage === 'galeri') {
      view = param ? 'album-detail' : 'gallery';
    } else if (subPage === 'tentang' || subPage === 'profil') {
      view = 'about';
    } else if (subPage === 'kontak') {
      // Info kontak berada di halaman Profil/Tentang; arahkan ke sana dan gulir ke bagian kontak
      view = 'about';
      anchor = 'kontak';
    } else if (subPage === 'gabung') {
      view = 'join';
    } else if (subPage === 'beranda' || subPage === 'home') {
      view = 'home';
    } else {
      // Rute tidak terdaftar dalam daftar akses resmi -> arahkan ke Beranda
      view = 'home';
      param = null;
      action = null;
      anchor = null;
      if (typeof window !== 'undefined' && window.location.hash && window.location.hash !== '#/' && window.location.hash !== '#') {
        try {
          window.history.replaceState(null, '', '#/');
        } catch (_) {}
      }
      hash = '/';
    }

    return {
      path: hash,
      view,
      param,
      action,
      anchor
    };
  }

  /**
   * Handle hash change event
   */
  handleRouting() {
    const route = this.parseLocation();
    this.previousRoute = this.currentRoute;
    this.currentRoute = route;
    this._recordHistory();
    if (typeof this.listener === 'function') {
      this.listener(route);
    }
  }

  /**
   * Sinkronkan _stack/_stackIndex dengan entri history browser.
   * Setiap navigate() = entri baru (push), replace() = menimpa puncak,
   * hashchange dari history.back()/forward() = menggeser index.
   */
  _recordHistory() {
    const wasReplacing = this._replacing;
    this._replacing = false;

    let hash = window.location.hash || '#/';
    if (hash === '#') hash = '#/';

    const s = this._stack;
    const i = this._stackIndex;

    if (wasReplacing) {
      if (i >= 0) {
        s[i] = hash;
      } else {
        s.push(hash);
        this._stackIndex = 0;
      }
      return;
    }

    if (i >= 0 && s[i] === hash) return;                    // hash tidak berubah
    if (i > 0 && s[i - 1] === hash) {                       // mundur (back)
      this._stackIndex = i - 1;
      return;
    }
    if (i >= 0 && i + 1 < s.length && s[i + 1] === hash) { // maju (forward)
      this._stackIndex = i + 1;
      return;
    }

    // Navigasi baru: buang entri "maju" lalu push
    this._stack = s.slice(0, i + 1);
    this._stack.push(hash);
    this._stackIndex = this._stack.length - 1;
  }

  /**
   * Set callback listener for route changes
   */
  onRouteChange(callback) {
    this.listener = callback;
    this.handleRouting();
  }

  /**
   * Programmatic navigation
   */
  navigate(url) {
    if (!url.startsWith('#')) {
      url = '#' + (url.startsWith('/') ? url : '/' + url);
    }
    window.location.hash = url;
  }

  /**
   * Navigasi TANPA menambah entri riwayat. Dipakai untuk redirect (guard login, setelah masuk)
   * supaya tombol Kembali tidak memutar balik ke halaman yang baru saja dialihkan.
   */
  replace(url) {
    if (!url.startsWith('#')) {
      url = '#' + (url.startsWith('/') ? url : '/' + url);
    }
    // Tandai agar _recordHistory menimpa puncak stack (bukan push),
    // hanya jika hash benar-benar berubah (hashchange pasti terpicu).
    if (url !== (window.location.hash || '#/')) {
      this._replacing = true;
    }
    const base = window.location.pathname + window.location.search;
    window.location.replace(base + url);
  }

  /**
   * True jika ada halaman sebelumnya DI DALAM aplikasi ini
   * (berdasarkan jejak history nyata, bukan sekadar rute terakhir dirender).
   */
  canGoBack() {
    return this._stackIndex > 0;
  }

  /**
   * Build internal route URL
   */
  buildUrl(subPage = '', param = '') {
    if (!subPage || subPage === 'beranda') return '#/';
    let u = `#/${subPage}`;
    if (param) {
      u += `/${param}`;
    }
    return u;
  }
}

export const router = new Router();
