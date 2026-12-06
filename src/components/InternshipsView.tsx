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
import type {
  InternshipField,
  InternshipItem,
  InternshipStatus,
  StudentItem,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportInternshipsToCsv } from '../utils/formatters';
import { downloadInternshipFormat, parseInternshipCsv } from '../utils/formatTemplates';
import { triggerSafeA4Print } from '../utils/printCoordinator';

interface InternshipsViewProps {
  schoolName?: string;
  internships: InternshipItem[];
  students?: StudentItem[];
  canManage: boolean;
  onAddInternship: (payload: Omit<InternshipItem, 'id'>) => Promise<void>;
  onUpdateInternship: (id: string, patch: Partial<InternshipItem>) => Promise<void>;
  onDeleteInternship: (id: string) => Promise<void>;
  onOpenStudentProfile?: (studentIdOrName: string) => void;
}

const INTERNSHIP_FIELDS: InternshipField[] = [
  'Teknologi & Riset',
  'Kesehatan & Sains',
  'Bisnis & Ekonomi',
  'Lingkungan & Alam',
  'Media & Desain',
  'Pendidikan & Dakwah',
];

const INTERNSHIP_STATUSES: InternshipStatus[] = ['Berlangsung', 'Terjadwal', 'Selesai'];

function getStatusAccent(status: InternshipStatus): string {
  switch (status) {
    case 'Berlangsung':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Terjadwal':
      return 'text-amber-700 dark:text-amber-400';
    case 'Selesai':
    default:
      return 'text-teal-700 dark:text-teal-400';
  }
}

export function InternshipsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  internships,
  students = [],
  canManage,
  onAddInternship,
  onUpdateInternship,
  onDeleteInternship,
  onOpenStudentProfile,
}: InternshipsViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [kelasFilter, setKelasFilter] = useState<string>('Semua');
  const [bidangFilter, setBidangFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    namaSiswa: '',
    kelas: '12 IPA 1',
    instansi: '',
    bidang: 'Teknologi & Riset' as InternshipField,
    periode: 'Nov–Des 2026',
    pembimbingSekolah: '',
    status: 'Berlangsung' as InternshipStatus,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    namaSiswa: '',
    kelas: '',
    instansi: '',
    bidang: 'Teknologi & Riset' as InternshipField,
    periode: '',
    pembimbingSekolah: '',
    status: 'Berlangsung' as InternshipStatus,
  });

  const kelasOptions = useMemo(() => {
    const unique = Array.from(new Set(internships.map((m) => m.kelas))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [internships]);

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
    return internships
      .filter((m) => (kelasFilter === 'Semua' ? true : m.kelas === kelasFilter))
      .filter((m) => (bidangFilter === 'Semua' ? true : m.bidang === bidangFilter))
      .filter((m) => (statusFilter === 'Semua' ? true : m.status === statusFilter))
      .filter((m) => {
        if (!q) return true;
        return (
          m.namaSiswa.toLowerCase().includes(q) ||
          m.kelas.toLowerCase().includes(q) ||
          m.instansi.toLowerCase().includes(q) ||
          m.bidang.toLowerCase().includes(q) ||
          m.periode.toLowerCase().includes(q) ||
          m.pembimbingSekolah.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa, 'id'));
  }, [internships, search, kelasFilter, bidangFilter, statusFilter]);

  const visibleFields = useMemo(() => {
    if (bidangFilter !== 'Semua') return [bidangFilter as InternshipField];
    return INTERNSHIP_FIELDS.filter((f) => filtered.some((m) => m.bidang === f));
  }, [filtered, bidangFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    kelasFilter !== 'Semua' ||
    bidangFilter !== 'Semua' ||
    statusFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setKelasFilter('Semua');
    setBidangFilter('Semua');
    setStatusFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    triggerSafeA4Print({ orientation: 'landscape' });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaSiswa.trim() || !formState.instansi.trim()) return;
    setSubmitting(true);
    try {
      await onAddInternship({
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas.trim() || '12 IPA 1',
        instansi: formState.instansi.trim(),
        bidang: formState.bidang,
        periode: formState.periode.trim() || 'Semester Ganjil 2026/2027',
        pembimbingSekolah: formState.pembimbingSekolah.trim() || 'Guru Pembimbing',
        status: formState.status,
      });
      setFormState({
        namaSiswa: '',
        kelas: '12 IPA 1',
        instansi: '',
        bidang: 'Teknologi & Riset',
        periode: 'Nov–Des 2026',
        pembimbingSekolah: '',
        status: 'Berlangsung',
      });
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: InternshipItem) {
    setEditingId(item.id);
    setEditState({
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      instansi: item.instansi,
      bidang: item.bidang,
      periode: item.periode,
      pembimbingSekolah: item.pembimbingSekolah,
      status: item.status,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaSiswa.trim() || !editState.instansi.trim()) return;
    await onUpdateInternship(id, {
      namaSiswa: editState.namaSiswa.trim(),
      kelas: editState.kelas.trim(),
      instansi: editState.instansi.trim(),
      bidang: editState.bidang,
      periode: editState.periode.trim(),
      pembimbingSekolah: editState.pembimbingSekolah.trim(),
      status: editState.status,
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
              DATA MAGANG &amp; PRAKTIK LAPANGAN SISWA —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS BIDANG'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Penempatan Mitra &amp; Guru Pembimbing</p>
            <p className="mt-0.5 font-mono tabular-nums">{filtered.length} peserta magang</p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelas:</strong> {kelasFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Bidang:</strong> {bidangFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Status:</strong> {statusFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            {filtered.length} dari {internships.length} catatan magang ditampilkan
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Magang &amp; Riset Mitra
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Kelola penempatan magang siswa, instansi mitra, bidang keahlian, periode pelaksanaan,
            dan guru pembimbing sekolah, lalu unduh format CSV atau cetak hasil filter.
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
              Matriks Bidang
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
                onClick={() => exportInternshipsToCsv(filtered, 'data-magang')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadInternshipFormat()}
                onImportFile={async (file) => {
                  const items = await parseInternshipCsv(file);
                  for (const item of items) {
                    await onAddInternship(item);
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
                Tambah Data Magang
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Internship Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Input Data Magang Baru</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Siswa</label>
              <input
                type="text"
                required
                list="internships-students-list"
                value={formState.namaSiswa}
                onChange={(e) => handleStudentNameChange(e.target.value, 'add')}
                placeholder="Nama lengkap siswa"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
              <datalist id="internships-students-list">
                {studentSuggestions.map((s) => (
                  <option key={s.id} value={s.nama}>
                    {s.kelas} · {s.nis}
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
              <input
                type="text"
                required
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                placeholder="12 IPA 1 / 11 IPS"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Instansi / Mitra</label>
              <input
                type="text"
                required
                value={formState.instansi}
                onChange={(e) => setFormState({ ...formState, instansi: e.target.value })}
                placeholder="Contoh: BRIN Pusat Riset Elektronika & Alam"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Bidang Magang</label>
              <select
                value={formState.bidang}
                onChange={(e) =>
                  setFormState({ ...formState, bidang: e.target.value as InternshipField })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {INTERNSHIP_FIELDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Periode</label>
              <input
                type="text"
                value={formState.periode}
                onChange={(e) => setFormState({ ...formState, periode: e.target.value })}
                placeholder="Nov–Des 2026"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Pembimbing Sekolah
              </label>
              <input
                type="text"
                value={formState.pembimbingSekolah}
                onChange={(e) =>
                  setFormState({ ...formState, pembimbingSekolah: e.target.value })
                }
                placeholder="Nama guru pembimbing"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as InternshipStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {INTERNSHIP_STATUSES.map((st) => (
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
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Magang'}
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
              placeholder="Cari siswa, instansi mitra, atau pembimbing..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Kelas Magang"
            value={kelasFilter}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {kelasOptions.map((k) => (
              <option key={k} value={k}>
                {k === 'Semua' ? 'Kelas: Semua' : k}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Bidang Magang"
            value={bidangFilter}
            onChange={(e) => setBidangFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            <option value="Semua">Bidang: Semua</option>
            {INTERNSHIP_FIELDS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Magang"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            <option value="Semua">Status: Semua</option>
            {INTERNSHIP_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {['Semua', ...INTERNSHIP_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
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
          <table className="w-full min-w-[880px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Siswa</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Kelas</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Instansi / Mitra</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Bidang</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Periode</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Pembimbing Sekolah</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Status</th>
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
                    Tidak ada data magang yang sesuai dengan filter saat ini.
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
                              list="internships-students-list"
                              value={editState.namaSiswa}
                              onChange={(e) => handleStudentNameChange(e.target.value, 'edit')}
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.kelas}
                              onChange={(e) =>
                                setEditState({ ...editState, kelas: e.target.value })
                              }
                              className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.instansi}
                              onChange={(e) =>
                                setEditState({ ...editState, instansi: e.target.value })
                              }
                              className="w-full min-w-[160px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.bidang}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  bidang: e.target.value as InternshipField,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {INTERNSHIP_FIELDS.map((b) => (
                                <option key={b} value={b}>
                                  {b}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.periode}
                              onChange={(e) =>
                                setEditState({ ...editState, periode: e.target.value })
                              }
                              className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.pembimbingSekolah}
                              onChange={(e) =>
                                setEditState({ ...editState, pembimbingSekolah: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.status}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  status: e.target.value as InternshipStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {INTERNSHIP_STATUSES.map((st) => (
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
                          <td className="px-4 py-3 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.namaSiswa}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-2">
                            {item.kelas}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.instansi}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap print:px-3 print:py-2">
                            {item.bidang}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-2">
                            {item.periode}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] print:px-3 print:py-2">
                            {item.pembimbingSekolah}
                          </td>
                          <td
                            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap print:px-3 print:py-2 ${getStatusAccent(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </td>
                          {canManage && (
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
                                title="Sunting data magang"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteInternship(item.id)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus data magang"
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
        /* View Mode 2: Field Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleFields.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleFields.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada data magang yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleFields.map((field) => {
              const items = filtered.filter((m) => m.bidang === field);
              return (
                <div
                  key={field}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{field}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} siswa
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] p-2 print:p-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 space-y-1 break-inside-avoid print:p-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-semibold whitespace-nowrap ${getStatusAccent(item.status)}`}>
                            {item.status}
                          </span>
                          <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {item.periode}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                            {item.namaSiswa} · {item.kelas}
                          </p>
                          {onOpenStudentProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenStudentProfile(item.namaSiswa)}
                              className="inline-flex items-center gap-1 rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-1.5 py-0.5 text-[10px] font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] print:hidden whitespace-nowrap shrink-0"
                              title="Buka Profil Siswa"
                            >
                              <ContactRound className="h-2.5 w-2.5" />
                              Profil
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300 print:text-[10px]">
                          {item.instansi}
                        </p>
                        <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                          Pembimbing: {item.pembimbingSekolah}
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
