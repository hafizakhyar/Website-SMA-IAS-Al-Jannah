import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookMarked,
  Check,
  CheckCircle2,
  ContactRound,
  Download,
  HeartHandshake,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AcademicPeriod,
  NotificationType,
  PortalSettings,
  StudentItem,
  TahsinPredikat,
  TahsinProgram,
  TahsinTahfizItem,
  TahsinTargetStatus,
  UserRole,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportTahsinToCsv, formatTanggal } from '../utils/formatters';
import { downloadTahsinFormat, parseTahsinCsv } from '../utils/formatTemplates';

interface TahsinTahfizViewProps {
  settings: PortalSettings;
  selectedPeriod: AcademicPeriod;
  records: TahsinTahfizItem[];
  students?: StudentItem[];
  role: UserRole;
  onAddRecord: (payload: Omit<TahsinTahfizItem, 'id'>) => Promise<void>;
  onUpdateRecord: (id: string, patch: Partial<TahsinTahfizItem>) => Promise<void>;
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

const PROGRAMS: ('Semua' | TahsinProgram)[] = ['Semua', 'Tahsin', 'Tahfiz', 'Tahsin & Tahfiz'];
const PREDIKATS: TahsinPredikat[] = ['Mumtaz', 'Jayyid Jiddan', 'Jayyid', 'Perlu Bimbingan'];
const TARGET_STATUSES: ('Semua' | TahsinTargetStatus)[] = [
  'Semua',
  'Melampaui Target',
  'Sesuai Target',
  'Perlu Murajaah',
];

const MOTIVATIONAL_REMINDERS = [
  {
    quote:
      'Sebaik-baik kalian adalah orang yang mempelajari Al-Qur’an dan mengajarkannya. (HR. Bukhari)',
    tip: 'Luangkan 15 menit ba’da Subuh untuk tilawah dan muraja’ah sebelum pelajaran dimulai.',
  },
  {
    quote:
      'Bacalah Al-Qur’an, karena sesungguhnya ia akan datang pada hari kiamat sebagai pemberi syafaat bagi pembacanya. (HR. Muslim)',
    tip: 'Ulangi 3–5 ayat hafalan lama setiap selesai shalat fardhu agar hafalan tetap melekat kuat.',
  },
  {
    quote:
      'Orang yang mahir membaca Al-Qur’an kelak bersama para malaikat yang mulia lagi taat. (HR. Bukhari & Muslim)',
    tip: 'Perhatikan makharijul huruf dan panjang-pendek mad saat latihan tahsin hari ini.',
  },
  {
    quote:
      'Sesungguhnya Allah mengangkat derajat beberapa kaum dengan Kitab ini (Al-Qur’an). (HR. Muslim)',
    tip: 'Konsisten 5 ayat baru setiap hari berarti 150 ayat dalam sebulan. Mulai dengan niat ikhlas!',
  },
];

const DAILY_HABITS = [
  { id: 'tilawah-pagi', label: 'Tilawah minimal 1 halaman ba’da Subuh / pagi hari' },
  { id: 'murajaah-harian', label: 'Muraja’ah hafalan lama minimal 10 menit hari ini' },
  { id: 'tajwid-makhraj', label: 'Menyimak murottal & memperbaiki bacaan tahsin/tajwid' },
  { id: 'siap-setoran', label: 'Menyiapkan target setoran pekan ini bersama pembina' },
];

export function TahsinTahfizView({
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
}: TahsinTahfizViewProps) {
  const isSiswa = role === 'siswa';
  const isOrangTua = role === 'orangtua';
  const isGuru = role === 'guru' || role === 'staf';
  const isAdmin = role === 'admin';
  const canManage = isGuru || isAdmin;

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [programFilter, setProgramFilter] = useState<'Semua' | TahsinProgram>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | TahsinTargetStatus>('Semua');

  // Student / Parent personal record selector
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  // Student daily reminder quote rotation & daily checklist
  const [quoteIdx, setQuoteIdx] = useState(0);
  const todayKey = new Date().toISOString().slice(0, 10);
  const [checkedHabits, setCheckedHabits] = useState<Record<string, boolean>>(() => {
    try {
      const saved = window.localStorage.getItem(`al-jannah-tahsin-habit-${todayKey}`);
      return saved ? (JSON.parse(saved) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `al-jannah-tahsin-habit-${todayKey}`,
        JSON.stringify(checkedHabits)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [checkedHabits, todayKey]);

  // Guru / Admin Add Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reminderSentFeedback, setReminderSentFeedback] = useState(false);
  const [formState, setFormState] = useState({
    namaSiswa: '',
    kelas: '10 X',
    program: 'Tahsin & Tahfiz' as TahsinProgram,
    surahAtauJilid: '',
    juzTercapai: 1,
    predikat: 'Jayyid Jiddan' as TahsinPredikat,
    statusTarget: 'Sesuai Target' as TahsinTargetStatus,
    pembina: '',
    tanggalSetoran: todayKey,
    catatan: '',
  });

  // Guru / Admin Inline Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    namaSiswa: '',
    kelas: '',
    program: 'Tahsin & Tahfiz' as TahsinProgram,
    surahAtauJilid: '',
    juzTercapai: 1,
    predikat: 'Jayyid Jiddan' as TahsinPredikat,
    statusTarget: 'Sesuai Target' as TahsinTargetStatus,
    pembina: '',
    tanggalSetoran: '',
    catatan: '',
  });

  // Admin School Target & Reminder Settings
  const [adminQuote, setAdminQuote] = useState(
    settings.tahsinReminderQuote || MOTIVATIONAL_REMINDERS[0].quote
  );
  const [adminTargetNote, setAdminTargetNote] = useState(
    settings.tahsinTargetNote ||
      'Target standar SMA Islam Alam dan Sains Al-Jannah: minimal hafalan 1 Juz baru per tahun ajaran dan kelancaran bacaan sesuai kaidah tajwid.'
  );
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policySaved, setPolicySaved] = useState(false);

  useEffect(() => {
    if (settings.tahsinReminderQuote) setAdminQuote(settings.tahsinReminderQuote);
    if (settings.tahsinTargetNote) setAdminTargetNote(settings.tahsinTargetNote);
  }, [settings.tahsinReminderQuote, settings.tahsinTargetNote]);

  const activeStudentRecord = useMemo(() => {
    if (records.length === 0) return null;
    return records.find((r) => r.id === selectedStudentId) || records[0];
  }, [records, selectedStudentId]);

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
      .filter((r) => (programFilter === 'Semua' ? true : r.program === programFilter))
      .filter((r) => (statusFilter === 'Semua' ? true : r.statusTarget === statusFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.namaSiswa.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.surahAtauJilid.toLowerCase().includes(q) ||
          r.pembina.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggalSetoran.localeCompare(a.tanggalSetoran));
  }, [records, search, classFilter, programFilter, statusFilter]);

  const summary = useMemo(() => {
    const total = filtered.length;
    const avgJuz =
      total > 0
        ? (filtered.reduce((acc, r) => acc + Number(r.juzTercapai || 0), 0) / total).toFixed(1)
        : '0.0';
    const onTarget = filtered.filter(
      (r) => r.statusTarget === 'Melampaui Target' || r.statusTarget === 'Sesuai Target'
    ).length;
    const needMurajaah = filtered.filter((r) => r.statusTarget === 'Perlu Murajaah').length;
    return { total, avgJuz, onTarget, needMurajaah };
  }, [filtered]);

  // Admin per-class breakdown
  const classBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; totalJuz: number; onTarget: number }>();
    for (const r of records) {
      const prev = map.get(r.kelas) || { count: 0, totalJuz: 0, onTarget: 0 };
      const hit =
        r.statusTarget === 'Melampaui Target' || r.statusTarget === 'Sesuai Target' ? 1 : 0;
      map.set(r.kelas, {
        count: prev.count + 1,
        totalJuz: prev.totalJuz + Number(r.juzTercapai || 0),
        onTarget: prev.onTarget + hit,
      });
    }
    return Array.from(map.entries()).map(([kelas, stats]) => ({
      kelas,
      count: stats.count,
      avgJuz: (stats.totalJuz / stats.count).toFixed(1),
      pctOnTarget: Math.round((stats.onTarget / stats.count) * 100),
    }));
  }, [records]);

  const completedHabitCount = DAILY_HABITS.filter((h) => checkedHabits[h.id]).length;
  const activeReminder =
    quoteIdx === 0 && settings.tahsinReminderQuote
      ? {
          quote: settings.tahsinReminderQuote,
          tip:
            settings.tahsinTargetNote ||
            MOTIVATIONAL_REMINDERS[0].tip,
        }
      : MOTIVATIONAL_REMINDERS[quoteIdx % MOTIVATIONAL_REMINDERS.length];

  function toggleHabit(id: string) {
    setCheckedHabits((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function resetFilters() {
    setSearch('');
    setClassFilter('Semua');
    setProgramFilter('Semua');
    setStatusFilter('Semua');
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaSiswa.trim() || !formState.surahAtauJilid.trim()) return;
    setSubmitting(true);
    try {
      await onAddRecord({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas,
        program: formState.program,
        surahAtauJilid: formState.surahAtauJilid.trim(),
        juzTercapai: Math.max(0, Number(formState.juzTercapai) || 0),
        predikat: formState.predikat,
        statusTarget: formState.statusTarget,
        pembina: formState.pembina.trim() || 'Ustadz/Ustadzah Pembina',
        tanggalSetoran: formState.tanggalSetoran || todayKey,
        catatan: formState.catatan.trim(),
      });
      setFormState((prev) => ({
        ...prev,
        namaSiswa: '',
        surahAtauJilid: '',
        catatan: '',
      }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: TahsinTahfizItem) {
    setEditingId(item.id);
    setEditState({
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      program: item.program,
      surahAtauJilid: item.surahAtauJilid,
      juzTercapai: item.juzTercapai,
      predikat: item.predikat,
      statusTarget: item.statusTarget,
      pembina: item.pembina,
      tanggalSetoran: item.tanggalSetoran,
      catatan: item.catatan,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaSiswa.trim() || !editState.surahAtauJilid.trim()) return;
    await onUpdateRecord(id, {
      ...editState,
      namaSiswa: editState.namaSiswa.trim(),
      surahAtauJilid: editState.surahAtauJilid.trim(),
      juzTercapai: Math.max(0, Number(editState.juzTercapai) || 0),
      pembina: editState.pembina.trim() || 'Ustadz/Ustadzah Pembina',
      catatan: editState.catatan.trim(),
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
        tahsinReminderQuote: adminQuote.trim(),
        tahsinTargetNote: adminTargetNote.trim(),
      });
      setPolicySaved(true);
      window.setTimeout(() => setPolicySaved(false), 3000);
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleSendReminderToStudents() {
    if (!canManage) return;
    await onBroadcastNotification({
      judul: 'Pengingat Mengaji & Setoran Tahsin-Tahfiz Pekan Ini',
      pesan:
        'Ayo jaga tilawah harian dan siapkan muraja’ah hafalanmu sebelum jadwal setoran bersama pembina Al-Qur’an.',
      tipe: 'pengingat',
      targetAudience: 'Semua Siswa',
      penting: true,
    });
    setReminderSentFeedback(true);
    window.setTimeout(() => setReminderSentFeedback(false), 3500);
  }

  function getTargetStatusTextColor(status: TahsinTargetStatus): string {
    if (status === 'Melampaui Target') return 'text-emerald-700';
    if (status === 'Sesuai Target') return 'text-teal-700';
    return 'text-amber-700';
  }

  const roleHeadingMeta = isAdmin
    ? {
        eyebrow: 'Konsol Kurikulum Al-Qur’an (Admin Sekolah)',
        title: 'Data Tahfiz Sekolah',
        desc: 'Pantau rekap capaian seluruh kelas, kelola data setoran, dan atur pesan pengingat serta target hafalan resmi sekolah.',
      }
    : isGuru
      ? {
          eyebrow: 'Panel Pembina Al-Qur’an (Akun Guru)',
          title: 'Manajemen Data Tahfiz',
          desc: 'Catat perkembangan bacaan dan hafalan siswa, perbarui predikat kelancaran, kirim pengingat mengaji, dan cetak laporan pembinaan.',
        }
      : isOrangTua
        ? {
            eyebrow: 'Pantauan Orang Tua & Wali Murid',
            title: 'Data Tahfiz Putra-Putri',
            desc: 'Ikuti capaian setoran Al-Qur’an anak di sekolah beserta catatan ustadz/ustadzah pembina untuk pendampingan di rumah.',
          }
        : {
            eyebrow: 'Jurnal Ibadah & Hafalan (Akun Siswa)',
            title: 'Data Tahfiz Al-Qur’an',
            desc: 'Jaga semangat tilawah dan muraja’ah harianmu, pantau target juz semester ini, dan lihat progres teman seangkatan.',
          };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header (Guru / Admin) */}
      <div className="hidden border-b-2 border-[#1C1B18] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740]">
              {settings.schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18]">
              LAPORAN DATA TAHFIZ AL-QUR’AN
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740]">
            <p className="font-semibold text-[#1C1B18]">
              TA {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              {summary.total} data ditampilkan · Rata-rata {summary.avgJuz} Juz
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] pt-2 text-[11px] text-[#4A4740]">
          <span>
            <strong className="text-[#1C1B18]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Program:</strong> {programFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Status Target:</strong> {statusFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F]">
            {roleHeadingMeta.eyebrow} · TA {selectedPeriod.tahunAjaran} ({selectedPeriod.semester})
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            {roleHeadingMeta.title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[#4A4740]">{roleHeadingMeta.desc}</p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSendReminderToStudents}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#BFE0DA] bg-[#F2F9F7] px-3.5 py-2 text-xs font-medium text-teal-900 hover:bg-[#E4F4EF] whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5" />
              {reminderSentFeedback ? 'Pengingat Terkirim' : 'Kirim Pengingat Mengaji'}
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
                exportTahsinToCsv(
                  filtered,
                  `tahsin-tahfiz-${selectedPeriod.tahunAjaran.replace('/', '-')}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV
            </button>

            <FormatToolbar
              onDownloadFormat={() => downloadTahsinFormat(selectedPeriod)}
              onImportFile={async (file) => {
                const items = await parseTahsinCsv(file, selectedPeriod);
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
              Input Capaian
            </button>
          </div>
        )}
      </div>

      {/* ====================================================================
          VIEW 1: STUDENT VIEW — DAILY QURAN REMINDER + PERSONAL HABIT TRACKER
         ==================================================================== */}
      {isSiswa && (
        <section className="space-y-4 print:hidden">
          {/* Motivational Reminder Banner & Daily Checklist */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-xl border border-[#BFE0DA] bg-[#F2F9F7] p-5 lg:col-span-7">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-900">
                    <Sparkles className="h-4 w-4 text-teal-700" />
                    Pengingat Harian Mengaji & Menghafal Al-Qur’an
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuoteIdx((i) => i + 1)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#BFE0DA] bg-white px-2.5 py-1 text-[11px] font-medium text-teal-900 hover:bg-[#E7F5F1] whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Ganti Pesan
                  </button>
                </div>

                <blockquote className="mt-3 font-serif text-base font-semibold leading-relaxed text-[#1C1B18] sm:text-lg">
                  &ldquo;{activeReminder.quote}&rdquo;
                </blockquote>

                <div className="mt-3 rounded-lg border border-[#BFE0DA] bg-white/80 p-3 text-xs leading-relaxed text-[#2F4F48]">
                  <span className="font-semibold text-teal-900">Langkah Hari Ini: </span>
                  {activeReminder.tip}
                </div>
              </div>

              {activeStudentRecord && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#CBE6E0] pt-3 text-xs">
                  <span className="text-[#2F4F48]">
                    Pengingat Setoran Terdekat:{' '}
                    <strong className="text-[#1C1B18]">
                      {activeStudentRecord.statusTarget === 'Perlu Murajaah'
                        ? 'Jadwalkan muraja’ah ulang bersama pembina pekan ini'
                        : `Pertahankan setoran ${activeStudentRecord.program} (${activeStudentRecord.surahAtauJilid})`}
                    </strong>
                  </span>
                  <span
                    className={`font-semibold ${getTargetStatusTextColor(
                      activeStudentRecord.statusTarget
                    )}`}
                  >
                    {activeStudentRecord.statusTarget}
                  </span>
                </div>
              )}
            </div>

            {/* Interactive Daily Quran Checklist */}
            <div className="rounded-xl border border-[#E9D8B4] bg-[#FCF8EE] p-5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-xs font-semibold text-[#1C1B18]">
                  <CheckCircle2 className="h-4 w-4 text-amber-700" />
                  Target Mengaji Harianmu
                </h2>
                <span className="font-mono text-xs font-semibold text-amber-900 tabular-nums">
                  {completedHabitCount}/{DAILY_HABITS.length} selesai
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE5CD]">
                <div
                  className="h-full bg-teal-700 transition-all duration-300"
                  style={{
                    width: `${Math.round((completedHabitCount / DAILY_HABITS.length) * 100)}%`,
                  }}
                />
              </div>

              <div className="mt-3 space-y-2">
                {DAILY_HABITS.map((habit) => {
                  const done = Boolean(checkedHabits[habit.id]);
                  return (
                    <label
                      key={habit.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                        done
                          ? 'border-[#CBE6E0] bg-white text-[#6B675F]'
                          : 'border-[#E9D8B4] bg-white/80 text-[#1C1B18] hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleHabit(habit.id)}
                        className="mt-0.5 h-3.5 w-3.5 accent-teal-700"
                      />
                      <span className={done ? 'line-through' : ''}>{habit.label}</span>
                    </label>
                  );
                })}
              </div>

              <p className="mt-3 text-[11px] font-medium text-[#6B675F]">
                {completedHabitCount === DAILY_HABITS.length
                  ? 'MasyaAllah, target mengaji hari ini sudah tuntas. Istiqamah ya!'
                  : 'Centang setiap amalan yang sudah kamu kerjakan hari ini.'}
              </p>
            </div>
          </div>

          {/* Student Personal Record Highlight */}
          {activeStudentRecord && (
            <div className="rounded-xl border border-[#E7E5E0] bg-white p-5">
              <div className="flex flex-col justify-between gap-3 border-b border-[#E7E5E0] pb-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[11px] font-medium text-[#6B675F]">
                    Kartu Capaian Pribadi Siswa
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-[#1C1B18]">
                    {activeStudentRecord.namaSiswa} · Kelas {activeStudentRecord.kelas}
                  </h2>
                </div>
                <select
                  aria-label="Pilih Profil Siswa"
                  value={activeStudentRecord.id}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="rounded-md border border-[#D6D3CB] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#1C1B18]"
                >
                  {records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.namaSiswa} ({r.kelas})
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                  <p className="text-[11px] text-[#6B675F]">Total Hafalan</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#1C1B18] tabular-nums">
                    {activeStudentRecord.juzTercapai} Juz
                  </p>
                </div>
                <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                  <p className="text-[11px] text-[#6B675F]">Surah / Jilid Terakhir</p>
                  <p className="mt-1 text-sm font-semibold text-[#1C1B18]">
                    {activeStudentRecord.surahAtauJilid}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                  <p className="text-[11px] text-[#6B675F]">Predikat Bacaan</p>
                  <p className="mt-1 text-sm font-semibold text-teal-800">
                    {activeStudentRecord.predikat}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                  <p className="text-[11px] text-[#6B675F]">Pembina & Setoran</p>
                  <p className="mt-1 text-xs font-semibold text-[#1C1B18]">
                    {activeStudentRecord.pembina}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] tabular-nums">
                    {formatTanggal(activeStudentRecord.tanggalSetoran)}
                  </p>
                </div>
              </div>

              {activeStudentRecord.catatan && (
                <p className="mt-3 rounded-lg border border-[#E7E5E0] bg-[#F6F5F2] px-3.5 py-2.5 text-xs text-[#4A4740]">
                  <strong className="text-[#1C1B18]">Catatan Pembina:</strong>{' '}
                  {activeStudentRecord.catatan}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* ====================================================================
          VIEW 2: PARENT / WALI MURID VIEW
         ==================================================================== */}
      {isOrangTua && activeStudentRecord && (
        <section className="grid gap-4 lg:grid-cols-12 print:hidden">
          <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 lg:col-span-8">
            <div className="flex flex-col justify-between gap-3 border-b border-[#E7E5E0] pb-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-[11px] font-medium text-[#6B675F]">
                  Laporan Perkembangan Anak untuk Orang Tua
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-[#1C1B18]">
                  {activeStudentRecord.namaSiswa} · Kelas {activeStudentRecord.kelas}
                </h2>
              </div>
              <select
                aria-label="Pilih Nama Putra Putri"
                value={activeStudentRecord.id}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="rounded-md border border-[#D6D3CB] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#1C1B18]"
              >
                {records.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.namaSiswa} ({r.kelas})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                <p className="text-[11px] text-[#6B675F]">Program & Surah Terakhir</p>
                <p className="mt-1 text-sm font-semibold text-[#1C1B18]">
                  {activeStudentRecord.program}
                </p>
                <p className="mt-0.5 text-xs text-[#4A4740]">
                  {activeStudentRecord.surahAtauJilid}
                </p>
              </div>
              <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                <p className="text-[11px] text-[#6B675F]">Capaian & Predikat</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#1C1B18] tabular-nums">
                  {activeStudentRecord.juzTercapai} Juz · {activeStudentRecord.predikat}
                </p>
              </div>
              <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                <p className="text-[11px] text-[#6B675F]">Status & Pembina</p>
                <p
                  className={`mt-1 text-sm font-semibold ${getTargetStatusTextColor(
                    activeStudentRecord.statusTarget
                  )}`}
                >
                  {activeStudentRecord.statusTarget}
                </p>
                <p className="mt-0.5 text-xs text-[#4A4740]">{activeStudentRecord.pembina}</p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-[#E9D8B4] bg-[#FCF8EE] p-3.5 text-xs leading-relaxed text-[#4A4740]">
              <p className="font-semibold text-[#1C1B18]">
                Evaluasi Pembina ({formatTanggal(activeStudentRecord.tanggalSetoran)}):
              </p>
              <p className="mt-1">
                {activeStudentRecord.catatan ||
                  'Ananda mengikuti setoran rutin dengan tertib. Mohon dukungan orang tua untuk menjaga muraja’ah di rumah.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E7E5E0] bg-[#F4F3F0] p-5 lg:col-span-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18]">
              <HeartHandshake className="h-4 w-4 text-teal-700" />
              Pendampingan di Rumah
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#4A4740]">
              <li>
                1. Ajak ananda menyempatkan muraja’ah 10–15 menit setelah shalat Maghrib atau
                Subuh.
              </li>
              <li>
                2. Dengarkan bacaan surah target pekan ini sebelum disetorkan kepada pembina.
              </li>
              <li>
                3. Berikan apresiasi positif atas konsistensi mengaji meskipun sedikit setiap hari.
              </li>
            </ul>
            <p className="mt-4 border-t border-[#D6D3CB] pt-3 text-[11px] text-[#6B675F]">
              {settings.tahsinTargetNote ||
                'Target standar sekolah: minimal 1 Juz per tahun ajaran & kelancaran tajwid.'}
            </p>
          </div>
        </section>
      )}

      {/* ====================================================================
          VIEW 3 & 4: GURU & ADMIN MANAGEMENT STATS + ADMIN GOVERNANCE PANEL
         ==================================================================== */}
      {canManage && (
        <section className="space-y-4 print:hidden">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
              <p className="text-xs font-medium text-[#6B675F]">Total Data Setoran</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] tabular-nums">
                {summary.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
              <p className="text-xs font-medium text-[#6B675F]">Rata-rata Hafalan</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] tabular-nums">
                {summary.avgJuz} Juz
              </p>
            </div>
            <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
              <p className="text-xs font-medium text-[#6B675F]">Sesuai / Melampaui Target</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {summary.onTarget}
              </p>
            </div>
            <div className="rounded-xl border border-[#E7E5E0] bg-white p-4">
              <p className="text-xs font-medium text-[#6B675F]">Perlu Muraja’ah</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {summary.needMurajaah}
              </p>
            </div>
          </div>

          {/* Admin-Exclusive Governance: Customize Student Reminder + Class Breakdown */}
          {isAdmin && (
            <div className="grid gap-4 lg:grid-cols-12">
              <form
                onSubmit={handleSavePolicy}
                className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-3 lg:col-span-6"
              >
                <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18]">
                    <Target className="h-4 w-4 text-teal-700" />
                    Pengaturan Pengingat & Target Sekolah (Admin)
                  </h2>
                  {policySaved && (
                    <span className="text-xs font-semibold text-emerald-700">Tersimpan</span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B675F]">
                    Kutipan Pengingat Utama di Tampilan Siswa
                  </label>
                  <textarea
                    rows={2}
                    value={adminQuote}
                    onChange={(e) => setAdminQuote(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-xs text-[#1C1B18]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6B675F]">
                    Catatan Target Kurikulum Al-Qur’an
                  </label>
                  <input
                    type="text"
                    value={adminTargetNote}
                    onChange={(e) => setAdminTargetNote(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-xs text-[#1C1B18]"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPolicy}
                    className="rounded-md bg-[#1C1B18] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#33312C]"
                  >
                    {savingPolicy ? 'Menyimpan...' : 'Simpan Pengaturan Pengingat'}
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 lg:col-span-6">
                <div className="border-b border-[#E7E5E0] pb-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18]">
                    <BookMarked className="h-4 w-4 text-[#4A4740]" />
                    Rekap Capaian per Kelas (Admin)
                  </h2>
                </div>
                {classBreakdown.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6B675F]">
                    Belum ada data setoran pada periode ini.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {classBreakdown.map((item) => (
                      <div
                        key={item.kelas}
                        className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-2.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-[#1C1B18]">
                            {item.kelas}
                          </span>
                          <span className="font-mono text-[11px] text-teal-800 tabular-nums">
                            {item.pctOnTarget}% target
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-[#6B675F] tabular-nums">
                          {item.count} siswa · rata-rata {item.avgJuz} Juz
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Guru / Admin Add Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18]">
              Input Data Tahfiz ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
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
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Nama Siswa</label>
              <input
                type="text"
                required
                list="tahsin-students-list"
                value={formState.namaSiswa}
                onChange={(e) => handleStudentNameChange(e.target.value, 'add')}
                placeholder="Nama lengkap siswa (otomatis terhubung Data Siswa)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
              <datalist id="tahsin-students-list">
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
              <label className="block text-xs font-medium text-[#6B675F]">Program</label>
              <select
                value={formState.program}
                onChange={(e) =>
                  setFormState({ ...formState, program: e.target.value as TahsinProgram })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {PROGRAMS.filter((p) => p !== 'Semua').map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
                Surah / Ayat atau Jilid Tahsin
              </label>
              <input
                type="text"
                required
                value={formState.surahAtauJilid}
                onChange={(e) =>
                  setFormState({ ...formState, surahAtauJilid: e.target.value })
                }
                placeholder="Contoh: QS. Al-Mulk 1–30 / Tilawati Jilid 5"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">
                Total Juz Tercapai
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={30}
                value={formState.juzTercapai}
                onChange={(e) =>
                  setFormState({ ...formState, juzTercapai: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Predikat</label>
              <select
                value={formState.predikat}
                onChange={(e) =>
                  setFormState({ ...formState, predikat: e.target.value as TahsinPredikat })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {PREDIKATS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Status Target</label>
              <select
                value={formState.statusTarget}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    statusTarget: e.target.value as TahsinTargetStatus,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {TARGET_STATUSES.filter((s) => s !== 'Semua').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">
                Ustadz/Ustadzah Pembina
              </label>
              <input
                type="text"
                value={formState.pembina}
                onChange={(e) => setFormState({ ...formState, pembina: e.target.value })}
                placeholder="Nama pembina halaqah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">
                Tanggal Setoran
              </label>
              <input
                type="date"
                value={formState.tanggalSetoran}
                onChange={(e) =>
                  setFormState({ ...formState, tanggalSetoran: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">
                Catatan Pembina
              </label>
              <input
                type="text"
                value={formState.catatan}
                onChange={(e) => setFormState({ ...formState, catatan: e.target.value })}
                placeholder="Evaluasi tajwid / muraja'ah"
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
              {submitting ? 'Menyimpan...' : 'Simpan Capaian Tahsin & Tahfiz'}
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
            placeholder="Cari siswa, surah/jilid, kelas, atau pembina..."
            className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Kelas Tahsin"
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
            aria-label="Filter Program"
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value as 'Semua' | TahsinProgram)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
          >
            {PROGRAMS.map((p) => (
              <option key={p} value={p}>
                {p === 'Semua' ? 'Program: Semua' : p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Target"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'Semua' | TahsinTargetStatus)
            }
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
          >
            {TARGET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'Semua' ? 'Status: Semua' : s}
              </option>
            ))}
          </select>

          {(search ||
            classFilter !== 'Semua' ||
            programFilter !== 'Semua' ||
            statusFilter !== 'Semua') && (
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

      {/* Capaian Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] bg-white print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
          <thead>
            <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] text-xs font-semibold text-[#4A4740]">
              <th className="px-4 py-3 print:px-2.5 print:py-2">Siswa & Kelas</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Program</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Surah / Jilid</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Juz</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Predikat & Status</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Pembina & Setoran</th>
              {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0]">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="px-4 py-12 text-center text-sm text-[#6B675F]"
                >
                  Belum ada catatan capaian Tahsin & Tahfiz yang sesuai dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const isEditing = canManage && editingId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-[#FAF9F7] break-inside-avoid">
                    {isEditing ? (
                      <>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            list="tahsin-students-list"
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
                            value={editState.program}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                program: e.target.value as TahsinProgram,
                              })
                            }
                            className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                          >
                            {PROGRAMS.filter((p) => p !== 'Semua').map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.surahAtauJilid}
                            onChange={(e) =>
                              setEditState({ ...editState, surahAtauJilid: e.target.value })
                            }
                            className="w-full min-w-[150px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={editState.catatan}
                            onChange={(e) =>
                              setEditState({ ...editState, catatan: e.target.value })
                            }
                            placeholder="Catatan pembina"
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={30}
                            value={editState.juzTercapai}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                juzTercapai: Number(e.target.value),
                              })
                            }
                            className="w-16 rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <select
                            value={editState.predikat}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                predikat: e.target.value as TahsinPredikat,
                              })
                            }
                            className="w-full rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                          >
                            {PREDIKATS.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editState.statusTarget}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                statusTarget: e.target.value as TahsinTargetStatus,
                              })
                            }
                            className="w-full rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                          >
                            {TARGET_STATUSES.filter((s) => s !== 'Semua').map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.pembina}
                            onChange={(e) =>
                              setEditState({ ...editState, pembina: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                          />
                          <input
                            type="date"
                            value={editState.tanggalSetoran}
                            onChange={(e) =>
                              setEditState({ ...editState, tanggalSetoran: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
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
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="font-medium text-[#1C1B18]">{item.namaSiswa}</p>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#6B675F]">
                            {item.kelas}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#4A4740] whitespace-nowrap print:px-2.5 print:py-2">
                          {item.program}
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs font-semibold text-[#1C1B18]">
                            {item.surahAtauJilid}
                          </p>
                          {item.catatan && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F]">{item.catatan}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#1C1B18] whitespace-nowrap tabular-nums print:px-2.5 print:py-2">
                          {item.juzTercapai} Juz
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap print:px-2.5 print:py-2">
                          <p className="text-xs font-semibold text-[#1C1B18]">{item.predikat}</p>
                          <p
                            className={`mt-0.5 text-[11px] font-semibold ${getTargetStatusTextColor(
                              item.statusTarget
                            )}`}
                          >
                            {item.statusTarget}
                          </p>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs text-[#4A4740]">{item.pembina}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] tabular-nums">
                            {formatTanggal(item.tanggalSetoran)}
                          </p>
                        </td>
                        {canManage && (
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
                              title="Sunting capaian"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(item.id)}
                              className="rounded p-1.5 text-rose-700 hover:bg-rose-50"
                              title="Hapus capaian"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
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
