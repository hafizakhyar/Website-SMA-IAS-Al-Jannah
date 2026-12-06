import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  ContactRound,
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  Target,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  AchievementCategory,
  AchievementLevel,
  AchievementRank,
  NotificationType,
  PortalSettings,
  StudentAchievementItem,
  StudentItem,
  UserRole,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportAchievementsToCsv, formatTanggal } from '../utils/formatters';
import { downloadAchievementFormat, parseAchievementCsv } from '../utils/formatTemplates';

interface StudentAchievementsViewProps {
  settings: PortalSettings;
  selectedPeriod: AcademicPeriod;
  records: StudentAchievementItem[];
  students?: StudentItem[];
  role: UserRole;
  onAddRecord: (payload: Omit<StudentAchievementItem, 'id'>) => Promise<void>;
  onUpdateRecord: (id: string, patch: Partial<StudentAchievementItem>) => Promise<void>;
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

const CATEGORIES: ('Semua' | AchievementCategory)[] = [
  'Semua',
  'Akademik & Sains',
  'Keagamaan & Tahfiz',
  'Olahraga',
  'Seni & Budaya',
  'Riset & Teknologi',
  'Organisasi & Sosial',
];

const LEVELS: ('Semua' | AchievementLevel)[] = [
  'Semua',
  'Sekolah',
  'Kabupaten/Kota',
  'Provinsi',
  'Nasional',
  'Internasional',
];

const RANKS: AchievementRank[] = [
  'Juara 1 / Emas',
  'Juara 2 / Perak',
  'Juara 3 / Perunggu',
  'Harapan / Finalis',
  'Penghargaan Khusus',
];

export function StudentAchievementsView({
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
}: StudentAchievementsViewProps) {
  const isAdmin = role === 'admin';
  const canManage = isAdmin || role === 'guru';

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | AchievementCategory>('Semua');
  const [levelFilter, setLevelFilter] = useState<'Semua' | AchievementLevel>('Semua');

  const todayKey = new Date().toISOString().slice(0, 10);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [announceFeedback, setAnnounceFeedback] = useState(false);

  const [formState, setFormState] = useState({
    namaSiswa: '',
    kelas: '10 X',
    namaPrestasi: '',
    kategori: 'Akademik & Sains' as AchievementCategory,
    tingkat: 'Kabupaten/Kota' as AchievementLevel,
    peringkat: 'Juara 1 / Emas' as AchievementRank,
    penyelenggara: '',
    pembimbing: '',
    tanggalRaih: todayKey,
    catatan: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    namaSiswa: '',
    kelas: '10 X',
    namaPrestasi: '',
    kategori: 'Akademik & Sains' as AchievementCategory,
    tingkat: 'Kabupaten/Kota' as AchievementLevel,
    peringkat: 'Juara 1 / Emas' as AchievementRank,
    penyelenggara: '',
    pembimbing: '',
    tanggalRaih: '',
    catatan: '',
  });

  const [adminTargetNote, setAdminTargetNote] = useState(
    settings.achievementTargetNote ||
      'Target prestasi SMA Islam Alam dan Sains Al-Jannah: mendorong partisipasi aktif siswa pada ajang sains, riset alam, literasi, olahraga, dan musabaqah Al-Qur’an minimal tingkat kabupaten hingga nasional.'
  );
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policySaved, setPolicySaved] = useState(false);

  useEffect(() => {
    if (settings.achievementTargetNote) {
      setAdminTargetNote(settings.achievementTargetNote);
    }
  }, [settings.achievementTargetNote]);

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
      .filter((r) => (categoryFilter === 'Semua' ? true : r.kategori === categoryFilter))
      .filter((r) => (levelFilter === 'Semua' ? true : r.tingkat === levelFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.namaSiswa.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.namaPrestasi.toLowerCase().includes(q) ||
          r.penyelenggara.toLowerCase().includes(q) ||
          r.pembimbing.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggalRaih.localeCompare(a.tanggalRaih));
  }, [records, search, classFilter, categoryFilter, levelFilter]);

  const summary = useMemo(() => {
    const total = filtered.length;
    const goldCount = filtered.filter((r) => r.peringkat === 'Juara 1 / Emas').length;
    const highLevelCount = filtered.filter(
      (r) =>
        r.tingkat === 'Provinsi' ||
        r.tingkat === 'Nasional' ||
        r.tingkat === 'Internasional'
    ).length;
    const islamicScienceCount = filtered.filter(
      (r) => r.kategori === 'Keagamaan & Tahfiz' || r.kategori === 'Akademik & Sains'
    ).length;
    return { total, goldCount, highLevelCount, islamicScienceCount };
  }, [filtered]);

  const classBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; gold: number; nationalUp: number }>();
    for (const r of records) {
      const prev = map.get(r.kelas) || { total: 0, gold: 0, nationalUp: 0 };
      map.set(r.kelas, {
        total: prev.total + 1,
        gold: prev.gold + (r.peringkat === 'Juara 1 / Emas' ? 1 : 0),
        nationalUp:
          prev.nationalUp +
          (r.tingkat === 'Nasional' || r.tingkat === 'Internasional' ? 1 : 0),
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
    setCategoryFilter('Semua');
    setLevelFilter('Semua');
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaSiswa.trim() || !formState.namaPrestasi.trim()) return;
    setSubmitting(true);
    try {
      await onAddRecord({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas,
        namaPrestasi: formState.namaPrestasi.trim(),
        kategori: formState.kategori,
        tingkat: formState.tingkat,
        peringkat: formState.peringkat,
        penyelenggara: formState.penyelenggara.trim() || 'Instansi Pendidikan',
        pembimbing: formState.pembimbing.trim() || 'Guru Pembimbing',
        tanggalRaih: formState.tanggalRaih || todayKey,
        catatan: formState.catatan.trim(),
      });
      setFormState((prev) => ({
        ...prev,
        namaSiswa: '',
        namaPrestasi: '',
        penyelenggara: '',
        catatan: '',
      }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: StudentAchievementItem) {
    setEditingId(item.id);
    setEditState({
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      namaPrestasi: item.namaPrestasi,
      kategori: item.kategori,
      tingkat: item.tingkat,
      peringkat: item.peringkat,
      penyelenggara: item.penyelenggara,
      pembimbing: item.pembimbing,
      tanggalRaih: item.tanggalRaih,
      catatan: item.catatan,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaSiswa.trim() || !editState.namaPrestasi.trim()) return;
    await onUpdateRecord(id, {
      ...editState,
      namaSiswa: editState.namaSiswa.trim(),
      namaPrestasi: editState.namaPrestasi.trim(),
      penyelenggara: editState.penyelenggara.trim() || 'Instansi Pendidikan',
      pembimbing: editState.pembimbing.trim() || 'Guru Pembimbing',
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
      await onSaveSettings({ achievementTargetNote: adminTargetNote.trim() });
      setPolicySaved(true);
      window.setTimeout(() => setPolicySaved(false), 3000);
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleBroadcastAchievementHighlight() {
    if (!canManage) return;
    await onBroadcastNotification({
      judul: `Apresiasi Prestasi Siswa (${selectedPeriod.tahunAjaran})`,
      pesan: `Selamat kepada ${summary.total} capaian prestasi siswa yang tercatat pada semester ${selectedPeriod.semester}. Terus berprestasi dan berkarya!`,
      tipe: 'pengumuman',
      targetAudience: 'Semua Warga Sekolah',
      penting: true,
    });
    setAnnounceFeedback(true);
    window.setTimeout(() => setAnnounceFeedback(false), 3500);
  }

  function getLevelColor(level: AchievementLevel): string {
    if (level === 'Internasional' || level === 'Nasional') return 'text-emerald-700 dark:text-emerald-400';
    if (level === 'Provinsi') return 'text-teal-700 dark:text-teal-400';
    return 'text-[#4A4740] dark:text-[#D5D2CA]';
  }

  const headingMeta = isAdmin
    ? {
        eyebrow: 'Konsol Rekap Prestasi Sekolah (Admin Sekolah)',
        title: 'Data Prestasi Sekolah',
        desc: 'Kelola rekap penghargaan akademik, riset, olahraga, seni, dan keagamaan seluruh tingkat kelas serta tetapkan arah target prestasi sekolah.',
      }
    : {
        eyebrow: 'Panel Pembina & Wali Kelas (Akun Guru)',
        title: 'Manajemen Data Prestasi',
        desc: 'Catat capaian kejuaraan siswa bimbingan, perbarui data penyelenggara dan peringkat, impor format CSV, dan cetak laporan prestasi terfilter.',
      };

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
              LAPORAN DATA PRESTASI
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              TA {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester}
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              {summary.total} prestasi · {summary.goldCount} Juara 1 / Emas
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kategori:</strong> {categoryFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Tingkat:</strong> {levelFilter}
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
            onClick={handleBroadcastAchievementHighlight}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#BFE0DA] dark:border-teal-800/80 bg-[#F2F9F7] dark:bg-teal-950/45 px-3.5 py-2 text-xs font-medium text-teal-900 dark:text-teal-200 hover:bg-[#E4F4EF] dark:hover:bg-teal-950/75 whitespace-nowrap shrink-0"
          >
            <Bell className="h-3.5 w-3.5" />
            {announceFeedback ? 'Apresiasi Terkirim' : 'Kirim Apresiasi Prestasi'}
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
              exportAchievementsToCsv(
                filtered,
                `prestasi-siswa-${selectedPeriod.tahunAjaran.replace('/', '-')}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>

          <FormatToolbar
            onDownloadFormat={() => downloadAchievementFormat(selectedPeriod)}
            onImportFile={async (file) => {
              const items = await parseAchievementCsv(file, selectedPeriod);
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
            Input Prestasi
          </button>
        </div>
      </div>

      {/* KPI Summary Cards + Admin Governance Panel */}
      <section className="space-y-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Total Prestasi Tercatat</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {summary.total}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Juara 1 / Medali Emas</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              {summary.goldCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Provinsi – Internasional</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {summary.highLevelCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Akademik & Keagamaan</p>
            <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
              {summary.islamicScienceCount}
            </p>
          </div>
        </div>

        {/* Guru quick guideline */}
        {!isAdmin && (
          <div className="rounded-xl border border-[#E9D8B4] dark:border-amber-800/80 bg-[#FCF8EE] dark:bg-amber-950/40 p-4 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
            <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Arahan Target Prestasi Sekolah: </span>
            {adminTargetNote}
          </div>
        )}

        {/* Admin-Exclusive Governance: Target Policy + Class Breakdown */}
        {isAdmin && (
          <div className="grid gap-4 lg:grid-cols-12">
            <form
              onSubmit={handleSavePolicy}
              className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-3 lg:col-span-6"
            >
              <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <Target className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  Kebijakan & Target Prestasi Sekolah (Admin)
                </h2>
                {policySaved && (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Tersimpan</span>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Catatan Arah Pembinaan Lomba & Prestasi Siswa
                </label>
                <textarea
                  rows={3}
                  value={adminTargetNote}
                  onChange={(e) => setAdminTargetNote(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                >
                  {savingPolicy ? 'Menyimpan...' : 'Simpan Kebijakan Prestasi'}
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 lg:col-span-6">
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <Trophy className="h-4 w-4 text-[#4A4740] dark:text-[#D5D2CA]" />
                  Rekap Prestasi per Kelas (Admin)
                </h2>
              </div>
              {classBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Belum ada data prestasi pada periode ini.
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
                        <span className="font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                          {item.gold} emas
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                        {item.total} prestasi · {item.nationalUp} nasional+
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
      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <Award className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              Input Data Prestasi ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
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
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Siswa</label>
              <input
                type="text"
                required
                list="achievements-students-list"
                value={formState.namaSiswa}
                onChange={(e) => handleStudentNameChange(e.target.value, 'add')}
                placeholder="Nama lengkap siswa peraih prestasi"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
              <datalist id="achievements-students-list">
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori</label>
              <select
                value={formState.kategori}
                onChange={(e) =>
                  setFormState({ ...formState, kategori: e.target.value as AchievementCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {CATEGORIES.filter((c) => c !== 'Semua').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Prestasi / Ajang Lomba
              </label>
              <input
                type="text"
                required
                value={formState.namaPrestasi}
                onChange={(e) => setFormState({ ...formState, namaPrestasi: e.target.value })}
                placeholder="Contoh: Olimpiade Sains Nasional (OSN) Fisika"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tingkat</label>
              <select
                value={formState.tingkat}
                onChange={(e) =>
                  setFormState({ ...formState, tingkat: e.target.value as AchievementLevel })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {LEVELS.filter((l) => l !== 'Semua').map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Peringkat / Medali</label>
              <select
                value={formState.peringkat}
                onChange={(e) =>
                  setFormState({ ...formState, peringkat: e.target.value as AchievementRank })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {RANKS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Penyelenggara</label>
              <input
                type="text"
                value={formState.penyelenggara}
                onChange={(e) => setFormState({ ...formState, penyelenggara: e.target.value })}
                placeholder="Kemenag / Puspresnas / Univ"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Guru Pembimbing</label>
              <input
                type="text"
                value={formState.pembimbing}
                onChange={(e) => setFormState({ ...formState, pembimbing: e.target.value })}
                placeholder="Nama guru pembimbing"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Raih</label>
              <input
                type="date"
                value={formState.tanggalRaih}
                onChange={(e) => setFormState({ ...formState, tanggalRaih: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Catatan</label>
              <input
                type="text"
                value={formState.catatan}
                onChange={(e) => setFormState({ ...formState, catatan: e.target.value })}
                placeholder="Nomor piagam / keterangan"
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
              {submitting ? 'Menyimpan...' : 'Simpan Data Prestasi'}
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
            placeholder="Cari nama siswa, prestasi, penyelenggara, atau pembimbing..."
            className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Kelas Prestasi"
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
            aria-label="Filter Kategori Prestasi"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'Semua' | AchievementCategory)
            }
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kategori: Semua' : c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tingkat Prestasi"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as 'Semua' | AchievementLevel)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l === 'Semua' ? 'Tingkat: Semua' : l}
              </option>
            ))}
          </select>

          {(search ||
            classFilter !== 'Semua' ||
            categoryFilter !== 'Semua' ||
            levelFilter !== 'Semua') && (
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

      {/* Achievements Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
        <table className="w-full min-w-[940px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
          <thead>
            <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
              <th className="px-4 py-3 print:px-2.5 print:py-2">Siswa & Kelas</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Prestasi & Penyelenggara</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Kategori</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Tingkat & Peringkat</th>
              <th className="px-4 py-3 print:px-2.5 print:py-2">Pembimbing & Tanggal</th>
              <th className="px-4 py-3 text-right print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                  Belum ada catatan prestasi siswa yang sesuai dengan filter saat ini.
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
                            type="text"
                            list="achievements-students-list"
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
                            {CLASSES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.namaPrestasi}
                            onChange={(e) =>
                              setEditState({ ...editState, namaPrestasi: e.target.value })
                            }
                            className="w-full min-w-[170px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={editState.penyelenggara}
                            onChange={(e) =>
                              setEditState({ ...editState, penyelenggara: e.target.value })
                            }
                            placeholder="Penyelenggara"
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={editState.catatan}
                            onChange={(e) =>
                              setEditState({ ...editState, catatan: e.target.value })
                            }
                            placeholder="Catatan"
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={editState.kategori}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                kategori: e.target.value as AchievementCategory,
                              })
                            }
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {CATEGORIES.filter((c) => c !== 'Semua').map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <select
                            value={editState.tingkat}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                tingkat: e.target.value as AchievementLevel,
                              })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {LEVELS.filter((l) => l !== 'Semua').map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editState.peringkat}
                            onChange={(e) =>
                              setEditState({
                                ...editState,
                                peringkat: e.target.value as AchievementRank,
                              })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                          >
                            {RANKS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          <input
                            type="text"
                            value={editState.pembimbing}
                            onChange={(e) =>
                              setEditState({ ...editState, pembimbing: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                          />
                          <input
                            type="date"
                            value={editState.tanggalRaih}
                            onChange={(e) =>
                              setEditState({ ...editState, tanggalRaih: e.target.value })
                            }
                            className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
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
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{item.namaSiswa}</p>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                            {item.kelas}
                          </p>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.namaPrestasi}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
                            {item.penyelenggara}
                          </p>
                          {item.catatan && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{item.catatan}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-2.5 print:py-2">
                          {item.kategori}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap print:px-2.5 print:py-2">
                          <p className={`text-xs font-semibold ${getLevelColor(item.tingkat)}`}>
                            {item.tingkat}
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.peringkat}
                          </p>
                        </td>
                        <td className="px-4 py-3 print:px-2.5 print:py-2">
                          <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">{item.pembimbing}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {formatTanggal(item.tanggalRaih)}
                          </p>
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
                            title="Sunting prestasi"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(item.id)}
                            className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                            title="Hapus prestasi"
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
