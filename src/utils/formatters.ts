import type {
  ActivityItem,
  ActivityStatus,
  ArchiveDocumentItem,
  KaldikCategory,
  KaldikItem,
  LessonScheduleItem,
  NotificationType,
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
      return 'text-emerald-700';
    case 'Berlangsung':
      return 'text-teal-700';
    case 'Akan Datang':
      return 'text-amber-700';
    case 'Kuota Penuh':
      return 'text-rose-700';
    case 'Selesai':
      return 'text-stone-500';
    default:
      return 'text-stone-700';
  }
}

export function getKaldikCategoryAccent(cat: KaldikCategory): string {
  switch (cat) {
    case 'Asesmen & Ujian':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Libur Nasional':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Pembagian Rapor':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    case 'Kegiatan Kesiswaan':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Hari Efektif':
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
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
    'Pembina',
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
