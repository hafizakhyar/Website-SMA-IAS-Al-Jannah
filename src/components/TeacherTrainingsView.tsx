import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Download,
  ExternalLink,
  Eye,
  HardDrive,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  TeacherDriveLinkSection,
  isSafeGoogleDriveUrl,
  validateGoogleDriveUrlInput,
} from './TeacherDriveLinkSection';
import { ConfirmDialog } from './ConfirmDialog';
import { ExternalLinkSecurityIndicator, PrintConfidentialityFooter } from './SecurityIndicators';
import { triggerFileDownload } from '../utils/formatters';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { buildConfidentialCsv, getSafeExternalUrl } from '../utils/security';
import type {
  AcademicPeriod,
  TeacherStaffItem,
  TeacherTrainingCategory,
  TeacherTrainingItem,
  TeacherTrainingStatus,
  UserRole,
} from '../types/portal';

interface TeacherTrainingsViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  trainings: TeacherTrainingItem[];
  teachers?: TeacherStaffItem[];
  role: UserRole;
  canManage: boolean;
  onAddTraining: (payload: Omit<TeacherTrainingItem, 'id'>) => Promise<void>;
  onUpdateTraining: (id: string, patch: Partial<TeacherTrainingItem>) => Promise<void>;
  onDeleteTraining: (id: string) => Promise<void>;
}

const TRAINING_CATEGORIES: TeacherTrainingCategory[] = [
  'Kurikulum & Pembelajaran',
  'Teknologi & Digital',
  'Tahsin & Karakter',
  'Sains & Riset Alam',
  'Manajemen & Kepemimpinan',
  'Lainnya',
];

const TRAINING_STATUSES: TeacherTrainingStatus[] = ['Terjadwal', 'Berlangsung', 'Selesai'];

function getStatusColor(status: TeacherTrainingStatus): string {
  if (status === 'Selesai') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'Berlangsung') return 'text-amber-700 dark:text-amber-400';
  return 'text-teal-700 dark:text-teal-400';
}

function formatDateRange(start: string, end: string): string {
  if (!start) return '-';
  if (!end || start === end) return start;
  return `${start} s.d. ${end}`;
}

export function TeacherTrainingsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  trainings,
  teachers = [],
  role,
  canManage,
  onAddTraining,
  onUpdateTraining,
  onDeleteTraining,
}: TeacherTrainingsViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'rekap'>('tabel');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [periodFilter, setPeriodFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [editError, setEditError] = useState('');
  const [formState, setFormState] = useState({
    kode: '',
    namaPelatihan: '',
    kategori: 'Kurikulum & Pembelajaran' as TeacherTrainingCategory,
    penyelenggara: '',
    pesertaGuru: '',
    tanggalMulai: new Date().toISOString().slice(0, 10),
    tanggalSelesai: new Date().toISOString().slice(0, 10),
    durasiJp: 16,
    lokasi: 'Aula Utama Sekolah Al-Jannah',
    status: 'Terjadwal' as TeacherTrainingStatus,
    sertifikat: 'Menunggu Penerbitan',
    catatan: '',
    driveLink: '',
    driveLabel: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kode: '',
    namaPelatihan: '',
    kategori: 'Kurikulum & Pembelajaran' as TeacherTrainingCategory,
    penyelenggara: '',
    pesertaGuru: '',
    tanggalMulai: '',
    tanggalSelesai: '',
    durasiJp: 16,
    lokasi: '',
    status: 'Terjadwal' as TeacherTrainingStatus,
    sertifikat: '',
    catatan: '',
    driveLink: '',
    driveLabel: '',
  });

  const [detailItem, setDetailItem] = useState<TeacherTrainingItem | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<TeacherTrainingItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const activeDetailItem = useMemo(
    () => (detailItem ? trainings.find((t) => t.id === detailItem.id) || detailItem : null),
    [detailItem, trainings]
  );

  const periodOptions = useMemo(() => {
    const unique = Array.from(
      new Set(trainings.map((t) => `${t.tahunAjaran} · ${t.semester}`))
    ).sort((a, b) => b.localeCompare(a, 'id'));
    return ['Semua', ...unique];
  }, [trainings]);

  const totalJp = useMemo(
    () => trainings.reduce((acc, item) => acc + (Number(item.durasiJp) || 0), 0),
    [trainings]
  );

  const completedCount = useMemo(
    () => trainings.filter((t) => t.status === 'Selesai').length,
    [trainings]
  );

  const activeOrUpcomingCount = useMemo(
    () => trainings.filter((t) => t.status !== 'Selesai').length,
    [trainings]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trainings
      .filter((t) => (categoryFilter === 'Semua' ? true : t.kategori === categoryFilter))
      .filter((t) => (statusFilter === 'Semua' ? true : t.status === statusFilter))
      .filter((t) =>
        periodFilter === 'Semua' ? true : `${t.tahunAjaran} · ${t.semester}` === periodFilter
      )
      .filter((t) => {
        if (!q) return true;
        return (
          t.kode.toLowerCase().includes(q) ||
          t.namaPelatihan.toLowerCase().includes(q) ||
          t.penyelenggara.toLowerCase().includes(q) ||
          t.pesertaGuru.toLowerCase().includes(q) ||
          t.lokasi.toLowerCase().includes(q) ||
          t.sertifikat.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggalMulai.localeCompare(a.tanggalMulai, 'id'));
  }, [trainings, search, categoryFilter, statusFilter, periodFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    categoryFilter !== 'Semua' ||
    statusFilter !== 'Semua' ||
    periodFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setCategoryFilter('Semua');
    setStatusFilter('Semua');
    setPeriodFilter('Semua');
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Tahun Ajaran',
      'Semester',
      'Nama Pelatihan / Diklat',
      'Kategori',
      'Penyelenggara',
      'Peserta Guru',
      'Tanggal Mulai',
      'Tanggal Selesai',
      'Durasi (JP)',
      'Lokasi',
      'Status',
      'Sertifikat',
      'Catatan',
      'Link Google Drive',
    ];
    const rows = filtered.map((t) => [
      t.kode,
      t.tahunAjaran,
      t.semester,
      t.namaPelatihan,
      t.kategori,
      t.penyelenggara,
      t.pesertaGuru,
      t.tanggalMulai,
      t.tanggalSelesai,
      t.durasiJp,
      t.lokasi,
      t.status,
      t.sertifikat,
      t.catatan,
      t.driveLink || '',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Pelatihan Guru',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`,
    });
    triggerFileDownload(
      csv,
      `data-pelatihan-guru-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.namaPelatihan.trim() || !formState.penyelenggara.trim()) return;
    const driveErr = validateGoogleDriveUrlInput(formState.driveLink);
    if (driveErr) {
      setFormError(driveErr);
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      await onAddTraining({
        kode:
          formState.kode.trim() ||
          `PLT-${new Date().getFullYear()}-${String(trainings.length + 1).padStart(2, '0')}`,
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        namaPelatihan: formState.namaPelatihan.trim(),
        kategori: formState.kategori,
        penyelenggara: formState.penyelenggara.trim(),
        pesertaGuru: formState.pesertaGuru.trim() || 'Dewan Guru SMA Al-Jannah',
        tanggalMulai: formState.tanggalMulai || new Date().toISOString().slice(0, 10),
        tanggalSelesai:
          formState.tanggalSelesai || formState.tanggalMulai || new Date().toISOString().slice(0, 10),
        durasiJp: Math.max(1, Number(formState.durasiJp) || 8),
        lokasi: formState.lokasi.trim() || 'Aula Utama Sekolah',
        status: formState.status,
        sertifikat: formState.sertifikat.trim() || 'Menunggu Penerbitan',
        catatan: formState.catatan.trim(),
        driveLink: formState.driveLink.trim(),
        driveLabel: formState.driveLabel.trim(),
      });
      setFormState({
        kode: '',
        namaPelatihan: '',
        kategori: 'Kurikulum & Pembelajaran',
        penyelenggara: '',
        pesertaGuru: '',
        tanggalMulai: new Date().toISOString().slice(0, 10),
        tanggalSelesai: new Date().toISOString().slice(0, 10),
        durasiJp: 16,
        lokasi: 'Aula Utama Sekolah Al-Jannah',
        status: 'Terjadwal',
        sertifikat: 'Menunggu Penerbitan',
        catatan: '',
        driveLink: '',
        driveLabel: '',
      });
      setShowAddForm(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan data pelatihan guru.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: TeacherTrainingItem) {
    if (!canManage) return;
    setEditError('');
    setEditingId(item.id);
    setEditState({
      kode: item.kode,
      namaPelatihan: item.namaPelatihan,
      kategori: item.kategori,
      penyelenggara: item.penyelenggara,
      pesertaGuru: item.pesertaGuru,
      tanggalMulai: item.tanggalMulai,
      tanggalSelesai: item.tanggalSelesai,
      durasiJp: item.durasiJp,
      lokasi: item.lokasi,
      status: item.status,
      sertifikat: item.sertifikat,
      catatan: item.catatan,
      driveLink: item.driveLink || '',
      driveLabel: item.driveLabel || '',
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.namaPelatihan.trim() || !editState.penyelenggara.trim()) return;
    const driveErr = validateGoogleDriveUrlInput(editState.driveLink);
    if (driveErr) {
      setEditError(driveErr);
      return;
    }
    setEditError('');
    try {
      await onUpdateTraining(id, {
        kode: editState.kode.trim(),
        namaPelatihan: editState.namaPelatihan.trim(),
        kategori: editState.kategori,
        penyelenggara: editState.penyelenggara.trim(),
        pesertaGuru: editState.pesertaGuru.trim(),
        tanggalMulai: editState.tanggalMulai,
        tanggalSelesai: editState.tanggalSelesai || editState.tanggalMulai,
        durasiJp: Math.max(1, Number(editState.durasiJp) || 8),
        lokasi: editState.lokasi.trim(),
        status: editState.status,
        sertifikat: editState.sertifikat.trim(),
        catatan: editState.catatan.trim(),
        driveLink: editState.driveLink.trim(),
        driveLabel: editState.driveLabel.trim(),
      });
      setEditingId(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Gagal memperbarui data pelatihan guru.'
      );
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      <datalist id="pelatihan-teachers-datalist">
        {teachers.map((tc) => (
          <option key={tc.id} value={tc.nama}>
            {tc.jabatan}
          </option>
        ))}
      </datalist>

      {/* Dedicated Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
          {schoolName}
        </p>
        <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
          REKAPITULASI DATA PELATIHAN &amp; PENGEMBANGAN KOMPETENSI GURU
        </h1>
        <p className="mt-1 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
          {filtered.length} kegiatan pelatihan · Total{' '}
          {filtered.reduce((s, item) => s + (item.durasiJp || 0), 0)} JP
        </p>
      </div>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            {schoolName} · Akses {role === 'admin' ? 'Admin Sekolah' : 'Guru'}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Pelatihan Guru
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Rekam jejak pelatihan, workshop, bimtek, sertifikasi pendidik, serta capaian jam
            pelajaran (JP) pengembangan kompetensi dewan guru.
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
              Tabel Pelatihan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('rekap')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'rekap'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Rekap Kategori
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
                Tambah Pelatihan
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 print:hidden">
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Total Program Pelatihan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {trainings.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Akumulasi Jam Pelajaran</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {totalJp} JP
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Pelatihan Selesai</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {completedCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Terjadwal / Berlangsung</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {activeOrUpcomingCount}
          </p>
        </div>
      </div>

      {/* Add Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Tambah Data Pelatihan Guru ({selectedPeriod.tahunAjaran} · {selectedPeriod.semester})
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Catat kegiatan diklat, bimtek, workshop, atau sertifikasi yang diikuti dewan guru.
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode Pelatihan</label>
              <input
                type="text"
                value={formState.kode}
                onChange={(e) => setFormState({ ...formState, kode: e.target.value })}
                placeholder={`PLT-${new Date().getFullYear()}-${String(trainings.length + 1).padStart(2, '0')}`}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Pelatihan / Workshop
              </label>
              <input
                type="text"
                required
                value={formState.namaPelatihan}
                onChange={(e) => setFormState({ ...formState, namaPelatihan: e.target.value })}
                placeholder="Contoh: Bimtek Asesmen Autentik & Pembelajaran Alam"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori Bidang</label>
              <select
                value={formState.kategori}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    kategori: e.target.value as TeacherTrainingCategory,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {TRAINING_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Penyelenggara</label>
              <input
                type="text"
                required
                value={formState.penyelenggara}
                onChange={(e) => setFormState({ ...formState, penyelenggara: e.target.value })}
                placeholder="Contoh: BBGP Jawa Barat / Internal Yayasan Al-Jannah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Peserta Guru (pisahkan koma jika lebih dari satu)
              </label>
              <input
                type="text"
                list="pelatihan-teachers-datalist"
                value={formState.pesertaGuru}
                onChange={(e) => setFormState({ ...formState, pesertaGuru: e.target.value })}
                placeholder="Ketik nama guru atau pilih dari daftar..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Mulai</label>
              <input
                type="date"
                value={formState.tanggalMulai}
                onChange={(e) => setFormState({ ...formState, tanggalMulai: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Selesai</label>
              <input
                type="date"
                value={formState.tanggalSelesai}
                onChange={(e) => setFormState({ ...formState, tanggalSelesai: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Durasi (JP)</label>
              <input
                type="number"
                min={1}
                max={500}
                value={formState.durasiJp}
                onChange={(e) => setFormState({ ...formState, durasiJp: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status Pelaksanaan</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as TeacherTrainingStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {TRAINING_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Lokasi / Moda</label>
              <input
                type="text"
                value={formState.lokasi}
                onChange={(e) => setFormState({ ...formState, lokasi: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nomor / Status Sertifikat
              </label>
              <input
                type="text"
                value={formState.sertifikat}
                onChange={(e) => setFormState({ ...formState, sertifikat: e.target.value })}
                placeholder="Terbit · No. 123/2026 atau Menunggu Penerbitan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Link Google Drive Materi / Sertifikat (Guru &amp; Admin)
              </label>
              <input
                type="url"
                value={formState.driveLink}
                onChange={(e) => setFormState({ ...formState, driveLink: e.target.value })}
                placeholder="https://drive.google.com/drive/folders/... atau .../file/d/..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
              {formState.driveLink.trim() && (
                <div className="mt-1.5">
                  <ExternalLinkSecurityIndicator url={formState.driveLink} />
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Keterangan Tautan Drive (opsional)
              </label>
              <input
                type="text"
                value={formState.driveLabel}
                onChange={(e) => setFormState({ ...formState, driveLabel: e.target.value })}
                placeholder="Contoh: Folder Modul, PPT & Sertifikat"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Catatan &amp; Rencana Tindak Lanjut
              </label>
              <textarea
                rows={2}
                value={formState.catatan}
                onChange={(e) => setFormState({ ...formState, catatan: e.target.value })}
                placeholder="Ringkasan materi pelatihan dan rencana diseminasi ke rekan guru..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {formError && (
            <p className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs text-rose-800 dark:text-rose-300">
              {formError}
            </p>
          )}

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
              {submitting ? 'Menyimpan...' : 'Simpan Data Pelatihan'}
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
              placeholder="Cari pelatihan, peserta guru, penyelenggara, atau sertifikat..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter Kategori Pelatihan"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Kategori</option>
              {TRAINING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter Periode Pelatihan"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              {periodOptions.map((per) => (
                <option key={per} value={per}>
                  {per === 'Semua' ? 'Semua Periode' : per}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter Status Pelatihan"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Status</option>
              {TRAINING_STATUSES.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#6B675F] dark:text-[#A09C92]">
          <span className="font-mono tabular-nums">
            Menampilkan {filtered.length} dari {trainings.length} pelatihan guru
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
          <Award className="mx-auto h-7 w-7 text-[#6B675F] dark:text-[#A09C92]" />
          <p className="mt-2 text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada data pelatihan guru yang cocok dengan filter saat ini.
          </p>
        </div>
      ) : viewMode === 'tabel' ? (
        <div className="space-y-2">
          {editError && (
            <p className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs text-rose-800 dark:text-rose-300">
              {editError}
            </p>
          )}
          <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[940px] table-fixed border-collapse text-left text-sm">
            <colgroup>
              <col className="w-[10%]" />
              <col className="w-[22%]" />
              <col className="w-[16%]" />
              <col className="w-[15%]" />
              <col className="w-[12%]" />
              <col className="w-[6%]" />
              <col className="w-[8%]" />
              <col className="w-[11%]" />
            </colgroup>
            <thead>
              <tr className="h-[44px] border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-2.5 py-2 whitespace-nowrap">Kode</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Nama Pelatihan</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Peserta Guru</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Penyelenggara</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Tanggal</th>
                <th className="px-2.5 py-2 text-right whitespace-nowrap">JP</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Status</th>
                <th className="px-2.5 py-2 text-right whitespace-nowrap print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.map((item) => {
                const isEditing = canManage && editingId === item.id;
                if (isEditing) {
                  return (
                    <tr key={item.id} className="bg-[#FAF9F7] dark:bg-[#171714] align-top">
                      <td className="px-2 py-2.5">
                        <input
                          type="text"
                          value={editState.kode}
                          onChange={(e) => setEditState({ ...editState, kode: e.target.value })}
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="px-2 py-2.5 space-y-1">
                        <input
                          type="text"
                          value={editState.namaPelatihan}
                          onChange={(e) =>
                            setEditState({ ...editState, namaPelatihan: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs font-medium"
                        />
                        <select
                          value={editState.kategori}
                          onChange={(e) =>
                            setEditState({
                              ...editState,
                              kategori: e.target.value as TeacherTrainingCategory,
                            })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px]"
                        >
                          {TRAINING_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2.5 space-y-1">
                        <input
                          type="text"
                          list="pelatihan-teachers-datalist"
                          value={editState.pesertaGuru}
                          onChange={(e) =>
                            setEditState({ ...editState, pesertaGuru: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={editState.sertifikat}
                          onChange={(e) =>
                            setEditState({ ...editState, sertifikat: e.target.value })
                          }
                          placeholder="Status sertifikat"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px]"
                        />
                      </td>
                      <td className="px-2 py-2.5 space-y-1">
                        <input
                          type="text"
                          value={editState.penyelenggara}
                          onChange={(e) =>
                            setEditState({ ...editState, penyelenggara: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={editState.lokasi}
                          onChange={(e) => setEditState({ ...editState, lokasi: e.target.value })}
                          placeholder="Lokasi"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px]"
                        />
                        <input
                          type="url"
                          value={editState.driveLink}
                          onChange={(e) =>
                            setEditState({ ...editState, driveLink: e.target.value })
                          }
                          placeholder="Link Google Drive (https://...)"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px]"
                        />
                        {editState.driveLink.trim() && (
                          <ExternalLinkSecurityIndicator url={editState.driveLink} compact />
                        )}
                      </td>
                      <td className="px-2 py-2.5 space-y-1">
                        <input
                          type="date"
                          value={editState.tanggalMulai}
                          onChange={(e) =>
                            setEditState({ ...editState, tanggalMulai: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-1.5 py-1 font-mono text-[11px]"
                        />
                        <input
                          type="date"
                          value={editState.tanggalSelesai}
                          onChange={(e) =>
                            setEditState({ ...editState, tanggalSelesai: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-1.5 py-1 font-mono text-[11px]"
                        />
                      </td>
                      <td className="px-2 py-2.5">
                        <input
                          type="number"
                          min={1}
                          value={editState.durasiJp}
                          onChange={(e) =>
                            setEditState({ ...editState, durasiJp: Number(e.target.value) })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-1.5 py-1 text-right font-mono text-xs"
                        />
                      </td>
                      <td className="px-2 py-2.5">
                        <select
                          value={editState.status}
                          onChange={(e) =>
                            setEditState({
                              ...editState,
                              status: e.target.value as TeacherTrainingStatus,
                            })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-1.5 py-1 text-xs"
                        >
                          {TRAINING_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void saveEdit(item.id)}
                            className="rounded bg-[#1C1B18] dark:bg-[#F3F2EE] p-1.5 text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                            title="Simpan"
                            aria-label="Simpan perubahan"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                            title="Batal"
                            aria-label="Batal sunting"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={item.id}
                    onClick={() => setDetailItem(item)}
                    className="h-[52px] cursor-pointer transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                  >
                    <td
                      className="px-2.5 py-2 font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums truncate"
                      title={item.kode}
                    >
                      {item.kode}
                    </td>
                    <td className="px-2.5 py-2">
                      <p
                        className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                        title={`${item.namaPelatihan} · ${item.kategori}`}
                      >
                        {item.namaPelatihan}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="truncate text-xs text-[#4A4740] dark:text-[#D5D2CA]" title={item.pesertaGuru}>
                        {item.pesertaGuru}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="truncate text-xs text-[#4A4740] dark:text-[#D5D2CA]" title={item.penyelenggara}>
                        {item.penyelenggara}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p
                        className="truncate font-mono text-[11px] text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums"
                        title={formatDateRange(item.tanggalMulai, item.tanggalSelesai)}
                      >
                        {item.tanggalMulai}
                      </p>
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      {item.durasiJp}
                    </td>
                    <td className="px-2.5 py-2">
                      <p
                        className={`truncate text-xs font-semibold ${getStatusColor(item.status)}`}
                        title={item.status}
                      >
                        {item.status}
                      </p>
                    </td>
                    <td
                      className="px-2.5 py-2 text-right whitespace-nowrap print:hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-0.5">
                        {canManage && isSafeGoogleDriveUrl(item.driveLink) && getSafeExternalUrl(item.driveLink) ? (
                          <a
                            href={getSafeExternalUrl(item.driveLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded p-1 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/65 hover:text-teal-900 dark:hover:text-teal-200"
                            title={item.driveLabel || 'Buka materi di Google Drive'}
                            aria-label={`Buka materi Google Drive ${item.namaPelatihan}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : canManage ? (
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                            title="Tautkan link Google Drive"
                            aria-label={`Tautkan Google Drive ${item.namaPelatihan}`}
                          >
                            <HardDrive className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                          title="Lihat detail"
                          aria-label={`Detail ${item.namaPelatihan}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                              title="Sunting"
                              aria-label={`Sunting ${item.namaPelatihan}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItem(item)}
                              className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                              title="Hapus"
                              aria-label={`Hapus ${item.namaPelatihan}`}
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
        </div>
      ) : (
        <div className="space-y-6">
          {TRAINING_CATEGORIES.filter((cat) => filtered.some((t) => t.kategori === cat)).map(
            (cat) => {
              const items = filtered.filter((t) => t.kategori === cat);
              const catJp = items.reduce((sum, item) => sum + (item.durasiJp || 0), 0);
              return (
                <section key={cat} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                      <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{cat}</h2>
                    </div>
                    <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} pelatihan · {catJp} JP
                    </span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => (
                      <article
                        key={item.id}
                        className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                          <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                            {item.kode} · {item.durasiJp} JP
                          </span>
                          <span className={`font-semibold ${getStatusColor(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <h3 className="mt-2 font-serif text-base font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                          {item.namaPelatihan}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-teal-800 dark:text-teal-300">
                          {item.penyelenggara}
                        </p>
                        <p className="mt-2 flex-1 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                          Peserta: {item.pesertaGuru}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                          <span className="font-mono tabular-nums truncate">
                            {formatDateRange(item.tanggalMulai, item.tanggalSelesai)}
                          </span>
                          <div className="flex items-center gap-2.5 shrink-0">
                            {canManage && isSafeGoogleDriveUrl(item.driveLink) && getSafeExternalUrl(item.driveLink) && (
                              <>
                                <ExternalLinkSecurityIndicator url={item.driveLink} compact />
                                <a
                                  href={getSafeExternalUrl(item.driveLink)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                                >
                                  Buka Drive
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailItem(item)}
                              className="font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline whitespace-nowrap"
                            >
                              Rincian
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              );
            }
          )}
        </div>
      )}

      {/* Detail Modal */}
      {activeDetailItem && (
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
          <div className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92]">
                  {activeDetailItem.kode} · TA {activeDetailItem.tahunAjaran} (
                  {activeDetailItem.semester}) ·{' '}
                  <span className={getStatusColor(activeDetailItem.status)}>
                    {activeDetailItem.status}
                  </span>
                </p>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.namaPelatihan}
                </h2>
                <p className="text-xs font-medium text-teal-800 dark:text-teal-300">{activeDetailItem.kategori}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup rincian"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 text-xs">
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Penyelenggara</span>
                <span className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.penyelenggara}
                </span>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Tanggal &amp; Durasi</span>
                <span className="text-right font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                  {formatDateRange(activeDetailItem.tanggalMulai, activeDetailItem.tanggalSelesai)}{' '}
                  ({activeDetailItem.durasiJp} JP)
                </span>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Lokasi</span>
                <span className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.lokasi}
                </span>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Sertifikat</span>
                <span className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.sertifikat}
                </span>
              </div>
            </div>

            <div className="space-y-3 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
              <div>
                <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Peserta Guru</p>
                <p className="mt-0.5 leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.pesertaGuru}
                </p>
              </div>
              {activeDetailItem.catatan && (
                <div>
                  <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                    Catatan &amp; Tindak Lanjut
                  </p>
                  <p className="mt-0.5 leading-relaxed">{activeDetailItem.catatan}</p>
                </div>
              )}
            </div>

            {canManage && (
              <TeacherDriveLinkSection
                mode="pelatihan"
                itemTitle={activeDetailItem.namaPelatihan}
                driveLink={activeDetailItem.driveLink}
                driveLabel={activeDetailItem.driveLabel}
                driveFileName={activeDetailItem.driveFileName}
                canManage={canManage}
                onSaveDriveLink={(patch) => onUpdateTraining(activeDetailItem.id, patch)}
              />
            )}

            <div className="flex justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    const target = activeDetailItem;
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
        title="Hapus Data Pelatihan Guru"
        description={`Apakah Anda yakin ingin menghapus data pelatihan "${confirmDeleteItem?.namaPelatihan || ''}"?`}
        details={[
          `Kode: ${confirmDeleteItem?.kode || '-'}`,
          `Penyelenggara: ${confirmDeleteItem?.penyelenggara || '-'}`,
          'Data catatan sertifikat dan tautan Google Drive terkait akan ikut dihapus.',
        ]}
        confirmLabel="Ya, Hapus Pelatihan"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDeleteItem(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteItem) return;
          setDeleting(true);
          try {
            await onDeleteTraining(confirmDeleteItem.id);
            if (detailItem?.id === confirmDeleteItem.id) setDetailItem(null);
            setConfirmDeleteItem(null);
          } finally {
            setDeleting(false);
          }
        }}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data Pelatihan Guru"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`}
      />
    </div>
  );
}
