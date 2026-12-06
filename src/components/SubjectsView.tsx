import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SubjectCategory, SubjectItem } from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportSubjectsToCsv } from '../utils/formatters';
import { downloadSubjectFormat, parseSubjectCsv } from '../utils/formatTemplates';
import { triggerSafeA4Print } from '../utils/printCoordinator';

interface SubjectsViewProps {
  schoolName?: string;
  subjects: SubjectItem[];
  canManage: boolean;
  onAddSubject: (payload: Omit<SubjectItem, 'id'>) => Promise<void>;
  onUpdateSubject: (id: string, patch: Partial<SubjectItem>) => Promise<void>;
  onDeleteSubject: (id: string) => Promise<void>;
}

const SUBJECT_CATEGORIES: SubjectCategory[] = [
  'Keagamaan',
  'Wajib',
  'MIPA',
  'IPS',
  'Bahasa & Seni',
  'Kokurikuler P5',
];

function getCategoryAccent(kelompok: SubjectCategory): string {
  switch (kelompok) {
    case 'Keagamaan':
      return 'text-emerald-800 dark:text-emerald-300';
    case 'MIPA':
      return 'text-teal-800 dark:text-teal-300';
    case 'IPS':
      return 'text-amber-800 dark:text-amber-300';
    case 'Bahasa & Seni':
      return 'text-sky-800 dark:text-sky-300';
    case 'Kokurikuler P5':
      return 'text-stone-700 dark:text-[#D5D2CA]';
    case 'Wajib':
    default:
      return 'text-[#1C1B18] dark:text-[#F3F2EE]';
  }
}

const TINGKAT_ORDER: Record<string, number> = {
  'Kelas 10': 0,
  'Kelas 11': 1,
  'Kelas 12': 2,
  'Semua Tingkat': 3,
};

function getTingkatRank(tingkat: string): number {
  return TINGKAT_ORDER[tingkat] ?? 4;
}

function getCategoryRank(kelompok: SubjectCategory): number {
  const idx = SUBJECT_CATEGORIES.indexOf(kelompok);
  return idx === -1 ? 99 : idx;
}

export function SubjectsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  subjects,
  canManage,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
}: SubjectsViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [kelompokFilter, setKelompokFilter] = useState<string>('Semua');
  const [tingkatFilter, setTingkatFilter] = useState<string>('Semua');
  const [guruFilter, setGuruFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    kode: '',
    namaPelajaran: '',
    kelompok: 'Wajib' as SubjectCategory,
    tingkat: 'Kelas 10',
    jpPerMinggu: 4,
    guruPengampu: '',
    kkm: 78,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kode: '',
    namaPelajaran: '',
    kelompok: 'Wajib' as SubjectCategory,
    tingkat: '',
    jpPerMinggu: 4,
    guruPengampu: '',
    kkm: 78,
  });

  const tingkatOptions = useMemo(() => {
    const unique = Array.from(new Set(subjects.map((s) => s.tingkat))).sort(
      (a, b) => getTingkatRank(a) - getTingkatRank(b) || a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [subjects]);

  const tingkatTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of subjects) {
      counts.set(s.tingkat, (counts.get(s.tingkat) || 0) + 1);
    }
    const orderedLevels = Array.from(counts.keys()).sort(
      (a, b) => getTingkatRank(a) - getTingkatRank(b) || a.localeCompare(b, 'id')
    );
    return [
      { value: 'Semua', label: 'Semua Tingkat', count: subjects.length },
      ...orderedLevels.map((lvl) => ({
        value: lvl,
        label:
          lvl === 'Kelas 10'
            ? 'Kelas 10 (Fase E)'
            : lvl === 'Kelas 11'
              ? 'Kelas 11 (Fase F)'
              : lvl === 'Kelas 12'
                ? 'Kelas 12 (Fase F)'
                : lvl,
        count: counts.get(lvl) || 0,
      })),
    ];
  }, [subjects]);

  const guruOptions = useMemo(() => {
    const unique = Array.from(new Set(subjects.map((s) => s.guruPengampu))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [subjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects
      .filter((s) => (kelompokFilter === 'Semua' ? true : s.kelompok === kelompokFilter))
      .filter((s) => (tingkatFilter === 'Semua' ? true : s.tingkat === tingkatFilter))
      .filter((s) => (guruFilter === 'Semua' ? true : s.guruPengampu === guruFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.kode.toLowerCase().includes(q) ||
          s.namaPelajaran.toLowerCase().includes(q) ||
          s.kelompok.toLowerCase().includes(q) ||
          s.tingkat.toLowerCase().includes(q) ||
          s.guruPengampu.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          getTingkatRank(a.tingkat) - getTingkatRank(b.tingkat) ||
          getCategoryRank(a.kelompok) - getCategoryRank(b.kelompok) ||
          a.kode.localeCompare(b.kode, 'id')
      );
  }, [subjects, search, kelompokFilter, tingkatFilter, guruFilter]);

  const visibleCategories = useMemo(() => {
    if (kelompokFilter !== 'Semua') return [kelompokFilter as SubjectCategory];
    return SUBJECT_CATEGORIES.filter((cat) => filtered.some((s) => s.kelompok === cat));
  }, [filtered, kelompokFilter]);

  const totalJp = useMemo(
    () => filtered.reduce((acc, s) => acc + Number(s.jpPerMinggu || 0), 0),
    [filtered]
  );

  const hasActiveFilters =
    Boolean(search) ||
    kelompokFilter !== 'Semua' ||
    tingkatFilter !== 'Semua' ||
    guruFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setKelompokFilter('Semua');
    setTingkatFilter('Semua');
    setGuruFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    triggerSafeA4Print({ orientation: 'landscape' });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaPelajaran.trim() || !formState.guruPengampu.trim()) return;
    setSubmitting(true);
    try {
      await onAddSubject({
        kode:
          formState.kode.trim() ||
          `MP-${Math.floor(100 + Math.random() * 899)}`,
        namaPelajaran: formState.namaPelajaran.trim(),
        kelompok: formState.kelompok,
        tingkat: formState.tingkat.trim() || 'Semua Tingkat',
        jpPerMinggu: Math.max(1, Number(formState.jpPerMinggu) || 2),
        guruPengampu: formState.guruPengampu.trim(),
        kkm: Math.max(50, Math.min(100, Number(formState.kkm) || 78)),
      });
      setFormState({
        kode: '',
        namaPelajaran: '',
        kelompok: 'Wajib',
        tingkat: 'Kelas 10',
        jpPerMinggu: 4,
        guruPengampu: '',
        kkm: 78,
      });
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: SubjectItem) {
    setEditingId(item.id);
    setEditState({
      kode: item.kode,
      namaPelajaran: item.namaPelajaran,
      kelompok: item.kelompok,
      tingkat: item.tingkat,
      jpPerMinggu: item.jpPerMinggu,
      guruPengampu: item.guruPengampu,
      kkm: item.kkm,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaPelajaran.trim() || !editState.guruPengampu.trim()) return;
    await onUpdateSubject(id, {
      kode: editState.kode.trim(),
      namaPelajaran: editState.namaPelajaran.trim(),
      kelompok: editState.kelompok,
      tingkat: editState.tingkat.trim(),
      jpPerMinggu: Math.max(1, Number(editState.jpPerMinggu) || 2),
      guruPengampu: editState.guruPengampu.trim(),
      kkm: Math.max(50, Math.min(100, Number(editState.kkm) || 78)),
    });
    setEditingId(null);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
              {schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
              DATA MATA PELAJARAN KURIKULUM —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS KELOMPOK'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Rekap Mapel, Beban JP &amp; KKM</p>
            <p className="mt-0.5 font-mono tabular-nums">
              {filtered.length} mata pelajaran · {totalJp} JP/minggu
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelompok:</strong> {kelompokFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Tingkat:</strong> {tingkatFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Guru Pengampu:</strong> {guruFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            {filtered.length} mata pelajaran ditampilkan · {totalJp} total JP/minggu
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Pelajaran &amp; Kurikulum Diknas
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Struktur mata pelajaran resmi Kurikulum Nasional / Kemendikdasmen (Permendikbudristek No.
            12 Tahun 2024) untuk Kelas 10 (Fase E), Kelas 11 (Fase F), dan Kelas 12 (Fase F).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setViewMode('tabel')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'tabel'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Tampilan Tabel
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matriks')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'matriks'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Matriks Kelompok
            </button>
          </div>

          {canManage && (
            <>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak {viewMode === 'tabel' ? 'Tabel' : 'Matriks'}
              </button>

              <button
                type="button"
                onClick={() => exportSubjectsToCsv(filtered, 'data-pelajaran')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadSubjectFormat()}
                onImportFile={async (file) => {
                  const items = await parseSubjectCsv(file);
                  for (const item of items) {
                    await onAddSubject(item);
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
                Tambah Data Pelajaran
              </button>
            </>
          )}
        </div>
      </div>

      <datalist id="tingkat-diknas-options">
        <option value="Kelas 10" />
        <option value="Kelas 11" />
        <option value="Kelas 12" />
        <option value="Semua Tingkat" />
      </datalist>

      {/* Add Subject Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Input Data Mata Pelajaran Baru</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode Mapel</label>
              <input
                type="text"
                value={formState.kode}
                onChange={(e) => setFormState({ ...formState, kode: e.target.value })}
                placeholder="Contoh: BIO-11"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Mata Pelajaran</label>
              <input
                type="text"
                required
                value={formState.namaPelajaran}
                onChange={(e) => setFormState({ ...formState, namaPelajaran: e.target.value })}
                placeholder="Contoh: Matematika Tingkat Lanjut"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelompok</label>
              <select
                value={formState.kelompok}
                onChange={(e) =>
                  setFormState({ ...formState, kelompok: e.target.value as SubjectCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {SUBJECT_CATEGORIES.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tingkat</label>
              <input
                type="text"
                list="tingkat-diknas-options"
                value={formState.tingkat}
                onChange={(e) => setFormState({ ...formState, tingkat: e.target.value })}
                placeholder="Kelas 10 / Kelas 11 / Kelas 12"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">JP / Minggu</label>
              <input
                type="number"
                min={1}
                value={formState.jpPerMinggu}
                onChange={(e) =>
                  setFormState({ ...formState, jpPerMinggu: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
            <div className="lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Guru Pengampu</label>
              <input
                type="text"
                required
                value={formState.guruPengampu}
                onChange={(e) => setFormState({ ...formState, guruPengampu: e.target.value })}
                placeholder="Nama guru pengampu utama"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">KKM</label>
              <input
                type="number"
                min={50}
                max={100}
                value={formState.kkm}
                onChange={(e) => setFormState({ ...formState, kkm: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Pelajaran'}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Filter Bar */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
          {tingkatTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setTingkatFilter(tab.value)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tingkatFilter === tab.value
                  ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  tingkatFilter === tab.value
                    ? 'text-white/80 dark:text-[#181715]/75'
                    : 'text-[#6B675F] dark:text-[#A09C92]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode mapel, nama pelajaran, atau guru..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Kelompok Pelajaran"
            value={kelompokFilter}
            onChange={(e) => setKelompokFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            <option value="Semua">Kelompok: Semua</option>
            {SUBJECT_CATEGORIES.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tingkat Kelas"
            value={tingkatFilter}
            onChange={(e) => setTingkatFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {tingkatOptions.map((t) => (
              <option key={t} value={t}>
                {t === 'Semua' ? 'Tingkat: Semua' : t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Guru Pengampu"
            value={guruFilter}
            onChange={(e) => setGuruFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            {guruOptions.map((g) => (
              <option key={g} value={g}>
                {g === 'Semua' ? 'Guru: Semua' : g}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {['Semua', ...SUBJECT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setKelompokFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  kelompokFilter === cat
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {cat === 'Semua' ? 'Semua Kelompok' : cat}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-3 py-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap shrink-0"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* View Mode 1: Structured Table */}
      {viewMode === 'tabel' ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2">Kode</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Mata Pelajaran</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Kelompok</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Tingkat</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Guru Pengampu</th>
                <th className="px-4 py-3 text-right print:px-3 print:py-2">JP/Mgg</th>
                <th className="px-4 py-3 text-right print:px-3 print:py-2">KKM</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 8 : 7}
                    className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Tidak ada data mata pelajaran yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = canManage && editingId === item.id;
                  return (
                    <tr key={item.id} className="h-[42px] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid">
                      {isEditing ? (
                        <>
                          <td className="px-3 py-1.5 whitespace-nowrap">
                            <input
                              type="text"
                              value={editState.kode}
                              onChange={(e) => setEditState({ ...editState, kode: e.target.value })}
                              className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2 py-1 font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              value={editState.namaPelajaran}
                              onChange={(e) =>
                                setEditState({ ...editState, namaPelajaran: e.target.value })
                              }
                              className="w-full min-w-[180px] rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2 py-1 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                            />
                          </td>
                          <td className="px-3 py-1.5 whitespace-nowrap">
                            <select
                              value={editState.kelompok}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  kelompok: e.target.value as SubjectCategory,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2 py-1 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                            >
                              {SUBJECT_CATEGORIES.map((k) => (
                                <option key={k} value={k}>
                                  {k}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-1.5 whitespace-nowrap">
                            <input
                              type="text"
                              list="tingkat-diknas-options"
                              value={editState.tingkat}
                              onChange={(e) =>
                                setEditState({ ...editState, tingkat: e.target.value })
                              }
                              className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2 py-1 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              value={editState.guruPengampu}
                              onChange={(e) =>
                                setEditState({ ...editState, guruPengampu: e.target.value })
                              }
                              className="w-full min-w-[160px] rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2 py-1 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                            />
                          </td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap">
                            <input
                              type="number"
                              min={1}
                              value={editState.jpPerMinggu}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  jpPerMinggu: Number(e.target.value),
                                })
                              }
                              className="w-16 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2 py-1 font-mono text-xs text-right text-[#1C1B18] dark:text-[#F3F2EE]"
                            />
                          </td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap">
                            <input
                              type="number"
                              min={50}
                              max={100}
                              value={editState.kkm}
                              onChange={(e) =>
                                setEditState({ ...editState, kkm: Number(e.target.value) })
                              }
                              className="w-16 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2 py-1 font-mono text-xs text-right text-[#1C1B18] dark:text-[#F3F2EE]"
                            />
                          </td>
                          <td className="px-3 py-1.5 text-right whitespace-nowrap print:hidden">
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
                          <td className="px-4 py-2 font-mono text-xs text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap tabular-nums print:px-3 print:py-1.5">
                            {item.kode}
                          </td>
                          <td
                            title={item.namaPelajaran}
                            className="max-w-[290px] truncate px-4 py-2 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:max-w-none print:whitespace-normal print:px-3 print:py-1.5"
                          >
                            {item.namaPelajaran}
                          </td>
                          <td
                            className={`px-4 py-2 text-xs font-semibold whitespace-nowrap print:px-3 print:py-1.5 ${getCategoryAccent(
                              item.kelompok
                            )}`}
                          >
                            {item.kelompok}
                          </td>
                          <td className="px-4 py-2 text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-1.5">
                            {item.tingkat}
                          </td>
                          <td
                            title={item.guruPengampu}
                            className="max-w-[220px] truncate px-4 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:max-w-none print:whitespace-normal print:px-3 print:py-1.5"
                          >
                            {item.guruPengampu}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap tabular-nums print:px-3 print:py-1.5">
                            {item.jpPerMinggu} JP
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap tabular-nums print:px-3 print:py-1.5">
                            {item.kkm}
                          </td>
                          {canManage && (
                            <td className="px-4 py-2 text-right whitespace-nowrap print:hidden">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting data pelajaran"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSubject(item.id)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus data pelajaran"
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
      ) : (
        /* View Mode 2: Category Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleCategories.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleCategories.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada data mata pelajaran yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleCategories.map((cat) => {
              const items = filtered.filter((s) => s.kelompok === cat);
              return (
                <div
                  key={cat}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{cat}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} mapel
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] p-2 print:p-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 space-y-1 break-inside-avoid print:p-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-semibold text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                            {item.kode}
                          </span>
                          <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {item.jpPerMinggu} JP · KKM {item.kkm}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                          {item.namaPelajaran}
                        </p>
                        <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                          {item.tingkat} · {item.guruPengampu}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
