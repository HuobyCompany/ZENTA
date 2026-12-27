/**
 * ZENTA (Ormawa 2.0) - Education Level Presets & Dynamic Terminology
 * Mendukung mode Perguruan Tinggi (Kampus/Ormawa) dan SMA/SMK/MA Sederajat (OSIS/MPK/Ekskul)
 */

export const EDUCATION_PRESETS = {
  university: {
    education_level: 'university',
    institution_label: 'Kampus',
    student_id_label: 'NIM',
    student_id_full: 'Nomor Induk Mahasiswa (NIM / NPM)',
    faculty_label: 'Fakultas',
    major_label: 'Program Studi',
    member_type_label: 'Mahasiswa',
    batch_label: 'Angkatan',
    card_photo_label: 'KTM',
    org_type_label: 'Organisasi Mahasiswa',
    secretariat_label: 'Ruang Ormawa',
    member: 'Anggota',
    division: 'Divisi',
    leadership: 'Pengurus',
    event: 'Kegiatan',
    student_id_placeholder: '2201010045',
    email_placeholder: 'anggota@kampus.ac.id',
    campus_placeholder: 'Contoh: Universitas Indonesia'
  },
  school: {
    education_level: 'school',
    institution_label: 'Sekolah',
    student_id_label: 'NIS',
    student_id_full: 'Nomor Induk Siswa (NIS / NISN)',
    faculty_label: 'Jurusan',
    major_label: 'Kelas',
    member_type_label: 'Siswa',
    batch_label: 'Tahun Masuk',
    card_photo_label: 'Kartu Pelajar',
    org_type_label: 'Organisasi Siswa',
    secretariat_label: 'Ruang OSIS / Sekretariat',
    member: 'Anggota',
    division: 'Sekbid / Divisi',
    leadership: 'Pengurus',
    event: 'Program Kerja',
    student_id_placeholder: '242510045',
    email_placeholder: 'siswa@sekolah.sch.id',
    campus_placeholder: 'Contoh: SMK Negeri 1 Jakarta'
  }
};

export const SCHOOL_ACADEMIC_TEMPLATES = {
  sma: {
    'MIPA': ['X MIPA 1', 'X MIPA 2', 'XI MIPA 1', 'XI MIPA 2', 'XII MIPA 1', 'XII MIPA 2'],
    'IPS': ['X IPS 1', 'X IPS 2', 'XI IPS 1', 'XI IPS 2', 'XII IPS 1', 'XII IPS 2'],
    'Bahasa & Budaya': ['X Bahasa 1', 'XI Bahasa 1', 'XII Bahasa 1']
  },
  smk: {
    'RPL (Rekayasa Perangkat Lunak)': ['X RPL 1', 'X RPL 2', 'XI RPL 1', 'XI RPL 2', 'XII RPL 1', 'XII RPL 2'],
    'TKJ (Teknik Komputer & Jaringan)': ['X TKJ 1', 'X TKJ 2', 'XI TKJ 1', 'XI TKJ 2', 'XII TKJ 1', 'XII TKJ 2'],
    'DKV (Desain Komunikasi Visual)': ['X DKV 1', 'XI DKV 1', 'XII DKV 1'],
    'AKL (Akuntansi & Keuangan Lembaga)': ['X AKL 1', 'XI AKL 1', 'XII AKL 1']
  }
};

export const DEFAULT_UNIVERSITY_FACULTIES = {
  'Fakultas Hukum': ['Ilmu Hukum'],
  'Fakultas Ekonomi dan Bisnis': ['Akuntansi', 'Manajemen'],
  'Fakultas Teknik': ['Teknik Industri', 'Teknik Kimia', 'Teknik Lingkungan', 'Teknik Perminyakan'],
  'Fakultas Ilmu Komputer': ['Informatika'],
  'Fakultas Ilmu Komunikasi': ['Ilmu Komunikasi'],
  'Fakultas Psikologi': ['Psikologi'],
  'Fakultas Ilmu Pendidikan': ['Pendidikan Guru Sekolah Dasar', 'Pendidikan Kepelatihan Olahraga']
};

/**
 * Determine active education level ('university' | 'school')
 */
export function getEducationLevel(org) {
  const level = org?.labels?.education_level;
  return level === 'school' ? 'school' : 'university';
}

/**
 * Resolve complete dictionary of labels for the given organization
 */
export function getAcademicLabels(org) {
  const level = getEducationLevel(org);
  const preset = EDUCATION_PRESETS[level] || EDUCATION_PRESETS.university;
  const custom = org?.labels || {};

  const resolved = { ...preset };
  for (const key of Object.keys(preset)) {
    if (typeof custom[key] === 'string' && custom[key].trim() !== '') {
      resolved[key] = custom[key].trim();
    }
  }
  resolved.education_level = level;
  resolved.isSchool = level === 'school';
  return resolved;
}
