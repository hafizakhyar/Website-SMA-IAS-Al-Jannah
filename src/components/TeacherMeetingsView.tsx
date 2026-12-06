import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Eye,
  HardDrive,
  MessageSquareText,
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
  TeacherMeetingItem,
  TeacherMeetingStatus,
  TeacherMeetingType,
  TeacherStaffItem,
  UserRole,
} from '../types/portal';

interface TeacherMeetingsViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  meetings: TeacherMeetingItem[];
  teachers?: TeacherStaffItem[];
  role: UserRole;
  canManage: boolean;
  onAddMeeting: (payload: Omit<TeacherMeetingItem, 'id'>) => Promise<void>;
  onUpdateMeeting: (id: string, patch: Partial<TeacherMeetingItem>) => Promise<void>;
  onDeleteMeeting: (id: string) => Promise<void>;
}

const MEETING_TYPES: TeacherMeetingType[] = [
  'Rapat Pleno Guru',
  'Rapat Kurikulum & KBM',
  'Rapat Kesiswaan & Pembinaan',
  'Rapat Kenaikan / Kelulusan',
  'Rapat Koordinasi Pimpinan',
  'Lainnya',
];

const MEETING_STATUSES: TeacherMeetingStatus[] = ['Terjadwal', 'Berlangsung', 'Selesai'];

function getStatusColor(status: TeacherMeetingStatus): string {
  if (status === 'Selesai') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'Berlangsung') return 'text-amber-700 dark:text-amber-400';
  return 'text-teal-700 dark:text-teal-400';
}

export function TeacherMeetingsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  meetings,
  teachers = [],
  role,
  canManage,
  onAddMeeting,
  onUpdateMeeting,
  onDeleteMeeting,
}: TeacherMeetingsViewProps) {
  const [viewMode, setViewMode] = useState<'tabel' | 'notulen'>('tabel');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [periodFilter, setPeriodFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [editError, setEditError] = useState('');
  const [formState, setFormState] = useState({
    kode: '',
    judulRapat: '',
    jenisRapat: 'Rapat Pleno Guru' as TeacherMeetingType,
    tanggal: new Date().toISOString().slice(0, 10),
    waktu: '13:30 - 15:30 WIB',
    lokasi: 'Ruang Rapat Guru Lt. 2',
    pimpinanRapat: 'Drs. Hendra Wijaya, M.Pd.',
    notulis: 'Ibu Ratna Kusuma, S.S., M.Hum.',
    pesertaTarget: 'Seluruh Dewan Guru SMA',
    jumlahHadir: 25,
    agendaUtama: '',
    hasilKeputusan: '',
    status: 'Terjadwal' as TeacherMeetingStatus,
    driveLink: '',
    driveLabel: '',
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    kode: '',
    judulRapat: '',
    jenisRapat: 'Rapat Pleno Guru' as TeacherMeetingType,
    tanggal: '',
    waktu: '',
    lokasi: '',
    pimpinanRapat: '',
    notulis: '',
    pesertaTarget: '',
    jumlahHadir: 0,
    agendaUtama: '',
    hasilKeputusan: '',
    status: 'Terjadwal' as TeacherMeetingStatus,
    driveLink: '',
    driveLabel: '',
  });

  const [detailItem, setDetailItem] = useState<TeacherMeetingItem | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<TeacherMeetingItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const activeDetailItem = useMemo(
    () => (detailItem ? meetings.find((m) => m.id === detailItem.id) || detailItem : null),
    [detailItem, meetings]
  );

  const periodOptions = useMemo(() => {
    const unique = Array.from(
      new Set(meetings.map((m) => `${m.tahunAjaran} · ${m.semester}`))
    ).sort((a, b) => b.localeCompare(a, 'id'));
    return ['Semua', ...unique];
  }, [meetings]);

  const completedCount = useMemo(
    () => meetings.filter((m) => m.status === 'Selesai').length,
    [meetings]
  );

  const upcomingCount = useMemo(
    () => meetings.filter((m) => m.status !== 'Selesai').length,
    [meetings]
  );

  const avgAttendance = useMemo(() => {
    const valid = meetings.filter((m) => (m.jumlahHadir || 0) > 0);
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, m) => acc + (m.jumlahHadir || 0), 0);
    return Math.round(sum / valid.length);
  }, [meetings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return meetings
      .filter((m) => (typeFilter === 'Semua' ? true : m.jenisRapat === typeFilter))
      .filter((m) => (statusFilter === 'Semua' ? true : m.status === statusFilter))
      .filter((m) =>
        periodFilter === 'Semua' ? true : `${m.tahunAjaran} · ${m.semester}` === periodFilter
      )
      .filter((m) => {
        if (!q) return true;
        return (
          m.kode.toLowerCase().includes(q) ||
          m.judulRapat.toLowerCase().includes(q) ||
          m.pimpinanRapat.toLowerCase().includes(q) ||
          m.notulis.toLowerCase().includes(q) ||
          m.lokasi.toLowerCase().includes(q) ||
          m.agendaUtama.toLowerCase().includes(q) ||
          m.hasilKeputusan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal, 'id'));
  }, [meetings, search, typeFilter, statusFilter, periodFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    typeFilter !== 'Semua' ||
    statusFilter !== 'Semua' ||
    periodFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setTypeFilter('Semua');
    setStatusFilter('Semua');
    setPeriodFilter('Semua');
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Tahun Ajaran',
      'Semester',
      'Judul Rapat',
      'Jenis Rapat',
      'Tanggal',
      'Waktu',
      'Lokasi',
      'Pimpinan Rapat',
      'Notulis',
      'Peserta Target',
      'Jumlah Hadir',
      'Agenda Utama',
      'Hasil & Keputusan Rapat',
      'Status',
      'Link Google Drive',
    ];
    const rows = filtered.map((m) => [
      m.kode,
      m.tahunAjaran,
      m.semester,
      m.judulRapat,
      m.jenisRapat,
      m.tanggal,
      m.waktu,
      m.lokasi,
      m.pimpinanRapat,
      m.notulis,
      m.pesertaTarget,
      m.jumlahHadir,
      m.agendaUtama,
      m.hasilKeputusan,
      m.status,
      m.driveLink || '',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Rapat Dewan Guru',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`,
    });
    triggerFileDownload(
      csv,
      `data-rapat-guru-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.judulRapat.trim() || !formState.pimpinanRapat.trim()) return;
    const driveErr = validateGoogleDriveUrlInput(formState.driveLink);
    if (driveErr) {
      setFormError(driveErr);
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      await onAddMeeting({
        kode:
          formState.kode.trim() ||
          `RPT-${new Date().getFullYear()}-${String(meetings.length + 1).padStart(2, '0')}`,
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        judulRapat: formState.judulRapat.trim(),
        jenisRapat: formState.jenisRapat,
        tanggal: formState.tanggal || new Date().toISOString().slice(0, 10),
        waktu: formState.waktu.trim() || '13:00 - 15:00 WIB',
        lokasi: formState.lokasi.trim() || 'Ruang Rapat Guru',
        pimpinanRapat: formState.pimpinanRapat.trim(),
        notulis: formState.notulis.trim() || 'Sekretariat Guru',
        pesertaTarget: formState.pesertaTarget.trim() || 'Seluruh Dewan Guru',
        jumlahHadir: Math.max(0, Number(formState.jumlahHadir) || 0),
        agendaUtama: formState.agendaUtama.trim(),
        hasilKeputusan: formState.hasilKeputusan.trim(),
        status: formState.status,
        driveLink: formState.driveLink.trim(),
        driveLabel: formState.driveLabel.trim(),
      });
      setFormState({
        kode: '',
        judulRapat: '',
        jenisRapat: 'Rapat Pleno Guru',
        tanggal: new Date().toISOString().slice(0, 10),
        waktu: '13:30 - 15:30 WIB',
        lokasi: 'Ruang Rapat Guru Lt. 2',
        pimpinanRapat: 'Drs. Hendra Wijaya, M.Pd.',
        notulis: 'Ibu Ratna Kusuma, S.S., M.Hum.',
        pesertaTarget: 'Seluruh Dewan Guru SMA',
        jumlahHadir: 25,
        agendaUtama: '',
        hasilKeputusan: '',
        status: 'Terjadwal',
        driveLink: '',
        driveLabel: '',
      });
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data rapat guru.');
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: TeacherMeetingItem) {
    if (!canManage) return;
    setEditError('');
    setEditingId(item.id);
    setEditState({
      kode: item.kode,
      judulRapat: item.judulRapat,
      jenisRapat: item.jenisRapat,
      tanggal: item.tanggal,
      waktu: item.waktu,
      lokasi: item.lokasi,
      pimpinanRapat: item.pimpinanRapat,
      notulis: item.notulis,
      pesertaTarget: item.pesertaTarget,
      jumlahHadir: item.jumlahHadir,
      agendaUtama: item.agendaUtama,
      hasilKeputusan: item.hasilKeputusan,
      status: item.status,
      driveLink: item.driveLink || '',
      driveLabel: item.driveLabel || '',
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.judulRapat.trim() || !editState.pimpinanRapat.trim()) return;
    const driveErr = validateGoogleDriveUrlInput(editState.driveLink);
    if (driveErr) {
      setEditError(driveErr);
      return;
    }
    setEditError('');
    try {
      await onUpdateMeeting(id, {
        kode: editState.kode.trim(),
        judulRapat: editState.judulRapat.trim(),
        jenisRapat: editState.jenisRapat,
        tanggal: editState.tanggal,
        waktu: editState.waktu.trim(),
        lokasi: editState.lokasi.trim(),
        pimpinanRapat: editState.pimpinanRapat.trim(),
        notulis: editState.notulis.trim(),
        pesertaTarget: editState.pesertaTarget.trim(),
        jumlahHadir: Math.max(0, Number(editState.jumlahHadir) || 0),
        agendaUtama: editState.agendaUtama.trim(),
        hasilKeputusan: editState.hasilKeputusan.trim(),
        status: editState.status,
        driveLink: editState.driveLink.trim(),
        driveLabel: editState.driveLabel.trim(),
      });
      setEditingId(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal memperbarui data rapat guru.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      <datalist id="rapat-teachers-datalist">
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
          ARSIP JADWAL &amp; NOTULENSI RAPAT DEWAN GURU
        </h1>
        <p className="mt-1 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
          {filtered.length} agenda rapat tercatat
        </p>
      </div>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            {schoolName} · Akses {role === 'admin' ? 'Admin Sekolah' : 'Guru'}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Rapat Guru
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Jadwal rapat pleno, koordinasi kurikulum, kesiswaan, beserta daftar hadir, pimpinan
            rapat, notulis, dan keputusan tindak lanjut.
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
              Tabel Rapat
            </button>
            <button
              type="button"
              onClick={() => setViewMode('notulen')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'notulen'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Arsip Notulensi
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
                Tambah Rapat
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 print:hidden">
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Total Agenda Rapat</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {meetings.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Rapat Terlaksana</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {completedCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Terjadwal / Berlangsung</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {upcomingCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">Rata-rata Kehadiran</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {avgAttendance} guru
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
                Tambah Agenda &amp; Notulen Rapat Guru ({selectedPeriod.tahunAjaran} ·{' '}
                {selectedPeriod.semester})
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Lengkapi jadwal, pimpinan rapat, notulis, serta ringkasan agenda atau keputusan.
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode Rapat</label>
              <input
                type="text"
                value={formState.kode}
                onChange={(e) => setFormState({ ...formState, kode: e.target.value })}
                placeholder={`RPT-${new Date().getFullYear()}-${String(meetings.length + 1).padStart(2, '0')}`}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Judul / Topik Rapat</label>
              <input
                type="text"
                required
                value={formState.judulRapat}
                onChange={(e) => setFormState({ ...formState, judulRapat: e.target.value })}
                placeholder="Contoh: Rapat Evaluasi KBM & Persiapan PAS Semester"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jenis Rapat</label>
              <select
                value={formState.jenisRapat}
                onChange={(e) =>
                  setFormState({ ...formState, jenisRapat: e.target.value as TeacherMeetingType })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {MEETING_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Rapat</label>
              <input
                type="date"
                value={formState.tanggal}
                onChange={(e) => setFormState({ ...formState, tanggal: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Waktu</label>
              <input
                type="text"
                value={formState.waktu}
                onChange={(e) => setFormState({ ...formState, waktu: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Ruangan / Lokasi</label>
              <input
                type="text"
                value={formState.lokasi}
                onChange={(e) => setFormState({ ...formState, lokasi: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as TeacherMeetingStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {MEETING_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Pimpinan Rapat</label>
              <input
                type="text"
                required
                list="rapat-teachers-datalist"
                value={formState.pimpinanRapat}
                onChange={(e) => setFormState({ ...formState, pimpinanRapat: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Notulis</label>
              <input
                type="text"
                list="rapat-teachers-datalist"
                value={formState.notulis}
                onChange={(e) => setFormState({ ...formState, notulis: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Peserta Rapat</label>
              <input
                type="text"
                value={formState.pesertaTarget}
                onChange={(e) => setFormState({ ...formState, pesertaTarget: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jumlah Hadir (Guru)</label>
              <input
                type="number"
                min={0}
                max={500}
                value={formState.jumlahHadir}
                onChange={(e) => setFormState({ ...formState, jumlahHadir: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Agenda Pembahasan</label>
              <textarea
                rows={2}
                value={formState.agendaUtama}
                onChange={(e) => setFormState({ ...formState, agendaUtama: e.target.value })}
                placeholder="Pokok bahasan utama rapat..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Hasil &amp; Keputusan Rapat
              </label>
              <textarea
                rows={2}
                value={formState.hasilKeputusan}
                onChange={(e) => setFormState({ ...formState, hasilKeputusan: e.target.value })}
                placeholder="Kesimpulan rapat dan tindak lanjut yang disepakati..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Link Google Drive Materi / Hasil Rapat (Guru &amp; Admin)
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
                placeholder="Contoh: Bahan Paparan, Daftar Hadir & Notulen"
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
              {submitting ? 'Menyimpan...' : 'Simpan Data Rapat'}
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
              placeholder="Cari judul rapat, pimpinan, notulis, agenda, atau keputusan..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter Jenis Rapat"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Jenis Rapat</option>
              {MEETING_TYPES.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter Periode Rapat"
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
              aria-label="Filter Status Rapat"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Status</option>
              {MEETING_STATUSES.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#6B675F] dark:text-[#A09C92]">
          <span className="font-mono tabular-nums">
            Menampilkan {filtered.length} dari {meetings.length} agenda rapat guru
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
          <MessageSquareText className="mx-auto h-7 w-7 text-[#6B675F] dark:text-[#A09C92]" />
          <p className="mt-2 text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada data rapat guru yang cocok dengan filter saat ini.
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
              <col className="w-[15%]" />
              <col className="w-[14%]" />
              <col className="w-[13%]" />
              <col className="w-[7%]" />
              <col className="w-[8%]" />
              <col className="w-[11%]" />
            </colgroup>
            <thead>
              <tr className="h-[44px] border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-2.5 py-2 whitespace-nowrap">Kode</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Topik &amp; Agenda Rapat</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Pimpinan Rapat</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Tanggal &amp; Waktu</th>
                <th className="px-2.5 py-2 whitespace-nowrap">Lokasi</th>
                <th className="px-2.5 py-2 text-right whitespace-nowrap">Hadir</th>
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
                          value={editState.judulRapat}
                          onChange={(e) =>
                            setEditState({ ...editState, judulRapat: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs font-medium"
                        />
                        <select
                          value={editState.jenisRapat}
                          onChange={(e) =>
                            setEditState({
                              ...editState,
                              jenisRapat: e.target.value as TeacherMeetingType,
                            })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px]"
                        >
                          {MEETING_TYPES.map((tp) => (
                            <option key={tp} value={tp}>
                              {tp}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2.5 space-y-1">
                        <input
                          type="text"
                          list="rapat-teachers-datalist"
                          value={editState.pimpinanRapat}
                          onChange={(e) =>
                            setEditState({ ...editState, pimpinanRapat: e.target.value })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          list="rapat-teachers-datalist"
                          value={editState.notulis}
                          onChange={(e) => setEditState({ ...editState, notulis: e.target.value })}
                          placeholder="Notulis"
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px]"
                        />
                      </td>
                      <td className="px-2 py-2.5 space-y-1">
                        <input
                          type="date"
                          value={editState.tanggal}
                          onChange={(e) => setEditState({ ...editState, tanggal: e.target.value })}
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-1.5 py-1 font-mono text-[11px]"
                        />
                        <input
                          type="text"
                          value={editState.waktu}
                          onChange={(e) => setEditState({ ...editState, waktu: e.target.value })}
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px]"
                        />
                      </td>
                      <td className="px-2 py-2.5 space-y-1">
                        <input
                          type="text"
                          value={editState.lokasi}
                          onChange={(e) => setEditState({ ...editState, lokasi: e.target.value })}
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                        />
                        <textarea
                          rows={2}
                          value={editState.hasilKeputusan}
                          onChange={(e) =>
                            setEditState({ ...editState, hasilKeputusan: e.target.value })
                          }
                          placeholder="Hasil keputusan rapat"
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
                      <td className="px-2 py-2.5">
                        <input
                          type="number"
                          min={0}
                          value={editState.jumlahHadir}
                          onChange={(e) =>
                            setEditState({ ...editState, jumlahHadir: Number(e.target.value) })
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
                              status: e.target.value as TeacherMeetingStatus,
                            })
                          }
                          className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-1.5 py-1 text-xs"
                        >
                          {MEETING_STATUSES.map((st) => (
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
                        title={`${item.judulRapat} · ${item.jenisRapat}`}
                      >
                        {item.judulRapat}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="truncate text-xs text-[#4A4740] dark:text-[#D5D2CA]" title={item.pimpinanRapat}>
                        {item.pimpinanRapat}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p
                        className="truncate font-mono text-[11px] font-medium leading-tight text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums"
                        title={`${item.tanggal} · ${item.waktu}`}
                      >
                        {item.tanggal}
                      </p>
                      <p
                        className="mt-0.5 truncate text-[11px] leading-tight text-[#6B675F] dark:text-[#A09C92]"
                        title={item.waktu}
                      >
                        {item.waktu}
                      </p>
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="truncate text-xs text-[#4A4740] dark:text-[#D5D2CA]" title={item.lokasi}>
                        {item.lokasi}
                      </p>
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      {item.jumlahHadir}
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
                            title={item.driveLabel || 'Buka materi/hasil rapat di Google Drive'}
                            aria-label={`Buka materi Google Drive ${item.judulRapat}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : canManage ? (
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                            title="Tautkan link Google Drive"
                            aria-label={`Tautkan Google Drive ${item.judulRapat}`}
                          >
                            <HardDrive className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                          title="Lihat notulensi"
                          aria-label={`Notulen ${item.judulRapat}`}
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
                              aria-label={`Sunting ${item.judulRapat}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItem(item)}
                              className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                              title="Hapus"
                              aria-label={`Hapus ${item.judulRapat}`}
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
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                  {item.kode} · {item.tanggal} · {item.waktu}
                </span>
                <span className={`font-semibold ${getStatusColor(item.status)}`}>
                  {item.status}
                </span>
              </div>

              <h3 className="mt-2 font-serif text-lg font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                {item.judulRapat}
              </h3>
              <p className="mt-0.5 text-xs font-medium text-teal-800 dark:text-teal-300">
                {item.jenisRapat} · Pimpinan: {item.pimpinanRapat}
              </p>

              <div className="mt-3 space-y-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                <div>
                  <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Agenda: </span>
                  <span>{item.agendaUtama || '-'}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Keputusan: </span>
                  <span>{item.hasilKeputusan || '-'}</span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                <span className="truncate">
                  Notulis: {item.notulis} · {item.jumlahHadir} hadir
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
                    className="font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline shrink-0"
                  >
                    Buka Notulensi
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Detail / Notulensi Modal */}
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
                  {activeDetailItem.judulRapat}
                </h2>
                <p className="text-xs font-medium text-teal-800 dark:text-teal-300">{activeDetailItem.jenisRapat}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup notulensi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 text-xs">
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Jadwal &amp; Lokasi</span>
                <span className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.tanggal} · {activeDetailItem.waktu} ({activeDetailItem.lokasi})
                </span>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Pimpinan Rapat</span>
                <span className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.pimpinanRapat}
                </span>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Notulis</span>
                <span className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.notulis}
                </span>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <span className="text-[#6B675F] dark:text-[#A09C92]">Peserta &amp; Kehadiran</span>
                <span className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.pesertaTarget} ({activeDetailItem.jumlahHadir} hadir)
                </span>
              </div>
            </div>

            <div className="space-y-3 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
              <div>
                <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Agenda Pembahasan</p>
                <p className="mt-0.5 leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDetailItem.agendaUtama || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Hasil &amp; Keputusan Rapat
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {activeDetailItem.hasilKeputusan || '-'}
                </p>
              </div>
            </div>

            {canManage && (
              <TeacherDriveLinkSection
                mode="rapat"
                itemTitle={activeDetailItem.judulRapat}
                driveLink={activeDetailItem.driveLink}
                driveLabel={activeDetailItem.driveLabel}
                driveFileName={activeDetailItem.driveFileName}
                canManage={canManage}
                onSaveDriveLink={(patch) => onUpdateMeeting(activeDetailItem.id, patch)}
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
        title="Hapus Data Rapat Guru"
        description={`Apakah Anda yakin ingin menghapus agenda rapat "${confirmDeleteItem?.judulRapat || ''}"?`}
        details={[
          `Kode: ${confirmDeleteItem?.kode || '-'}`,
          `Tanggal: ${confirmDeleteItem?.tanggal || '-'}`,
          'Catatan notulen dan tautan terkait di daftar rapat akan dihapus permanen.',
        ]}
        confirmLabel="Ya, Hapus Rapat"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDeleteItem(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteItem) return;
          setDeleting(true);
          try {
            await onDeleteMeeting(confirmDeleteItem.id);
            if (detailItem?.id === confirmDeleteItem.id) setDetailItem(null);
            setConfirmDeleteItem(null);
          } finally {
            setDeleting(false);
          }
        }}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data Rapat Dewan Guru"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`}
      />
    </div>
  );
}
