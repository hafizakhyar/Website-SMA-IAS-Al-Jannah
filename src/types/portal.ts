export type UserRole = 'siswa' | 'guru' | 'orangtua' | 'staf' | 'admin';

export type PageId =
  | 'beranda'
  | 'kaldik'
  | 'jadwal-pelajaran'
  | 'tahsin-tahfiz'
  | 'data-alumni'
  | 'data-siswa'
  | 'profil-siswa'
  | 'data-guru'
  | 'data-kelas'
  | 'data-pelajaran'
  | 'data-ekskul'
  | 'data-magang'
  | 'prestasi-siswa'
  | 'kehadiran-siswa'
  | 'catatan-kedisiplinan'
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

export interface ActivityDriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  uploadedAt: string;
  uploadedBy?: string;
}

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
  driveFolderId?: string;
  driveFolderName?: string;
  driveFolderUrl?: string;
  driveFiles?: ActivityDriveFile[];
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

export type AlumniPathway =
  | 'SNBP'
  | 'SNBT'
  | 'Mandiri PTN'
  | 'Kedinasan'
  | 'PTS / Swasta'
  | 'Beasiswa'
  | 'Luar Negeri'
  | 'Lainnya';

export interface AlumniItem {
  id: string;
  tahunLulusan: string;
  nama: string;
  jurusan: string;
  kampus: string;
  jalur: string;
  createdAt?: string;
}

export type StudentStatus = 'Aktif' | 'Mutasi' | 'Lulus' | 'Cuti';

export interface StudentItem {
  id: string;
  nis: string;
  nama: string;
  kelas: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  tahunMasuk: string;
  status: StudentStatus;
  fotoUrl?: string;
  nisn?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  alamat?: string;
  namaOrangTua?: string;
  noHpOrangTua?: string;
  emailSiswa?: string;
  catatanWaliKelas?: string;
  createdAt?: string;
}

export type EmploymentStatus =
  | 'Guru Tetap Yayasan'
  | 'PNS / ASN'
  | 'Guru Tidak Tetap'
  | 'Staf Kependidikan';

export interface TeacherStaffItem {
  id: string;
  nip: string;
  nama: string;
  jabatan: string;
  bidang: string;
  statusKepegawaian: EmploymentStatus;
  noHp: string;
  createdAt?: string;
}

export type ClassLevel = 'Kelas 10' | 'Kelas 11' | 'Kelas 12';

export interface ClassRoomItem {
  id: string;
  tingkat: ClassLevel;
  namaKelas: string;
  program: string;
  waliKelas: string;
  ruang: string;
  jumlahSiswa: number;
  kapasitas: number;
  createdAt?: string;
}

export type SubjectCategory =
  | 'Wajib'
  | 'MIPA'
  | 'IPS'
  | 'Bahasa & Seni'
  | 'Keagamaan'
  | 'Kokurikuler P5';

export interface SubjectItem {
  id: string;
  kode: string;
  namaPelajaran: string;
  kelompok: SubjectCategory;
  tingkat: string;
  jpPerMinggu: number;
  guruPengampu: string;
  kkm: number;
  createdAt?: string;
}

export type ExtracurricularField =
  | 'Sains & Riset'
  | 'Keagamaan'
  | 'Olahraga'
  | 'Seni & Literasi'
  | 'Kepemimpinan & Alam';

export type ExtracurricularStatus = 'Aktif' | 'Pendaftaran Dibuka' | 'Libur Sementara';

export interface ExtracurricularItem {
  id: string;
  kode: string;
  namaEkskul: string;
  bidang: ExtracurricularField;
  jadwalHari: string;
  waktu: string;
  tempat: string;
  pembina: string;
  jumlahAnggota: number;
  status: ExtracurricularStatus;
  createdAt?: string;
}

export type InternshipField =
  | 'Teknologi & Riset'
  | 'Kesehatan & Sains'
  | 'Bisnis & Ekonomi'
  | 'Pendidikan & Dakwah'
  | 'Media & Desain'
  | 'Lingkungan & Alam';

export type InternshipStatus = 'Berlangsung' | 'Terjadwal' | 'Selesai';

export interface InternshipItem {
  id: string;
  namaSiswa: string;
  kelas: string;
  instansi: string;
  bidang: InternshipField;
  periode: string;
  pembimbingSekolah: string;
  status: InternshipStatus;
  createdAt?: string;
}

export type TahsinProgram = 'Tahsin' | 'Tahfiz' | 'Tahsin & Tahfiz';

export type TahsinPredikat = 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Perlu Bimbingan';

export type TahsinTargetStatus = 'Melampaui Target' | 'Sesuai Target' | 'Perlu Murajaah';

export interface TahsinTahfizItem {
  id: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaSiswa: string;
  kelas: string;
  program: TahsinProgram;
  surahAtauJilid: string;
  juzTercapai: number;
  predikat: TahsinPredikat;
  statusTarget: TahsinTargetStatus;
  pembina: string;
  tanggalSetoran: string;
  catatan: string;
}

export type AchievementLevel =
  | 'Sekolah'
  | 'Kabupaten/Kota'
  | 'Provinsi'
  | 'Nasional'
  | 'Internasional';

export type AchievementCategory =
  | 'Akademik & Sains'
  | 'Keagamaan & Tahfiz'
  | 'Olahraga'
  | 'Seni & Budaya'
  | 'Riset & Teknologi'
  | 'Organisasi & Sosial';

export type AchievementRank =
  | 'Juara 1 / Emas'
  | 'Juara 2 / Perak'
  | 'Juara 3 / Perunggu'
  | 'Harapan / Finalis'
  | 'Penghargaan Khusus';

export interface StudentAchievementItem {
  id: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaSiswa: string;
  kelas: string;
  namaPrestasi: string;
  kategori: AchievementCategory;
  tingkat: AchievementLevel;
  peringkat: AchievementRank;
  penyelenggara: string;
  pembimbing: string;
  tanggalRaih: string;
  catatan: string;
}

export type AttendanceStatus = 'Hadir' | 'Sakit' | 'Izin' | 'Alpa' | 'Dispensasi';

export interface StudentAttendanceItem {
  id: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  tanggal: string;
  namaSiswa: string;
  kelas: string;
  status: AttendanceStatus;
  sesi: string;
  waktuCatat: string;
  dicatatOleh: string;
  keterangan: string;
  tindakLanjut: string;
}

export type DisciplineType =
  | 'Apresiasi / Poin Positif'
  | 'Pembinaan Ringan'
  | 'Pembinaan Sedang'
  | 'Pembinaan Khusus';

export type DisciplineStatus = 'Tercatat' | 'Dalam Pemantauan' | 'Selesai Dibina';

export interface StudentDisciplineItem {
  id: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  tanggal: string;
  namaSiswa: string;
  kelas: string;
  kategori: string;
  jenis: DisciplineType;
  poin: number;
  pelapor: string;
  deskripsi: string;
  tindakLanjut: string;
  status: DisciplineStatus;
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
  tahsinReminderQuote?: string;
  tahsinTargetNote?: string;
  achievementTargetNote?: string;
  attendanceMinPct?: number;
  disciplineTargetNote?: string;
  menuOrder?: PageId[];
}

export interface PortalState {
  settings: PortalSettings;
  academicPeriods: AcademicPeriod[];
  activities: ActivityItem[];
  kaldik: KaldikItem[];
  schedules: LessonScheduleItem[];
  alumni: AlumniItem[];
  students: StudentItem[];
  teachers: TeacherStaffItem[];
  classes: ClassRoomItem[];
  subjects: SubjectItem[];
  extracurriculars: ExtracurricularItem[];
  internships: InternshipItem[];
  tahsinTahfiz: TahsinTahfizItem[];
  achievements: StudentAchievementItem[];
  attendance: StudentAttendanceItem[];
  disciplineRecords: StudentDisciplineItem[];
  archives: ArchiveDocumentItem[];
  registrations: RegistrationItem[];
  gallery: GalleryItem[];
  notifications: NotificationItem[];
  blocks: NotionModuleBlock[];
}
