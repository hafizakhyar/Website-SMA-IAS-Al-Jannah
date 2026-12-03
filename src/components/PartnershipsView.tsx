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
  PartnershipItem,
  PartnershipStatus,
  PartnershipType,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportPartnershipsToCsv } from '../utils/formatters';
import { downloadPartnershipFormat, parsePartnershipCsv } from '../utils/formatTemplates';

interface PartnershipsViewProps {
  schoolName?: string;
  partnerships: PartnershipItem[];
  canManage: boolean;
  onAddPartnership: (payload: Omit<PartnershipItem, 'id'>) => Promise<void>;
  onUpdatePartnership: (id: string, patch: Partial<PartnershipItem>) => Promise<void>;
  onDeletePartnership: (id: string) => Promise<void>;
}

const PARTNERSHIP_TYPES: PartnershipType[] = [
  'Magang',
  'Edu Trip',
  'Kompetisi',
  'Kunjungan Industri',
  'Beasiswa & Akademik',
  'Pemantapan Materi',
  'Lainnya',
];

const PARTNERSHIP_STATUSES: PartnershipStatus[] = [
  'Aktif',
  'Dalam Proses',
  'Perpanjangan',
  'Selesai',
];

function getStatusAccent(status: PartnershipStatus): string {
  switch (status) {
    case 'Aktif':
      return 'text-emerald-700';
    case 'Dalam Proses':
      return 'text-amber-700';
    case 'Perpanjangan':
      return 'text-sky-700';
    case 'Selesai':
    default:
      return 'text-teal-700';
  }
}

export function PartnershipsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  partnerships,
  canManage,
  onAddPartnership,
  onUpdatePartnership,
  onDeletePartnership,
}: PartnershipsViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'matriks'>('tabel');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('Semua');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    kodeMoU: '',
    namaMitra: '',
    kategoriInstansi: 'Lembaga Edukasi & Riset',
    jenisKerjaSama: 'Magang' as PartnershipType,
    periodeBerlaku: '2026–2028',
    picSekolah: '',
    narahubungMitra: '',
    kontakMitra: '',
    status: 'Aktif' as PartnershipStatus,
    keterangan: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kodeMoU: '',
    namaMitra: '',
    kategoriInstansi: '',
    jenisKerjaSama: 'Magang' as PartnershipType,
    periodeBerlaku: '',
    picSekolah: '',
    narahubungMitra: '',
    kontakMitra: '',
    status: 'Aktif' as PartnershipStatus,
    keterangan: '',
  });

  const categoryOptions = useMemo(() => {
    const unique = Array.from(new Set(partnerships.map((p) => p.kategoriInstansi))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [partnerships]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partnerships
      .filter((p) => (typeFilter === 'Semua' ? true : p.jenisKerjaSama === typeFilter))
      .filter((p) => (categoryFilter === 'Semua' ? true : p.kategoriInstansi === categoryFilter))
      .filter((p) => (statusFilter === 'Semua' ? true : p.status === statusFilter))
      .filter((p) => {
        if (!q) return true;
        return (
          p.kodeMoU.toLowerCase().includes(q) ||
          p.namaMitra.toLowerCase().includes(q) ||
          p.kategoriInstansi.toLowerCase().includes(q) ||
          p.jenisKerjaSama.toLowerCase().includes(q) ||
          p.picSekolah.toLowerCase().includes(q) ||
          p.narahubungMitra.toLowerCase().includes(q) ||
          p.keterangan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.namaMitra.localeCompare(b.namaMitra, 'id'));
  }, [partnerships, search, typeFilter, categoryFilter, statusFilter]);

  const visibleTypes = useMemo(() => {
    if (typeFilter !== 'Semua') return [typeFilter as PartnershipType];
    return PARTNERSHIP_TYPES.filter((t) => filtered.some((p) => p.jenisKerjaSama === t));
  }, [filtered, typeFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    typeFilter !== 'Semua' ||
    categoryFilter !== 'Semua' ||
    statusFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setTypeFilter('Semua');
    setCategoryFilter('Semua');
    setStatusFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    window.print();
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaMitra.trim()) return;
    setSubmitting(true);
    try {
      const notePrefix = `Jenis Kerja Sama: ${formState.jenisKerjaSama}`;
      const rawNote = formState.keterangan.trim();
      const finalKeterangan = rawNote
        ? rawNote.toLowerCase().includes('jenis kerja sama')
          ? rawNote
          : `${notePrefix} — ${rawNote}`
        : notePrefix;

      await onAddPartnership({
        kodeMoU: formState.kodeMoU.trim() || `MoU-AJ/${Math.floor(100 + Math.random() * 899)}`,
        namaMitra: formState.namaMitra.trim(),
        kategoriInstansi: formState.kategoriInstansi.trim() || 'Mitra Eksternal',
        jenisKerjaSama: formState.jenisKerjaSama,
        periodeBerlaku: formState.periodeBerlaku.trim() || '2026–2027',
        picSekolah: formState.picSekolah.trim() || 'Wakasek Humas & Kemitraan',
        narahubungMitra: formState.narahubungMitra.trim() || '-',
        kontakMitra: formState.kontakMitra.trim() || '-',
        status: formState.status,
        keterangan: finalKeterangan,
      });
      setFormState({
        kodeMoU: '',
        namaMitra: '',
        kategoriInstansi: 'Lembaga Edukasi & Riset',
        jenisKerjaSama: 'Magang',
        periodeBerlaku: '2026–2028',
        picSekolah: '',
        narahubungMitra: '',
        kontakMitra: '',
        status: 'Aktif',
        keterangan: '',
      });
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: PartnershipItem) {
    setEditingId(item.id);
    setEditState({
      kodeMoU: item.kodeMoU,
      namaMitra: item.namaMitra,
      kategoriInstansi: item.kategoriInstansi,
      jenisKerjaSama: item.jenisKerjaSama,
      periodeBerlaku: item.periodeBerlaku,
      picSekolah: item.picSekolah,
      narahubungMitra: item.narahubungMitra,
      kontakMitra: item.kontakMitra,
      status: item.status,
      keterangan: item.keterangan,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaMitra.trim()) return;
    await onUpdatePartnership(id, {
      kodeMoU: editState.kodeMoU.trim(),
      namaMitra: editState.namaMitra.trim(),
      kategoriInstansi: editState.kategoriInstansi.trim(),
      jenisKerjaSama: editState.jenisKerjaSama,
      periodeBerlaku: editState.periodeBerlaku.trim(),
      picSekolah: editState.picSekolah.trim(),
      narahubungMitra: editState.narahubungMitra.trim(),
      kontakMitra: editState.kontakMitra.trim(),
      status: editState.status,
      keterangan:
        editState.keterangan.trim() || `Jenis Kerja Sama: ${editState.jenisKerjaSama}`,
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
              DATA KERJA SAMA &amp; KEMITRAAN SEKOLAH —{' '}
              {viewMode === 'tabel' ? 'TAMPILAN TABEL' : 'MATRIKS JENIS'}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740]">
            <p className="font-semibold text-[#1C1B18]">Daftar Mitra MoU, Magang, Edu Trip &amp; Lomba</p>
            <p className="mt-0.5 font-mono tabular-nums">{filtered.length} mitra kerja sama</p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] pt-2 text-[11px] text-[#4A4740]">
          <span>
            <strong className="text-[#1C1B18]">Jenis Kerja Sama:</strong> {typeFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18]">Kategori:</strong> {categoryFilter}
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
            {filtered.length} dari {partnerships.length} kerja sama ditampilkan
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            Data Kerja Sama
          </h1>
          <p className="mt-1 text-sm text-[#4A4740]">
            Kelola daftar mitra kerja sama sekolah, nomor MoU, jenis kerja sama (Magang, Edu Trip,
            Kompetisi), masa berlaku, PIC, serta kolom keterangan lengkap.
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
              Matriks Jenis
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
                onClick={() => exportPartnershipsToCsv(filtered, 'data-kerja-sama')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadPartnershipFormat()}
                onImportFile={async (file) => {
                  const items = await parsePartnershipCsv(file);
                  for (const item of items) {
                    await onAddPartnership(item);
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
                Tambah Kerja Sama
              </button>
            </>
          )}
        </div>
      </div>

      {/* Add Partnership Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18]">
              Input Data Kerja Sama Baru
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
              <label className="block text-xs font-medium text-[#6B675F]">Kode MoU</label>
              <input
                type="text"
                value={formState.kodeMoU}
                onChange={(e) => setFormState({ ...formState, kodeMoU: e.target.value })}
                placeholder="MoU-AJ/2026/007"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F]">
                Nama Instansi / Mitra
              </label>
              <input
                type="text"
                required
                value={formState.namaMitra}
                onChange={(e) => setFormState({ ...formState, namaMitra: e.target.value })}
                placeholder="Contoh: Taman Safari / Universitas Indonesia / BRIN"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
                Kategori Instansi
              </label>
              <input
                type="text"
                value={formState.kategoriInstansi}
                onChange={(e) =>
                  setFormState({ ...formState, kategoriInstansi: e.target.value })
                }
                placeholder="Perguruan Tinggi / Lembaga Riset / Industri"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
                Jenis Kerja Sama
              </label>
              <select
                value={formState.jenisKerjaSama}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    jenisKerjaSama: e.target.value as PartnershipType,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {PARTNERSHIP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Masa Berlaku</label>
              <input
                type="text"
                value={formState.periodeBerlaku}
                onChange={(e) =>
                  setFormState({ ...formState, periodeBerlaku: e.target.value })
                }
                placeholder="2026–2028"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    status: e.target.value as PartnershipStatus,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-sm"
              >
                {PARTNERSHIP_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">PIC Sekolah</label>
              <input
                type="text"
                value={formState.picSekolah}
                onChange={(e) => setFormState({ ...formState, picSekolah: e.target.value })}
                placeholder="Nama guru / wakasek penanggung jawab"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
                Narahubung Mitra
              </label>
              <input
                type="text"
                value={formState.narahubungMitra}
                onChange={(e) =>
                  setFormState({ ...formState, narahubungMitra: e.target.value })
                }
                placeholder="Nama kontak person pihak mitra"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Kontak Mitra</label>
              <input
                type="text"
                value={formState.kontakMitra}
                onChange={(e) => setFormState({ ...formState, kontakMitra: e.target.value })}
                placeholder="No. Telepon / Email resmi mitra"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
                Keterangan (Mis. Jenis Kerja Sama: {formState.jenisKerjaSama})
              </label>
              <input
                type="text"
                value={formState.keterangan}
                onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                placeholder={`Jenis Kerja Sama: ${formState.jenisKerjaSama} — Rincian ruang lingkup`}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Kerja Sama'}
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
              placeholder="Cari mitra, kode MoU, jenis, atau keterangan..."
              className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Jenis Kerja Sama"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-3"
          >
            <option value="Semua">Jenis Kerja Sama: Semua</option>
            {PARTNERSHIP_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Kategori Instansi"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-3"
          >
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kategori Instansi: Semua' : c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Kerja Sama"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] lg:col-span-2"
          >
            <option value="Semua">Status: Semua</option>
            {PARTNERSHIP_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] bg-[#F4F3F0] p-1">
            {['Semua', ...PARTNERSHIP_TYPES].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === t
                    ? 'bg-white text-[#1C1B18] shadow-sm'
                    : 'text-[#6B675F] hover:text-[#1C1B18]'
                }`}
              >
                {t === 'Semua' ? 'Semua Jenis' : t}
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
          <table className="w-full min-w-[980px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] text-xs font-semibold text-[#4A4740]">
                <th className="px-4 py-3 print:px-3 print:py-2">Kode MoU</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Instansi / Mitra</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jenis Kerja Sama</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Masa Berlaku</th>
                <th className="px-4 py-3 print:px-3 print:py-2">PIC &amp; Narahubung</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Status</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Keterangan</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 8 : 7}
                    className="px-4 py-12 text-center text-sm text-[#6B675F]"
                  >
                    Tidak ada data kerja sama yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = canManage && editingId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F7] break-inside-avoid">
                      {isEditing ? (
                        <>
                          <td className="px-3 py-2 align-top">
                            <input
                              type="text"
                              value={editState.kodeMoU}
                              onChange={(e) =>
                                setEditState({ ...editState, kodeMoU: e.target.value })
                              }
                              className="w-28 rounded border border-[#D6D3CB] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 align-top space-y-1">
                            <input
                              type="text"
                              value={editState.namaMitra}
                              onChange={(e) =>
                                setEditState({ ...editState, namaMitra: e.target.value })
                              }
                              className="w-full min-w-[160px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              value={editState.kategoriInstansi}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  kategoriInstansi: e.target.value,
                                })
                              }
                              className="w-full min-w-[160px] rounded border border-[#D6D3CB] px-2 py-1 text-[11px]"
                              placeholder="Kategori instansi"
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <select
                              value={editState.jenisKerjaSama}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  jenisKerjaSama: e.target.value as PartnershipType,
                                })
                              }
                              className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                            >
                              {PARTNERSHIP_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <input
                              type="text"
                              value={editState.periodeBerlaku}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  periodeBerlaku: e.target.value,
                                })
                              }
                              className="w-24 rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 align-top space-y-1">
                            <input
                              type="text"
                              value={editState.picSekolah}
                              onChange={(e) =>
                                setEditState({ ...editState, picSekolah: e.target.value })
                              }
                              className="w-full min-w-[150px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                              placeholder="PIC Sekolah"
                            />
                            <input
                              type="text"
                              value={editState.narahubungMitra}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  narahubungMitra: e.target.value,
                                })
                              }
                              className="w-full min-w-[150px] rounded border border-[#D6D3CB] px-2 py-1 text-[11px]"
                              placeholder="Narahubung mitra"
                            />
                            <input
                              type="text"
                              value={editState.kontakMitra}
                              onChange={(e) =>
                                setEditState({ ...editState, kontakMitra: e.target.value })
                              }
                              className="w-full min-w-[150px] rounded border border-[#D6D3CB] px-2 py-1 font-mono text-[11px]"
                              placeholder="Kontak mitra"
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <select
                              value={editState.status}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  status: e.target.value as PartnershipStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] bg-white px-2 py-1 text-xs"
                            >
                              {PARTNERSHIP_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <textarea
                              rows={2}
                              value={editState.keterangan}
                              onChange={(e) =>
                                setEditState({ ...editState, keterangan: e.target.value })
                              }
                              className="w-full min-w-[200px] rounded border border-[#D6D3CB] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 text-right align-top whitespace-nowrap print:hidden">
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
                          <td className="px-4 py-3 font-mono text-xs text-[#6B675F] whitespace-nowrap align-top print:px-3 print:py-2">
                            {item.kodeMoU}
                          </td>
                          <td className="px-4 py-3 align-top print:px-3 print:py-2">
                            <p className="text-xs font-semibold text-[#1C1B18]">{item.namaMitra}</p>
                            <p className="mt-0.5 text-[11px] text-[#6B675F]">
                              {item.kategoriInstansi}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-teal-800 whitespace-nowrap align-top print:px-3 print:py-2">
                            {item.jenisKerjaSama}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] whitespace-nowrap align-top tabular-nums print:px-3 print:py-2">
                            {item.periodeBerlaku}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] align-top print:px-3 print:py-2">
                            <p className="font-medium text-[#1C1B18]">{item.picSekolah}</p>
                            <p className="mt-0.5 text-[11px] text-[#6B675F]">
                              {item.narahubungMitra}
                              {item.kontakMitra && item.kontakMitra !== '-'
                                ? ` · ${item.kontakMitra}`
                                : ''}
                            </p>
                          </td>
                          <td
                            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap align-top print:px-3 print:py-2 ${getStatusAccent(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </td>
                          <td className="px-4 py-3 text-xs leading-relaxed text-[#4A4740] align-top max-w-[280px] print:px-3 print:py-2">
                            {item.keterangan || `Jenis Kerja Sama: ${item.jenisKerjaSama}`}
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap align-top print:hidden">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] hover:bg-[#F4F3F0]"
                                title="Sunting data kerja sama"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeletePartnership(item.id)}
                                className="rounded p-1.5 text-rose-700 hover:bg-rose-50"
                                title="Hapus data kerja sama"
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
        /* View Mode 2: Matrix Grouped by Partnership Type */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleTypes.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleTypes.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] bg-white px-4 py-12 text-center text-sm text-[#6B675F]">
              Tidak ada data kerja sama yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleTypes.map((ptype) => {
              const items = filtered.filter((p) => p.jenisKerjaSama === ptype);
              return (
                <div
                  key={ptype}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] bg-white print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] bg-[#F4F3F0] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18]">{ptype}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] tabular-nums">
                      {items.length} mitra
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] p-2 print:p-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 space-y-1 break-inside-avoid print:p-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-[#6B675F]">{item.kodeMoU}</span>
                          <span className={`font-semibold ${getStatusAccent(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#1C1B18] print:text-[11px]">
                          {item.namaMitra}
                        </p>
                        <p className="text-[11px] text-[#6B675F] print:text-[10px]">
                          {item.kategoriInstansi} · Berlaku {item.periodeBerlaku}
                        </p>
                        <p className="text-[11px] text-[#4A4740] print:text-[10px]">
                          PIC: {item.picSekolah}
                        </p>
                        <p className="rounded border border-[#E7E5E0] bg-[#FAF9F7] px-2 py-1.5 text-[11px] leading-relaxed text-[#4A4740] print:text-[10px]">
                          {item.keterangan}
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
