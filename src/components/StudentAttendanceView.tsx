import { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarCheck2,
  Check,
  ClipboardList,
  ContactRound,
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AcademicPeriod,
  AttendanceStatus,
  NotificationType,
  PortalSettings,
  StudentAttendanceItem,
  StudentItem,
  UserRole,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportAttendanceToCsv, formatBulan } from '../utils/formatters';
import { downloadAttendanceFormat, parseAttendanceCsv } from '../utils/formatTemplates';

interface StudentAttendanceViewProps {
  settings: PortalSettings;
  selectedPeriod: AcademicPeriod;
  records: StudentAttendanceItem[];
  students?: StudentItem[];
  role: UserRole;
  onAddRecord: (payload: Omit<StudentAttendanceItem, 'id'>) => Promise<void>;
  onUpdateRecord: (id: string, patch: Partial<StudentAttendanceItem>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onSaveSettings: (patch: Partial<PortalSettings>) => Promise<void>;
  onBroadcastNotification: (payload: {
    judul: string;
    pesan: string;
    tipe: NotificationType;
    targetAudience: string;
    penting: boolean;
  }) => Promise<void>;
  onOpenStudentProfile?: (studentIdOrName: string) => void;
}

const CLASSES = [
  '10 X',
  '10 Y',
  '10 Z',
  '11 IPA 1',
  '11 IPA 2',
  '11 IPS',
  '12 IPA 1',
  '12 IPA 2',
  '12 IPS',
];

const ABSENCE_TYPES: AttendanceStatus[] = ['Izin', 'Sakit', 'Alpa'];
const STATUS_FILTERS: ('Semua' | AttendanceStatus)[] = ['Semua', 'Izin', 'Sakit', 'Alpa'];

type ChartCategoryDimension = 'bulan' | 'siswa' | 'jenis' | 'kelas';

const CATEGORY_TABS: { id: ChartCategoryDimension; label: string }[] = [
  { id: 'bulan', label: 'Bulan' },
  { id: 'siswa', label: 'Siswa' },
  { id: 'jenis', label: 'Jenis Ketidakhadiran' },
  { id: 'kelas', label: 'Kelas' },
];

const STATUS_COLORS: Record<AttendanceStatus, string> = {
  Izin: '#D97706',
  Sakit: '#0369A1',
  Alpa: '#E11D48',
};

interface ChartPoint {
  key: string;
  label: string;
  fullLabel: string;
  Izin: number;
  Sakit: number;
  Alpa: number;
  totalHari: number;
  subMeta: string;
}

function getRecordMonth(record: StudentAttendanceItem): string {
  return (record.bulan || record.tanggal || '').slice(0, 7);
}

function getRecordDays(record: StudentAttendanceItem): number {
  return Math.max(1, Number(record.jumlahHari) || 1);
}

interface CustomAbsenceTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartPoint }>;
  dimension: ChartCategoryDimension;
}

function AbsenceChartTooltip({ active, payload, dimension }: CustomAbsenceTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const point = payload[0].payload;
  const dimTitle =
    dimension === 'bulan'
      ? 'Bulan'
      : dimension === 'siswa'
      ? 'Siswa'
      : dimension === 'kelas'
      ? 'Kelas'
      : 'Jenis Ketidakhadiran';

  return (
    <div className="min-w-[215px] rounded-lg border border-[#33312C] bg-[#1C1B18] dark:bg-[#252420] p-3 text-xs text-white shadow-sm">
      <div className="border-b border-white/15 pb-1.5">
        <p className="text-[10px] font-medium uppercase tracking-wider text-[#A8A39A]">
          {dimTitle}
        </p>
        <p className="mt-0.5 font-semibold text-white">{point.fullLabel}</p>
        {point.subMeta && <p className="text-[11px] text-[#D6D3CB]">{point.subMeta}</p>}
      </div>
      <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums text-[#E7E5E0]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-300">Izin</span>
          <span className="font-semibold text-white">{point.Izin} hari</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-300">Sakit</span>
          <span className="font-semibold text-white">{point.Sakit} hari</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-rose-300">Alpa</span>
          <span className="font-semibold text-white">{point.Alpa} hari</span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-white/15 pt-1 text-[#A8A39A]">
          <span>Total Ketidakhadiran</span>
          <span className="font-semibold text-white">{point.totalHari} hari</span>
        </div>
      </div>
    </div>
  );
}

export function StudentAttendanceView({
  settings,
  selectedPeriod,
  records,
  students = [],
  role,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onBroadcastNotification,
  onOpenStudentProfile,
}: StudentAttendanceViewProps) {
  const isAdmin = role === 'admin';
  const canManage = isAdmin || role === 'guru';

  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('Semua');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [studentFilter, setStudentFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | AttendanceStatus>('Semua');
  const [chartDimension, setChartDimension] = useState<ChartCategoryDimension>('bulan');

  const defaultMonth = new Date().toISOString().slice(0, 7);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reminderSentFeedback, setReminderSentFeedback] = useState(false);

  const [formState, setFormState] = useState({
    bulan: defaultMonth,
    namaSiswa: '',
    kelas: '10 X',
    status: 'Izin' as AttendanceStatus,
    jumlahHari: 1,
    dicatatOleh: '',
    keterangan: '',
    tindakLanjut: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    bulan: '',
    namaSiswa: '',
    kelas: '10 X',
    status: 'Izin' as AttendanceStatus,
    jumlahHari: 1,
    dicatatOleh: '',
    keterangan: '',
    tindakLanjut: '',
  });

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(records.map((r) => r.kelas).filter((c) => !CLASSES.includes(c)))
    ).sort();
    return ['Semua', ...CLASSES, ...extras];
  }, [records]);

  const monthOptions = useMemo(() => {
    const unique = Array.from(
      new Set(records.map((r) => getRecordMonth(r)).filter((m) => /^\d{4}-\d{2}$/.test(m)))
    ).sort();
    return ['Semua', ...unique];
  }, [records]);

  const studentSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: StudentItem[] = [];
    for (const s of students) {
      const key = s.nama.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(s);
      }
    }
    return list.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [students]);

  const studentFilterOptions = useMemo(() => {
    const names = new Set<string>();
    for (const r of records) {
      if (classFilter === 'Semua' || r.kelas === classFilter) {
        names.add(r.namaSiswa);
      }
    }
    return ['Semua', ...Array.from(names).sort((a, b) => a.localeCompare(b, 'id'))];
  }, [records, classFilter]);

  function handleStudentNameChange(name: string, mode: 'add' | 'edit') {
    const matched = students.find(
      (s) => s.nama.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (mode === 'add') {
      setFormState((prev) => ({
        ...prev,
        namaSiswa: name,
        kelas: matched ? matched.kelas : prev.kelas,
      }));
    } else {
      setEditState((prev) => ({
        ...prev,
        namaSiswa: name,
        kelas: matched ? matched.kelas : prev.kelas,
      }));
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => (monthFilter === 'Semua' ? true : getRecordMonth(r) === monthFilter))
      .filter((r) => (classFilter === 'Semua' ? true : r.kelas === classFilter))
      .filter((r) => (studentFilter === 'Semua' ? true : r.namaSiswa === studentFilter))
      .filter((r) => (statusFilter === 'Semua' ? true : r.status === statusFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.namaSiswa.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q) ||
          formatBulan(getRecordMonth(r)).toLowerCase().includes(q) ||
          r.dicatatOleh.toLowerCase().includes(q) ||
          r.keterangan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => getRecordMonth(b).localeCompare(getRecordMonth(a)));
  }, [records, search, monthFilter, classFilter, studentFilter, statusFilter]);

  const summary = useMemo(() => {
    let izinDays = 0;
    let sakitDays = 0;
    let alpaDays = 0;
    for (const r of filtered) {
      const days = getRecordDays(r);
      if (r.status === 'Izin') izinDays += days;
      else if (r.status === 'Sakit') sakitDays += days;
      else if (r.status === 'Alpa') alpaDays += days;
    }
    const totalDays = izinDays + sakitDays + alpaDays;
    return {
      totalRecords: filtered.length,
      totalDays,
      izinDays,
      sakitDays,
      alpaDays,
    };
  }, [filtered]);

  const classBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { izin: number; sakit: number; alpa: number; totalHari: number }
    >();
    for (const r of records) {
      if (monthFilter !== 'Semua' && getRecordMonth(r) !== monthFilter) continue;
      const prev = map.get(r.kelas) || { izin: 0, sakit: 0, alpa: 0, totalHari: 0 };
      const days = getRecordDays(r);
      if (r.status === 'Izin') prev.izin += days;
      else if (r.status === 'Sakit') prev.sakit += days;
      else if (r.status === 'Alpa') prev.alpa += days;
      prev.totalHari += days;
      map.set(r.kelas, prev);
    }
    return Array.from(map.entries())
      .map(([kelas, stats]) => ({ kelas, ...stats }))
      .sort((a, b) => a.kelas.localeCompare(b.kelas, 'id', { numeric: true }));
  }, [records, monthFilter]);

  // Chart series strictly shaped around the 4 requested categories: Bulan, Siswa, Jenis Ketidakhadiran, Kelas
  const chartSeries = useMemo<ChartPoint[]>(() => {
    if (chartDimension === 'bulan') {
      const map = new Map<string, { Izin: number; Sakit: number; Alpa: number; siswaSet: Set<string>; kelasSet: Set<string> }>();
      for (const r of filtered) {
        const key = getRecordMonth(r);
        if (!key) continue;
        const curr = map.get(key) || {
          Izin: 0,
          Sakit: 0,
          Alpa: 0,
          siswaSet: new Set<string>(),
          kelasSet: new Set<string>(),
        };
        curr[r.status] += getRecordDays(r);
        curr.siswaSet.add(r.namaSiswa);
        curr.kelasSet.add(r.kelas);
        map.set(key, curr);
      }
      return Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => ({
          key,
          label: formatBulan(key, true),
          fullLabel: formatBulan(key),
          Izin: v.Izin,
          Sakit: v.Sakit,
          Alpa: v.Alpa,
          totalHari: v.Izin + v.Sakit + v.Alpa,
          subMeta: `${v.siswaSet.size} siswa · ${v.kelasSet.size} kelas`,
        }));
    }

    if (chartDimension === 'kelas') {
      const map = new Map<string, { Izin: number; Sakit: number; Alpa: number; siswaSet: Set<string> }>();
      for (const r of filtered) {
        const curr = map.get(r.kelas) || {
          Izin: 0,
          Sakit: 0,
          Alpa: 0,
          siswaSet: new Set<string>(),
        };
        curr[r.status] += getRecordDays(r);
        curr.siswaSet.add(r.namaSiswa);
        map.set(r.kelas, curr);
      }
      return Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true }))
        .map(([kelas, v]) => ({
          key: kelas,
          label: kelas,
          fullLabel: `Kelas ${kelas}`,
          Izin: v.Izin,
          Sakit: v.Sakit,
          Alpa: v.Alpa,
          totalHari: v.Izin + v.Sakit + v.Alpa,
          subMeta: `${v.siswaSet.size} siswa tercatat`,
        }));
    }

    if (chartDimension === 'siswa') {
      const map = new Map<
        string,
        { kelas: string; Izin: number; Sakit: number; Alpa: number; bulanSet: Set<string> }
      >();
      for (const r of filtered) {
        const curr = map.get(r.namaSiswa) || {
          kelas: r.kelas,
          Izin: 0,
          Sakit: 0,
          Alpa: 0,
          bulanSet: new Set<string>(),
        };
        curr[r.status] += getRecordDays(r);
        curr.bulanSet.add(getRecordMonth(r));
        map.set(r.namaSiswa, curr);
      }
      return Array.from(map.entries())
        .map(([nama, v]) => ({
          key: nama,
          label: nama.split(' ').slice(0, 2).join(' '),
          fullLabel: nama,
          Izin: v.Izin,
          Sakit: v.Sakit,
          Alpa: v.Alpa,
          totalHari: v.Izin + v.Sakit + v.Alpa,
          subMeta: `Kelas ${v.kelas} · ${v.bulanSet.size} bulan`,
        }))
        .sort((a, b) => b.totalHari - a.totalHari);
    }

    // dimension === 'jenis'
    const totals: Record<AttendanceStatus, { hari: number; siswaSet: Set<string>; kelasSet: Set<string> }> = {
      Izin: { hari: 0, siswaSet: new Set(), kelasSet: new Set() },
      Sakit: { hari: 0, siswaSet: new Set(), kelasSet: new Set() },
      Alpa: { hari: 0, siswaSet: new Set(), kelasSet: new Set() },
    };
    for (const r of filtered) {
      totals[r.status].hari += getRecordDays(r);
      totals[r.status].siswaSet.add(r.namaSiswa);
      totals[r.status].kelasSet.add(r.kelas);
    }
    return ABSENCE_TYPES.map((jenis) => ({
      key: jenis,
      label: jenis,
      fullLabel: `Ketidakhadiran: ${jenis}`,
      Izin: jenis === 'Izin' ? totals.Izin.hari : 0,
      Sakit: jenis === 'Sakit' ? totals.Sakit.hari : 0,
      Alpa: jenis === 'Alpa' ? totals.Alpa.hari : 0,
      totalHari: totals[jenis].hari,
      subMeta: `${totals[jenis].siswaSet.size} siswa · ${totals[jenis].kelasSet.size} kelas`,
    }));
  }, [filtered, chartDimension]);

  function resetFilters() {
    setSearch('');
    setMonthFilter('Semua');
    setClassFilter('Semua');
    setStudentFilter('Semua');
    setStatusFilter('Semua');
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaSiswa.trim()) return;
    setSubmitting(true);
    try {
      const monthKey = formState.bulan || defaultMonth;
      await onAddRecord({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        bulan: monthKey,
        tanggal: `${monthKey}-01`,
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas,
        status: formState.status,
        jumlahHari: Math.max(1, Math.min(31, Number(formState.jumlahHari) || 1)),
        dicatatOleh: formState.dicatatOleh.trim() || 'Wali Kelas / Guru Piket',
        keterangan: formState.keterangan.trim(),
        tindakLanjut: formState.tindakLanjut.trim(),
      });
      setFormState((prev) => ({
        ...prev,
        namaSiswa: '',
        jumlahHari: 1,
        keterangan: '',
        tindakLanjut: '',
      }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: StudentAttendanceItem) {
    setEditingId(item.id);
    setEditState({
      bulan: getRecordMonth(item) || defaultMonth,
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      status: item.status,
      jumlahHari: getRecordDays(item),
      dicatatOleh: item.dicatatOleh,
      keterangan: item.keterangan,
      tindakLanjut: item.tindakLanjut,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaSiswa.trim()) return;
    const monthKey = editState.bulan || defaultMonth;
    await onUpdateRecord(id, {
      bulan: monthKey,
      tanggal: `${monthKey}-01`,
      namaSiswa: editState.namaSiswa.trim(),
      kelas: editState.kelas,
      status: editState.status,
      jumlahHari: Math.max(1, Math.min(31, Number(editState.jumlahHari) || 1)),
      dicatatOleh: editState.dicatatOleh.trim() || 'Wali Kelas / Guru Piket',
      keterangan: editState.keterangan.trim(),
      tindakLanjut: editState.tindakLanjut.trim(),
    });
    setEditingId(null);
  }

  async function handleSendDisciplineReminder() {
    if (!canManage) return;
    await onBroadcastNotification({
      judul: 'Pengingat Rekap Ketidakhadiran Bulanan Siswa',
      pesan: `Mohon seluruh wali kelas melengkapi rekap bulanan Izin, Sakit, dan Alpa siswa pada semester ${selectedPeriod.semester} TA ${selectedPeriod.tahunAjaran}.`,
      tipe: 'pengingat',
      targetAudience: 'Guru & Wali Kelas',
      penting: true,
    });
    setReminderSentFeedback(true);
    window.setTimeout(() => setReminderSentFeedback(false), 3500);
  }

  function getStatusColor(status: AttendanceStatus): string {
    if (status === 'Izin') return 'text-amber-700 dark:text-amber-400';
    if (status === 'Sakit') return 'text-sky-700 dark:text-sky-400';
    return 'text-rose-700 dark:text-rose-400';
  }

  const headingMeta = isAdmin
    ? {
        eyebrow: 'Konsol Rekap Ketidakhadiran Bulanan (Admin Sekolah)',
        title: 'Data Kehadiran Siswa (Bulanan)',
        desc: 'Kelola dan pantau catatan ketidakhadiran bulanan siswa (Izin, Sakit, Alpa) lintas bulan dan kelas untuk seluruh semester.',
      }
    : {
        eyebrow: 'Panel Rekap Bulanan Wali Kelas & Guru Piket (Akun Guru)',
        title: 'Data Kehadiran Siswa (Bulanan)',
        desc: 'Catat rekap bulanan ketidakhadiran siswa (Izin, Sakit, Alpa), unggah format CSV bulanan, dan pantau grafik per bulan, siswa, jenis, serta kelas.',
      };

  const activeStatusesToPlot =
    statusFilter === 'Semua' ? ABSENCE_TYPES : ([statusFilter] as AttendanceStatus[]);

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
              {settings.schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
              LAPORAN REKAP KETIDAKHADIRAN BULANAN SISWA
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              TA {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              Total {summary.totalDays} hari (Izin {summary.izinDays} · Sakit {summary.sakitDays} ·
              Alpa {summary.alpaDays})
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Bulan:</strong>{' '}
            {monthFilter === 'Semua' ? 'Semua' : formatBulan(monthFilter)}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Siswa:</strong> {studentFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Jenis:</strong> {statusFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            {headingMeta.eyebrow} · TA {selectedPeriod.tahunAjaran} ({selectedPeriod.semester})
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            {headingMeta.title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">{headingMeta.desc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSendDisciplineReminder}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#BFE0DA] dark:border-teal-800/80 bg-[#F2F9F7] dark:bg-teal-950/45 px-3.5 py-2 text-xs font-medium text-teal-900 dark:text-teal-200 hover:bg-[#E4F4EF] dark:hover:bg-teal-950/75 whitespace-nowrap shrink-0"
          >
            <Bell className="h-3.5 w-3.5" />
            {reminderSentFeedback ? 'Pengingat Terkirim' : 'Kirim Pengingat Rekap'}
          </button>

          <button
            type="button"
            onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Rekap
          </button>

          <button
            type="button"
            onClick={() =>
              exportAttendanceToCsv(
                filtered,
                `kehadiran-bulanan-${selectedPeriod.tahunAjaran.replace('/', '-')}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>

          <FormatToolbar
            onDownloadFormat={() => downloadAttendanceFormat(selectedPeriod)}
            onImportFile={async (file) => {
              const items = await parseAttendanceCsv(file, selectedPeriod);
              for (const item of items) {
                await onAddRecord(item);
              }
              return { imported: items.length };
            }}
          />

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Bulanan
          </button>
        </div>
      </div>

      {/* KPI Summary Cards (Bulanan: Izin, Sakit, Alpa) */}
      <section className="space-y-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Total Ketidakhadiran</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {summary.totalDays}{' '}
              <span className="font-sans text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">hari</span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
              {summary.totalRecords} catatan bulanan
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Izin</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              {summary.izinDays}{' '}
              <span className="font-sans text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">hari</span>
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Sakit</p>
            <p className="mt-1 font-mono text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
              {summary.sakitDays}{' '}
              <span className="font-sans text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">hari</span>
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Alpa (Tanpa Keterangan)</p>
            <p className="mt-1 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
              {summary.alpaDays}{' '}
              <span className="font-sans text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">hari</span>
            </p>
          </div>
        </div>

        {/* Admin Class Breakdown */}
        {isAdmin && (
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                <ClipboardList className="h-4 w-4 text-[#4A4740] dark:text-[#D5D2CA]" />
                Rekap Ketidakhadiran Bulanan per Kelas
              </h2>
              <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                {monthFilter === 'Semua' ? 'Semua Bulan' : formatBulan(monthFilter)}
              </span>
            </div>
            {classBreakdown.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
                Belum ada catatan ketidakhadiran pada periode ini.
              </p>
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {classBreakdown.map((item) => (
                  <button
                    key={item.kelas}
                    type="button"
                    onClick={() =>
                      setClassFilter((prev) => (prev === item.kelas ? 'Semua' : item.kelas))
                    }
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      classFilter === item.kelas
                        ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#FAF9F7] dark:bg-[#171714]'
                        : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] hover:border-[#D6D3CB] dark:hover:border-[#4A4740]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.kelas}</span>
                      <span className="font-mono text-[11px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                        {item.totalHari} hari
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      Izin {item.izin} · Sakit {item.sakit} · Alpa {item.alpa}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Recharts Graph: ONLY Bulan, Siswa, Jenis Ketidakhadiran, Kelas */}
      {canManage && (
        <section
          aria-label="Grafik Ketidakhadiran Siswa"
          className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 sm:p-6 space-y-5 print:hidden"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4 lg:flex-row lg:items-end">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                <BarChart3 className="h-3.5 w-3.5" />
                Grafik Kehadiran Siswa (Data Bulanan)
              </p>
              <h2 className="mt-1 font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-xl">
                Ketidakhadiran Berdasarkan{' '}
                {CATEGORY_TABS.find((t) => t.id === chartDimension)?.label}
              </h2>
              <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                Kategori ditampilkan: Bulan, Siswa, Jenis Ketidakhadiran (Izin, Sakit, Alpa), dan
                Kelas.
              </p>
            </div>

            <div className="inline-flex flex-wrap rounded-lg border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-0.5">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartDimension(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    chartDimension === tab.id
                      ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {chartSeries.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-4 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Belum ada data ketidakhadiran (Izin, Sakit, Alpa) sesuai filter bulan, siswa, jenis,
              atau kelas yang dipilih.
            </div>
          ) : (
            <>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartDimension === 'bulan' ? (
                    <LineChart
                      data={chartSeries}
                      margin={{ top: 14, right: 18, left: -14, bottom: 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--chart-muted)' }}
                        axisLine={{ stroke: 'var(--chart-grid)' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: 'var(--chart-muted)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<AbsenceChartTooltip dimension={chartDimension} />}
                        cursor={{ stroke: 'var(--chart-muted)', strokeWidth: 1, strokeDasharray: '4 4' }}
                      />
                      {activeStatusesToPlot.map((status) => (
                        <Line
                          key={status}
                          type="monotone"
                          dataKey={status}
                          name={status}
                          stroke={STATUS_COLORS[status]}
                          strokeWidth={2.5}
                          dot={{
                            r: 4,
                            fill: STATUS_COLORS[status],
                            stroke: 'var(--chart-surface)',
                            strokeWidth: 1.5,
                          }}
                          activeDot={{ r: 6 }}
                        />
                      ))}
                    </LineChart>
                  ) : (
                    <BarChart
                      data={chartSeries}
                      margin={{ top: 14, right: 18, left: -14, bottom: 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--chart-muted)' }}
                        axisLine={{ stroke: 'var(--chart-grid)' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: 'var(--chart-muted)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<AbsenceChartTooltip dimension={chartDimension} />}
                        cursor={{ fill: 'var(--chart-hover)' }}
                      />
                      {activeStatusesToPlot.map((status) => (
                        <Bar
                          key={status}
                          dataKey={status}
                          name={status}
                          stackId={chartDimension === 'jenis' ? 'jenis' : 'absence'}
                          fill={STATUS_COLORS[status]}
                          radius={chartDimension === 'jenis' ? [4, 4, 0, 0] : [2, 2, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-xs text-[#6B675F] dark:text-[#A09C92]">
                <div className="flex flex-wrap items-center gap-4">
                  {activeStatusesToPlot.map((status) => (
                    <span
                      key={status}
                      className="inline-flex items-center gap-1.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: STATUS_COLORS[status] }}
                      />
                      {status}
                    </span>
                  ))}
                </div>
                <span className="font-mono text-[11px] tabular-nums">
                  Arahkan kursor pada grafik untuk detail Bulan, Siswa, Jenis, dan Kelas
                </span>
              </div>
            </>
          )}
        </section>
      )}

      {/* Guru / Admin Monthly Add Form */}
      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <CalendarCheck2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              Input Ketidakhadiran Bulanan ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Bulan</label>
              <input
                type="month"
                required
                value={formState.bulan}
                onChange={(e) => setFormState({ ...formState, bulan: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Siswa</label>
              <input
                type="text"
                required
                list="attendance-students-list"
                value={formState.namaSiswa}
                onChange={(e) => handleStudentNameChange(e.target.value, 'add')}
                placeholder="Nama lengkap siswa (otomatis terhubung Data Siswa)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
              <datalist id="attendance-students-list">
                {studentSuggestions.map((s) => (
                  <option key={s.id} value={s.nama}>
                    {s.kelas} · {s.nis}
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
              <select
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jenis Ketidakhadiran
              </label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as AttendanceStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {ABSENCE_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jumlah Hari</label>
              <input
                type="number"
                min={1}
                max={31}
                required
                value={formState.jumlahHari}
                onChange={(e) =>
                  setFormState({ ...formState, jumlahHari: Number(e.target.value) || 1 })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Dicatat Oleh</label>
              <input
                type="text"
                value={formState.dicatatOleh}
                onChange={(e) => setFormState({ ...formState, dicatatOleh: e.target.value })}
                placeholder="Wali Kelas / Guru Piket"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Keterangan</label>
              <input
                type="text"
                value={formState.keterangan}
                onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                placeholder="Detail surat izin/sakit atau catatan bulanan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tindak Lanjut</label>
              <input
                type="text"
                value={formState.tindakLanjut}
                onChange={(e) => setFormState({ ...formState, tindakLanjut: e.target.value })}
                placeholder="Konfirmasi orang tua / materi susulan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Catatan Bulanan'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar (Bulan, Kelas, Siswa, Jenis Ketidakhadiran) */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, keterangan, atau pencatat..."
            className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Bulan"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m === 'Semua' ? 'Bulan: Semua' : formatBulan(m)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Kelas"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setStudentFilter('Semua');
            }}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kelas: Semua' : `Kelas ${c}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Siswa"
            value={studentFilter}
            onChange={(e) => setStudentFilter(e.target.value)}
            className="max-w-[190px] rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {studentFilterOptions.map((name) => (
              <option key={name} value={name}>
                {name === 'Semua' ? 'Siswa: Semua' : name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jenis Ketidakhadiran"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Semua' | AttendanceStatus)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                {s === 'Semua' ? 'Jenis: Semua' : s}
              </option>
            ))}
          </select>

          {(search ||
            monthFilter !== 'Semua' ||
            classFilter !== 'Semua' ||
            studentFilter !== 'Semua' ||
            statusFilter !== 'Semua') && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-3 py-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Attendance Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
          <thead>
            <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
              <th className="px-4 py-3 print:px-2.5 print:py-2">Bulan</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Siswa &amp; Kelas</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Jenis Ketidakhadiran</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Jumlah Hari</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Keterangan &amp; Tindak Lanjut</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Dicatat Oleh</th>
              <th className="px-4 py-3 text-right print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                  Belum ada catatan ketidakhadiran bulanan yang sesuai dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const isEditing = editingId === item.id;
                const monthKey = getRecordMonth(item);
                const days = getRecordDays(item);
                return (
                  <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid">
                    {isEditing ? (
                      <>
                        <td className="px-3 py-2">
                          <input
                            type="month"
                            value={editState.bulan}
                            onChange={(e) => setEditState({ ...editState, bulan: e.target.value })}
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            list="attendance-students-list"
                            value={editState.namaSiswa}
                            onChange={(e) => handleStudentNameChange(e.target.value, 'edit')}
                            className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                          <select
                            value={editState.kelas}
                            onChange={(e) => setEditState({ ...editState, kelas: e.target.value })}
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {CLASSES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={editState.status}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                status: e.target.value as AttendanceStatus,
                              })
                            }
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {ABSENCE_TYPES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={1}
                            max={31}
                            value={editState.jumlahHari}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                jumlahHari: Number(e.target.value) || 1,
                              })
                            }
                            className="w-20 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs tabular-nums"
                          />
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.keterangan}
                            onChange={(e) =>
                              setEditState({ ...editState, keterangan: e.target.value })
                            }
                            placeholder="Keterangan"
                            className="w-full min-w-[150px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={editState.tindakLanjut}
                            onChange={(e) =>
                              setEditState({ ...editState, tindakLanjut: e.target.value })
                            }
                            placeholder="Tindak lanjut"
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={editState.dicatatOleh}
                            onChange={(e) =>
                              setEditState({ ...editState, dicatatOleh: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap print:hidden">
                          <button
                            type="button"
                            onClick={() => saveEdit(item.id)}
                            className="mr-1 rounded p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/65"
                            title="Simpan perubahan"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                            title="Batal"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3 whitespace-nowrap print:px-2.5 print:py-2">
                          <p className="font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                            {formatBulan(monthKey)}
                          </p>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{item.namaSiswa}</p>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                            {item.kelas}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap print:px-2.5 print:py-2">
                          <span className={`text-xs font-semibold ${getStatusColor(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums print:px-2.5 print:py-2">
                          {days} hari
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs text-[#1C1B18] dark:text-[#F3F2EE]">{item.keterangan || '—'}</p>
                          {item.tindakLanjut && item.tindakLanjut !== 'Tidak ada' && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                              Tindak lanjut: {item.tindakLanjut}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] print:px-2.5 print:py-2">
                          {item.dicatatOleh}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                          {onOpenStudentProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenStudentProfile(item.namaSiswa)}
                              className="mr-1.5 inline-flex items-center gap-1 rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                              title="Buka Profil Siswa"
                            >
                              <ContactRound className="h-3 w-3" />
                              Profil
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                            title="Sunting ketidakhadiran"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(item.id)}
                            className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                            title="Hapus ketidakhadiran"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
