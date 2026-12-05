/**
 * Ormawa 2.0 - Admin Auth Store
 * Mengelola sesi autentikasi staf pengelola / admin dengan SQLite Backend
 */

const STORAGE_KEY = 'ormawa_admin_session';

class AdminAuthStore {
  constructor() {
    this.session = this.loadSession();
  }

  loadSession() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (data.expiresAt && Date.now() > data.expiresAt) {
        this.clearSession();
        return null;
      }
      return data;
    } catch {
      return null;
    }
  }

  saveSession(data) {
    const cleanUser = data?.user || null;
    const expiresAt = data?.expiresAt || (Date.now() + (24 * 60 * 60 * 1000));
    this.session = cleanUser ? { user: cleanUser, expiresAt } : null;
    if (this.session) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.session));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.session));
    } else {
      this.clearSession();
    }
  }

  clearSession() {
    this.session = null;
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  isAdmin() {
    if (!this.session) this.session = this.loadSession();
    return !!(this.session && this.session.user);
  }

  getAdmin() {
    if (!this.session) this.session = this.loadSession();
    return this.session ? this.session.user : null;
  }

  getToken() {
    return '';
  }

  async fetchApi(url, options = {}) {
    const headers = {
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
      this.clearSession();
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      console.error('Invalid JSON response:', text);
      return { error: true, message: 'Invalid server response', raw: text };
    }
  }

  async login(email, password) {
    try {
      const res = await fetch('api/index.php?action=admin-login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, message: data.message || 'Login gagal' };
      }
      this.saveSession({ user: data.user });
      return { success: true, user: data.user };
    } catch (err) {
      return { success: false, message: 'Gagal terhubung ke server API' };
    }
  }

  async logout() {
    try {
      await fetch('api/index.php?action=admin-logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
    } catch {
      // Abaikan error jaringan saat logout
    } finally {
      this.clearSession();
      // Clear remember me data
      localStorage.removeItem('ormawa_remember_admin');
    }
  }

  async changePassword(newPassword, currentPassword = '') {
    try {
      const res = await fetch('api/index.php?action=admin-change-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword, current_password: currentPassword })
      });
      const data = await res.json();
      if (data.success && this.session?.user) {
        this.session.user.mustChangePassword = false;
        this.saveSession(this.session);
      }
      return data;
    } catch (err) {
      return { error: true, message: 'Koneksi error' };
    }
  }
}

export const adminAuth = new AdminAuthStore();
