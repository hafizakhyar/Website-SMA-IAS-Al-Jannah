export type UserRole = 'siswa' | 'orangtua' | 'staf' | 'admin';

export type PageId =
  | 'beranda'
  | 'kaldik'
  | 'jadwal-pelajaran'
  | 'tabel-kegiatan'
  | 'pendaftaran'
  | 'galeri'
  | 'unduh-arsip'
  | 'admin-modul';

export type PeriodStatus = 'Aktif' | 'Arsip';

export interface AcademicPeriod {
  id: string;
  tahunAjaran: string; // e.g., '2026/2027'
  semester: 'Ganjil' | 'Genap';
  status: PeriodStatus;
  isDefault: boolean;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  catatan?: string;
}

export type ActivityCategory =
  | 'Akademik'
  | 'Ekstrakurikuler'
  | 'Olimpiade & Riset'
  | 'Seni & Budaya'
  | 'Olahraga'
  | 'Sosial & Lingkungan';

export type ActivityStatus =
  | 'Pendaftaran Dibuka'
  | 'Berlangsung'
  | 'Kuota Penuh'
  | 'Akan Datang'
  | 'Selesai';

export interface ActivityItem {
  id: string;
  kode: string;
  nama: string;
  kategori: ActivityCategory;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  waktu: string;
  lokasi: string;
  pembina: string;
  pesertaTarget: string;
  kuota: number;
  terdaftar: number;
  status: ActivityStatus;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  deskripsi: string;
  wajib: boolean;
  persyaratan: string;
}

export type KaldikCategory =
  | 'Hari Efektif'
  | 'Asesmen & Ujian'
  | 'Libur Nasional'
  | 'Kegiatan Kesiswaan'
  | 'Pembagian Rapor';

export interface KaldikItem {
  id: string;
  judul: string;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  kategori: KaldikCategory;
  semester: 'Ganjil' | 'Genap';
  tahunAjaran: string;
  keterangan: string;
  untukSiapa: string;
}

export type DayOfWeek = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat';

export type SubjectGroup =
  | 'Wajib'
  | 'MIPA'
  | 'IPS'
  | 'Bahasa & Seni'
  | 'Kokurikuler P5';

export interface LessonScheduleItem {
  id: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  hari: DayOfWeek;
  jamKe: string; // e.g., '1–2'
  waktu: string; // e.g., '07:15 - 08:45'
  kelas: string; // e.g., 'XI MIPA 1'
  mataPelajaran: string;
  kelompok: SubjectGroup;
  guru: string;
  ruang: string;
}

export type ArchiveCategory =
  | 'Surat Edaran'
  | 'Laporan Kegiatan'
  | 'Kalender & Jadwal'
  | 'Rekap Prestasi'
  | 'Notulen & Komite';

export interface ArchiveDocumentItem {
  id: string;
  kode: string;
  judul: string;
  kategori: ArchiveCategory;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  tanggalTerbit: string; // YYYY-MM-DD
  penerbit: string;
  ringkasan: string;
  kataKunci: string[];
  isiDokumen: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  ukuranLabel?: string;
  fileDownloadUrl?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  sourceStorage?: 'portal' | 'firebase' | 'google-drive' | 'hybrid';
  firebaseSyncedAt?: string;
  updatedAt?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  owners?: { displayName?: string }[];
}

export type RegistrationStatus = 'Terdaftar' | 'Dikonfirmasi' | 'Menunggu' | 'Dibatalkan';

export interface RegistrationItem {
  id: string;
  activityId: string;
  activityName: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaSiswa: string;
  nisn: string;
  kelas: string;
  email: string;
  noHp: string;
  alasan: string;
  status: RegistrationStatus;
  createdAt: string;
}

export interface GalleryItem {
  id: string;
  judul: string;
  acara: string;
  tanggal: string; // YYYY-MM-DD
  kategori: ActivityCategory;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  fotografer: string;
  akses: 'Orang Tua & Staf' | 'Publik';
  imageUrl: string;
  deskripsi: string;
  jumlahFoto: number;
}

export type NotificationType =
  | 'jadwal_baru'
  | 'perubahan_jadwal'
  | 'pengingat'
  | 'pendaftaran'
  | 'pengumuman';

export interface NotificationItem {
  id: string;
  judul: string;
  pesan: string;
  tipe: NotificationType;
  targetAudience: string;
  activityId?: string;
  createdAt: string;
  penting: boolean;
}

export type BlockType =
  | 'callout'
  | 'heading'
  | 'text'
  | 'checklist'
  | 'schedule_highlight'
  | 'kaldik_summary'
  | 'registration_cta'
  | 'gallery_preview'
  | 'divider';

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface NotionModuleBlock {
  id: string;
  type: BlockType;
  title: string;
  content: string;
  order: number;
  visible: boolean;
  tone: 'neutral' | 'amber' | 'teal' | 'slate';
  items?: ChecklistItem[];
  locked?: boolean;
}

export interface PortalSettings {
  schoolName: string;
  academicYear: string;
  activeSemester: 'Ganjil' | 'Genap';
  coverImage: string;
  motto: string;
}

export interface PortalState {
  settings: PortalSettings;
  academicPeriods: AcademicPeriod[];
  activities: ActivityItem[];
  kaldik: KaldikItem[];
  schedules: LessonScheduleItem[];
  archives: ArchiveDocumentItem[];
  registrations: RegistrationItem[];
  gallery: GalleryItem[];
  notifications: NotificationItem[];
  blocks: NotionModuleBlock[];
}
