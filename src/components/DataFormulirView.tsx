import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  FileText,
  HeartHandshake,
  LogOut,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { ConfirmDialog } from './ConfirmDialog';
import {
  ExternalLinkSecurityIndicator,
  PrintConfidentialityFooter,
} from './SecurityIndicators';
import { triggerFileDownload } from '../utils/formatters';
import {
  analyzeExternalLink,
  buildConfidentialCsv,
  getSafeExternalUrl,
  maskPhoneNumber,
} from '../utils/security';
import type {
  AcademicPeriod,
  ClassRoomItem,
  StudentFormStatus,
  StudentFormSubmissionItem,
  StudentFormType,
  StudentItem,
  TeacherStaffItem,
  UserRole,
} from '../types/portal';

interface DataFormulirViewProps {
  schoolName?: string;
  selectedPeriod: AcademicPeriod;
  role: UserRole;
  activeTeacherName?: string | null;
  forms: StudentFormSubmissionItem[];
  students: StudentItem[];
  classes: ClassRoomItem[];
  teachers: TeacherStaffItem[];
  onSubmitForm: (
    payload: Omit<StudentFormSubmissionItem, 'id' | 'kode' | 'status' | 'createdAt'>
  ) => Promise<StudentFormSubmissionItem>;
  onUpdateForm: (id: string, patch: Partial<StudentFormSubmissionItem>) => Promise<void>;
  onDeleteForm: (id: string) => Promise<void>;
}

const FORM_TYPE_META: {
  type: StudentFormType;
  shortLabel: string;
  desc: string;
  waktuLabel: string;
  waktuPlaceholder: string;
  tujuanLabel: string;
  tujuanPlaceholder: string;
  pendampingLabel: string;
  pendampingPlaceholder: string;
  uraianPlaceholder: string;
  lampiranHint: string;
  icon: typeof Clock;
}[] = [
  {
    type: 'Form Izin Pulang Cepat',
    shortLabel: 'Izin Pulang Cepat',
    desc: 'Pengajuan pulang lebih awal sebelum jam KBM berakhir dengan penjemputan/izin wali.',
    waktuLabel: 'Jam Rencana Pulang',
    waktuPlaceholder: 'Contoh: 12:30 WIB (Setelah Zuhur)',
    tujuanLabel: 'Alasan Singkat Pulang Cepat',
    tujuanPlaceholder: 'Contoh: Kontrol kesehatan / keperluan keluarga mendesak',
    pendampingLabel: 'Nama Penjemput / Orang Tua Wali',
    pendampingPlaceholder: 'Contoh: Bapak H. Ridwan (Orang Tua)',
    uraianPlaceholder:
      'Jelaskan alasan pulang lebih awal, jam pelajaran yang ditinggalkan, serta rencana penjemputan...',
    lampiranHint: 'Opsional · Tautan surat keterangan dokter / surat izin orang tua (HTTPS/Drive)',
    icon: Clock,
  },
  {
    type: 'Form Meninggalkan Sekolah',
    shortLabel: 'Meninggalkan Sekolah',
    desc: 'Izin keluar sementara dari lingkungan sekolah pada jam belajar dan kembali lagi.',
    waktuLabel: 'Rentang Jam Keluar & Kembali',
    waktuPlaceholder: 'Contoh: 09:00 – 11:30 WIB (Kembali ke kelas)',
    tujuanLabel: 'Tujuan / Lokasi Keluar Sekolah',
    tujuanPlaceholder: 'Contoh: Pengurusan berkas di Disdik / klinik terdekat',
    pendampingLabel: 'Nama Pendamping / Wali / Guru Piket',
    pendampingPlaceholder: 'Contoh: Ibu Aminah (Orang Tua)',
    uraianPlaceholder:
      'Tuliskan tujuan keluar sementara, perkiraan jam kembali ke sekolah, dan informasi penjemput...',
    lampiranHint: 'Opsional · Tautan undangan atau bukti keperluan (HTTPS/Drive)',
    icon: LogOut,
  },
  {
    type: 'Form Lomba',
    shortLabel: 'Pengajuan Lomba',
    desc: 'Pengajuan keikutsertaan kompetisi, permohonan surat tugas, dan dispensasi KBM.',
    waktuLabel: 'Tanggal & Jam Pelaksanaan Lomba',
    waktuPlaceholder: 'Contoh: 19–20 Oktober 2026 · 08:00 – 15:00 WIB',
    tujuanLabel: 'Nama Lomba & Penyelenggara',
    tujuanPlaceholder: 'Contoh: OSN Biologi / Kejuaraan Panahan Dispora Jabar',
    pendampingLabel: 'Guru Pembimbing / Pelatih',
    pendampingPlaceholder: 'Contoh: Bapak Dimas Prasetyo, S.Pd.',
    uraianPlaceholder:
      'Cantumkan cabang lomba, tingkat (Kota/Provinsi/Nasional), kebutuhan dispensasi atau surat tugas...',
    lampiranHint: 'Disarankan · Tautan juknis, poster, atau surat undangan lomba (HTTPS/Drive)',
    icon: Award,
  },
  {
    type: 'Form BK',
    shortLabel: 'Formulir BK',
    desc: 'Pengajuan bimbingan konseling, konsultasi belajar, peminatan studi, atau pribadi.',
    waktuLabel: 'Preferensi Hari & Jam Konseling',
    waktuPlaceholder: 'Contoh: Kamis, 10:30 – 11:15 WIB',
    tujuanLabel: 'Topik Layanan BK',
    tujuanPlaceholder: 'Contoh: Konsultasi peminatan PTN / manajemen belajar / pribadi',
    pendampingLabel: 'Guru BK Tujuan',
    pendampingPlaceholder: 'Contoh: Ibu Nadia Rahmawati, S.Psi., M.Pd.',
    uraianPlaceholder:
      'Ceritakan ringkasan hal yang ingin dikonsultasikan (kerahasiaan dijaga oleh Guru BK & Admin)...',
    lampiranHint: 'Opsional · Tautan portofolio/rapor atau catatan pendukung jika ada',
    icon: HeartHandshake,
  },
  {
    type: 'Form Lainnya',
    shortLabel: 'Form Lainnya',
    desc: 'Peminjaman fasilitas, izin kegiatan OSIS/ekskul, surat keterangan, atau keperluan lain.',
    waktuLabel: 'Waktu / Tanggal Keperluan',
    waktuPlaceholder: 'Contoh: Jumat, 16 Oktober 2026 · 13:30 – 15:00 WIB',
    tujuanLabel: 'Judul / Perihal Pengajuan',
    tujuanPlaceholder: 'Contoh: Peminjaman Ruang Multimedia / Surat Keterangan Aktif',
    pendampingLabel: 'Guru Pembina / Penanggung Jawab Terkait',
    pendampingPlaceholder: 'Contoh: Pembina Ekskul / Wali Kelas',
    uraianPlaceholder:
      'Jelaskan detail keperluan, sarana atau surat yang dibutuhkan, serta keterangan tambahan...',
    lampiranHint: 'Opsional · Tautan proposal atau berkas pendukung (HTTPS/Drive)',
    icon: FileText,
  },
];

const FORM_TYPES: StudentFormType[] = FORM_TYPE_META.map((m) => m.type);
const FORM_STATUSES: StudentFormStatus[] = [
  'Menunggu',
  'Diproses',
  'Disetujui',
  'Ditolak',
  'Selesai',
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStatusBadgeClass(status: StudentFormStatus): string {
  switch (status) {
    case 'Disetujui':
      return 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300';
    case 'Diproses':
      return 'border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300';
    case 'Ditolak':
      return 'border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-300';
    case 'Selesai':
      return 'border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA]';
    default:
      return 'border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300';
  }
}

export function DataFormulirView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  selectedPeriod,
  role,
  activeTeacherName,
  forms,
  students,
  classes,
  teachers,
  onSubmitForm,
  onUpdateForm,
  onDeleteForm,
}: DataFormulirViewProps) {
  const isStaff = role === 'admin' || role === 'guru';

  const [activeTab, setActiveTab] = useState<'daftar' | 'ajukan'>(
    isStaff ? 'daftar' : 'ajukan'
  );

  useEffect(() => {
    setActiveTab(isStaff ? 'daftar' : 'ajukan');
  }, [isStaff]);
  const [selectedType, setSelectedType] = useState<StudentFormType>('Form Izin Pulang Cepat');

  // Form submission state
  const [namaSiswa, setNamaSiswa] = useState('');
  const [nis, setNis] = useState('');
  const [kelas, setKelas] = useState(classes[0]?.namaKelas || '10 X');
  const [tanggalPengajuan, setTanggalPengajuan] = useState(getTodayIso);
  const [waktuAtauRentang, setWaktuAtauRentang] = useState('');
  const [tujuanAtauNamaKegiatan, setTujuanAtauNamaKegiatan] = useState('');
  const [uraianKeperluan, setUraianKeperluan] = useState('');
  const [noWaKontak, setNoWaKontak] = useState('');
  const [namaPendampingAtauPenjemput, setNamaPendampingAtauPenjemput] = useState('');
  const [tautanLampiran, setTautanLampiran] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [lastSubmitted, setLastSubmitted] = useState<StudentFormSubmissionItem | null>(null);

  // Filters for table
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Semua' | StudentFormType>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | StudentFormStatus>('Semua');
  const [classFilter, setClassFilter] = useState<string>('Semua');

  // Review / Edit state for Guru & Admin
  const [reviewingItem, setReviewingItem] = useState<StudentFormSubmissionItem | null>(null);
  const [reviewStatus, setReviewStatus] = useState<StudentFormStatus>('Disetujui');
  const [reviewVerifikator, setReviewVerifikator] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const [pendingDelete, setPendingDelete] = useState<StudentFormSubmissionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const currentTypeMeta =
    FORM_TYPE_META.find((m) => m.type === selectedType) || FORM_TYPE_META[0];

  const classOptions = useMemo(() => {
    const names = new Set<string>(classes.map((c) => c.namaKelas));
    for (const f of forms) {
      if (f.kelas) names.add(f.kelas);
    }
    if (names.size === 0) {
      ['10 X', '10 Y', '10 Z', '11 IPA 1', '11 IPS', '12 IPA', '12 IPS'].forEach((c) =>
        names.add(c)
      );
    }
    return Array.from(names);
  }, [classes, forms]);

  const stats = useMemo(() => {
    const waiting = forms.filter((f) => f.status === 'Menunggu').length;
    const processing = forms.filter((f) => f.status === 'Diproses').length;
    const approved = forms.filter((f) => f.status === 'Disetujui' || f.status === 'Selesai').length;
    return {
      total: forms.length,
      waiting,
      processing,
      approved,
    };
  }, [forms]);

  const countByType = useMemo(() => {
    const counts: Record<StudentFormType, number> = {
      'Form Izin Pulang Cepat': 0,
      'Form Meninggalkan Sekolah': 0,
      'Form Lomba': 0,
      'Form BK': 0,
      'Form Lainnya': 0,
    };
    for (const f of forms) {
      if (f.jenisFormulir in counts) {
        counts[f.jenisFormulir] += 1;
      }
    }
    return counts;
  }, [forms]);

  const filteredForms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return forms.filter((item) => {
      if (typeFilter !== 'Semua' && item.jenisFormulir !== typeFilter) return false;
      if (statusFilter !== 'Semua' && item.status !== statusFilter) return false;
      if (classFilter !== 'Semua' && item.kelas !== classFilter) return false;
      if (!q) return true;
      return (
        item.kode.toLowerCase().includes(q) ||
        item.namaSiswa.toLowerCase().includes(q) ||
        item.kelas.toLowerCase().includes(q) ||
        item.jenisFormulir.toLowerCase().includes(q) ||
        item.tujuanAtauNamaKegiatan.toLowerCase().includes(q) ||
        item.uraianKeperluan.toLowerCase().includes(q)
      );
    });
  }, [forms, search, typeFilter, statusFilter, classFilter]);

  function handleSelectStudentSuggestion(val: string) {
    setNamaSiswa(val);
    const matched = students.find(
      (s) => s.nama.trim().toLowerCase() === val.trim().toLowerCase()
    );
    if (matched) {
      if (matched.kelas) setKelas(matched.kelas);
      if (matched.nis) setNis(matched.nis);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError('');
    setLastSubmitted(null);

    const cleanName = namaSiswa.trim();
    const cleanTujuan = tujuanAtauNamaKegiatan.trim();
    const cleanUraian = uraianKeperluan.trim();
    if (!cleanName) {
      setSubmitError('Nama siswa wajib diisi.');
      return;
    }
    if (!cleanTujuan && !cleanUraian) {
      setSubmitError('Isi perihal/tujuan atau uraian keperluan formulir.');
      return;
    }

    const linkTrimmed = tautanLampiran.trim();
    if (linkTrimmed) {
      const linkInfo = analyzeExternalLink(linkTrimmed);
      if (!linkInfo.valid || linkInfo.level === 'unsafe') {
        setSubmitError(
          linkInfo.warningText ||
            'Tautan lampiran harus berupa URL web aman (https://...).'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const created = await onSubmitForm({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        jenisFormulir: selectedType,
        namaSiswa: cleanName,
        nis: nis.trim() || undefined,
        kelas,
        tanggalPengajuan: tanggalPengajuan || getTodayIso(),
        waktuAtauRentang: waktuAtauRentang.trim() || 'Sesuai jadwal pengajuan',
        tujuanAtauNamaKegiatan: cleanTujuan || cleanUraian.slice(0, 120),
        uraianKeperluan: cleanUraian || cleanTujuan,
        noWaKontak: noWaKontak.trim() || undefined,
        namaPendampingAtauPenjemput: namaPendampingAtauPenjemput.trim() || undefined,
        tautanLampiran: linkTrimmed ? getSafeExternalUrl(linkTrimmed) || linkTrimmed : undefined,
      });
      setLastSubmitted(created);
      setWaktuAtauRentang('');
      setTujuanAtauNamaKegiatan('');
      setUraianKeperluan('');
      setNoWaKontak('');
      setNamaPendampingAtauPenjemput('');
      setTautanLampiran('');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan formulir.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function openReviewModal(item: StudentFormSubmissionItem) {
    setReviewingItem(item);
    setReviewStatus(item.status === 'Menunggu' ? 'Disetujui' : item.status);
    setReviewVerifikator(
      item.verifikator ||
        activeTeacherName ||
        (role === 'admin' ? 'Admin Sekolah' : 'Guru Piket / Pembina')
    );
    setReviewNote(item.catatanVerifikator || '');
    setReviewError('');
  }

  async function handleSaveReview(e: FormEvent) {
    e.preventDefault();
    if (!reviewingItem) return;
    setSavingReview(true);
    setReviewError('');
    try {
      await onUpdateForm(reviewingItem.id, {
        status: reviewStatus,
        verifikator: reviewVerifikator.trim() || undefined,
        catatanVerifikator: reviewNote.trim() || undefined,
      });
      setReviewingItem(null);
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Gagal memperbarui status formulir.'
      );
    } finally {
      setSavingReview(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDeleteForm(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  function handleExportCsv() {
    if (!isStaff) return;
    const headers = [
      'Kode',
      'Tahun Ajaran',
      'Semester',
      'Jenis Formulir',
      'Nama Siswa',
      'NIS',
      'Kelas',
      'Tanggal Pengajuan',
      'Waktu / Rentang',
      'Tujuan / Perihal',
      'Uraian Keperluan',
      'Pendamping / Penjemput',
      'No WA Kontak',
      'Tautan Lampiran',
      'Status',
      'Verifikator',
      'Catatan Verifikator',
    ];
    const rows = filteredForms.map((item) => [
      item.kode,
      item.tahunAjaran,
      item.semester,
      item.jenisFormulir,
      item.namaSiswa,
      item.nis || '-',
      item.kelas,
      item.tanggalPengajuan,
      item.waktuAtauRentang,
      item.tujuanAtauNamaKegiatan,
      item.uraianKeperluan,
      item.namaPendampingAtauPenjemput || '-',
      item.noWaKontak || '-',
      item.tautanLampiran || '-',
      item.status,
      item.verifikator || '-',
      item.catatanVerifikator || '-',
    ]);
    const csv = buildConfidentialCsv(headers, rows, {
      moduleName: 'Data Formulir Pengajuan Siswa',
      periodLabel: `TA ${selectedPeriod.tahunAjaran} · Semester ${selectedPeriod.semester}`,
      extraNote: `${filteredForms.length} entri pengajuan`,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `data-formulir-siswa-${stamp}.csv`, 'text/csv;charset=utf-8;');
  }

  const ActiveTypeIcon = currentTypeMeta.icon;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Kesiswaan & Layanan Sekolah · {schoolName}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Data Formulir Pengajuan Siswa
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            {isStaff
              ? 'Daftar pengajuan formulir siswa (Izin Pulang Cepat, Meninggalkan Sekolah, Lomba, BK, dan Lainnya) untuk ditinjau dan ditindaklanjuti oleh Guru & Admin.'
              : 'Pilih jenis formulir yang dibutuhkan, isi data pengajuan dengan lengkap, lalu pantau status persetujuannya dari Guru atau Admin sekolah.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {isStaff && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>
              <button
                type="button"
                onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Rekap
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mode & View Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {isStaff ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('daftar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'daftar'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Daftar Pengajuan Masuk ({forms.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ajukan')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'ajukan'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                Input Formulir Baru
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('ajukan')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'ajukan'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                }`}
              >
                <Send className="h-3.5 w-3.5" />
                Isi & Kirim Formulir
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('daftar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'daftar'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Pantau Status Pengajuan ({forms.length})
              </button>
            </>
          )}
        </div>

        <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
          TA {selectedPeriod.tahunAjaran} · {selectedPeriod.semester}
        </span>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Total Pengajuan</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Menunggu Tinjauan</p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {stats.waiting}
          </p>
        </div>
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Sedang Diproses</p>
          <p className="mt-1 font-mono text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
            {stats.processing}
          </p>
        </div>
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5">
          <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Disetujui / Selesai</p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {stats.approved}
          </p>
        </div>
      </div>

      {/* TAB 1: SUBMISSION FORM */}
      {activeTab === 'ajukan' && (
        <div className="space-y-5">
          {/* 5 Form Type Selector Cards */}
          <div>
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#6B675F] dark:text-[#A09C92]">
              1. Pilih Jenis Formulir Pengajuan
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {FORM_TYPE_META.map((meta) => {
                const Icon = meta.icon;
                const active = selectedType === meta.type;
                return (
                  <button
                    key={meta.type}
                    type="button"
                    onClick={() => {
                      setSelectedType(meta.type);
                      setSubmitError('');
                    }}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[#1C1B18] dark:border-[#F3F2EE] bg-[#FAF9F7] dark:bg-[#252420] ring-1 ring-[#1C1B18] dark:ring-[#F3F2EE]'
                        : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? 'text-[#1C1B18] dark:text-[#F3F2EE]'
                            : 'text-[#6B675F] dark:text-[#A09C92]'
                        }`}
                      />
                      <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                        {countByType[meta.type]}
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {meta.type}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#6B675F] dark:text-[#A09C92]">
                        {meta.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {lastSubmitted && (
            <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 p-4 text-xs text-emerald-900 dark:text-emerald-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold">
                    Formulir berhasil dikirim · Kode:{' '}
                    <span className="font-mono">{lastSubmitted.kode}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                    {lastSubmitted.jenisFormulir} atas nama {lastSubmitted.namaSiswa} (
                    {lastSubmitted.kelas}) sudah masuk ke menu Guru & Admin untuk ditinjau.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('daftar')}
                className="shrink-0 rounded-md border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70"
              >
                Lihat Daftar Pengajuan
              </button>
            </div>
          )}

          {/* Dynamic Submission Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3.5">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#252420] text-[#1C1B18] dark:text-[#F3F2EE]">
                  <ActiveTypeIcon className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    2. Lengkapi {currentTypeMeta.type}
                  </h2>
                  <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                    {currentTypeMeta.desc}
                  </p>
                </div>
              </div>
            </div>

            {submitError && (
              <div className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-300">
                {submitError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Nama Lengkap Siswa <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  list="formulir-students-datalist"
                  value={namaSiswa}
                  onChange={(e) => handleSelectStudentSuggestion(e.target.value)}
                  placeholder="Ketik atau pilih nama siswa..."
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
                <datalist id="formulir-students-datalist">
                  {students.map((s) => (
                    <option key={s.id} value={s.nama}>
                      {s.kelas}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Kelas <span className="text-rose-600">*</span>
                </label>
                <select
                  value={kelas}
                  onChange={(e) => setKelas(e.target.value)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                >
                  {classOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  NIS (Opsional)
                </label>
                <input
                  type="text"
                  value={nis}
                  onChange={(e) => setNis(e.target.value)}
                  placeholder="Contoh: 26271001"
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm font-mono text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Tanggal Pengajuan / Kegiatan <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={tanggalPengajuan}
                  onChange={(e) => setTanggalPengajuan(e.target.value)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  {currentTypeMeta.waktuLabel}
                </label>
                <input
                  type="text"
                  value={waktuAtauRentang}
                  onChange={(e) => setWaktuAtauRentang(e.target.value)}
                  placeholder={currentTypeMeta.waktuPlaceholder}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  {currentTypeMeta.tujuanLabel} <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={tujuanAtauNamaKegiatan}
                  onChange={(e) => setTujuanAtauNamaKegiatan(e.target.value)}
                  placeholder={currentTypeMeta.tujuanPlaceholder}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  {currentTypeMeta.pendampingLabel}
                </label>
                <input
                  type="text"
                  list="formulir-teachers-datalist"
                  value={namaPendampingAtauPenjemput}
                  onChange={(e) => setNamaPendampingAtauPenjemput(e.target.value)}
                  placeholder={currentTypeMeta.pendampingPlaceholder}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
                <datalist id="formulir-teachers-datalist">
                  {teachers.map((t) => (
                    <option key={t.id} value={t.nama}>
                      {t.jabatan}
                    </option>
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Uraian Lengkap Keperluan <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={uraianKeperluan}
                onChange={(e) => setUraianKeperluan(e.target.value)}
                placeholder={currentTypeMeta.uraianPlaceholder}
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  No. WhatsApp Siswa / Orang Tua (Konfirmasi)
                </label>
                <input
                  type="text"
                  value={noWaKontak}
                  onChange={(e) => setNoWaKontak(e.target.value)}
                  placeholder="Contoh: 0812-xxxx-xxxx"
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Tautan Dokumen / Lampiran Pendukung
                  </label>
                  {tautanLampiran.trim() && (
                    <ExternalLinkSecurityIndicator url={tautanLampiran} compact />
                  )}
                </div>
                <input
                  type="url"
                  value={tautanLampiran}
                  onChange={(e) => setTautanLampiran(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  {currentTypeMeta.lampiranHint}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                Data kontak dan uraian detail hanya dapat dilihat oleh akun Guru & Admin Sekolah.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2.5 text-xs font-semibold text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? 'Mengirim Pengajuan...' : `Kirim ${currentTypeMeta.shortLabel}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: SUBMISSIONS TABLE (GURU/ADMIN FULL REVIEW, STUDENT TRACKER) */}
      {activeTab === 'daftar' && (
        <div className="space-y-4">
          {/* Quick Type Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
            <button
              type="button"
              onClick={() => setTypeFilter('Semua')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                typeFilter === 'Semua'
                  ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                  : 'border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
              }`}
            >
              Semua ({forms.length})
            </button>
            {FORM_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  typeFilter === t
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]'
                }`}
              >
                {t} ({countByType[t]})
              </button>
            ))}
          </div>

          {/* Search & Dropdown Filters */}
          <div className="grid gap-3 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5 sm:grid-cols-3 print:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode, nama siswa, perihal..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-8 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter Status Pengajuan"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'Semua' | StudentFormStatus)
              }
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            >
              <option value="Semua">Semua Status</option>
              {FORM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Kelas"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            >
              <option value="Semua">Semua Kelas</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {!isStaff && (
            <div className="flex items-center gap-2 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#1B1B18] px-3.5 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
              <span>
                Untuk menjaga privasi siswa, uraian detail pengajuan dan nomor kontak hanya ditampilkan kepada Guru & Admin Sekolah.
              </span>
            </div>
          )}

          {/* Table */}
          <div className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#22211E] text-[11px] font-semibold uppercase tracking-wider text-[#6B675F] dark:text-[#A09C92]">
                    <th className="px-4 py-3">Kode & Tanggal</th>
                    <th className="px-4 py-3">Siswa & Kelas</th>
                    <th className="px-4 py-3">Jenis Formulir</th>
                    <th className="px-4 py-3">Waktu & Perihal</th>
                    {isStaff && <th className="px-4 py-3">Pendamping / Lampiran</th>}
                    <th className="px-4 py-3">Status & Keputusan</th>
                    {isStaff && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                  {filteredForms.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isStaff ? 7 : 5}
                        className="px-4 py-10 text-center text-xs text-[#6B675F] dark:text-[#A09C92]"
                      >
                        Belum ada data pengajuan formulir yang sesuai dengan filter.
                      </td>
                    </tr>
                  ) : (
                    filteredForms.map((item) => {
                      const safeAttachment = getSafeExternalUrl(item.tautanLampiran);
                      return (
                        <tr
                          key={item.id}
                          className="align-top transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]/60"
                        >
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {item.kode}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                              {item.tanggalPengajuan}
                            </p>
                          </td>

                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {item.namaSiswa}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                              Kelas {item.kelas}
                              {isStaff && item.nis ? ` · NIS ${item.nis}` : ''}
                            </p>
                            {isStaff && item.noWaKontak && (
                              <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                                WA: {item.noWaKontak}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-block rounded border border-[#E7E5E0] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#252420] px-2 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {item.jenisFormulir}
                            </span>
                          </td>

                          <td className="px-4 py-3 max-w-xs">
                            {isStaff ? (
                              <>
                                <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                  {item.tujuanAtauNamaKegiatan}
                                </p>
                                <p className="mt-0.5 text-[11px] font-mono text-[#6B675F] dark:text-[#A09C92]">
                                  {item.waktuAtauRentang}
                                </p>
                                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                                  {item.uraianKeperluan}
                                </p>
                              </>
                            ) : (
                              <>
                                <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                  {item.waktuAtauRentang || 'Terjadwal'}
                                </p>
                                <p className="mt-0.5 text-[11px] italic text-[#6B675F] dark:text-[#A09C92]">
                                  {item.uraianKeperluan}
                                </p>
                              </>
                            )}
                          </td>

                          {isStaff && (
                            <td className="px-4 py-3 max-w-[200px]">
                              <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
                                {item.namaPendampingAtauPenjemput || '-'}
                              </p>
                              {safeAttachment && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                  <a
                                    href={safeAttachment}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#252420] px-2 py-0.5 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    Lampiran
                                  </a>
                                  <ExternalLinkSecurityIndicator url={safeAttachment} compact />
                                </div>
                              )}
                            </td>
                          )}

                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                                item.status
                              )}`}
                            >
                              {item.status}
                            </span>
                            {item.verifikator && (
                              <p className="mt-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                                Oleh: {item.verifikator}
                              </p>
                            )}
                            {item.catatanVerifikator && (
                              <p className="mt-0.5 text-[11px] leading-relaxed text-[#6B675F] dark:text-[#A09C92]">
                                {item.catatanVerifikator}
                              </p>
                            )}
                          </td>

                          {isStaff && (
                            <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openReviewModal(item)}
                                  className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-2.5 py-1 text-[11px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                                  title="Tinjau & ubah status pengajuan"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Tinjau
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDelete(item)}
                                  className="rounded border border-rose-200 dark:border-rose-800/70 p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  title="Hapus pengajuan"
                                  aria-label={`Hapus ${item.kode}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Review / Approval Modal for Guru & Admin */}
      {reviewingItem && isStaff && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => !savingReview && setReviewingItem(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveReview}
            className="relative z-10 w-full max-w-lg rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="font-mono text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                  {reviewingItem.kode} · {reviewingItem.jenisFormulir}
                </p>
                <h3 className="mt-0.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {reviewingItem.namaSiswa} ({reviewingItem.kelas})
                </h3>
              </div>
              <button
                type="button"
                disabled={savingReview}
                onClick={() => setReviewingItem(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
                aria-label="Tutup panel tinjauan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 text-xs space-y-1.5">
              <p>
                <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Tanggal & Waktu:</span>{' '}
                {reviewingItem.tanggalPengajuan} · {reviewingItem.waktuAtauRentang}
              </p>
              <p>
                <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Tujuan / Perihal:</span>{' '}
                {reviewingItem.tujuanAtauNamaKegiatan}
              </p>
              <p className="leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Uraian:</span>{' '}
                {reviewingItem.uraianKeperluan}
              </p>
              {reviewingItem.namaPendampingAtauPenjemput && (
                <p>
                  <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Pendamping / Penjemput:
                  </span>{' '}
                  {reviewingItem.namaPendampingAtauPenjemput}
                </p>
              )}
              {reviewingItem.noWaKontak && (
                <p>
                  <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Kontak WA:</span>{' '}
                  {maskPhoneNumber(reviewingItem.noWaKontak)} ({reviewingItem.noWaKontak})
                </p>
              )}
            </div>

            {reviewError && (
              <div className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-300">
                {reviewError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Status Keputusan
                </label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as StudentFormStatus)}
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  {FORM_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Verifikator (Guru / Admin)
                </label>
                <input
                  type="text"
                  value={reviewVerifikator}
                  onChange={(e) => setReviewVerifikator(e.target.value)}
                  placeholder="Nama guru piket / admin"
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Catatan Verifikator / Tindak Lanjut
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Tambahkan arahan, nomor surat tugas, atau catatan izin..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#171714] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <button
                type="button"
                disabled={savingReview}
                onClick={() => setReviewingItem(null)}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-semibold text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
              >
                <Check className="h-3.5 w-3.5" />
                {savingReview ? 'Menyimpan...' : 'Simpan Keputusan'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Hapus Data Formulir Siswa"
        description={`Pengajuan ${pendingDelete?.kode || ''} (${pendingDelete?.jenisFormulir || ''}) atas nama ${pendingDelete?.namaSiswa || ''} akan dihapus permanen.`}
        confirmLabel="Ya, Hapus Data"
        tone="danger"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setPendingDelete(null)}
      />

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Data Formulir Pengajuan Siswa"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} · ${selectedPeriod.semester}`}
      />
    </div>
  );
}
