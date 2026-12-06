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
import type {
  ExtracurricularField,
  ExtracurricularItem,
  ExtracurricularStatus,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportExtracurricularsToCsv } from '../utils/formatters';
import {
  downloadExtracurricularFormat,
  parseExtracurricularCsv,
} from '../utils/formatTemplates';
import { triggerSafeA4Print } from '../utils/printCoordinator';

interface ExtracurricularsViewProps {
  schoolName?: string;
  extracurriculars: ExtracurricularItem[];
  canManage: boolean;
  onAddExtracurricular: (payload: Omit<ExtracurricularItem, 'id'>) => Promise<void>;
  onUpdateExtracurricular: (
    id: string,
    patch: Partial<ExtracurricularItem>
  ) => Promise<void>;
  onDeleteExtracurricular: (id: string) => Promise<void>;
}

const EXTRACURRICULAR_FIELDS: ExtracurricularField[] = [
  'Sains & Riset',
  'Keagamaan',
  'Olahraga',
  'Seni & Literasi',
  'Kepemimpinan & Alam',
];

const EXTRACURRICULAR_STATUSES: ExtracurricularStatus[] = [
  'Aktif',
  'Pendaftaran Dibuka',
  'Libur Sementara',
];

function getStatusAccent(status: ExtracurricularStatus): string {
  switch (status) {
    case 'Pendaftaran Dibuka':
      return 'text-teal-700 dark:text-teal-400';
    case 'Libur Sementara':
      return 'text-amber-700 dark:text-amber-400';
    case 'Aktif':
    default:
      return 'text-emerald-700 dark:text-emerald-400';
  }
}

export function ExtracurricularsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  extracurriculars,
  canManage,
  onAddExtracurricular,
  onUpdateExtracurricular,
  onDeleteExtracurricular,
}: ExtracurricularsViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [bidangFilter, setBidangFilter] = useState<string>('Semua');
  const [hariFilter, setHariFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    kode: '',
    namaEkskul: '',
    bidang: 'Sains & Riset' as ExtracurricularField,
    jadwalHari: 'Sabtu',
    waktu: '08:30 - 10:30 WIB',
    tempat: '',
    pembina: '',
    jumlahAnggota: 20,
    status: 'Aktif' as ExtracurricularStatus,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kode: '',
    namaEkskul: '',
    bidang: 'Sains & Riset' as ExtracurricularField,
    jadwalHari: '',
    waktu: '',
    tempat: '',
    pembina: '',
    jumlahAnggota: 20,
    status: 'Aktif' as ExtracurricularStatus,
  });

  const hariOptions = useMemo(() => {
    const unique = Array.from(new Set(extracurriculars.map((e) => e.jadwalHari))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [extracurriculars]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return extracurriculars
      .filter((e) => (bidangFilter === 'Semua' ? true : e.bidang === bidangFilter))
      .filter((e) => (hariFilter === 'Semua' ? true : e.jadwalHari === hariFilter))
      .filter((e) => (statusFilter === 'Semua' ? true : e.status === statusFilter))
      .filter((e) => {
        if (!q) return true;
        return (
          e.kode.toLowerCase().includes(q) ||
          e.namaEkskul.toLowerCase().includes(q) ||
          e.bidang.toLowerCase().includes(q) ||
          e.pembina.toLowerCase().includes(q) ||
          e.tempat.toLowerCase().includes(q) ||
          e.jadwalHari.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.kode.localeCompare(b.kode, 'id'));
  }, [extracurriculars, search, bidangFilter, hariFilter, statusFilter]);

  const visibleFields = useMemo(() => {
    if (bidangFilter !== 'Semua') return [bidangFilter as ExtracurricularField];
    return EXTRACURRICULAR_FIELDS.filter((f) => filtered.some((e) => e.bidang === f));
  }, [filtered, bidangFilter]);

  const totalMembers = useMemo(
    () => filtered.reduce((acc, e) => acc + Number(e.jumlahAnggota || 0), 0),
    [filtered]
  );

  const hasActiveFilters =
    Boolean(search) ||
    bidangFilter !== 'Semua' ||
    hariFilter !== 'Semua' ||
    statusFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setBidangFilter('Semua');
    setHariFilter('Semua');
    setStatusFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    triggerSafeA4Print({ orientation: 'landscape' });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaEkskul.trim() || !formState.pembina.trim()) return;
    setSubmitting(true);
    try {
      await onAddExtracurricular({
        kode:
          formState.kode.trim() ||
          `EKS-${Math.floor(10 + Math.random() * 89)}`,
        namaEkskul: formState.namaEkskul.trim(),
        bidang: formState.bidang,
        jadwalHari: formState.jadwalHari.trim() || 'Sabtu',
        waktu: formState.waktu.trim() || '15:30 - 17:00 WIB',
        tempat: formState.tempat.trim() || 'Area Sekolah',
        pembina: formState.pembina.trim(),
        jumlahAnggota: Math.max(0, Number(formState.jumlahAnggota) || 0),
        status: formState.status,
      });
      setFormState({
        kode: '',
        namaEkskul: '',
        bidang: 'Sains & Riset',
        jadwalHari: 'Sabtu',
        waktu: '08:30 - 10:30 WIB',
        tempat: '',
        pembina: '',
        jumlahAnggota: 20,
        status: 'Aktif',
      });
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: ExtracurricularItem) {
    setEditingId(item.id);
    setEditState({
      kode: item.kode,
      namaEkskul: item.namaEkskul,
      bidang: item.bidang,
      jadwalHari: item.jadwalHari,
      waktu: item.waktu,
      tempat: item.tempat,
      pembina: item.pembina,
      jumlahAnggota: item.jumlahAnggota,
      status: item.status,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaEkskul.trim() || !editState.pembina.trim()) return;
    await onUpdateExtracurricular(id, {
      kode: editState.kode.trim(),
      namaEkskul: editState.namaEkskul.trim(),
      bidang: editState.bidang,
      jadwalHari: editState.jadwalHari.trim(),
      waktu: editState.waktu.trim(),
      tempat: editState.tempat.trim(),
      pembina: editState.pembina.trim(),
      jumlahAnggota: Math.max(0, Number(editState.jumlahAnggota) || 0),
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
              DATA EKSTRAKURIKULER SEKOLAH —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS BIDANG'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Rekap Pembina, Jadwal &amp; Anggota</p>
            <p className="mt-0.5 font-mono tabular-nums">
              {filtered.length} ekskul · {totalMembers} peserta aktif
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Bidang:</strong> {bidangFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Hari Latihan:</strong> {hariFilter}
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
            {filtered.length} ekskul ditampilkan · {totalMembers} total anggota terdaftar
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Ekstrakurikuler &amp; Pembina
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Kelola daftar kegiatan ekstrakurikuler, bidang pengembangan bakat, jadwal latihan,
            lokasi, pembina, dan jumlah anggota, lalu ekspor CSV atau cetak hasil filter.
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
                onClick={() => exportExtracurricularsToCsv(filtered, 'data-ekskul')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadExtracurricularFormat()}
                onImportFile={async (file) => {
                  const items = await parseExtracurricularCsv(file);
                  for (const item of items) {
                    await onAddExtracurricular(item);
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
                Tambah Data Ekskul
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Extracurricular Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Input Data Ekstrakurikuler Baru
            </h2>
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode Ekskul</label>
              <input
                type="text"
                value={formState.kode}
                onChange={(e) => setFormState({ ...formState, kode: e.target.value })}
                placeholder="Contoh: EKS-07"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Ekstrakurikuler
              </label>
              <input
                type="text"
                required
                value={formState.namaEkskul}
                onChange={(e) => setFormState({ ...formState, namaEkskul: e.target.value })}
                placeholder="Contoh: KIR Alam & Robotika Sains"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Bidang</label>
              <select
                value={formState.bidang}
                onChange={(e) =>
                  setFormState({ ...formState, bidang: e.target.value as ExtracurricularField })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {EXTRACURRICULAR_FIELDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Hari Latihan</label>
              <input
                type="text"
                value={formState.jadwalHari}
                onChange={(e) => setFormState({ ...formState, jadwalHari: e.target.value })}
                placeholder="Jumat / Sabtu"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Waktu</label>
              <input
                type="text"
                value={formState.waktu}
                onChange={(e) => setFormState({ ...formState, waktu: e.target.value })}
                placeholder="08:30 - 10:30 WIB"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tempat / Lokasi</label>
              <input
                type="text"
                value={formState.tempat}
                onChange={(e) => setFormState({ ...formState, tempat: e.target.value })}
                placeholder="Lab Sains / Lapangan Sekolah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Pembina / Pelatih</label>
              <input
                type="text"
                required
                value={formState.pembina}
                onChange={(e) => setFormState({ ...formState, pembina: e.target.value })}
                placeholder="Nama guru pembina ekskul"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jumlah Anggota</label>
              <input
                type="number"
                min={0}
                value={formState.jumlahAnggota}
                onChange={(e) =>
                  setFormState({ ...formState, jumlahAnggota: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    status: e.target.value as ExtracurricularStatus,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {EXTRACURRICULAR_STATUSES.map((st) => (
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
              {submitting ? 'Menyimpan...' : 'Simpan Data Ekskul'}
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
              placeholder="Cari kode, nama ekskul, pembina, atau tempat..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Bidang Ekskul"
            value={bidangFilter}
            onChange={(e) => setBidangFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            <option value="Semua">Bidang: Semua</option>
            {EXTRACURRICULAR_FIELDS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Hari Latihan"
            value={hariFilter}
            onChange={(e) => setHariFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {hariOptions.map((h) => (
              <option key={h} value={h}>
                {h === 'Semua' ? 'Hari: Semua' : h}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Ekskul"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            <option value="Semua">Status: Semua</option>
            {EXTRACURRICULAR_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {['Semua', ...EXTRACURRICULAR_FIELDS].map((field) => (
              <button
                key={field}
                type="button"
                onClick={() => setBidangFilter(field)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  bidangFilter === field
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {field === 'Semua' ? 'Semua Bidang' : field}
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
          <table className="w-full min-w-[900px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2">Kode</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Ekstrakurikuler</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Bidang</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jadwal &amp; Tempat</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Pembina</th>
                <th className="px-4 py-3 text-right print:px-3 print:py-2">Anggota</th>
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
                    Tidak ada data ekstrakurikuler yang sesuai dengan filter saat ini.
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
                              value={editState.kode}
                              onChange={(e) => setEditState({ ...editState, kode: e.target.value })}
                              className="w-20 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.namaEkskul}
                              onChange={(e) =>
                                setEditState({ ...editState, namaEkskul: e.target.value })
                              }
                              className="w-full min-w-[150px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.bidang}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  bidang: e.target.value as ExtracurricularField,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {EXTRACURRICULAR_FIELDS.map((b) => (
                                <option key={b} value={b}>
                                  {b}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 space-y-1">
                            <div className="flex gap-1">
                              <input
                                type="text"
                                value={editState.jadwalHari}
                                onChange={(e) =>
                                  setEditState({ ...editState, jadwalHari: e.target.value })
                                }
                                placeholder="Hari"
                                className="w-20 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-1.5 py-1 text-xs"
                              />
                              <input
                                type="text"
                                value={editState.waktu}
                                onChange={(e) =>
                                  setEditState({ ...editState, waktu: e.target.value })
                                }
                                placeholder="Waktu"
                                className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-1.5 py-1 font-mono text-xs"
                              />
                            </div>
                            <input
                              type="text"
                              value={editState.tempat}
                              onChange={(e) =>
                                setEditState({ ...editState, tempat: e.target.value })
                              }
                              placeholder="Tempat"
                              className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] px-1.5 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.pembina}
                              onChange={(e) =>
                                setEditState({ ...editState, pembina: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={editState.jumlahAnggota}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  jumlahAnggota: Number(e.target.value),
                                })
                              }
                              className="w-16 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs text-right"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.status}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  status: e.target.value as ExtracurricularStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {EXTRACURRICULAR_STATUSES.map((st) => (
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
                          <td className="px-4 py-3 font-mono text-xs text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.kode}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.namaEkskul}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap print:px-3 print:py-2">
                            {item.bidang}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] print:px-3 print:py-2">
                            <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {item.jadwalHari} ·{' '}
                              <span className="font-mono tabular-nums">{item.waktu}</span>
                            </p>
                            <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">{item.tempat}</p>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.pembina}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.jumlahAnggota} siswa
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
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting data ekskul"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteExtracurricular(item.id)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus data ekskul"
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
              Tidak ada data ekstrakurikuler yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleFields.map((field) => {
              const items = filtered.filter((e) => e.bidang === field);
              return (
                <div
                  key={field}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{field}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} ekskul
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
                            {item.jumlahAnggota} anggota
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                          {item.namaEkskul}
                        </p>
                        <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                          {item.jadwalHari} ({item.waktu}) · {item.tempat}
                        </p>
                        <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92] print:text-[10px]">
                          Pembina: {item.pembina}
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
