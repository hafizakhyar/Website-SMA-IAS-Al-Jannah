import { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import type {
  AcademicPeriod,
  DayOfWeek,
  LessonScheduleItem,
  SubjectGroup,
} from '../types/portal';
import { exportLessonsToCsv } from '../utils/formatters';

interface LessonScheduleViewProps {
  selectedPeriod: AcademicPeriod;
  schedules: LessonScheduleItem[];
  isAdmin: boolean;
  onAddSchedule: (payload: Omit<LessonScheduleItem, 'id'>) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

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
  selectedPeriod,
  schedules,
  isAdmin,
  onAddSchedule,
  onDeleteSchedule,
}: LessonScheduleViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [dayFilter, setDayFilter] = useState<'Semua' | DayOfWeek>('Semua');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [groupFilter, setGroupFilter] = useState<'Semua' | SubjectGroup>('Semua');
  const [showAddForm, setShowAddForm] = useState(false);

  const [formState, setFormState] = useState({
    hari: 'Senin' as DayOfWeek,
    jamKe: '1–2',
    waktu: '07:15 - 08:45',
    kelas: 'XI MIPA 1',
    mataPelajaran: '',
    kelompok: 'Wajib' as SubjectGroup,
    guru: '',
    ruang: 'R. XI-1',
  });

  const classOptions = useMemo(() => {
    const unique = Array.from(new Set(schedules.map((s) => s.kelas))).sort();
    return ['Semua', ...unique];
  }, [schedules]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schedules
      .filter((s) => (dayFilter === 'Semua' ? true : s.hari === dayFilter))
      .filter((s) => (classFilter === 'Semua' ? true : s.kelas === classFilter))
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
  }, [schedules, search, dayFilter, classFilter, groupFilter]);

  function resetFilters() {
    setSearch('');
    setDayFilter('Semua');
    setClassFilter('Semua');
    setGroupFilter('Semua');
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
    <div className="mx-auto max-w-6xl space-y-5 pb-16">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} ·{' '}
            {filtered.length} sesi pelajaran
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            Jadwal Pelajaran Sekolah
          </h1>
          <p className="mt-1 text-sm text-[#4A4740]">
            Saring jadwal tatap muka berdasarkan kelas, hari, kelompok mata pelajaran,
            atau nama guru pengampu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] bg-[#F4F3F0] p-1">
            <button
              type="button"
              onClick={() => setViewMode('tabel')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'tabel'
                  ? 'bg-white text-[#1C1B18] shadow-sm'
                  : 'text-[#6B675F] hover:text-[#1C1B18]'
              }`}
            >
              Tampilan Tabel
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matriks')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'matriks'
                  ? 'bg-white text-[#1C1B18] shadow-sm'
                  : 'text-[#6B675F] hover:text-[#1C1B18]'
              }`}
            >
              Matriks Mingguan
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              exportLessonsToCsv(
                filtered,
                `jadwal-pelajaran-${selectedPeriod.tahunAjaran.replace('/', '-')}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#33312C] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Jadwal
            </button>
          )}
        </div>
      </div>

      {/* Admin Add Schedule Form */}
      {isAdmin && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18]">
              Tambah Sesi Pelajaran ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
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
              <label className="block text-xs font-medium text-[#6B675F]">Hari</label>
              <select
                value={formState.hari}
                onChange={(e) =>
                  setFormState({ ...formState, hari: e.target.value as DayOfWeek })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              >
                {DAY_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Kelas</label>
              <input
                type="text"
                required
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                placeholder="Contoh: XI MIPA 1"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Jam Ke-</label>
              <input
                type="text"
                value={formState.jamKe}
                onChange={(e) => setFormState({ ...formState, jamKe: e.target.value })}
                placeholder="1–2"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Waktu</label>
              <input
                type="text"
                value={formState.waktu}
                onChange={(e) => setFormState({ ...formState, waktu: e.target.value })}
                placeholder="07:15 - 08:45"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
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
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Kelompok</label>
              <select
                value={formState.kelompok}
                onChange={(e) =>
                  setFormState({ ...formState, kelompok: e.target.value as SubjectGroup })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              >
                {GROUPS.filter((g) => g !== 'Semua').map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Ruang</label>
              <input
                type="text"
                value={formState.ruang}
                onChange={(e) => setFormState({ ...formState, ruang: e.target.value })}
                placeholder="R. XI-1 / Lab Fisika"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F]">
                Guru Pengampu
              </label>
              <input
                type="text"
                value={formState.guru}
                onChange={(e) => setFormState({ ...formState, guru: e.target.value })}
                placeholder="Nama lengkap & gelar guru"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C]"
            >
              Simpan Jadwal Pelajaran
            </button>
          </div>
        </form>
      )}

      {/* Multi-Filter Bar */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari mata pelajaran, guru, ruang, atau kelas..."
              className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Kelas"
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
              aria-label="Filter Kelompok Mata Pelajaran"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as 'Semua' | SubjectGroup)}
              className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
            >
              {GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g === 'Semua' ? 'Kelompok: Semua' : g}
                </option>
              ))}
            </select>

            {(search || dayFilter !== 'Semua' || classFilter !== 'Semua' || groupFilter !== 'Semua') && (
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

        {/* Segmented Day Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] bg-[#F4F3F0] p-1">
          {DAYS.map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => setDayFilter(day)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                dayFilter === day
                  ? 'bg-white text-[#1C1B18] shadow-sm'
                  : 'text-[#6B675F] hover:text-[#1C1B18]'
              }`}
            >
              {day === 'Semua' ? 'Semua Hari' : day}
            </button>
          ))}
        </div>
      </div>

      {/* View Mode 1: Structured Table */}
      {viewMode === 'tabel' ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] bg-white">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] text-xs font-semibold text-[#4A4740]">
                <th className="px-4 py-3">Hari & Jam</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Mata Pelajaran</th>
                <th className="px-4 py-3">Kelompok</th>
                <th className="px-4 py-3">Guru Pengampu</th>
                <th className="px-4 py-3">Ruang</th>
                {isAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="px-4 py-12 text-center text-sm text-[#6B675F]"
                  >
                    Tidak ada jadwal pelajaran yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F7]">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-xs font-semibold text-[#1C1B18]">{item.hari}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] tabular-nums">
                        Jam {item.jamKe} · {item.waktu}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] whitespace-nowrap">
                      {item.kelas}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#1C1B18]">
                      {item.mataPelajaran}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4740] whitespace-nowrap">
                      {item.kelompok}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4740]">{item.guru}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A4740] whitespace-nowrap">
                      {item.ruang}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteSchedule(item.id)}
                          className="rounded p-1.5 text-rose-700 hover:bg-rose-50"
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
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {DAY_ORDER.filter((d) => (dayFilter === 'Semua' ? true : d === dayFilter)).map(
            (day) => {
              const items = filtered.filter((s) => s.hari === day);
              return (
                <div
                  key={day}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] bg-white"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] bg-[#F4F3F0] px-3.5 py-2.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18]">{day}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] p-2">
                    {items.length === 0 ? (
                      <p className="px-2 py-6 text-center text-xs text-[#8C877D]">
                        Tidak ada sesi
                      </p>
                    ) : (
                      items.map((item) => (
                        <div key={item.id} className="p-2.5 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-[#6B675F]">
                            <span className="font-mono tabular-nums">{item.waktu}</span>
                            <span className="font-semibold text-[#1C1B18]">
                              {item.kelas}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#1C1B18]">
                            {item.mataPelajaran}
                          </p>
                          <p className="text-[11px] text-[#4A4740]">{item.guru}</p>
                          <p className="text-[11px] text-[#6B675F]">
                            {item.ruang} · {item.kelompok}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}
    </div>
  );
}
