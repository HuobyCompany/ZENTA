/**
 * Ormawa 2.0 - Data Store & Schema Validator
 * Memuat profil organisasi aktif dari database API
 */

import { getAcademicLabels, getEducationLevel } from './education-presets.js';

class DataStore {
  constructor() {
    this.currentOrg = null;
  }

  /**
   * Load the active organization profile from database API
   */
  async loadActiveOrg() {
    if (this.currentOrg) return this.currentOrg;

    try {
      console.log('DataStore: Loading organization from API...');
      const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined;
      const res = await fetch(`api/index.php?action=organization&_t=${Date.now()}`, { cache: 'no-store', signal });
      if (!res.ok) {
        throw new Error(`Gagal memuat profil organisasi (HTTP ${res.status})`);
      }
      const data = await res.json();
      console.log('DataStore: API response received');

      if (!data.success || !data.organization) {
        throw new Error('Data organisasi tidak ditemukan atau format tidak valid');
      }

      this.validateOrgData(data.organization);
      this.currentOrg = data.organization;
      console.log('DataStore: Organization loaded successfully');
      return data.organization;
    } catch (err) {
      console.error('DataStore load error:', err);
      // JANGAN pernah menampilkan organisasi "cadangan" yang dikarang: situs ini melayani satu ormawa
      // dan data harus berasal dari database. Tampilkan galat yang jelas agar mudah ditelusuri.
      if (err instanceof TypeError) {
        throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet atau pastikan server PHP/API sudah berjalan.');
      }
      if (err.name === 'AbortError') {
        throw new Error('Waktu habis saat memuat data (timeout 8 detik). Server mungkin lambat merespons.');
      }
      throw err;
    }
  }

  /**
   * Reload the active organization profile from database API
   */
  async reloadActiveOrg() {
    this.currentOrg = null;
    return this.loadActiveOrg();
  }

  /**
   * Validate organization schema structure
   */
  validateOrgData(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Format data organisasi tidak valid (harus berupa objek JSON).');
    }
    if (!data.meta || !data.meta.name) {
      throw new Error('Data organisasi tidak memiliki informasi identitas wajib (meta.name).');
    }
    if (!data.branding) {
      data.branding = {};
    }
    if (!data.labels) {
      data.labels = {};
    }
    if (!data.features) {
      data.features = {
        events: true,
        structure: true,
        gallery: true,
        join: true,
        about: true,
        contact: true,
        login: true
      };
    }
    if (!data.recruitment) {
      const acad = getAcademicLabels(data);
      data.recruitment = { isOpen: true, title: `Formulir Pendaftaran ${acad.member_type_label} Baru`, closedMessage: '' };
    }
    if (!Array.isArray(data.homeSections)) {
      data.homeSections = ['hero', 'stats', 'about_preview', 'events_upcoming', 'leadership_preview', 'gallery_preview', 'cta_join'];
    }
    if (!Array.isArray(data.periods)) {
      data.periods = [];
    }
    if (!Array.isArray(data.events)) {
      data.events = [];
    }
    if (!Array.isArray(data.gallery)) {
      data.gallery = [];
    }
    if (!Array.isArray(data.announcements)) {
      data.announcements = [];
    }
  }

  /**
   * Get dynamic dictionary label based on org customization
   */
  getLabel(key, fallbackText) {
    const acad = getAcademicLabels(this.currentOrg);
    const labels = this.currentOrg?.labels;
    if (labels && typeof labels === 'object' && !Array.isArray(labels) && Object.prototype.hasOwnProperty.call(labels, key)) {
      const val = labels[key];
      if (typeof val === 'string' && val.trim() !== '') return val;
    }
    return acad[key] || fallbackText;
  }

  /**
   * Get resolved academic & terminology labels for current org
   */
  getAcademicLabels(org = null) {
    return getAcademicLabels(org || this.currentOrg);
  }

  /**
   * Get active education level ('university' | 'school')
   */
  getEducationLevel(org = null) {
    return getEducationLevel(org || this.currentOrg);
  }

  /**
   * Check if a feature is enabled for current org
   */
  isFeatureEnabled(featureName) {
    if (!this.currentOrg || !this.currentOrg.features) return true;
    return this.currentOrg.features[featureName] !== false;
  }
}

export const store = new DataStore();
