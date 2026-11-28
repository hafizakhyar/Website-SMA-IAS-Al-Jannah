import { useEffect, useMemo, useState } from 'react';
import {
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
  Target,
  Trash2,
  X,
} from 'lucide-react';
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
import { exportAttendanceToCsv, formatTanggal } from '../utils/formatters';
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

const STATUSES: ('Semua' | AttendanceStatus)[] = [
  'Semua',
  'Hadir',
  'Sakit',
  'Izin',
  'Alpa',
  'Dispensasi',
];

export function StudentAttendanceView({
  settings,
  selectedPeriod,
  records,
  students = [],
  role,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onSaveSettings,
  onBroadcastNotification,
  onOpenStudentProfile,
}: StudentAttendanceViewProps) {
  const isAdmin = role === 'admin';
  const canManage = isAdmin || role === 'guru';

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | AttendanceStatus>('Semua');
  const [dateFilter, setDateFilter] = useState<string>('');

  const todayKey = new Date().toISOString().slice(0, 10);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reminderSentFeedback, setReminderSentFeedback] = useState(false);

  const [formState, setFormState] = useState({
    tanggal: todayKey,
    namaSiswa: '',
    kelas: '10 X',
    status: 'Hadir' as AttendanceStatus,
    sesi: 'Apel Pagi & Jam Ke-1–8',
    waktuCatat: '07:15 WIB',
    dicatatOleh: '',
    keterangan: '',
    tindakLanjut: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    tanggal: '',
    namaSiswa: '',
    kelas: '10 X',
    status: 'Hadir' as AttendanceStatus,
    sesi: '',
    waktuCatat: '',
    dicatatOleh: '',
    keterangan: '',
    tindakLanjut: '',
  });

  const [minPct, setMinPct] = useState<number>(settings.attendanceMinPct ?? 90);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policySaved, setPolicySaved] = useState(false);

  useEffect(() => {
    if (settings.attendanceMinPct !== undefined) {
      setMinPct(settings.attendanceMinPct);
    }
  }, [settings.attendanceMinPct]);

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(records.map((r) => r.kelas).filter((c) => !CLASSES.includes(c)))
    ).sort();
    return ['Semua', ...CLASSES, ...extras];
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
      .filter((r) => (classFilter === 'Semua' ? true : r.kelas === classFilter))
      .filter((r) => (statusFilter === 'Semua' ? true : r.status === statusFilter))
      .filter((r) => (dateFilter ? r.tanggal === dateFilter : true))
      .filter((r) => {
        if (!q) return true;
        return (
          r.namaSiswa.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.sesi.toLowerCase().includes(q) ||
          r.dicatatOleh.toLowerCase().includes(q) ||
          r.keterangan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [records, search, classFilter, statusFilter, dateFilter]);

  const summary = useMemo(() => {
    const total = filtered.length;
    const presentCount = filtered.filter(
      (r) => r.status === 'Hadir' || r.status === 'Dispensasi'
    ).length;
    const sickPermitCount = filtered.filter(
      (r) => r.status === 'Sakit' || r.status === 'Izin'
    ).length;
    const alpaCount = filtered.filter((r) => r.status === 'Alpa').length;
    const ratePct = total > 0 ? Math.round((presentCount / total) * 100) : 100;
    return { total, presentCount, sickPermitCount, alpaCount, ratePct };
  }, [filtered]);

  const classBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; present: number; alpa: number }>();
    for (const r of records) {
      const prev = map.get(r.kelas) || { total: 0, present: 0, alpa: 0 };
      const isPresent = r.status === 'Hadir' || r.status === 'Dispensasi' ? 1 : 0;
      map.set(r.kelas, {
        total: prev.total + 1,
        present: prev.present + isPresent,
        alpa: prev.alpa + (r.status === 'Alpa' ? 1 : 0),
      });
    }
    return Array.from(map.entries()).map(([kelas, stats]) => ({
      kelas,
      total: stats.total,
      alpa: stats.alpa,
      pctPresent: Math.round((stats.present / stats.total) * 100),
    }));
  }, [records]);

  function resetFilters() {
    setSearch('');
    setClassFilter('Semua');
    setStatusFilter('Semua');
    setDateFilter('');
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaSiswa.trim()) return;
    setSubmitting(true);
    try {
      await onAddRecord({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        tanggal: formState.tanggal || todayKey,
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas,
        status: formState.status,
        sesi: formState.sesi.trim() || 'Sesi Pagi',
        waktuCatat: formState.waktuCatat.trim() || '07:15 WIB',
        dicatatOleh: formState.dicatatOleh.trim() || 'Wali Kelas / Guru Piket',
        keterangan: formState.keterangan.trim(),
        tindakLanjut: formState.tindakLanjut.trim(),
      });
      setFormState((prev) => ({
        ...prev,
        namaSiswa: '',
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
      tanggal: item.tanggal,
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      status: item.status,
      sesi: item.sesi,
      waktuCatat: item.waktuCatat,
      dicatatOleh: item.dicatatOleh,
      keterangan: item.keterangan,
      tindakLanjut: item.tindakLanjut,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaSiswa.trim()) return;
    await onUpdateRecord(id, {
      ...editState,
      namaSiswa: editState.namaSiswa.trim(),
      sesi: editState.sesi.trim() || 'Sesi Pagi',
      waktuCatat: editState.waktuCatat.trim() || '07:15 WIB',
      dicatatOleh: editState.dicatatOleh.trim() || 'Wali Kelas / Guru Piket',
      keterangan: editState.keterangan.trim(),
      tindakLanjut: editState.tindakLanjut.trim(),
    });
    setEditingId(null);
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingPolicy(true);
    setPolicySaved(false);
    try {
      await onSaveSettings({
        attendanceMinPct: Math.max(50, Math.min(100, Number(minPct) || 90)),
      });
      setPolicySaved(true);
      window.setTimeout(() => setPolicySaved(false), 3000);
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleSendDisciplineReminder() {
    if (!canManage) return;
    await onBroadcastNotification({
      judul: 'Pengingat Kedisiplinan & Kehadiran Siswa',
      pesan: `Mohon seluruh wali kelas memantau presensi harian agar tingkat kehadiran siswa memenuhi standar minimal ${minPct}% pada semester ${selectedPeriod.semester}.`,
      tipe: 'pengingat',
      targetAudience: 'Guru & Wali Kelas',
      penting: true,
    });
    setReminderSentFeedback(true);
    window.setTimeout(() => setReminderSentFeedback(false), 3500);
  }

  function getStatusColor(status: AttendanceStatus): string {
    if (status === 'Hadir') return 'text-emerald-700';
    if (status === 'Dispensasi') return 'text-teal-700';
    if (status === 'Sakit' || status === 'Izin') return 'text-amber-700';
    return 'text-rose-700';
  }

  const headingMeta = isAdmin
    ? {
        eyebrow: 'Konsol Monitoring Presensi Sekolah (Admin Sekolah)',
        title: 'Data Kehadiran Sekolah',
        desc: 'Pantau persentase presensi lintas kelas, tetapkan ambang batas kehadiran minimal sekolah, dan tindak lanjuti ketidakhadiran siswa.',
      }
    : {
        eyebrow: 'Panel Presensi Wali Kelas & Guru Piket (Akun Guru)',
        title: 'Manajemen Data Kehadiran',
        desc: 'Catat presensi harian siswa (Hadir, Sakit, Izin, Alpa, Dispensasi), unggah rekap format CSV, dan cetak laporan kehadiran terfilter.',
      };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740]">
              {settings.schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18]">
              LAPORAN DATA KEHADIRAN SISWA
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740]">
            <p className="font-semibold text-[#1C1B18]">
              TA {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              {summary.total} catatan · Tingkat Kehadiran {summary.ratePct}%
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] pt-2 text-[11px] text-[#4A4740]">
          <span>
            <strong className="text-[#1C1B18]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Status:</strong> {statusFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Tanggal:</strong>{' '}
            {dateFilter ? formatTanggal(dateFilter) : 'Semua'}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F]">
            {headingMeta.eyebrow} · TA {selectedPeriod.tahunAjaran} ({selectedPeriod.semester})
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            {headingMeta.title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[#4A4740]">{headingMeta.desc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSendDisciplineReminder}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#BFE0DA] bg-[#F2F9F7] px-3.5 py-2 text-xs font-medium text-teal-900 hover:bg-[#E4F4EF] whitespace-nowrap shrink-0"
          >
            <Bell className="h-3.5 w-3.5" />
            {reminderSentFeedback ? 'Pengingat Terkirim' : 'Kirim Pengingat Presensi'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Rekap
          </button>

          <button
            type="button"
            onClick={() =>
              exportAttendanceToCsv(
                filtered,
                `kehadiran-siswa-${selectedPeriod.tahunAjaran.replace('/', '-')}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#33312C] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat Kehadiran
          </button>
        </div>
      </div>

      {/* KPI Summary Cards + Admin Governance Panel */}
      <section className="space-y-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
            <p className="text-xs font-medium text-[#6B675F]">Total Catatan Presensi</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] tabular-nums">
              {summary.total}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
            <p className="text-xs font-medium text-[#6B675F]">Tingkat Kehadiran</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {summary.ratePct}%
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
            <p className="text-xs font-medium text-[#6B675F]">Sakit & Izin</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {summary.sickPermitCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
            <p className="text-xs font-medium text-[#6B675F]">Alpa (Tanpa Keterangan)</p>
            <p className="mt-1 font-mono text-2xl font-bold text-rose-700 tabular-nums">
              {summary.alpaCount}
            </p>
          </div>
        </div>

        {/* Guru quick threshold indicator */}
        {!isAdmin && (
          <div className="rounded-xl border border-[#E9D8B4] bg-[#FCF8EE] p-4 text-xs leading-relaxed text-[#4A4740]">
            <span className="font-semibold text-[#1C1B18]">Standar Kehadiran Minimal Sekolah: </span>
            Setiap siswa diharapkan menjaga kehadiran minimal{' '}
            <span className="font-mono font-semibold text-[#1C1B18] tabular-nums">{minPct}%</span>{' '}
            pada semester berjalan. Segera catat tindak lanjut wali kelas apabila ada status Alpa.
          </div>
        )}

        {/* Admin-Exclusive Governance: Threshold Policy + Class Breakdown */}
        {isAdmin && (
          <div className="grid gap-4 lg:grid-cols-12">
            <form
              onSubmit={handleSavePolicy}
              className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-3 lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18]">
                  <Target className="h-4 w-4 text-teal-700" />
                  Standar Kehadiran Minimal (Admin)
                </h2>
                {policySaved && (
                  <span className="text-xs font-semibold text-emerald-700">Tersimpan</span>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B675F]">
                  Ambang Batas Kehadiran Minimal (%)
                </label>
                <div className="mt-1 flex items-center gap-3">
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={minPct}
                    onChange={(e) => setMinPct(Number(e.target.value))}
                    className="w-28 rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm font-semibold text-[#1C1B18] tabular-nums"
                  />
                  <span className="text-xs text-[#6B675F]">
                    Kelas di bawah {minPct}% ditandai perlu perhatian.
                  </span>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="rounded-md bg-[#1C1B18] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#33312C]"
                >
                  {savingPolicy ? 'Menyimpan...' : 'Simpan Standar Kehadiran'}
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 lg:col-span-7">
              <div className="border-b border-[#E7E5E0] pb-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18]">
                  <ClipboardList className="h-4 w-4 text-[#4A4740]" />
                  Rekap Kehadiran per Kelas (Admin)
                </h2>
              </div>
              {classBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6B675F]">
                  Belum ada catatan kehadiran pada periode ini.
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {classBreakdown.map((item) => {
                    const belowTarget = item.pctPresent < minPct;
                    return (
                      <div
                        key={item.kelas}
                        className={`rounded-lg border p-2.5 ${
                          belowTarget
                            ? 'border-amber-300 bg-[#FCF8EE]'
                            : 'border-[#E7E5E0] bg-[#FAF9F7]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-[#1C1B18]">
                            {item.kelas}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-semibold tabular-nums ${
                              belowTarget ? 'text-amber-800' : 'text-teal-800'
                            }`}
                          >
                            {item.pctPresent}% hadir
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-[#6B675F] tabular-nums">
                          {item.total} catatan · {item.alpa} alpa
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Guru / Admin Add Form */}
      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18]">
              <CalendarCheck2 className="h-4 w-4 text-teal-700" />
              Input Data Kehadiran ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] hover:text-[#1C1B18]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Tanggal</label>
              <input
                type="date"
                required
                value={formState.tanggal}
                onChange={(e) => setFormState({ ...formState, tanggal: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Nama Siswa</label>
              <input
                type="text"
                required
                list="attendance-students-list"
                value={formState.namaSiswa}
                onChange={(e) => handleStudentNameChange(e.target.value, 'add')}
                placeholder="Nama lengkap siswa (otomatis terhubung Data Siswa)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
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
              <label className="block text-xs font-medium text-[#6B675F]">Kelas</label>
              <select
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Status Kehadiran</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as AttendanceStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {STATUSES.filter((s) => s !== 'Semua').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">
                Sesi / Mata Pelajaran
              </label>
              <input
                type="text"
                value={formState.sesi}
                onChange={(e) => setFormState({ ...formState, sesi: e.target.value })}
                placeholder="Apel Pagi & Jam Ke-1–8"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Waktu Catat</label>
              <input
                type="text"
                value={formState.waktuCatat}
                onChange={(e) => setFormState({ ...formState, waktuCatat: e.target.value })}
                placeholder="07:15 WIB"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Dicatat Oleh</label>
              <input
                type="text"
                value={formState.dicatatOleh}
                onChange={(e) => setFormState({ ...formState, dicatatOleh: e.target.value })}
                placeholder="Wali Kelas / Guru Piket"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Keterangan</label>
              <input
                type="text"
                value={formState.keterangan}
                onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                placeholder="Detail surat izin/sakit atau catatan kehadiran"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Tindak Lanjut</label>
              <input
                type="text"
                value={formState.tindakLanjut}
                onChange={(e) => setFormState({ ...formState, tindakLanjut: e.target.value })}
                placeholder="Konfirmasi orang tua / materi susulan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Catatan Kehadiran'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E7E5E0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, sesi, guru pencatat, atau keterangan..."
            className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Kelas Kehadiran"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kelas: Semua' : `Kelas ${c}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Kehadiran"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Semua' | AttendanceStatus)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'Semua' ? 'Status: Semua' : s}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Filter Tanggal Kehadiran"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-1.5 font-mono text-xs font-medium text-[#1C1B18]"
          />

          {(search || classFilter !== 'Semua' || statusFilter !== 'Semua' || dateFilter) && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-[#E7E5E0] px-3 py-2 text-xs font-medium text-[#6B675F] hover:bg-[#F4F3F0] hover:text-[#1C1B18]"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Attendance Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] bg-white print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
        <table className="w-full min-w-[940px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
          <thead>
            <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] text-xs font-semibold text-[#4A4740]">
              <th className="px-4 py-3 print:px-2.5 print:py-2">Tanggal & Waktu</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Siswa & Kelas</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Status</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Sesi & Keterangan</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Dicatat & Tindak Lanjut</th>
              <th className="px-4 py-3 text-right print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#6B675F]">
                  Belum ada catatan kehadiran siswa yang sesuai dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-[#FAF9F7] break-inside-avoid">
                    {isEditing ? (
                      <>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="date"
                            value={editState.tanggal}
                            onChange={(e) =>
                              setEditState({ ...editState, tanggal: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
                          />
                          <input
                            type="text"
                            value={editState.waktuCatat}
                            onChange={(e) =>
                              setEditState({ ...editState, waktuCatat: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            list="attendance-students-list"
                            value={editState.namaSiswa}
                            onChange={(e) => handleStudentNameChange(e.target.value, 'edit')}
                            className="w-full min-w-[140px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                          <select
                            value={editState.kelas}
                            onChange={(e) =>
                              setEditState({ ...editState, kelas: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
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
                            className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                          >
                            {STATUSES.filter((s) => s !== 'Semua').map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.sesi}
                            onChange={(e) =>
                              setEditState({ ...editState, sesi: e.target.value })
                            }
                            className="w-full min-w-[150px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={editState.keterangan}
                            onChange={(e) =>
                              setEditState({ ...editState, keterangan: e.target.value })
                            }
                            placeholder="Keterangan"
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.dicatatOleh}
                            onChange={(e) =>
                              setEditState({ ...editState, dicatatOleh: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={editState.tindakLanjut}
                            onChange={(e) =>
                              setEditState({ ...editState, tindakLanjut: e.target.value })
                            }
                            placeholder="Tindak lanjut"
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap print:hidden">
                          <button
                            type="button"
                            onClick={() => saveEdit(item.id)}
                            className="mr-1 rounded p-1.5 text-emerald-700 hover:bg-emerald-50"
                            title="Simpan perubahan"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded p-1.5 text-[#6B675F] hover:bg-[#F4F3F0]"
                            title="Batal"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3 whitespace-nowrap print:px-2.5 print:py-2">
                          <p className="font-mono text-xs font-semibold text-[#1C1B18] tabular-nums">
                            {formatTanggal(item.tanggal)}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] tabular-nums">
                            {item.waktuCatat}
                          </p>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="font-medium text-[#1C1B18]">{item.namaSiswa}</p>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#6B675F]">
                            {item.kelas}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap print:px-2.5 print:py-2">
                          <span className={`text-xs font-semibold ${getStatusColor(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs font-semibold text-[#1C1B18]">{item.sesi}</p>
                          {item.keterangan && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F]">{item.keterangan}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs text-[#4A4740]">{item.dicatatOleh}</p>
                          {item.tindakLanjut && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F]">
                              Tindak lanjut: {item.tindakLanjut}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                          {onOpenStudentProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenStudentProfile(item.namaSiswa)}
                              className="mr-1.5 inline-flex items-center gap-1 rounded border border-[#E7E5E0] bg-white px-2 py-1 text-[11px] font-medium text-teal-800 hover:bg-[#F4F3F0] whitespace-nowrap"
                              title="Buka Profil Siswa"
                            >
                              <ContactRound className="h-3 w-3" />
                              Profil
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="mr-1 rounded p-1.5 text-[#4A4740] hover:bg-[#F4F3F0]"
                            title="Sunting kehadiran"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(item.id)}
                            className="rounded p-1.5 text-rose-700 hover:bg-rose-50"
                            title="Hapus kehadiran"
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
