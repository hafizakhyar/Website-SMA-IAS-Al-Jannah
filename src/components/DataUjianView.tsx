import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ClipboardCheck,
  Download,
  Eye,
  FileSpreadsheet,
  Link2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  ExamGroup,
  ExamItem,
  ExamMode,
  ExamStatus,
  ExamType,
  PageId,
} from '../types/portal';
import { formatRentangTanggal, triggerFileDownload } from '../utils/formatters';
import { buildConfidentialCsv } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';

interface DataUjianViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  academicPeriods: AcademicPeriod[];
  exams: ExamItem[];
  canManage: boolean;
  onAddExam: (payload: Omit<ExamItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateExam: (id: string, patch: Partial<ExamItem>) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  onSyncAllExams: () => Promise<{ count: number; syncedKaldik: number; syncedActivities: number }>;
  onNavigate: (page: PageId, activityId?: string) => void;
}

const EXAM_GROUPS: ('Semua' | ExamGroup)[] = ['Semua', 'Ujian Sekolah', 'Ujian Dinas'];

const EXAM_TYPES: ExamType[] = [
  'ASAS / PAS',
  'STS / PTS',
  'Ujian Sekolah (USP)',
  'Ujian Praktik',
  'AKM (Asesmen Kompetensi Minimum)',
  'ANBK (Asesmen Nasional)',
  'TKA / Tes Kemampuan Akademik',
  'UTBK-SNBT',
  'OSN / Seleksi Dinas',
  'Try Out / Simulasi',
];

const EXAM_MODES: ExamMode[] = [
  'Tatap Muka (Tulis)',
  'CBT / Komputer Sekolah',
  'Ujian Praktik & Kinerja',
  'ANBK Proktor & Semi-Online',
  'Daring Terjadwal',
];

const EXAM_STATUSES: ('Semua' | ExamStatus)[] = [
  'Semua',
  'Terjadwal',
  'Persiapan',
  'Berlangsung',
  'Selesai',
];

function getStatusAccent(status: ExamStatus): string {
  switch (status) {
    case 'Berlangsung':
      return 'text-teal-700 dark:text-teal-400';
    case 'Persiapan':
      return 'text-amber-700 dark:text-amber-400';
    case 'Selesai':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Terjadwal':
    default:
      return 'text-[#4A4740] dark:text-[#D5D2CA]';
  }
}

export function DataUjianView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  academicPeriods,
  exams,
  canManage,
  onAddExam,
  onUpdateExam,
  onDeleteExam,
  onSyncAllExams,
  onNavigate,
}: DataUjianViewProps) {
  const [periodScope, setPeriodScope] = useState<'ta' | 'semester' | 'semua'>('ta');
  const [groupFilter, setGroupFilter] = useState<'Semua' | ExamGroup>('Semua');
  const [typeFilter, setTypeFilter] = useState<'Semua' | ExamType>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ExamStatus>('Semua');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailExamId, setDetailExamId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteExam, setConfirmDeleteExam] = useState<ExamItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const detailExam = useMemo(
    () => (detailExamId ? exams.find((e) => e.id === detailExamId) ?? null : null),
    [detailExamId, exams]
  );

  const nextCodeSuggestion = useMemo(() => {
    const yy = selectedPeriod.tahunAjaran.slice(2, 4) || '26';
    const prefix = `UJN-${yy}`;
    const existingNums = exams
      .map((e) => {
        const m = e.kode.match(/(\d+)$/);
        return m ? Number(m[1]) : 0;
      })
      .filter((n) => Number.isFinite(n));
    const maxNum = existingNums.length > 0 ? Math.max(...existingNums) : Number(`${yy}00`);
    const candidate = maxNum >= Number(`${yy}00`) ? maxNum + 1 : Number(`${yy}01`);
    return `UJN-${candidate}`;
  }, [exams, selectedPeriod.tahunAjaran]);

  const defaultFormState = () => ({
    kode: nextCodeSuggestion,
    tahunAjaran: selectedPeriod.tahunAjaran,
    semester: selectedPeriod.semester,
    namaUjian: '',
    kelompok: 'Ujian Sekolah' as ExamGroup,
    jenisUjian: 'ASAS / PAS' as ExamType,
    sasaranPeserta: 'Seluruh Siswa Kelas X, XI, XII',
    cakupanMapel: 'Seluruh Mata Pelajaran Terkait',
    tanggalMulai: selectedPeriod.tanggalMulai,
    tanggalSelesai: selectedPeriod.tanggalMulai,
    waktu: '07:15 - 12:30 WIB',
    lokasi: 'Ruang Kelas 01 – 24',
    penyelenggara: 'Panitia Kurikulum SMA Al-Jannah',
    penanggungJawab: 'Wakil Kepala Bidang Kurikulum',
    moda: 'CBT / Komputer Sekolah' as ExamMode,
    dasarSurat: '',
    status: 'Terjadwal' as ExamStatus,
    keterangan: '',
    syncToKaldik: true,
    syncToActivities: true,
  });

  const [form, setForm] = useState(defaultFormState);

  const periodScopedExams = useMemo(() => {
    if (periodScope === 'semua') return exams;
    if (periodScope === 'ta') {
      return exams.filter((e) => e.tahunAjaran === selectedPeriod.tahunAjaran);
    }
    return exams.filter(
      (e) =>
        e.tahunAjaran === selectedPeriod.tahunAjaran && e.semester === selectedPeriod.semester
    );
  }, [exams, periodScope, selectedPeriod]);

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodScopedExams
      .filter((e) => (groupFilter === 'Semua' ? true : e.kelompok === groupFilter))
      .filter((e) => (typeFilter === 'Semua' ? true : e.jenisUjian === typeFilter))
      .filter((e) => (statusFilter === 'Semua' ? true : e.status === statusFilter))
      .filter((e) => {
        if (!q) return true;
        return (
          e.kode.toLowerCase().includes(q) ||
          e.namaUjian.toLowerCase().includes(q) ||
          e.jenisUjian.toLowerCase().includes(q) ||
          e.kelompok.toLowerCase().includes(q) ||
          e.sasaranPeserta.toLowerCase().includes(q) ||
          e.penyelenggara.toLowerCase().includes(q) ||
          e.cakupanMapel.toLowerCase().includes(q) ||
          (e.dasarSurat || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai));
  }, [periodScopedExams, groupFilter, typeFilter, statusFilter, search]);

  const summary = useMemo(() => {
    const total = periodScopedExams.length;
    const sekolah = periodScopedExams.filter((e) => e.kelompok === 'Ujian Sekolah').length;
    const dinas = periodScopedExams.filter((e) => e.kelompok === 'Ujian Dinas').length;
    const synced = periodScopedExams.filter(
      (e) => (e.syncToKaldik && e.linkedKaldikId) || (e.syncToActivities && e.linkedActivityId)
    ).length;
    return { total, sekolah, dinas, synced };
  }, [periodScopedExams]);

  const availableYears = useMemo(() => {
    const set = new Set(academicPeriods.map((p) => p.tahunAjaran));
    return Array.from(set);
  }, [academicPeriods]);

  function openCreateForm(presetGroup?: ExamGroup) {
    setEditingId(null);
    const base = defaultFormState();
    if (presetGroup === 'Ujian Dinas') {
      base.kelompok = 'Ujian Dinas';
      base.jenisUjian = 'ANBK (Asesmen Nasional)';
      base.penyelenggara = 'Kemendikdasmen RI & Dinas Pendidikan Provinsi Jawa Barat';
      base.moda = 'ANBK Proktor & Semi-Online';
      base.lokasi = 'Lab Komputer 1 & 2 SMA Al-Jannah';
    }
    setForm(base);
    setShowForm(true);
    setFeedback(null);
  }

  function openEditForm(item: ExamItem) {
    setEditingId(item.id);
    setForm({
      kode: item.kode,
      tahunAjaran: item.tahunAjaran,
      semester: item.semester,
      namaUjian: item.namaUjian,
      kelompok: item.kelompok,
      jenisUjian: item.jenisUjian,
      sasaranPeserta: item.sasaranPeserta,
      cakupanMapel: item.cakupanMapel,
      tanggalMulai: item.tanggalMulai,
      tanggalSelesai: item.tanggalSelesai,
      waktu: item.waktu,
      lokasi: item.lokasi,
      penyelenggara: item.penyelenggara,
      penanggungJawab: item.penanggungJawab,
      moda: item.moda,
      dasarSurat: item.dasarSurat || '',
      status: item.status,
      keterangan: item.keterangan,
      syncToKaldik: item.syncToKaldik,
      syncToActivities: item.syncToActivities,
    });
    setShowForm(true);
    setFeedback(null);
  }

  function handleGroupSwitchInForm(nextGroup: ExamGroup) {
    setForm((prev) => ({
      ...prev,
      kelompok: nextGroup,
      jenisUjian:
        nextGroup === 'Ujian Dinas' ? 'ANBK (Asesmen Nasional)' : 'ASAS / PAS',
      penyelenggara:
        nextGroup === 'Ujian Dinas'
          ? 'Pusmendik Kemendikdasmen RI / Disdik Provinsi'
          : 'Panitia Kurikulum SMA Al-Jannah',
      moda:
        nextGroup === 'Ujian Dinas'
          ? 'ANBK Proktor & Semi-Online'
          : 'CBT / Komputer Sekolah',
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.namaUjian.trim() || !form.tanggalMulai) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const payload = {
        ...form,
        kode: form.kode.trim() || nextCodeSuggestion,
        namaUjian: form.namaUjian.trim(),
        tanggalSelesai: form.tanggalSelesai || form.tanggalMulai,
        dasarSurat: form.dasarSurat.trim() || undefined,
      };
      if (editingId) {
        await onUpdateExam(editingId, payload);
        setFeedback({
          type: 'ok',
          text: 'Jadwal ujian berhasil diperbarui dan disinkronkan dengan Kaldik & Jadwal Kegiatan.',
        });
      } else {
        await onAddExam(payload);
        setFeedback({
          type: 'ok',
          text: 'Jadwal ujian baru berhasil disimpan dan otomatis terhubung ke Kaldik / Jadwal Kegiatan.',
        });
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data ujian.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleSync(
    item: ExamItem,
    field: 'syncToKaldik' | 'syncToActivities'
  ) {
    if (!canManage) return;
    setFeedback(null);
    try {
      await onUpdateExam(item.id, { [field]: !item[field] });
      setFeedback({
        type: 'ok',
        text:
          field === 'syncToKaldik'
            ? !item.syncToKaldik
              ? `"${item.namaUjian}" otomatis ditambahkan ke Kalender Pendidikan.`
              : `Tautan "${item.namaUjian}" di Kalender Pendidikan dilepas.`
            : !item.syncToActivities
              ? `"${item.namaUjian}" otomatis ditambahkan ke Jadwal Kegiatan.`
              : `Tautan "${item.namaUjian}" di Jadwal Kegiatan dilepas.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengubah sinkronisasi ujian.',
      });
    }
  }

  async function handleSyncAll() {
    setSyncingAll(true);
    setFeedback(null);
    try {
      const res = await onSyncAllExams();
      setFeedback({
        type: 'ok',
        text: `Sinkronisasi selesai: ${res.syncedKaldik} ujian terhubung ke Kaldik dan ${res.syncedActivities} ujian terhubung ke Jadwal Kegiatan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyinkronkan jadwal ujian.',
      });
    } finally {
      setSyncingAll(false);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Kelompok',
      'Jenis Ujian',
      'Nama Ujian',
      'Tahun Ajaran',
      'Semester',
      'Tanggal Mulai',
      'Tanggal Selesai',
      'Waktu',
      'Lokasi',
      'Sasaran Peserta',
      'Penyelenggara',
      'Penanggung Jawab',
      'Moda',
      'Dasar Surat',
      'Status',
      'Terhubung Kaldik',
      'Terhubung Kegiatan',
    ];
    const rows = filteredExams.map((item) => [
      item.kode,
      item.kelompok,
      item.jenisUjian,
      item.namaUjian,
      item.tahunAjaran,
      item.semester,
      item.tanggalMulai,
      item.tanggalSelesai,
      item.waktu,
      item.lokasi,
      item.sasaranPeserta,
      item.penyelenggara,
      item.penanggungJawab,
      item.moda,
      item.dasarSurat || '-',
      item.status,
      item.syncToKaldik ? 'Ya' : 'Tidak',
      item.syncToActivities ? 'Ya' : 'Tidak',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Ujian Sekolah & Dinas',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`,
    });
    triggerFileDownload(
      csv,
      `data-ujian-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 lg:flex-row lg:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} · Sinkron
            Otomatis Kaldik &amp; Jadwal Kegiatan
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Ujian Sekolah &amp; Ujian Dinas
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Kelola jadwal STS, ASAS, Ujian Sekolah (USP), Ujian Praktik, serta ujian dinas (AKM
            Kelas XI, ANBK, TKA Kelas XII, UTBK-SNBT) yang otomatis tampil di Kaldik dan Jadwal
            Kegiatan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManage && (
            <>
              <button
                type="button"
                disabled={syncingAll}
                onClick={handleSyncAll}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
                title="Pastikan seluruh jadwal ujian sinkron di Kaldik dan Jadwal Kegiatan"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                Sinkronkan Kaldik &amp; Kegiatan
              </button>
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
                onClick={() => (showForm && !editingId ? setShowForm(false) : openCreateForm())}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
              >
                {showForm && !editingId ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {showForm && !editingId ? 'Tutup Form' : 'Tambah Data Ujian'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
          YAYASAN MASDALIFAH · KALENDER ASESMEN &amp; EVALUASI
        </p>
        <h1 className="mt-0.5 text-lg font-bold uppercase text-[#1C1B18] dark:text-[#F3F2EE]">{schoolName}</h1>
        <p className="mt-1 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          Daftar Jadwal Ujian Sekolah &amp; Ujian Dinas (TA {selectedPeriod.tahunAjaran})
        </p>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs print:hidden ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-1 hover:bg-black/5"
            aria-label="Tutup pesan"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Total Agenda Ujian</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.total}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {periodScope === 'ta'
              ? `TA ${selectedPeriod.tahunAjaran}`
              : periodScope === 'semester'
                ? `${selectedPeriod.tahunAjaran} · ${selectedPeriod.semester}`
                : 'Seluruh Tahun Ajaran'}
          </p>
        </div>
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Ujian Sekolah</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.sekolah}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">STS, ASAS, USP &amp; Praktik</p>
        </div>
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Ujian Dinas &amp; Nasional</p>
          <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {summary.dinas}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            AKM Kelas XI, ANBK, TKA Kelas XII &amp; OSN
          </p>
        </div>
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tersinkron Otomatis</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {summary.synced}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Terhubung ke Kaldik / Kegiatan</p>
        </div>
      </div>

      {/* Add / Edit Exam Form */}
      {showForm && canManage && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex flex-col gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId ? 'Sunting Data Ujian' : 'Tambah Jadwal Ujian Sekolah / Dinas'}
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Otomatis menerbitkan agenda ke Kalender Pendidikan dan Jadwal Kegiatan beserta
                notifikasi real-time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="self-start rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-1 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelompok Ujian</label>
              <div className="mt-1 grid grid-cols-2 gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-1">
                {(['Ujian Sekolah', 'Ujian Dinas'] as ExamGroup[]).map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => handleGroupSwitchInForm(grp)}
                    className={`rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      form.kelompok === grp
                        ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                        : 'text-[#4A4740] dark:text-[#D5D2CA] hover:bg-white dark:hover:bg-[#1B1B18]'
                    }`}
                  >
                    {grp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jenis Ujian</label>
              <select
                value={form.jenisUjian}
                onChange={(e) => setForm({ ...form, jenisUjian: e.target.value as ExamType })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {EXAM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode Ujian</label>
              <input
                type="text"
                required
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value })}
                placeholder={nextCodeSuggestion}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ExamStatus })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {EXAM_STATUSES.filter((s) => s !== 'Semua').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Ujian / Asesmen</label>
              <input
                type="text"
                required
                value={form.namaUjian}
                onChange={(e) => setForm({ ...form, namaUjian: e.target.value })}
                placeholder="Contoh: Asesmen Nasional (ANBK) SMA atau Ujian Sekolah Kelas XII"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tahun Ajaran</label>
              <select
                value={form.tahunAjaran}
                onChange={(e) => setForm({ ...form, tahunAjaran: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Semester</label>
              <select
                value={form.semester}
                onChange={(e) =>
                  setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Mulai</label>
              <input
                type="date"
                required
                value={form.tanggalMulai}
                onChange={(e) => setForm({ ...form, tanggalMulai: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Selesai</label>
              <input
                type="date"
                value={form.tanggalSelesai}
                onChange={(e) => setForm({ ...form, tanggalSelesai: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Waktu Pelaksanaan</label>
              <input
                type="text"
                value={form.waktu}
                onChange={(e) => setForm({ ...form, waktu: e.target.value })}
                placeholder="07:15 - 12:30 WIB"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Moda Pelaksanaan</label>
              <select
                value={form.moda}
                onChange={(e) => setForm({ ...form, moda: e.target.value as ExamMode })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {EXAM_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Sasaran Peserta</label>
              <input
                type="text"
                value={form.sasaranPeserta}
                onChange={(e) => setForm({ ...form, sasaranPeserta: e.target.value })}
                placeholder="Kelas X, XI, XII"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Lokasi / Ruang Ujian</label>
              <input
                type="text"
                value={form.lokasi}
                onChange={(e) => setForm({ ...form, lokasi: e.target.value })}
                placeholder="Ruang Kelas / Lab Komputer"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Penyelenggara</label>
              <input
                type="text"
                value={form.penyelenggara}
                onChange={(e) => setForm({ ...form, penyelenggara: e.target.value })}
                placeholder="Panitia Sekolah / Kemendikdasmen"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Penanggung Jawab / Proktor
              </label>
              <input
                type="text"
                value={form.penanggungJawab}
                onChange={(e) => setForm({ ...form, penanggungJawab: e.target.value })}
                placeholder="Nama ketua panitia / proktor"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Cakupan Mata Pelajaran / Materi Uji
              </label>
              <input
                type="text"
                value={form.cakupanMapel}
                onChange={(e) => setForm({ ...form, cakupanMapel: e.target.value })}
                placeholder="Semua mapel wajib & peminatan / Literasi & Numerasi..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Dasar Surat / Nomor SK / POS Ujian (Opsional)
              </label>
              <input
                type="text"
                value={form.dasarSurat}
                onChange={(e) => setForm({ ...form, dasarSurat: e.target.value })}
                placeholder="POS ANBK / SK Panitia Ujian Sekolah No..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Keterangan Teknis</label>
              <textarea
                rows={2}
                value={form.keterangan}
                onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                placeholder="Ketentuan kartu peserta, pembagian sesi, atau catatan persiapan siswa..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          {/* Automatic Sync Controls */}
          <div className="flex flex-col gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                <input
                  type="checkbox"
                  checked={form.syncToKaldik}
                  onChange={(e) => setForm({ ...form, syncToKaldik: e.target.checked })}
                  className="h-4 w-4 rounded border-[#D6D3CB] dark:border-[#3A3833] accent-[#1C1B18]"
                />
                Terhubungkan otomatis ke Kalender Pendidikan (Kaldik)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                <input
                  type="checkbox"
                  checked={form.syncToActivities}
                  onChange={(e) => setForm({ ...form, syncToActivities: e.target.checked })}
                  className="h-4 w-4 rounded border-[#D6D3CB] dark:border-[#3A3833] accent-[#1C1B18]"
                />
                Terhubungkan otomatis ke Jadwal Kegiatan
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan & Sinkronkan'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Period Scope Switcher */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1 self-start">
            <button
              type="button"
              onClick={() => setPeriodScope('ta')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                periodScope === 'ta'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              TA {selectedPeriod.tahunAjaran}
            </button>
            <button
              type="button"
              onClick={() => setPeriodScope('semester')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                periodScope === 'semester'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Semester {selectedPeriod.semester}
            </button>
            <button
              type="button"
              onClick={() => setPeriodScope('semua')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                periodScope === 'semua'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Semua Periode
            </button>
          </div>

          {/* Group Segmented Control */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1 self-start">
            {EXAM_GROUPS.map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setGroupFilter(grp)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  groupFilter === grp
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama ujian, kode, jenis (ANBK/TKA/ASAS), sasaran kelas, atau nomor surat..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'Semua' | ExamType)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Jenis: Semua</option>
              {EXAM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'Semua' | ExamStatus)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              {EXAM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Exam Table */}
      <div className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 py-3 print:hidden">
          <div className="flex items-center gap-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#6B675F] dark:text-[#A09C92]" />
            <span>
              Menampilkan{' '}
              <strong className="font-mono text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                {filteredExams.length}
              </strong>{' '}
              jadwal ujian
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
            <button
              type="button"
              onClick={() => onNavigate('kaldik')}
              className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Lihat di Kaldik
            </button>
            <span aria-hidden="true" className="text-[#D6D3CB]">
              |
            </span>
            <button
              type="button"
              onClick={() => onNavigate('tabel-kegiatan')}
              className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Lihat di Jadwal Kegiatan
            </button>
          </div>
        </div>

        {filteredExams.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Belum ada jadwal ujian yang cocok dengan filter saat ini
            </p>
            <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
              Ubah filter periode/kelompok atau tambahkan jadwal Ujian Sekolah &amp; Ujian Dinas baru.
            </p>
            {canManage && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openCreateForm('Ujian Sekolah')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Ujian Sekolah
                </button>
                <button
                  type="button"
                  onClick={() => openCreateForm('Ujian Dinas')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Ujian Dinas
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  <th className="px-2.5 py-2 whitespace-nowrap">Kode</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Nama Ujian</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Kelompok</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Tanggal</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Sasaran</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Status</th>
                  <th className="px-2.5 py-2 whitespace-nowrap print:hidden">Koneksi</th>
                  <th className="px-2.5 py-2 text-right whitespace-nowrap print:hidden">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {filteredExams.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setDetailExamId(item.id)}
                    className="h-[39px] cursor-pointer transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                  >
                    <td className="px-2.5 py-1.5 align-middle font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      {item.kode}
                    </td>

                    <td className="px-2.5 py-1.5 align-middle max-w-[270px]">
                      <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]" title={item.namaUjian}>
                        {item.namaUjian}
                      </p>
                    </td>

                    <td className="px-2.5 py-1.5 align-middle whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          item.kelompok === 'Ujian Dinas' ? 'text-teal-700 dark:text-teal-400' : 'text-[#4A4740] dark:text-[#D5D2CA]'
                        }`}
                      >
                        {item.kelompok}
                      </span>
                    </td>

                    <td className="px-2.5 py-1.5 align-middle font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                      {formatRentangTanggal(item.tanggalMulai, item.tanggalSelesai)}
                    </td>

                    <td className="px-2.5 py-1.5 align-middle max-w-[165px]">
                      <p className="truncate text-[#4A4740] dark:text-[#D5D2CA]" title={item.sasaranPeserta}>
                        {item.sasaranPeserta}
                      </p>
                    </td>

                    <td className="px-2.5 py-1.5 align-middle whitespace-nowrap">
                      <span className={`font-semibold ${getStatusAccent(item.status)}`}>
                        {item.status}
                      </span>
                    </td>

                    <td
                      className="px-2.5 py-1.5 align-middle whitespace-nowrap print:hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1">
                          {canManage ? (
                            <input
                              type="checkbox"
                              checked={item.syncToKaldik}
                              onChange={() => void handleToggleSync(item, 'syncToKaldik')}
                              aria-label={`Hubungkan ${item.namaUjian} ke Kaldik`}
                              className="h-3.5 w-3.5 rounded border-[#D6D3CB] dark:border-[#3A3833] accent-[#1C1B18]"
                            />
                          ) : (
                            <Link2
                              className={`h-3 w-3 ${
                                item.syncToKaldik ? 'text-teal-700 dark:text-teal-400' : 'text-[#9E9A90] dark:text-[#A09C92]'
                              }`}
                            />
                          )}
                          <button
                            type="button"
                            disabled={!item.syncToKaldik}
                            onClick={() => onNavigate('kaldik')}
                            className={`inline-flex items-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                              item.syncToKaldik
                                ? 'text-teal-700 dark:text-teal-400 hover:underline'
                                : 'text-[#9E9A90] dark:text-[#A09C92] cursor-default'
                            }`}
                          >
                            Kaldik
                            {item.syncToKaldik && <ArrowUpRight className="h-2.5 w-2.5" />}
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          {canManage ? (
                            <input
                              type="checkbox"
                              checked={item.syncToActivities}
                              onChange={() => void handleToggleSync(item, 'syncToActivities')}
                              aria-label={`Hubungkan ${item.namaUjian} ke Jadwal Kegiatan`}
                              className="h-3.5 w-3.5 rounded border-[#D6D3CB] dark:border-[#3A3833] accent-[#1C1B18]"
                            />
                          ) : (
                            <Link2
                              className={`h-3 w-3 ${
                                item.syncToActivities ? 'text-teal-700 dark:text-teal-400' : 'text-[#9E9A90] dark:text-[#A09C92]'
                              }`}
                            />
                          )}
                          <button
                            type="button"
                            disabled={!item.syncToActivities}
                            onClick={() => onNavigate('tabel-kegiatan', item.linkedActivityId)}
                            className={`inline-flex items-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                              item.syncToActivities
                                ? 'text-teal-700 dark:text-teal-400 hover:underline'
                                : 'text-[#9E9A90] dark:text-[#A09C92] cursor-default'
                            }`}
                          >
                            Kegiatan
                            {item.syncToActivities && <ArrowUpRight className="h-2.5 w-2.5" />}
                          </button>
                        </div>
                      </div>
                    </td>

                    <td
                      className="px-2.5 py-1.5 align-middle text-right whitespace-nowrap print:hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          onClick={() => setDetailExamId(item.id)}
                          className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                          title="Lihat rincian ujian"
                          aria-label={`Detail ${item.namaUjian}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(item)}
                              className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                              title="Sunting jadwal ujian"
                              aria-label={`Sunting ${item.namaUjian}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExam(item)}
                              className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                              title="Hapus jadwal ujian (termasuk tautan Kaldik/Kegiatan)"
                              aria-label={`Hapus ${item.namaUjian}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side-Peek Detail Drawer */}
      {detailExam && (
        <div className="print:hidden">
          <div
            className="fixed inset-0 z-40 bg-black/25"
            onClick={() => setDetailExamId(null)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] px-5 py-4">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  {detailExam.kode} · TA {detailExam.tahunAjaran} ({detailExam.semester})
                </p>
                <h2 className="mt-1 font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailExam.namaUjian}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailExamId(null)}
                className="rounded-md p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                aria-label="Tutup panel rincian"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3">
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Kelompok</p>
                  <p
                    className={`mt-0.5 font-semibold ${
                      detailExam.kelompok === 'Ujian Dinas' ? 'text-teal-700 dark:text-teal-400' : 'text-[#1C1B18] dark:text-[#F3F2EE]'
                    }`}
                  >
                    {detailExam.kelompok}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Status</p>
                  <p className={`mt-0.5 font-semibold ${getStatusAccent(detailExam.status)}`}>
                    {detailExam.status}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Jenis &amp; Moda</p>
                  <p className="mt-0.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailExam.jenisUjian} · {detailExam.moda}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] border-y border-[#E7E5E0] dark:border-[#2C2B27]">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Tanggal</dt>
                  <dd className="text-right font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {formatRentangTanggal(detailExam.tanggalMulai, detailExam.tanggalSelesai)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Waktu</dt>
                  <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{detailExam.waktu}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Sasaran Peserta</dt>
                  <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailExam.sasaranPeserta}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Lokasi / Ruang</dt>
                  <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{detailExam.lokasi}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Penyelenggara</dt>
                  <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailExam.penyelenggara}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Penanggung Jawab</dt>
                  <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailExam.penanggungJawab}
                  </dd>
                </div>
                {detailExam.dasarSurat && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Dasar Surat / POS</dt>
                    <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {detailExam.dasarSurat}
                    </dd>
                  </div>
                )}
              </dl>

              {detailExam.cakupanMapel && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                    Cakupan Mata Pelajaran / Materi
                  </p>
                  <p className="mt-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-[#1C1B18] dark:text-[#F3F2EE] leading-relaxed">
                    {detailExam.cakupanMapel}
                  </p>
                </div>
              )}

              {detailExam.keterangan && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                    Keterangan Teknis
                  </p>
                  <p className="mt-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-[#4A4740] dark:text-[#D5D2CA] leading-relaxed">
                    {detailExam.keterangan}
                  </p>
                </div>
              )}

              <div className="space-y-2 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                  Sinkronisasi Otomatis
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-[#1C1B18] dark:text-[#F3F2EE]">Kalender Pendidikan (Kaldik)</span>
                  <button
                    type="button"
                    disabled={!detailExam.syncToKaldik}
                    onClick={() => {
                      setDetailExamId(null);
                      onNavigate('kaldik');
                    }}
                    className={`inline-flex items-center gap-1 font-medium ${
                      detailExam.syncToKaldik
                        ? 'text-teal-700 dark:text-teal-400 hover:underline'
                        : 'text-[#9E9A90] dark:text-[#A09C92] cursor-default'
                    }`}
                  >
                    {detailExam.syncToKaldik ? 'Buka di Kaldik' : 'Nonaktif'}
                    {detailExam.syncToKaldik && <ArrowUpRight className="h-3 w-3" />}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#1C1B18] dark:text-[#F3F2EE]">Jadwal Kegiatan</span>
                  <button
                    type="button"
                    disabled={!detailExam.syncToActivities}
                    onClick={() => {
                      const actId = detailExam.linkedActivityId;
                      setDetailExamId(null);
                      onNavigate('tabel-kegiatan', actId);
                    }}
                    className={`inline-flex items-center gap-1 font-medium ${
                      detailExam.syncToActivities
                        ? 'text-teal-700 dark:text-teal-400 hover:underline'
                        : 'text-[#9E9A90] dark:text-[#A09C92] cursor-default'
                    }`}
                  >
                    {detailExam.syncToActivities ? 'Buka di Jadwal Kegiatan' : 'Nonaktif'}
                    {detailExam.syncToActivities && <ArrowUpRight className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            </div>

            {canManage && (
              <div className="flex items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteExam(detailExam)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailExam;
                    setDetailExamId(null);
                    openEditForm(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Sunting Ujian
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteExam)}
        title="Hapus Jadwal Ujian?"
        description="Menghapus jadwal ujian ini juga akan melepas/menghapus entri terkait di Kalender Pendidikan (Kaldik) dan Jadwal Kegiatan."
        details={
          confirmDeleteExam
            ? [
                `${confirmDeleteExam.kode} · ${confirmDeleteExam.namaUjian}`,
                `${confirmDeleteExam.kelompok} (${confirmDeleteExam.jenisUjian})`,
                formatRentangTanggal(
                  confirmDeleteExam.tanggalMulai,
                  confirmDeleteExam.tanggalSelesai,
                  false
                ),
              ]
            : undefined
        }
        confirmLabel="Ya, Hapus Ujian"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDeleteExam(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteExam) return;
          setDeleting(true);
          try {
            await onDeleteExam(confirmDeleteExam.id);
            if (detailExamId === confirmDeleteExam.id) setDetailExamId(null);
            setConfirmDeleteExam(null);
            setFeedback({
              type: 'ok',
              text: `Jadwal ujian "${confirmDeleteExam.namaUjian}" telah dihapus.`,
            });
          } catch (err) {
            setFeedback({
              type: 'err',
              text: err instanceof Error ? err.message : 'Gagal menghapus jadwal ujian.',
            });
          } finally {
            setDeleting(false);
          }
        }}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data Ujian Sekolah & Dinas"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`}
      />
    </div>
  );
}
