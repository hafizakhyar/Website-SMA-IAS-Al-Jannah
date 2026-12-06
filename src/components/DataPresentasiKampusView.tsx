import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ContactRound,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  University,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  CampusInfoItem,
  CampusPresentationItem,
  CampusPresentationStatus,
  CampusType,
  PageId,
  StudentItem,
  TeacherStaffItem,
} from '../types/portal';
import { formatTanggal, triggerFileDownload } from '../utils/formatters';
import {
  analyzeExternalLink,
  buildConfidentialCsv,
  getSafeExternalUrl,
} from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import {
  ExternalLinkSecurityIndicator,
  PrintConfidentialityFooter,
} from './SecurityIndicators';

interface DataPresentasiKampusViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  presentations: CampusPresentationItem[];
  students: StudentItem[];
  campuses: CampusInfoItem[];
  teachers: TeacherStaffItem[];
  canManage: boolean;
  onAddPresentation: (
    payload: Omit<CampusPresentationItem, 'id' | 'createdAt'>
  ) => Promise<void>;
  onUpdatePresentation: (
    id: string,
    patch: Partial<CampusPresentationItem>
  ) => Promise<void>;
  onDeletePresentation: (id: string) => Promise<void>;
  onOpenStudentProfile?: (studentIdOrName: string) => void;
  onNavigate?: (page: PageId) => void;
}

const DEFAULT_GRADE11_CLASSES = ['11 IPA 1', '11 IPA 2', '11 IPS'];

const CAMPUS_CATEGORIES: CampusType[] = [
  'PTN',
  'PTS',
  'PTKIN / UIN',
  'Kedinasan',
  'Luar Negeri',
];

const PRESENTATION_STATUSES: CampusPresentationStatus[] = [
  'Terjadwal',
  'Materi Siap',
  'Sudah Presentasi',
  'Perlu Revisi',
];

const JALUR_SUGGESTIONS = [
  'SNBP',
  'SNBT',
  'Mandiri PTN',
  'IUP / Internasional',
  'SPAN-PTKIN / UM-PTKIN',
  'SPMB Kedinasan',
  'Beasiswa Prestasi PTS',
  'Beasiswa Luar Negeri / BIM',
];

function getNextPresentationCode(items: CampusPresentationItem[]): string {
  let maxNum = 2600;
  for (const item of items) {
    const match = item.kode.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PRK-${maxNum + 1}`;
}

function getCategoryAccent(kategori: CampusType): string {
  switch (kategori) {
    case 'PTN':
      return 'text-teal-800 dark:text-teal-300';
    case 'PTS':
      return 'text-amber-800 dark:text-amber-300';
    case 'Luar Negeri':
      return 'text-indigo-800 dark:text-indigo-300';
    case 'PTKIN / UIN':
      return 'text-emerald-800 dark:text-emerald-300';
    case 'Kedinasan':
      return 'text-sky-800 dark:text-sky-300';
  }
}

function getStatusSelectClass(status: CampusPresentationStatus): string {
  switch (status) {
    case 'Sudah Presentasi':
      return 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300';
    case 'Materi Siap':
      return 'border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 text-teal-800 dark:text-teal-300';
    case 'Terjadwal':
      return 'border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300';
    case 'Perlu Revisi':
      return 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300';
  }
}

export function DataPresentasiKampusView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  presentations,
  students,
  campuses,
  teachers,
  canManage,
  onAddPresentation,
  onUpdatePresentation,
  onDeletePresentation,
  onOpenStudentProfile,
  onNavigate,
}: DataPresentasiKampusViewProps) {
  const [periodScope, setPeriodScope] = useState<'aktif' | 'semua'>('aktif');
  const [search, setSearch] = useState('');
  const [kelasFilter, setKelasFilter] = useState<string>('Semua');
  const [kategoriFilter, setKategoriFilter] = useState<'Semua' | CampusType>('Semua');
  const [statusFilter, setStatusFilter] = useState<
    'Semua' | CampusPresentationStatus
  >('Semua');

  const [detailId, setDetailId] = useState<string | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] =
    useState<CampusPresentationItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Form states
  const [kode, setKode] = useState('');
  const [tahunAjaran, setTahunAjaran] = useState(selectedPeriod.tahunAjaran);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [namaSiswa, setNamaSiswa] = useState('');
  const [kelas, setKelas] = useState('11 IPA 1');
  const [jenisKelamin, setJenisKelamin] = useState<'Laki-laki' | 'Perempuan'>(
    'Laki-laki'
  );
  const [selectedCampusId, setSelectedCampusId] = useState('');
  const [kampusTujuan, setKampusTujuan] = useState('');
  const [singkatanKampus, setSingkatanKampus] = useState('');
  const [kategoriKampus, setKategoriKampus] = useState<CampusType>('PTN');
  const [programStudiTujuan, setProgramStudiTujuan] = useState('');
  const [jalurTarget, setJalurTarget] = useState('SNBP');
  const [tanggalPresentasi, setTanggalPresentasi] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [waktuPresentasi, setWaktuPresentasi] = useState('08:00 - 08:25 WIB');
  const [ruangAtauTempat, setRuangAtauTempat] = useState('Aula Utama SMA Al-Jannah');
  const [guruPembimbing, setGuruPembimbing] = useState('Ibu Dewi Sartika, M.Pd.');
  const [judulMateri, setJudulMateri] = useState('');
  const [linkGoogleDrive, setLinkGoogleDrive] = useState('');
  const [statusPresentasi, setStatusPresentasi] =
    useState<CampusPresentationStatus>('Terjadwal');
  const [catatanPembimbing, setCatatanPembimbing] = useState('');

  const grade11Students = useMemo(
    () =>
      students
        .filter((s) => s.status === 'Aktif' && /^11\b/i.test(s.kelas.trim()))
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [students]
  );

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(
        presentations
          .map((p) => p.kelas)
          .filter((c) => c && !DEFAULT_GRADE11_CLASSES.includes(c))
      )
    ).sort((a, b) => a.localeCompare(b, 'id'));
    return ['Semua', ...DEFAULT_GRADE11_CLASSES, ...extras];
  }, [presentations]);

  const sortedCampuses = useMemo(
    () =>
      [...campuses].sort((a, b) =>
        a.namaKampus.localeCompare(b.namaKampus, 'id')
      ),
    [campuses]
  );

  const advisorSuggestions = useMemo(() => {
    const fromTeachers = teachers.map((t) => t.nama);
    const defaults = [
      'Ibu Dewi Sartika, M.Pd.',
      'Ibu Siti Rahmawati, M.Pd.',
      'Bapak Hendra Wijaya, S.Si.',
      'Bapak Rizky Maulana, S.Kom.',
      'Ustadz Ahmad Fauzi, M.Ag.',
    ];
    return Array.from(new Set([...fromTeachers, ...defaults]));
  }, [teachers]);

  const scopedPresentations = useMemo(() => {
    if (periodScope === 'semua') return presentations;
    return presentations.filter(
      (item) => !item.tahunAjaran || item.tahunAjaran === selectedPeriod.tahunAjaran
    );
  }, [presentations, periodScope, selectedPeriod.tahunAjaran]);

  const summary = useMemo(() => {
    let sudah = 0;
    let siap = 0;
    let terjadwal = 0;
    let revisi = 0;
    let hasDrive = 0;
    const uniqueCampuses = new Set<string>();
    for (const item of scopedPresentations) {
      if (item.statusPresentasi === 'Sudah Presentasi') sudah += 1;
      else if (item.statusPresentasi === 'Materi Siap') siap += 1;
      else if (item.statusPresentasi === 'Terjadwal') terjadwal += 1;
      else if (item.statusPresentasi === 'Perlu Revisi') revisi += 1;
      if (getSafeExternalUrl(item.linkGoogleDrive)) hasDrive += 1;
      if (item.kampusTujuan.trim()) {
        uniqueCampuses.add(item.kampusTujuan.trim().toLowerCase());
      }
    }
    return {
      total: scopedPresentations.length,
      sudah,
      siap,
      terjadwal,
      revisi,
      hasDrive,
      uniqueCampuses: uniqueCampuses.size,
    };
  }, [scopedPresentations]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...scopedPresentations]
      .sort((a, b) => {
        const dateCmp = (a.tanggalPresentasi || '').localeCompare(
          b.tanggalPresentasi || ''
        );
        if (dateCmp !== 0) return dateCmp;
        return a.kelas.localeCompare(b.kelas, 'id');
      })
      .filter((item) => {
        if (kelasFilter !== 'Semua' && item.kelas !== kelasFilter) return false;
        if (kategoriFilter !== 'Semua' && item.kategoriKampus !== kategoriFilter)
          return false;
        if (statusFilter !== 'Semua' && item.statusPresentasi !== statusFilter)
          return false;
        if (!q) return true;
        return (
          item.namaSiswa.toLowerCase().includes(q) ||
          item.kelas.toLowerCase().includes(q) ||
          item.kampusTujuan.toLowerCase().includes(q) ||
          (item.singkatanKampus || '').toLowerCase().includes(q) ||
          item.programStudiTujuan.toLowerCase().includes(q) ||
          item.jalurTarget.toLowerCase().includes(q) ||
          item.guruPembimbing.toLowerCase().includes(q) ||
          (item.judulMateri || '').toLowerCase().includes(q)
        );
      });
  }, [scopedPresentations, search, kelasFilter, kategoriFilter, statusFilter]);

  const detailItem = useMemo(
    () => (detailId ? presentations.find((p) => p.id === detailId) || null : null),
    [detailId, presentations]
  );

  const hasActiveFilters =
    Boolean(search.trim()) ||
    kelasFilter !== 'Semua' ||
    kategoriFilter !== 'Semua' ||
    statusFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setKelasFilter('Semua');
    setKategoriFilter('Semua');
    setStatusFilter('Semua');
  }

  function showNotice(type: 'ok' | 'err', text: string) {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }

  function resolveLinkedStudent(item: CampusPresentationItem): StudentItem | undefined {
    const norm = item.namaSiswa.trim().toLowerCase();
    return students.find(
      (s) =>
        (item.studentId && s.id === item.studentId) ||
        s.nama.trim().toLowerCase() === norm
    );
  }

  function resetFormForNew() {
    setEditingId(null);
    setKode(getNextPresentationCode(presentations));
    setTahunAjaran(selectedPeriod.tahunAjaran);
    setSelectedStudentId('');
    setNamaSiswa('');
    setKelas('11 IPA 1');
    setJenisKelamin('Laki-laki');
    setSelectedCampusId('');
    setKampusTujuan('');
    setSingkatanKampus('');
    setKategoriKampus('PTN');
    setProgramStudiTujuan('');
    setJalurTarget('SNBP');
    setTanggalPresentasi(new Date().toISOString().slice(0, 10));
    setWaktuPresentasi('08:00 - 08:25 WIB');
    setRuangAtauTempat('Aula Utama SMA Al-Jannah');
    setGuruPembimbing('Ibu Dewi Sartika, M.Pd.');
    setJudulMateri('');
    setLinkGoogleDrive('');
    setStatusPresentasi('Terjadwal');
    setCatatanPembimbing('');
    setDetailId(null);
    setShowForm(true);
  }

  function startEditItem(item: CampusPresentationItem) {
    setEditingId(item.id);
    setKode(item.kode);
    setTahunAjaran(item.tahunAjaran || selectedPeriod.tahunAjaran);
    setSelectedStudentId(item.studentId || '');
    setNamaSiswa(item.namaSiswa);
    setKelas(item.kelas);
    setJenisKelamin(item.jenisKelamin);
    setSelectedCampusId(item.kampusId || '');
    setKampusTujuan(item.kampusTujuan);
    setSingkatanKampus(item.singkatanKampus || '');
    setKategoriKampus(item.kategoriKampus);
    setProgramStudiTujuan(item.programStudiTujuan);
    setJalurTarget(item.jalurTarget);
    setTanggalPresentasi(item.tanggalPresentasi);
    setWaktuPresentasi(item.waktuPresentasi);
    setRuangAtauTempat(item.ruangAtauTempat);
    setGuruPembimbing(item.guruPembimbing);
    setJudulMateri(item.judulMateri || '');
    setLinkGoogleDrive(item.linkGoogleDrive || '');
    setStatusPresentasi(item.statusPresentasi);
    setCatatanPembimbing(item.catatanPembimbing || '');
    setDetailId(null);
    setShowForm(true);
  }

  function handlePickStudent(studentId: string) {
    setSelectedStudentId(studentId);
    const chosen = students.find((s) => s.id === studentId);
    if (!chosen) return;
    setNamaSiswa(chosen.nama);
    setKelas(chosen.kelas);
    setJenisKelamin(chosen.jenisKelamin);
  }

  function handlePickCampus(campusId: string) {
    setSelectedCampusId(campusId);
    const chosen = campuses.find((c) => c.id === campusId);
    if (!chosen) return;
    setKampusTujuan(chosen.namaKampus);
    setSingkatanKampus(chosen.singkatan || '');
    setKategoriKampus(chosen.jenis);
    if (chosen.jalurMasuk && !editingId) {
      const firstPath = chosen.jalurMasuk.split(/[,·]/)[0]?.trim();
      if (firstPath) setJalurTarget(firstPath);
    }
  }

  async function handleCopyDriveLink(id: string, link: string) {
    const safe = getSafeExternalUrl(link);
    if (!safe) return;
    try {
      await navigator.clipboard.writeText(safe);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canManage || submitting) return;
    if (!namaSiswa.trim() || !kelas.trim() || !kampusTujuan.trim()) {
      showNotice('err', 'Nama siswa, kelas, dan kampus tujuan wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Omit<CampusPresentationItem, 'id' | 'createdAt'> = {
        kode: kode.trim() || getNextPresentationCode(presentations),
        tahunAjaran: tahunAjaran.trim() || selectedPeriod.tahunAjaran,
        ...(selectedStudentId ? { studentId: selectedStudentId } : {}),
        namaSiswa: namaSiswa.trim(),
        kelas: kelas.trim(),
        jenisKelamin,
        ...(selectedCampusId ? { kampusId: selectedCampusId } : {}),
        kampusTujuan: kampusTujuan.trim(),
        ...(singkatanKampus.trim()
          ? { singkatanKampus: singkatanKampus.trim() }
          : {}),
        kategoriKampus,
        programStudiTujuan: programStudiTujuan.trim() || '-',
        jalurTarget: jalurTarget.trim() || 'SNBP / SNBT',
        tanggalPresentasi:
          tanggalPresentasi || new Date().toISOString().slice(0, 10),
        waktuPresentasi: waktuPresentasi.trim() || '08:00 - 08:25 WIB',
        ruangAtauTempat:
          ruangAtauTempat.trim() || 'Aula Utama SMA Al-Jannah',
        guruPembimbing:
          guruPembimbing.trim() || 'Ibu Dewi Sartika, M.Pd.',
        ...(judulMateri.trim() ? { judulMateri: judulMateri.trim() } : {}),
        linkGoogleDrive: getSafeExternalUrl(linkGoogleDrive) || '',
        statusPresentasi,
        catatanPembimbing: catatanPembimbing.trim(),
      };

      if (editingId) {
        await onUpdatePresentation(editingId, payload);
        showNotice(
          'ok',
          `Data presentasi kampus ${payload.namaSiswa} berhasil diperbarui.`
        );
      } else {
        await onAddPresentation(payload);
        showNotice(
          'ok',
          `Jadwal presentasi kampus ${payload.namaSiswa} (${payload.kampusTujuan}) berhasil ditambahkan.`
        );
      }
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data presentasi kampus.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickStatusChange(
    item: CampusPresentationItem,
    nextStatus: CampusPresentationStatus
  ) {
    if (!canManage || updatingId || item.statusPresentasi === nextStatus) return;
    setUpdatingId(item.id);
    try {
      await onUpdatePresentation(item.id, { statusPresentasi: nextStatus });
      showNotice(
        'ok',
        `Status presentasi ${item.namaSiswa} diubah menjadi ${nextStatus}.`
      );
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status presentasi.'
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteConfirmed() {
    if (!canManage || !pendingDeleteItem) return;
    setDeletingBusy(true);
    try {
      await onDeletePresentation(pendingDeleteItem.id);
      if (detailId === pendingDeleteItem.id) setDetailId(null);
      showNotice(
        'ok',
        `Data presentasi kampus ${pendingDeleteItem.namaSiswa} berhasil dihapus.`
      );
      setPendingDeleteItem(null);
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error
          ? err.message
          : 'Gagal menghapus data presentasi kampus.'
      );
    } finally {
      setDeletingBusy(false);
    }
  }

  function handleExportCsv() {
    if (!canManage) return;
    const headers = [
      'Kode',
      'Tahun Ajaran',
      'Nama Siswa',
      'Kelas',
      'Jenis Kelamin',
      'Kampus Tujuan',
      'Singkatan',
      'Kategori Kampus',
      'Program Studi Tujuan',
      'Jalur Target',
      'Tanggal Presentasi',
      'Waktu',
      'Ruang / Tempat',
      'Guru Pembimbing',
      'Judul Materi',
      'Link Google Drive',
      'Status Presentasi',
      'Catatan Pembimbing',
    ];
    const rows = filteredItems.map((item) => [
      item.kode,
      item.tahunAjaran || selectedPeriod.tahunAjaran,
      item.namaSiswa,
      item.kelas,
      item.jenisKelamin,
      item.kampusTujuan,
      item.singkatanKampus || '',
      item.kategoriKampus,
      item.programStudiTujuan,
      item.jalurTarget,
      item.tanggalPresentasi,
      item.waktuPresentasi,
      item.ruangAtauTempat,
      item.guruPembimbing,
      item.judulMateri || '',
      getSafeExternalUrl(item.linkGoogleDrive) || '',
      item.statusPresentasi,
      item.catatanPembimbing || '',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Presentasi Kampus (Kelas 11)',
      periodLabel:
        periodScope === 'aktif'
          ? `TA ${selectedPeriod.tahunAjaran}`
          : 'Semua Tahun Ajaran',
    });
    triggerFileDownload(
      csv,
      `data-presentasi-kampus-kelas11-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] pb-3 print:block">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740]">
          {schoolName}
        </p>
        <div className="mt-1 flex items-end justify-between gap-4">
          <h1 className="font-serif text-xl font-bold text-[#1C1B18]">
            DATA PRESENTASI KAMPUS SISWA KELAS 11
          </h1>
          <p className="font-mono text-xs text-[#4A4740] tabular-nums">
            TA {selectedPeriod.tahunAjaran} · {filteredItems.length} siswa ditampilkan
          </p>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            Kurikulum &amp; Karier · {schoolName}
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Presentasi Kampus (Kelas 11)
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Pemetaan rencana kampus tujuan siswa kelas 11, jadwal presentasi, prodi &amp; jalur
            masuk, serta tautan Google Drive materi presentasi siswa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('data-kampus')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <University className="h-3.5 w-3.5" />
              Direktori Data Kampus
            </button>
          )}
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>
              <button
                type="button"
                onClick={() => (showForm ? setShowForm(false) : resetFormForNew())}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Presentasi
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium print:hidden ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Tutup pesan"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 print:grid-cols-5">
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
            Siswa Kelas 11
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Sudah Presentasi
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
            {summary.sudah}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
            Materi Siap
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-teal-800 dark:text-teal-300 tabular-nums">
            {summary.siap}
          </p>
        </div>
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3">
          <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
            Terjadwal · Revisi
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.terjadwal}{' '}
            <span className="text-base font-normal text-amber-700 dark:text-amber-400">
              / {summary.revisi}
            </span>
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3 sm:col-span-1">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
            Link Drive · Kampus
          </p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {summary.hasDrive}{' '}
            <span className="text-base font-normal text-[#6B675F] dark:text-[#A09C92]">
              · {summary.uniqueCampuses} PT
            </span>
          </p>
        </div>
      </div>

      {/* Add / Edit Form */}
      {canManage && showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId
                  ? 'Sunting Data Presentasi Kampus'
                  : 'Tambah Data Presentasi Kampus Kelas 11'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                Pilih siswa kelas 11 dan kampus tujuan dari direktori atau ketik manual beserta tautan Google Drive slide presentasi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {!editingId && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                  Ambil Siswa Kelas 11 (Opsional)
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => handlePickStudent(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  <option value="">— Pilih dari Data Siswa Kelas 11 atau isi manual —</option>
                  {grade11Students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama} ({s.kelas} · NIS {s.nis})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Ambil dari Direktori Data Kampus (Opsional)
              </label>
              <select
                value={selectedCampusId}
                onChange={(e) => handlePickCampus(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="">— Pilih kampus atau ketik manual —</option>
                {sortedCampuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.namaKampus} ({c.singkatan} · {c.jenis})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Lengkap Siswa
              </label>
              <input
                type="text"
                required
                value={namaSiswa}
                onChange={(e) => setNamaSiswa(e.target.value)}
                placeholder="Contoh: Nabila Zahra Khairunnisa"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kelas 11
              </label>
              <select
                value={kelas}
                onChange={(e) => setKelas(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {DEFAULT_GRADE11_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jenis Kelamin
              </label>
              <select
                value={jenisKelamin}
                onChange={(e) =>
                  setJenisKelamin(e.target.value as 'Laki-laki' | 'Perempuan')
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kampus Tujuan
              </label>
              <input
                type="text"
                required
                value={kampusTujuan}
                onChange={(e) => setKampusTujuan(e.target.value)}
                placeholder="Contoh: Institut Teknologi Bandung"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Singkatan Kampus
              </label>
              <input
                type="text"
                value={singkatanKampus}
                onChange={(e) => setSingkatanKampus(e.target.value)}
                placeholder="Contoh: ITB / UI / UM"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kategori Kampus
              </label>
              <select
                value={kategoriKampus}
                onChange={(e) => setKategoriKampus(e.target.value as CampusType)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {CAMPUS_CATEGORIES.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Program Studi / Jurusan Tujuan
              </label>
              <input
                type="text"
                value={programStudiTujuan}
                onChange={(e) => setProgramStudiTujuan(e.target.value)}
                placeholder="Contoh: Teknik Informatika / Pendidikan Dokter"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jalur Target
              </label>
              <input
                type="text"
                list="jalur-target-suggestions"
                value={jalurTarget}
                onChange={(e) => setJalurTarget(e.target.value)}
                placeholder="SNBP / SNBT / Beasiswa"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
              <datalist id="jalur-target-suggestions">
                {JALUR_SUGGESTIONS.map((j) => (
                  <option key={j} value={j} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Status Presentasi
              </label>
              <select
                value={statusPresentasi}
                onChange={(e) =>
                  setStatusPresentasi(e.target.value as CampusPresentationStatus)
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {PRESENTATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tanggal Presentasi
              </label>
              <input
                type="date"
                value={tanggalPresentasi}
                onChange={(e) => setTanggalPresentasi(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Waktu / Sesi
              </label>
              <input
                type="text"
                value={waktuPresentasi}
                onChange={(e) => setWaktuPresentasi(e.target.value)}
                placeholder="08:00 - 08:25 WIB"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Ruang / Tempat
              </label>
              <input
                type="text"
                value={ruangAtauTempat}
                onChange={(e) => setRuangAtauTempat(e.target.value)}
                placeholder="Aula Utama SMA Al-Jannah"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Guru Pembimbing / Penguji
              </label>
              <input
                type="text"
                list="advisor-teacher-suggestions"
                value={guruPembimbing}
                onChange={(e) => setGuruPembimbing(e.target.value)}
                placeholder="Nama guru pembimbing / BK"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
              <datalist id="advisor-teacher-suggestions">
                {advisorSuggestions.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Link Google Drive (Slide / Folder Materi)
              </label>
              <input
                type="url"
                value={linkGoogleDrive}
                onChange={(e) => setLinkGoogleDrive(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 font-mono text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
              {linkGoogleDrive.trim() && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <ExternalLinkSecurityIndicator url={linkGoogleDrive} />
                  {analyzeExternalLink(linkGoogleDrive).warningText && (
                    <span className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      {analyzeExternalLink(linkGoogleDrive).warningText}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Judul Materi Presentasi
              </label>
              <input
                type="text"
                value={judulMateri}
                onChange={(e) => setJudulMateri(e.target.value)}
                placeholder="Contoh: Peta Rapor & Target Program Studi 2028"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Catatan Guru Pembimbing / BK
              </label>
              <input
                type="text"
                value={catatanPembimbing}
                onChange={(e) => setCatatanPembimbing(e.target.value)}
                placeholder="Masukan kelengkapan slide, target nilai rapor/UTBK, atau portofolio..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting
                ? 'Menyimpan...'
                : editingId
                  ? 'Simpan Perubahan'
                  : 'Simpan Jadwal Presentasi'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, kampus tujuan, prodi, jalur, atau pembimbing..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Tahun Ajaran Presentasi"
            value={periodScope}
            onChange={(e) => setPeriodScope(e.target.value as 'aktif' | 'semua')}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="aktif">TA {selectedPeriod.tahunAjaran}</option>
            <option value="semua">Semua Tahun Ajaran</option>
          </select>

          <select
            aria-label="Filter Kelas 11"
            value={kelasFilter}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {classOptions.map((cls) => (
              <option key={cls} value={cls}>
                {cls === 'Semua' ? 'Kelas: Semua 11' : `Kelas ${cls}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Kategori Kampus"
            value={kategoriFilter}
            onChange={(e) =>
              setKategoriFilter(e.target.value as 'Semua' | CampusType)
            }
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Kampus: Semua</option>
            {CAMPUS_CATEGORIES.map((kat) => (
              <option key={kat} value={kat}>
                {kat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Presentasi"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'Semua' | CampusPresentationStatus
              )
            }
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-1"
          >
            <option value="Semua">Status</option>
            {PRESENTATION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end lg:col-span-1">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="w-full rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap"
              >
                Reset
              </button>
            ) : (
              <span className="text-[11px] font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                {filteredItems.length}/{scopedPresentations.length}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Table: Compact Single-Line Rows */}
      <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
        <table className="w-full min-w-[1180px] border-collapse text-left text-xs print:min-w-0">
          <thead>
            <tr className="h-10 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-[11px] font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
              <th className="px-3.5 py-2 whitespace-nowrap">Tanggal Presentasi</th>
              <th className="px-3.5 py-2 whitespace-nowrap">Nama Siswa</th>
              <th className="px-3 py-2 whitespace-nowrap">Kelas</th>
              <th className="px-3.5 py-2 whitespace-nowrap">Kampus Tujuan</th>
              <th className="px-3 py-2 whitespace-nowrap">Jenis</th>
              <th className="px-3.5 py-2 whitespace-nowrap">Program Studi</th>
              <th className="px-3 py-2 whitespace-nowrap">Jalur</th>
              <th className="px-3 py-2 whitespace-nowrap print:hidden">
                Google Drive
              </th>
              <th className="px-3 py-2 whitespace-nowrap">Status</th>
              <th className="px-3.5 py-2 text-right whitespace-nowrap print:hidden">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
            {filteredItems.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                >
                  Tidak ada jadwal presentasi kampus yang sesuai dengan filter saat ini.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const safeDrive = getSafeExternalUrl(item.linkGoogleDrive);
                const copied = copiedId === item.id;

                return (
                  <tr
                    key={item.id}
                    className="h-[44px] transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid"
                  >
                    <td className="px-3.5 py-2 font-mono text-[11px] text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap tabular-nums">
                      {formatTanggal(item.tanggalPresentasi)}
                    </td>

                    <td className="max-w-[190px] px-3.5 py-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailId(item.id)}
                        title={item.namaSiswa}
                        className="block max-w-full truncate text-left font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                      >
                        {item.namaSiswa}
                      </button>
                    </td>

                    <td className="px-3 py-2 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap">
                      {item.kelas}
                    </td>

                    <td
                      className="max-w-[215px] truncate px-3.5 py-2 font-medium text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap"
                      title={
                        item.singkatanKampus
                          ? `${item.kampusTujuan} (${item.singkatanKampus})`
                          : item.kampusTujuan
                      }
                    >
                      {item.kampusTujuan}
                    </td>

                    <td
                      className={`px-3 py-2 text-[11px] font-semibold whitespace-nowrap ${getCategoryAccent(
                        item.kategoriKampus
                      )}`}
                    >
                      {item.kategoriKampus}
                    </td>

                    <td
                      className="max-w-[185px] truncate px-3.5 py-2 text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap"
                      title={item.programStudiTujuan}
                    >
                      {item.programStudiTujuan}
                    </td>

                    <td
                      className="max-w-[125px] truncate px-3 py-2 text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap"
                      title={item.jalurTarget}
                    >
                      {item.jalurTarget}
                    </td>

                    <td className="px-3 py-2 whitespace-nowrap print:hidden">
                      {safeDrive ? (
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={safeDrive}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                            title={`Buka materi di Google Drive: ${safeDrive}`}
                          >
                            <FolderOpen className="h-3 w-3 shrink-0" />
                            Buka Drive
                            <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-75" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleCopyDriveLink(item.id, safeDrive)}
                            className="rounded border border-[#E7E5E0] dark:border-[#2C2B27] p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                            title="Salin link Google Drive"
                            aria-label={`Salin link Google Drive ${item.namaSiswa}`}
                          >
                            {copied ? (
                              <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                          <ExternalLinkSecurityIndicator
                            url={item.linkGoogleDrive}
                            compact
                          />
                        </div>
                      ) : item.linkGoogleDrive?.trim() ? (
                        <ExternalLinkSecurityIndicator url={item.linkGoogleDrive} compact />
                      ) : (
                        <span className="text-[11px] italic text-[#9E9A90] dark:text-[#78746C]">
                          Belum diunggah
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2 whitespace-nowrap">
                      {canManage ? (
                        <select
                          aria-label={`Status presentasi ${item.namaSiswa}`}
                          value={item.statusPresentasi}
                          disabled={updatingId === item.id}
                          onChange={(e) =>
                            handleQuickStatusChange(
                              item,
                              e.target.value as CampusPresentationStatus
                            )
                          }
                          className={`rounded border px-2 py-1 text-[11px] font-semibold focus:outline-none ${getStatusSelectClass(
                            item.statusPresentasi
                          )}`}
                        >
                          {PRESENTATION_STATUSES.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE]"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getStatusSelectClass(
                            item.statusPresentasi
                          )}`}
                        >
                          {item.statusPresentasi}
                        </span>
                      )}
                    </td>

                    <td className="px-3.5 py-2 text-right whitespace-nowrap print:hidden">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailId(item.id)}
                          className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                          title="Lihat detail presentasi & catatan pembimbing"
                          aria-label={`Detail ${item.namaSiswa}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditItem(item)}
                              className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                              title="Edit data presentasi"
                              aria-label={`Edit ${item.namaSiswa}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteItem(item)}
                              className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                              title="Hapus jadwal presentasi"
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
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Detail Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            className="fixed inset-0 bg-black/35 dark:bg-black/60"
            onClick={() => setDetailId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-2xl rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="font-mono text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  {detailItem.kode} · TA {detailItem.tahunAjaran} · {detailItem.kelas}
                </p>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detailItem.namaSiswa}
                </h2>
                <p className="mt-0.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                  {detailItem.kampusTujuan}
                  {detailItem.singkatanKampus ? ` (${detailItem.singkatanKampus})` : ''} ·{' '}
                  {detailItem.programStudiTujuan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 space-y-1.5">
                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Target Kampus &amp; Peminatan
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA]">
                  Kategori:{' '}
                  <strong className={getCategoryAccent(detailItem.kategoriKampus)}>
                    {detailItem.kategoriKampus}
                  </strong>
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA]">
                  Program Studi: <strong>{detailItem.programStudiTujuan}</strong>
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA]">
                  Jalur Masuk: <strong>{detailItem.jalurTarget}</strong>
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA]">
                  Status: <strong>{detailItem.statusPresentasi}</strong>
                </p>
              </div>

              <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 space-y-1.5">
                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Jadwal &amp; Lokasi Presentasi
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                  Tanggal: <strong>{formatTanggal(detailItem.tanggalPresentasi)}</strong>
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA] font-mono tabular-nums">
                  Waktu: <strong>{detailItem.waktuPresentasi}</strong>
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA]">
                  Tempat: <strong>{detailItem.ruangAtauTempat}</strong>
                </p>
                <p className="text-[#4A4740] dark:text-[#D5D2CA]">
                  Pembimbing: <strong>{detailItem.guruPembimbing}</strong>
                </p>
              </div>
            </div>

            {detailItem.judulMateri && (
              <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-xs">
                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Judul Materi Presentasi
                </p>
                <p className="mt-1 text-[#4A4740] dark:text-[#D5D2CA]">
                  {detailItem.judulMateri}
                </p>
              </div>
            )}

            <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-xs space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Tautan Google Drive Materi
                    </p>
                    <ExternalLinkSecurityIndicator url={detailItem.linkGoogleDrive} />
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    {getSafeExternalUrl(detailItem.linkGoogleDrive) ||
                      'Belum ada link Google Drive yang valid'}
                  </p>
                </div>
                {getSafeExternalUrl(detailItem.linkGoogleDrive) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyDriveLink(
                          detailItem.id,
                          detailItem.linkGoogleDrive
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      {copiedId === detailItem.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                          Disalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Salin Link
                        </>
                      )}
                    </button>
                    <a
                      href={getSafeExternalUrl(detailItem.linkGoogleDrive)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-[11px] font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                    >
                      <FolderOpen className="h-3 w-3" />
                      Buka Google Drive
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
              {analyzeExternalLink(detailItem.linkGoogleDrive).warningText &&
                detailItem.linkGoogleDrive?.trim() && (
                  <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                    {analyzeExternalLink(detailItem.linkGoogleDrive).warningText}
                  </p>
                )}
            </div>

            {canManage && detailItem.catatanPembimbing && (
              <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-xs">
                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Catatan Guru Pembimbing / BK
                </p>
                <p className="mt-1 text-[#4A4740] dark:text-[#D5D2CA]">
                  {detailItem.catatanPembimbing}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const linked = resolveLinkedStudent(detailItem);
                  if (!linked || !onOpenStudentProfile || !canManage) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailId(null);
                        onOpenStudentProfile(linked.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      <ContactRound className="h-3.5 w-3.5" />
                      Buka Profil Siswa
                    </button>
                  );
                })()}
              </div>

              <div className="flex items-center gap-2">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => startEditItem(detailItem)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Sunting Data
                  </button>
                )}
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
        </div>
      )}

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data Presentasi Kampus Kelas 11"
        periodLabel={`TA ${selectedPeriod.tahunAjaran}`}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteItem)}
        tone="danger"
        busy={deletingBusy}
        title="Hapus Data Presentasi Kampus"
        description={
          pendingDeleteItem
            ? `Jadwal presentasi kampus milik ${pendingDeleteItem.namaSiswa} (${pendingDeleteItem.kampusTujuan}) akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus Data"
        onCancel={() => {
          if (!deletingBusy) setPendingDeleteItem(null);
        }}
        onConfirm={handleDeleteConfirmed}
      />
    </div>
  );
}
