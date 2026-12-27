/**
 * Ormawa 2.0 - Auth Store (Connected to MySQL REST API)
 */

const STORAGE_KEY = 'ormawa_member_session';
const ATTEMPT_KEY = 'ormawa_login_attempts';

class AuthStore {
  constructor() {
    this.currentMember = null;
    this.token = null;
    this.restoreSession();
  }

  /**
   * Restore session from sessionStorage or localStorage with expiry check
   */
  restoreSession() {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.expiresAt && Date.now() > parsed.expiresAt) {
          sessionStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(STORAGE_KEY);
          this.currentMember = null;
          return;
        }
        this.currentMember = parsed.member || null;
      }
    } catch (e) {
      this.currentMember = null;
    }
  }

  /**
   * Check if member is logged in
   */
  isAuthenticated() {
    this.restoreSession();
    return !!(this.currentMember && this.currentMember.id);
  }

  /**
   * Get current logged-in member data
   */
  getMember() {
    this.restoreSession();
    return this.currentMember;
  }

  /**
   * Get current auth token (sesi dikelola via cookie HttpOnly)
   */
  getToken() {
    return '';
  }

  /**
   * Fetch API with member session cookie
   */
  async fetchApi(url, options = {}) {
    const isFormData = options.body instanceof FormData;
    const headers = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {})
    };
    const fetchOptions = { credentials: 'same-origin', ...options, headers };
    const reqMethod = (fetchOptions.method || 'GET').toUpperCase();
    if (reqMethod === 'PUT' || reqMethod === 'DELETE' || reqMethod === 'PATCH') {
      headers['X-HTTP-Method-Override'] = reqMethod;
      fetchOptions.method = 'POST';
    }
    const res = await fetch(url, fetchOptions);
    if (res.status === 401) {
      await this.logout();
      // Reload agar cache organisasi tidak lagi memuat kegiatan internal
      if (!window.location.hash.startsWith('#/login')) {
        window.location.hash = '#/';
        window.location.reload();
      }
    }
    return await res.json();
  }

  /**
   * Login member with Identifier (Nomor Anggota / NIM / No HP) and 6-digit PIN
   */
  async login(identifier, pin) {
    try {
      const res = await fetch('api/index.php?action=member-login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, pin })
      });
      const data = await res.json();

      if (!res.ok || data.error || !data.success) {
        throw new Error(data.message || 'Login gagal. Periksa nomor anggota dan PIN Anda.');
      }

      this.currentMember = data.member;

      // Simpan hanya profil non-sensitif di storage untuk state UI; token dikelola cookie HttpOnly
      const sessionPayload = {
        member: this.currentMember,
        expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000)
      };

      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(sessionPayload));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessionPayload));

      return this.currentMember;
    } catch (err) {
      throw err;
    }
  }

  /**
   * Update member PIN (persisted to MySQL)
   */
  async updatePin(newPin, currentPin = '') {
    try {
      const res = await this.fetchApi('api/index.php?action=member-change-pin', {
        method: 'POST',
        body: JSON.stringify({ pin: newPin, current_pin: currentPin })
      });
      if (res.success && this.currentMember) {
        this.currentMember.isFirstLogin = false;
        const sessionPayload = {
          member: this.currentMember,
          expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000)
        };
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(sessionPayload));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessionPayload));
        return true;
      }
      return false;
    } catch (e) {
      console.error('Update PIN error:', e);
      return false;
    }
  }

  /**
   * Update member profile data (persisted to MySQL)
   */
  async updateProfile(updatedFields) {
    try {
      const res = await this.fetchApi('api/index.php?action=member-update-profile', {
        method: 'POST',
        body: JSON.stringify(updatedFields)
      });
      return res;
    } catch (e) {
      console.error('Update profile error:', e);
      return { success: false, message: e.message || 'Gagal mengajukan perubahan data' };
    }
  }

  async getProfileRequestStatus() {
    try {
      const res = await this.fetchApi('api/index.php?action=member-profile-request-status');
      return res?.request || null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Logout member
   */
  async logout() {
    this.currentMember = null;
    this.token = null;
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    // Clear remember me data
    localStorage.removeItem('ormawa_remember_member');
    try {
      await fetch('api/index.php?action=member-logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
    } catch (e) {
      // Ignore network errors on logout
    }
  }

  /**
   * Save and get redirect target URL
   */
  setRedirectUrl(url) {
    sessionStorage.setItem('ormawa_auth_redirect', url);
  }

  getAndClearRedirectUrl() {
    const url = sessionStorage.getItem('ormawa_auth_redirect') || '#/anggota';
    sessionStorage.removeItem('ormawa_auth_redirect');
    return url;
  }
}

export const auth = new AuthStore();
