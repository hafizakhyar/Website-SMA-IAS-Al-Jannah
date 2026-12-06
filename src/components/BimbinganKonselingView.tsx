import { useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Building2,
  CalendarClock,
  Check,
  ClipboardList,
  ContactRound,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  HeartHandshake,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  AlumniItem,
  BkProgramType,
  BkServiceProgramItem,
  CampusInfoItem,
  CampusType,
  CounselingCategory,
  CounselingMode,
  CounselingNoteItem,
  CounselingNoteStatus,
  CounselingRequestItem,
  CounselingRequestStatus,
  CounselingServiceType,
  CounselingUrgency,
  PtnGovernanceType,
  StudentItem,
  TeacherStaffItem,
  UserRole,
} from '../types/portal';
import { triggerFileDownload } from '../utils/formatters';
import {
  analyzeExternalLink,
  buildConfidentialCsv,
  getSafeExternalUrl,
  maskPhoneNumber,
} from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';
import {
  ExternalLinkSecurityIndicator,
  PrintConfidentialityFooter,
} from './SecurityIndicators';

interface BimbinganKonselingViewProps {
  schoolName: string;
  selectedPeriod: AcademicPeriod;
  role: UserRole;
  students: StudentItem[];
  teachers: TeacherStaffItem[];
  alumni: AlumniItem[];
  requests: CounselingRequestItem[];
  notes: CounselingNoteItem[];
  campuses: CampusInfoItem[];
  programs: BkServiceProgramItem[];
  onAddRequest: (payload: Omit<CounselingRequestItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateRequest: (id: string, patch: Partial<CounselingRequestItem>) => Promise<void>;
  onDeleteRequest: (id: string) => Promise<void>;
  onAddNote: (payload: Omit<CounselingNoteItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateNote: (id: string, patch: Partial<CounselingNoteItem>) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onAddCampus: (payload: Omit<CampusInfoItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateCampus: (id: string, patch: Partial<CampusInfoItem>) => Promise<void>;
  onDeleteCampus: (id: string) => Promise<void>;
  onAddProgram: (payload: Omit<BkServiceProgramItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateProgram: (id: string, patch: Partial<BkServiceProgramItem>) => Promise<void>;
  onDeleteProgram: (id: string) => Promise<void>;
  onOpenStudentProfile?: (studentName: string) => void;
}

type BkTab = 'pengajuan' | 'kampus' | 'catatan' | 'program';

const COUNSELING_CATEGORIES: CounselingCategory[] = [
  'Akademik & Belajar',
  'Karier & Studi Lanjut',
  'Pribadi & Sosial',
  'Keluarga & Komunikasi',
  'Karakter & Ibadah',
];

const SERVICE_TYPES: CounselingServiceType[] = [
  'Konseling Individual',
  'Bimbingan Karier & PTN',
  'Konseling Kelompok',
  'Home Visit / Wali Murid',
  'Mediasi',
];

const CAMPUS_TYPES: CampusType[] = ['PTN', 'PTS', 'Kedinasan', 'PTKIN / UIN', 'Luar Negeri'];

const PTN_GOVERNANCE_OPTIONS: PtnGovernanceType[] = [
  'PTN Badan Hukum',
  'PTN BLU',
  'PTN Satker',
];

const BK_PROGRAM_TYPES: BkProgramType[] = [
  'Layanan Karier & SNBP',
  'Psikotes & Minat Bakat',
  'Bimbingan Belajar',
  'Parenting & Wali Murid',
  'Jadwal Konselor',
];

const TIME_SLOTS = [
  '08:00 - 08:45 WIB',
  '09:30 - 10:15 WIB',
  '10:30 - 11:15 WIB',
  '13:00 - 13:45 WIB',
  '14:00 - 14:45 WIB',
];

const COUNSELOR_PROFILES = [
  {
    nama: 'Ibu Nadia Rahmawati, S.Psi., M.Pd.',
    peran: 'Koordinator Guru BK & Konselor Karier PTN',
    jadwal: 'Senin–Jumat · 08:00 - 15:30 WIB',
    noWa: '0812-8830-4510',
  },
  {
    nama: 'Ustadz Ahmad Fauzi, S.Pd.I., M.Ag.',
    peran: 'Konselor Pembinaan Karakter, Adab & Keluarga',
    jadwal: 'Senin, Rabu, Jumat · 09:00 - 15:00 WIB',
    noWa: '0813-7741-2290',
  },
];

function buildWhatsAppHref(rawPhone: string, text: string): string {
  const digits = rawPhone.replace(/[^\d]/g, '');
  if (!digits) return '#';
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function BimbinganKonselingView({
  schoolName,
  selectedPeriod,
  role,
  students,
  teachers,
  alumni,
  requests,
  notes,
  campuses,
  programs,
  onAddRequest,
  onUpdateRequest,
  onDeleteRequest,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onAddCampus,
  onUpdateCampus,
  onDeleteCampus,
  onAddProgram,
  onUpdateProgram,
  onDeleteProgram,
  onOpenStudentProfile,
}: BimbinganKonselingViewProps) {
  const canManage = role === 'admin' || role === 'guru';
  const isStudentView = role === 'siswa';

  const [activeTab, setActiveTab] = useState<BkTab>('pengajuan');
  const effectiveTab: BkTab = isStudentView && activeTab === 'catatan' ? 'pengajuan' : activeTab;
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'request'; id: string; label: string }
    | { kind: 'note'; id: string; label: string }
    | { kind: 'campus'; id: string; label: string }
    | { kind: 'program'; id: string; label: string }
    | null
  >(null);

  // Filters
  const [requestStatusFilter, setRequestStatusFilter] = useState<'Semua' | CounselingRequestStatus>(
    'Semua'
  );
  const [campusTypeFilter, setCampusTypeFilter] = useState<'Semua' | CampusType>('Semua');
  const [noteStatusFilter, setNoteStatusFilter] = useState<'Semua' | CounselingNoteStatus>('Semua');
  const [noteCategoryFilter, setNoteCategoryFilter] = useState<'Semua' | CounselingCategory>(
    'Semua'
  );

  // Student consultation request form
  const todayStr = new Date().toISOString().slice(0, 10);
  const [showRequestForm, setShowRequestForm] = useState(role === 'siswa');
  const [reqForm, setReqForm] = useState({
    namaSiswa: '',
    kelas: '12 IPA 1',
    noWaSiswa: '',
    topik: 'Karier & Studi Lanjut' as CounselingCategory,
    judulKeluhan: '',
    uraianSingkat: '',
    konselorTujuan: COUNSELOR_PROFILES[0].nama,
    tanggalPilihan: todayStr,
    jamPilihan: TIME_SLOTS[1],
    modeLayanan: 'Tatap Muka (Ruang BK)' as CounselingMode,
    urgensi: 'Normal' as CounselingUrgency,
  });

  // Schedule/Reply modal for Guru BK on a request
  const [schedulingRequest, setSchedulingRequest] = useState<CounselingRequestItem | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState({
    status: 'Dijadwalkan' as CounselingRequestStatus,
    tanggalPilihan: '',
    jamPilihan: '',
    lokasiAtauLink: '',
    catatanKonselor: '',
  });

  // Counseling note form (Guru/Admin)
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteForm, setNoteForm] = useState({
    kode: '',
    tanggal: todayStr,
    namaSiswa: '',
    kelas: '12 IPA 1',
    kategori: 'Karier & Studi Lanjut' as CounselingCategory,
    jenisLayanan: 'Konseling Individual' as CounselingServiceType,
    konselor: COUNSELOR_PROFILES[0].nama,
    keluhanUtama: '',
    ringkasanSesi: '',
    tindakLanjut: '',
    rekomendasiKampus: '',
    status: 'Pemantauan' as CounselingNoteStatus,
    terkaitPengajuanId: '',
  });

  // Campus form (Guru/Admin)
  const [showCampusForm, setShowCampusForm] = useState(false);
  const [editingCampusId, setEditingCampusId] = useState<string | null>(null);
  const [campusForm, setCampusForm] = useState({
    kode: '',
    namaKampus: '',
    singkatan: '',
    jenis: 'PTN' as CampusType,
    statusPtn: 'PTN Satker' as '' | PtnGovernanceType,
    kotaProvinsi: '',
    akreditasi: 'Unggul',
    jalurMasuk: 'SNBP, SNBT, Mandiri',
    prodiUnggulan: '',
    infoBeasiswa: '',
    kuotaPassingInfo: '',
    kontakPmb: '',
    websiteUrl: '',
    catatanBk: '',
  });

  // BK Program form (Guru/Admin)
  const [showProgramForm, setShowProgramForm] = useState(false);
  const [programForm, setProgramForm] = useState({
    judul: '',
    jenis: 'Layanan Karier & SNBP' as BkProgramType,
    sasaran: 'Seluruh Siswa Kelas XII',
    tanggalAtauJadwal: '',
    penanggungJawab: COUNSELOR_PROFILES[0].nama,
    lokasi: 'Ruang Konseling BK',
    deskripsi: '',
    status: 'Terjadwal' as 'Aktif' | 'Terjadwal' | 'Selesai',
  });

  const counselorChoices = useMemo(() => {
    const names = new Set(COUNSELOR_PROFILES.map((c) => c.nama));
    for (const t of teachers) {
      if (
        t.jabatan.toLowerCase().includes('bk') ||
        t.jabatan.toLowerCase().includes('konseling') ||
        t.bidang.toLowerCase().includes('bk') ||
        t.bidang.toLowerCase().includes('karakter')
      ) {
        names.add(t.nama);
      }
    }
    return Array.from(names);
  }, [teachers]);

  const classOptions = useMemo(() => {
    const set = new Set([
      '10 X',
      '10 Y',
      '10 Z',
      '11 IPA 1',
      '11 IPA 2',
      '11 IPS',
      '12 IPA 1',
      '12 IPA 2',
      '12 IPS',
    ]);
    for (const s of students) {
      if (s.kelas) set.add(s.kelas);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [students]);

  const scopedRequests = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.tahunAjaran === selectedPeriod.tahunAjaran && r.semester === selectedPeriod.semester
      ),
    [requests, selectedPeriod]
  );

  const scopedNotes = useMemo(
    () =>
      notes.filter(
        (n) =>
          n.tahunAjaran === selectedPeriod.tahunAjaran && n.semester === selectedPeriod.semester
      ),
    [notes, selectedPeriod]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedRequests
      .filter((r) => (requestStatusFilter === 'Semua' ? true : r.status === requestStatusFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.kode.toLowerCase().includes(q) ||
          r.namaSiswa.toLowerCase().includes(q) ||
          r.kelas.toLowerCase().includes(q) ||
          r.topik.toLowerCase().includes(q) ||
          r.judulKeluhan.toLowerCase().includes(q) ||
          r.konselorTujuan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [scopedRequests, requestStatusFilter, search]);

  const filteredCampuses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campuses
      .filter((c) => (campusTypeFilter === 'Semua' ? true : c.jenis === campusTypeFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.namaKampus.toLowerCase().includes(q) ||
          c.singkatan.toLowerCase().includes(q) ||
          (c.statusPtn || '').toLowerCase().includes(q) ||
          c.kotaProvinsi.toLowerCase().includes(q) ||
          c.prodiUnggulan.toLowerCase().includes(q) ||
          c.jalurMasuk.toLowerCase().includes(q) ||
          c.infoBeasiswa.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
  }, [campuses, campusTypeFilter, search]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedNotes
      .filter((n) => (noteStatusFilter === 'Semua' ? true : n.status === noteStatusFilter))
      .filter((n) => (noteCategoryFilter === 'Semua' ? true : n.kategori === noteCategoryFilter))
      .filter((n) => {
        if (!q) return true;
        return (
          n.kode.toLowerCase().includes(q) ||
          n.namaSiswa.toLowerCase().includes(q) ||
          n.kelas.toLowerCase().includes(q) ||
          n.keluhanUtama.toLowerCase().includes(q) ||
          n.ringkasanSesi.toLowerCase().includes(q) ||
          n.tindakLanjut.toLowerCase().includes(q) ||
          (n.rekomendasiKampus || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [scopedNotes, noteStatusFilter, noteCategoryFilter, search]);

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return programs.filter((p) => {
      if (!q) return true;
      return (
        p.judul.toLowerCase().includes(q) ||
        p.jenis.toLowerCase().includes(q) ||
        p.sasaran.toLowerCase().includes(q) ||
        p.penanggungJawab.toLowerCase().includes(q) ||
        p.deskripsi.toLowerCase().includes(q)
      );
    });
  }, [programs, search]);

  const alumniCountByCampus = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of campuses) {
      const fullKey = c.namaKampus.toLowerCase();
      const shortKey = c.singkatan.toLowerCase();
      const count = alumni.filter((al) => {
        const k = al.kampus.toLowerCase();
        return k.includes(fullKey) || (shortKey.length >= 2 && k.includes(shortKey));
      }).length;
      map.set(c.id, count);
    }
    return map;
  }, [campuses, alumni]);

  const summary = useMemo(() => {
    const menunggu = scopedRequests.filter((r) => r.status === 'Menunggu Konfirmasi').length;
    const terjadwal = scopedRequests.filter((r) => r.status === 'Dijadwalkan').length;
    const catatanAktif = scopedNotes.filter((n) => n.status !== 'Tuntas').length;
    return {
      totalPengajuan: scopedRequests.length,
      menunggu,
      terjadwal,
      totalKampus: campuses.length,
      totalCatatan: scopedNotes.length,
      catatanAktif,
    };
  }, [scopedRequests, scopedNotes, campuses]);

  function handleStudentNameChange(name: string) {
    const matched = students.find(
      (s) => s.nama.trim().toLowerCase() === name.trim().toLowerCase()
    );
    setReqForm((prev) => ({
      ...prev,
      namaSiswa: name,
      kelas: matched ? matched.kelas : prev.kelas,
    }));
  }

  function handleNoteStudentNameChange(name: string) {
    const matched = students.find(
      (s) => s.nama.trim().toLowerCase() === name.trim().toLowerCase()
    );
    setNoteForm((prev) => ({
      ...prev,
      namaSiswa: name,
      kelas: matched ? matched.kelas : prev.kelas,
    }));
  }

  async function handleSubmitRequest(e: FormEvent) {
    e.preventDefault();
    if (!reqForm.namaSiswa.trim() || !reqForm.judulKeluhan.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const nextCode = `AJU-BK-${String(requests.length + 1).padStart(2, '0')}`;
      await onAddRequest({
        kode: nextCode,
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        namaSiswa: reqForm.namaSiswa.trim(),
        kelas: reqForm.kelas,
        noWaSiswa: reqForm.noWaSiswa.trim(),
        topik: reqForm.topik,
        judulKeluhan: reqForm.judulKeluhan.trim(),
        uraianSingkat: reqForm.uraianSingkat.trim(),
        konselorTujuan: reqForm.konselorTujuan,
        tanggalPilihan: reqForm.tanggalPilihan,
        jamPilihan: reqForm.jamPilihan,
        modeLayanan: reqForm.modeLayanan,
        urgensi: reqForm.urgensi,
        status: 'Menunggu Konfirmasi',
      });
      setReqForm((prev) => ({
        ...prev,
        judulKeluhan: '',
        uraianSingkat: '',
      }));
      if (!isStudentView) {
        setShowRequestForm(false);
      }
      setFeedback({
        type: 'ok',
        text: 'Pengajuan konsultasi BK berhasil dikirim. Guru BK akan mengonfirmasi jadwal sesi Anda.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim pengajuan konsultasi.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function openScheduleModal(req: CounselingRequestItem) {
    setSchedulingRequest(req);
    setScheduleDraft({
      status: req.status === 'Menunggu Konfirmasi' ? 'Dijadwalkan' : req.status,
      tanggalPilihan: req.tanggalPilihan,
      jamPilihan: req.jamPilihan,
      lokasiAtauLink:
        req.lokasiAtauLink ||
        (req.modeLayanan === 'Daring (Video / WA)'
          ? 'https://meet.google.com/'
          : 'Ruang Konseling BK Lt. 1'),
      catatanKonselor: req.catatanKonselor || '',
    });
  }

  async function handleSaveSchedule(e: FormEvent) {
    e.preventDefault();
    if (!schedulingRequest) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onUpdateRequest(schedulingRequest.id, scheduleDraft);
      setSchedulingRequest(null);
      setFeedback({ type: 'ok', text: 'Status dan jadwal konsultasi berhasil diperbarui.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui jadwal konsultasi.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleConvertRequestToNote(req: CounselingRequestItem) {
    const year = new Date().getFullYear();
    setEditingNoteId(null);
    setNoteForm({
      kode: `BK-${year}-${String(notes.length + 1).padStart(2, '0')}`,
      tanggal: req.tanggalPilihan || todayStr,
      namaSiswa: req.namaSiswa,
      kelas: req.kelas,
      kategori: req.topik,
      jenisLayanan:
        req.topik === 'Karier & Studi Lanjut' ? 'Bimbingan Karier & PTN' : 'Konseling Individual',
      konselor: req.konselorTujuan,
      keluhanUtama: req.judulKeluhan,
      ringkasanSesi: req.uraianSingkat || '',
      tindakLanjut: req.catatanKonselor || '',
      rekomendasiKampus: '',
      status: 'Pemantauan',
      terkaitPengajuanId: req.id,
    });
    setActiveTab('catatan');
    setShowNoteForm(true);
  }

  function openEditNote(note: CounselingNoteItem) {
    setEditingNoteId(note.id);
    setNoteForm({
      kode: note.kode,
      tanggal: note.tanggal,
      namaSiswa: note.namaSiswa,
      kelas: note.kelas,
      kategori: note.kategori,
      jenisLayanan: note.jenisLayanan,
      konselor: note.konselor,
      keluhanUtama: note.keluhanUtama,
      ringkasanSesi: note.ringkasanSesi,
      tindakLanjut: note.tindakLanjut,
      rekomendasiKampus: note.rekomendasiKampus || '',
      status: note.status,
      terkaitPengajuanId: note.terkaitPengajuanId || '',
    });
    setShowNoteForm(true);
  }

  async function handleSaveNote(e: FormEvent) {
    e.preventDefault();
    if (!noteForm.namaSiswa.trim() || !noteForm.keluhanUtama.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const year = new Date().getFullYear();
      const payload = {
        kode: noteForm.kode.trim() || `BK-${year}-${String(notes.length + 1).padStart(2, '0')}`,
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        tanggal: noteForm.tanggal || todayStr,
        namaSiswa: noteForm.namaSiswa.trim(),
        kelas: noteForm.kelas,
        kategori: noteForm.kategori,
        jenisLayanan: noteForm.jenisLayanan,
        konselor: noteForm.konselor,
        keluhanUtama: noteForm.keluhanUtama.trim(),
        ringkasanSesi: noteForm.ringkasanSesi.trim(),
        tindakLanjut: noteForm.tindakLanjut.trim(),
        rekomendasiKampus: noteForm.rekomendasiKampus.trim(),
        status: noteForm.status,
        ...(noteForm.terkaitPengajuanId ? { terkaitPengajuanId: noteForm.terkaitPengajuanId } : {}),
      };
      if (editingNoteId) {
        await onUpdateNote(editingNoteId, payload);
        setFeedback({ type: 'ok', text: 'Catatan konsultasi BK diperbarui.' });
      } else {
        await onAddNote(payload);
        if (noteForm.terkaitPengajuanId) {
          await onUpdateRequest(noteForm.terkaitPengajuanId, { status: 'Selesai' });
        }
        setFeedback({ type: 'ok', text: 'Catatan konsultasi BK berhasil disimpan.' });
      }
      setShowNoteForm(false);
      setEditingNoteId(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan catatan konsultasi.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function openNewCampusForm() {
    setEditingCampusId(null);
    setCampusForm({
      kode: `PT-${String(campuses.length + 1).padStart(2, '0')}`,
      namaKampus: '',
      singkatan: '',
      jenis: 'PTN',
      statusPtn: 'PTN Satker',
      kotaProvinsi: '',
      akreditasi: 'Unggul',
      jalurMasuk: 'SNBP, SNBT, Mandiri',
      prodiUnggulan: '',
      infoBeasiswa: '',
      kuotaPassingInfo: '',
      kontakPmb: '',
      websiteUrl: '',
      catatanBk: '',
    });
    setShowCampusForm(true);
  }

  function openEditCampus(campus: CampusInfoItem) {
    setEditingCampusId(campus.id);
    setCampusForm({
      kode: campus.kode,
      namaKampus: campus.namaKampus,
      singkatan: campus.singkatan,
      jenis: campus.jenis,
      statusPtn: campus.jenis === 'PTN' ? campus.statusPtn || '' : '',
      kotaProvinsi: campus.kotaProvinsi,
      akreditasi: campus.akreditasi,
      jalurMasuk: campus.jalurMasuk,
      prodiUnggulan: campus.prodiUnggulan,
      infoBeasiswa: campus.infoBeasiswa,
      kuotaPassingInfo: campus.kuotaPassingInfo,
      kontakPmb: campus.kontakPmb || '',
      websiteUrl: campus.websiteUrl || '',
      catatanBk: campus.catatanBk || '',
    });
    setShowCampusForm(true);
  }

  async function handleSaveCampus(e: FormEvent) {
    e.preventDefault();
    if (!campusForm.namaKampus.trim() || !campusForm.prodiUnggulan.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const payload = {
        kode: campusForm.kode.trim() || `PT-${String(campuses.length + 1).padStart(2, '0')}`,
        namaKampus: campusForm.namaKampus.trim(),
        singkatan: campusForm.singkatan.trim() || campusForm.namaKampus.trim().slice(0, 10),
        jenis: campusForm.jenis,
        statusPtn: campusForm.jenis === 'PTN' ? campusForm.statusPtn || undefined : undefined,
        kotaProvinsi: campusForm.kotaProvinsi.trim() || 'Indonesia',
        akreditasi: campusForm.akreditasi.trim() || 'Unggul',
        jalurMasuk: campusForm.jalurMasuk.trim() || 'SNBP, SNBT, Mandiri',
        prodiUnggulan: campusForm.prodiUnggulan.trim(),
        infoBeasiswa: campusForm.infoBeasiswa.trim(),
        kuotaPassingInfo: campusForm.kuotaPassingInfo.trim(),
        kontakPmb: campusForm.kontakPmb.trim(),
        websiteUrl: campusForm.websiteUrl.trim(),
        catatanBk: campusForm.catatanBk.trim(),
      };
      if (editingCampusId) {
        await onUpdateCampus(editingCampusId, payload);
        setFeedback({ type: 'ok', text: 'Data kampus berhasil diperbarui.' });
      } else {
        await onAddCampus(payload);
        setFeedback({ type: 'ok', text: 'Data kampus baru berhasil ditambahkan ke direktori BK.' });
      }
      setShowCampusForm(false);
      setEditingCampusId(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data kampus.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveProgram(e: FormEvent) {
    e.preventDefault();
    if (!programForm.judul.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onAddProgram({
        kode: `PRG-BK-${String(programs.length + 1).padStart(2, '0')}`,
        judul: programForm.judul.trim(),
        jenis: programForm.jenis,
        sasaran: programForm.sasaran.trim() || 'Seluruh Siswa',
        tanggalAtauJadwal: programForm.tanggalAtauJadwal.trim() || 'Terjadwal',
        penanggungJawab: programForm.penanggungJawab,
        lokasi: programForm.lokasi.trim() || 'Ruang BK / Aula',
        deskripsi: programForm.deskripsi.trim(),
        status: programForm.status,
      });
      setProgramForm({
        judul: '',
        jenis: 'Layanan Karier & SNBP',
        sasaran: 'Seluruh Siswa Kelas XII',
        tanggalAtauJadwal: '',
        penanggungJawab: COUNSELOR_PROFILES[0].nama,
        lokasi: 'Ruang Konseling BK',
        deskripsi: '',
        status: 'Terjadwal',
      });
      setShowProgramForm(false);
      setFeedback({ type: 'ok', text: 'Agenda program layanan BK berhasil ditambahkan.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan program BK.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleConsultCampus(campus: CampusInfoItem) {
    setActiveTab('pengajuan');
    setShowRequestForm(true);
    setReqForm((prev) => ({
      ...prev,
      topik: 'Karier & Studi Lanjut',
      judulKeluhan: `Konsultasi Peluang Masuk & Pemilihan Prodi di ${campus.namaKampus} (${campus.singkatan})`,
      uraianSingkat: `Ingin berkonsultasi mengenai jalur ${campus.jalurMasuk}, syarat nilai rapor/UTBK, serta peluang beasiswa di ${campus.namaKampus}.`,
    }));
  }

  async function handleConfirmDelete() {
    if (!canManage || !pendingDelete) return;
    setConfirmBusy(true);
    try {
      if (pendingDelete.kind === 'request') {
        await onDeleteRequest(pendingDelete.id);
      } else if (pendingDelete.kind === 'note') {
        await onDeleteNote(pendingDelete.id);
      } else if (pendingDelete.kind === 'campus') {
        await onDeleteCampus(pendingDelete.id);
      } else {
        await onDeleteProgram(pendingDelete.id);
      }
      setFeedback({ type: 'ok', text: `${pendingDelete.label} berhasil dihapus.` });
      setPendingDelete(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus data BK.',
      });
    } finally {
      setConfirmBusy(false);
    }
  }

  function handleExportActiveTabCsv() {
    if (effectiveTab === 'kampus') {
      const csv = buildConfidentialCsv(
        [
          'Kode',
          'Nama Kampus',
          'Singkatan',
          'Jenis',
          'Kota/Provinsi',
          'Akreditasi',
          'Jalur Masuk',
          'Prodi Unggulan',
          'Beasiswa',
          'Info Nilai/Keketatan',
          'Website',
        ],
        filteredCampuses.map((c) => [
          c.kode,
          c.namaKampus,
          c.singkatan,
          c.jenis,
          c.kotaProvinsi,
          c.akreditasi,
          c.jalurMasuk,
          c.prodiUnggulan,
          c.infoBeasiswa,
          c.kuotaPassingInfo,
          getSafeExternalUrl(c.websiteUrl) || '',
        ]),
        { moduleName: 'Direktori Kampus BK' }
      );
      triggerFileDownload(
        csv,
        `data-kampus-bk-${new Date().toISOString().slice(0, 10)}.csv`,
        'text/csv;charset=utf-8;'
      );
      return;
    }

    if (effectiveTab === 'program') {
      const csv = buildConfidentialCsv(
        ['Kode', 'Judul Program', 'Jenis', 'Sasaran', 'Jadwal', 'Lokasi', 'Penanggung Jawab', 'Status'],
        filteredPrograms.map((p) => [
          p.kode,
          p.judul,
          p.jenis,
          p.sasaran,
          p.tanggalAtauJadwal,
          p.lokasi,
          p.penanggungJawab,
          p.status,
        ]),
        {
          moduleName: 'Program & Layanan BK',
          periodLabel: `TA ${selectedPeriod.tahunAjaran} · Semester ${selectedPeriod.semester}`,
        }
      );
      triggerFileDownload(
        csv,
        `program-layanan-bk-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
        'text/csv;charset=utf-8;'
      );
      return;
    }

    if (effectiveTab === 'catatan') {
      if (!canManage) return;
      const csv = buildConfidentialCsv(
        [
          'Kode',
          'Tanggal',
          'Nama Siswa',
          'Kelas',
          'Kategori',
          'Jenis Layanan',
          'Konselor',
          'Topik Utama',
          'Ringkasan Sesi',
          'Tindak Lanjut',
          'Rekomendasi Kampus',
          'Status',
        ],
        filteredNotes.map((n) => [
          n.kode,
          n.tanggal,
          n.namaSiswa,
          n.kelas,
          n.kategori,
          n.jenisLayanan,
          n.konselor,
          n.keluhanUtama,
          n.ringkasanSesi,
          n.tindakLanjut,
          n.rekomendasiKampus || '',
          n.status,
        ]),
        {
          moduleName: 'Catatan Konsultasi BK',
          periodLabel: `TA ${selectedPeriod.tahunAjaran} · Semester ${selectedPeriod.semester}`,
        }
      );
      triggerFileDownload(
        csv,
        `catatan-konsultasi-bk-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
        'text/csv;charset=utf-8;'
      );
      return;
    }

    if (!canManage) return;
    const csv = buildConfidentialCsv(
      [
        'Kode',
        'Tanggal Pilihan',
        'Jam',
        'Nama Siswa',
        'Kelas',
        'Topik',
        'Judul Konsultasi',
        'Konselor Tujuan',
        'Mode',
        'Urgensi',
        'Status',
        'Catatan Konselor',
      ],
      filteredRequests.map((r) => [
        r.kode,
        r.tanggalPilihan,
        r.jamPilihan,
        r.namaSiswa,
        r.kelas,
        r.topik,
        r.judulKeluhan,
        r.konselorTujuan,
        r.modeLayanan,
        r.urgensi,
        r.status,
        r.catatanKonselor || '',
      ]),
      {
        moduleName: 'Pengajuan Konsultasi BK',
        periodLabel: `TA ${selectedPeriod.tahunAjaran} · Semester ${selectedPeriod.semester}`,
      }
    );
    triggerFileDownload(
      csv,
      `pengajuan-konsultasi-bk-${selectedPeriod.tahunAjaran.replace('/', '-')}.csv`,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Bimbingan Konseling (BK)
          </h1>
          <p className="mt-1 text-sm text-[#6B675F] dark:text-[#A09C92]">
            {isStudentView
              ? 'Formulir pengajuan konsultasi siswa, direktori perguruan tinggi & beasiswa, serta program layanan Bimbingan Konseling.'
              : 'Pengajuan konsultasi siswa, direktori perguruan tinggi & beasiswa, catatan sesi konseling, dan program layanan BK.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('pengajuan');
              setShowRequestForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajukan Konsultasi
          </button>
          {(effectiveTab === 'kampus' ||
            effectiveTab === 'program' ||
            (canManage && (effectiveTab === 'pengajuan' || effectiveTab === 'catatan'))) && (
            <>
              <button
                type="button"
                onClick={handleExportActiveTabCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>
              <button
                type="button"
                onClick={() => triggerSafeA4Print({ orientation: 'landscape' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print Letterhead */}
      <div className="hidden print:block border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">{schoolName}</p>
        <h2 className="mt-0.5 text-lg font-bold uppercase text-[#1C1B18] dark:text-[#F3F2EE]">
          Laporan Layanan Bimbingan Konseling · TA {selectedPeriod.tahunAjaran} ({selectedPeriod.semester})
        </h2>
      </div>

      {/* Summary Strip */}
      {isStudentView ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('pengajuan')}
            className={`rounded-lg border p-4 text-left transition-colors ${
              effectiveTab === 'pengajuan'
                ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-white dark:bg-[#1B1B18]'
                : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:border-[#D6D3CB] dark:hover:border-[#4A4740]'
            }`}
          >
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Layanan Konseling</p>
            <p className="mt-1 text-base font-bold text-[#1C1B18] dark:text-[#F3F2EE]">Formulir Konsultasi BK</p>
            <p className="mt-1 text-[11px] text-teal-700 dark:text-teal-400">Tatap muka Ruang BK atau daring</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('kampus')}
            className={`rounded-lg border p-4 text-left transition-colors ${
              effectiveTab === 'kampus'
                ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-white dark:bg-[#1B1B18]'
                : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:border-[#D6D3CB] dark:hover:border-[#4A4740]'
            }`}
          >
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Direktori Kampus</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {summary.totalKampus}
            </p>
            <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">PTN, Kedinasan &amp; Luar Negeri</p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('program')}
            className={`rounded-lg border p-4 text-left transition-colors ${
              effectiveTab === 'program'
                ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-white dark:bg-[#1B1B18]'
                : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:border-[#D6D3CB] dark:hover:border-[#4A4740]'
            }`}
          >
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Program &amp; Layanan BK</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {programs.length}
            </p>
            <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Agenda karier, psikotes &amp; konselor</p>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
          <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Pengajuan Masuk</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {summary.totalPengajuan}
            </p>
            <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">
              {summary.menunggu} menunggu konfirmasi
            </p>
          </div>

          <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Sesi Terjadwal</p>
            <p className="mt-1 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
              {summary.terjadwal}
            </p>
            <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">Tatap muka &amp; daring</p>
          </div>

          <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Direktori Kampus</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {summary.totalKampus}
            </p>
            <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">PTN, Kedinasan &amp; Luar Negeri</p>
          </div>

          <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4">
            <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
              {canManage ? 'Catatan Konseling' : 'Layanan & Program BK'}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
              {canManage ? summary.totalCatatan : programs.length}
            </p>
            <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
              {canManage ? `${summary.catatanAktif} dalam pemantauan` : 'Agenda karier & psikotes'}
            </p>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium print:hidden ${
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

      {/* Navigation Tabs + Global Search */}
      <section className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 space-y-3 print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('pengajuan')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                effectiveTab === 'pengajuan'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              {isStudentView ? 'Formulir Konsultasi' : 'Pengajuan Konsultasi'}
              {!isStudentView && (
                <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  ({scopedRequests.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('kampus')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                effectiveTab === 'kampus'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Data Kampus
              <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                ({campuses.length})
              </span>
            </button>

            {!isStudentView && (
              <button
                type="button"
                onClick={() => setActiveTab('catatan')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  effectiveTab === 'catatan'
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Catatan Konsultasi
                {canManage && (
                  <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                    ({scopedNotes.length})
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('program')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                effectiveTab === 'program'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Program &amp; Layanan BK
            </button>
          </div>

          {(!isStudentView || effectiveTab !== 'pengajuan') && (
            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  effectiveTab === 'kampus'
                    ? 'Cari kampus, prodi, jalur, kota...'
                    : effectiveTab === 'catatan'
                      ? 'Cari siswa, kode BK, tindak lanjut...'
                      : 'Cari program, sasaran, atau konselor...'
                }
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-2 pl-8 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>
          )}
        </div>
      </section>

      {/* TAB 1: PENGAJUAN KONSULTASI SISWA */}
      {effectiveTab === 'pengajuan' && (
        <div className="space-y-5">
          {(isStudentView || showRequestForm) && (
            <form
              onSubmit={handleSubmitRequest}
              className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Formulir Pengajuan Konsultasi BK
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                    Siswa dapat memilih konselor, topik, jadwal, dan mode layanan (tatap muka Ruang BK atau daring).
                  </p>
                </div>
                {!isStudentView && (
                  <button
                    type="button"
                    onClick={() => setShowRequestForm(false)}
                    className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    aria-label="Tutup form"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Nama Lengkap Siswa *
                  </label>
                  <input
                    type="text"
                    required
                    list="bk-students-datalist"
                    value={reqForm.namaSiswa}
                    onChange={(e) => handleStudentNameChange(e.target.value)}
                    placeholder="Ketik atau pilih nama siswa"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                  <datalist id="bk-students-datalist">
                    {students.map((s) => (
                      <option key={s.id} value={s.nama}>
                        {s.kelas}
                      </option>
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kelas *</label>
                  <select
                    value={reqForm.kelas}
                    onChange={(e) => setReqForm((p) => ({ ...p, kelas: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    {classOptions.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Nomor WA (Opsional)
                  </label>
                  <input
                    type="text"
                    value={reqForm.noWaSiswa}
                    onChange={(e) => setReqForm((p) => ({ ...p, noWaSiswa: e.target.value }))}
                    placeholder="08xx-xxxx-xxxx"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Kategori / Bidang Konsultasi *
                  </label>
                  <select
                    value={reqForm.topik}
                    onChange={(e) =>
                      setReqForm((p) => ({ ...p, topik: e.target.value as CounselingCategory }))
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    {COUNSELING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Guru BK Tujuan *
                  </label>
                  <select
                    value={reqForm.konselorTujuan}
                    onChange={(e) =>
                      setReqForm((p) => ({ ...p, konselorTujuan: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    {counselorChoices.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Mode Konsultasi
                  </label>
                  <select
                    value={reqForm.modeLayanan}
                    onChange={(e) =>
                      setReqForm((p) => ({ ...p, modeLayanan: e.target.value as CounselingMode }))
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    <option value="Tatap Muka (Ruang BK)">Tatap Muka (Ruang BK)</option>
                    <option value="Daring (Video / WA)">Daring (Video / WA)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Tanggal Pilihan *
                  </label>
                  <input
                    type="date"
                    required
                    value={reqForm.tanggalPilihan}
                    onChange={(e) =>
                      setReqForm((p) => ({ ...p, tanggalPilihan: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Sesi Waktu</label>
                  <select
                    value={reqForm.jamPilihan}
                    onChange={(e) => setReqForm((p) => ({ ...p, jamPilihan: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Tingkat Urgensi
                  </label>
                  <select
                    value={reqForm.urgensi}
                    onChange={(e) =>
                      setReqForm((p) => ({ ...p, urgensi: e.target.value as CounselingUrgency }))
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Prioritas">Prioritas</option>
                    <option value="Mendesak">Mendesak (Butuh Segera)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Judul / Topik Utama Konsultasi *
                </label>
                <input
                  type="text"
                  required
                  value={reqForm.judulKeluhan}
                  onChange={(e) => setReqForm((p) => ({ ...p, judulKeluhan: e.target.value }))}
                  placeholder="Contoh: Rasionalisasi pilihan jurusan SNBP atau strategi manajemen waktu belajar"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Uraian Singkat (Bersifat Rahasia untuk Guru BK)
                </label>
                <textarea
                  rows={3}
                  value={reqForm.uraianSingkat}
                  onChange={(e) => setReqForm((p) => ({ ...p, uraianSingkat: e.target.value }))}
                  placeholder="Ceritakan konteks singkat atau hal yang ingin didiskusikan bersama konselor..."
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  Seluruh materi konsultasi dilindungi asas kerahasiaan Bimbingan Konseling sekolah.
                </p>
                <div className="flex items-center gap-2">
                  {!isStudentView && (
                    <button
                      type="button"
                      onClick={() => setShowRequestForm(false)}
                      className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      Batal
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submitting ? 'Mengirim...' : 'Kirim Pengajuan Konsultasi'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {!isStudentView && (
            <>
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
                  {(
                    ['Semua', 'Menunggu Konfirmasi', 'Dijadwalkan', 'Selesai', 'Dibatalkan'] as const
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRequestStatusFilter(st)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        requestStatusFilter === st
                          ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                          : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {!showRequestForm && (
                  <button
                    type="button"
                    onClick={() => setShowRequestForm(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Buat Pengajuan Baru
                  </button>
                )}
              </div>

              {/* Requests Table */}
              <section className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
            {filteredRequests.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Belum ada pengajuan konsultasi pada filter ini
                </p>
                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Klik tombol Ajukan Konsultasi untuk menjadwalkan sesi bersama Guru BK.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                      <th className="px-4 py-3 whitespace-nowrap">Kode &amp; Jadwal</th>
                      <th className="px-4 py-3 whitespace-nowrap">Siswa &amp; Kelas</th>
                      <th className="px-4 py-3">Topik &amp; Agenda Konsultasi</th>
                      <th className="px-4 py-3 whitespace-nowrap">Konselor &amp; Mode</th>
                      <th className="px-4 py-3 whitespace-nowrap">Status &amp; Tanggapan</th>
                      {canManage && (
                        <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">Aksi</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                    {filteredRequests.map((req) => (
                      <tr key={req.id} className="transition-colors hover:bg-[#FAF9F7]/70">
                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                            {req.kode}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                            {req.tanggalPilihan}
                          </p>
                          <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {req.jamPilihan}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          {canManage && onOpenStudentProfile ? (
                            <button
                              type="button"
                              onClick={() => onOpenStudentProfile(req.namaSiswa)}
                              className="inline-flex items-center gap-1 font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:text-teal-700 dark:hover:text-teal-300 hover:underline text-left"
                            >
                              {req.namaSiswa}
                              <ContactRound className="h-3 w-3 text-[#6B675F] dark:text-[#A09C92]" />
                            </button>
                          ) : (
                            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{req.namaSiswa}</p>
                          )}
                          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                            {req.kelas}
                            {req.noWaSiswa
                              ? ` · ${canManage ? req.noWaSiswa : maskPhoneNumber(req.noWaSiswa)}`
                              : ''}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top min-w-[240px]">
                          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            {req.topik} · {req.urgensi}
                          </p>
                          <p className="mt-0.5 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{req.judulKeluhan}</p>
                          {req.uraianSingkat && (
                            <p className="mt-1 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                              {canManage
                                ? req.uraianSingkat
                                : 'Rincian pengajuan tersimpan aman untuk ditinjau Guru BK.'}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top whitespace-nowrap">
                          <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{req.konselorTujuan}</p>
                          <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{req.modeLayanan}</p>
                          {req.lokasiAtauLink &&
                            (canManage || req.status === 'Dijadwalkan') &&
                            (() => {
                              const trimmedLoc = req.lokasiAtauLink.trim();
                              const isUrlLike = /^(https?:\/\/|meet\.google\.com|drive\.google\.com)/i.test(trimmedLoc);
                              const safeLocUrl = isUrlLike ? getSafeExternalUrl(trimmedLoc) : '';
                              if (safeLocUrl) {
                                return (
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <a
                                      href={safeLocUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                                    >
                                      Buka Tautan Sesi
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                    <ExternalLinkSecurityIndicator url={trimmedLoc} compact />
                                  </div>
                                );
                              }
                              return (
                                <p className="mt-0.5 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
                                  {req.lokasiAtauLink}
                                </p>
                              );
                            })()}
                        </td>

                        <td className="px-4 py-3 align-top min-w-[180px]">
                          <p
                            className={`font-semibold ${
                              req.status === 'Dijadwalkan'
                                ? 'text-teal-700 dark:text-teal-400'
                                : req.status === 'Selesai'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : req.status === 'Dibatalkan'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {req.status}
                          </p>
                          {req.catatanKonselor && (
                            <p className="mt-1 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                              {req.catatanKonselor}
                            </p>
                          )}
                        </td>

                        {canManage && (
                          <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openScheduleModal(req)}
                                className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                              >
                                <CalendarClock className="h-3 w-3" />
                                Jadwalkan
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConvertRequestToNote(req)}
                                className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Catat hasil sesi ke Catatan Konsultasi"
                              >
                                <ClipboardList className="h-3 w-3" />
                                Catat Sesi
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    kind: 'request',
                                    id: req.id,
                                    label: `Pengajuan konsultasi ${req.namaSiswa}`,
                                  })
                                }
                                className="rounded p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-rose-50 dark:hover:bg-rose-950/65 hover:text-rose-700 dark:hover:text-rose-300"
                                title="Hapus pengajuan"
                                aria-label="Hapus pengajuan"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: DATA KAMPUS */}
      {effectiveTab === 'kampus' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
              {(['Semua', ...CAMPUS_TYPES] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setCampusTypeFilter(type)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    campusTypeFilter === type
                      ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                      : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            {canManage && (
              <button
                type="button"
                onClick={openNewCampusForm}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Data Kampus
              </button>
            )}
          </div>

          {canManage && showCampusForm && (
            <form
              onSubmit={handleSaveCampus}
              className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
            >
              <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
                <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {editingCampusId ? 'Sunting Data Kampus' : 'Tambah Referensi Perguruan Tinggi'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowCampusForm(false);
                    setEditingCampusId(null);
                  }}
                  className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kode Kampus</label>
                  <input
                    type="text"
                    value={campusForm.kode}
                    onChange={(e) => setCampusForm((p) => ({ ...p, kode: e.target.value }))}
                    placeholder="PT-09"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Nama Perguruan Tinggi *
                  </label>
                  <input
                    type="text"
                    required
                    value={campusForm.namaKampus}
                    onChange={(e) => setCampusForm((p) => ({ ...p, namaKampus: e.target.value }))}
                    placeholder="Contoh: Institut Teknologi Sepuluh Nopember"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Singkatan</label>
                  <input
                    type="text"
                    value={campusForm.singkatan}
                    onChange={(e) => setCampusForm((p) => ({ ...p, singkatan: e.target.value }))}
                    placeholder="ITS"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Jenis Kampus</label>
                  <select
                    value={campusForm.jenis}
                    onChange={(e) => {
                      const nextJenis = e.target.value as CampusType;
                      setCampusForm((p) => ({
                        ...p,
                        jenis: nextJenis,
                        statusPtn: nextJenis === 'PTN' ? p.statusPtn || 'PTN Satker' : '',
                      }));
                    }}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    {CAMPUS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {campusForm.jenis === 'PTN' && (
                  <div>
                    <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Jenis PTN</label>
                    <select
                      value={campusForm.statusPtn}
                      onChange={(e) =>
                        setCampusForm((p) => ({
                          ...p,
                          statusPtn: e.target.value as '' | PtnGovernanceType,
                        }))
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                    >
                      <option value="">- Pilih Jenis PTN -</option>
                      {PTN_GOVERNANCE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kota / Provinsi</label>
                  <input
                    type="text"
                    value={campusForm.kotaProvinsi}
                    onChange={(e) => setCampusForm((p) => ({ ...p, kotaProvinsi: e.target.value }))}
                    placeholder="Surabaya, Jawa Timur"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Akreditasi</label>
                  <input
                    type="text"
                    value={campusForm.akreditasi}
                    onChange={(e) => setCampusForm((p) => ({ ...p, akreditasi: e.target.value }))}
                    placeholder="Unggul"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Website PMB (https://...)
                  </label>
                  <input
                    type="url"
                    value={campusForm.websiteUrl}
                    onChange={(e) => setCampusForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                    placeholder="https://www.its.ac.id/admission"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                  {campusForm.websiteUrl.trim() && (
                    <div className="mt-1.5">
                      <ExternalLinkSecurityIndicator url={campusForm.websiteUrl} compact />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Jalur Masuk</label>
                  <input
                    type="text"
                    value={campusForm.jalurMasuk}
                    onChange={(e) => setCampusForm((p) => ({ ...p, jalurMasuk: e.target.value }))}
                    placeholder="SNBP, SNBT, Seleksi Mandiri"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Acuan Rapor / Keketatan
                  </label>
                  <input
                    type="text"
                    value={campusForm.kuotaPassingInfo}
                    onChange={(e) =>
                      setCampusForm((p) => ({ ...p, kuotaPassingInfo: e.target.value }))
                    }
                    placeholder="Rekomendasi rapor >= 87 · UTBK target 650+"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Program Studi Unggulan *
                </label>
                <input
                  type="text"
                  required
                  value={campusForm.prodiUnggulan}
                  onChange={(e) => setCampusForm((p) => ({ ...p, prodiUnggulan: e.target.value }))}
                  placeholder="Teknik Informatika, Teknik Elektro, Arsitektur, Sistem Informasi"
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Info Beasiswa</label>
                  <input
                    type="text"
                    value={campusForm.infoBeasiswa}
                    onChange={(e) => setCampusForm((p) => ({ ...p, infoBeasiswa: e.target.value }))}
                    placeholder="KIP-Kuliah, Beasiswa Prestasi, dll."
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Catatan Konselor BK
                  </label>
                  <input
                    type="text"
                    value={campusForm.catatanBk}
                    onChange={(e) => setCampusForm((p) => ({ ...p, catatanBk: e.target.value }))}
                    placeholder="Saran persiapan portofolio atau syarat khusus"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCampusForm(false);
                    setEditingCampusId(null);
                  }}
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : editingCampusId ? 'Simpan Perubahan' : 'Simpan Kampus'}
                </button>
              </div>
            </form>
          )}

          {/* Campus Directory Table */}
          <section className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
            {filteredCampuses.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Tidak ada data kampus yang cocok dengan pencarian
                </p>
                <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Ubah filter kategori kampus atau kata kunci program studi.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                      <th className="px-4 py-3 whitespace-nowrap">Perguruan Tinggi</th>
                      <th className="px-4 py-3 whitespace-nowrap">Jalur &amp; Akreditasi</th>
                      <th className="px-4 py-3">Program Studi Unggulan</th>
                      <th className="px-4 py-3">Beasiswa &amp; Acuan BK</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                    {filteredCampuses.map((c) => {
                      const alumniCount = alumniCountByCampus.get(c.id) || 0;
                      return (
                        <tr key={c.id} className="transition-colors hover:bg-[#FAF9F7]/70">
                          <td className="px-4 py-3 align-top min-w-[210px]">
                            <p className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                              {c.kode} · {c.jenis}
                              {c.jenis === 'PTN' && c.statusPtn ? ` (${c.statusPtn})` : ''}
                            </p>
                            <p className="mt-0.5 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {c.namaKampus} ({c.singkatan})
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{c.kotaProvinsi}</p>
                            {alumniCount > 0 && (
                              <p className="mt-1 font-mono text-[11px] font-medium text-teal-700 dark:text-teal-400 tabular-nums">
                                {alumniCount} alumni Al-Jannah tercatat
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3 align-top min-w-[175px]">
                            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              Akreditasi {c.akreditasi}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">{c.jalurMasuk}</p>
                            <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{c.kuotaPassingInfo}</p>
                          </td>

                          <td className="px-4 py-3 align-top min-w-[220px]">
                            <p className="leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]">{c.prodiUnggulan}</p>
                            {c.catatanBk && (
                              <p className="mt-1 text-[11px] leading-relaxed text-[#6B675F] dark:text-[#A09C92]">
                                Catatan BK: {c.catatanBk}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3 align-top min-w-[200px]">
                            <p className="text-[#1C1B18] dark:text-[#F3F2EE]">{c.infoBeasiswa}</p>
                            {c.websiteUrl &&
                              (() => {
                                const safeSiteUrl = getSafeExternalUrl(c.websiteUrl);
                                return safeSiteUrl ? (
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <a
                                      href={safeSiteUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                                    >
                                      {c.kontakPmb || 'Portal PMB Resmi'}
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                    <ExternalLinkSecurityIndicator url={c.websiteUrl} compact />
                                  </div>
                                ) : (
                                  <div className="mt-1">
                                    <ExternalLinkSecurityIndicator url={c.websiteUrl} compact />
                                  </div>
                                );
                              })()}
                          </td>

                          <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleConsultCampus(c)}
                                className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                              >
                                <Building2 className="h-3 w-3" />
                                Konsultasi
                              </button>
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditCampus(c)}
                                    className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                                    title="Sunting data kampus"
                                    aria-label="Sunting data kampus"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingDelete({
                                        kind: 'campus',
                                        id: c.id,
                                        label: `Data kampus ${c.namaKampus}`,
                                      })
                                    }
                                    className="rounded p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-rose-50 dark:hover:bg-rose-950/65 hover:text-rose-700 dark:hover:text-rose-300"
                                    title="Hapus data kampus"
                                    aria-label="Hapus data kampus"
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
          </section>
        </div>
      )}

      {/* TAB 3: CATATAN KONSULTASI */}
      {!isStudentView && effectiveTab === 'catatan' && (
        <div className="space-y-4">
          {!canManage ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <Lock className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                  Kerahasiaan Catatan Konseling Siswa
                </div>
                <p className="text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                  Catatan hasil sesi konseling bersifat rahasia profesional dan hanya dapat diakses oleh Guru BK dan Admin Sekolah. Siswa maupun orang tua dapat memantau status jadwal dan arahan konfirmasi pada daftar pengajuan di bawah ini atau langsung melalui Guru BK.
                </p>
              </div>

              <section className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
                <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 py-3">
                  <h3 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Ringkasan Jadwal &amp; Tanggapan Pengajuan Konsultasi
                  </h3>
                </div>
                <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                  {scopedRequests.filter((r) => r.catatanKonselor || r.status !== 'Menunggu Konfirmasi')
                    .length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">
                      Belum ada tanggapan jadwal konsultasi yang diterbitkan.
                    </p>
                  ) : (
                    scopedRequests
                      .filter((r) => r.catatanKonselor || r.status !== 'Menunggu Konfirmasi')
                      .map((r) => (
                        <div key={r.id} className="px-4 py-3.5 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {r.kode} · {r.namaSiswa} ({r.kelas})
                            </span>
                            <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400 tabular-nums">
                              {r.status} · {r.tanggalPilihan} ({r.jamPilihan})
                            </span>
                          </div>
                          <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">{r.judulKeluhan}</p>
                          {r.catatanKonselor && (
                            <p className="text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              Arahan Guru BK: {r.catatanKonselor}
                            </p>
                          )}
                        </div>
                      ))
                  )}
                </div>
              </section>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F3F0] dark:bg-[#252420] p-1">
                    {(['Semua', 'Pemantauan', 'Tindak Lanjut', 'Tuntas'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setNoteStatusFilter(st)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          noteStatusFilter === st
                            ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-xs'
                            : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Filter kategori catatan konseling"
                    value={noteCategoryFilter}
                    onChange={(e) =>
                      setNoteCategoryFilter(e.target.value as 'Semua' | CounselingCategory)
                    }
                    className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    <option value="Semua">Semua Bidang</option>
                    {COUNSELING_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const year = new Date().getFullYear();
                    setEditingNoteId(null);
                    setNoteForm({
                      kode: `BK-${year}-${String(notes.length + 1).padStart(2, '0')}`,
                      tanggal: todayStr,
                      namaSiswa: '',
                      kelas: '12 IPA 1',
                      kategori: 'Karier & Studi Lanjut',
                      jenisLayanan: 'Konseling Individual',
                      konselor: COUNSELOR_PROFILES[0].nama,
                      keluhanUtama: '',
                      ringkasanSesi: '',
                      tindakLanjut: '',
                      rekomendasiKampus: '',
                      status: 'Pemantauan',
                      terkaitPengajuanId: '',
                    });
                    setShowNoteForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Catatan Konsultasi
                </button>
              </div>

              {showNoteForm && (
                <form
                  onSubmit={handleSaveNote}
                  className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
                    <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {editingNoteId ? 'Sunting Catatan Konsultasi BK' : 'Catat Sesi Konseling Siswa'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteForm(false);
                        setEditingNoteId(null);
                      }}
                      className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kode Catatan</label>
                      <input
                        type="text"
                        value={noteForm.kode}
                        onChange={(e) => setNoteForm((p) => ({ ...p, kode: e.target.value }))}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Tanggal Sesi *</label>
                      <input
                        type="date"
                        required
                        value={noteForm.tanggal}
                        onChange={(e) => setNoteForm((p) => ({ ...p, tanggal: e.target.value }))}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Nama Siswa *</label>
                      <input
                        type="text"
                        required
                        list="bk-note-students-list"
                        value={noteForm.namaSiswa}
                        onChange={(e) => handleNoteStudentNameChange(e.target.value)}
                        placeholder="Pilih atau ketik nama siswa"
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      />
                      <datalist id="bk-note-students-list">
                        {students.map((s) => (
                          <option key={s.id} value={s.nama}>
                            {s.kelas}
                          </option>
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Kelas</label>
                      <select
                        value={noteForm.kelas}
                        onChange={(e) => setNoteForm((p) => ({ ...p, kelas: e.target.value }))}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      >
                        {classOptions.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Bidang</label>
                      <select
                        value={noteForm.kategori}
                        onChange={(e) =>
                          setNoteForm((p) => ({
                            ...p,
                            kategori: e.target.value as CounselingCategory,
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      >
                        {COUNSELING_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                        Jenis Layanan
                      </label>
                      <select
                        value={noteForm.jenisLayanan}
                        onChange={(e) =>
                          setNoteForm((p) => ({
                            ...p,
                            jenisLayanan: e.target.value as CounselingServiceType,
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      >
                        {SERVICE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Konselor BK</label>
                      <select
                        value={noteForm.konselor}
                        onChange={(e) => setNoteForm((p) => ({ ...p, konselor: e.target.value }))}
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      >
                        {counselorChoices.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Status</label>
                      <select
                        value={noteForm.status}
                        onChange={(e) =>
                          setNoteForm((p) => ({
                            ...p,
                            status: e.target.value as CounselingNoteStatus,
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      >
                        <option value="Pemantauan">Pemantauan</option>
                        <option value="Tindak Lanjut">Tindak Lanjut</option>
                        <option value="Tuntas">Tuntas</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                      Topik / Masalah Utama *
                    </label>
                    <input
                      type="text"
                      required
                      value={noteForm.keluhanUtama}
                      onChange={(e) => setNoteForm((p) => ({ ...p, keluhanUtama: e.target.value }))}
                      placeholder="Ringkasan topik utama konseling"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                        Ringkasan Sesi &amp; Observasi Konselor
                      </label>
                      <textarea
                        rows={3}
                        value={noteForm.ringkasanSesi}
                        onChange={(e) =>
                          setNoteForm((p) => ({ ...p, ringkasanSesi: e.target.value }))
                        }
                        placeholder="Catatan hasil wawancara/asesmen konseling..."
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                        Rencana Tindak Lanjut &amp; Komitmen
                      </label>
                      <textarea
                        rows={3}
                        value={noteForm.tindakLanjut}
                        onChange={(e) =>
                          setNoteForm((p) => ({ ...p, tindakLanjut: e.target.value }))
                        }
                        placeholder="Langkah lanjutan siswa, wali kelas, atau orang tua..."
                        className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                      Rekomendasi Kampus / Studi Lanjut (Opsional)
                    </label>
                    <input
                      type="text"
                      value={noteForm.rekomendasiKampus}
                      onChange={(e) =>
                        setNoteForm((p) => ({ ...p, rekomendasiKampus: e.target.value }))
                      }
                      placeholder="Contoh: STEI-K ITB · Ilmu Komputer UI"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteForm(false);
                        setEditingNoteId(null);
                      }}
                      className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                    >
                      {submitting ? 'Menyimpan...' : 'Simpan Catatan'}
                    </button>
                  </div>
                </form>
              )}

              {/* Notes Table */}
              <section className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
                {filteredNotes.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-2">
                    <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Belum ada catatan konsultasi pada periode atau filter ini
                    </p>
                    <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                      Tambahkan catatan baru atau klik Catat Sesi dari daftar pengajuan siswa.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                          <th className="px-4 py-3 whitespace-nowrap">Kode &amp; Tanggal</th>
                          <th className="px-4 py-3 whitespace-nowrap">Siswa &amp; Layanan</th>
                          <th className="px-4 py-3">Ringkasan Sesi</th>
                          <th className="px-4 py-3">Tindak Lanjut &amp; Kampus</th>
                          <th className="px-4 py-3 whitespace-nowrap">Status</th>
                          <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                        {filteredNotes.map((n) => (
                          <tr key={n.id} className="transition-colors hover:bg-[#FAF9F7]/70">
                            <td className="px-4 py-3 align-top whitespace-nowrap">
                              <p className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                                {n.kode}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                                {n.tanggal}
                              </p>
                            </td>

                            <td className="px-4 py-3 align-top min-w-[180px]">
                              {onOpenStudentProfile ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenStudentProfile(n.namaSiswa)}
                                  className="inline-flex items-center gap-1 font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:text-teal-700 dark:hover:text-teal-300 hover:underline text-left"
                                >
                                  {n.namaSiswa}
                                  <ContactRound className="h-3 w-3 text-[#6B675F] dark:text-[#A09C92]" />
                                </button>
                              ) : (
                                <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{n.namaSiswa}</p>
                              )}
                              <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                                {n.kelas} · {n.kategori}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
                                {n.jenisLayanan} · {n.konselor}
                              </p>
                            </td>

                            <td className="px-4 py-3 align-top min-w-[230px]">
                              <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{n.keluhanUtama}</p>
                              {n.ringkasanSesi && (
                                <p className="mt-1 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                                  {n.ringkasanSesi}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3 align-top min-w-[200px]">
                              <p className="leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]">{n.tindakLanjut || '-'}</p>
                              {n.rekomendasiKampus && (
                                <p className="mt-1 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                                  Arah Kampus: {n.rekomendasiKampus}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3 align-top whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  n.status === 'Tuntas'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : n.status === 'Tindak Lanjut'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-teal-700 dark:text-teal-400'
                                }`}
                              >
                                {n.status}
                              </span>
                            </td>

                            <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditNote(n)}
                                  className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                                  title="Sunting catatan"
                                  aria-label="Sunting catatan"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingDelete({
                                      kind: 'note',
                                      id: n.id,
                                      label: `Catatan konseling ${n.namaSiswa}`,
                                    })
                                  }
                                  className="rounded p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-rose-50 dark:hover:bg-rose-950/65 hover:text-rose-700 dark:hover:text-rose-300"
                                  title="Hapus catatan"
                                  aria-label="Hapus catatan"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 4: PROGRAM, JADWAL KONSELOR & LAYANAN BK LAINNYA */}
      {effectiveTab === 'program' && (
        <div className="space-y-5">
          {/* Tim Guru BK */}
          <section className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <HeartHandshake className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Tim Konselor &amp; Layanan Konsultasi Cepat BK
                </h2>
              </div>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Ruang BK Lt. 1 Gedung SMA · Senin–Jumat 08:00–15:30 WIB
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {COUNSELOR_PROFILES.map((c) => (
                <div
                  key={c.nama}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#1C1B18] dark:text-[#F3F2EE]">{c.nama}</p>
                    <p className="mt-0.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">{c.peran}</p>
                    <p className="mt-1 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {c.jadwal} · {c.noWa}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 print:hidden">
                    <a
                      href={buildWhatsAppHref(
                        c.noWa,
                        `Assalamu'alaikum ${c.nama}, saya ingin berkonsultasi terkait layanan Bimbingan Konseling di ${schoolName}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/65 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Hubungi WA
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Program BK Header + Add */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Agenda Program BK, Minat Bakat &amp; Persiapan Studi Lanjut
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Klinik SNBP/SNBT, psikotes RIASEC, edufair alumni, dan parenting wali murid.
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => setShowProgramForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0 print:hidden"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Program BK
              </button>
            )}
          </div>

          {canManage && showProgramForm && (
            <form
              onSubmit={handleSaveProgram}
              className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
            >
              <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Tambah Agenda Program BK</h3>
                <button
                  type="button"
                  onClick={() => setShowProgramForm(false)}
                  className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Nama Program / Layanan BK *
                  </label>
                  <input
                    type="text"
                    required
                    value={programForm.judul}
                    onChange={(e) => setProgramForm((p) => ({ ...p, judul: e.target.value }))}
                    placeholder="Contoh: Simulasi Try Out UTBK-SNBT & Klinik Pemilihan Prodi"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Jenis Layanan</label>
                  <select
                    value={programForm.jenis}
                    onChange={(e) =>
                      setProgramForm((p) => ({ ...p, jenis: e.target.value as BkProgramType }))
                    }
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  >
                    {BK_PROGRAM_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Sasaran</label>
                  <input
                    type="text"
                    value={programForm.sasaran}
                    onChange={(e) => setProgramForm((p) => ({ ...p, sasaran: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                    Jadwal / Tanggal
                  </label>
                  <input
                    type="text"
                    value={programForm.tanggalAtauJadwal}
                    onChange={(e) =>
                      setProgramForm((p) => ({ ...p, tanggalAtauJadwal: e.target.value }))
                    }
                    placeholder="Sabtu, 13 Februari 2027 · 08:30 WIB"
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Lokasi</label>
                  <input
                    type="text"
                    value={programForm.lokasi}
                    onChange={(e) => setProgramForm((p) => ({ ...p, lokasi: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Deskripsi</label>
                <textarea
                  rows={2}
                  value={programForm.deskripsi}
                  onChange={(e) => setProgramForm((p) => ({ ...p, deskripsi: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProgramForm(false)}
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                >
                  Simpan Program
                </button>
              </div>
            </form>
          )}

          {/* Program List Table */}
          <section className="overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                    <th className="px-4 py-3 whitespace-nowrap">Kode &amp; Jenis</th>
                    <th className="px-4 py-3">Program &amp; Keterangan</th>
                    <th className="px-4 py-3 whitespace-nowrap">Jadwal &amp; Lokasi</th>
                    <th className="px-4 py-3 whitespace-nowrap">Sasaran &amp; Status</th>
                    {canManage && (
                      <th className="px-4 py-3 text-right whitespace-nowrap print:hidden">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                  {filteredPrograms.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-[#FAF9F7]/70">
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                          {p.kode}
                        </p>
                        <p className="mt-0.5 text-[11px] text-teal-700 dark:text-teal-400">{p.jenis}</p>
                      </td>
                      <td className="px-4 py-3 align-top min-w-[240px]">
                        <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{p.judul}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                          {p.deskripsi}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top min-w-[180px]">
                        <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{p.tanggalAtauJadwal}</p>
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{p.lokasi}</p>
                        <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">PIC: {p.penanggungJawab}</p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[#1C1B18] dark:text-[#F3F2EE]">{p.sasaran}</p>
                        <p
                          className={`mt-0.5 font-semibold ${
                            p.status === 'Aktif'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : p.status === 'Selesai'
                                ? 'text-[#6B675F] dark:text-[#A09C92]'
                                : 'text-teal-700 dark:text-teal-400'
                          }`}
                        >
                          {p.status}
                        </p>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 align-top text-right whitespace-nowrap print:hidden">
                          <div className="inline-flex items-center gap-1">
                            {p.status !== 'Selesai' && (
                              <button
                                type="button"
                                onClick={() => void onUpdateProgram(p.id, { status: 'Selesai' })}
                                className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                              >
                                <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                                Selesai
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDelete({
                                  kind: 'program',
                                  id: p.id,
                                  label: `Program BK ${p.judul}`,
                                })
                              }
                              className="rounded p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-rose-50 dark:hover:bg-rose-950/65 hover:text-rose-700 dark:hover:text-rose-300"
                              title="Hapus program"
                              aria-label="Hapus program"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Schedule & Reply Modal for Guru/Admin */}
      {canManage && schedulingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setSchedulingRequest(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveSchedule}
            className="relative z-10 w-full max-w-md rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Konfirmasi &amp; Jadwal Konsultasi
                </h3>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  {schedulingRequest.namaSiswa} ({schedulingRequest.kelas}) · {schedulingRequest.kode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSchedulingRequest(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Status</label>
                <select
                  value={scheduleDraft.status}
                  onChange={(e) =>
                    setScheduleDraft((p) => ({
                      ...p,
                      status: e.target.value as CounselingRequestStatus,
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                >
                  <option value="Menunggu Konfirmasi">Menunggu Konfirmasi</option>
                  <option value="Dijadwalkan">Dijadwalkan</option>
                  <option value="Selesai">Selesai</option>
                  <option value="Dibatalkan">Dibatalkan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Tanggal Sesi</label>
                <input
                  type="date"
                  value={scheduleDraft.tanggalPilihan}
                  onChange={(e) =>
                    setScheduleDraft((p) => ({ ...p, tanggalPilihan: e.target.value }))
                  }
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">Waktu Sesi</label>
                <input
                  type="text"
                  value={scheduleDraft.jamPilihan}
                  onChange={(e) => setScheduleDraft((p) => ({ ...p, jamPilihan: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                  Ruang BK / Link Meet
                </label>
                <input
                  type="text"
                  value={scheduleDraft.lokasiAtauLink}
                  onChange={(e) =>
                    setScheduleDraft((p) => ({ ...p, lokasiAtauLink: e.target.value }))
                  }
                  className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
                {/^(https?:\/\/|meet\.google\.com|drive\.google\.com)/i.test(
                  scheduleDraft.lokasiAtauLink.trim()
                ) && (
                  <div className="mt-1.5">
                    <ExternalLinkSecurityIndicator
                      url={scheduleDraft.lokasiAtauLink}
                      compact
                    />
                    {analyzeExternalLink(scheduleDraft.lokasiAtauLink).warningText && (
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                        {analyzeExternalLink(scheduleDraft.lokasiAtauLink).warningText}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">
                Pesan / Arahan untuk Siswa
              </label>
              <textarea
                rows={3}
                value={scheduleDraft.catatanKonselor}
                onChange={(e) =>
                  setScheduleDraft((p) => ({ ...p, catatanKonselor: e.target.value }))
                }
                placeholder="Tulis pesan konfirmasi atau berkas yang perlu dibawa saat sesi..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSchedulingRequest(null)}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Jadwal'}
              </button>
            </div>
          </form>
        </div>
      )}

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel="Layanan Bimbingan Konseling (BK)"
        periodLabel={`TA ${selectedPeriod.tahunAjaran} · Semester ${selectedPeriod.semester}`}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        busy={confirmBusy}
        title="Hapus Data Bimbingan Konseling"
        description={
          pendingDelete
            ? `${pendingDelete.label} akan dihapus permanen dari sistem BK.`
            : ''
        }
        confirmLabel="Ya, Hapus Data"
        onCancel={() => {
          if (!confirmBusy) setPendingDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
