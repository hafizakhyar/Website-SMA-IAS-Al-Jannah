import { useMemo, useState } from 'react';
import { Download, Plus, Printer, Search, Trash2 } from 'lucide-react';
import type {
  AcademicPeriod,
  DayOfWeek,
  LessonScheduleItem,
  SubjectGroup,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportLessonsToCsv } from '../utils/formatters';
import { downloadScheduleFormat, parseScheduleCsv } from '../utils/formatTemplates';
import { triggerSafeA4Print } from '../utils/printCoordinator';

interface LessonScheduleViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  schedules: LessonScheduleItem[];
  isAdmin: boolean;
  canUseFormats?: boolean;
  onAddSchedule: (payload: Omit<LessonScheduleItem, 'id'>) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const DEFAULT_CLASSES = [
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

const DAYS: ('Semua' | DayOfWeek)[] = ['Semua', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
const DAY_ORDER: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
const GROUPS: ('Semua' | SubjectGroup)[] = [
  'Semua',
  'Wajib',
  'MIPA',
  'IPS',
  'Bahasa & Seni',
  'Kokurikuler P5',
];

export function LessonScheduleView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  schedules,
  isAdmin,
  canUseFormats,
  onAddSchedule,
  onDeleteSchedule,
}: LessonScheduleViewProps) {
  const canInput = isAdmin || Boolean(canUseFormats);
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [dayFilter, setDayFilter] = useState<'Semua' | DayOfWeek>('Semua');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [teacherFilter, setTeacherFilter] = useState<string>('Semua');
  const [subjectFilter, setSubjectFilter] = useState<string>('Semua');
  const [groupFilter, setGroupFilter] = useState<'Semua' | SubjectGroup>('Semua');
  const [showAddForm, setShowAddForm] = useState(false);

  const [formState, setFormState] = useState({
    hari: 'Senin' as DayOfWeek,
    jamKe: '1–2',
    waktu: '07:15 - 08:45',
    kelas: '10 X',
    mataPelajaran: '',
    kelompok: 'Wajib' as SubjectGroup,
    guru: '',
    ruang: 'R. 10-X',
  });

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(schedules.map((s) => s.kelas).filter((c) => !DEFAULT_CLASSES.includes(c)))
    ).sort();
    return ['Semua', ...DEFAULT_CLASSES, ...extras];
  }, [schedules]);

  const teacherOptions = useMemo(() => {
    const unique = Array.from(new Set(schedules.map((s) => s.guru))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [schedules]);

  const subjectOptions = useMemo(() => {
    const unique = Array.from(new Set(schedules.map((s) => s.mataPelajaran))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [schedules]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schedules
      .filter((s) => (dayFilter === 'Semua' ? true : s.hari === dayFilter))
      .filter((s) => (classFilter === 'Semua' ? true : s.kelas === classFilter))
      .filter((s) => (teacherFilter === 'Semua' ? true : s.guru === teacherFilter))
      .filter((s) => (subjectFilter === 'Semua' ? true : s.mataPelajaran === subjectFilter))
      .filter((s) => (groupFilter === 'Semua' ? true : s.kelompok === groupFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.mataPelajaran.toLowerCase().includes(q) ||
          s.guru.toLowerCase().includes(q) ||
          s.ruang.toLowerCase().includes(q) ||
          s.kelas.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const dayCmp = DAY_ORDER.indexOf(a.hari) - DAY_ORDER.indexOf(b.hari);
        if (dayCmp !== 0) return dayCmp;
        const timeCmp = a.waktu.localeCompare(b.waktu);
        if (timeCmp !== 0) return timeCmp;
        return a.kelas.localeCompare(b.kelas);
      });
  }, [schedules, search, dayFilter, classFilter, teacherFilter, subjectFilter, groupFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    dayFilter !== 'Semua' ||
    classFilter !== 'Semua' ||
    teacherFilter !== 'Semua' ||
    subjectFilter !== 'Semua' ||
    groupFilter !== 'Semua';

  const visibleDays = useMemo(
    () => DAY_ORDER.filter((d) => (dayFilter === 'Semua' ? true : d === dayFilter)),
    [dayFilter]
  );

  function resetFilters() {
    setSearch('');
    setDayFilter('Semua');
    setClassFilter('Semua');
    setTeacherFilter('Semua');
    setSubjectFilter('Semua');
    setGroupFilter('Semua');
  }

  function handlePrint() {
    triggerSafeA4Print({ orientation: 'landscape' });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!formState.mataPelajaran.trim() || !formState.kelas.trim()) return;
    await onAddSchedule({
      ...formState,
      mataPelajaran: formState.mataPelajaran.trim(),
      kelas: formState.kelas.trim(),
      guru: formState.guru.trim() || 'Guru Pengampu',
      ruang: formState.ruang.trim() || 'Ruang Kelas',
      tahunAjaran: selectedPeriod.tahunAjaran,
      semester: selectedPeriod.semester,
    });
    setFormState((prev) => ({ ...prev, mataPelajaran: '', guru: '' }));
    setShowAddForm(false);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header (only visible when printing) */}
      <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
              {schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
              JADWAL PELAJARAN —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS MINGGUAN'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} (
              {selectedPeriod.status})
            </p>
            <p className="mt-0.5 font-mono tabular-nums">
              Total ditampilkan: {filtered.length} sesi pelajaran
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Hari:</strong> {dayFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Mata Pelajaran:</strong> {subjectFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Guru:</strong> {teacherFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelompok:</strong> {groupFilter}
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
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} ·{' '}
            {filtered.length} sesi pelajaran
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Jadwal Pelajaran Sekolah
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Saring jadwal tatap muka berdasarkan kelas, guru pengampu, hari, atau mata
            pelajaran, lalu cetak langsung tampilan yang dipilih.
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
              Matriks Mingguan
            </button>
          </div>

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
              exportLessonsToCsv(
                filtered,
                `jadwal-pelajaran-${selectedPeriod.tahunAjaran.replace('/', '-')}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>

          {canInput && (
            <>
              <FormatToolbar
                onDownloadFormat={() => downloadScheduleFormat(selectedPeriod)}
                onImportFile={async (file) => {
                  const items = await parseScheduleCsv(file, selectedPeriod);
                  for (const item of items) {
                    await onAddSchedule(item);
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
                Tambah Jadwal
              </button>
            </>
          )}
        </div>
      </div>

      {/* Admin / Guru Add Schedule Form */}
      {canInput && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tambah Sesi Pelajaran ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Hari</label>
              <select
                value={formState.hari}
                onChange={(e) =>
                  setFormState({ ...formState, hari: e.target.value as DayOfWeek })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {DAY_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
              <select
                value={formState.kelas}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    kelas: e.target.value,
                    ruang: `R. ${e.target.value.replace(/\s+/g, '-')}`,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jam Ke-</label>
              <input
                type="text"
                value={formState.jamKe}
                onChange={(e) => setFormState({ ...formState, jamKe: e.target.value })}
                placeholder="1–2"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Waktu</label>
              <input
                type="text"
                value={formState.waktu}
                onChange={(e) => setFormState({ ...formState, waktu: e.target.value })}
                placeholder="07:15 - 08:45"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Mata Pelajaran
              </label>
              <input
                type="text"
                required
                value={formState.mataPelajaran}
                onChange={(e) =>
                  setFormState({ ...formState, mataPelajaran: e.target.value })
                }
                placeholder="Contoh: Matematika Peminatan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelompok</label>
              <select
                value={formState.kelompok}
                onChange={(e) =>
                  setFormState({ ...formState, kelompok: e.target.value as SubjectGroup })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {GROUPS.filter((g) => g !== 'Semua').map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Ruang</label>
              <input
                type="text"
                value={formState.ruang}
                onChange={(e) => setFormState({ ...formState, ruang: e.target.value })}
                placeholder="R. 10-X / Lab Fisika"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Guru Pengampu
              </label>
              <input
                type="text"
                value={formState.guru}
                onChange={(e) => setFormState({ ...formState, guru: e.target.value })}
                placeholder="Nama lengkap & gelar guru"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
            >
              Simpan Jadwal Pelajaran
            </button>
          </div>
        </form>
      )}

      {/* Multi-Filter Bar: Kelas, Guru, Hari, Mata Pelajaran, Kelompok, & Kata Kunci */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kata kunci mapel, guru, ruang, kelas..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Kelas"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kelas: Semua' : `Kelas ${c}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Mata Pelajaran"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            {subjectOptions.map((subj) => (
              <option key={subj} value={subj}>
                {subj === 'Semua' ? 'Mata Pelajaran: Semua' : subj}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Guru Pengampu"
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            {teacherOptions.map((teacher) => (
              <option key={teacher} value={teacher}>
                {teacher === 'Semua' ? 'Guru: Semua' : teacher}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Segmented Day Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setDayFilter(day)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  dayFilter === day
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {day === 'Semua' ? 'Semua Hari' : day}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Kelompok Mata Pelajaran"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as 'Semua' | SubjectGroup)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              {GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g === 'Semua' ? 'Kelompok: Semua' : g}
                </option>
              ))}
            </select>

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
      </div>

      {/* View Mode 1: Structured Table */}
      {viewMode === 'tabel' ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2">Hari & Jam</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Kelas</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Mata Pelajaran</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Kelompok</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Guru Pengampu</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Ruang</th>
                {isAdmin && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Tidak ada jadwal pelajaran yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid">
                    <td className="px-4 py-3 whitespace-nowrap print:px-3 print:py-2">
                      <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.hari}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                        Jam {item.jamKe} · {item.waktu}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap print:px-3 print:py-2">
                      {item.kelas}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                      {item.mataPelajaran}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-2">
                      {item.kelompok}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] print:px-3 print:py-2">
                      {item.guru}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-2">
                      {item.ruang}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right print:hidden">
                        <button
                          type="button"
                          onClick={() => onDeleteSchedule(item.id)}
                          className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                          title="Hapus sesi pelajaran"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* View Mode 2: 5-Day Notion Weekly Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-5 print:gap-2 ${
            visibleDays.length === 1 ? 'print:grid-cols-1' : 'print:grid-cols-5'
          }`}
        >
          {visibleDays.map((day) => {
            const items = filtered.filter((s) => s.hari === day);
            return (
              <div
                key={day}
                className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
              >
                <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                  <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{day}</h2>
                  <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    {items.length}
                  </span>
                </div>
                <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] p-2 print:p-1.5">
                  {items.length === 0 ? (
                    <p className="px-2 py-6 text-center text-xs text-[#8C877D] dark:text-[#A09C92]">
                      Tidak ada sesi
                    </p>
                  ) : (
                    items.map((item) => (
                      <div key={item.id} className="p-2.5 space-y-1 break-inside-avoid print:p-1.5">
                        <div className="flex items-center justify-between gap-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                          <span className="font-mono tabular-nums">{item.waktu}</span>
                          <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap">
                            {item.kelas}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                          {item.mataPelajaran}
                        </p>
                        <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                          {item.guru}
                        </p>
                        <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92] print:text-[10px]">
                          {item.ruang} · {item.kelompok}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
