import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  ContactRound,
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  DisciplineStatus,
  DisciplineType,
  NotificationType,
  PortalSettings,
  StudentDisciplineItem,
  StudentItem,
  UserRole,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';
import { exportDisciplineToCsv, formatTanggal } from '../utils/formatters';
import { downloadDisciplineFormat, parseDisciplineCsv } from '../utils/formatTemplates';

interface StudentDisciplineViewProps {
  settings: PortalSettings;
  selectedPeriod: AcademicPeriod;
  records: StudentDisciplineItem[];
  students?: StudentItem[];
  role: UserRole;
  onAddRecord: (payload: Omit<StudentDisciplineItem, 'id'>) => Promise<void>;
  onUpdateRecord: (id: string, patch: Partial<StudentDisciplineItem>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onSaveSettings: (patch: Partial<PortalSettings>) => Promise<void>;
  onBroadcastNotification: (payload: {
    judul: string;
    pesan: string;
    tipe: NotificationType;
    targetAudience: string;
    penting: boolean;
  }) => Promise<void>;
  onOpenStudentProfile?: (studentName: string) => void;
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

const DISCIPLINE_TYPES: ('Semua' | DisciplineType)[] = [
  'Semua',
  'Apresiasi / Poin Positif',
  'Pembinaan Ringan',
  'Pembinaan Sedang',
  'Pembinaan Khusus',
];

const DISCIPLINE_STATUSES: ('Semua' | DisciplineStatus)[] = [
  'Semua',
  'Tercatat',
  'Dalam Pemantauan',
  'Selesai Dibina',
];

export function StudentDisciplineView({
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
}: StudentDisciplineViewProps) {
  const isAdmin = role === 'admin';
  const canManage = isAdmin || role === 'guru';

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [typeFilter, setTypeFilter] = useState<'Semua' | DisciplineType>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | DisciplineStatus>('Semua');

  const todayKey = new Date().toISOString().slice(0, 10);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reminderSentFeedback, setReminderSentFeedback] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'delete'; item: StudentDisciplineItem }
    | { kind: 'status'; item: StudentDisciplineItem; nextStatus: DisciplineStatus }
    | { kind: 'policy' }
    | { kind: 'broadcast' }
    | null
  >(null);

  const [formState, setFormState] = useState({
    tanggal: todayKey,
    namaSiswa: '',
    kelas: '10 X',
    kategori: 'Adab & Ibadah Pagi',
    jenis: 'Apresiasi / Poin Positif' as DisciplineType,
    poin: '10',
    pelapor: '',
    deskripsi: '',
    tindakLanjut: '',
    status: 'Tercatat' as DisciplineStatus,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    tanggal: '',
    namaSiswa: '',
    kelas: '10 X',
    kategori: '',
    jenis: 'Apresiasi / Poin Positif' as DisciplineType,
    poin: '10',
    pelapor: '',
    deskripsi: '',
    tindakLanjut: '',
    status: 'Tercatat' as DisciplineStatus,
  });

  const [adminPolicyNote, setAdminPolicyNote] = useState(
    settings.disciplineTargetNote ||
      'Pedoman tata tertib SMA Islam Alam dan Sains Al-Jannah: mengedepankan apresiasi poin keteladanan serta pembinaan kedisiplinan yang mendidik, terukur, dan tersinkron ke Profil Siswa.'
  );
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policySaved, setPolicySaved] = useState(false);

  useEffect(() => {
    if (settings.disciplineTargetNote) {
      setAdminPolicyNote(settings.disciplineTargetNote);
    }
  }, [settings.disciplineTargetNote]);

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(
        [...records.map((r) => r.kelas), ...students.map((s) => s.kelas)].filter(
          (c) => c && !CLASSES.includes(c)
        )
      )
    ).sort();
    return ['Semua', ...CLASSES, ...extras];
  }, [records, students]);

  const studentNames = useMemo(() => {
    return Array.from(new Set(students.map((s) => s.nama))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => (classFilter === 'Semua' ? true : r.kelas === classFilter))
      .filter((r) => (typeFilter === 'Semua' ? true : r.jenis === typeFilter))
      .filter((r) => (statusFilter === 'Semua' ? true : r.status === statusFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.namaSiswa.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.kategori.toLowerCase().includes(q) ||
          r.pelapor.toLowerCase().includes(q) ||
          r.deskripsi.toLowerCase().includes(q) ||
          r.tindakLanjut.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [records, search, classFilter, typeFilter, statusFilter]);

  const summary = useMemo(() => {
    const total = filtered.length;
    const positiveCount = filtered.filter((r) => r.jenis === 'Apresiasi / Poin Positif').length;
    const coachingCount = filtered.filter((r) => r.jenis !== 'Apresiasi / Poin Positif').length;
    const monitoringCount = filtered.filter((r) => r.status === 'Dalam Pemantauan').length;
    const netPoints = filtered.reduce((acc, r) => acc + Number(r.poin || 0), 0);
    return { total, positiveCount, coachingCount, monitoringCount, netPoints };
  }, [filtered]);

  const classBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; positive: number; monitoring: number; net: number }>();
    for (const r of records) {
      const prev = map.get(r.kelas) || { total: 0, positive: 0, monitoring: 0, net: 0 };
      map.set(r.kelas, {
        total: prev.total + 1,
        positive: prev.positive + (r.jenis === 'Apresiasi / Poin Positif' ? 1 : 0),
        monitoring: prev.monitoring + (r.status === 'Dalam Pemantauan' ? 1 : 0),
        net: prev.net + Number(r.poin || 0),
      });
    }
    return Array.from(map.entries()).map(([kelas, stats]) => ({
      kelas,
      ...stats,
    }));
  }, [records]);

  function resetFilters() {
    setSearch('');
    setClassFilter('Semua');
    setTypeFilter('Semua');
    setStatusFilter('Semua');
  }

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

  function normalizeSignedPoints(raw: string | number, jenis: DisciplineType): number {
    const num = Math.abs(Number(raw) || 0);
    return jenis === 'Apresiasi / Poin Positif' ? num : -num;
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaSiswa.trim() || !formState.kategori.trim()) return;
    setSubmitting(true);
    try {
      await onAddRecord({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        tanggal: formState.tanggal || todayKey,
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas,
        kategori: formState.kategori.trim(),
        jenis: formState.jenis,
        poin: normalizeSignedPoints(formState.poin, formState.jenis),
        pelapor: formState.pelapor.trim() || 'Wali Kelas / Guru Piket',
        deskripsi: formState.deskripsi.trim(),
        tindakLanjut: formState.tindakLanjut.trim(),
        status: formState.status,
      });
      setFormState((prev) => ({
        ...prev,
        namaSiswa: '',
        deskripsi: '',
        tindakLanjut: '',
      }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: StudentDisciplineItem) {
    setEditingId(item.id);
    setEditState({
      tanggal: item.tanggal,
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      kategori: item.kategori,
      jenis: item.jenis,
      poin: String(Math.abs(item.poin)),
      pelapor: item.pelapor,
      deskripsi: item.deskripsi,
      tindakLanjut: item.tindakLanjut,
      status: item.status,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaSiswa.trim() || !editState.kategori.trim()) return;
    await onUpdateRecord(id, {
      tanggal: editState.tanggal || todayKey,
      namaSiswa: editState.namaSiswa.trim(),
      kelas: editState.kelas,
      kategori: editState.kategori.trim(),
      jenis: editState.jenis,
      poin: normalizeSignedPoints(editState.poin, editState.jenis),
      pelapor: editState.pelapor.trim() || 'Wali Kelas / Guru Piket',
      deskripsi: editState.deskripsi.trim(),
      tindakLanjut: editState.tindakLanjut.trim(),
      status: editState.status,
    });
    setEditingId(null);
  }

  function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setPendingConfirm({ kind: 'policy' });
  }

  function handleBroadcastDisciplineReminder() {
    if (!canManage) return;
    setPendingConfirm({ kind: 'broadcast' });
  }

  async function executePendingConfirm() {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      if (pendingConfirm.kind === 'delete') {
        if (!canManage) return;
        await onDeleteRecord(pendingConfirm.item.id);
      } else if (pendingConfirm.kind === 'status') {
        if (!canManage) return;
        await onUpdateRecord(pendingConfirm.item.id, { status: pendingConfirm.nextStatus });
      } else if (pendingConfirm.kind === 'policy') {
        if (!isAdmin) return;
        setSavingPolicy(true);
        setPolicySaved(false);
        try {
          await onSaveSettings({ disciplineTargetNote: adminPolicyNote.trim() });
          setPolicySaved(true);
          window.setTimeout(() => setPolicySaved(false), 3000);
        } finally {
          setSavingPolicy(false);
        }
      } else if (pendingConfirm.kind === 'broadcast') {
        if (!canManage) return;
        await onBroadcastNotification({
          judul: 'Pengingat Kedisiplinan & Tata Tertib Siswa',
          pesan: `Mohon seluruh wali kelas dan siswa menjaga ketertiban hadir tepat waktu, adab harian, serta menindaklanjuti ${summary.monitoringCount} catatan dalam pemantauan semester ${selectedPeriod.semester}.`,
          tipe: 'pengingat',
          targetAudience: 'Guru & Warga Sekolah',
          penting: true,
        });
        setReminderSentFeedback(true);
        window.setTimeout(() => setReminderSentFeedback(false), 3500);
      }
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  function getTypeAccent(jenis: DisciplineType): string {
    if (jenis === 'Apresiasi / Poin Positif') return 'text-emerald-700 dark:text-emerald-400';
    if (jenis === 'Pembinaan Ringan') return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400';
  }

  const headingMeta = isAdmin
    ? {
        eyebrow: 'Konsol Tata Tertib & Kedisiplinan (Admin Sekolah)',
        title: 'Catatan Kedisiplinan Sekolah',
        desc: 'Pantau poin apresiasi dan catatan pembinaan seluruh kelas, tetapkan pedoman kedisiplinan sekolah, dan sinkronkan langsung ke Profil Siswa.',
      }
    : {
        eyebrow: 'Panel Wali Kelas & Guru Piket (Akun Guru)',
        title: 'Catatan Kedisiplinan Siswa',
        desc: 'Catat poin keteladanan maupun pembinaan kedisiplinan siswa, impor format CSV, cetak rekap terfilter, dan tinjau langsung pada Profil Siswa.',
      };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      <datalist id="discipline-students-list">
        {studentNames.map((nama) => (
          <option key={nama} value={nama} />
        ))}
      </datalist>

      {/* Dedicated Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
              {settings.schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
              REKAP CATATAN KEDISIPLINAN SISWA
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              TA {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              {summary.total} catatan · Poin Bersih{' '}
              {summary.netPoints > 0 ? `+${summary.netPoints}` : summary.netPoints}
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Jenis:</strong> {typeFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Status:</strong> {statusFilter}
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

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBroadcastDisciplineReminder}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#BFE0DA] dark:border-teal-800/80 bg-[#F2F9F7] dark:bg-teal-950/45 px-3.5 py-2 text-xs font-medium text-teal-900 dark:text-teal-200 hover:bg-[#E4F4EF] dark:hover:bg-teal-950/75 whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5" />
              {reminderSentFeedback ? 'Pengingat Terkirim' : 'Kirim Pengingat Kedisiplinan'}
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
                exportDisciplineToCsv(
                  filtered,
                  `catatan-kedisiplinan-${selectedPeriod.tahunAjaran.replace('/', '-')}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV
            </button>

            <FormatToolbar
              onDownloadFormat={() => downloadDisciplineFormat(selectedPeriod)}
              onImportFile={async (file) => {
                const items = await parseDisciplineCsv(file, selectedPeriod);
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
              Catat Kedisiplinan
            </button>
          </div>
        )}
      </div>

      {/* KPI Summary Cards + Admin Governance Panel */}
      <section className="space-y-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Total Catatan Kedisiplinan</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {summary.total}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Apresiasi / Poin Positif</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {summary.positiveCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Pembinaan / Pemantauan</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              {summary.coachingCount}{' '}
              <span className="text-xs font-normal text-[#6B675F] dark:text-[#A09C92]">
                ({summary.monitoringCount} dipantau)
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Akumulasi Poin Bersih</p>
            <p
              className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                summary.netPoints >= 0 ? 'text-teal-700 dark:text-teal-400' : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {summary.netPoints > 0 ? `+${summary.netPoints}` : summary.netPoints}
            </p>
          </div>
        </div>

        {/* Guru quick guideline */}
        {!isAdmin && (
          <div className="rounded-xl border border-[#E9D8B4] dark:border-amber-800/80 bg-[#FCF8EE] dark:bg-amber-950/40 p-4 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
            <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Pedoman Kedisiplinan Sekolah: </span>
            {adminPolicyNote}
          </div>
        )}

        {/* Admin-Exclusive Governance: Policy + Class Breakdown */}
        {isAdmin && (
          <div className="grid gap-4 lg:grid-cols-12">
            <form
              onSubmit={handleSavePolicy}
              className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-3 lg:col-span-6"
            >
              <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <Target className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  Pedoman Kedisiplinan Sekolah (Admin)
                </h2>
                {policySaved && (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Tersimpan</span>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Catatan Kebijakan Tata Tertib &amp; Poin Kedisiplinan
                </label>
                <textarea
                  rows={3}
                  value={adminPolicyNote}
                  onChange={(e) => setAdminPolicyNote(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                >
                  {savingPolicy ? 'Menyimpan...' : 'Simpan Pedoman Kedisiplinan'}
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 lg:col-span-6">
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <ShieldAlert className="h-4 w-4 text-[#4A4740] dark:text-[#D5D2CA]" />
                  Rekap Kedisiplinan per Kelas (Admin)
                </h2>
              </div>
              {classBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Belum ada catatan kedisiplinan pada periode ini.
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {classBreakdown.map((item) => (
                    <div
                      key={item.kelas}
                      className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {item.kelas}
                        </span>
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums ${
                            item.net >= 0 ? 'text-teal-800 dark:text-teal-300' : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {item.net > 0 ? `+${item.net}` : item.net} poin
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                        {item.total} catatan · {item.monitoring} dipantau
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Guru / Admin Add Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <ShieldAlert className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              Input Catatan Kedisiplinan ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal</label>
              <input
                type="date"
                required
                value={formState.tanggal}
                onChange={(e) => setFormState({ ...formState, tanggal: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Siswa (Tersinkron ke Data &amp; Profil Siswa)
              </label>
              <input
                type="text"
                list="discipline-students-list"
                required
                value={formState.namaSiswa}
                onChange={(e) => handleStudentNameChange(e.target.value, 'add')}
                placeholder="Ketik atau pilih nama siswa..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
              <select
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {classOptions
                  .filter((c) => c !== 'Semua')
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kategori Kedisiplinan
              </label>
              <input
                type="text"
                required
                value={formState.kategori}
                onChange={(e) => setFormState({ ...formState, kategori: e.target.value })}
                placeholder="Misal: Adab & Ibadah Pagi"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jenis Catatan</label>
              <select
                value={formState.jenis}
                onChange={(e) =>
                  setFormState({ ...formState, jenis: e.target.value as DisciplineType })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {DISCIPLINE_TYPES.filter((t) => t !== 'Semua').map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Besar Poin ({formState.jenis === 'Apresiasi / Poin Positif' ? '+' : '−'})
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={formState.poin}
                onChange={(e) => setFormState({ ...formState, poin: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as DisciplineStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {DISCIPLINE_STATUSES.filter((s) => s !== 'Semua').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Deskripsi Kejadian / Apresiasi
              </label>
              <input
                type="text"
                value={formState.deskripsi}
                onChange={(e) => setFormState({ ...formState, deskripsi: e.target.value })}
                placeholder="Uraian singkat perilaku atau apresiasi"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tindak Lanjut</label>
              <input
                type="text"
                value={formState.tindakLanjut}
                onChange={(e) => setFormState({ ...formState, tindakLanjut: e.target.value })}
                placeholder="Langkah pembinaan / catatan wali"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Pelapor</label>
              <input
                type="text"
                value={formState.pelapor}
                onChange={(e) => setFormState({ ...formState, pelapor: e.target.value })}
                placeholder="Wali Kelas / Guru Piket"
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
              {submitting ? 'Menyimpan...' : 'Simpan Catatan Kedisiplinan'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, kategori, deskripsi, atau pelapor..."
            className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Kelas Kedisiplinan"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kelas: Semua' : `Kelas ${c}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jenis Kedisiplinan"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'Semua' | DisciplineType)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {DISCIPLINE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === 'Semua' ? 'Jenis: Semua' : t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Kedisiplinan"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Semua' | DisciplineStatus)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {DISCIPLINE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'Semua' ? 'Status: Semua' : s}
              </option>
            ))}
          </select>

          {(search ||
            classFilter !== 'Semua' ||
            typeFilter !== 'Semua' ||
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

      {/* Discipline Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
        <table className="w-full min-w-[940px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
          <thead>
            <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
              <th className="px-4 py-3 print:px-2.5 print:py-2">Tanggal &amp; Pelapor</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Siswa &amp; Kelas</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Kategori &amp; Jenis</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Poin</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Deskripsi &amp; Tindak Lanjut</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Status</th>
              <th className="px-4 py-3 text-right print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                  Belum ada catatan kedisiplinan siswa yang sesuai dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid">
                    {isEditing ? (
                      <>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="date"
                            value={editState.tanggal}
                            onChange={(e) =>
                              setEditState({ ...editState, tanggal: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                          />
                          <input
                            type="text"
                            value={editState.pelapor}
                            onChange={(e) =>
                              setEditState({ ...editState, pelapor: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            list="discipline-students-list"
                            value={editState.namaSiswa}
                            onChange={(e) => handleStudentNameChange(e.target.value, 'edit')}
                            className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                          <select
                            value={editState.kelas}
                            onChange={(e) =>
                              setEditState({ ...editState, kelas: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {classOptions
                              .filter((c) => c !== 'Semua')
                              .map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.kategori}
                            onChange={(e) =>
                              setEditState({ ...editState, kategori: e.target.value })
                            }
                            className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                          <select
                            value={editState.jenis}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                jenis: e.target.value as DisciplineType,
                              })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {DISCIPLINE_TYPES.filter((t) => t !== 'Semua').map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={editState.poin}
                            onChange={(e) =>
                              setEditState({ ...editState, poin: e.target.value })
                            }
                            className="w-16 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.deskripsi}
                            onChange={(e) =>
                              setEditState({ ...editState, deskripsi: e.target.value })
                            }
                            placeholder="Deskripsi"
                            className="w-full min-w-[180px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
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
                          <select
                            value={editState.status}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                status: e.target.value as DisciplineStatus,
                              })
                            }
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {DISCIPLINE_STATUSES.filter((s) => s !== 'Semua').map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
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
                            {formatTanggal(item.tanggal)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{item.pelapor}</p>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{item.namaSiswa}</p>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                            {item.kelas}
                          </p>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.kategori}</p>
                          <p className={`mt-0.5 text-[11px] font-semibold ${getTypeAccent(item.jenis)}`}>
                            {item.jenis}
                          </p>
                        </td>
                        <td
                          className={`px-4 py-3 font-mono text-xs font-bold whitespace-nowrap tabular-nums print:px-2.5 print:py-2 ${
                            item.poin >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {item.poin > 0 ? `+${item.poin}` : item.poin}
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">{item.deskripsi || '—'}</p>
                          {item.tindakLanjut && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                              Tindak lanjut: {item.tindakLanjut}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap print:px-2.5 print:py-2">
                          {canManage ? (
                            <>
                              <select
                                aria-label={`Status kedisiplinan ${item.namaSiswa}`}
                                value={item.status}
                                onChange={(e) => {
                                  const nextStatus = e.target.value as DisciplineStatus;
                                  if (nextStatus === item.status) return;
                                  setPendingConfirm({
                                    kind: 'status',
                                    item,
                                    nextStatus,
                                  });
                                }}
                                className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:hidden"
                              >
                                {DISCIPLINE_STATUSES.filter((s) => s !== 'Semua').map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                              <span className="hidden print:inline text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                {item.status}
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {item.status}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                          {canManage && onOpenStudentProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenStudentProfile(item.namaSiswa)}
                              className="mr-1.5 inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                              title="Buka Profil Siswa terpadu"
                            >
                              <ContactRound className="h-3 w-3" />
                              Profil
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting catatan kedisiplinan"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingConfirm({ kind: 'delete', item })}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus catatan kedisiplinan"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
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

      <PrintConfidentialityFooter
        schoolName={settings.schoolName}
        moduleLabel="Catatan Kedisiplinan Siswa"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} · Semester ${selectedPeriod.semester}`}
      />

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        tone={
          pendingConfirm?.kind === 'delete'
            ? 'danger'
            : pendingConfirm?.kind === 'status'
              ? 'warning'
              : 'primary'
        }
        busy={confirmBusy}
        title={
          pendingConfirm?.kind === 'delete'
            ? 'Hapus Catatan Kedisiplinan'
            : pendingConfirm?.kind === 'status'
              ? 'Konfirmasi Ubah Status Pembinaan'
              : pendingConfirm?.kind === 'policy'
                ? 'Simpan Pedoman Kedisiplinan Sekolah'
                : 'Kirim Pengingat Kedisiplinan'
        }
        description={
          pendingConfirm?.kind === 'delete'
            ? `Catatan kedisiplinan untuk ${pendingConfirm.item.namaSiswa} (${pendingConfirm.item.kategori}) akan dihapus permanen.`
            : pendingConfirm?.kind === 'status'
              ? `Ubah status pembinaan ${pendingConfirm.item.namaSiswa} dari "${pendingConfirm.item.status}" menjadi "${pendingConfirm.nextStatus}"?`
              : pendingConfirm?.kind === 'policy'
                ? 'Perubahan pedoman tata tertib akan langsung tampil di panel guru dan pimpinan sekolah.'
                : 'Pengingat kedisiplinan akan dikirimkan ke papan notifikasi portal untuk wali kelas dan warga sekolah.'
        }
        confirmLabel={
          pendingConfirm?.kind === 'delete'
            ? 'Ya, Hapus Catatan'
            : pendingConfirm?.kind === 'status'
              ? 'Ya, Ubah Status'
              : pendingConfirm?.kind === 'policy'
                ? 'Simpan Pedoman'
                : 'Kirim Pengingat'
        }
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={executePendingConfirm}
      />
    </div>
  );
}
