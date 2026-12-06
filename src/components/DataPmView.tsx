import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  BookOpenCheck,
  CalendarClock,
  Check,
  Download,
  Eye,
  GraduationCap,
  Handshake,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  PageId,
  PartnershipItem,
  PmProgramItem,
  PmSessionItem,
  PmSessionStatus,
} from '../types/portal';
import { formatTanggal, triggerFileDownload } from '../utils/formatters';
import { buildConfidentialCsv } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import { PrintConfidentialityFooter } from './SecurityIndicators';

interface DataPmViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  academicPeriods: AcademicPeriod[];
  programs: PmProgramItem[];
  sessions: PmSessionItem[];
  partnerships: PartnershipItem[];
  canManage: boolean;
  onAddSession: (payload: Omit<PmSessionItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateSession: (id: string, patch: Partial<PmSessionItem>) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  onNavigate: (page: PageId) => void;
}

const RUANGGURU_PARTNER_NAME = 'Bimbel Ruangguru (PT Ruang Raya Indonesia)';
const RUANGGURU_MOU_FALLBACK = 'MoU-AJ/2026/007';

const SESSION_STATUSES: ('Semua' | PmSessionStatus)[] = [
  'Semua',
  'Terjadwal',
  'Berlangsung',
  'Selesai',
];

const HARI_OPTIONS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function deriveDayName(dateStr: string): string {
  if (!dateStr) return 'Selasa';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return 'Selasa';
  return parsed.toLocaleDateString('id-ID', { weekday: 'long' });
}

function getStatusAccent(status: PmSessionStatus): string {
  switch (status) {
    case 'Berlangsung':
      return 'text-teal-700 dark:text-teal-400';
    case 'Selesai':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Terjadwal':
    default:
      return 'text-[#4A4740] dark:text-[#D5D2CA]';
  }
}

export function DataPmView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  academicPeriods,
  programs,
  sessions,
  partnerships,
  canManage,
  onAddSession,
  onUpdateSession,
  onDeleteSession,
  onNavigate,
}: DataPmViewProps) {
  const [periodScope, setPeriodScope] = useState<'ta' | 'semester' | 'semua'>('ta');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | PmSessionStatus>('Semua');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState<PmSessionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const ruangguruMoU = useMemo(() => {
    const partner = partnerships.find((p) => /ruangguru/i.test(p.namaMitra));
    return partner || null;
  }, [partnerships]);

  const detailSession = useMemo(
    () => (detailId ? sessions.find((s) => s.id === detailId) ?? null : null),
    [detailId, sessions]
  );

  const nextCodeSuggestion = useMemo(() => {
    const yy = selectedPeriod.tahunAjaran.slice(2, 4) || '26';
    const existing = sessions
      .map((s) => {
        const m = s.kode.match(/(\d+)$/);
        return m ? Number(m[1]) : 0;
      })
      .filter((n) => Number.isFinite(n));
    const base = Number(`${yy}00`);
    const maxNum = existing.length > 0 ? Math.max(...existing) : base;
    return `PM-${maxNum >= base ? maxNum + 1 : base + 1}`;
  }, [sessions, selectedPeriod.tahunAjaran]);

  const availableYears = useMemo(
    () => Array.from(new Set(academicPeriods.map((p) => p.tahunAjaran))),
    [academicPeriods]
  );

  const scopedSessions = useMemo(() => {
    if (periodScope === 'semua') return sessions;
    if (periodScope === 'ta') {
      return sessions.filter((s) => s.tahunAjaran === selectedPeriod.tahunAjaran);
    }
    return sessions.filter(
      (s) =>
        s.tahunAjaran === selectedPeriod.tahunAjaran && s.semester === selectedPeriod.semester
    );
  }, [sessions, periodScope, selectedPeriod]);

  const classOptions = useMemo(() => {
    const set = new Set(scopedSessions.map((s) => s.sasaranKelas).filter(Boolean));
    return ['Semua', ...Array.from(set)];
  }, [scopedSessions]);

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedSessions
      .filter((s) => (classFilter === 'Semua' ? true : s.sasaranKelas === classFilter))
      .filter((s) => (statusFilter === 'Semua' ? true : s.status === statusFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.kode.toLowerCase().includes(q) ||
          (s.mataPelajaran || '').toLowerCase().includes(q) ||
          s.judulSesi.toLowerCase().includes(q) ||
          s.fasilitatorMitra.toLowerCase().includes(q) ||
          s.sasaranKelas.toLowerCase().includes(q) ||
          s.lokasiAtauPlatform.toLowerCase().includes(q) ||
          s.materiUtama.toLowerCase().includes(q) ||
          (s.hari || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [scopedSessions, classFilter, statusFilter, search]);

  const summary = useMemo(() => {
    const total = scopedSessions.length;
    const uniqueSubjects = new Set(
      scopedSessions.map((s) => (s.mataPelajaran || s.judulSesi).trim()).filter(Boolean)
    ).size;
    const activeOrScheduled = scopedSessions.filter(
      (s) => s.status === 'Terjadwal' || s.status === 'Berlangsung'
    ).length;
    const completed = scopedSessions.filter((s) => s.status === 'Selesai').length;
    return { total, uniqueSubjects, activeOrScheduled, completed };
  }, [scopedSessions]);

  const defaultFormState = () => {
    const defaultProg = programs[0];
    const tanggal = selectedPeriod.tanggalMulai;
    return {
      kode: nextCodeSuggestion,
      programId: defaultProg?.id || 'pm-1',
      namaProgram: defaultProg?.namaProgram || 'Pemantapan Materi — Bimbel Ruangguru',
      mitraLuar: RUANGGURU_PARTNER_NAME,
      tahunAjaran: selectedPeriod.tahunAjaran,
      semester: selectedPeriod.semester,
      hari: deriveDayName(tanggal),
      tanggal,
      waktu: '14:30 - 16:30 WIB',
      mataPelajaran: '',
      judulSesi: '',
      fasilitatorMitra: 'Tim Master Teacher Ruangguru',
      sasaranKelas: 'Kelas XII IPA & IPS',
      lokasiAtauPlatform: 'Ruang Kelas XII & Aplikasi Ruangguru',
      materiUtama: '',
      jumlahPeserta: 78,
      rataRataSkor: 'Belum Terlaksana',
      status: 'Terjadwal' as PmSessionStatus,
    };
  };

  const [form, setForm] = useState(defaultFormState);

  function openCreateForm() {
    setEditingId(null);
    setForm(defaultFormState());
    setShowForm(true);
    setFeedback(null);
  }

  function openEditForm(item: PmSessionItem) {
    setEditingId(item.id);
    setForm({
      kode: item.kode,
      programId: item.programId || 'pm-1',
      namaProgram: item.namaProgram || 'Pemantapan Materi — Bimbel Ruangguru',
      mitraLuar: RUANGGURU_PARTNER_NAME,
      tahunAjaran: item.tahunAjaran,
      semester: item.semester,
      hari: item.hari || deriveDayName(item.tanggal),
      tanggal: item.tanggal,
      waktu: item.waktu,
      mataPelajaran: item.mataPelajaran || item.judulSesi,
      judulSesi: item.judulSesi,
      fasilitatorMitra: item.fasilitatorMitra,
      sasaranKelas: item.sasaranKelas,
      lokasiAtauPlatform: item.lokasiAtauPlatform,
      materiUtama: item.materiUtama,
      jumlahPeserta: item.jumlahPeserta,
      rataRataSkor: item.rataRataSkor || 'Belum Terlaksana',
      status: item.status,
    });
    setShowForm(true);
    setFeedback(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.mataPelajaran.trim() || !form.tanggal) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const payload = {
        ...form,
        kode: form.kode.trim() || nextCodeSuggestion,
        mitraLuar: RUANGGURU_PARTNER_NAME,
        mataPelajaran: form.mataPelajaran.trim(),
        judulSesi: form.judulSesi.trim() || form.mataPelajaran.trim(),
        hari: form.hari.trim() || deriveDayName(form.tanggal),
      };
      if (editingId) {
        await onUpdateSession(editingId, payload);
        setFeedback({
          type: 'ok',
          text: `Jadwal PM "${payload.mataPelajaran}" bersama Bimbel Ruangguru berhasil diperbarui.`,
        });
      } else {
        await onAddSession(payload);
        setFeedback({
          type: 'ok',
          text: `Jadwal PM "${payload.mataPelajaran}" bersama Bimbel Ruangguru berhasil ditambahkan.`,
        });
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan jadwal PM.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Hari',
      'Tanggal',
      'Waktu',
      'Mata Pelajaran',
      'Materi / Agenda',
      'Pengajar (Bimbel Ruangguru)',
      'Kelas',
      'Ruang / Platform',
      'Peserta',
      'Status',
      'Catatan / Skor',
    ];
    const rows = filteredSessions.map((s) => [
      s.kode,
      s.hari || deriveDayName(s.tanggal),
      s.tanggal,
      s.waktu,
      s.mataPelajaran || s.judulSesi,
      s.materiUtama || s.judulSesi,
      s.fasilitatorMitra,
      s.sasaranKelas,
      s.lokasiAtauPlatform,
      s.jumlahPeserta,
      s.status,
      s.rataRataSkor || '-',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Jadwal Pemantapan Materi (PM)',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`,
    });
    triggerFileDownload(
      csv,
      `jadwal-data-pm-ruangguru-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 lg:flex-row lg:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} · Mitra
            Resmi: Bimbel Ruangguru ({ruangguruMoU?.kodeMoU || RUANGGURU_MOU_FALLBACK})
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data PM
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Jadwal Pemantapan Materi (PM) SMA Al-Jannah bekerja sama dengan{' '}
            <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Bimbel Ruangguru</strong> — lengkap
            dengan mata pelajaran, pengajar, kelas, waktu, dan ruang pelaksanaan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('data-ujian')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            <BookOpenCheck className="h-3.5 w-3.5" />
            Data Ujian
          </button>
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
                onClick={() => (showForm && !editingId ? setShowForm(false) : openCreateForm())}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
              >
                {showForm && !editingId ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {showForm && !editingId ? 'Tutup Form' : 'Tambah Jadwal PM'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
          YAYASAN MASDALIFAH · JADWAL PEMANTAPAN MATERI (BIMBEL RUANGGURU)
        </p>
        <h1 className="mt-0.5 text-lg font-bold uppercase text-[#1C1B18] dark:text-[#F3F2EE]">{schoolName}</h1>
        <p className="mt-1 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          Jadwal Data PM bersama Bimbel Ruangguru · TA {selectedPeriod.tahunAjaran} ({ruangguruMoU?.kodeMoU || RUANGGURU_MOU_FALLBACK})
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
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Total Jadwal PM</span>
            <CalendarClock className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.total}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {periodScope === 'ta'
              ? `TA ${selectedPeriod.tahunAjaran}`
              : periodScope === 'semester'
                ? `${selectedPeriod.tahunAjaran} · ${selectedPeriod.semester}`
                : 'Semua Tahun Ajaran'}
          </p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Mitra Resmi PM</span>
            <Handshake className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 text-base font-bold text-teal-700 dark:text-teal-400 truncate">Bimbel Ruangguru</p>
          <p className="mt-1 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            {ruangguruMoU?.kodeMoU || RUANGGURU_MOU_FALLBACK} · Aktif
          </p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Mata Pelajaran PM</span>
            <GraduationCap className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.uniqueSubjects}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">AKM, TKA &amp; UTBK-SNBT</p>
        </div>

        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <span>Sesi Berjalan / Selesai</span>
            <BookOpenCheck className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {summary.activeOrScheduled} / {summary.completed}
          </p>
          <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Terjadwal · Terlaksana</p>
        </div>
      </div>

      {/* Add / Edit Schedule Form */}
      {showForm && canManage && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex flex-col gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId ? 'Sunting Jadwal Data PM' : 'Tambah Jadwal Data PM (Bimbel Ruangguru)'}
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Lengkapi jadwal pelaksanaan, mata pelajaran, pengajar dari Bimbel Ruangguru, kelas,
                dan ruang/platform.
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kode Jadwal</label>
              <input
                type="text"
                required
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as PmSessionStatus })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="Terjadwal">Terjadwal</option>
                <option value="Berlangsung">Berlangsung</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal</label>
              <input
                type="date"
                required
                value={form.tanggal}
                onChange={(e) =>
                  setForm({
                    ...form,
                    tanggal: e.target.value,
                    hari: deriveDayName(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Hari</label>
              <select
                value={form.hari}
                onChange={(e) => setForm({ ...form, hari: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {HARI_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Waktu</label>
              <input
                type="text"
                value={form.waktu}
                onChange={(e) => setForm({ ...form, waktu: e.target.value })}
                placeholder="14:30 - 16:30 WIB"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Sasaran Kelas</label>
              <input
                type="text"
                value={form.sasaranKelas}
                onChange={(e) => setForm({ ...form, sasaranKelas: e.target.value })}
                placeholder="Kelas XII IPA & IPS"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Mata Pelajaran</label>
              <input
                type="text"
                required
                value={form.mataPelajaran}
                onChange={(e) => setForm({ ...form, mataPelajaran: e.target.value })}
                placeholder="Contoh: Matematika Lanjut & Penalaran Matematika / AKM Numerasi"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Pengajar (Bimbel Ruangguru)
              </label>
              <input
                type="text"
                required
                value={form.fasilitatorMitra}
                onChange={(e) => setForm({ ...form, fasilitatorMitra: e.target.value })}
                placeholder="Kak Dimas Pratama, M.Si. (Master Teacher Ruangguru)"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Judul / Fokus Materi</label>
              <input
                type="text"
                value={form.materiUtama}
                onChange={(e) =>
                  setForm({
                    ...form,
                    materiUtama: e.target.value,
                    judulSesi: e.target.value,
                  })
                }
                placeholder="Contoh: Drilling Soal HOTS Kalkulus & Try Out UTBK"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Ruang / Platform</label>
              <input
                type="text"
                value={form.lokasiAtauPlatform}
                onChange={(e) => setForm({ ...form, lokasiAtauPlatform: e.target.value })}
                placeholder="Ruang XII-A & Aplikasi Ruangguru"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jumlah Peserta</label>
              <input
                type="number"
                min={0}
                value={form.jumlahPeserta}
                onChange={(e) =>
                  setForm({
                    ...form,
                    jumlahPeserta: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">
              Mitra Kerja Sama:{' '}
              <strong className="text-teal-700 dark:text-teal-400">Bimbel Ruangguru (PT Ruang Raya Indonesia)</strong>
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Jadwal PM'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="space-y-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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

          <button
            type="button"
            onClick={() => onNavigate('data-kerja-sama')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline self-start lg:self-auto whitespace-nowrap"
          >
            <Handshake className="h-3.5 w-3.5" />
            Kerja Sama Bimbel Ruangguru ({ruangguruMoU?.kodeMoU || RUANGGURU_MOU_FALLBACK})
            <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari mata pelajaran, pengajar Ruangguru, materi, hari, kelas, atau ruang..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas: {cls}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'Semua' | PmSessionStatus)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              {SESSION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Jadwal PM Table */}
      <div className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 py-2.5 print:hidden">
          <span className="text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
            Menampilkan{' '}
            <strong className="font-mono text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {filteredSessions.length}
            </strong>{' '}
            jadwal PM bersama Bimbel Ruangguru (klik baris untuk rincian materi &amp; peserta)
          </span>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Belum ada jadwal PM yang cocok dengan filter saat ini
            </p>
            <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
              Ubah filter kelas/periode atau tambahkan jadwal Pemantapan Materi Ruangguru baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  <th className="px-2.5 py-2 whitespace-nowrap">Kode</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Hari &amp; Tanggal</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Waktu</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Mata Pelajaran</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Pengajar (Ruangguru)</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Kelas</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Ruang / Platform</th>
                  <th className="px-2.5 py-2 whitespace-nowrap">Status</th>
                  <th className="px-2.5 py-2 text-right whitespace-nowrap print:hidden">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {filteredSessions.map((item) => {
                  const mapel = item.mataPelajaran || item.judulSesi;
                  const hariLabel = item.hari || deriveDayName(item.tanggal);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setDetailId(item.id)}
                      className="h-[40px] cursor-pointer transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                    >
                      <td className="px-2.5 py-1.5 align-middle font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums whitespace-nowrap">
                        {item.kode}
                      </td>
                      <td className="px-2.5 py-1.5 align-middle whitespace-nowrap">
                        <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{hariLabel}</span>
                        <span className="text-[#6B675F] dark:text-[#A09C92]">, </span>
                        <span className="font-mono text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                          {formatTanggal(item.tanggal)}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 align-middle font-mono text-[#4A4740] dark:text-[#D5D2CA] tabular-nums whitespace-nowrap">
                        {item.waktu}
                      </td>
                      <td className="px-2.5 py-1.5 align-middle max-w-[230px]">
                        <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]" title={mapel}>
                          {mapel}
                        </p>
                      </td>
                      <td className="px-2.5 py-1.5 align-middle max-w-[210px]">
                        <p
                          className="truncate font-medium text-teal-700 dark:text-teal-400"
                          title={item.fasilitatorMitra}
                        >
                          {item.fasilitatorMitra}
                        </p>
                      </td>
                      <td className="px-2.5 py-1.5 align-middle max-w-[130px]">
                        <p className="truncate text-[#4A4740] dark:text-[#D5D2CA]" title={item.sasaranKelas}>
                          {item.sasaranKelas}
                        </p>
                      </td>
                      <td className="px-2.5 py-1.5 align-middle max-w-[175px]">
                        <p className="truncate text-[#4A4740] dark:text-[#D5D2CA]" title={item.lokasiAtauPlatform}>
                          {item.lokasiAtauPlatform}
                        </p>
                      </td>
                      <td className="px-2.5 py-1.5 align-middle whitespace-nowrap">
                        <span className={`font-semibold ${getStatusAccent(item.status)}`}>
                          {item.status}
                        </span>
                      </td>
                      <td
                        className="px-2.5 py-1.5 align-middle text-right whitespace-nowrap print:hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => setDetailId(item.id)}
                            className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                            title="Lihat rincian jadwal PM"
                            aria-label={`Detail ${mapel}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(item)}
                                className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                                title="Sunting jadwal PM"
                                aria-label={`Sunting ${mapel}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSession(item)}
                                className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus jadwal PM"
                                aria-label={`Hapus ${mapel}`}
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
        )}
      </div>

      {/* Side-Peek Detail Drawer */}
      {detailSession && (
        <div className="print:hidden">
          <div
            className="fixed inset-0 z-40 bg-black/25"
            onClick={() => setDetailId(null)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] px-5 py-4">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  {detailSession.kode} · {detailSession.hari || deriveDayName(detailSession.tanggal)},{' '}
                  {formatTanggal(detailSession.tanggal)}
                </p>
                <h2 className="mt-1 font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailSession.mataPelajaran || detailSession.judulSesi}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-md p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                aria-label="Tutup panel rincian"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3">
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Mitra Bimbel</p>
                  <p className="mt-0.5 font-semibold text-teal-700 dark:text-teal-400">Bimbel Ruangguru</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Status</p>
                  <p className={`mt-0.5 font-semibold ${getStatusAccent(detailSession.status)}`}>
                    {detailSession.status}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Pengajar</p>
                  <p className="mt-0.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailSession.fasilitatorMitra}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] border-y border-[#E7E5E0] dark:border-[#2C2B27]">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Waktu</dt>
                  <dd className="text-right font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {detailSession.waktu}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Sasaran Kelas</dt>
                  <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailSession.sasaranKelas}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Ruang / Platform</dt>
                  <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailSession.lokasiAtauPlatform}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Jumlah Peserta</dt>
                  <dd className="text-right font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {detailSession.jumlahPeserta} siswa
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">Catatan / Rata-rata Skor</dt>
                  <dd className="text-right font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {detailSession.rataRataSkor || '-'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#6B675F] dark:text-[#A09C92] shrink-0">No. MoU Kemitraan</dt>
                  <dd className="text-right font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {ruangguruMoU?.kodeMoU || RUANGGURU_MOU_FALLBACK}
                  </dd>
                </div>
              </dl>

              {(detailSession.materiUtama || detailSession.judulSesi) && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                    Materi &amp; Agenda Pembahasan
                  </p>
                  <p className="mt-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-[#1C1B18] dark:text-[#F3F2EE] leading-relaxed">
                    {detailSession.materiUtama || detailSession.judulSesi}
                  </p>
                </div>
              )}
            </div>

            {canManage && (
              <div className="flex items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSession(detailSession)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailSession;
                    setDetailId(null);
                    openEditForm(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Sunting Jadwal
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteSession)}
        title="Hapus Jadwal Pemantapan Materi?"
        description="Sesi Pemantapan Materi (PM) ini akan dihapus dari jadwal sekolah."
        details={
          confirmDeleteSession
            ? [
                `${confirmDeleteSession.kode} · ${
                  confirmDeleteSession.mataPelajaran || confirmDeleteSession.judulSesi
                }`,
                `${confirmDeleteSession.hari || deriveDayName(confirmDeleteSession.tanggal)}, ${formatTanggal(
                  confirmDeleteSession.tanggal
                )} · ${confirmDeleteSession.sasaranKelas}`,
              ]
            : undefined
        }
        confirmLabel="Ya, Hapus Jadwal PM"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDeleteSession(null);
        }}
        onConfirm={async () => {
          if (!confirmDeleteSession) return;
          setDeleting(true);
          try {
            await onDeleteSession(confirmDeleteSession.id);
            if (detailId === confirmDeleteSession.id) setDetailId(null);
            setConfirmDeleteSession(null);
            setFeedback({
              type: 'ok',
              text: `Jadwal PM "${
                confirmDeleteSession.mataPelajaran || confirmDeleteSession.judulSesi
              }" telah dihapus.`,
            });
          } catch (err) {
            setFeedback({
              type: 'err',
              text: err instanceof Error ? err.message : 'Gagal menghapus jadwal PM.',
            });
          } finally {
            setDeleting(false);
          }
        }}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Jadwal Pemantapan Materi (PM)"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`}
      />
    </div>
  );
}
