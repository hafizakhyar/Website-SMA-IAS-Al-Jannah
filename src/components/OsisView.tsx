import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  OsisDivision,
  OsisMemberItem,
  OsisStatus,
  StudentItem,
  UserRole,
} from '../types/portal';
import { triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';

interface OsisViewProps {
  schoolName?: string;
  osisMembers: OsisMemberItem[];
  students?: StudentItem[];
  role: UserRole;
  canManage: boolean;
  onAddMember: (payload: Omit<OsisMemberItem, 'id'>) => Promise<void>;
  onUpdateMember: (id: string, patch: Partial<OsisMemberItem>) => Promise<void>;
  onDeleteMember: (id: string) => Promise<void>;
}

const OSIS_DIVISIONS: OsisDivision[] = [
  'Pengurus Harian Inti',
  'Sekbid I · Keimanan & Ketakwaan',
  'Sekbid II · Budi Pekerti & Karakter',
  'Sekbid III · Kepemimpinan & Organisasi',
  'Sekbid IV · Akademik, Sains & Riset',
  'Sekbid V · Olahraga & Kesehatan',
  'Sekbid VI · Seni, Budaya & Literasi',
  'Sekbid VII · Lingkungan Hidup & Alam',
  'Sekbid VIII · TIK, Media & Humas',
];

const OSIS_STATUSES: OsisStatus[] = ['Aktif', 'Demisioner'];

export function OsisView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  osisMembers,
  students = [],
  role,
  canManage,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
}: OsisViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'struktur'>('tabel');
  const [search, setSearch] = useState('');
  const [sekbidFilter, setSekbidFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [periodeFilter, setPeriodeFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    kode: '',
    namaSiswa: '',
    kelas: '',
    jabatan: '',
    sekbid: 'Pengurus Harian Inti' as OsisDivision,
    periode: '2026/2027',
    programKerja: '',
    pembina: 'Ustadz Ahmad Fauzi, S.Pd.I., M.Ag.',
    status: 'Aktif' as OsisStatus,
    keterangan: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kode: '',
    namaSiswa: '',
    kelas: '',
    jabatan: '',
    sekbid: 'Pengurus Harian Inti' as OsisDivision,
    periode: '2026/2027',
    programKerja: '',
    pembina: '',
    status: 'Aktif' as OsisStatus,
    keterangan: '',
  });

  const [detailItem, setDetailItem] = useState<OsisMemberItem | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<OsisMemberItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const periodeOptions = useMemo(() => {
    const unique = Array.from(new Set(osisMembers.map((m) => m.periode))).sort((a, b) =>
      b.localeCompare(a, 'id')
    );
    return ['Semua', ...unique];
  }, [osisMembers]);

  const activeCount = useMemo(
    () => osisMembers.filter((m) => m.status === 'Aktif').length,
    [osisMembers]
  );

  const intiCount = useMemo(
    () =>
      osisMembers.filter(
        (m) => m.status === 'Aktif' && m.sekbid === 'Pengurus Harian Inti'
      ).length,
    [osisMembers]
  );

  const divisionCount = useMemo(
    () =>
      new Set(
        osisMembers
          .filter((m) => m.status === 'Aktif' && m.sekbid !== 'Pengurus Harian Inti')
          .map((m) => m.sekbid)
      ).size,
    [osisMembers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return osisMembers
      .filter((m) => (sekbidFilter === 'Semua' ? true : m.sekbid === sekbidFilter))
      .filter((m) => (statusFilter === 'Semua' ? true : m.status === statusFilter))
      .filter((m) => (periodeFilter === 'Semua' ? true : m.periode === periodeFilter))
      .filter((m) => {
        if (!q) return true;
        return (
          m.kode.toLowerCase().includes(q) ||
          m.namaSiswa.toLowerCase().includes(q) ||
          m.kelas.toLowerCase().includes(q) ||
          m.jabatan.toLowerCase().includes(q) ||
          m.sekbid.toLowerCase().includes(q) ||
          m.programKerja.toLowerCase().includes(q) ||
          m.pembina.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.kode.localeCompare(b.kode, 'id'));
  }, [osisMembers, search, sekbidFilter, statusFilter, periodeFilter]);

  const visibleDivisions = useMemo(() => {
    if (sekbidFilter !== 'Semua') {
      return [sekbidFilter as OsisDivision];
    }
    return OSIS_DIVISIONS.filter((div) => filtered.some((m) => m.sekbid === div));
  }, [filtered, sekbidFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    sekbidFilter !== 'Semua' ||
    statusFilter !== 'Semua' ||
    periodeFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setSekbidFilter('Semua');
    setStatusFilter('Semua');
    setPeriodeFilter('Semua');
  }

  function handleStudentAutofill(nameValue: string, isEdit = false) {
    const matched = students.find(
      (s) => s.nama.trim().toLowerCase() === nameValue.trim().toLowerCase()
    );
    if (isEdit) {
      setEditState((prev) => ({
        ...prev,
        namaSiswa: nameValue,
        kelas: matched ? matched.kelas : prev.kelas,
      }));
    } else {
      setFormState((prev) => ({
        ...prev,
        namaSiswa: nameValue,
        kelas: matched ? matched.kelas : prev.kelas,
      }));
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Nama Siswa',
      'Kelas',
      'Jabatan',
      'Seksi Bidang',
      'Periode',
      'Program Kerja',
      'Pembina OSIS',
      'Status',
      'Keterangan',
    ];
    const rows = filtered.map((m) => [
      m.kode,
      m.namaSiswa,
      m.kelas,
      m.jabatan,
      m.sekbid,
      m.periode,
      m.programKerja,
      m.pembina,
      m.status,
      m.keterangan,
    ]);
    const csv = buildConfidentialCsv(headers, rows, { moduleName: 'Data Pengurus OSIS' });
    triggerFileDownload(
      csv,
      `data-osis-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaSiswa.trim() || !formState.jabatan.trim()) return;
    setSubmitting(true);
    try {
      await onAddMember({
        kode:
          formState.kode.trim() ||
          `OSIS-${String(osisMembers.length + 1).padStart(2, '0')}`,
        namaSiswa: formState.namaSiswa.trim(),
        kelas: formState.kelas.trim() || '11 IPA 1',
        jabatan: formState.jabatan.trim(),
        sekbid: formState.sekbid,
        periode: formState.periode.trim() || '2026/2027',
        programKerja: formState.programKerja.trim() || 'Program kerja kepengurusan OSIS.',
        pembina: formState.pembina.trim() || 'Pembina OSIS Sekolah',
        status: formState.status,
        keterangan: formState.keterangan.trim(),
      });
      setFormState({
        kode: '',
        namaSiswa: '',
        kelas: '',
        jabatan: '',
        sekbid: 'Pengurus Harian Inti',
        periode: '2026/2027',
        programKerja: '',
        pembina: 'Ustadz Ahmad Fauzi, S.Pd.I., M.Ag.',
        status: 'Aktif',
        keterangan: '',
      });
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: OsisMemberItem) {
    if (!canManage) return;
    setEditingId(item.id);
    setEditState({
      kode: item.kode,
      namaSiswa: item.namaSiswa,
      kelas: item.kelas,
      jabatan: item.jabatan,
      sekbid: item.sekbid,
      periode: item.periode,
      programKerja: item.programKerja,
      pembina: item.pembina,
      status: item.status,
      keterangan: item.keterangan,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaSiswa.trim() || !editState.jabatan.trim()) return;
    await onUpdateMember(id, {
      kode: editState.kode.trim(),
      namaSiswa: editState.namaSiswa.trim(),
      kelas: editState.kelas.trim(),
      jabatan: editState.jabatan.trim(),
      sekbid: editState.sekbid,
      periode: editState.periode.trim(),
      programKerja: editState.programKerja.trim(),
      pembina: editState.pembina.trim(),
      status: editState.status,
      keterangan: editState.keterangan.trim(),
    });
    setEditingId(null);
  }

  const roleInfoText =
    role === 'admin'
      ? 'Akses Admin (Sunting & Kelola Penuh)'
      : 'Akses Lihat (Direktori Pengurus & Program Kerja)';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <datalist id="osis-students-datalist">
        {students.map((st) => (
          <option key={st.id} value={st.nama}>
            {st.kelas}
          </option>
        ))}
      </datalist>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            {schoolName} · {roleInfoText}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data OSIS
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Susunan pengurus harian, ketua seksi bidang (Sekbid), serta program kerja Organisasi
            Siswa Intra Sekolah.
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
              Tabel Pengurus
            </button>
            <button
              type="button"
              onClick={() => setViewMode('struktur')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'struktur'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Struktur Sekbid
            </button>
          </div>

          {canManage && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>
              <button
                type="button"
                onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Pengurus OSIS
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden border-b border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <p className="text-xs font-semibold uppercase tracking-wide">{schoolName}</p>
        <h2 className="mt-1 font-serif text-xl font-bold">
          Daftar Pengurus &amp; Program Kerja OSIS
        </h2>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 print:hidden">
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Total Pengurus Tercatat</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {osisMembers.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Pengurus Status Aktif</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {activeCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Pengurus Harian Inti</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {intiCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Seksi Bidang Aktif</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {divisionCount}
          </p>
        </div>
      </div>

      {/* Admin Add Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Tambah Pengurus OSIS Baru
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Pilih nama siswa atau ketik langsung untuk menambahkan ke struktur pengurus OSIS.
              </p>
            </div>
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode Pengurus</label>
              <input
                type="text"
                value={formState.kode}
                onChange={(e) => setFormState({ ...formState, kode: e.target.value })}
                placeholder={`OSIS-${String(osisMembers.length + 1).padStart(2, '0')}`}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Lengkap Siswa</label>
              <input
                type="text"
                required
                list="osis-students-datalist"
                value={formState.namaSiswa}
                onChange={(e) => handleStudentAutofill(e.target.value, false)}
                placeholder="Ketik atau pilih nama siswa..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
              <input
                type="text"
                required
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                placeholder="Contoh: 11 IPA 1"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jabatan OSIS</label>
              <input
                type="text"
                required
                value={formState.jabatan}
                onChange={(e) => setFormState({ ...formState, jabatan: e.target.value })}
                placeholder="Contoh: Ketua Sekbid VIII"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Seksi Bidang</label>
              <select
                value={formState.sekbid}
                onChange={(e) =>
                  setFormState({ ...formState, sekbid: e.target.value as OsisDivision })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {OSIS_DIVISIONS.map((div) => (
                  <option key={div} value={div}>
                    {div}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Masa Bakti</label>
              <input
                type="text"
                value={formState.periode}
                onChange={(e) => setFormState({ ...formState, periode: e.target.value })}
                placeholder="2026/2027"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Pembina OSIS</label>
              <input
                type="text"
                value={formState.pembina}
                onChange={(e) => setFormState({ ...formState, pembina: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as OsisStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {OSIS_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Keterangan</label>
              <input
                type="text"
                value={formState.keterangan}
                onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                placeholder="Catatan tugas atau kontak"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Program Kerja Utama
              </label>
              <textarea
                rows={2}
                value={formState.programKerja}
                onChange={(e) => setFormState({ ...formState, programKerja: e.target.value })}
                placeholder="Uraikan program kerja pokok yang dijalankan oleh pengurus/sekbid ini..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Pengurus OSIS'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 space-y-3 print:hidden">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama pengurus, jabatan, kelas, atau program kerja..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter Seksi Bidang"
              value={sekbidFilter}
              onChange={(e) => setSekbidFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Seksi Bidang</option>
              {OSIS_DIVISIONS.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter Masa Bakti"
              value={periodeFilter}
              onChange={(e) => setPeriodeFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              {periodeOptions.map((per) => (
                <option key={per} value={per}>
                  {per === 'Semua' ? 'Semua Periode' : `Masa Bakti ${per}`}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter Status Pengurus"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Status</option>
              {OSIS_STATUSES.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#6B675F] dark:text-[#A09C92]">
          <span className="font-mono tabular-nums">
            Menampilkan {filtered.length} dari {osisMembers.length} pengurus OSIS
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-12 text-center">
          <Users className="mx-auto h-7 w-7 text-[#6B675F] dark:text-[#A09C92]" />
          <p className="mt-2 text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada data pengurus OSIS yang cocok dengan filter saat ini.
          </p>
        </div>
      ) : viewMode === 'tabel' ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Pengurus &amp; Kelas</th>
                <th className="px-4 py-3">Jabatan &amp; Seksi Bidang</th>
                <th className="px-4 py-3">Program Kerja Utama</th>
                <th className="px-4 py-3">Periode &amp; Status</th>
                <th className="px-4 py-3 text-right print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.map((item) => {
                const isEditing = canManage && editingId === item.id;
                if (isEditing) {
                  return (
                    <tr key={item.id} className="bg-[#FAF9F7] dark:bg-[#171714] align-top">
                      <td className="px-3 py-3">
                        <input
                          type="text"
                          value={editState.kode}
                          onChange={(e) => setEditState({ ...editState, kode: e.target.value })}
                          className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 font-mono text-xs"
                        />
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <input
                          type="text"
                          list="osis-students-datalist"
                          value={editState.namaSiswa}
                          onChange={(e) => handleStudentAutofill(e.target.value, true)}
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 text-xs font-medium"
                        />
                        <input
                          type="text"
                          value={editState.kelas}
                          onChange={(e) => setEditState({ ...editState, kelas: e.target.value })}
                          placeholder="Kelas"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <input
                          type="text"
                          value={editState.jabatan}
                          onChange={(e) => setEditState({ ...editState, jabatan: e.target.value })}
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1.5 text-xs font-medium"
                        />
                        <select
                          value={editState.sekbid}
                          onChange={(e) =>
                            setEditState({
                              ...editState,
                              sekbid: e.target.value as OsisDivision,
                            })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        >
                          {OSIS_DIVISIONS.map((div) => (
                            <option key={div} value={div}>
                              {div}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <textarea
                          rows={2}
                          value={editState.programKerja}
                          onChange={(e) =>
                            setEditState({ ...editState, programKerja: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={editState.pembina}
                          onChange={(e) => setEditState({ ...editState, pembina: e.target.value })}
                          placeholder="Pembina OSIS"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-3 space-y-1.5">
                        <input
                          type="text"
                          value={editState.periode}
                          onChange={(e) => setEditState({ ...editState, periode: e.target.value })}
                          className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                        />
                        <select
                          value={editState.status}
                          onChange={(e) =>
                            setEditState({ ...editState, status: e.target.value as OsisStatus })
                          }
                          className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        >
                          {OSIS_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void saveEdit(item.id)}
                            className="inline-flex items-center gap-1 rounded bg-[#1C1B18] dark:bg-[#F3F2EE] px-2.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                          >
                            Batal
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={item.id} className="align-top hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap">
                      {item.kode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.namaSiswa}</p>
                      <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">Kelas {item.kelas}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.jabatan}</p>
                      <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">{item.sekbid}</p>
                    </td>
                    <td className="px-4 py-3 max-w-sm">
                      <p className="line-clamp-2 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                        {item.programKerja}
                      </p>
                      <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        Pembina: {item.pembina}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                        {item.periode}
                      </p>
                      <p
                        className={`mt-0.5 text-xs font-semibold ${
                          item.status === 'Aktif' ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#6B675F] dark:text-[#A09C92]'
                        }`}
                      >
                        {item.status}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                        >
                          <Eye className="h-3 w-3" />
                          Detail
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                              title="Sunting pengurus"
                              aria-label={`Sunting ${item.namaSiswa}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItem(item)}
                              className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                              title="Hapus pengurus"
                              aria-label={`Hapus ${item.namaSiswa}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleDivisions.map((divName) => {
            const membersInDiv = filtered.filter((m) => m.sekbid === divName);
            return (
              <section key={divName} className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                    <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{divName}</h2>
                  </div>
                  <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    {membersInDiv.length} pengurus
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {membersInDiv.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                        <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {item.kode} · {item.periode}
                        </span>
                        <span
                          className={`font-semibold ${
                            item.status === 'Aktif' ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#6B675F] dark:text-[#A09C92]'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <h3 className="mt-2 font-serif text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {item.namaSiswa}
                      </h3>
                      <p className="text-xs font-medium text-teal-800 dark:text-teal-300">
                        {item.jabatan} · Kelas {item.kelas}
                      </p>

                      <p className="mt-2.5 flex-1 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                        {item.programKerja}
                      </p>

                      <div className="mt-3 flex items-center justify-between border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        <span className="truncate">Pembina: {item.pembina}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                          >
                            Detail
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setViewMode('tabel');
                                  startEdit(item);
                                }}
                                className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                aria-label={`Sunting ${item.namaSiswa}`}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteItem(item)}
                                className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                aria-label={`Hapus ${item.namaSiswa}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setDetailItem(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92]">
                  {detailItem.kode} · Masa Bakti {detailItem.periode} · {detailItem.status}
                </p>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailItem.namaSiswa}
                </h2>
                <p className="text-xs font-medium text-teal-800 dark:text-teal-300">
                  {detailItem.jabatan} · Kelas {detailItem.kelas}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
              <div>
                <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Seksi Bidang</p>
                <p className="mt-0.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{detailItem.sekbid}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Program Kerja Utama</p>
                <p className="mt-0.5 leading-relaxed">{detailItem.programKerja}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Pembina OSIS</p>
                <p className="mt-0.5 text-[#1C1B18] dark:text-[#F3F2EE]">{detailItem.pembina}</p>
              </div>
              {detailItem.keterangan && (
                <div>
                  <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Keterangan</p>
                  <p className="mt-0.5 leading-relaxed">{detailItem.keterangan}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    setViewMode('tabel');
                    startEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Sunting Data
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteItem)}
        title="Hapus Data Pengurus OSIS?"
        description="Data pengurus dan program kerja terkait akan dihapus dari daftar OSIS."
        details={
          confirmDeleteItem
            ? [
                `${confirmDeleteItem.namaSiswa} (${confirmDeleteItem.kelas})`,
                `${confirmDeleteItem.jabatan} · ${confirmDeleteItem.sekbid}`,
              ]
            : undefined
        }
        confirmLabel="Ya, Hapus Pengurus"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDeleteItem(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteItem) return;
          setDeleting(true);
          try {
            await onDeleteMember(confirmDeleteItem.id);
            if (detailItem?.id === confirmDeleteItem.id) setDetailItem(null);
            setConfirmDeleteItem(null);
          } finally {
            setDeleting(false);
          }
        }}
      />

      <PrintConfidentialityFooter schoolName={schoolName} moduleLabel="Data Pengurus OSIS" />
    </div>
  );
}
