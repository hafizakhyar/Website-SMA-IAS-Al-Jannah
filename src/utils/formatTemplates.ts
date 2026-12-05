import type {
  AcademicPeriod,
  AchievementCategory,
  AchievementLevel,
  AchievementRank,
  ActivityCategory,
  ActivityItem,
  ActivityStatus,
  AlumniItem,
  ArchiveCategory,
  ArchiveDocumentItem,
  AttendanceStatus,
  ClassLevel,
  ClassRoomItem,
  CompetitionItem,
  CompetitionLevel,
  CompetitionOrganizerCategory,
  CompetitionScope,
  CompetitionStatus,
  DayOfWeek,
  DisciplineStatus,
  DisciplineType,
  EmploymentStatus,
  ExtracurricularField,
  ExtracurricularItem,
  ExtracurricularStatus,
  GalleryItem,
  InternshipField,
  InternshipItem,
  InternshipStatus,
  KaldikCategory,
  KaldikItem,
  LessonScheduleItem,
  PartnershipItem,
  PartnershipStatus,
  PartnershipType,
  StudentAchievementItem,
  StudentAttendanceItem,
  StudentDisciplineItem,
  StudentItem,
  StudentStatus,
  SubjectCategory,
  SubjectGroup,
  SubjectItem,
  TahsinPredikat,
  TahsinProgram,
  TahsinTahfizItem,
  TahsinTargetStatus,
  TeacherStaffItem,
} from '../types/portal';
import { triggerFileDownload } from './formatters';
import {
  buildConfidentialCsv,
  sanitizeImportedCell,
  validateAndReadCsvFile,
} from './security';

export function downloadCsvFormat(
  headers: string[],
  exampleRows: (string | number)[][],
  filename: string
): void {
  const csv = buildConfidentialCsv(headers, exampleRows, {
    moduleName: `Template Impor (${filename})`,
    extraNote: 'Baris contoh siap diubah dan diunggah kembali oleh pengguna berwenang.',
  });
  triggerFileDownload(csv, filename, 'text/csv;charset=utf-8;');
}

function detectDelimiter(firstLine: string): ',' | ';' {
  let commaCount = 0;
  let semiCount = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ',') commaCount++;
      else if (ch === ';') semiCount++;
    }
  }
  return semiCount > commaCount ? ';' : ',';
}

export function parseCsvText(rawText: string): string[][] {
  const clean = rawText.replace(/^\uFEFF/, '');
  const firstDataLine =
    clean
      .split(/\r?\n|\r/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !l.startsWith('#')) || '';
  const delimiter = detectDelimiter(firstDataLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);

  return rows.filter((r) => !r[0]?.trim().startsWith('#'));
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export async function parseCsvFileAsRecords(file: File): Promise<Record<string, string>[]> {
  const { text } = await validateAndReadCsvFile(file);
  const matrix = parseCsvText(text);
  if (matrix.length < 2) {
    throw new Error('Berkas CSV tidak memiliki baris data setelah header.');
  }

  const headerKeys = matrix[0].map(normalizeHeader).filter(Boolean);
  if (headerKeys.length === 0) {
    throw new Error('Header kolom CSV tidak valid.');
  }

  const rawHeaders = matrix[0].map(normalizeHeader);
  const records: Record<string, string>[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const cols = matrix[i];
    if (!cols.some((c) => c.trim() !== '')) continue;
    const obj: Record<string, string> = {};
    rawHeaders.forEach((key, idx) => {
      if (key) obj[key] = sanitizeImportedCell(cols[idx] ?? '');
    });
    records.push(obj);
  }
  return records;
}

function pick(rec: Record<string, string>, keys: string[], fallback = ''): string {
  for (const k of keys) {
    const norm = normalizeHeader(k);
    if (rec[norm] !== undefined && rec[norm] !== '') return rec[norm];
  }
  return fallback;
}

function normalizeIsoDate(raw: string, fallback: string): string {
  const val = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  // Support DD/MM/YYYY or DD-MM-YYYY from Indonesian Excel
  const dmy = val.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${mm}-${dd}`;
  }
  return fallback;
}

// ============================================================================
// 1. KALENDER PENDIDIKAN (KALDIK)
// ============================================================================

const KALDIK_CATEGORIES: KaldikCategory[] = [
  'Hari Efektif',
  'Asesmen & Ujian',
  'Kegiatan Kesiswaan',
  'Pembagian Rapor',
  'Libur Nasional',
];

export function downloadKaldikFormat(period: AcademicPeriod): void {
  downloadCsvFormat(
    ['Judul Agenda', 'Kategori', 'Tanggal Mulai', 'Tanggal Selesai', 'Sasaran', 'Keterangan'],
    [
      [
        'Pesantren Kilat Ramadhan',
        'Kegiatan Kesiswaan',
        period.tanggalMulai,
        period.tanggalMulai,
        'Seluruh Siswa',
        'Pembinaan karakter islami, tahsin, dan tadarus bersama',
      ],
      [
        'Asesmen Sumatif Akhir Semester',
        'Asesmen & Ujian',
        period.tanggalSelesai,
        period.tanggalSelesai,
        'Kelas 10, 11, 12',
        'Pelaksanaan evaluasi semester terjadwal',
      ],
    ],
    `format-kaldik-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseKaldikCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<KaldikItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<KaldikItem, 'id'>[] = [];
  for (const r of rows) {
    const judul = pick(r, ['Judul Agenda', 'Nama Agenda', 'Judul']);
    if (!judul) continue;
    const rawCat = pick(r, ['Kategori'], 'Kegiatan Kesiswaan');
    const kategori =
      KALDIK_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) ||
      'Kegiatan Kesiswaan';
    const tanggalMulai = normalizeIsoDate(
      pick(r, ['Tanggal Mulai', 'Mulai']),
      period.tanggalMulai
    );
    const tanggalSelesai = normalizeIsoDate(
      pick(r, ['Tanggal Selesai', 'Selesai']),
      tanggalMulai
    );
    results.push({
      judul,
      kategori,
      tanggalMulai,
      tanggalSelesai,
      untukSiapa: pick(r, ['Sasaran', 'Untuk Siapa'], 'Seluruh Siswa'),
      keterangan: pick(r, ['Keterangan', 'Catatan'], ''),
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
    });
  }
  return results;
}

// ============================================================================
// 2. JADWAL PELAJARAN
// ============================================================================

const DAYS_OF_WEEK: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
const SUBJECT_GROUPS: SubjectGroup[] = [
  'Wajib',
  'MIPA',
  'IPS',
  'Bahasa & Seni',
  'Kokurikuler P5',
];

export function downloadScheduleFormat(period: AcademicPeriod): void {
  downloadCsvFormat(
    [
      'Hari',
      'Jam Ke',
      'Waktu',
      'Kelas',
      'Mata Pelajaran',
      'Kelompok',
      'Guru Pengampu',
      'Ruang',
    ],
    [
      [
        'Senin',
        '1-2',
        '07:15 - 08:45',
        '10 X',
        'Pendidikan Agama Islam & Tahsin',
        'Wajib',
        'Ustadz Ahmad Fauzi, S.Pd.I',
        'R. 10-X',
      ],
      [
        'Selasa',
        '3-4',
        '09:00 - 10:30',
        '11 IPA 1',
        'Biologi Alam & Sains',
        'MIPA',
        'Ibu Siti Rahmawati, M.Pd',
        'Lab Biologi',
      ],
    ],
    `format-jadwal-pelajaran-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseScheduleCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<LessonScheduleItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<LessonScheduleItem, 'id'>[] = [];
  for (const r of rows) {
    const mataPelajaran = pick(r, ['Mata Pelajaran', 'Mapel']);
    const kelas = pick(r, ['Kelas']);
    if (!mataPelajaran || !kelas) continue;
    const rawHari = pick(r, ['Hari'], 'Senin');
    const hari =
      DAYS_OF_WEEK.find((d) => d.toLowerCase() === rawHari.toLowerCase()) || 'Senin';
    const rawGroup = pick(r, ['Kelompok'], 'Wajib');
    const kelompok =
      SUBJECT_GROUPS.find((g) => g.toLowerCase() === rawGroup.toLowerCase()) || 'Wajib';
    results.push({
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
      hari,
      jamKe: pick(r, ['Jam Ke', 'Jam'], '1-2'),
      waktu: pick(r, ['Waktu'], '07:15 - 08:45'),
      kelas,
      mataPelajaran,
      kelompok,
      guru: pick(r, ['Guru Pengampu', 'Guru'], 'Guru Pengampu'),
      ruang: pick(r, ['Ruang'], 'Ruang Kelas'),
    });
  }
  return results;
}

// ============================================================================
// 3. CAPAIAN TAHSIN & TAHFIZ
// ============================================================================

const TAHSIN_PROGRAMS: TahsinProgram[] = ['Tahsin', 'Tahfiz', 'Tahsin & Tahfiz'];
const TAHSIN_PREDIKATS: TahsinPredikat[] = [
  'Mumtaz',
  'Jayyid Jiddan',
  'Jayyid',
  'Perlu Bimbingan',
];
const TAHSIN_STATUSES: TahsinTargetStatus[] = [
  'Melampaui Target',
  'Sesuai Target',
  'Perlu Murajaah',
];

export function downloadTahsinFormat(period: AcademicPeriod): void {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsvFormat(
    [
      'Nama Siswa',
      'Kelas',
      'Program',
      'Surah / Jilid',
      'Capaian Juz',
      'Predikat',
      'Status Target',
      'Pembina',
      'Tanggal Setoran',
      'Catatan',
    ],
    [
      [
        'Ahmad Zaki Mubarak',
        '10 X',
        'Tahsin & Tahfiz',
        'QS. Al-Mulk 1-30',
        2.5,
        'Mumtaz',
        'Melampaui Target',
        'Ustadz H. Ridwan',
        today,
        'Bacaan tartil dan makhraj sangat baik',
      ],
      [
        'Aisyah Nurul Hidayah',
        '11 IPA 1',
        'Tahfiz',
        'QS. An-Naba 1-40',
        1.5,
        'Jayyid Jiddan',
        'Sesuai Target',
        'Ustadzah Fatimah, Lc',
        today,
        'Lanjutkan murajaah juz 30',
      ],
    ],
    `format-tahsin-tahfiz-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseTahsinCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<TahsinTahfizItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const today = new Date().toISOString().slice(0, 10);
  const results: Omit<TahsinTahfizItem, 'id'>[] = [];
  for (const r of rows) {
    const namaSiswa = pick(r, ['Nama Siswa', 'Nama']);
    const surahAtauJilid = pick(r, ['Surah / Jilid', 'Surah atau Jilid', 'Surah', 'Jilid']);
    if (!namaSiswa || !surahAtauJilid) continue;
    const rawProg = pick(r, ['Program'], 'Tahsin & Tahfiz');
    const program =
      TAHSIN_PROGRAMS.find((p) => p.toLowerCase() === rawProg.toLowerCase()) ||
      'Tahsin & Tahfiz';
    const rawPred = pick(r, ['Predikat'], 'Jayyid Jiddan');
    const predikat =
      TAHSIN_PREDIKATS.find((p) => p.toLowerCase() === rawPred.toLowerCase()) ||
      'Jayyid Jiddan';
    const rawStatus = pick(r, ['Status Target', 'Status'], 'Sesuai Target');
    const statusTarget =
      TAHSIN_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) ||
      'Sesuai Target';
    const rawJuz = Number(pick(r, ['Capaian Juz', 'Juz Tercapai', 'Juz'], '1').replace(',', '.'));

    results.push({
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
      namaSiswa,
      kelas: pick(r, ['Kelas'], '10 X'),
      program,
      surahAtauJilid,
      juzTercapai: Number.isFinite(rawJuz) && rawJuz >= 0 ? rawJuz : 1,
      predikat,
      statusTarget,
      pembina: pick(r, ['Pembina'], 'Ustadz/Ustadzah Pembina'),
      tanggalSetoran: normalizeIsoDate(pick(r, ['Tanggal Setoran', 'Tanggal']), today),
      catatan: pick(r, ['Catatan'], ''),
    });
  }
  return results;
}

// ============================================================================
// 3B. PRESTASI SISWA
// ============================================================================

const ACHIEVEMENT_CATEGORIES: AchievementCategory[] = [
  'Akademik & Sains',
  'Keagamaan & Tahfiz',
  'Olahraga',
  'Seni & Budaya',
  'Riset & Teknologi',
  'Organisasi & Sosial',
];

const ACHIEVEMENT_LEVELS: AchievementLevel[] = [
  'Sekolah',
  'Kabupaten/Kota',
  'Provinsi',
  'Nasional',
  'Internasional',
];

const ACHIEVEMENT_RANKS: AchievementRank[] = [
  'Juara 1 / Emas',
  'Juara 2 / Perak',
  'Juara 3 / Perunggu',
  'Harapan / Finalis',
  'Penghargaan Khusus',
];

export function downloadAchievementFormat(period: AcademicPeriod): void {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsvFormat(
    [
      'Nama Siswa',
      'Kelas',
      'Nama Prestasi',
      'Kategori',
      'Tingkat',
      'Peringkat',
      'Penyelenggara',
      'Pembimbing',
      'Tanggal Raih',
      'Catatan',
    ],
    [
      [
        'Nabila Zahra Khairunnisa',
        '11 IPA 1',
        'Olimpiade Sains Nasional (OSN) Biologi',
        'Akademik & Sains',
        'Provinsi',
        'Juara 1 / Emas',
        'Puspresnas Kemendikbudristek',
        'Ibu Siti Rahmawati, M.Pd.',
        today,
        'Lolos menuju seleksi tingkat nasional',
      ],
      [
        'Muhammad Hafiz Al-Faruq',
        '10 Y',
        'Musabaqah Hifdzil Qur’an 5 Juz',
        'Keagamaan & Tahfiz',
        'Kabupaten/Kota',
        'Juara 2 / Perak',
        'Kementerian Agama Kabupaten',
        'Ustadz Ahmad Fauzi, S.Pd.I.',
        today,
        'Nilai tajwid dan fashahah sangat baik',
      ],
    ],
    `format-prestasi-siswa-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseAchievementCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<StudentAchievementItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const today = new Date().toISOString().slice(0, 10);
  const results: Omit<StudentAchievementItem, 'id'>[] = [];
  for (const r of rows) {
    const namaSiswa = pick(r, ['Nama Siswa', 'Nama']);
    const namaPrestasi = pick(r, ['Nama Prestasi', 'Prestasi', 'Nama Lomba']);
    if (!namaSiswa || !namaPrestasi) continue;
    const rawCat = pick(r, ['Kategori'], 'Akademik & Sains');
    const kategori =
      ACHIEVEMENT_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) ||
      'Akademik & Sains';
    const rawLevel = pick(r, ['Tingkat'], 'Kabupaten/Kota');
    const tingkat =
      ACHIEVEMENT_LEVELS.find((l) => l.toLowerCase() === rawLevel.toLowerCase()) ||
      'Kabupaten/Kota';
    const rawRank = pick(r, ['Peringkat', 'Juara'], 'Juara 1 / Emas');
    const peringkat =
      ACHIEVEMENT_RANKS.find((p) => p.toLowerCase() === rawRank.toLowerCase()) ||
      'Juara 1 / Emas';

    results.push({
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
      namaSiswa,
      kelas: pick(r, ['Kelas'], '10 X'),
      namaPrestasi,
      kategori,
      tingkat,
      peringkat,
      penyelenggara: pick(r, ['Penyelenggara'], 'Instansi Pendidikan'),
      pembimbing: pick(r, ['Pembimbing', 'Pembina'], 'Guru Pembimbing'),
      tanggalRaih: normalizeIsoDate(pick(r, ['Tanggal Raih', 'Tanggal']), today),
      catatan: pick(r, ['Catatan'], ''),
    });
  }
  return results;
}

// ============================================================================
// 3C. KEHADIRAN SISWA
// ============================================================================

const ATTENDANCE_STATUSES: AttendanceStatus[] = ['Izin', 'Sakit', 'Alpa'];

export function downloadAttendanceFormat(period: AcademicPeriod): void {
  const currentMonth = new Date().toISOString().slice(0, 7);
  downloadCsvFormat(
    [
      'Bulan (YYYY-MM)',
      'Nama Siswa',
      'Kelas',
      'Jenis Ketidakhadiran (Izin/Sakit/Alpa)',
      'Jumlah Hari',
      'Dicatat Oleh',
      'Keterangan',
      'Tindak Lanjut',
    ],
    [
      [
        currentMonth,
        'Ahmad Fauzan Ramadhan',
        '10 X',
        'Izin',
        '1',
        'Ibu Ratna Kusuma, S.S., M.Hum.',
        'Izin keperluan keluarga dengan surat resmi orang tua',
        'Materi pembelajaran diberikan wali kelas',
      ],
      [
        currentMonth,
        'Dimas Arya Wibowo',
        '11 IPS',
        'Sakit',
        '2',
        'Bapak Bagus Santoso, S.E.',
        'Surat izin sakit dari orang tua/dokter sudah diterima wali kelas',
        'Kirim ringkasan materi kelas',
      ],
    ],
    `format-kehadiran-bulanan-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseAttendanceCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<StudentAttendanceItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const results: Omit<StudentAttendanceItem, 'id'>[] = [];
  for (const r of rows) {
    const namaSiswa = pick(r, ['Nama Siswa', 'Nama']);
    if (!namaSiswa) continue;
    const rawStatus = pick(
      r,
      ['Jenis Ketidakhadiran (Izin/Sakit/Alpa)', 'Jenis Ketidakhadiran', 'Status Kehadiran', 'Status'],
      'Izin'
    );
    const status = ATTENDANCE_STATUSES.find(
      (s) => s.toLowerCase() === rawStatus.toLowerCase()
    );
    if (!status) continue;
    const rawMonth = pick(r, ['Bulan (YYYY-MM)', 'Bulan', 'Tanggal'], currentMonth).trim();
    const monthKey = /^\d{4}-\d{2}/.test(rawMonth) ? rawMonth.slice(0, 7) : currentMonth;
    const rawDays = Number(pick(r, ['Jumlah Hari', 'Hari'], '1'));
    const jumlahHari = Number.isFinite(rawDays) ? Math.max(1, Math.min(31, Math.round(rawDays))) : 1;
    results.push({
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
      bulan: monthKey,
      tanggal: `${monthKey}-01`,
      namaSiswa,
      kelas: pick(r, ['Kelas'], '10 X'),
      status,
      jumlahHari,
      dicatatOleh: pick(r, ['Dicatat Oleh', 'Guru', 'Wali Kelas'], 'Wali Kelas / Guru Piket'),
      keterangan: pick(r, ['Keterangan', 'Catatan'], ''),
      tindakLanjut: pick(r, ['Tindak Lanjut'], ''),
    });
  }
  return results;
}

// ============================================================================
// 3D. KEDISIPLINAN SISWA
// ============================================================================

const DISCIPLINE_TYPES: DisciplineType[] = [
  'Apresiasi / Poin Positif',
  'Pembinaan Ringan',
  'Pembinaan Sedang',
  'Pembinaan Khusus',
];

const DISCIPLINE_STATUSES: DisciplineStatus[] = [
  'Tercatat',
  'Dalam Pemantauan',
  'Selesai Dibina',
];

export function downloadDisciplineFormat(period: AcademicPeriod): void {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsvFormat(
    [
      'Tanggal',
      'Nama Siswa',
      'Kelas',
      'Kategori',
      'Jenis Catatan',
      'Poin',
      'Pelapor',
      'Deskripsi',
      'Tindak Lanjut',
      'Status',
    ],
    [
      [
        today,
        'Ahmad Fauzan Ramadhan',
        '10 X',
        'Adab & Akhlak',
        'Apresiasi / Poin Positif',
        15,
        'Ibu Ratna Kusuma, S.S., M.Hum.',
        'Membantu merapikan mushola dan memimpin tadarus kelas sebelum bel masuk',
        'Diberikan apresiasi poin teladan',
        'Selesai Dibina',
      ],
      [
        today,
        'Zidane Al-Kautsar',
        '12 IPS',
        'Keterlambatan',
        'Pembinaan Ringan',
        -5,
        'Bapak Bagus Santoso, S.E.',
        'Hadir terlambat 15 menit pada jam pelajaran pertama tanpa konfirmasi awal',
        'Pembinaan lisan wali kelas dan komitmen hadir tepat waktu',
        'Dalam Pemantauan',
      ],
    ],
    `format-kedisiplinan-siswa-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseDisciplineCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<StudentDisciplineItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const today = new Date().toISOString().slice(0, 10);
  const results: Omit<StudentDisciplineItem, 'id'>[] = [];
  for (const r of rows) {
    const namaSiswa = pick(r, ['Nama Siswa', 'Nama']);
    const deskripsi = pick(r, ['Deskripsi', 'Keterangan', 'Catatan']);
    if (!namaSiswa || !deskripsi) continue;
    const rawJenis = pick(r, ['Jenis Catatan', 'Jenis'], 'Apresiasi / Poin Positif');
    const jenis =
      DISCIPLINE_TYPES.find((t) => t.toLowerCase() === rawJenis.toLowerCase()) ||
      'Apresiasi / Poin Positif';
    const rawStatus = pick(r, ['Status'], 'Tercatat');
    const status =
      DISCIPLINE_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || 'Tercatat';
    const rawPoin = Number(pick(r, ['Poin', 'Skor'], jenis === 'Apresiasi / Poin Positif' ? '10' : '-5'));

    results.push({
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
      tanggal: normalizeIsoDate(pick(r, ['Tanggal']), today),
      namaSiswa,
      kelas: pick(r, ['Kelas'], '10 X'),
      kategori: pick(r, ['Kategori'], 'Ketertiban & Seragam'),
      jenis,
      poin: Number.isFinite(rawPoin) ? Math.round(rawPoin) : 0,
      pelapor: pick(r, ['Pelapor', 'Dicatat Oleh', 'Guru'], 'Guru / Tim Tatib'),
      deskripsi,
      tindakLanjut: pick(r, ['Tindak Lanjut'], 'Dipantau wali kelas'),
      status,
    });
  }
  return results;
}

// ============================================================================
// 4. DATA ALUMNI
// ============================================================================

export function downloadAlumniFormat(): void {
  downloadCsvFormat(
    ['Tahun Lulusan', 'Nama', 'Jurusan', 'Kampus', 'Jalur'],
    [
      ['2026', 'Muhammad Farhan Hakim', 'Teknik Informatika', 'Institut Teknologi Bandung', 'SNBP'],
      ['2026', 'Siti Aisyah Putri', 'Kedokteran', 'Universitas Indonesia', 'SNBT'],
    ],
    'format-data-alumni.csv'
  );
}

export async function parseAlumniCsv(file: File): Promise<Omit<AlumniItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const currentYear = String(new Date().getFullYear());
  const results: Omit<AlumniItem, 'id'>[] = [];
  for (const r of rows) {
    const nama = pick(r, ['Nama', 'Nama Alumni']);
    const jurusan = pick(r, ['Jurusan', 'Program Studi']);
    const kampus = pick(r, ['Kampus', 'Perguruan Tinggi', 'Universitas']);
    if (!nama || !jurusan || !kampus) continue;
    results.push({
      tahunLulusan: pick(r, ['Tahun Lulusan', 'Tahun'], currentYear),
      nama,
      jurusan,
      kampus,
      jalur: pick(r, ['Jalur', 'Jalur Masuk'], 'SNBP'),
    });
  }
  return results;
}

// ============================================================================
// 4B. DATA SISWA
// ============================================================================

const STUDENT_STATUSES: StudentStatus[] = ['Aktif', 'Mutasi', 'Lulus', 'Cuti'];

export function downloadStudentFormat(): void {
  downloadCsvFormat(
    ['NIS / NISN', 'Nama Siswa', 'Kelas', 'Jenis Kelamin', 'Tahun Masuk', 'Status'],
    [
      ['26271001', 'Ahmad Fauzan Ramadhan', '10 X', 'Laki-laki', '2026', 'Aktif'],
      ['25261104', 'Aisyah Putri Ramadhani', '11 IPA 1', 'Perempuan', '2025', 'Aktif'],
    ],
    'format-data-siswa.csv'
  );
}

export async function parseStudentCsv(file: File): Promise<Omit<StudentItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const currentYear = String(new Date().getFullYear());
  const results: Omit<StudentItem, 'id'>[] = [];
  for (const r of rows) {
    const nama = pick(r, ['Nama Siswa', 'Nama']);
    const kelas = pick(r, ['Kelas']);
    if (!nama || !kelas) continue;
    const rawGender = pick(r, ['Jenis Kelamin', 'Gender', 'LP'], 'Laki-laki').toLowerCase();
    const jenisKelamin: 'Laki-laki' | 'Perempuan' =
      rawGender.includes('perempuan') || rawGender === 'p' ? 'Perempuan' : 'Laki-laki';
    const rawStatus = pick(r, ['Status'], 'Aktif');
    const status =
      STUDENT_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || 'Aktif';
    results.push({
      nis: pick(r, ['NIS / NISN', 'NIS', 'NISN'], `NIS-${Math.floor(100000 + Math.random() * 899999)}`),
      nama,
      kelas,
      jenisKelamin,
      tahunMasuk: pick(r, ['Tahun Masuk', 'Angkatan'], currentYear),
      status,
    });
  }
  return results;
}

// ============================================================================
// 4C. DATA GURU & STAF
// ============================================================================

const EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  'Guru Tetap Yayasan',
  'PNS / ASN',
  'Guru Tidak Tetap',
  'Staf Kependidikan',
];

export function downloadTeacherFormat(): void {
  downloadCsvFormat(
    ['NIP / NUPTK', 'Nama Lengkap', 'Jabatan', 'Bidang / Mapel', 'Status Kepegawaian', 'No. HP'],
    [
      [
        '198704122015031002',
        'Ustadz Ahmad Fauzi, S.Pd.I',
        'Guru Mata Pelajaran & Pembina',
        'PAI & Tahsin',
        'Guru Tetap Yayasan',
        '081288901122',
      ],
      [
        'NUPTK-202614',
        'Ibu Siti Rahmawati, M.Pd.',
        'Wali Kelas 11 IPA 1',
        'Biologi Alam & Sains',
        'Guru Tetap Yayasan',
        '081344556677',
      ],
    ],
    'format-data-guru-staf.csv'
  );
}

export async function parseTeacherCsv(file: File): Promise<Omit<TeacherStaffItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<TeacherStaffItem, 'id'>[] = [];
  for (const r of rows) {
    const nama = pick(r, ['Nama Lengkap', 'Nama']);
    const jabatan = pick(r, ['Jabatan'], 'Guru Mata Pelajaran');
    if (!nama) continue;
    const rawEmp = pick(r, ['Status Kepegawaian', 'Status'], 'Guru Tetap Yayasan');
    const statusKepegawaian =
      EMPLOYMENT_STATUSES.find((s) => s.toLowerCase() === rawEmp.toLowerCase()) ||
      'Guru Tetap Yayasan';
    results.push({
      nip: pick(r, ['NIP / NUPTK', 'NIP', 'NUPTK'], `NUPTK-${Math.floor(10000 + Math.random() * 89999)}`),
      nama,
      jabatan,
      bidang: pick(r, ['Bidang / Mapel', 'Bidang', 'Mapel'], 'Umum'),
      statusKepegawaian,
      noHp: pick(r, ['No. HP', 'No HP', 'Telepon', 'HP'], '-'),
    });
  }
  return results;
}

// ============================================================================
// 4D. DATA KELAS
// ============================================================================

const CLASS_LEVELS: ClassLevel[] = ['Kelas 10', 'Kelas 11', 'Kelas 12'];

export function downloadClassFormat(): void {
  downloadCsvFormat(
    ['Tingkat', 'Nama Kelas', 'Program / Peminatan', 'Wali Kelas', 'Ruang', 'Jumlah Siswa', 'Kapasitas'],
    [
      ['Kelas 10', '10 X', 'Fase E (Umum)', 'Ustadz Ahmad Fauzi, S.Pd.I', 'R. 10-X', 30, 32],
      ['Kelas 11', '11 IPA 1', 'MIPA', 'Ibu Siti Rahmawati, M.Pd.', 'R. 11-IPA 1', 28, 32],
    ],
    'format-data-kelas.csv'
  );
}

export async function parseClassCsv(file: File): Promise<Omit<ClassRoomItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<ClassRoomItem, 'id'>[] = [];
  for (const r of rows) {
    const namaKelas = pick(r, ['Nama Kelas', 'Kelas']);
    const waliKelas = pick(r, ['Wali Kelas', 'Wali']);
    if (!namaKelas || !waliKelas) continue;
    const rawTingkat = pick(r, ['Tingkat'], 'Kelas 10');
    const tingkat =
      CLASS_LEVELS.find((t) => t.toLowerCase() === rawTingkat.toLowerCase()) ||
      (namaKelas.startsWith('12')
        ? 'Kelas 12'
        : namaKelas.startsWith('11')
          ? 'Kelas 11'
          : 'Kelas 10');
    const jumlahSiswa = Number(pick(r, ['Jumlah Siswa', 'Siswa'], '28'));
    const kapasitas = Number(pick(r, ['Kapasitas'], '32'));
    results.push({
      tingkat,
      namaKelas,
      program: pick(r, ['Program / Peminatan', 'Program', 'Peminatan'], 'Fase E (Umum)'),
      waliKelas,
      ruang: pick(r, ['Ruang'], `R. ${namaKelas}`),
      jumlahSiswa: Number.isFinite(jumlahSiswa) && jumlahSiswa >= 0 ? Math.round(jumlahSiswa) : 28,
      kapasitas: Number.isFinite(kapasitas) && kapasitas > 0 ? Math.round(kapasitas) : 32,
    });
  }
  return results;
}

// ============================================================================
// 4E. DATA PELAJARAN
// ============================================================================

const SUBJECT_CATEGORIES: SubjectCategory[] = [
  'Wajib',
  'MIPA',
  'IPS',
  'Bahasa & Seni',
  'Keagamaan',
  'Kokurikuler P5',
];

export function downloadSubjectFormat(): void {
  downloadCsvFormat(
    ['Kode Mapel', 'Nama Mata Pelajaran', 'Kelompok', 'Tingkat', 'JP / Minggu', 'Guru Pengampu', 'KKM'],
    [
      ['BIO-11', 'Biologi Alam & Sains', 'MIPA', 'Kelas 11', 4, 'Ibu Siti Rahmawati, M.Pd.', 78],
      ['PAI-10', 'Pendidikan Agama Islam & Tahsin', 'Keagamaan', 'Kelas 10', 4, 'Ustadz Ahmad Fauzi, S.Pd.I.', 80],
    ],
    'format-data-pelajaran.csv'
  );
}

export async function parseSubjectCsv(file: File): Promise<Omit<SubjectItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<SubjectItem, 'id'>[] = [];
  for (const r of rows) {
    const namaPelajaran = pick(r, ['Nama Mata Pelajaran', 'Mata Pelajaran', 'Nama Pelajaran', 'Mapel']);
    if (!namaPelajaran) continue;
    const rawKel = pick(r, ['Kelompok'], 'Wajib');
    const kelompok =
      SUBJECT_CATEGORIES.find((k) => k.toLowerCase() === rawKel.toLowerCase()) || 'Wajib';
    const jp = Number(pick(r, ['JP / Minggu', 'JP', 'Jam Pelajaran'], '3'));
    const kkm = Number(pick(r, ['KKM'], '78'));
    results.push({
      kode: pick(r, ['Kode Mapel', 'Kode'], `MP-${Math.floor(100 + Math.random() * 899)}`),
      namaPelajaran,
      kelompok,
      tingkat: pick(r, ['Tingkat'], 'Semua Tingkat'),
      jpPerMinggu: Number.isFinite(jp) && jp > 0 ? Math.round(jp) : 3,
      guruPengampu: pick(r, ['Guru Pengampu', 'Guru'], 'Guru Mata Pelajaran'),
      kkm: Number.isFinite(kkm) && kkm > 0 ? Math.round(kkm) : 78,
    });
  }
  return results;
}

// ============================================================================
// 4F. DATA EKSKUL
// ============================================================================

const EXTRACURRICULAR_FIELDS: ExtracurricularField[] = [
  'Sains & Riset',
  'Keagamaan',
  'Olahraga',
  'Seni & Literasi',
  'Kepemimpinan & Alam',
];

const EXTRACURRICULAR_STATUSES: ExtracurricularStatus[] = [
  'Aktif',
  'Pendaftaran Dibuka',
  'Libur Sementara',
];

export function downloadExtracurricularFormat(): void {
  downloadCsvFormat(
    [
      'Kode',
      'Nama Ekstrakurikuler',
      'Bidang',
      'Hari Latihan',
      'Waktu',
      'Tempat',
      'Pembina',
      'Jumlah Anggota',
      'Status',
    ],
    [
      [
        'EKS-01',
        'KIR Alam & Robotika Sains',
        'Sains & Riset',
        'Sabtu',
        '08:30 - 10:30 WIB',
        'Lab Sains & Taman Riset',
        'Bapak Irfan Maulana, S.Si., M.Sc.',
        28,
        'Aktif',
      ],
      [
        'EKS-02',
        'Panahan Sunnah & Memanah Pelajar',
        'Olahraga',
        'Jumat',
        '15:30 - 17:00 WIB',
        'Lapangan Panahan Sekolah',
        'Bapak Bagus Santoso, S.E.',
        24,
        'Pendaftaran Dibuka',
      ],
    ],
    'format-data-ekskul.csv'
  );
}

export async function parseExtracurricularCsv(
  file: File
): Promise<Omit<ExtracurricularItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<ExtracurricularItem, 'id'>[] = [];
  for (const r of rows) {
    const namaEkskul = pick(r, ['Nama Ekstrakurikuler', 'Nama Ekskul', 'Ekskul', 'Nama']);
    if (!namaEkskul) continue;
    const rawBidang = pick(r, ['Bidang'], 'Sains & Riset');
    const bidang =
      EXTRACURRICULAR_FIELDS.find((b) => b.toLowerCase() === rawBidang.toLowerCase()) ||
      'Sains & Riset';
    const rawStatus = pick(r, ['Status'], 'Aktif');
    const status =
      EXTRACURRICULAR_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || 'Aktif';
    const jumlahAnggota = Number(pick(r, ['Jumlah Anggota', 'Anggota'], '20'));
    results.push({
      kode: pick(r, ['Kode'], `EKS-${Math.floor(10 + Math.random() * 89)}`),
      namaEkskul,
      bidang,
      jadwalHari: pick(r, ['Hari Latihan', 'Hari'], 'Sabtu'),
      waktu: pick(r, ['Waktu'], '15:30 - 17:00 WIB'),
      tempat: pick(r, ['Tempat', 'Lokasi'], 'Area Sekolah'),
      pembina: pick(r, ['Pembina', 'Pelatih'], 'Pembina Ekstrakurikuler'),
      jumlahAnggota:
        Number.isFinite(jumlahAnggota) && jumlahAnggota >= 0 ? Math.round(jumlahAnggota) : 20,
      status,
    });
  }
  return results;
}

// ============================================================================
// 4G. DATA MAGANG
// ============================================================================

const INTERNSHIP_FIELDS: InternshipField[] = [
  'Teknologi & Riset',
  'Kesehatan & Sains',
  'Bisnis & Ekonomi',
  'Pendidikan & Dakwah',
  'Media & Desain',
  'Lingkungan & Alam',
];

const INTERNSHIP_STATUSES: InternshipStatus[] = ['Berlangsung', 'Terjadwal', 'Selesai'];

export function downloadInternshipFormat(): void {
  downloadCsvFormat(
    [
      'Nama Siswa',
      'Kelas',
      'Instansi / Mitra',
      'Bidang Magang',
      'Periode',
      'Pembimbing Sekolah',
      'Status',
    ],
    [
      [
        'Lutfi Hakim Nugroho',
        '12 IPA 1',
        'BRIN Pusat Riset Elektronika & Alam',
        'Teknologi & Riset',
        'Nov–Des 2026',
        'Bapak Irfan Maulana, S.Si., M.Sc.',
        'Berlangsung',
      ],
      [
        'Nabila Zahra Khairunnisa',
        '11 IPA 1',
        'RS Islam Al-Jannah Medika',
        'Kesehatan & Sains',
        'Jan 2027',
        'Ibu Siti Rahmawati, M.Pd.',
        'Terjadwal',
      ],
    ],
    'format-data-magang.csv'
  );
}

export async function parseInternshipCsv(file: File): Promise<Omit<InternshipItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<InternshipItem, 'id'>[] = [];
  for (const r of rows) {
    const namaSiswa = pick(r, ['Nama Siswa', 'Nama']);
    const instansi = pick(r, ['Instansi / Mitra', 'Instansi', 'Perusahaan', 'Mitra']);
    if (!namaSiswa || !instansi) continue;
    const rawBidang = pick(r, ['Bidang Magang', 'Bidang'], 'Teknologi & Riset');
    const bidang =
      INTERNSHIP_FIELDS.find((b) => b.toLowerCase() === rawBidang.toLowerCase()) ||
      'Teknologi & Riset';
    const rawStatus = pick(r, ['Status'], 'Berlangsung');
    const status =
      INTERNSHIP_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || 'Berlangsung';
    results.push({
      namaSiswa,
      kelas: pick(r, ['Kelas'], '11 IPA 1'),
      instansi,
      bidang,
      periode: pick(r, ['Periode'], 'Semester Ganjil 2026/2027'),
      pembimbingSekolah: pick(r, ['Pembimbing Sekolah', 'Pembimbing'], 'Guru Pembimbing'),
      status,
    });
  }
  return results;
}

// ============================================================================
// 5. TABEL JADWAL KEGIATAN
// ============================================================================

const ACTIVITY_CATEGORIES: ActivityCategory[] = [
  'Akademik',
  'Ekstrakurikuler',
  'Olimpiade & Riset',
  'Seni & Budaya',
  'Olahraga',
  'Sosial & Lingkungan',
];

const ACTIVITY_STATUSES: ActivityStatus[] = [
  'Pendaftaran Dibuka',
  'Berlangsung',
  'Kuota Penuh',
  'Akan Datang',
  'Selesai',
];

export function downloadActivityFormat(period: AcademicPeriod): void {
  downloadCsvFormat(
    [
      'Nama Kegiatan',
      'Kategori',
      'Tanggal Mulai',
      'Tanggal Selesai',
      'Waktu',
      'Lokasi',
      'Penanggung Jawab',
      'Target Peserta',
      'Kuota',
      'Status',
      'Wajib',
      'Persyaratan',
      'Deskripsi',
    ],
    [
      [
        'Mabit & Tadabbur Alam',
        'Sosial & Lingkungan',
        period.tanggalMulai,
        period.tanggalMulai,
        '16:00 - 07:00 WIB',
        'Bumi Perkemahan Al-Jannah',
        'Ustadz Hasan Basri, S.Pd.I',
        'Kelas 10 & 11',
        120,
        'Pendaftaran Dibuka',
        'Ya',
        'Siswa aktif SMA ISLAM ALAM DAN SAINS AL-JANNAH',
        'Pembinaan ruhiyah dan tadabbur alam semester berjalan',
      ],
    ],
    `format-jadwal-kegiatan-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseActivityCsv(
  file: File,
  period: AcademicPeriod
): Promise<Partial<ActivityItem>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Partial<ActivityItem>[] = [];
  for (const r of rows) {
    const nama = pick(r, ['Nama Kegiatan', 'Nama']);
    if (!nama) continue;
    const rawCat = pick(r, ['Kategori'], 'Akademik');
    const kategori =
      ACTIVITY_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) || 'Akademik';
    const rawStatus = pick(r, ['Status'], 'Pendaftaran Dibuka');
    const status =
      ACTIVITY_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) ||
      'Pendaftaran Dibuka';
    const tanggalMulai = normalizeIsoDate(
      pick(r, ['Tanggal Mulai', 'Mulai']),
      period.tanggalMulai
    );
    const tanggalSelesai = normalizeIsoDate(
      pick(r, ['Tanggal Selesai', 'Selesai']),
      tanggalMulai
    );
    const kuotaNum = Number(pick(r, ['Kuota'], '60'));
    const rawWajib = pick(r, ['Wajib'], 'Tidak').toLowerCase();

    results.push({
      nama,
      kategori,
      tanggalMulai,
      tanggalSelesai,
      waktu: pick(r, ['Waktu'], '08:00 - 12:00 WIB'),
      lokasi: pick(r, ['Lokasi'], 'Aula Utama Sekolah'),
      pembina: pick(r, ['Penanggung Jawab', 'Pembina'], 'Panitia Kesiswaan'),
      pesertaTarget: pick(r, ['Target Peserta', 'Sasaran'], 'Seluruh Siswa'),
      kuota: Number.isFinite(kuotaNum) && kuotaNum > 0 ? Math.round(kuotaNum) : 60,
      status,
      wajib: rawWajib === 'ya' || rawWajib === 'true' || rawWajib === '1' || rawWajib === 'wajib',
      persyaratan: pick(
        r,
        ['Persyaratan'],
        'Siswa aktif SMA ISLAM ALAM DAN SAINS AL-JANNAH'
      ),
      deskripsi: pick(r, ['Deskripsi', 'Keterangan'], ''),
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
    });
  }
  return results;
}

// ============================================================================
// 6. PENDAFTARAN DARING
// ============================================================================

export function downloadRegistrationFormat(
  activities: ActivityItem[],
  period: AcademicPeriod
): void {
  const sampleActivity =
    activities.find((a) => a.status === 'Pendaftaran Dibuka')?.nama ||
    activities[0]?.nama ||
    'Olimpiade Sains Nasional (OSN)';
  downloadCsvFormat(
    ['Nama Kegiatan', 'Nama Siswa', 'NISN', 'Kelas', 'Email', 'No. WhatsApp', 'Catatan'],
    [
      [
        sampleActivity,
        'Ahmad Fauzan Ramadhan',
        '0084123456',
        '10 X',
        'fauzan@siswa.aljannah.sch.id',
        '081234567890',
        'Perwakilan kelas 10 X',
      ],
    ],
    `format-pendaftaran-daring-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export interface ParsedRegistrationRow {
  activityId: string;
  namaSiswa: string;
  nisn: string;
  kelas: string;
  email: string;
  noHp: string;
  alasan: string;
}

export async function parseRegistrationCsv(
  file: File,
  activities: ActivityItem[],
  fallbackActivityId: string
): Promise<ParsedRegistrationRow[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: ParsedRegistrationRow[] = [];
  for (const r of rows) {
    const namaSiswa = pick(r, ['Nama Siswa', 'Nama']);
    const nisn = pick(r, ['NISN']);
    const kelas = pick(r, ['Kelas']);
    if (!namaSiswa || !nisn || !kelas) continue;

    const activityHint = pick(r, ['Nama Kegiatan', 'Kegiatan', 'Kode Kegiatan']).toLowerCase();
    const matched = activityHint
      ? activities.find(
          (a) =>
            a.nama.toLowerCase() === activityHint ||
            a.kode.toLowerCase() === activityHint ||
            a.nama.toLowerCase().includes(activityHint)
        )
      : undefined;
    const activityId = matched?.id || fallbackActivityId;
    if (!activityId) continue;

    results.push({
      activityId,
      namaSiswa,
      nisn,
      kelas,
      email: pick(r, ['Email']),
      noHp: pick(r, ['No. WhatsApp', 'No HP', 'WhatsApp']),
      alasan: pick(r, ['Catatan', 'Alasan']),
    });
  }
  return results;
}

// ============================================================================
// 7. GALERI KEGIATAN
// ============================================================================

export function downloadGalleryFormat(period: AcademicPeriod): void {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsvFormat(
    [
      'Judul Album',
      'Nama Acara',
      'Tanggal Acara',
      'Kategori',
      'Fotografer',
      'Akses',
      'URL Foto',
      'Jumlah Foto',
      'Deskripsi',
    ],
    [
      [
        'Dokumentasi Tasmi Al-Qur’an Akbar',
        'Tasmi & Wisuda Tahfiz Semester Berjalan',
        today,
        'Akademik',
        'Tim Humas & Staf Sekolah',
        'Orang Tua & Staf',
        '/src/assets/images/school_cover_banner_1795827230798.jpg',
        24,
        'Dokumentasi kegiatan wisuda tahfiz dan apresiasi siswa SMA ISLAM ALAM DAN SAINS AL-JANNAH.',
      ],
    ],
    `format-galeri-kegiatan-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseGalleryCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<GalleryItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const today = new Date().toISOString().slice(0, 10);
  const results: Omit<GalleryItem, 'id'>[] = [];
  for (const r of rows) {
    const judul = pick(r, ['Judul Album', 'Judul']);
    const acara = pick(r, ['Nama Acara', 'Acara'], judul);
    if (!judul) continue;
    const rawCat = pick(r, ['Kategori'], 'Akademik');
    const kategori =
      ACTIVITY_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) || 'Akademik';
    const rawAkses = pick(r, ['Akses', 'Akses Galeri'], 'Orang Tua & Staf').toLowerCase();
    const akses: 'Orang Tua & Staf' | 'Publik' =
      rawAkses === 'publik' ? 'Publik' : 'Orang Tua & Staf';
    const jumlahFoto = Number(pick(r, ['Jumlah Foto'], '16'));

    results.push({
      judul,
      acara,
      tanggal: normalizeIsoDate(pick(r, ['Tanggal Acara', 'Tanggal']), today),
      kategori,
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
      fotografer: pick(r, ['Fotografer'], 'Tim Humas & Staf Sekolah'),
      akses,
      imageUrl: pick(
        r,
        ['URL Foto', 'Foto Sampul', 'URL'],
        '/src/assets/images/school_cover_banner_1795827230798.jpg'
      ),
      deskripsi: pick(r, ['Deskripsi'], ''),
      jumlahFoto: Number.isFinite(jumlahFoto) && jumlahFoto > 0 ? Math.round(jumlahFoto) : 16,
    });
  }
  return results;
}

// ============================================================================
// 8. UNDUH ARSIP SEKOLAH
// ============================================================================

const ARCHIVE_CATEGORIES: ArchiveCategory[] = [
  'Surat Edaran',
  'Laporan Kegiatan',
  'Kalender & Jadwal',
  'Rekap Prestasi',
  'Notulen & Komite',
];

export function downloadArchiveFormat(period: AcademicPeriod): void {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsvFormat(
    [
      'Kode Dokumen',
      'Judul Dokumen',
      'Kategori',
      'Tanggal Terbit',
      'Penerbit',
      'Kata Kunci',
      'Ringkasan',
      'Isi Dokumen',
    ],
    [
      [
        'SE-445/2026',
        'Surat Edaran Pembinaan Tahsin & Tahfiz',
        'Surat Edaran',
        today,
        'Wakil Kepala Sekolah Bidang Kesiswaan',
        'Tahsin, Tahfiz, Al-Quran, Edaran',
        'Pemberitahuan jadwal setoran hafalan dan pembinaan tilawah harian siswa.',
        'Assalamu’alaikum warahmatullahi wabarakatuh. Diberitahukan kepada seluruh orang tua/wali murid SMA ISLAM ALAM DAN SAINS AL-JANNAH mengenai jadwal setoran Tahsin dan Tahfiz semester berjalan.',
      ],
    ],
    `format-arsip-dokumen-${period.tahunAjaran.replace('/', '-')}.csv`
  );
}

export async function parseArchiveCsv(
  file: File,
  period: AcademicPeriod
): Promise<Omit<ArchiveDocumentItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const today = new Date().toISOString().slice(0, 10);
  const results: Omit<ArchiveDocumentItem, 'id'>[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const judul = pick(r, ['Judul Dokumen', 'Judul']);
    if (!judul) continue;
    const rawCat = pick(r, ['Kategori'], 'Surat Edaran');
    const kategori =
      ARCHIVE_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase()) ||
      'Surat Edaran';
    const rawKeywords = pick(r, ['Kata Kunci'], 'Arsip, Sekolah');
    const kataKunci = rawKeywords
      .split(/[,;]/)
      .map((k) => k.trim())
      .filter(Boolean);

    results.push({
      kode: pick(r, ['Kode Dokumen', 'Kode', 'Nomor'], `ARSIP-${Date.now().toString().slice(-4)}-${i + 1}`),
      judul,
      kategori,
      tahunAjaran: period.tahunAjaran,
      semester: period.semester,
      tanggalTerbit: normalizeIsoDate(pick(r, ['Tanggal Terbit', 'Tanggal']), today),
      penerbit: pick(r, ['Penerbit'], 'Tata Usaha SMA ISLAM ALAM DAN SAINS AL-JANNAH'),
      ringkasan: pick(r, ['Ringkasan'], judul),
      kataKunci: kataKunci.length > 0 ? kataKunci : ['Arsip'],
      isiDokumen: pick(r, ['Isi Dokumen', 'Isi'], pick(r, ['Ringkasan'], judul)),
      sourceStorage: 'portal',
    });
  }
  return results;
}

// ============================================================================
// 8. DATA KERJA SAMA
// ============================================================================

const PARTNERSHIP_TYPES: PartnershipType[] = [
  'Magang',
  'Edu Trip',
  'Kompetisi',
  'Kunjungan Industri',
  'Beasiswa & Akademik',
  'Lainnya',
];

const PARTNERSHIP_STATUSES: PartnershipStatus[] = [
  'Aktif',
  'Dalam Proses',
  'Perpanjangan',
  'Selesai',
];

export function downloadPartnershipFormat(): void {
  downloadCsvFormat(
    [
      'Kode MoU',
      'Instansi / Mitra',
      'Kategori Instansi',
      'Jenis Kerja Sama',
      'Masa Berlaku',
      'PIC Sekolah',
      'Narahubung Mitra',
      'Kontak Mitra',
      'Status',
      'Keterangan',
    ],
    [
      [
        'MoU-AJ/2026/007',
        'Balai Besar Konservasi & Edukasi Alam',
        'Lembaga Edukasi Alam',
        'Edu Trip',
        '2026–2028',
        'Ibu Siti Rahmawati, M.Pd.',
        'Bapak Rudi Hartono (Koordinator Program)',
        '021-88901234',
        'Aktif',
        'Jenis Kerja Sama: Edu Trip — Studi lapangan ekologi dan riset alam siswa kelas X–XI.',
      ],
      [
        'MoU-AJ/2026/008',
        'PT Teknologi Nusantara Riset',
        'Industri & Teknologi',
        'Magang',
        '2026–2027',
        'Bapak Irfan Maulana, S.Si., M.Sc.',
        'Ibu Nadia Putri (HR Partnership)',
        '021-77654321',
        'Dalam Proses',
        'Jenis Kerja Sama: Magang — Program magang siswa bidang rekayasa teknologi dan sains terapan.',
      ],
    ],
    'format-data-kerja-sama.csv'
  );
}

export async function parsePartnershipCsv(file: File): Promise<Omit<PartnershipItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const results: Omit<PartnershipItem, 'id'>[] = [];
  for (const r of rows) {
    const namaMitra = pick(r, ['Instansi / Mitra', 'Nama Mitra', 'Mitra', 'Instansi']);
    if (!namaMitra) continue;
    const rawJenis = pick(r, ['Jenis Kerja Sama', 'Jenis'], 'Magang');
    const jenisKerjaSama =
      PARTNERSHIP_TYPES.find((t) => t.toLowerCase() === rawJenis.toLowerCase()) || 'Magang';
    const rawStatus = pick(r, ['Status'], 'Aktif');
    const status =
      PARTNERSHIP_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || 'Aktif';
    results.push({
      kodeMoU: pick(r, ['Kode MoU', 'Kode', 'No MoU'], `MoU-AJ/${Math.floor(100 + Math.random() * 899)}`),
      namaMitra,
      kategoriInstansi: pick(r, ['Kategori Instansi', 'Kategori'], 'Mitra Eksternal'),
      jenisKerjaSama,
      periodeBerlaku: pick(r, ['Masa Berlaku', 'Periode'], '2026–2027'),
      picSekolah: pick(r, ['PIC Sekolah', 'PIC', 'Pembina'], 'Wakasek Humas & Kemitraan'),
      narahubungMitra: pick(r, ['Narahubung Mitra', 'Narahubung', 'Kontak Person'], '-'),
      kontakMitra: pick(r, ['Kontak Mitra', 'No HP', 'Telepon', 'Kontak'], '-'),
      status,
      keterangan: pick(
        r,
        ['Keterangan', 'Catatan', 'Deskripsi'],
        `Jenis Kerja Sama: ${jenisKerjaSama}`
      ),
    });
  }
  return results;
}

// ============================================================================
// 9. DATA KOMPETISI
// ============================================================================

const COMPETITION_SCOPES: CompetitionScope[] = ['Internal', 'Eksternal'];
const COMPETITION_ORGANIZER_CATS: CompetitionOrganizerCategory[] = [
  'Internal Sekolah',
  'Dinas Pendidikan',
  'Kampus',
  'Pihak Lainnya',
];
const COMPETITION_LEVELS: CompetitionLevel[] = [
  'Sekolah',
  'Kabupaten/Kota',
  'Provinsi',
  'Nasional',
  'Internasional',
];
const COMPETITION_STATUSES: CompetitionStatus[] = [
  'Pendaftaran Dibuka',
  'Segera Hadir',
  'Berlangsung',
  'Selesai',
];

export function downloadCompetitionFormat(): void {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsvFormat(
    [
      'Kode',
      'Nama Kompetisi',
      'Lingkup',
      'Kategori Penyelenggara',
      'Penyelenggara',
      'Bidang Lomba',
      'Tingkat',
      'Tanggal Pelaksanaan',
      'Batas Pendaftaran',
      'Sasaran Peserta',
      'Lokasi',
      'Pembina',
      'Status',
      'Keterangan',
    ],
    [
      [
        'KMP-EKS-10',
        'Kompetisi Sains Madrasah & Sekolah Islam (KSM)',
        'Eksternal',
        'Dinas Pendidikan',
        'Dinas Pendidikan & Kemenag Kabupaten',
        'Sains Terintegrasi Keislaman',
        'Kabupaten/Kota',
        today,
        today,
        'Siswa Kelas X & XI',
        'MAN Insan Cendekia / CBT',
        'Ibu Siti Rahmawati, M.Pd.',
        'Pendaftaran Dibuka',
        'Siswa mendaftar melalui guru pembina bidang masing-masing.',
      ],
      [
        'KMP-INT-02',
        'Lomba Debat Bahasa Arab & Inggris Antar Kelas',
        'Internal',
        'Internal Sekolah',
        'OSIS & Bidang Bahasa SMA Al-Jannah',
        'Bahasa & Literasi',
        'Sekolah',
        today,
        today,
        'Perwakilan Kelas X, XI, XII',
        'Aula Utama SMA Al-Jannah',
        'Ibu Ratna Kusuma, S.S., M.Hum.',
        'Segera Hadir',
        'Setiap kelas mengirimkan maksimal 1 tim (3 siswa).',
      ],
    ],
    'format-data-kompetisi.csv'
  );
}

export async function parseCompetitionCsv(file: File): Promise<Omit<CompetitionItem, 'id'>[]> {
  const rows = await parseCsvFileAsRecords(file);
  const today = new Date().toISOString().slice(0, 10);
  const results: Omit<CompetitionItem, 'id'>[] = [];
  for (const r of rows) {
    const namaKompetisi = pick(r, ['Nama Kompetisi', 'Kompetisi', 'Nama Lomba', 'Nama']);
    if (!namaKompetisi) continue;
    const rawScope = pick(r, ['Lingkup', 'Jenis Kompetisi'], 'Eksternal');
    const lingkup =
      COMPETITION_SCOPES.find((s) => s.toLowerCase() === rawScope.toLowerCase()) ||
      (rawScope.toLowerCase().includes('internal') ? 'Internal' : 'Eksternal');

    const rawOrgCat = pick(
      r,
      ['Kategori Penyelenggara', 'Sumber Penyelenggara'],
      lingkup === 'Internal' ? 'Internal Sekolah' : 'Dinas Pendidikan'
    );
    const kategoriPenyelenggara =
      COMPETITION_ORGANIZER_CATS.find((c) => c.toLowerCase() === rawOrgCat.toLowerCase()) ||
      (lingkup === 'Internal'
        ? 'Internal Sekolah'
        : rawOrgCat.toLowerCase().includes('kampus') || rawOrgCat.toLowerCase().includes('univ')
          ? 'Kampus'
          : rawOrgCat.toLowerCase().includes('dinas')
            ? 'Dinas Pendidikan'
            : 'Pihak Lainnya');

    const rawLevel = pick(r, ['Tingkat'], lingkup === 'Internal' ? 'Sekolah' : 'Provinsi');
    const tingkat =
      COMPETITION_LEVELS.find((l) => l.toLowerCase() === rawLevel.toLowerCase()) ||
      (lingkup === 'Internal' ? 'Sekolah' : 'Provinsi');

    const rawStatus = pick(r, ['Status'], 'Pendaftaran Dibuka');
    const status =
      COMPETITION_STATUSES.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) ||
      'Pendaftaran Dibuka';

    results.push({
      kode: pick(r, ['Kode'], `KMP-${Math.floor(100 + Math.random() * 899)}`),
      namaKompetisi,
      lingkup,
      kategoriPenyelenggara,
      penyelenggara: pick(
        r,
        ['Penyelenggara'],
        lingkup === 'Internal' ? 'SMA ISLAM ALAM DAN SAINS AL-JANNAH' : kategoriPenyelenggara
      ),
      bidang: pick(r, ['Bidang Lomba', 'Bidang'], 'Sains & Akademik'),
      tingkat,
      tanggalPelaksanaan: normalizeIsoDate(
        pick(r, ['Tanggal Pelaksanaan', 'Tanggal']),
        today
      ),
      batasPendaftaran: normalizeIsoDate(pick(r, ['Batas Pendaftaran', 'Deadline']), today),
      sasaranPeserta: pick(r, ['Sasaran Peserta', 'Sasaran', 'Peserta'], 'Seluruh Siswa'),
      lokasi: pick(r, ['Lokasi', 'Tempat'], 'Menyesuaikan Penyelenggara'),
      pembina: pick(r, ['Pembina', 'Pembimbing'], 'Guru Pembina Kompetisi'),
      status,
      keterangan: pick(r, ['Keterangan', 'Catatan', 'Deskripsi'], ''),
    });
  }
  return results;
}

