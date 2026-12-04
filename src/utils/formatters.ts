import type {
  ActivityItem,
  ActivityStatus,
  AlumniItem,
  ArchiveDocumentItem,
  ClassRoomItem,
  CompetitionItem,
  ExtracurricularItem,
  InternshipItem,
  KaldikCategory,
  KaldikItem,
  LessonScheduleItem,
  NotificationType,
  PartnershipItem,
  StudentAchievementItem,
  StudentAttendanceItem,
  StudentDisciplineItem,
  StudentItem,
  SubjectItem,
  TahsinTahfizItem,
  TeacherStaffItem,
} from '../types/portal';

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const BULAN_SINGKAT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatTanggal(dateStr: string, short = false): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const [year, month, day] = parts;
  const bulanList = short ? BULAN_SINGKAT : BULAN_ID;
  return `${day} ${bulanList[(month - 1) % 12]} ${year}`;
}

export function formatBulan(monthStr: string, short = false): string {
  if (!monthStr) return '-';
  const parts = monthStr.slice(0, 7).split('-').map(Number);
  if (parts.length !== 2 || parts.some(isNaN)) return monthStr;
  const [year, month] = parts;
  if (month < 1 || month > 12) return monthStr;
  const bulanList = short ? BULAN_SINGKAT : BULAN_ID;
  return `${bulanList[month - 1]} ${year}`;
}

export function formatRentangTanggal(start: string, end: string, short = true): string {
  if (!start) return '-';
  if (!end || start === end) return formatTanggal(start, short);
  const [y1, m1, d1] = start.split('-').map(Number);
  const [y2, m2, d2] = end.split('-').map(Number);
  const bulanList = short ? BULAN_SINGKAT : BULAN_ID;
  if (y1 === y2 && m1 === m2) {
    return `${d1}–${d2} ${bulanList[(m1 - 1) % 12]} ${y1}`;
  }
  return `${formatTanggal(start, short)} – ${formatTanggal(end, short)}`;
}

export function formatWaktuRelatif(isoStr: string): string {
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} hari lalu`;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function shiftDateByMonths(dateStr: string, monthsToAdd: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const [y, m, d] = parts;
  const target = new Date(Date.UTC(y, m - 1 + monthsToAdd, d));
  const yy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(target.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function findKaldikConflicts(
  tanggalMulai: string,
  tanggalSelesai: string,
  tahunAjaran: string,
  kaldikList: KaldikItem[]
): KaldikItem[] {
  if (!tanggalMulai) return [];
  const end = tanggalSelesai || tanggalMulai;
  return kaldikList.filter((k) => {
    if (k.tahunAjaran !== tahunAjaran) return false;
    const isCritical =
      k.kategori === 'Asesmen & Ujian' ||
      k.kategori === 'Libur Nasional' ||
      k.kategori === 'Pembagian Rapor';
    if (!isCritical) return false;
    return tanggalMulai <= k.tanggalSelesai && end >= k.tanggalMulai;
  });
}

export function getActivityStatusColor(status: ActivityStatus): string {
  switch (status) {
    case 'Pendaftaran Dibuka':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Berlangsung':
      return 'text-teal-700 dark:text-teal-400';
    case 'Akan Datang':
      return 'text-amber-700 dark:text-amber-400';
    case 'Kuota Penuh':
      return 'text-rose-700 dark:text-rose-400';
    case 'Selesai':
      return 'text-stone-500 dark:text-[#A09C92]';
    default:
      return 'text-stone-700 dark:text-[#D5D2CA]';
  }
}

export function getKaldikCategoryAccent(cat: KaldikCategory): string {
  switch (cat) {
    case 'Asesmen & Ujian':
      return 'bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80';
    case 'Libur Nasional':
      return 'bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/80';
    case 'Pembagian Rapor':
      return 'bg-teal-50 dark:bg-teal-950/45 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800/80';
    case 'Kegiatan Kesiswaan':
      return 'bg-sky-50 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800/80';
    case 'Hari Efektif':
    default:
      return 'bg-stone-100 dark:bg-[#252420] text-stone-700 dark:text-[#D5D2CA] border-stone-200 dark:border-[#3A3833]';
  }
}

export function getNotificationTypeLabel(tipe: NotificationType): string {
  switch (tipe) {
    case 'jadwal_baru':
      return 'Jadwal Baru';
    case 'perubahan_jadwal':
      return 'Perubahan Jadwal';
    case 'pengingat':
      return 'Pengingat';
    case 'pendaftaran':
      return 'Pendaftaran Daring';
    case 'pengumuman':
    default:
      return 'Pengumuman';
  }
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function exportActivitiesToCsv(
  activities: ActivityItem[],
  filenamePrefix = 'jadwal-kegiatan'
): void {
  const headers = [
    'Kode',
    'Nama Kegiatan',
    'Kategori',
    'Tahun Ajaran',
    'Semester',
    'Tanggal Mulai',
    'Tanggal Selesai',
    'Waktu',
    'Lokasi',
    'Penanggung Jawab',
    'Target Peserta',
    'Kuota',
    'Terdaftar',
    'Status',
  ];
  const rows = activities.map((a) =>
    [
      a.kode,
      a.nama,
      a.kategori,
      a.tahunAjaran,
      a.semester,
      a.tanggalMulai,
      a.tanggalSelesai,
      a.waktu,
      a.lokasi,
      a.pembina,
      a.pesertaTarget,
      a.kuota,
      a.terdaftar,
      a.status,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportLessonsToCsv(
  lessons: LessonScheduleItem[],
  filenamePrefix = 'jadwal-pelajaran'
): void {
  const headers = [
    'Tahun Ajaran',
    'Semester',
    'Hari',
    'Jam Ke',
    'Waktu',
    'Kelas',
    'Mata Pelajaran',
    'Kelompok',
    'Guru Pengampu',
    'Ruang',
  ];
  const rows = lessons.map((l) =>
    [
      l.tahunAjaran,
      l.semester,
      l.hari,
      l.jamKe,
      l.waktu,
      l.kelas,
      l.mataPelajaran,
      l.kelompok,
      l.guru,
      l.ruang,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportAlumniToCsv(
  alumni: AlumniItem[],
  filenamePrefix = 'data-alumni'
): void {
  const headers = ['Tahun Lulusan', 'Nama', 'Jurusan', 'Kampus', 'Jalur'];
  const rows = alumni.map((a) =>
    [a.tahunLulusan, a.nama, a.jurusan, a.kampus, a.jalur].map(escapeCsvCell).join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportStudentsToCsv(
  students: StudentItem[],
  filenamePrefix = 'data-siswa'
): void {
  const headers = ['NIS / NISN', 'Nama Siswa', 'Kelas', 'Jenis Kelamin', 'Tahun Masuk', 'Status'];
  const rows = students.map((s) =>
    [s.nis, s.nama, s.kelas, s.jenisKelamin, s.tahunMasuk, s.status]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportTeachersToCsv(
  teachers: TeacherStaffItem[],
  filenamePrefix = 'data-guru-staf'
): void {
  const headers = ['NIP / NUPTK', 'Nama Lengkap', 'Jabatan', 'Bidang / Mapel', 'Status Kepegawaian', 'No. HP'];
  const rows = teachers.map((t) =>
    [t.nip, t.nama, t.jabatan, t.bidang, t.statusKepegawaian, t.noHp]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportClassesToCsv(
  classes: ClassRoomItem[],
  filenamePrefix = 'data-kelas'
): void {
  const headers = ['Tingkat', 'Nama Kelas', 'Program / Peminatan', 'Wali Kelas', 'Ruang', 'Jumlah Siswa', 'Kapasitas'];
  const rows = classes.map((c) =>
    [c.tingkat, c.namaKelas, c.program, c.waliKelas, c.ruang, c.jumlahSiswa, c.kapasitas]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportSubjectsToCsv(
  subjects: SubjectItem[],
  filenamePrefix = 'data-pelajaran'
): void {
  const headers = ['Kode Mapel', 'Nama Mata Pelajaran', 'Kelompok', 'Tingkat', 'JP / Minggu', 'Guru Pengampu', 'KKM'];
  const rows = subjects.map((s) =>
    [s.kode, s.namaPelajaran, s.kelompok, s.tingkat, s.jpPerMinggu, s.guruPengampu, s.kkm]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportExtracurricularsToCsv(
  items: ExtracurricularItem[],
  filenamePrefix = 'data-ekskul'
): void {
  const headers = [
    'Kode',
    'Nama Ekstrakurikuler',
    'Bidang',
    'Hari Latihan',
    'Waktu',
    'Tempat',
    'Pembina',
    'Jumlah Anggota',
    'Status',
  ];
  const rows = items.map((e) =>
    [
      e.kode,
      e.namaEkskul,
      e.bidang,
      e.jadwalHari,
      e.waktu,
      e.tempat,
      e.pembina,
      e.jumlahAnggota,
      e.status,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportInternshipsToCsv(
  items: InternshipItem[],
  filenamePrefix = 'data-magang'
): void {
  const headers = [
    'Nama Siswa',
    'Kelas',
    'Instansi / Mitra',
    'Bidang Magang',
    'Periode',
    'Pembimbing Sekolah',
    'Status',
  ];
  const rows = items.map((m) =>
    [
      m.namaSiswa,
      m.kelas,
      m.instansi,
      m.bidang,
      m.periode,
      m.pembimbingSekolah,
      m.status,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportPartnershipsToCsv(
  items: PartnershipItem[],
  filenamePrefix = 'data-kerja-sama'
): void {
  const headers = [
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
  ];
  const rows = items.map((p) =>
    [
      p.kodeMoU,
      p.namaMitra,
      p.kategoriInstansi,
      p.jenisKerjaSama,
      p.periodeBerlaku,
      p.picSekolah,
      p.narahubungMitra,
      p.kontakMitra,
      p.status,
      p.keterangan,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportCompetitionsToCsv(
  items: CompetitionItem[],
  filenamePrefix = 'data-kompetisi'
): void {
  const headers = [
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
  ];
  const rows = items.map((c) =>
    [
      c.kode,
      c.namaKompetisi,
      c.lingkup,
      c.kategoriPenyelenggara,
      c.penyelenggara,
      c.bidang,
      c.tingkat,
      c.tanggalPelaksanaan,
      c.batasPendaftaran,
      c.sasaranPeserta,
      c.lokasi,
      c.pembina,
      c.status,
      c.keterangan,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportTahsinToCsv(
  records: TahsinTahfizItem[],
  filenamePrefix = 'capaian-tahsin-tahfiz'
): void {
  const headers = [
    'Tahun Ajaran',
    'Semester',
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
  ];
  const rows = records.map((r) =>
    [
      r.tahunAjaran,
      r.semester,
      r.namaSiswa,
      r.kelas,
      r.program,
      r.surahAtauJilid,
      r.juzTercapai,
      r.predikat,
      r.statusTarget,
      r.pembina,
      r.tanggalSetoran,
      r.catatan,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportAchievementsToCsv(
  records: StudentAchievementItem[],
  filenamePrefix = 'prestasi-siswa'
): void {
  const headers = [
    'Tahun Ajaran',
    'Semester',
    'Nama Siswa',
    'Kelas',
    'Nama Prestasi / Lomba',
    'Kategori',
    'Tingkat',
    'Peringkat / Capaian',
    'Penyelenggara',
    'Pembimbing',
    'Tanggal Raih',
    'Catatan',
  ];
  const rows = records.map((r) =>
    [
      r.tahunAjaran,
      r.semester,
      r.namaSiswa,
      r.kelas,
      r.namaPrestasi,
      r.kategori,
      r.tingkat,
      r.peringkat,
      r.penyelenggara,
      r.pembimbing,
      r.tanggalRaih,
      r.catatan,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportAttendanceToCsv(
  records: StudentAttendanceItem[],
  filenamePrefix = 'kehadiran-bulanan-siswa'
): void {
  const headers = [
    'Tahun Ajaran',
    'Semester',
    'Bulan',
    'Nama Siswa',
    'Kelas',
    'Jenis Ketidakhadiran',
    'Jumlah Hari',
    'Dicatat Oleh',
    'Keterangan',
    'Tindak Lanjut',
  ];
  const rows = records.map((r) =>
    [
      r.tahunAjaran,
      r.semester,
      r.bulan || r.tanggal.slice(0, 7),
      r.namaSiswa,
      r.kelas,
      r.status,
      String(r.jumlahHari || 1),
      r.dicatatOleh,
      r.keterangan,
      r.tindakLanjut,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportDisciplineToCsv(
  records: StudentDisciplineItem[],
  filenamePrefix = 'kedisiplinan-siswa'
): void {
  const headers = [
    'Tahun Ajaran',
    'Semester',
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
  ];
  const rows = records.map((r) =>
    [
      r.tahunAjaran,
      r.semester,
      r.tanggal,
      r.namaSiswa,
      r.kelas,
      r.kategori,
      r.jenis,
      r.poin,
      r.pelapor,
      r.deskripsi,
      r.tindakLanjut,
      r.status,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  triggerFileDownload(
    csv,
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function downloadSingleArchiveDoc(doc: ArchiveDocumentItem): void {
  const text = [
    `SMA ISLAM ALAM DAN SAINS AL-JANNAH — ARSIP RESMI SEKOLAH`,
    `============================================================`,
    `Kode Dokumen   : ${doc.kode}`,
    `Judul          : ${doc.judul}`,
    `Kategori       : ${doc.kategori}`,
    `Periode        : Tahun Ajaran ${doc.tahunAjaran} - Semester ${doc.semester}`,
    `Tanggal Terbit : ${formatTanggal(doc.tanggalTerbit, false)}`,
    `Penerbit       : ${doc.penerbit}`,
    `Kata Kunci     : ${doc.kataKunci.join(', ')}`,
    `------------------------------------------------------------`,
    `RINGKASAN:`,
    doc.ringkasan,
    ``,
    `ISI DOKUMEN ARSIP:`,
    doc.isiDokumen,
    `============================================================`,
    `Diunduh dari Portal Kegiatan SMA ISLAM ALAM DAN SAINS AL-JANNAH`,
  ].join('\n');

  const safeSlug = doc.kode.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  triggerFileDownload(text, `arsip-${safeSlug}.txt`, 'text/plain;charset=utf-8;');
}

export interface UnifiedArchiveRow {
  id: string;
  sumber:
    | 'Dokumen Resmi'
    | 'Jadwal Kegiatan'
    | 'Kalender Pendidikan'
    | 'Jadwal Pelajaran'
    | 'Pendaftaran Daring';
  kode: string;
  judul: string;
  kategori: string;
  tahunAjaran: string;
  semester: string;
  tanggal: string;
  ringkasan: string;
  rawDoc?: ArchiveDocumentItem;
}

export function downloadUnifiedArchive(
  rows: UnifiedArchiveRow[],
  format: 'csv' | 'json' | 'txt',
  keyword: string
): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  const kwSlug = keyword.trim()
    ? `-${keyword.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`
    : '';
  const baseName = `arsip-sekolah${kwSlug}-${dateTag}`;

  if (format === 'json') {
    const clean = rows.map(({ rawDoc: _raw, ...rest }) => rest);
    triggerFileDownload(
      JSON.stringify({ exportedAt: new Date().toISOString(), keyword, total: clean.length, data: clean }, null, 2),
      `${baseName}.json`,
      'application/json;charset=utf-8;'
    );
    return;
  }

  if (format === 'txt') {
    const lines = [
      `PAKET UNDUH ARSIP — SMA ISLAM ALAM DAN SAINS AL-JANNAH`,
      `Tanggal Unduh : ${dateTag}`,
      `Kata Kunci    : ${keyword || '(Semua)'}`,
      `Total Entri   : ${rows.length}`,
      `============================================================`,
      '',
      ...rows.map(
        (r, i) =>
          `${i + 1}. [${r.sumber}] ${r.judul}\n   Kode: ${r.kode} | Periode: ${r.tahunAjaran} (${r.semester}) | Kategori: ${r.kategori} | Tanggal: ${r.tanggal}\n   Ringkasan: ${r.ringkasan}\n`
      ),
    ].join('\n');
    triggerFileDownload(lines, `${baseName}.txt`, 'text/plain;charset=utf-8;');
    return;
  }

  const headers = [
    'Sumber Data',
    'Kode',
    'Judul / Nama',
    'Kategori',
    'Tahun Ajaran',
    'Semester',
    'Tanggal / Waktu',
    'Ringkasan / Rincian',
  ];
  const csvRows = rows.map((r) =>
    [
      r.sumber,
      r.kode,
      r.judul,
      r.kategori,
      r.tahunAjaran,
      r.semester,
      r.tanggal,
      r.ringkasan,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...csvRows].join('\n');
  triggerFileDownload(csv, `${baseName}.csv`, 'text/csv;charset=utf-8;');
}
