import { useMemo, useState } from 'react';
import {
  Check,
  ContactRound,
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { StudentItem, StudentStatus } from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportStudentsToCsv } from '../utils/formatters';
import { downloadStudentFormat, parseStudentCsv } from '../utils/formatTemplates';

interface StudentsViewProps {
  schoolName?: string;
  students: StudentItem[];
  canManage: boolean;
  onAddStudent: (payload: Omit<StudentItem, 'id'>) => Promise<void>;
  onUpdateStudent: (id: string, patch: Partial<StudentItem>) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onOpenStudentProfile?: (studentIdOrName: string) => void;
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

const STUDENT_STATUSES: StudentStatus[] = ['Aktif', 'Mutasi', 'Lulus', 'Cuti'];

export function StudentsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  students,
  canManage,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onOpenStudentProfile,
}: StudentsViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [genderFilter, setGenderFilter] = useState<string>('Semua');
  const [yearFilter, setYearFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    nis: '',
    nama: '',
    kelas: '10 X',
    jenisKelamin: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    tahunMasuk: String(new Date().getFullYear()),
    status: 'Aktif' as StudentStatus,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    nis: '',
    nama: '',
    kelas: '10 X',
    jenisKelamin: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    tahunMasuk: '',
    status: 'Aktif' as StudentStatus,
  });

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(students.map((s) => s.kelas).filter((c) => !DEFAULT_CLASSES.includes(c)))
    ).sort();
    return ['Semua', ...DEFAULT_CLASSES, ...extras];
  }, [students]);

  const yearOptions = useMemo(() => {
    const unique = Array.from(new Set(students.map((s) => s.tahunMasuk))).sort((a, b) =>
      b.localeCompare(a)
    );
    return ['Semua', ...unique];
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => (classFilter === 'Semua' ? true : s.kelas === classFilter))
      .filter((s) => (genderFilter === 'Semua' ? true : s.jenisKelamin === genderFilter))
      .filter((s) => (yearFilter === 'Semua' ? true : s.tahunMasuk === yearFilter))
      .filter((s) => (statusFilter === 'Semua' ? true : s.status === statusFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.nama.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.kelas.toLowerCase().includes(q) ||
          s.tahunMasuk.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const clsCmp = a.kelas.localeCompare(b.kelas, 'id');
        if (clsCmp !== 0) return clsCmp;
        return a.nama.localeCompare(b.nama, 'id');
      });
  }, [students, search, classFilter, genderFilter, yearFilter, statusFilter]);

  const visibleClasses = useMemo(() => {
    const classesInFiltered = Array.from(new Set(filtered.map((s) => s.kelas))).sort((a, b) => {
      const ia = DEFAULT_CLASSES.indexOf(a);
      const ib = DEFAULT_CLASSES.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'id');
    });
    if (classFilter !== 'Semua') return [classFilter];
    return classesInFiltered;
  }, [filtered, classFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    classFilter !== 'Semua' ||
    genderFilter !== 'Semua' ||
    yearFilter !== 'Semua' ||
    statusFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setClassFilter('Semua');
    setGenderFilter('Semua');
    setYearFilter('Semua');
    setStatusFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    window.print();
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.nama.trim() || !formState.kelas.trim()) return;
    setSubmitting(true);
    try {
      await onAddStudent({
        nis: formState.nis.trim() || `NIS-${Math.floor(100000 + Math.random() * 899999)}`,
        nama: formState.nama.trim(),
        kelas: formState.kelas.trim(),
        jenisKelamin: formState.jenisKelamin,
        tahunMasuk: formState.tahunMasuk.trim() || String(new Date().getFullYear()),
        status: formState.status,
      });
      setFormState((prev) => ({ ...prev, nis: '', nama: '' }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: StudentItem) {
    setEditingId(item.id);
    setEditState({
      nis: item.nis,
      nama: item.nama,
      kelas: item.kelas,
      jenisKelamin: item.jenisKelamin,
      tahunMasuk: item.tahunMasuk,
      status: item.status,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.nama.trim() || !editState.kelas.trim()) return;
    await onUpdateStudent(id, {
      nis: editState.nis.trim(),
      nama: editState.nama.trim(),
      kelas: editState.kelas.trim(),
      jenisKelamin: editState.jenisKelamin,
      tahunMasuk: editState.tahunMasuk.trim(),
      status: editState.status,
    });
    setEditingId(null);
  }

  const activeCount = useMemo(
    () => filtered.filter((s) => s.status === 'Aktif').length,
    [filtered]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740]">
              {schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18]">
              DATA INDUK SISWA — {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS KELAS'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740]">
            <p className="font-semibold text-[#1C1B18]">Buku Induk Siswa Aktif &amp; Angkatan</p>
            <p className="mt-0.5 font-mono tabular-nums">
              Total ditampilkan: {filtered.length} siswa ({activeCount} aktif)
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] pt-2 text-[11px] text-[#4A4740]">
          <span>
            <strong className="text-[#1C1B18]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Jenis Kelamin:</strong> {genderFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Angkatan:</strong> {yearFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Status:</strong> {statusFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] tabular-nums">
            {filtered.length} siswa ditampilkan · {activeCount} berstatus Aktif
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            Data Siswa Sekolah
          </h1>
          <p className="mt-1 text-sm text-[#4A4740]">
            Kelola data peserta didik berdasarkan kelas, angkatan masuk, dan status keaktifan,
            lalu ekspor atau cetak sesuai hasil filter.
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
              Matriks Kelas
            </button>
          </div>

          {canManage && (
            <>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak {viewMode === 'tabel' ? 'Tabel' : 'Matriks'}
              </button>

              <button
                type="button"
                onClick={() =>
                  exportStudentsToCsv(
                    filtered,
                    classFilter === 'Semua'
                      ? 'data-siswa-semua-kelas'
                      : `data-siswa-${classFilter.toLowerCase().replace(/\s+/g, '-')}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadStudentFormat()}
                onImportFile={async (file) => {
                  const items = await parseStudentCsv(file);
                  for (const item of items) {
                    await onAddStudent(item);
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
                Tambah Data Siswa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Student Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18]">Input Data Siswa Baru</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] hover:text-[#1C1B18]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">NIS / NISN</label>
              <input
                type="text"
                value={formState.nis}
                onChange={(e) => setFormState({ ...formState, nis: e.target.value })}
                placeholder="Contoh: 26271001"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Nama Lengkap Siswa</label>
              <input
                type="text"
                required
                value={formState.nama}
                onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                placeholder="Contoh: Ahmad Fauzan Ramadhan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Kelas</label>
              <select
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {DEFAULT_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Jenis Kelamin</label>
              <select
                value={formState.jenisKelamin}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    jenisKelamin: e.target.value as 'Laki-laki' | 'Perempuan',
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Tahun Masuk</label>
              <input
                type="text"
                value={formState.tahunMasuk}
                onChange={(e) => setFormState({ ...formState, tahunMasuk: e.target.value })}
                placeholder="2026"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-[#6B675F]">Status:</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as StudentStatus })
                }
                className="rounded-md border border-[#D6D3CB] bg-white px-3 py-1.5 text-xs"
              >
                {STUDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Siswa'}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Filter Bar */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] bg-white p-4 print:hidden">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NIS, atau kelas..."
              className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Kelas"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-2"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kelas: Semua' : `Kelas ${c}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jenis Kelamin"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-2"
          >
            <option value="Semua">Gender: Semua</option>
            <option value="Laki-laki">Laki-laki</option>
            <option value="Perempuan">Perempuan</option>
          </select>

          <select
            aria-label="Filter Angkatan Masuk"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-2"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y === 'Semua' ? 'Angkatan: Semua' : `Masuk ${y}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Siswa"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-2"
          >
            <option value="Semua">Status: Semua</option>
            {STUDENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] bg-[#F4F3F0] p-1">
            {classOptions.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  classFilter === cls
                    ? 'bg-white text-[#1C1B18] shadow-sm'
                    : 'text-[#6B675F] hover:text-[#1C1B18]'
                }`}
              >
                {cls === 'Semua' ? 'Semua Kelas' : cls}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-[#E7E5E0] px-3 py-2 text-xs font-medium text-[#6B675F] hover:bg-[#F4F3F0] hover:text-[#1C1B18] whitespace-nowrap shrink-0"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* View Mode 1: Structured Table */}
      {viewMode === 'tabel' ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] bg-white print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] text-xs font-semibold text-[#4A4740]">
                <th className="px-4 py-3 print:px-3 print:py-2">NIS / NISN</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Siswa</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Kelas</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jenis Kelamin</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Angkatan</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Status</th>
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
                    Tidak ada data siswa yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = canManage && editingId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F7] break-inside-avoid">
                      {isEditing ? (
                        <>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.nis}
                              onChange={(e) =>
                                setEditState({ ...editState, nis: e.target.value })
                              }
                              className="w-24 rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.nama}
                              onChange={(e) =>
                                setEditState({ ...editState, nama: e.target.value })
                              }
                              className="w-full min-w-[160px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.kelas}
                              onChange={(e) =>
                                setEditState({ ...editState, kelas: e.target.value })
                              }
                              className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                            >
                              {DEFAULT_CLASSES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.jenisKelamin}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  jenisKelamin: e.target.value as 'Laki-laki' | 'Perempuan',
                                })
                              }
                              className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                            >
                              <option value="Laki-laki">Laki-laki</option>
                              <option value="Perempuan">Perempuan</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.tahunMasuk}
                              onChange={(e) =>
                                setEditState({ ...editState, tahunMasuk: e.target.value })
                              }
                              className="w-16 rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.status}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  status: e.target.value as StudentStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                            >
                              {STUDENT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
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
                          <td className="px-4 py-3 font-mono text-xs text-[#6B675F] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.nis}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#1C1B18] print:px-3 print:py-2">
                            {item.nama}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] whitespace-nowrap print:px-3 print:py-2">
                            {item.kelas}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] whitespace-nowrap print:px-3 print:py-2">
                            {item.jenisKelamin}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.tahunMasuk}
                          </td>
                          <td
                            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap print:px-3 print:py-2 ${
                              item.status === 'Aktif'
                                ? 'text-emerald-700'
                                : item.status === 'Lulus'
                                  ? 'text-teal-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {item.status}
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                              {onOpenStudentProfile && (
                                <button
                                  type="button"
                                  onClick={() => onOpenStudentProfile(item.id)}
                                  className="mr-1.5 inline-flex items-center gap-1 rounded border border-[#E7E5E0] bg-white px-2 py-1 text-[11px] font-medium text-teal-800 hover:bg-[#F4F3F0] whitespace-nowrap"
                                  title="Buka Profil Siswa Lengkap"
                                >
                                  <ContactRound className="h-3 w-3" />
                                  Profil
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] hover:bg-[#F4F3F0]"
                                title="Sunting data siswa"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteStudent(item.id)}
                                className="rounded p-1.5 text-rose-700 hover:bg-rose-50"
                                title="Hapus data siswa"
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
        /* View Mode 2: Class Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleClasses.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleClasses.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] bg-white px-4 py-12 text-center text-sm text-[#6B675F]">
              Tidak ada data siswa yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleClasses.map((cls) => {
              const items = filtered.filter((s) => s.kelas === cls);
              return (
                <div
                  key={cls}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] bg-white print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] bg-[#F4F3F0] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18]">Kelas {cls}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] tabular-nums">
                      {items.length} siswa
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] p-2 print:p-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 space-y-1 break-inside-avoid print:p-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-[#6B675F] tabular-nums">
                            {item.nis}
                          </span>
                          <span
                            className={`font-semibold ${
                              item.status === 'Aktif' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#1C1B18] print:text-[11px]">
                            {item.nama}
                          </p>
                          {onOpenStudentProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenStudentProfile(item.id)}
                              className="inline-flex items-center gap-1 rounded border border-[#E7E5E0] bg-white px-1.5 py-0.5 text-[10px] font-medium text-teal-800 hover:bg-[#F4F3F0] print:hidden whitespace-nowrap shrink-0"
                              title="Buka Profil Siswa"
                            >
                              <ContactRound className="h-2.5 w-2.5" />
                              Profil
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-[#4A4740] print:text-[10px]">
                          {item.jenisKelamin} · Angkatan {item.tahunMasuk}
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
