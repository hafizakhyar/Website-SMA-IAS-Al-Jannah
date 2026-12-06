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
import type { ClassLevel, ClassRoomItem } from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportClassesToCsv } from '../utils/formatters';
import { downloadClassFormat, parseClassCsv } from '../utils/formatTemplates';
import { triggerSafeA4Print } from '../utils/printCoordinator';

interface ClassesViewProps {
  schoolName?: string;
  classes: ClassRoomItem[];
  canManage: boolean;
  onAddClass: (payload: Omit<ClassRoomItem, 'id'>) => Promise<void>;
  onUpdateClass: (id: string, patch: Partial<ClassRoomItem>) => Promise<void>;
  onDeleteClass: (id: string) => Promise<void>;
}

const CLASS_LEVELS: ClassLevel[] = ['Kelas 10', 'Kelas 11', 'Kelas 12'];

export function ClassesView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  classes,
  canManage,
  onAddClass,
  onUpdateClass,
  onDeleteClass,
}: ClassesViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('Semua');
  const [programFilter, setProgramFilter] = useState<string>('Semua');
  const [waliFilter, setWaliFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    tingkat: 'Kelas 10' as ClassLevel,
    namaKelas: '',
    program: 'Fase E (Umum)',
    waliKelas: '',
    ruang: '',
    jumlahSiswa: 30,
    kapasitas: 32,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    tingkat: 'Kelas 10' as ClassLevel,
    namaKelas: '',
    program: '',
    waliKelas: '',
    ruang: '',
    jumlahSiswa: 30,
    kapasitas: 32,
  });

  const programOptions = useMemo(() => {
    const unique = Array.from(new Set(classes.map((c) => c.program))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [classes]);

  const waliOptions = useMemo(() => {
    const unique = Array.from(new Set(classes.map((c) => c.waliKelas))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [classes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes
      .filter((c) => (levelFilter === 'Semua' ? true : c.tingkat === levelFilter))
      .filter((c) => (programFilter === 'Semua' ? true : c.program === programFilter))
      .filter((c) => (waliFilter === 'Semua' ? true : c.waliKelas === waliFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.namaKelas.toLowerCase().includes(q) ||
          c.waliKelas.toLowerCase().includes(q) ||
          c.program.toLowerCase().includes(q) ||
          c.ruang.toLowerCase().includes(q) ||
          c.tingkat.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas, 'id'));
  }, [classes, search, levelFilter, programFilter, waliFilter]);

  const visibleLevels = useMemo(() => {
    if (levelFilter !== 'Semua') return [levelFilter as ClassLevel];
    return CLASS_LEVELS.filter((lvl) => filtered.some((c) => c.tingkat === lvl));
  }, [filtered, levelFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    levelFilter !== 'Semua' ||
    programFilter !== 'Semua' ||
    waliFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setLevelFilter('Semua');
    setProgramFilter('Semua');
    setWaliFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    triggerSafeA4Print({ orientation: 'landscape' });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaKelas.trim() || !formState.waliKelas.trim()) return;
    setSubmitting(true);
    try {
      await onAddClass({
        tingkat: formState.tingkat,
        namaKelas: formState.namaKelas.trim(),
        program: formState.program.trim() || 'Fase E (Umum)',
        waliKelas: formState.waliKelas.trim(),
        ruang: formState.ruang.trim() || `R. ${formState.namaKelas.trim()}`,
        jumlahSiswa: Math.max(0, Number(formState.jumlahSiswa) || 0),
        kapasitas: Math.max(1, Number(formState.kapasitas) || 32),
      });
      setFormState((prev) => ({
        ...prev,
        namaKelas: '',
        waliKelas: '',
        ruang: '',
      }));
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: ClassRoomItem) {
    setEditingId(item.id);
    setEditState({
      tingkat: item.tingkat,
      namaKelas: item.namaKelas,
      program: item.program,
      waliKelas: item.waliKelas,
      ruang: item.ruang,
      jumlahSiswa: item.jumlahSiswa,
      kapasitas: item.kapasitas,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaKelas.trim() || !editState.waliKelas.trim()) return;
    await onUpdateClass(id, {
      tingkat: editState.tingkat,
      namaKelas: editState.namaKelas.trim(),
      program: editState.program.trim(),
      waliKelas: editState.waliKelas.trim(),
      ruang: editState.ruang.trim(),
      jumlahSiswa: Math.max(0, Number(editState.jumlahSiswa) || 0),
      kapasitas: Math.max(1, Number(editState.kapasitas) || 32),
    });
    setEditingId(null);
  }

  const totalStudents = useMemo(
    () => filtered.reduce((acc, c) => acc + Number(c.jumlahSiswa || 0), 0),
    [filtered]
  );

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
              DATA ROMBONGAN BELAJAR &amp; KELAS —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS TINGKAT'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Rekap Kelas, Wali Kelas &amp; Kapasitas</p>
            <p className="mt-0.5 font-mono tabular-nums">
              {filtered.length} rombongan belajar · {totalStudents} siswa
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Tingkat:</strong> {levelFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Program:</strong> {programFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Wali Kelas:</strong> {waliFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            {filtered.length} kelas ditampilkan · {totalStudents} total siswa terdaftar
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Kelas &amp; Wali Kelas
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Kelola daftar rombongan belajar, program peminatan, ruang kelas, wali kelas, serta
            kapasitas siswa, lalu ekspor CSV atau cetak hasil filter.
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
              Matriks Tingkat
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
                onClick={() => exportClassesToCsv(filtered, 'data-kelas')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadClassFormat()}
                onImportFile={async (file) => {
                  const items = await parseClassCsv(file);
                  for (const item of items) {
                    await onAddClass(item);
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
                Tambah Data Kelas
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Class Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Input Data Kelas Baru</h2>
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tingkat</label>
              <select
                value={formState.tingkat}
                onChange={(e) =>
                  setFormState({ ...formState, tingkat: e.target.value as ClassLevel })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {CLASS_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Kelas</label>
              <input
                type="text"
                required
                value={formState.namaKelas}
                onChange={(e) => setFormState({ ...formState, namaKelas: e.target.value })}
                placeholder="Contoh: 10 X / 11 IPA 1"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Program / Peminatan
              </label>
              <input
                type="text"
                value={formState.program}
                onChange={(e) => setFormState({ ...formState, program: e.target.value })}
                placeholder="Fase E / MIPA / IPS"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Wali Kelas</label>
              <input
                type="text"
                required
                value={formState.waliKelas}
                onChange={(e) => setFormState({ ...formState, waliKelas: e.target.value })}
                placeholder="Nama guru wali kelas"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Ruang</label>
              <input
                type="text"
                value={formState.ruang}
                onChange={(e) => setFormState({ ...formState, ruang: e.target.value })}
                placeholder="R. 10-X"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jumlah Siswa</label>
              <input
                type="number"
                min={0}
                value={formState.jumlahSiswa}
                onChange={(e) =>
                  setFormState({ ...formState, jumlahSiswa: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kapasitas</label>
              <input
                type="number"
                min={1}
                value={formState.kapasitas}
                onChange={(e) =>
                  setFormState({ ...formState, kapasitas: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Kelas'}
            </button>
          </div>
        </form>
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
              placeholder="Cari nama kelas, wali kelas, atau ruang..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Tingkat Kelas"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Tingkat: Semua</option>
            {CLASS_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Program Peminatan"
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            {programOptions.map((p) => (
              <option key={p} value={p}>
                {p === 'Semua' ? 'Program: Semua' : p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Wali Kelas"
            value={waliFilter}
            onChange={(e) => setWaliFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            {waliOptions.map((w) => (
              <option key={w} value={w}>
                {w === 'Semua' ? 'Wali Kelas: Semua' : w}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {['Semua', ...CLASS_LEVELS].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  levelFilter === lvl
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {lvl === 'Semua' ? 'Semua Tingkat' : lvl}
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
                <th className="px-4 py-3 print:px-3 print:py-2">Tingkat</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Kelas</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Program / Peminatan</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Wali Kelas</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Ruang</th>
                <th className="px-4 py-3 text-right print:px-3 print:py-2">Siswa / Kapasitas</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 7 : 6}
                    className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Tidak ada data kelas yang sesuai dengan filter saat ini.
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
                            <select
                              value={editState.tingkat}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  tingkat: e.target.value as ClassLevel,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {CLASS_LEVELS.map((lvl) => (
                                <option key={lvl} value={lvl}>
                                  {lvl}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.namaKelas}
                              onChange={(e) =>
                                setEditState({ ...editState, namaKelas: e.target.value })
                              }
                              className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.program}
                              onChange={(e) =>
                                setEditState({ ...editState, program: e.target.value })
                              }
                              className="w-full min-w-[110px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.waliKelas}
                              onChange={(e) =>
                                setEditState({ ...editState, waliKelas: e.target.value })
                              }
                              className="w-full min-w-[160px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.ruang}
                              onChange={(e) =>
                                setEditState({ ...editState, ruang: e.target.value })
                              }
                              className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={editState.jumlahSiswa}
                                onChange={(e) =>
                                  setEditState({
                                    ...editState,
                                    jumlahSiswa: Number(e.target.value),
                                  })
                                }
                                className="w-14 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-1.5 py-1 font-mono text-xs text-right"
                              />
                              <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">/</span>
                              <input
                                type="number"
                                min={1}
                                value={editState.kapasitas}
                                onChange={(e) =>
                                  setEditState({
                                    ...editState,
                                    kapasitas: Number(e.target.value),
                                  })
                                }
                                className="w-14 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-1.5 py-1 font-mono text-xs text-right"
                              />
                            </div>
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
                          <td className="px-4 py-3 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-2">
                            {item.tingkat}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap print:px-3 print:py-2">
                            {item.namaKelas}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap print:px-3 print:py-2">
                            {item.program}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.waliKelas}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-2">
                            {item.ruang}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.jumlahSiswa} / {item.kapasitas}
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting data kelas"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteClass(item.id)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus data kelas"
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
        /* View Mode 2: Level Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleLevels.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleLevels.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada data kelas yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleLevels.map((lvl) => {
              const items = filtered.filter((c) => c.tingkat === lvl);
              return (
                <div
                  key={lvl}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{lvl}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} kelas
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] p-2 print:p-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 space-y-1 break-inside-avoid print:p-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap">
                            {item.program}
                          </span>
                          <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {item.jumlahSiswa}/{item.kapasitas} siswa
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                          Kelas {item.namaKelas} · {item.ruang}
                        </p>
                        <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                          Wali Kelas: {item.waliKelas}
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
