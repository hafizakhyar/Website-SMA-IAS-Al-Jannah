import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Lock,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AlumniItem, AlumniPathway, UserRole } from '../types/portal';
import { AlumniAnalyticsDashboard } from './AlumniAnalyticsDashboard';
import { FormatToolbar } from './FormatToolbar';
import { exportAlumniToCsv } from '../utils/formatters';
import { downloadAlumniFormat, parseAlumniCsv } from '../utils/formatTemplates';
import { triggerSafeA4Print } from '../utils/printCoordinator';

interface AlumniViewProps {
  schoolName?: string;
  alumni: AlumniItem[];
  role: UserRole;
  canManage: boolean;
  onAddAlumni: (payload: Omit<AlumniItem, 'id'>) => Promise<void>;
  onUpdateAlumni: (id: string, patch: Partial<AlumniItem>) => Promise<void>;
  onDeleteAlumni: (id: string) => Promise<void>;
}

const DEFAULT_PATHWAYS: AlumniPathway[] = [
  'SNBP',
  'SNBT',
  'Mandiri PTN',
  'Kedinasan',
  'PTS / Swasta',
  'Beasiswa',
  'Luar Negeri',
  'Lainnya',
];

export function AlumniView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  alumni,
  role,
  canManage,
  onAddAlumni,
  onUpdateAlumni,
  onDeleteAlumni,
}: AlumniViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('Semua');
  const [majorFilter, setMajorFilter] = useState<string>('Semua');
  const [campusFilter, setCampusFilter] = useState<string>('Semua');
  const [pathwayFilter, setPathwayFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    tahunLulusan: String(new Date().getFullYear()),
    nama: '',
    jurusan: '',
    kampus: '',
    jalur: 'SNBP',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    tahunLulusan: '',
    nama: '',
    jurusan: '',
    kampus: '',
    jalur: '',
  });

  const yearOptions = useMemo(() => {
    const unique = Array.from(new Set(alumni.map((a) => a.tahunLulusan))).sort((a, b) =>
      b.localeCompare(a)
    );
    return ['Semua', ...unique];
  }, [alumni]);

  const majorOptions = useMemo(() => {
    const unique = Array.from(new Set(alumni.map((a) => a.jurusan))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [alumni]);

  const campusOptions = useMemo(() => {
    const unique = Array.from(new Set(alumni.map((a) => a.kampus))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [alumni]);

  const pathwayOptions = useMemo(() => {
    const extras = Array.from(
      new Set(
        alumni
          .map((a) => a.jalur)
          .filter((j) => !DEFAULT_PATHWAYS.includes(j as AlumniPathway))
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));
    return ['Semua', ...DEFAULT_PATHWAYS, ...extras];
  }, [alumni]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alumni
      .filter((a) => (yearFilter === 'Semua' ? true : a.tahunLulusan === yearFilter))
      .filter((a) => (majorFilter === 'Semua' ? true : a.jurusan === majorFilter))
      .filter((a) => (campusFilter === 'Semua' ? true : a.kampus === campusFilter))
      .filter((a) => (pathwayFilter === 'Semua' ? true : a.jalur === pathwayFilter))
      .filter((a) => {
        if (!q) return true;
        return (
          a.nama.toLowerCase().includes(q) ||
          a.jurusan.toLowerCase().includes(q) ||
          a.kampus.toLowerCase().includes(q) ||
          a.jalur.toLowerCase().includes(q) ||
          a.tahunLulusan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const yearCmp = b.tahunLulusan.localeCompare(a.tahunLulusan);
        if (yearCmp !== 0) return yearCmp;
        return a.nama.localeCompare(b.nama, 'id');
      });
  }, [alumni, search, yearFilter, majorFilter, campusFilter, pathwayFilter]);

  const visibleYears = useMemo(() => {
    const yearsInFiltered = Array.from(new Set(filtered.map((a) => a.tahunLulusan))).sort(
      (a, b) => b.localeCompare(a)
    );
    if (yearFilter !== 'Semua') {
      return [yearFilter];
    }
    return yearsInFiltered;
  }, [filtered, yearFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    yearFilter !== 'Semua' ||
    majorFilter !== 'Semua' ||
    campusFilter !== 'Semua' ||
    pathwayFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setYearFilter('Semua');
    setMajorFilter('Semua');
    setCampusFilter('Semua');
    setPathwayFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    triggerSafeA4Print({ orientation: 'landscape' });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (
      !canManage ||
      !formState.tahunLulusan.trim() ||
      !formState.nama.trim() ||
      !formState.jurusan.trim() ||
      !formState.kampus.trim()
    ) {
      return;
    }
    setSubmitting(true);
    try {
      await onAddAlumni({
        tahunLulusan: formState.tahunLulusan.trim(),
        nama: formState.nama.trim(),
        jurusan: formState.jurusan.trim(),
        kampus: formState.kampus.trim(),
        jalur: formState.jalur.trim() || 'Lainnya',
      });
      setFormState((prev) => ({
        ...prev,
        nama: '',
        jurusan: '',
        kampus: '',
      }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: AlumniItem) {
    setEditingId(item.id);
    setEditState({
      tahunLulusan: item.tahunLulusan,
      nama: item.nama,
      jurusan: item.jurusan,
      kampus: item.kampus,
      jalur: item.jalur,
    });
  }

  async function saveEdit(id: string) {
    if (
      !canManage ||
      !editState.tahunLulusan.trim() ||
      !editState.nama.trim() ||
      !editState.jurusan.trim() ||
      !editState.kampus.trim()
    ) {
      return;
    }
    await onUpdateAlumni(id, {
      tahunLulusan: editState.tahunLulusan.trim(),
      nama: editState.nama.trim(),
      jurusan: editState.jurusan.trim(),
      kampus: editState.kampus.trim(),
      jalur: editState.jalur.trim() || 'Lainnya',
    });
    setEditingId(null);
  }

  const uniqueCampusCount = useMemo(
    () => new Set(filtered.map((a) => a.kampus)).size,
    [filtered]
  );
  const showAnalyticsDashboard = role === 'guru' || role === 'admin';

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header (only visible when printing by Guru/Admin) */}
      <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
              {schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
              REKAP DATA ALUMNI —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS ANGKATAN'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Sebaran Studi Lanjut & Perguruan Tinggi
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              Total ditampilkan: {filtered.length} alumni · {uniqueCampusCount} kampus
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Tahun Lulusan:</strong> {yearFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Jurusan:</strong> {majorFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kampus:</strong> {campusFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Jalur:</strong> {pathwayFilter}
          </span>
          {search.trim() && (
            <span>
              <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kata Kunci:</strong> &ldquo;{search.trim()}&rdquo;
            </span>
          )}
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            {filtered.length} alumni ditampilkan · {uniqueCampusCount} perguruan tinggi
            {!canManage && (
              <span className="ml-2 inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                <Lock className="h-3 w-3" />
                Mode {role === 'siswa' ? 'Siswa' : 'Orang Tua'} (Hanya Lihat)
              </span>
            )}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Alumni & Penelusuran Kampus
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            {canManage
              ? 'Kelola data lulusan, saring berdasarkan tahun lulusan, jurusan, kampus, atau jalur masuk, lalu cetak sesuai data tersaring.'
              : 'Lihat daftar sebaran lulusan sekolah berdasarkan tahun lulusan, jurusan, kampus tujuan, dan jalur penerimaan.'}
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
              Matriks Angkatan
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
                onClick={() =>
                  exportAlumniToCsv(
                    filtered,
                    yearFilter === 'Semua'
                      ? 'data-alumni-semua-angkatan'
                      : `data-alumni-${yearFilter}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadAlumniFormat()}
                onImportFile={async (file) => {
                  const items = await parseAlumniCsv(file);
                  for (const item of items) {
                    await onAddAlumni(item);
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
                Tambah Data Alumni
              </button>
            </>
          )}
        </div>
      </div>

      {/* Guru / Admin Add Alumni Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Input Data Alumni Baru
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tahun Lulusan
              </label>
              <input
                type="text"
                required
                value={formState.tahunLulusan}
                onChange={(e) =>
                  setFormState({ ...formState, tahunLulusan: e.target.value })
                }
                placeholder="Contoh: 2026"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Lengkap Alumni
              </label>
              <input
                type="text"
                required
                value={formState.nama}
                onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                placeholder="Contoh: Muhammad Rayyan Pratama"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jurusan / Program Studi
              </label>
              <input
                type="text"
                required
                value={formState.jurusan}
                onChange={(e) => setFormState({ ...formState, jurusan: e.target.value })}
                placeholder="Contoh: Teknik Informatika"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kampus / Perguruan Tinggi
              </label>
              <input
                type="text"
                required
                value={formState.kampus}
                onChange={(e) => setFormState({ ...formState, kampus: e.target.value })}
                placeholder="Contoh: Institut Teknologi Bandung (ITB)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jalur Masuk
              </label>
              <select
                value={formState.jalur}
                onChange={(e) => setFormState({ ...formState, jalur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {DEFAULT_PATHWAYS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Alumni'}
            </button>
          </div>
        </form>
      )}

      {/* Alumni Analytics Dashboard (Strictly Guru & Admin only) */}
      {showAnalyticsDashboard && (
        <AlumniAnalyticsDashboard
          allAlumni={alumni}
          filteredAlumni={filtered}
          yearFilter={yearFilter}
          pathwayFilter={pathwayFilter}
          campusFilter={campusFilter}
          onSelectYear={setYearFilter}
          onSelectPathway={setPathwayFilter}
          onSelectCampus={setCampusFilter}
          onResetFilters={resetFilters}
        />
      )}

      {/* Multi-Filter Bar */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama alumni, jurusan, atau kampus..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Tahun Lulusan"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y === 'Semua' ? 'Tahun Lulusan: Semua' : `Angkatan ${y}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jurusan"
            value={majorFilter}
            onChange={(e) => setMajorFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {majorOptions.map((m) => (
              <option key={m} value={m}>
                {m === 'Semua' ? 'Jurusan: Semua' : m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Kampus"
            value={campusFilter}
            onChange={(e) => setCampusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {campusOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kampus: Semua' : c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jalur"
            value={pathwayFilter}
            onChange={(e) => setPathwayFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {pathwayOptions.map((p) => (
              <option key={p} value={p}>
                {p === 'Semua' ? 'Jalur: Semua' : p}
              </option>
            ))}
          </select>
        </div>

        {/* Segmented Graduation Year Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {yearOptions.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setYearFilter(yr)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  yearFilter === yr
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {yr === 'Semua' ? 'Semua Angkatan' : `Lulusan ${yr}`}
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
          <table className="w-full min-w-[780px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2">Tahun Lulusan</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jurusan</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Kampus</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jalur</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 6 : 5}
                    className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Tidak ada data alumni yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = canManage && editingId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid">
                      {isEditing ? (
                        <>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.tahunLulusan}
                              onChange={(e) =>
                                setEditState({ ...editState, tahunLulusan: e.target.value })
                              }
                              className="w-20 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.nama}
                              onChange={(e) =>
                                setEditState({ ...editState, nama: e.target.value })
                              }
                              className="w-full min-w-[150px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.jurusan}
                              onChange={(e) =>
                                setEditState({ ...editState, jurusan: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.kampus}
                              onChange={(e) =>
                                setEditState({ ...editState, kampus: e.target.value })
                              }
                              className="w-full min-w-[170px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.jalur}
                              onChange={(e) =>
                                setEditState({ ...editState, jalur: e.target.value })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {pathwayOptions
                                .filter((p) => p !== 'Semua')
                                .map((p) => (
                                  <option key={p} value={p}>
                                    {p}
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
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.tahunLulusan}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.nama}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] print:px-3 print:py-2">
                            {item.jurusan}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.kampus}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap print:px-3 print:py-2">
                            {item.jalur}
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting data alumni"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteAlumni(item.id)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus data alumni"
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
        /* View Mode 2: Graduation Year Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleYears.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleYears.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada data alumni yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleYears.map((yr) => {
              const items = filtered.filter((a) => a.tahunLulusan === yr);
              return (
                <div
                  key={yr}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Angkatan {yr}
                    </h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} alumni
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] p-2 print:p-1.5">
                    {items.length === 0 ? (
                      <p className="px-2 py-6 text-center text-xs text-[#8C877D] dark:text-[#A09C92]">
                        Tidak ada data
                      </p>
                    ) : (
                      items.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 space-y-1 break-inside-avoid print:p-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap">
                              {item.jalur}
                            </span>
                            <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                              {item.tahunLulusan}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                            {item.nama}
                          </p>
                          <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                            {item.jurusan}
                          </p>
                          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92] print:text-[10px]">
                            {item.kampus}
                          </p>
                        </div>
                      ))
                    )}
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
