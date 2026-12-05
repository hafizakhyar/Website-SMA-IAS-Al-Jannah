export type UserRole = 'siswa' | 'guru' | 'orangtua' | 'staf' | 'admin';

export type PageId =
  | 'beranda'
  | 'kaldik'
  | 'jadwal-pelajaran'
  | 'data-ujian'
  | 'data-pm'
  | 'data-kampus'
  | 'presentasi-kampus'
  | 'tahsin-tahfiz'
  | 'data-alumni'
  | 'data-siswa'
  | 'data-pindahan'
  | 'profil-siswa'
  | 'data-opd'
  | 'data-guru'
  | 'data-kelas'
  | 'data-pelajaran'
  | 'data-ekskul'
  | 'data-magang'
  | 'data-kerja-sama'
  | 'data-kompetisi'
  | 'program-kegiatan'
  | 'data-osis'
  | 'data-pelatihan-guru'
  | 'data-rapat-guru'
  | 'data-piket-guru'
  | 'data-mgmp'
  | 'kalender-diknas'
  | 'info-dinas'
  | 'info-sekolah-al-jannah'
  | 'prestasi-siswa'
  | 'kehadiran-siswa'
  | 'catatan-kedisiplinan'
  | 'bimbingan-konseling'
  | 'data-formulir'
  | 'tabel-kegiatan'
  | 'pendaftaran'
  | 'galeri'
  | 'galeri-pembelajaran'
  | 'fasilitas-sekolah'
  | 'profil-sekolah'
  | 'unduh-arsip'
  | 'menu-kode'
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

export type DiknasCategory =
  | 'Kegiatan Diknas'
  | 'Hari Libur Nasional'
  | 'Cuti Bersama'
  | 'Hari Peringatan Nasional';

export interface DiknasCalendarItem {
  id: string;
  judul: string;
  kategori: DiknasCategory;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  penyelenggara: string;
  dasarHukum?: string;
  isHariLibur: boolean;
  status: 'Terjadwal' | 'Berlangsung' | 'Selesai';
  tahun: string;
  keterangan: string;
  createdAt?: string;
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
  fotoFirebaseSyncedAt?: string;
  fotoFileName?: string;
  nisn?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  alamat?: string;
  namaOrangTua?: string;
  noHpOrangTua?: string;
  emailSiswa?: string;
  catatanWaliKelas?: string;
  keterangan?: string;
  isPindahan?: boolean;
  pindahanId?: string;
  jenisPindahan?: TransferDirection;
  asalAtauTujuanSekolah?: string;
  createdAt?: string;
}

export type TransferDirection = 'Masuk' | 'Keluar';

export type TransferStatus = 'Terverifikasi' | 'Proses Administrasi' | 'Dibatalkan';

export interface StudentTransferItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  jenis: TransferDirection;
  studentId?: string;
  nis: string;
  nisn?: string;
  namaSiswa: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  asalSekolah: string;
  tujuanSekolah: string;
  masukKeKelas: string;
  tahunMasuk: string;
  tanggalPindah: string; // YYYY-MM-DD
  nomorSuratMutasi?: string;
  alasanPindah: string;
  status: TransferStatus;
  catatan?: string;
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
  fotoUrl?: string;
  fotoFirebaseSyncedAt?: string;
  fotoFileName?: string;
  createdAt?: string;
}

export type TeacherTrainingCategory =
  | 'Kurikulum & Pembelajaran'
  | 'Teknologi & Digital'
  | 'Tahsin & Karakter'
  | 'Sains & Riset Alam'
  | 'Manajemen & Kepemimpinan'
  | 'Lainnya';

export type TeacherTrainingStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai';

export interface TeacherTrainingItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaPelatihan: string;
  kategori: TeacherTrainingCategory;
  penyelenggara: string;
  pesertaGuru: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  durasiJp: number;
  lokasi: string;
  status: TeacherTrainingStatus;
  sertifikat: string;
  catatan: string;
  driveLink?: string;
  driveLabel?: string;
  driveFileId?: string;
  driveFileName?: string;
  createdAt?: string;
}

export type TeacherMeetingType =
  | 'Rapat Pleno Guru'
  | 'Rapat Kurikulum & KBM'
  | 'Rapat Kesiswaan & Pembinaan'
  | 'Rapat Kenaikan / Kelulusan'
  | 'Rapat Koordinasi Pimpinan'
  | 'Lainnya';

export type TeacherMeetingStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai';

export interface TeacherMeetingItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  judulRapat: string;
  jenisRapat: TeacherMeetingType;
  tanggal: string;
  waktu: string;
  lokasi: string;
  pimpinanRapat: string;
  notulis: string;
  pesertaTarget: string;
  jumlahHadir: number;
  agendaUtama: string;
  hasilKeputusan: string;
  status: TeacherMeetingStatus;
  driveLink?: string;
  driveLabel?: string;
  driveFileId?: string;
  driveFileName?: string;
  createdAt?: string;
}

export type MgmpFieldGroup =
  | 'MIPA & Riset'
  | 'IPS & Humaniora'
  | 'Bahasa & Literasi'
  | 'PAI & Tahsin'
  | 'BK, PJOK & Seni'
  | 'Informatika & Prakarya';

export type MgmpScopeLevel =
  | 'Sekolah'
  | 'Wilayah / Rayon'
  | 'Kota / Kabupaten'
  | 'Provinsi';

export type MgmpStatus = 'Aktif' | 'Pendaftaran Dibuka' | 'Rapat Terjadwal';

export interface MgmpItem {
  id: string;
  kode: string;
  namaMgmp: string;
  mataPelajaran: string;
  kelompokBidang: MgmpFieldGroup;
  tingkatWilayah: MgmpScopeLevel;
  ketuaNama: string;
  ketuaAsalSekolah: string;
  alamat?: string;
  ketuaNoHp: string;
  ketuaEmail?: string;
  jadwalPertemuan: string;
  lokasiPertemuan: string;
  agendaTerdekat: string;
  tanggalAgendaTerdekat: string;
  linkInfo?: string;
  anggotaTerdaftar: string[];
  status: MgmpStatus;
  keterangan: string;
  createdAt?: string;
}

export interface MgmpRegistrationItem {
  id: string;
  mgmpId: string;
  namaMgmp: string;
  namaGuru: string;
  nip?: string;
  mataPelajaran: string;
  noWa: string;
  email?: string;
  catatan?: string;
  status: 'Terdaftar' | 'Dikonfirmasi';
  createdAt: string;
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

export type PartnershipType =
  | 'Magang'
  | 'Edu Trip'
  | 'Kompetisi'
  | 'Kunjungan Industri'
  | 'Beasiswa & Akademik'
  | 'Pemantapan Materi'
  | 'Lainnya';

export type PartnershipStatus = 'Aktif' | 'Dalam Proses' | 'Perpanjangan' | 'Selesai';

export interface PartnershipItem {
  id: string;
  kodeMoU: string;
  namaMitra: string;
  kategoriInstansi: string;
  jenisKerjaSama: PartnershipType;
  periodeBerlaku: string;
  picSekolah: string;
  narahubungMitra: string;
  kontakMitra: string;
  status: PartnershipStatus;
  keterangan: string;
  createdAt?: string;
}

export type CompetitionScope = 'Internal' | 'Eksternal';

export type CompetitionOrganizerCategory =
  | 'Internal Sekolah'
  | 'Dinas Pendidikan'
  | 'Kampus'
  | 'Pihak Lainnya';

export type CompetitionLevel =
  | 'Sekolah'
  | 'Kabupaten/Kota'
  | 'Provinsi'
  | 'Nasional'
  | 'Internasional';

export type CompetitionStatus =
  | 'Pendaftaran Dibuka'
  | 'Segera Hadir'
  | 'Berlangsung'
  | 'Selesai';

export interface CompetitionItem {
  id: string;
  kode: string;
  namaKompetisi: string;
  lingkup: CompetitionScope;
  kategoriPenyelenggara: CompetitionOrganizerCategory;
  penyelenggara: string;
  bidang: string;
  tingkat: CompetitionLevel;
  tanggalPelaksanaan: string;
  batasPendaftaran: string;
  sasaranPeserta: string;
  lokasi: string;
  pembina: string;
  status: CompetitionStatus;
  keterangan: string;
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

export type AttendanceStatus = 'Izin' | 'Sakit' | 'Alpa';

export interface StudentAttendanceItem {
  id: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  bulan: string; // YYYY-MM
  tanggal: string; // YYYY-MM-DD (fallback/compatibility key e.g. YYYY-MM-01)
  namaSiswa: string;
  kelas: string;
  status: AttendanceStatus;
  jumlahHari: number;
  sesi?: string;
  waktuCatat?: string;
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
  previewImageUrl?: string;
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

export type GalleryItemKind = 'Foto Dokumentasi' | 'Dokumen & Berkas';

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
  jenisItem?: GalleryItemKind;
  imageUrl: string;
  deskripsi: string;
  jumlahFoto: number;
  fileName?: string;
  mimeType?: string;
  ukuranLabel?: string;
  fileDownloadUrl?: string;
  firebaseSyncedAt?: string;
  sourceStorage?: 'portal' | 'firebase' | 'hybrid';
}

export type FacilityZone =
  | 'Ibadah & Karakter'
  | 'Alam & Lingkungan'
  | 'Sains & Literasi'
  | 'Olahraga & Kolam'
  | 'Ruang Belajar & Penunjang';

export interface SchoolFacilityItem {
  id: string;
  nama: string;
  zona: FacilityZone;
  lokasi: string;
  kapasitas?: string;
  deskripsi: string;
  imageUrl: string;
  createdAt?: string;
}

export type OsisStatus = 'Aktif' | 'Demisioner';

export type OsisDivision =
  | 'Pengurus Harian Inti'
  | 'Sekbid I · Keimanan & Ketakwaan'
  | 'Sekbid II · Budi Pekerti & Karakter'
  | 'Sekbid III · Kepemimpinan & Organisasi'
  | 'Sekbid IV · Akademik, Sains & Riset'
  | 'Sekbid V · Olahraga & Kesehatan'
  | 'Sekbid VI · Seni, Budaya & Literasi'
  | 'Sekbid VII · Lingkungan Hidup & Alam'
  | 'Sekbid VIII · TIK, Media & Humas';

export interface OsisMemberItem {
  id: string;
  kode: string;
  namaSiswa: string;
  kelas: string;
  jabatan: string;
  sekbid: OsisDivision;
  periode: string;
  programKerja: string;
  pembina: string;
  status: OsisStatus;
  keterangan: string;
  createdAt?: string;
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

export type StudentWorkCategory =
  | 'Sains & Teknologi'
  | 'Seni & Kaligrafi'
  | 'Arsitektur & Lingkungan'
  | 'Literasi & Bahasa'
  | 'Riset & Alam'
  | 'Karya Digital & Desain';

export interface StudentWorkItem {
  id: string;
  judulKarya: string;
  namaSiswa: string;
  kelas: string;
  mataPelajaran: string;
  kategori: StudentWorkCategory;
  guruPembimbing: string;
  tanggalKarya: string; // YYYY-MM-DD
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  deskripsi: string;
  imageUrl: string;
  fotoFileName?: string;
  driveLink?: string;
  driveLabel?: string;
  driveFileId?: string;
  driveFileName?: string;
  createdAt?: string;
}

export interface SchoolProfileData {
  // Tab 1: Identitas Sekolah
  jenjangPendidikan: string;
  kurikulum: string;
  namaYayasan: string;
  namaSekolah: string;
  npsn: string;
  akreditasi: string;
  mottoSekolah: string;
  // Tab 2: Dokumen Legal
  statusSekolah: string;
  noSkPendirian: string;
  tanggalSkPendirian: string;
  noSkIzinOperasional: string;
  tanggalSkIzinOperasional: string;
  noSertifikatAkreditasi: string;
  npwpLembaga: string;
  // Tab 3: Alamat
  alamatJalan: string;
  rtRw: string;
  kelurahan: string;
  kecamatan: string;
  kotaKabupaten: string;
  provinsi: string;
  kodePos: string;
  telepon: string;
  emailSekolah: string;
  website: string;
  // Tab 4: Kepala Sekolah
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  noSkKepalaSekolah: string;
  tanggalMulaiMenjabat: string;
  emailKepalaSekolah: string;
  teleponKepalaSekolah: string;
  // Tab 5: Fase & Level
  faseKurikulumAktif: string;
  levelTingkatAktif: string;
  programPeminatan: string;
  sistemPenyelenggaraan: string;
  bahasaPengantar: string;
  catatanKonfigurasi: string;
}

export interface PortalSettings {
  schoolName: string;
  academicYear: string;
  activeSemester: 'Ganjil' | 'Genap';
  coverImage: string;
  motto: string;
  schoolProfile?: SchoolProfileData;
  tahsinReminderQuote?: string;
  tahsinTargetNote?: string;
  achievementTargetNote?: string;
  attendanceMinPct?: number;
  disciplineTargetNote?: string;
  menuOrder?: PageId[];
  studentMenuOrder?: PageId[];
  programEditorTeacherIds?: string[];
  dataMode?: 'simulasi' | 'sekolah';
  dataModeUpdatedAt?: string;
  dataModeNote?: string;
}

export type CounselingCategory =
  | 'Akademik & Belajar'
  | 'Karier & Studi Lanjut'
  | 'Pribadi & Sosial'
  | 'Keluarga & Komunikasi'
  | 'Karakter & Ibadah';

export type CounselingMode = 'Tatap Muka (Ruang BK)' | 'Daring (Video / WA)';

export type CounselingUrgency = 'Normal' | 'Prioritas' | 'Mendesak';

export type CounselingRequestStatus =
  | 'Menunggu Konfirmasi'
  | 'Dijadwalkan'
  | 'Selesai'
  | 'Dibatalkan';

export interface CounselingRequestItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaSiswa: string;
  kelas: string;
  noWaSiswa?: string;
  topik: CounselingCategory;
  judulKeluhan: string;
  uraianSingkat: string;
  konselorTujuan: string;
  tanggalPilihan: string; // YYYY-MM-DD
  jamPilihan: string;
  modeLayanan: CounselingMode;
  urgensi: CounselingUrgency;
  status: CounselingRequestStatus;
  catatanKonselor?: string;
  lokasiAtauLink?: string;
  createdAt: string;
}

export type CounselingServiceType =
  | 'Konseling Individual'
  | 'Bimbingan Karier & PTN'
  | 'Konseling Kelompok'
  | 'Home Visit / Wali Murid'
  | 'Mediasi';

export type CounselingNoteStatus = 'Pemantauan' | 'Tindak Lanjut' | 'Tuntas';

export interface CounselingNoteItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  tanggal: string; // YYYY-MM-DD
  namaSiswa: string;
  kelas: string;
  kategori: CounselingCategory;
  jenisLayanan: CounselingServiceType;
  konselor: string;
  keluhanUtama: string;
  ringkasanSesi: string;
  tindakLanjut: string;
  rekomendasiKampus?: string;
  status: CounselingNoteStatus;
  terkaitPengajuanId?: string;
  createdAt?: string;
}

export type CampusType = 'PTN' | 'PTS' | 'Kedinasan' | 'PTKIN / UIN' | 'Luar Negeri';

export type PtnGovernanceType = 'PTN Badan Hukum' | 'PTN BLU' | 'PTN Satker';

export interface CampusInfoItem {
  id: string;
  kode: string;
  namaKampus: string;
  singkatan: string;
  jenis: CampusType;
  statusPtn?: PtnGovernanceType;
  kotaProvinsi: string;
  akreditasi: string;
  jalurMasuk: string;
  prodiUnggulan: string;
  infoBeasiswa: string;
  kuotaPassingInfo: string;
  kontakPmb?: string;
  websiteUrl?: string;
  catatanBk?: string;
  createdAt?: string;
}

export type CampusPresentationStatus =
  | 'Terjadwal'
  | 'Materi Siap'
  | 'Sudah Presentasi'
  | 'Perlu Revisi';

export interface CampusPresentationItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  studentId?: string;
  namaSiswa: string;
  kelas: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  kampusId?: string;
  kampusTujuan: string;
  singkatanKampus?: string;
  kategoriKampus: CampusType;
  programStudiTujuan: string;
  jalurTarget: string;
  tanggalPresentasi: string; // YYYY-MM-DD
  waktuPresentasi: string;
  ruangAtauTempat: string;
  guruPembimbing: string;
  judulMateri?: string;
  linkGoogleDrive: string;
  statusPresentasi: CampusPresentationStatus;
  catatanPembimbing?: string;
  createdAt?: string;
}

export type BkProgramType =
  | 'Layanan Karier & SNBP'
  | 'Psikotes & Minat Bakat'
  | 'Bimbingan Belajar'
  | 'Parenting & Wali Murid'
  | 'Jadwal Konselor';

export interface BkServiceProgramItem {
  id: string;
  kode: string;
  judul: string;
  jenis: BkProgramType;
  sasaran: string;
  tanggalAtauJadwal: string;
  penanggungJawab: string;
  lokasi: string;
  deskripsi: string;
  status: 'Aktif' | 'Terjadwal' | 'Selesai';
  createdAt?: string;
}

export type ExamGroup = 'Ujian Sekolah' | 'Ujian Dinas';

export type ExamType =
  | 'ASAS / PAS'
  | 'STS / PTS'
  | 'Ujian Sekolah (USP)'
  | 'Ujian Praktik'
  | 'AKM (Asesmen Kompetensi Minimum)'
  | 'ANBK (Asesmen Nasional)'
  | 'TKA / Tes Kemampuan Akademik'
  | 'UTBK-SNBT'
  | 'OSN / Seleksi Dinas'
  | 'Try Out / Simulasi';

export type ExamMode =
  | 'Tatap Muka (Tulis)'
  | 'CBT / Komputer Sekolah'
  | 'Ujian Praktik & Kinerja'
  | 'ANBK Proktor & Semi-Online'
  | 'Daring Terjadwal';

export type ExamStatus = 'Terjadwal' | 'Persiapan' | 'Berlangsung' | 'Selesai';

export interface ExamItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaUjian: string;
  kelompok: ExamGroup;
  jenisUjian: ExamType;
  sasaranPeserta: string;
  cakupanMapel: string;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  waktu: string;
  lokasi: string;
  penyelenggara: string;
  penanggungJawab: string;
  moda: ExamMode;
  dasarSurat?: string;
  status: ExamStatus;
  keterangan: string;
  syncToKaldik: boolean;
  syncToActivities: boolean;
  linkedKaldikId?: string;
  linkedActivityId?: string;
  createdAt?: string;
}

export type PmProgramCategory =
  | 'Persiapan UTBK-SNBT'
  | 'Pendalaman TKA'
  | 'Penguatan AKM'
  | 'Persiapan Ujian Sekolah'
  | 'Pembinaan Olimpiade & Riset';

export type PmPartnerType =
  | 'Bimbingan Belajar'
  | 'Platform EdTech'
  | 'Lembaga Bahasa & Sertifikasi'
  | 'Perguruan Tinggi / Konsultan';

export type PmDeliveryMode =
  | 'Hybrid (Tutor Mitra + Aplikasi)'
  | 'Tatap Muka di Sekolah'
  | 'Daring & Try Out CBT';

export type PmStatus = 'Aktif' | 'Terjadwal' | 'Persiapan' | 'Selesai';

export interface PmProgramItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaProgram: string;
  kategori: PmProgramCategory;
  mitraLuar: string;
  jenisMitra: PmPartnerType;
  kodeMoU: string;
  sasaranKelas: string;
  mataPelajaranFokus: string;
  jadwalRutin: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  moda: PmDeliveryMode;
  lokasi: string;
  picSekolah: string;
  picMitra: string;
  kontakMitra: string;
  jumlahPeserta: number;
  targetCapaian: string;
  status: PmStatus;
  keterangan: string;
  createdAt?: string;
}

export type PmSessionStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai';

export interface PmSessionItem {
  id: string;
  kode: string;
  programId: string;
  namaProgram: string;
  mitraLuar: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  hari?: string;
  mataPelajaran?: string;
  judulSesi: string;
  tanggal: string;
  waktu: string;
  sasaranKelas: string;
  fasilitatorMitra: string;
  lokasiAtauPlatform: string;
  materiUtama: string;
  jumlahPeserta: number;
  rataRataSkor?: string;
  status: PmSessionStatus;
  createdAt?: string;
}

export type DinasInfoCategory =
  | 'Kemendikdasmen'
  | 'Materi & Kurikulum'
  | 'Disdik Kota Depok';

export type DinasInfoType = 'Siaran Pers' | 'Berita' | 'Materi & Kebijakan';

export interface DinasInfoItem {
  id: string;
  judul: string;
  ringkasan: string;
  sumber: string;
  sourceUrl?: string;
  kategori: DinasInfoCategory;
  tipe: DinasInfoType;
  tanggalTerbit: string; // ISO string
  url: string;
}

export interface DinasInfoFeedResponse {
  fetchedAt: string;
  cached: boolean;
  items: DinasInfoItem[];
  sourceHealth: {
    kemendikdasmen: number;
    materiKurikulum: number;
    disdikDepok: number;
  };
  warnings?: string[];
}

export type DinasDocCategory =
  | 'Kurikulum SMA'
  | 'Regulasi & Permen'
  | 'ANBK & Asesmen'
  | 'Buku & Panduan'
  | 'Dinas Pendidikan';

export interface DinasDocumentItem {
  id: string;
  kode: string;
  judul: string;
  kategori: DinasDocCategory;
  penerbit: string;
  jenjang: string;
  tahunAtauPembaruan: string;
  tanggalUpdate: string;
  urlPdf: string;
  keterangan?: string;
  createdAt?: string;
}

export type OpdOriginCategory =
  | 'SMP Al-Jannah'
  | 'SMP Negeri Sekitar'
  | 'SMP Swasta / IT Sekitar';

export type OpdAdmissionPath = 'Internal Al-Jannah' | 'Reguler' | 'Prestasi' | 'Tahfiz';

export type OpdDecisionStatus = 'Masuk' | 'Cancel' | 'Menunggu';

export interface OpdApplicantItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  namaCalonSiswa: string;
  jenisKelamin: 'Laki-laki' | 'Perempuan';
  asalSmp: string;
  kategoriAsal: OpdOriginCategory;
  jalurPendaftaran: OpdAdmissionPath;
  tanggalOpd: string;
  sesiGelombang: string;
  hasilOpd: string;
  minatJurusan: string;
  namaOrangTua: string;
  noWaOrangTua: string;
  statusKeputusan: OpdDecisionStatus;
  catatan?: string;
  createdAt?: string;
}

export type ProgramCadence =
  | 'Program Harian'
  | 'Program Pekanan'
  | 'Program Bulanan'
  | 'Program Semester'
  | 'Program Tahunan';

export type ProgramDivision = 'Islam' | 'Alam' | 'Sains';

export type ProgramActivityStatus = 'Aktif' | 'Terjadwal' | 'Evaluasi' | 'Selesai';

export interface ProgramKegiatanItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  siklusProgram: ProgramCadence;
  divisi: ProgramDivision;
  namaProgram: string;
  waktuPelaksanaan: string;
  penanggungJawab: string;
  sasaranPeserta: string;
  penjelasanSingkat: string;
  targetMenuId?: PageId;
  targetMenuLabel?: string;
  linkDokumen?: string;
  labelDokumen?: string;
  status: ProgramActivityStatus;
  createdAt?: string;
}

export type PiketDay = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat';

export type PiketDutyStatus = 'Aktif' | 'Pengganti' | 'Cuti';

export interface TeacherPiketJobdeskItem {
  id: string;
  urutan: number;
  kode: string;
  waktuTugas: string;
  namaTugas: string;
  areaTugas: string;
  uraianJobdesk: string;
  isWajib: boolean;
}

export interface TeacherPiketDutyItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  hari: PiketDay;
  teacherId?: string;
  namaGuru: string;
  jabatanAtauMapel: string;
  peranPiket: string;
  shiftWaktu: string;
  lokasiPos: string;
  fokusJobdesk: string;
  status: PiketDutyStatus;
  catatan?: string;
  createdAt?: string;
}

export type StudentFormType =
  | 'Form Izin Pulang Cepat'
  | 'Form Meninggalkan Sekolah'
  | 'Form Lomba'
  | 'Form BK'
  | 'Form Lainnya';

export type StudentFormStatus =
  | 'Menunggu'
  | 'Diproses'
  | 'Disetujui'
  | 'Ditolak'
  | 'Selesai';

export interface StudentFormSubmissionItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  jenisFormulir: StudentFormType;
  namaSiswa: string;
  nis?: string;
  kelas: string;
  tanggalPengajuan: string; // YYYY-MM-DD
  waktuAtauRentang: string;
  tujuanAtauNamaKegiatan: string;
  uraianKeperluan: string;
  noWaKontak?: string;
  namaPendampingAtauPenjemput?: string;
  tautanLampiran?: string;
  status: StudentFormStatus;
  verifikator?: string;
  catatanVerifikator?: string;
  createdAt: string;
}

export type SchoolInfoUnit =
  | 'Pra Dasar'
  | 'SD'
  | 'SMP'
  | 'SMA'
  | 'Semua Unit (Yayasan)';

export type SchoolInfoCategory =
  | 'Kegiatan'
  | 'Peraturan'
  | 'Sosialisasi'
  | 'Pengumuman'
  | 'Edaran & SOP'
  | 'Lainnya';

export type SchoolInfoStatus = 'Aktif' | 'Terjadwal' | 'Arsip';

export interface SchoolInfoItem {
  id: string;
  kode: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  unit: SchoolInfoUnit;
  kategori: SchoolInfoCategory;
  judul: string;
  ringkasan: string;
  isiLengkap: string;
  tanggalTerbit: string; // YYYY-MM-DD
  tanggalBerlaku?: string; // YYYY-MM-DD
  penerbit: string;
  tautanDokumen?: string;
  labelDokumen?: string;
  tampilDiAwal: boolean;
  urutanTampilAwal: number;
  status: SchoolInfoStatus;
  createdAt?: string;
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
  partnerships: PartnershipItem[];
  competitions: CompetitionItem[];
  tahsinTahfiz: TahsinTahfizItem[];
  achievements: StudentAchievementItem[];
  attendance: StudentAttendanceItem[];
  disciplineRecords: StudentDisciplineItem[];
  archives: ArchiveDocumentItem[];
  registrations: RegistrationItem[];
  gallery: GalleryItem[];
  learningGallery?: StudentWorkItem[];
  facilities?: SchoolFacilityItem[];
  osisMembers?: OsisMemberItem[];
  teacherTrainings?: TeacherTrainingItem[];
  teacherMeetings?: TeacherMeetingItem[];
  teacherPiketDuties?: TeacherPiketDutyItem[];
  teacherPiketJobdesks?: TeacherPiketJobdeskItem[];
  diknasCalendar?: DiknasCalendarItem[];
  mgmpGroups?: MgmpItem[];
  mgmpRegistrations?: MgmpRegistrationItem[];
  counselingRequests?: CounselingRequestItem[];
  counselingNotes?: CounselingNoteItem[];
  campusDirectory?: CampusInfoItem[];
  bkPrograms?: BkServiceProgramItem[];
  exams?: ExamItem[];
  pmPrograms?: PmProgramItem[];
  pmSessions?: PmSessionItem[];
  dinasDocuments?: DinasDocumentItem[];
  opdApplicants?: OpdApplicantItem[];
  studentTransfers?: StudentTransferItem[];
  campusPresentations?: CampusPresentationItem[];
  programActivities?: ProgramKegiatanItem[];
  studentForms?: StudentFormSubmissionItem[];
  schoolInfoItems?: SchoolInfoItem[];
  notifications: NotificationItem[];
  blocks: NotionModuleBlock[];
}
