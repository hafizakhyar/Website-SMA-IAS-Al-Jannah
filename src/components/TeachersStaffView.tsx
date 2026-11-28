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
import type { EmploymentStatus, TeacherStaffItem } from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportTeachersToCsv } from '../utils/formatters';
import { downloadTeacherFormat, parseTeacherCsv } from '../utils/formatTemplates';

interface TeachersStaffViewProps {
  schoolName?: string;
  teachers: TeacherStaffItem[];
  canManage: boolean;
  onAddTeacher: (payload: Omit<TeacherStaffItem, 'id'>) => Promise<void>;
  onUpdateTeacher: (id: string, patch: Partial<TeacherStaffItem>) => Promise<void>;
  onDeleteTeacher: (id: string) => Promise<void>;
}

const EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  'Guru Tetap Yayasan',
  'PNS / ASN',
  'Guru Tidak Tetap',
  'Staf Kependidikan',
];

export function TeachersStaffView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  teachers,
  canManage,
  onAddTeacher,
  onUpdateTeacher,
  onDeleteTeacher,
}: TeachersStaffViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [fieldFilter, setFieldFilter] = useState<string>('Semua');
  const [roleFilter, setRoleFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    nip: '',
    nama: '',
    jabatan: '',
    bidang: '',
    statusKepegawaian: 'Guru Tetap Yayasan' as EmploymentStatus,
    noHp: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    nip: '',
    nama: '',
    jabatan: '',
    bidang: '',
    statusKepegawaian: 'Guru Tetap Yayasan' as EmploymentStatus,
    noHp: '',
  });

  const fieldOptions = useMemo(() => {
    const unique = Array.from(new Set(teachers.map((t) => t.bidang))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [teachers]);

  const roleOptions = useMemo(() => {
    const unique = Array.from(new Set(teachers.map((t) => t.jabatan))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [teachers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers
      .filter((t) => (statusFilter === 'Semua' ? true : t.statusKepegawaian === statusFilter))
      .filter((t) => (fieldFilter === 'Semua' ? true : t.bidang === fieldFilter))
      .filter((t) => (roleFilter === 'Semua' ? true : t.jabatan === roleFilter))
      .filter((t) => {
        if (!q) return true;
        return (
          t.nama.toLowerCase().includes(q) ||
          t.nip.toLowerCase().includes(q) ||
          t.jabatan.toLowerCase().includes(q) ||
          t.bidang.toLowerCase().includes(q) ||
          t.noHp.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [teachers, search, statusFilter, fieldFilter, roleFilter]);

  const visibleStatuses = useMemo(() => {
    if (statusFilter !== 'Semua') return [statusFilter as EmploymentStatus];
    return EMPLOYMENT_STATUSES.filter((st) =>
      filtered.some((t) => t.statusKepegawaian === st)
    );
  }, [filtered, statusFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    statusFilter !== 'Semua' ||
    fieldFilter !== 'Semua' ||
    roleFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setStatusFilter('Semua');
    setFieldFilter('Semua');
    setRoleFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    window.print();
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.nama.trim() || !formState.jabatan.trim()) return;
    setSubmitting(true);
    try {
      await onAddTeacher({
        nip: formState.nip.trim() || `NUPTK-${Math.floor(10000 + Math.random() * 89999)}`,
        nama: formState.nama.trim(),
        jabatan: formState.jabatan.trim(),
        bidang: formState.bidang.trim() || 'Umum',
        statusKepegawaian: formState.statusKepegawaian,
        noHp: formState.noHp.trim() || '-',
      });
      setFormState((prev) => ({ ...prev, nip: '', nama: '', jabatan: '', bidang: '', noHp: '' }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: TeacherStaffItem) {
    setEditingId(item.id);
    setEditState({
      nip: item.nip,
      nama: item.nama,
      jabatan: item.jabatan,
      bidang: item.bidang,
      statusKepegawaian: item.statusKepegawaian,
      noHp: item.noHp,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.nama.trim() || !editState.jabatan.trim()) return;
    await onUpdateTeacher(id, {
      nip: editState.nip.trim(),
      nama: editState.nama.trim(),
      jabatan: editState.jabatan.trim(),
      bidang: editState.bidang.trim(),
      statusKepegawaian: editState.statusKepegawaian,
      noHp: editState.noHp.trim(),
    });
    setEditingId(null);
  }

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
              DATA GURU &amp; STAF KEPENDIDIKAN —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS KEPEGAWAIAN'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740]">
            <p className="font-semibold text-[#1C1B18]">Direktori Pendidik &amp; Tenaga Kependidikan</p>
            <p className="mt-0.5 font-mono tabular-nums">
              Total ditampilkan: {filtered.length} personel
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] pt-2 text-[11px] text-[#4A4740]">
          <span>
            <strong className="text-[#1C1B18]">Status:</strong> {statusFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Bidang/Mapel:</strong> {fieldFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Jabatan:</strong> {roleFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] tabular-nums">
            {filtered.length} guru &amp; staf ditampilkan
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            Data Guru dan Staf
          </h1>
          <p className="mt-1 text-sm text-[#4A4740]">
            Kelola direktori pendidik, wali kelas, pembina tahsin/tahfiz, serta staf
            kependidikan sekolah, lengkap dengan ekspor CSV dan cetak hasil filter.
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
              Matriks Status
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
                onClick={() => exportTeachersToCsv(filtered, 'data-guru-dan-staf')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadTeacherFormat()}
                onImportFile={async (file) => {
                  const items = await parseTeacherCsv(file);
                  for (const item of items) {
                    await onAddTeacher(item);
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
                Tambah Guru / Staf
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Teacher/Staff Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18]">
              Input Data Guru / Staf Baru
            </h2>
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
              <label className="block text-xs font-medium text-[#6B675F]">NIP / NUPTK</label>
              <input
                type="text"
                value={formState.nip}
                onChange={(e) => setFormState({ ...formState, nip: e.target.value })}
                placeholder="Contoh: NUPTK-202601"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
                Nama Lengkap &amp; Gelar
              </label>
              <input
                type="text"
                required
                value={formState.nama}
                onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                placeholder="Contoh: Ustadz Ahmad Fauzi, S.Pd.I."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Jabatan / Tugas</label>
              <input
                type="text"
                required
                value={formState.jabatan}
                onChange={(e) => setFormState({ ...formState, jabatan: e.target.value })}
                placeholder="Contoh: Wali Kelas 10 X & Guru Mapel"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">No. HP</label>
              <input
                type="text"
                value={formState.noHp}
                onChange={(e) => setFormState({ ...formState, noHp: e.target.value })}
                placeholder="0812-xxxx-xxxx"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F]">
                Bidang / Mata Pelajaran
              </label>
              <input
                type="text"
                value={formState.bidang}
                onChange={(e) => setFormState({ ...formState, bidang: e.target.value })}
                placeholder="Contoh: Biologi Alam & Sains / Administrasi TU"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F]">
                Status Kepegawaian
              </label>
              <select
                value={formState.statusKepegawaian}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    statusKepegawaian: e.target.value as EmploymentStatus,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {EMPLOYMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Guru / Staf'}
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
              placeholder="Cari nama, NIP, jabatan, atau mapel..."
              className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Status Kepegawaian"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-3"
          >
            <option value="Semua">Status: Semua</option>
            {EMPLOYMENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Bidang / Mapel"
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-3"
          >
            {fieldOptions.map((f) => (
              <option key={f} value={f}>
                {f === 'Semua' ? 'Bidang / Mapel: Semua' : f}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jabatan"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-2"
          >
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {r === 'Semua' ? 'Jabatan: Semua' : r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] bg-[#F4F3F0] p-1">
            {['Semua', ...EMPLOYMENT_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white text-[#1C1B18] shadow-sm'
                    : 'text-[#6B675F] hover:text-[#1C1B18]'
                }`}
              >
                {st === 'Semua' ? 'Semua Status' : st}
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
          <table className="w-full min-w-[820px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] text-xs font-semibold text-[#4A4740]">
                <th className="px-4 py-3 print:px-3 print:py-2">NIP / NUPTK</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Lengkap</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jabatan</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Bidang / Mapel</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Status Kepegawaian</th>
                <th className="px-4 py-3 print:px-3 print:py-2">No. HP</th>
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
                    Tidak ada data guru/staf yang sesuai dengan filter saat ini.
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
                              value={editState.nip}
                              onChange={(e) =>
                                setEditState({ ...editState, nip: e.target.value })
                              }
                              className="w-28 rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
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
                            <input
                              type="text"
                              value={editState.jabatan}
                              onChange={(e) =>
                                setEditState({ ...editState, jabatan: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.bidang}
                              onChange={(e) =>
                                setEditState({ ...editState, bidang: e.target.value })
                              }
                              className="w-full min-w-[120px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.statusKepegawaian}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  statusKepegawaian: e.target.value as EmploymentStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                            >
                              {EMPLOYMENT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.noHp}
                              onChange={(e) =>
                                setEditState({ ...editState, noHp: e.target.value })
                              }
                              className="w-28 rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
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
                          <td className="px-4 py-3 font-mono text-xs text-[#6B675F] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.nip}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#1C1B18] print:px-3 print:py-2">
                            {item.nama}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] print:px-3 print:py-2">
                            {item.jabatan}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#1C1B18] print:px-3 print:py-2">
                            {item.bidang}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-teal-800 whitespace-nowrap print:px-3 print:py-2">
                            {item.statusKepegawaian}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.noHp}
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] hover:bg-[#F4F3F0]"
                                title="Sunting data guru/staf"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTeacher(item.id)}
                                className="rounded p-1.5 text-rose-700 hover:bg-rose-50"
                                title="Hapus data guru/staf"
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
        /* View Mode 2: Employment Status Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleStatuses.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleStatuses.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] bg-white px-4 py-12 text-center text-sm text-[#6B675F]">
              Tidak ada data guru/staf yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleStatuses.map((st) => {
              const items = filtered.filter((t) => t.statusKepegawaian === st);
              return (
                <div
                  key={st}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] bg-white print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] bg-[#F4F3F0] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18]">{st}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] tabular-nums">
                      {items.length} orang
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
                            {item.nip}
                          </span>
                          <span className="font-mono text-[#4A4740] tabular-nums">
                            {item.noHp}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#1C1B18] print:text-[11px]">
                          {item.nama}
                        </p>
                        <p className="text-[11px] text-[#4A4740] print:text-[10px]">
                          {item.jabatan}
                        </p>
                        <p className="text-[11px] font-medium text-teal-800 print:text-[10px]">
                          {item.bidang}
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
