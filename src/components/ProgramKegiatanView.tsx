import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Lock,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  PageId,
  ProgramActivityStatus,
  ProgramCadence,
  ProgramDivision,
  ProgramKegiatanItem,
  TeacherStaffItem,
  UserRole,
} from '../types/portal';
import { triggerFileDownload } from '../utils/formatters';
import { buildConfidentialCsv, getSafeExternalUrl } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import {
  ExternalLinkSecurityIndicator,
  PrintConfidentialityFooter,
} from './SecurityIndicators';

interface ProgramKegiatanViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  programs: ProgramKegiatanItem[];
  teachers: TeacherStaffItem[];
  role: UserRole;
  activeTeacherId?: string | null;
  activeTeacherName?: string | null;
  programEditorTeacherIds: string[];
  onAddProgram: (
    payload: Omit<ProgramKegiatanItem, 'id' | 'createdAt'>
  ) => Promise<void>;
  onUpdateProgram: (
    id: string,
    patch: Partial<ProgramKegiatanItem>
  ) => Promise<void>;
  onDeleteProgram: (id: string) => Promise<void>;
  onSaveEditorTeachers?: (teacherIds: string[]) => Promise<void>;
  onSwitchTeacherAccount?: () => void;
  onNavigate: (page: PageId) => void;
}

const PROGRAM_CADENCES: ProgramCadence[] = [
  'Program Harian',
  'Program Pekanan',
  'Program Bulanan',
  'Program Semester',
  'Program Tahunan',
];

const PROGRAM_DIVISIONS: ProgramDivision[] = ['Islam', 'Alam', 'Sains'];

const PROGRAM_STATUSES: ProgramActivityStatus[] = [
  'Aktif',
  'Terjadwal',
  'Evaluasi',
  'Selesai',
];

const LINKABLE_MENU_OPTIONS: { id: PageId; label: string }[] = [
  { id: 'tahsin-tahfiz', label: 'Data Tahfiz & Al-Qur’an' },
  { id: 'tabel-kegiatan', label: 'Jadwal Kegiatan' },
  { id: 'kaldik', label: 'Kalender Pendidikan' },
  { id: 'data-ujian', label: 'Data Ujian' },
  { id: 'data-ekskul', label: 'Data Ekskul' },
  { id: 'data-kompetisi', label: 'Data Kompetisi' },
  { id: 'prestasi-siswa', label: 'Data Prestasi' },
  { id: 'data-magang', label: 'Data Magang' },
  { id: 'galeri-pembelajaran', label: 'Galeri Pembelajaran' },
  { id: 'galeri', label: 'Galeri Kegiatan' },
  { id: 'fasilitas-sekolah', label: 'Fasilitas Sekolah' },
  { id: 'data-pm', label: 'Data PM' },
  { id: 'presentasi-kampus', label: 'Data Presentasi Kampus' },
  { id: 'bimbingan-konseling', label: 'Bimbingan Konseling' },
  { id: 'unduh-arsip', label: 'Unduh Arsip' },
];

function getMenuLabel(menuId?: PageId, customLabel?: string): string {
  if (customLabel?.trim()) return customLabel.trim();
  if (!menuId) return '';
  return LINKABLE_MENU_OPTIONS.find((m) => m.id === menuId)?.label || menuId;
}

function getDivisionAccentClass(divisi: ProgramDivision): string {
  switch (divisi) {
    case 'Islam':
      return 'border-l-2 border-l-emerald-600 pl-2 text-emerald-800 dark:text-emerald-300';
    case 'Alam':
      return 'border-l-2 border-l-teal-600 pl-2 text-teal-800 dark:text-teal-300';
    case 'Sains':
      return 'border-l-2 border-l-sky-600 pl-2 text-sky-800 dark:text-sky-300';
  }
}

function getDivisionBadgeClass(divisi: ProgramDivision): string {
  switch (divisi) {
    case 'Islam':
      return 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300';
    case 'Alam':
      return 'border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 text-teal-800 dark:text-teal-300';
    case 'Sains':
      return 'border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300';
  }
}

function getStatusClass(status: ProgramActivityStatus): string {
  switch (status) {
    case 'Aktif':
      return 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300';
    case 'Terjadwal':
      return 'border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300';
    case 'Evaluasi':
      return 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300';
    case 'Selesai':
      return 'border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA]';
  }
}

function getNextProgramCode(
  items: ProgramKegiatanItem[],
  cadence: ProgramCadence
): string {
  const prefixMap: Record<ProgramCadence, string> = {
    'Program Harian': 'HR',
    'Program Pekanan': 'PK',
    'Program Bulanan': 'BL',
    'Program Semester': 'SM',
    'Program Tahunan': 'TH',
  };
  const tag = prefixMap[cadence];
  let maxNum = 0;
  for (const it of items) {
    const m = it.kode.match(new RegExp(`PRG-${tag}-(\\d+)$`, 'i'));
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  return `PRG-${tag}-${String(maxNum + 1).padStart(2, '0')}`;
}

export function ProgramKegiatanView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  programs,
  teachers,
  role,
  activeTeacherId,
  activeTeacherName,
  programEditorTeacherIds,
  onAddProgram,
  onUpdateProgram,
  onDeleteProgram,
  onSaveEditorTeachers,
  onSwitchTeacherAccount,
  onNavigate,
}: ProgramKegiatanViewProps) {
  const isAdmin = role === 'admin';
  const isGuru = role === 'guru';
  const isAuthorizedGuru =
    isGuru &&
    Boolean(activeTeacherId) &&
    programEditorTeacherIds.includes(activeTeacherId!);
  const canEdit = isAdmin || isAuthorizedGuru;

  const [periodScope, setPeriodScope] = useState<'semua' | 'aktif'>('semua');
  const [cadenceFilter, setCadenceFilter] = useState<'Semua' | ProgramCadence>('Semua');
  const [divisionFilter, setDivisionFilter] = useState<'Semua' | ProgramDivision>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ProgramActivityStatus>('Semua');
  const [search, setSearch] = useState('');

  const [detailId, setDetailId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Add / Edit Form modal state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [kode, setKode] = useState('');
  const [tahunAjaran, setTahunAjaran] = useState(selectedPeriod.tahunAjaran);
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(selectedPeriod.semester);
  const [siklusProgram, setSiklusProgram] = useState<ProgramCadence>('Program Harian');
  const [divisi, setDivisi] = useState<ProgramDivision>('Islam');
  const [namaProgram, setNamaProgram] = useState('');
  const [waktuPelaksanaan, setWaktuPelaksanaan] = useState('');
  const [penanggungJawab, setPenanggungJawab] = useState('');
  const [sasaranPeserta, setSasaranPeserta] = useState('Seluruh Siswa Kelas X, XI, XII');
  const [penjelasanSingkat, setPenjelasanSingkat] = useState('');
  const [targetMenuId, setTargetMenuId] = useState<PageId | ''>('');
  const [targetMenuLabel, setTargetMenuLabel] = useState('');
  const [linkDokumen, setLinkDokumen] = useState('');
  const [labelDokumen, setLabelDokumen] = useState('');
  const [status, setStatus] = useState<ProgramActivityStatus>('Aktif');

  // Delete confirmation dialog state
  const [pendingDeleteItem, setPendingDeleteItem] =
    useState<ProgramKegiatanItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Admin Teacher Access Modal
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [draftEditorIds, setDraftEditorIds] = useState<string[]>(programEditorTeacherIds);
  const [savingAccess, setSavingAccess] = useState(false);

  const teacherNameSuggestions = useMemo(() => {
    return Array.from(new Set(teachers.map((t) => t.nama).filter(Boolean)));
  }, [teachers]);

  const scopedPrograms = useMemo(() => {
    if (periodScope === 'semua') return programs;
    return programs.filter(
      (p) =>
        p.tahunAjaran === selectedPeriod.tahunAjaran &&
        p.semester === selectedPeriod.semester
    );
  }, [programs, periodScope, selectedPeriod]);

  const counts = useMemo(() => {
    const byCadence: Record<ProgramCadence, number> = {
      'Program Harian': 0,
      'Program Pekanan': 0,
      'Program Bulanan': 0,
      'Program Semester': 0,
      'Program Tahunan': 0,
    };
    const byDivision: Record<ProgramDivision, number> = {
      Islam: 0,
      Alam: 0,
      Sains: 0,
    };
    let withLinksOrMenu = 0;
    for (const p of scopedPrograms) {
      if (p.siklusProgram in byCadence) {
        byCadence[p.siklusProgram] += 1;
      }
      if (p.divisi in byDivision) {
        byDivision[p.divisi] += 1;
      }
      if (p.targetMenuId || getSafeExternalUrl(p.linkDokumen)) {
        withLinksOrMenu += 1;
      }
    }
    return {
      total: scopedPrograms.length,
      byCadence,
      byDivision,
      withLinksOrMenu,
    };
  }, [scopedPrograms]);

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedPrograms
      .filter((p) => {
        if (cadenceFilter !== 'Semua' && p.siklusProgram !== cadenceFilter) return false;
        if (divisionFilter !== 'Semua' && p.divisi !== divisionFilter) return false;
        if (statusFilter !== 'Semua' && p.status !== statusFilter) return false;
        if (!q) return true;
        return (
          p.kode.toLowerCase().includes(q) ||
          p.namaProgram.toLowerCase().includes(q) ||
          p.penjelasanSingkat.toLowerCase().includes(q) ||
          p.penanggungJawab.toLowerCase().includes(q) ||
          p.sasaranPeserta.toLowerCase().includes(q) ||
          p.divisi.toLowerCase().includes(q) ||
          p.siklusProgram.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const idxA = PROGRAM_CADENCES.indexOf(a.siklusProgram);
        const idxB = PROGRAM_CADENCES.indexOf(b.siklusProgram);
        if (idxA !== idxB) return idxA - idxB;
        return a.divisi.localeCompare(b.divisi, 'id') || a.kode.localeCompare(b.kode, 'id');
      });
  }, [scopedPrograms, cadenceFilter, divisionFilter, statusFilter, search]);

  const detailItem = useMemo(
    () => (detailId ? programs.find((p) => p.id === detailId) || null : null),
    [programs, detailId]
  );

  function showTimedFeedback(type: 'ok' | 'err', text: string) {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  }

  function openCreateForm() {
    const initialCadence: ProgramCadence =
      cadenceFilter !== 'Semua' ? cadenceFilter : 'Program Harian';
    const initialDivisi: ProgramDivision =
      divisionFilter !== 'Semua' ? divisionFilter : 'Islam';
    setEditingId(null);
    setSiklusProgram(initialCadence);
    setDivisi(initialDivisi);
    setKode(getNextProgramCode(programs, initialCadence));
    setTahunAjaran(selectedPeriod.tahunAjaran);
    setSemester(selectedPeriod.semester);
    setNamaProgram('');
    setWaktuPelaksanaan('');
    setPenanggungJawab(
      activeTeacherName || teachers[0]?.nama || 'Koordinator Divisi'
    );
    setSasaranPeserta('Seluruh Siswa Kelas X, XI, XII');
    setPenjelasanSingkat('');
    setTargetMenuId('');
    setTargetMenuLabel('');
    setLinkDokumen('');
    setLabelDokumen('');
    setStatus('Aktif');
    setShowForm(true);
  }

  function openEditForm(item: ProgramKegiatanItem) {
    setEditingId(item.id);
    setKode(item.kode);
    setTahunAjaran(item.tahunAjaran || selectedPeriod.tahunAjaran);
    setSemester(item.semester || selectedPeriod.semester);
    setSiklusProgram(item.siklusProgram);
    setDivisi(item.divisi);
    setNamaProgram(item.namaProgram);
    setWaktuPelaksanaan(item.waktuPelaksanaan);
    setPenanggungJawab(item.penanggungJawab);
    setSasaranPeserta(item.sasaranPeserta);
    setPenjelasanSingkat(item.penjelasanSingkat);
    setTargetMenuId(item.targetMenuId || '');
    setTargetMenuLabel(item.targetMenuLabel || '');
    setLinkDokumen(item.linkDokumen || '');
    setLabelDokumen(item.labelDokumen || '');
    setStatus(item.status);
    setShowForm(true);
  }

  async function handleSubmitForm(e: FormEvent) {
    e.preventDefault();
    if (!canEdit || !namaProgram.trim()) return;
    setSubmitting(true);
    try {
      const payload: Omit<ProgramKegiatanItem, 'id' | 'createdAt'> = {
        kode: kode.trim() || getNextProgramCode(programs, siklusProgram),
        tahunAjaran: tahunAjaran.trim() || selectedPeriod.tahunAjaran,
        semester,
        siklusProgram,
        divisi,
        namaProgram: namaProgram.trim(),
        waktuPelaksanaan: waktuPelaksanaan.trim() || 'Terjadwal',
        penanggungJawab: penanggungJawab.trim() || 'Koordinator Divisi',
        sasaranPeserta: sasaranPeserta.trim() || 'Seluruh Siswa',
        penjelasanSingkat:
          penjelasanSingkat.trim() ||
          `Pelaksanaan ${siklusProgram} Divisi ${divisi}: ${namaProgram.trim()}.`,
        ...(targetMenuId
          ? {
              targetMenuId,
              targetMenuLabel:
                targetMenuLabel.trim() || getMenuLabel(targetMenuId),
            }
          : { targetMenuId: undefined, targetMenuLabel: undefined }),
        ...(linkDokumen.trim()
          ? {
              linkDokumen: linkDokumen.trim(),
              labelDokumen: labelDokumen.trim() || 'Dokumen Program Kegiatan',
            }
          : { linkDokumen: undefined, labelDokumen: undefined }),
        status,
      };
      if (editingId) {
        await onUpdateProgram(editingId, payload);
        showTimedFeedback('ok', 'Program kegiatan berhasil diperbarui.');
      } else {
        await onAddProgram(payload);
        showTimedFeedback('ok', 'Program kegiatan baru berhasil ditambahkan.');
      }
      setShowForm(false);
    } catch (err) {
      showTimedFeedback(
        'err',
        err instanceof Error ? err.message : 'Gagal menyimpan program kegiatan.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownloadCsv() {
    const headers = [
      'Kode',
      'Siklus Program',
      'Divisi',
      'Nama Program',
      'Waktu Pelaksanaan',
      'Penanggung Jawab',
      'Sasaran Peserta',
      'Tahun Ajaran',
      'Semester',
      'Status',
      'Penjelasan Singkat',
      'Tautan Menu Portal',
      'Tautan Dokumen',
    ];
    const rows = filteredPrograms.map((p) => [
      p.kode,
      p.siklusProgram,
      `Divisi ${p.divisi}`,
      p.namaProgram,
      p.waktuPelaksanaan,
      p.penanggungJawab,
      p.sasaranPeserta,
      p.tahunAjaran,
      p.semester,
      p.status,
      p.penjelasanSingkat,
      p.targetMenuId ? getMenuLabel(p.targetMenuId, p.targetMenuLabel) : '-',
      getSafeExternalUrl(p.linkDokumen) || '-',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Program Kegiatan (Harian – Tahunan)',
      periodLabel:
        periodScope === 'aktif'
          ? `TA ${selectedPeriod.tahunAjaran} · ${selectedPeriod.semester}`
          : 'Semua Periode Tersimpan',
      extraNote: `Filter Divisi: ${divisionFilter} · Filter Siklus: ${cadenceFilter}`,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      csv,
      `data-program-kegiatan-${stamp}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  async function handleCopyLink(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  }

  const authorizedTeacherNames = useMemo(() => {
    const set = new Set(programEditorTeacherIds);
    return teachers.filter((t) => set.has(t.id)).map((t) => t.nama);
  }, [teachers, programEditorTeacherIds]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
              Data Program Kegiatan
            </h1>
            <span className="border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2 py-0.5 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
              Khusus Guru &amp; Admin
            </span>
          </div>
          <p className="max-w-2xl text-sm text-[#6B675F] dark:text-[#A09C92]">
            Matriks program pembinaan {schoolName} untuk{' '}
            <strong className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              Program Harian, Pekanan, Bulanan, Semester, dan Tahunan
            </strong>{' '}
            di Divisi{' '}
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              Islam
            </span>
            ,{' '}
            <span className="font-medium text-teal-700 dark:text-teal-400">
              Alam
            </span>
            , dan{' '}
            <span className="font-medium text-sky-700 dark:text-sky-400">
              Sains
            </span>
            . Klik baris program untuk melihat penjelasan singkat, tautan file dokumen, atau
            menuju menu terkait.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden shrink-0">
          {isAdmin && onSaveEditorTeachers && (
            <button
              type="button"
              onClick={() => {
                setDraftEditorIds(programEditorTeacherIds);
                setAccessModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-teal-300 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/40 px-3 py-2 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/70 whitespace-nowrap shrink-0"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Kelola Akses Guru ({programEditorTeacherIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Program
            </button>
          )}
        </div>
      </div>

      {/* Role & Delegated Teacher Access Strip */}
      <div className="flex flex-col gap-2 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex items-start gap-2.5 text-xs">
          {canEdit ? (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          ) : (
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
          )}
          <div className="space-y-0.5">
            {isAdmin ? (
              <>
                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Mode Admin Sekolah · Hak Edit Penuh &amp; Pengaturan Delegasi Guru
                </p>
                <p className="text-[#6B675F] dark:text-[#A09C92]">
                  {authorizedTeacherNames.length > 0
                    ? `Guru berhak edit (${authorizedTeacherNames.length} akun): ${authorizedTeacherNames.join(', ')}.`
                    : 'Belum ada akun guru yang diberi izin edit. Hanya Admin yang dapat mengubah data program.'}
                </p>
              </>
            ) : isAuthorizedGuru ? (
              <>
                <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                  Akun Guru Aktif: {activeTeacherName || 'Guru Terpilih'} · Izin Edit Diaktifkan oleh Admin
                </p>
                <p className="text-[#6B675F] dark:text-[#A09C92]">
                  Akun Anda termasuk dalam daftar guru yang diberi wewenang untuk menambah,
                  menyunting, dan memperbarui Data Program Kegiatan.
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Akun Guru Aktif: {activeTeacherName || 'Guru'} · Mode Baca Saja
                </p>
                <p className="text-[#6B675F] dark:text-[#A09C92]">
                  Hak penyuntingan hanya dibuka untuk Admin dan akun guru tertentu yang ditunjuk
                  Admin. Anda tetap dapat melihat seluruh program, membuka dokumen, dan menuju menu
                  terkait.
                </p>
              </>
            )}
          </div>
        </div>

        {isGuru && onSwitchTeacherAccount && (
          <button
            type="button"
            onClick={onSwitchTeacherAccount}
            className="inline-flex items-center gap-1.5 self-start rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420] sm:self-center whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5" />
            Ganti Akun Guru
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Single-elevation Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] overflow-hidden rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
            Total Program
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Divisi Islam
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {counts.byDivision.Islam}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
            Divisi Alam
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {counts.byDivision.Alam}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
            Divisi Sains
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {counts.byDivision.Sains}
          </p>
        </div>
        <div className="col-span-2 p-3.5 sm:col-span-1">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
            Terhubung Menu/File
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {counts.withLinksOrMenu}
          </p>
        </div>
      </div>

      {/* Filter Bar: Cadences + Division + Status + Period Scope + Search */}
      <div className="space-y-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        {/* Row 1: Program Cadence Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Siklus Program:
          </span>
          <button
            type="button"
            onClick={() => setCadenceFilter('Semua')}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              cadenceFilter === 'Semua'
                ? 'border-[#1C1B18] dark:border-[#F3F2EE] bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
            }`}
          >
            Semua <span className="ml-1 font-mono tabular-nums">{counts.total}</span>
          </button>
          {PROGRAM_CADENCES.map((cadence) => {
            const active = cadenceFilter === cadence;
            return (
              <button
                key={cadence}
                type="button"
                onClick={() => setCadenceFilter(cadence)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#1C1B18] dark:border-[#F3F2EE] bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                }`}
              >
                {cadence.replace('Program ', '')}{' '}
                <span className="ml-1 font-mono tabular-nums">
                  {counts.byCadence[cadence]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Division + Search + Status + Period Scope */}
        <div className="flex flex-col gap-2.5 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
              Divisi:
            </span>
            <button
              type="button"
              onClick={() => setDivisionFilter('Semua')}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                divisionFilter === 'Semua'
                  ? 'border-[#1C1B18] dark:border-[#F3F2EE] bg-[#EAE7DF] dark:bg-[#2C2B27] text-[#1C1B18] dark:text-[#F3F2EE]'
                  : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
              }`}
            >
              Semua Divisi
            </button>
            {PROGRAM_DIVISIONS.map((div) => {
              const active = divisionFilter === div;
              return (
                <button
                  key={div}
                  type="button"
                  onClick={() => setDivisionFilter(div)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? getDivisionBadgeClass(div)
                      : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                  }`}
                >
                  Divisi {div}{' '}
                  <span className="ml-1 font-mono tabular-nums">
                    {counts.byDivision[div]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Status Program"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'Semua' | ProgramActivityStatus)
              }
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="Semua">Semua Status</option>
              {PROGRAM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              aria-label="Cakupan Periode"
              value={periodScope}
              onChange={(e) => setPeriodScope(e.target.value as 'semua' | 'aktif')}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="semua">Semua Tahun Ajaran</option>
              <option value="aktif">
                Periode Aktif ({selectedPeriod.tahunAjaran} · {selectedPeriod.semester})
              </option>
            </select>
            <div className="relative min-w-[200px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9E9A90]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari program, penanggung jawab..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-1.5 pl-8 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Data Table */}
      <div className="overflow-hidden rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
        {filteredPrograms.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2.5">
            <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tidak ada program kegiatan yang sesuai filter
            </p>
            <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
              Ubah pilihan siklus program, divisi, atau kata kunci pencarian untuk melihat
              program lainnya.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCadenceFilter('Semua');
                  setDivisionFilter('Semua');
                  setStatusFilter('Semua');
                  setPeriodScope('semua');
                  setSearch('');
                }}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
              >
                Reset Filter
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center gap-1 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-xs font-medium text-white dark:text-[#181715]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Program
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                  <th className="w-[140px] px-3.5 py-2.5">Kode &amp; Siklus</th>
                  <th className="w-[108px] px-3.5 py-2.5">Divisi</th>
                  <th className="px-3.5 py-2.5">Nama Program &amp; Penjelasan</th>
                  <th className="w-[180px] px-3.5 py-2.5">Waktu &amp; Sasaran</th>
                  <th className="w-[165px] px-3.5 py-2.5">Penanggung Jawab</th>
                  <th className="w-[215px] px-3.5 py-2.5 text-right print:hidden">
                    Tautan / Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {filteredPrograms.map((item) => {
                  const safeDocUrl = getSafeExternalUrl(item.linkDokumen);
                  const menuLabel = getMenuLabel(item.targetMenuId, item.targetMenuLabel);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setDetailId(item.id)}
                      className="cursor-pointer transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                    >
                      <td className="px-3.5 py-3 align-top">
                        <p className="font-mono text-[11px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                          {item.kode}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                          {item.siklusProgram}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium ${getStatusClass(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <div className={`text-xs font-semibold ${getDivisionAccentClass(item.divisi)}`}>
                          Divisi {item.divisi}
                        </div>
                        <p className="mt-1 font-mono text-[10px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                          {item.tahunAjaran} · {item.semester}
                        </p>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:underline">
                          {item.namaProgram}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#6B675F] dark:text-[#A09C92]">
                          {item.penjelasanSingkat}
                        </p>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {item.waktuPelaksanaan}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                          {item.sasaranPeserta}
                        </p>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <p className="font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                          {item.penanggungJawab}
                        </p>
                      </td>

                      <td
                        className="px-3.5 py-3 align-top text-right print:hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-col items-end gap-1.5">
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            {item.targetMenuId && (
                              <button
                                type="button"
                                onClick={() => onNavigate(item.targetMenuId!)}
                                title={`Menuju menu: ${menuLabel}`}
                                className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#EAE7DF] dark:hover:bg-[#2C2B27] whitespace-nowrap"
                              >
                                <ArrowUpRight className="h-3 w-3" />
                                Menu
                              </button>
                            )}
                            {safeDocUrl && (
                              <a
                                href={safeDocUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={item.labelDokumen || 'Buka dokumen program'}
                                className="inline-flex items-center gap-1 rounded border border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/40 px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/70 whitespace-nowrap"
                              >
                                <FolderOpen className="h-3 w-3" />
                                Dokumen
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailId(item.id)}
                              title="Lihat detail penjelasan, menu & dokumen"
                              className="inline-flex items-center gap-1 rounded border border-[#E7E5E0] dark:border-[#2C2B27] px-2 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                            >
                              <Eye className="h-3 w-3" />
                              Detail
                            </button>
                          </div>

                          {canEdit && (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditForm(item)}
                                title="Edit program"
                                aria-label={`Edit ${item.namaProgram}`}
                                className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteItem(item)}
                                title="Hapus program"
                                aria-label={`Hapus ${item.namaProgram}`}
                                className="rounded border border-rose-200 dark:border-rose-900/60 p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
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

      <PrintConfidentialityFooter />

      {/* Program Detail Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            className="fixed inset-0 bg-black/40 dark:bg-black/65"
            onClick={() => setDetailId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                    {detailItem.kode}
                  </span>
                  <span className="text-[#9E9A90]">·</span>
                  <span className="font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    {detailItem.siklusProgram}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getDivisionBadgeClass(
                      detailItem.divisi
                    )}`}
                  >
                    Divisi {detailItem.divisi}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${getStatusClass(
                      detailItem.status
                    )}`}
                  >
                    {detailItem.status}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailItem.namaProgram}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-md p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup detail"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Metadata Grid */}
            <div className="grid gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Waktu Pelaksanaan
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#6B675F]" />
                  {detailItem.waktuPelaksanaan}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Penanggung Jawab
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailItem.penanggungJawab}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Sasaran Peserta
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  {detailItem.sasaranPeserta}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Periode Akademik
                </p>
                <p className="mt-0.5 font-mono text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                  TA {detailItem.tahunAjaran} · Semester {detailItem.semester}
                </p>
              </div>
            </div>

            {/* Penjelasan Singkat */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Penjelasan Singkat Program
              </p>
              <p className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                {detailItem.penjelasanSingkat}
              </p>
            </div>

            {/* Navigation to Linked Menu */}
            {detailItem.targetMenuId && (
              <div className="flex flex-col gap-2 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                    Integrasi Menu Portal Terkait
                  </p>
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {getMenuLabel(detailItem.targetMenuId, detailItem.targetMenuLabel)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailItem.targetMenuId!;
                    setDetailId(null);
                    onNavigate(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
                >
                  Menuju Menu Terkait
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Document Link Card */}
            {detailItem.linkDokumen && (
              <div className="space-y-2 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      <FileText className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                      {detailItem.labelDokumen || 'Tautan File Dokumen Program'}
                    </p>
                    <p className="mt-1 break-all font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      {detailItem.linkDokumen}
                    </p>
                  </div>
                  {getSafeExternalUrl(detailItem.linkDokumen) && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyLink(
                            detailItem.id,
                            getSafeExternalUrl(detailItem.linkDokumen)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-2.5 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                      >
                        {copiedId === detailItem.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Disalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Salin
                          </>
                        )}
                      </button>
                      <a
                        href={getSafeExternalUrl(detailItem.linkDokumen)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/40 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/70"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Buka File
                      </a>
                    </div>
                  )}
                </div>
                <ExternalLinkSecurityIndicator url={detailItem.linkDokumen} />
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailItem;
                      setDetailId(null);
                      openEditForm(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Program Ini
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-1.5 text-xs font-medium text-white dark:text-[#181715]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Program Modal */}
      {showForm && canEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            className="fixed inset-0 bg-black/40 dark:bg-black/65"
            onClick={() => !submitting && setShowForm(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSubmitForm}
            className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <h2 className="text-base font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId ? 'Sunting Program Kegiatan' : 'Tambah Data Program Kegiatan'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded p-1 text-[#6B675F] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Siklus Program *
                </label>
                <select
                  value={siklusProgram}
                  onChange={(e) => {
                    const nextCad = e.target.value as ProgramCadence;
                    setSiklusProgram(nextCad);
                    if (!editingId) {
                      setKode(getNextProgramCode(programs, nextCad));
                    }
                  }}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {PROGRAM_CADENCES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Kategori Divisi *
                </label>
                <select
                  value={divisi}
                  onChange={(e) => setDivisi(e.target.value as ProgramDivision)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {PROGRAM_DIVISIONS.map((d) => (
                    <option key={d} value={d}>
                      Divisi {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Kode Program
                </label>
                <input
                  type="text"
                  value={kode}
                  onChange={(e) => setKode(e.target.value)}
                  placeholder="PRG-HR-01"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Nama Program Kegiatan *
              </label>
              <input
                type="text"
                required
                value={namaProgram}
                onChange={(e) => setNamaProgram(e.target.value)}
                placeholder="Contoh: Halaqah Tarbiyah & Kajian Jumat"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Waktu / Jadwal Pelaksanaan
                </label>
                <input
                  type="text"
                  value={waktuPelaksanaan}
                  onChange={(e) => setWaktuPelaksanaan(e.target.value)}
                  placeholder="Contoh: Setiap Jumat · 11:15 – 12:45 WIB"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Penanggung Jawab
                </label>
                <input
                  type="text"
                  list="program-teacher-list"
                  value={penanggungJawab}
                  onChange={(e) => setPenanggungJawab(e.target.value)}
                  placeholder="Nama pembina / koordinator"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
                <datalist id="program-teacher-list">
                  {teacherNameSuggestions.map((nama) => (
                    <option key={nama} value={nama} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Sasaran Peserta
                </label>
                <input
                  type="text"
                  value={sasaranPeserta}
                  onChange={(e) => setSasaranPeserta(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Tahun Ajaran
                </label>
                <input
                  type="text"
                  value={tahunAjaran}
                  onChange={(e) => setTahunAjaran(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProgramActivityStatus)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {PROGRAM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Penjelasan Singkat Program
              </label>
              <textarea
                rows={3}
                value={penjelasanSingkat}
                onChange={(e) => setPenjelasanSingkat(e.target.value)}
                placeholder="Ringkasan tujuan, alur pelaksanaan, dan luaran program..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="grid gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Tautan Menuju Menu Portal Lain (Opsional)
                </label>
                <select
                  value={targetMenuId}
                  onChange={(e) => {
                    const nextId = e.target.value as PageId | '';
                    setTargetMenuId(nextId);
                    if (nextId) {
                      setTargetMenuLabel(getMenuLabel(nextId));
                    } else {
                      setTargetMenuLabel('');
                    }
                  }}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="">-- Tidak dihubungkan ke menu --</option>
                  {LINKABLE_MENU_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Label Tombol Menu (Opsional)
                </label>
                <input
                  type="text"
                  value={targetMenuLabel}
                  onChange={(e) => setTargetMenuLabel(e.target.value)}
                  placeholder="Contoh: Buka Data Tahfiz"
                  disabled={!targetMenuId}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE] disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Judul / Label File Dokumen
                </label>
                <input
                  type="text"
                  value={labelDokumen}
                  onChange={(e) => setLabelDokumen(e.target.value)}
                  placeholder="Contoh: Juknis & Proposal Kegiatan"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Link File Dokumen (Google Drive / URL HTTPS)
                </label>
                <input
                  type="url"
                  value={linkDokumen}
                  onChange={(e) => setLinkDokumen(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
              {linkDokumen.trim() && (
                <div className="sm:col-span-2">
                  <ExternalLinkSecurityIndicator url={linkDokumen} />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowForm(false)}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] disabled:opacity-50"
              >
                {submitting
                  ? 'Menyimpan...'
                  : editingId
                    ? 'Simpan Perubahan'
                    : 'Tambah Program'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Teacher Access Manager Modal */}
      {accessModalOpen && isAdmin && onSaveEditorTeachers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            className="fixed inset-0 bg-black/40 dark:bg-black/65"
            onClick={() => !savingAccess && setAccessModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Delegasi Akses Edit Program Kegiatan (Khusus Guru Pilihan)
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Centang akun guru yang diizinkan menambah, menyunting, atau menghapus Data
                  Program Kegiatan. Guru lain tetap hanya dapat melihat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccessModalOpen(false)}
                className="rounded p-1 text-[#6B675F] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup modal akses guru"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {teachers.map((t) => {
                const checked = draftEditorIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                      checked
                        ? 'border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/35'
                        : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setDraftEditorIds((prev) => Array.from(new Set([...prev, t.id])));
                          } else {
                            setDraftEditorIds((prev) => prev.filter((id) => id !== t.id));
                          }
                        }}
                        className="h-4 w-4 accent-teal-700"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {t.nama}
                        </p>
                        <p className="truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                          {t.jabatan} · {t.bidang}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-medium ${
                        checked
                          ? 'text-teal-700 dark:text-teal-300'
                          : 'text-[#6B675F] dark:text-[#A09C92]'
                      }`}
                    >
                      {checked ? 'Dapat Edit' : 'Lihat Saja'}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                {draftEditorIds.length} dari {teachers.length} akun guru diizinkan
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingAccess}
                  onClick={() => setAccessModalOpen(false)}
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingAccess}
                  onClick={async () => {
                    setSavingAccess(true);
                    try {
                      await onSaveEditorTeachers(draftEditorIds);
                      setAccessModalOpen(false);
                      showTimedFeedback(
                        'ok',
                        `Hak edit Guru diperbarui (${draftEditorIds.length} guru dipilih).`
                      );
                    } catch (err) {
                      showTimedFeedback(
                        'err',
                        err instanceof Error
                          ? err.message
                          : 'Gagal menyimpan hak akses guru.'
                      );
                    } finally {
                      setSavingAccess(false);
                    }
                  }}
                  className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-1.5 text-xs font-medium text-white dark:text-[#181715] disabled:opacity-50"
                >
                  {savingAccess ? 'Menyimpan...' : 'Simpan Hak Akses'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingDeleteItem)}
        title="Hapus Data Program Kegiatan?"
        description={
          pendingDeleteItem
            ? `Program "${pendingDeleteItem.namaProgram}" (${pendingDeleteItem.siklusProgram} · Divisi ${pendingDeleteItem.divisi}) akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus Program"
        tone="danger"
        busy={deletingBusy}
        onCancel={() => {
          if (!deletingBusy) setPendingDeleteItem(null);
        }}
        onConfirm={async () => {
          if (!pendingDeleteItem) return;
          setDeletingBusy(true);
          try {
            await onDeleteProgram(pendingDeleteItem.id);
            setPendingDeleteItem(null);
            showTimedFeedback('ok', 'Program kegiatan berhasil dihapus.');
          } catch (err) {
            showTimedFeedback(
              'err',
              err instanceof Error ? err.message : 'Gagal menghapus program kegiatan.'
            );
          } finally {
            setDeletingBusy(false);
          }
        }}
      />
    </div>
  );
}
