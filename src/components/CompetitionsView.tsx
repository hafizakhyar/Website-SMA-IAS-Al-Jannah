import { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Building2,
  Calendar,
  Check,
  Download,
  Eye,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  CompetitionItem,
  CompetitionLevel,
  CompetitionOrganizerCategory,
  CompetitionScope,
  CompetitionStatus,
  NotificationType,
  UserRole,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { exportCompetitionsToCsv, formatTanggal } from '../utils/formatters';
import { downloadCompetitionFormat, parseCompetitionCsv } from '../utils/formatTemplates';

interface CompetitionsViewProps {
  schoolName?: string;
  competitions: CompetitionItem[];
  role: UserRole;
  canManage: boolean;
  onAddCompetition: (payload: Omit<CompetitionItem, 'id'>) => Promise<void>;
  onUpdateCompetition: (id: string, patch: Partial<CompetitionItem>) => Promise<void>;
  onDeleteCompetition: (id: string) => Promise<void>;
  onBroadcastNotification?: (payload: {
    judul: string;
    pesan: string;
    tipe: NotificationType;
    targetAudience: string;
    penting: boolean;
  }) => Promise<void>;
}

const COMPETITION_SCOPES: CompetitionScope[] = ['Internal', 'Eksternal'];

const ORGANIZER_CATEGORIES: CompetitionOrganizerCategory[] = [
  'Internal Sekolah',
  'Dinas Pendidikan',
  'Kampus',
  'Pihak Lainnya',
];

const COMPETITION_LEVELS: CompetitionLevel[] = [
  'Sekolah',
  'Kabupaten/Kota',
  'Provinsi',
  'Nasional',
  'Internasional',
];

const COMPETITION_STATUSES: CompetitionStatus[] = [
  'Pendaftaran Dibuka',
  'Segera Hadir',
  'Berlangsung',
  'Selesai',
];

function getStatusBadgeClass(status: CompetitionStatus): string {
  switch (status) {
    case 'Pendaftaran Dibuka':
      return 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300';
    case 'Berlangsung':
      return 'border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 text-teal-800 dark:text-teal-300';
    case 'Segera Hadir':
      return 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300';
    case 'Selesai':
    default:
      return 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-[#6B675F] dark:text-[#A09C92]';
  }
}

function getScopeBadgeClass(lingkup: CompetitionScope): string {
  return lingkup === 'Internal'
    ? 'border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 text-teal-800 dark:text-teal-300'
    : 'border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300';
}

export function CompetitionsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  competitions,
  role,
  canManage,
  onAddCompetition,
  onUpdateCompetition,
  onDeleteCompetition,
  onBroadcastNotification,
}: CompetitionsViewProps) {
  const [viewMode, setViewMode] = useState<'kartu' | 'tabel' | 'matriks'>('kartu');
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<string>('Semua');
  const [organizerFilter, setOrganizerFilter] = useState<string>('Semua');
  const [levelFilter, setLevelFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [broadcastToStudents, setBroadcastToStudents] = useState(true);
  const today = new Date().toISOString().slice(0, 10);

  const [formState, setFormState] = useState({
    kode: '',
    namaKompetisi: '',
    lingkup: 'Eksternal' as CompetitionScope,
    kategoriPenyelenggara: 'Dinas Pendidikan' as CompetitionOrganizerCategory,
    penyelenggara: '',
    bidang: '',
    tingkat: 'Provinsi' as CompetitionLevel,
    tanggalPelaksanaan: today,
    batasPendaftaran: today,
    sasaranPeserta: 'Seluruh Siswa Kelas X–XII',
    lokasi: '',
    pembina: '',
    status: 'Pendaftaran Dibuka' as CompetitionStatus,
    keterangan: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kode: '',
    namaKompetisi: '',
    lingkup: 'Eksternal' as CompetitionScope,
    kategoriPenyelenggara: 'Dinas Pendidikan' as CompetitionOrganizerCategory,
    penyelenggara: '',
    bidang: '',
    tingkat: 'Provinsi' as CompetitionLevel,
    tanggalPelaksanaan: today,
    batasPendaftaran: today,
    sasaranPeserta: '',
    lokasi: '',
    pembina: '',
    status: 'Pendaftaran Dibuka' as CompetitionStatus,
    keterangan: '',
  });

  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);

  const selectedDetail = useMemo(
    () => competitions.find((c) => c.id === selectedDetailId) || null,
    [competitions, selectedDetailId]
  );

  const openCount = useMemo(
    () => competitions.filter((c) => c.status === 'Pendaftaran Dibuka').length,
    [competitions]
  );

  const internalCount = useMemo(
    () => competitions.filter((c) => c.lingkup === 'Internal').length,
    [competitions]
  );

  const externalCount = useMemo(
    () => competitions.filter((c) => c.lingkup === 'Eksternal').length,
    [competitions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return competitions
      .filter((c) => (scopeFilter === 'Semua' ? true : c.lingkup === scopeFilter))
      .filter((c) =>
        organizerFilter === 'Semua' ? true : c.kategoriPenyelenggara === organizerFilter
      )
      .filter((c) => (levelFilter === 'Semua' ? true : c.tingkat === levelFilter))
      .filter((c) => (statusFilter === 'Semua' ? true : c.status === statusFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.kode.toLowerCase().includes(q) ||
          c.namaKompetisi.toLowerCase().includes(q) ||
          c.penyelenggara.toLowerCase().includes(q) ||
          c.kategoriPenyelenggara.toLowerCase().includes(q) ||
          c.bidang.toLowerCase().includes(q) ||
          c.pembina.toLowerCase().includes(q) ||
          c.keterangan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order: Record<CompetitionStatus, number> = {
          'Pendaftaran Dibuka': 0,
          Berlangsung: 1,
          'Segera Hadir': 2,
          Selesai: 3,
        };
        const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
        if (diff !== 0) return diff;
        return a.namaKompetisi.localeCompare(b.namaKompetisi, 'id');
      });
  }, [competitions, search, scopeFilter, organizerFilter, levelFilter, statusFilter]);

  const visibleOrganizers = useMemo(() => {
    if (organizerFilter !== 'Semua') {
      return [organizerFilter as CompetitionOrganizerCategory];
    }
    return ORGANIZER_CATEGORIES.filter((cat) =>
      filtered.some((c) => c.kategoriPenyelenggara === cat)
    );
  }, [filtered, organizerFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    scopeFilter !== 'Semua' ||
    organizerFilter !== 'Semua' ||
    levelFilter !== 'Semua' ||
    statusFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setScopeFilter('Semua');
    setOrganizerFilter('Semua');
    setLevelFilter('Semua');
    setStatusFilter('Semua');
  }

  function handleScopeChange(nextScope: CompetitionScope) {
    setFormState((prev) => ({
      ...prev,
      lingkup: nextScope,
      kategoriPenyelenggara:
        nextScope === 'Internal'
          ? 'Internal Sekolah'
          : prev.kategoriPenyelenggara === 'Internal Sekolah'
            ? 'Dinas Pendidikan'
            : prev.kategoriPenyelenggara,
      tingkat: nextScope === 'Internal' ? 'Sekolah' : prev.tingkat === 'Sekolah' ? 'Provinsi' : prev.tingkat,
    }));
  }

  function handlePrint() {
    if (!canManage) return;
    triggerSafeA4Print({ orientation: 'landscape' });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaKompetisi.trim()) return;
    setSubmitting(true);
    try {
      const payload: Omit<CompetitionItem, 'id'> = {
        kode:
          formState.kode.trim() ||
          `KMP-${formState.lingkup === 'Internal' ? 'INT' : 'EKS'}-${Math.floor(
            10 + Math.random() * 89
          )}`,
        namaKompetisi: formState.namaKompetisi.trim(),
        lingkup: formState.lingkup,
        kategoriPenyelenggara: formState.kategoriPenyelenggara,
        penyelenggara:
          formState.penyelenggara.trim() ||
          (formState.lingkup === 'Internal' ? schoolName : formState.kategoriPenyelenggara),
        bidang: formState.bidang.trim() || 'Sains & Akademik',
        tingkat: formState.tingkat,
        tanggalPelaksanaan: formState.tanggalPelaksanaan || today,
        batasPendaftaran: formState.batasPendaftaran || formState.tanggalPelaksanaan || today,
        sasaranPeserta: formState.sasaranPeserta.trim() || 'Seluruh Siswa',
        lokasi: formState.lokasi.trim() || 'Menyesuaikan Penyelenggara',
        pembina: formState.pembina.trim() || 'Guru Pembina Kompetisi',
        status: formState.status,
        keterangan: formState.keterangan.trim(),
      };

      await onAddCompetition(payload);

      if (broadcastToStudents && onBroadcastNotification) {
        await onBroadcastNotification({
          judul: `Info Kompetisi Baru: ${payload.namaKompetisi}`,
          pesan: `Kompetisi ${payload.lingkup} (${payload.kategoriPenyelenggara} · ${payload.penyelenggara}) bidang ${payload.bidang} tingkat ${payload.tingkat}. Batas pendaftaran: ${formatTanggal(
            payload.batasPendaftaran
          )}.`,
          tipe: 'pengumuman',
          targetAudience: 'Seluruh Siswa',
          penting: payload.status === 'Pendaftaran Dibuka',
        });
      }

      setFormState({
        kode: '',
        namaKompetisi: '',
        lingkup: 'Eksternal',
        kategoriPenyelenggara: 'Dinas Pendidikan',
        penyelenggara: '',
        bidang: '',
        tingkat: 'Provinsi',
        tanggalPelaksanaan: today,
        batasPendaftaran: today,
        sasaranPeserta: 'Seluruh Siswa Kelas X–XII',
        lokasi: '',
        pembina: '',
        status: 'Pendaftaran Dibuka',
        keterangan: '',
      });
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: CompetitionItem) {
    setEditingId(item.id);
    setEditState({
      kode: item.kode,
      namaKompetisi: item.namaKompetisi,
      lingkup: item.lingkup,
      kategoriPenyelenggara: item.kategoriPenyelenggara,
      penyelenggara: item.penyelenggara,
      bidang: item.bidang,
      tingkat: item.tingkat,
      tanggalPelaksanaan: item.tanggalPelaksanaan,
      batasPendaftaran: item.batasPendaftaran,
      sasaranPeserta: item.sasaranPeserta,
      lokasi: item.lokasi,
      pembina: item.pembina,
      status: item.status,
      keterangan: item.keterangan,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaKompetisi.trim()) return;
    await onUpdateCompetition(id, {
      kode: editState.kode.trim(),
      namaKompetisi: editState.namaKompetisi.trim(),
      lingkup: editState.lingkup,
      kategoriPenyelenggara: editState.kategoriPenyelenggara,
      penyelenggara: editState.penyelenggara.trim(),
      bidang: editState.bidang.trim(),
      tingkat: editState.tingkat,
      tanggalPelaksanaan: editState.tanggalPelaksanaan,
      batasPendaftaran: editState.batasPendaftaran,
      sasaranPeserta: editState.sasaranPeserta.trim(),
      lokasi: editState.lokasi.trim(),
      pembina: editState.pembina.trim(),
      status: editState.status,
      keterangan: editState.keterangan.trim(),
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
              DATA KOMPETISI INTERNAL &amp; EKSTERNAL
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Internal Sekolah, Dinas Pendidikan, Kampus &amp; Mitra
            </p>
            <p className="mt-0.5 font-mono tabular-nums">{filtered.length} kompetisi</p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Lingkup:</strong> {scopeFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Penyelenggara:</strong> {organizerFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Tingkat:</strong> {levelFilter}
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
            {filtered.length} kompetisi ditampilkan · {openCount} pendaftaran dibuka ({internalCount}{' '}
            Internal, {externalCount} Eksternal)
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Kompetisi
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            {canManage
              ? 'Kelola informasi kompetisi internal sekolah maupun eksternal (Dinas Pendidikan, Kampus, atau pihak lainnya) agar siswa dapat memantau jadwal dan mendaftar.'
              : 'Lihat informasi kompetisi terbaru dari internal sekolah maupun eksternal (Dinas Pendidikan, Kampus, dan lembaga mitra lainnya).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setViewMode('kartu')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'kartu'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Kartu Info
            </button>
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
              Matriks Penyelenggara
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
                Cetak
              </button>

              <button
                type="button"
                onClick={() => exportCompetitionsToCsv(filtered, 'data-kompetisi')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadCompetitionFormat()}
                onImportFile={async (file) => {
                  const items = await parseCompetitionCsv(file);
                  for (const item of items) {
                    await onAddCompetition(item);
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
                Tambah Kompetisi
              </button>
            </>
          )}
        </div>
      </div>

      {/* Student Highlight Banner */}
      {role === 'siswa' && (
        <div className="rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 p-4 print:hidden">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-200 dark:border-teal-800/80 bg-white dark:bg-[#1B1B18] text-teal-800 dark:text-teal-300">
                <Award className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Informasi Kompetisi Pelajar (Internal &amp; Eksternal)
                </h2>
                <p className="mt-0.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                  Tersedia <strong className="text-teal-900 dark:text-teal-200">{openCount}</strong> kompetisi yang
                  sedang membuka pendaftaran dari sekolah, Dinas Pendidikan, Perguruan Tinggi/Kampus,
                  maupun penyelenggara lainnya. Hubungi guru pembina tertera jika ingin mengikuti
                  seleksi.
                </p>
              </div>
            </div>
            {openCount > 0 && statusFilter !== 'Pendaftaran Dibuka' && (
              <button
                type="button"
                onClick={() => setStatusFilter('Pendaftaran Dibuka')}
                className="rounded-md border border-teal-300 dark:border-teal-700/80 bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-semibold text-teal-900 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-950/75 whitespace-nowrap shrink-0"
              >
                Lihat yang Dibuka ({openCount})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Add Competition Form (Guru & Admin Only) */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tambah Data Kompetisi Baru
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode</label>
              <input
                type="text"
                value={formState.kode}
                onChange={(e) => setFormState({ ...formState, kode: e.target.value })}
                placeholder="KMP-EKS-07"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Kompetisi</label>
              <input
                type="text"
                required
                value={formState.namaKompetisi}
                onChange={(e) =>
                  setFormState({ ...formState, namaKompetisi: e.target.value })
                }
                placeholder="Contoh: OSN Sains / Lomba Karya Ilmiah Kampus / Kompetisi Sekolah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Lingkup</label>
              <select
                value={formState.lingkup}
                onChange={(e) => handleScopeChange(e.target.value as CompetitionScope)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {COMPETITION_SCOPES.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jenis Penyelenggara
              </label>
              <select
                value={formState.kategoriPenyelenggara}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    kategoriPenyelenggara: e.target.value as CompetitionOrganizerCategory,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {ORGANIZER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Penyelenggara (Dinas / Kampus / Sekolah / Pihak Lain)
              </label>
              <input
                type="text"
                value={formState.penyelenggara}
                onChange={(e) =>
                  setFormState({ ...formState, penyelenggara: e.target.value })
                }
                placeholder="Contoh: Dinas Pendidikan Provinsi / ITB / OSIS Al-Jannah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Bidang Lomba</label>
              <input
                type="text"
                value={formState.bidang}
                onChange={(e) => setFormState({ ...formState, bidang: e.target.value })}
                placeholder="Contoh: Sains, Tahfiz, Riset, Debat, Olahraga"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tingkat</label>
              <select
                value={formState.tingkat}
                onChange={(e) =>
                  setFormState({ ...formState, tingkat: e.target.value as CompetitionLevel })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {COMPETITION_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Batas Pendaftaran
              </label>
              <input
                type="date"
                value={formState.batasPendaftaran}
                onChange={(e) =>
                  setFormState({ ...formState, batasPendaftaran: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tanggal Pelaksanaan
              </label>
              <input
                type="date"
                value={formState.tanggalPelaksanaan}
                onChange={(e) =>
                  setFormState({ ...formState, tanggalPelaksanaan: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Sasaran Peserta</label>
              <input
                type="text"
                value={formState.sasaranPeserta}
                onChange={(e) =>
                  setFormState({ ...formState, sasaranPeserta: e.target.value })
                }
                placeholder="Seluruh Siswa Kelas X–XII"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Lokasi</label>
              <input
                type="text"
                value={formState.lokasi}
                onChange={(e) => setFormState({ ...formState, lokasi: e.target.value })}
                placeholder="Aula Sekolah / Kampus / Daring"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Guru Pembina</label>
              <input
                type="text"
                value={formState.pembina}
                onChange={(e) => setFormState({ ...formState, pembina: e.target.value })}
                placeholder="Nama guru pembimbing / koordinator"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as CompetitionStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {COMPETITION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Keterangan &amp; Persyaratan
              </label>
              <input
                type="text"
                value={formState.keterangan}
                onChange={(e) => setFormState({ ...formState, keterangan: e.target.value })}
                placeholder="Rincian syarat peserta, alur seleksi, dan kontak pembina"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
            {onBroadcastNotification ? (
              <label className="inline-flex items-center gap-2 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                <input
                  type="checkbox"
                  checked={broadcastToStudents}
                  onChange={(e) => setBroadcastToStudents(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D6D3CB] dark:border-[#3A3833]"
                />
                <Bell className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                Kirim pengumuman kompetisi ini ke notifikasi siswa
              </label>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Kompetisi'}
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
              placeholder="Cari nama lomba, penyelenggara, atau bidang..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Lingkup Kompetisi"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Lingkup: Semua</option>
            {COMPETITION_SCOPES.map((sc) => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Kategori Penyelenggara"
            value={organizerFilter}
            onChange={(e) => setOrganizerFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Sumber: Semua</option>
            {ORGANIZER_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tingkat Kompetisi"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Tingkat: Semua</option>
            {COMPETITION_LEVELS.map((lv) => (
              <option key={lv} value={lv}>
                {lv}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Kompetisi"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Status: Semua</option>
            {COMPETITION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {['Semua', ...ORGANIZER_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setOrganizerFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  organizerFilter === cat
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {cat === 'Semua' ? 'Semua Penyelenggara' : cat}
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

      {/* View Mode 1: Info Cards (Ideal for Siswa, Guru & Admin) */}
      {viewMode === 'kartu' ? (
        filtered.length === 0 ? (
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
            Tidak ada data kompetisi yang sesuai dengan filter saat ini.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-3">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] break-inside-avoid print:border-[#D6D3CB]"
              >
                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getScopeBadgeClass(
                          item.lingkup
                        )}`}
                      >
                        {item.lingkup}
                      </span>
                      <span className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-2 py-0.5 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                        {item.kategoriPenyelenggara}
                      </span>
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                        item.status
                      )}`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div>
                    <p className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {item.kode} · Tingkat {item.tingkat}
                    </p>
                    <h3 className="mt-1 font-serif text-base font-bold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                      {item.namaKompetisi}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-teal-800 dark:text-teal-300">{item.bidang}</p>
                  </div>

                  <div className="space-y-1.5 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                    <p className="flex items-start gap-2">
                      <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                      <span>{item.penyelenggara}</span>
                    </p>
                    <p className="flex items-start gap-2">
                      <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                      <span className="tabular-nums">
                        Pelaksanaan: {formatTanggal(item.tanggalPelaksanaan)} · Batas daftar:{' '}
                        <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">
                          {formatTanggal(item.batasPendaftaran)}
                        </strong>
                      </span>
                    </p>
                    <p className="flex items-start gap-2">
                      <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                      <span>{item.sasaranPeserta}</span>
                    </p>
                    <p className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                      <span>{item.lokasi}</span>
                    </p>
                  </div>

                  {item.keterangan && (
                    <p className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA] line-clamp-3">
                      {item.keterangan}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 py-2.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => setSelectedDetailId(item.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:text-teal-800 dark:hover:text-teal-300 whitespace-nowrap shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Detail &amp; Pembina
                  </button>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setViewMode('tabel');
                          startEdit(item);
                        }}
                        className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-white dark:hover:bg-[#1B1B18]"
                        title="Sunting kompetisi"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCompetition(item.id)}
                        className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                        title="Hapus kompetisi"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )
      ) : viewMode === 'tabel' ? (
        /* View Mode 2: Structured Table */
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
          <table className="w-full min-w-[980px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2">Kode &amp; Lingkup</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Kompetisi &amp; Bidang</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Penyelenggara</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Tingkat</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jadwal &amp; Batas Daftar</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Pembina &amp; Sasaran</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Status</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Keterangan</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 9 : 8}
                    className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Tidak ada data kompetisi yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = canManage && editingId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid">
                      {isEditing ? (
                        <>
                          <td className="px-3 py-2 align-top space-y-1">
                            <input
                              type="text"
                              value={editState.kode}
                              onChange={(e) =>
                                setEditState({ ...editState, kode: e.target.value })
                              }
                              className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                            />
                            <select
                              value={editState.lingkup}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  lingkup: e.target.value as CompetitionScope,
                                })
                              }
                              className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {COMPETITION_SCOPES.map((sc) => (
                                <option key={sc} value={sc}>
                                  {sc}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 align-top space-y-1">
                            <input
                              type="text"
                              value={editState.namaKompetisi}
                              onChange={(e) =>
                                setEditState({ ...editState, namaKompetisi: e.target.value })
                              }
                              className="w-full min-w-[170px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              value={editState.bidang}
                              onChange={(e) =>
                                setEditState({ ...editState, bidang: e.target.value })
                              }
                              className="w-full min-w-[170px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-[11px]"
                              placeholder="Bidang lomba"
                            />
                          </td>
                          <td className="px-3 py-2 align-top space-y-1">
                            <select
                              value={editState.kategoriPenyelenggara}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  kategoriPenyelenggara: e.target
                                    .value as CompetitionOrganizerCategory,
                                })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {ORGANIZER_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={editState.penyelenggara}
                              onChange={(e) =>
                                setEditState({ ...editState, penyelenggara: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-[11px]"
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <select
                              value={editState.tingkat}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  tingkat: e.target.value as CompetitionLevel,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {COMPETITION_LEVELS.map((lv) => (
                                <option key={lv} value={lv}>
                                  {lv}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 align-top space-y-1">
                            <input
                              type="date"
                              value={editState.tanggalPelaksanaan}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  tanggalPelaksanaan: e.target.value,
                                })
                              }
                              className="w-32 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-[11px]"
                            />
                            <input
                              type="date"
                              value={editState.batasPendaftaran}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  batasPendaftaran: e.target.value,
                                })
                              }
                              className="w-32 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-[11px]"
                            />
                          </td>
                          <td className="px-3 py-2 align-top space-y-1">
                            <input
                              type="text"
                              value={editState.pembina}
                              onChange={(e) =>
                                setEditState({ ...editState, pembina: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                              placeholder="Pembina"
                            />
                            <input
                              type="text"
                              value={editState.sasaranPeserta}
                              onChange={(e) =>
                                setEditState({ ...editState, sasaranPeserta: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-[11px]"
                              placeholder="Sasaran peserta"
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <select
                              value={editState.status}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  status: e.target.value as CompetitionStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {COMPETITION_STATUSES.map((st) => (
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
                              className="w-full min-w-[170px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 text-right align-top whitespace-nowrap print:hidden">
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
                          <td className="px-4 py-3 align-top print:px-3 print:py-2">
                            <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap">
                              {item.kode}
                            </p>
                            <span
                              className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getScopeBadgeClass(
                                item.lingkup
                              )}`}
                            >
                              {item.lingkup}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top print:px-3 print:py-2">
                            <button
                              type="button"
                              onClick={() => setSelectedDetailId(item.id)}
                              className="text-left text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:text-teal-800 dark:hover:text-teal-300"
                            >
                              {item.namaKompetisi}
                            </button>
                            <p className="mt-0.5 text-[11px] font-medium text-teal-800 dark:text-teal-300">
                              {item.bidang}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top print:px-3 print:py-2">
                            <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {item.kategoriPenyelenggara}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
                              {item.penyelenggara}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap align-top print:px-3 print:py-2">
                            {item.tingkat}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap align-top tabular-nums print:px-3 print:py-2">
                            <p>Lomba: {formatTanggal(item.tanggalPelaksanaan)}</p>
                            <p className="mt-0.5 text-[#1C1B18] dark:text-[#F3F2EE]">
                              Daftar: {formatTanggal(item.batasPendaftaran)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] align-top print:px-3 print:py-2">
                            <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{item.pembina}</p>
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                              {item.sasaranPeserta}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap print:px-3 print:py-2">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                                item.status
                              )}`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA] align-top max-w-[240px] print:px-3 print:py-2">
                            {item.keterangan || '-'}
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap align-top print:hidden">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting kompetisi"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteCompetition(item.id)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus kompetisi"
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
        /* View Mode 3: Organizer Matrix */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-2 print:gap-2 ${
            visibleOrganizers.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-2'
          }`}
        >
          {visibleOrganizers.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada data kompetisi yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleOrganizers.map((cat) => {
              const items = filtered.filter((c) => c.kategoriPenyelenggara === cat);
              return (
                <div
                  key={cat}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-4 py-2.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{cat}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} kompetisi
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] p-2">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 space-y-1.5 break-inside-avoid"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-[#6B675F] dark:text-[#A09C92]">
                            {item.kode} · {item.lingkup} ({item.tingkat})
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getStatusBadgeClass(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedDetailId(item.id)}
                          className="text-left text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:text-teal-800 dark:hover:text-teal-300"
                        >
                          {item.namaKompetisi}
                        </button>
                        <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                          {item.penyelenggara} · {item.bidang}
                        </p>
                        <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                          Batas Daftar: {formatTanggal(item.batasPendaftaran)} · Pembina:{' '}
                          {item.pembina}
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

      {/* Competition Detail Modal */}
      {selectedDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          onClick={() => setSelectedDetailId(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getScopeBadgeClass(
                    selectedDetail.lingkup
                  )}`}
                >
                  {selectedDetail.lingkup}
                </span>
                <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92]">{selectedDetail.kode}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailId(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                aria-label="Tutup detail kompetisi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <span
                  className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                    selectedDetail.status
                  )}`}
                >
                  {selectedDetail.status}
                </span>
                <h3 className="mt-2 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {selectedDetail.namaKompetisi}
                </h3>
                <p className="mt-1 text-xs font-semibold text-teal-800 dark:text-teal-300">
                  {selectedDetail.bidang} · Tingkat {selectedDetail.tingkat}
                </p>
              </div>

              <div className="grid gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Kategori Penyelenggara</p>
                  <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {selectedDetail.kategoriPenyelenggara}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Penyelenggara</p>
                  <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{selectedDetail.penyelenggara}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Batas Pendaftaran</p>
                  <p className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {formatTanggal(selectedDetail.batasPendaftaran)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Tanggal Pelaksanaan</p>
                  <p className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {formatTanggal(selectedDetail.tanggalPelaksanaan)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Sasaran Peserta</p>
                  <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{selectedDetail.sasaranPeserta}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Guru Pembina</p>
                  <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{selectedDetail.pembina}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Lokasi</p>
                  <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{selectedDetail.lokasi}</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Keterangan &amp; Informasi</p>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                  {selectedDetail.keterangan ||
                    'Silakan hubungi guru pembina untuk informasi pendaftaran dan persiapan lomba.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
