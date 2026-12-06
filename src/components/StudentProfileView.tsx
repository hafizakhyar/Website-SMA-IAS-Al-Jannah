import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowUpRight,
  Award,
  BookMarked,
  Briefcase,
  CalendarCheck2,
  Camera,
  Check,
  Cloud,
  Download,
  Eye,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import type {
  AcademicPeriod,
  AchievementCategory,
  AchievementLevel,
  AchievementRank,
  AttendanceStatus,
  ClassRoomItem,
  DisciplineStatus,
  DisciplineType,
  InternshipItem,
  PageId,
  PortalSettings,
  RegistrationItem,
  StudentAchievementItem,
  StudentAttendanceItem,
  StudentDisciplineItem,
  StudentItem,
  StudentStatus,
  TahsinPredikat,
  TahsinProgram,
  TahsinTahfizItem,
  TahsinTargetStatus,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { GoogleSignInButton } from './GoogleSignInButton';
import { exportDisciplineToCsv, formatBulan, formatTanggal } from '../utils/formatters';
import { downloadDisciplineFormat, parseDisciplineCsv } from '../utils/formatTemplates';
import {
  compressStudentPhoto,
  deleteStudentPhotoFromFirestore,
  fetchStudentPhotosFromFirestore,
  firebaseProjectId,
  googleFirebaseSignIn,
  initAuth,
  isSafeStudentPhotoUrl,
  logout,
  saveStudentPhotoToFirestore,
  testConnection,
  type CompressedStudentPhoto,
  type FirestoreConnectionState,
} from '../lib/firebase';

interface StudentProfileViewProps {
  settings: PortalSettings;
  selectedPeriod: AcademicPeriod;
  students: StudentItem[];
  classes?: ClassRoomItem[];
  internships?: InternshipItem[];
  registrations?: RegistrationItem[];
  tahsinRecords: TahsinTahfizItem[];
  attendanceRecords: StudentAttendanceItem[];
  achievementRecords: StudentAchievementItem[];
  disciplineRecords: StudentDisciplineItem[];
  preselectedStudentId?: string | null;
  onClearPreselectedStudent?: () => void;
  onNavigateMenu?: (page: PageId) => void;
  canManage: boolean;
  isAdmin: boolean;
  onUpdateStudent: (id: string, patch: Partial<StudentItem>) => Promise<void>;
  onAddTahsin: (payload: Omit<TahsinTahfizItem, 'id'>) => Promise<void>;
  onAddAttendance: (payload: Omit<StudentAttendanceItem, 'id'>) => Promise<void>;
  onAddAchievement: (payload: Omit<StudentAchievementItem, 'id'>) => Promise<void>;
  onAddDiscipline: (payload: Omit<StudentDisciplineItem, 'id'>) => Promise<void>;
  onUpdateDiscipline: (id: string, patch: Partial<StudentDisciplineItem>) => Promise<void>;
  onDeleteDiscipline: (id: string) => Promise<void>;
}

type ProfileSection =
  | 'semua'
  | 'biodata'
  | 'tahfiz'
  | 'kehadiran'
  | 'prestasi'
  | 'kedisiplinan'
  | 'magang-kegiatan';

const DEFAULT_CLASSES = [
  '10 X',
  '10 Y',
  '10 Z',
  '11 IPA 1',
  '11 IPA 2',
  '11 IPS',
  '12 IPA 1',
  '12 IPA 2',
  '12 IPS',
];

const STUDENT_STATUSES: StudentStatus[] = ['Aktif', 'Mutasi', 'Lulus', 'Cuti'];
const DISCIPLINE_TYPES: DisciplineType[] = [
  'Apresiasi / Poin Positif',
  'Pembinaan Ringan',
  'Pembinaan Sedang',
  'Pembinaan Khusus',
];
const DISCIPLINE_STATUSES: DisciplineStatus[] = [
  'Tercatat',
  'Dalam Pemantauan',
  'Selesai Dibina',
];

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function formatSyncDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatStudentPhotoError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('popup-closed-by-user')) {
    return 'Jendela masuk Google ditutup sebelum proses selesai.';
  }
  if (raw.includes('popup-blocked')) {
    return 'Browser memblokir jendela login Google. Izinkan pop-up untuk situs ini.';
  }
  if (raw.includes('permission') || raw.includes('PERMISSION_DENIED') || raw.includes('insufficient')) {
    return 'Akses Firebase ditolak. Pastikan Anda masuk dengan akun Google admin sekolah yang terverifikasi.';
  }
  if (raw.includes('offline')) {
    return 'Koneksi internet atau Firebase sedang offline.';
  }
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // Fallback to raw message
    }
  }
  return raw || 'Terjadi kendala saat memproses foto siswa.';
}

function StudentAvatar({
  name,
  fotoUrl,
  sizeClass,
}: {
  name: string;
  fotoUrl?: string;
  sizeClass: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [fotoUrl]);

  const validUrl = isSafeStudentPhotoUrl(fotoUrl) && !imgError ? fotoUrl : '';

  if (!validUrl) {
    return (
      <div
        className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg border border-[#D6D3CB] dark:border-[#3A3833] bg-[#EAE7DF] dark:bg-[#252420] font-serif font-bold text-[#4A4740] dark:text-[#D5D2CA]`}
        aria-label={name}
      >
        {getInitials(name) || <User className="h-5 w-5" />}
      </div>
    );
  }

  return (
    <img
      src={validUrl}
      alt={`Foto ${name}`}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${sizeClass} shrink-0 rounded-lg border border-[#D6D3CB] dark:border-[#3A3833] object-cover object-top bg-[#EAE7DF] dark:bg-[#252420]`}
    />
  );
}

export function StudentProfileView({
  settings,
  selectedPeriod,
  students,
  classes = [],
  internships = [],
  registrations = [],
  tahsinRecords,
  attendanceRecords,
  achievementRecords,
  disciplineRecords,
  preselectedStudentId,
  onClearPreselectedStudent,
  onNavigateMenu,
  canManage,
  isAdmin,
  onUpdateStudent,
  onAddTahsin,
  onAddAttendance,
  onAddAchievement,
  onAddDiscipline,
  onUpdateDiscipline,
  onDeleteDiscipline,
}: StudentProfileViewProps) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [activeSection, setActiveSection] = useState<ProfileSection>('semua');
  const [periodScope, setPeriodScope] = useState<'aktif' | 'semua'>('aktif');
  const [disciplineScope, setDisciplineScope] = useState<'siswa' | 'semua'>('siswa');

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoFeedback, setPhotoFeedback] = useState('');
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firestoreConn, setFirestoreConn] = useState<FirestoreConnectionState>('checking');
  const [signingIn, setSigningIn] = useState(false);
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const hasAutoPulledRef = useRef(false);
  const studentsRef = useRef(students);
  studentsRef.current = students;

  // Biodata edit state
  const [editingBio, setEditingBio] = useState(false);
  const [savingBio, setSavingBio] = useState(false);
  const [bioForm, setBioForm] = useState({
    nis: '',
    nisn: '',
    nama: '',
    kelas: '10 X',
    jenisKelamin: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    tahunMasuk: '',
    status: 'Aktif' as StudentStatus,
    tempatLahir: '',
    tanggalLahir: '',
    alamat: '',
    namaOrangTua: '',
    noHpOrangTua: '',
    emailSiswa: '',
    catatanWaliKelas: '',
  });

  // Quick-add form toggles
  const [showTahsinForm, setShowTahsinForm] = useState(false);
  const [showAttendanceForm, setShowAttendanceForm] = useState(false);
  const [showAchievementForm, setShowAchievementForm] = useState(false);
  const [showDisciplineForm, setShowDisciplineForm] = useState(false);
  const [submittingQuick, setSubmittingQuick] = useState(false);

  const todayKey = new Date().toISOString().slice(0, 10);

  const [tahsinForm, setTahsinForm] = useState({
    program: 'Tahsin & Tahfiz' as TahsinProgram,
    surahAtauJilid: '',
    juzTercapai: '1',
    predikat: 'Jayyid Jiddan' as TahsinPredikat,
    statusTarget: 'Sesuai Target' as TahsinTargetStatus,
    pembina: 'Ustadz Ahmad Fauzi, S.Pd.I., M.Ag.',
    tanggalSetoran: todayKey,
    catatan: '',
  });

  const [attendanceForm, setAttendanceForm] = useState({
    bulan: todayKey.slice(0, 7),
    status: 'Izin' as AttendanceStatus,
    jumlahHari: 1,
    dicatatOleh: 'Wali Kelas',
    keterangan: '',
    tindakLanjut: '',
  });

  const [achievementForm, setAchievementForm] = useState({
    namaPrestasi: '',
    kategori: 'Akademik & Sains' as AchievementCategory,
    tingkat: 'Kabupaten/Kota' as AchievementLevel,
    peringkat: 'Juara 1 / Emas' as AchievementRank,
    penyelenggara: '',
    pembimbing: '',
    tanggalRaih: todayKey,
    catatan: '',
  });

  const [disciplineForm, setDisciplineForm] = useState({
    tanggal: todayKey,
    kategori: 'Ketertiban & Ibadah Pagi',
    jenis: 'Apresiasi / Poin Positif' as DisciplineType,
    poin: '10',
    pelapor: 'Wali Kelas / Guru Piket',
    deskripsi: '',
    tindakLanjut: '',
    status: 'Tercatat' as DisciplineStatus,
  });

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(students.map((s) => s.kelas).filter((c) => !DEFAULT_CLASSES.includes(c)))
    ).sort();
    return ['Semua', ...DEFAULT_CLASSES, ...extras];
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => (classFilter === 'Semua' ? true : s.kelas === classFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.nama.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          s.kelas.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const clsCmp = a.kelas.localeCompare(b.kelas, 'id');
        if (clsCmp !== 0) return clsCmp;
        return a.nama.localeCompare(b.nama, 'id');
      });
  }, [students, search, classFilter]);

  const selectedStudent = useMemo(() => {
    return (
      students.find((s) => s.id === selectedStudentId) ||
      filteredStudents[0] ||
      students[0] ||
      null
    );
  }, [students, filteredStudents, selectedStudentId]);

  useEffect(() => {
    if (!preselectedStudentId) return;
    const match = students.find(
      (s) =>
        s.id === preselectedStudentId ||
        s.nama.trim().toLowerCase() === preselectedStudentId.trim().toLowerCase()
    );
    if (match) {
      setClassFilter('Semua');
      setSearch('');
      setSelectedStudentId(match.id);
    }
    onClearPreselectedStudent?.();
  }, [preselectedStudentId, students, onClearPreselectedStudent]);

  useEffect(() => {
    if (selectedStudent && selectedStudent.id !== selectedStudentId) {
      setSelectedStudentId(selectedStudent.id);
    }
  }, [selectedStudent, selectedStudentId]);

  useEffect(() => {
    if (!selectedStudent) return;
    setEditingBio(false);
    setPhotoError('');
    setBioForm({
      nis: selectedStudent.nis,
      nisn: selectedStudent.nisn || '',
      nama: selectedStudent.nama,
      kelas: selectedStudent.kelas,
      jenisKelamin: selectedStudent.jenisKelamin,
      tahunMasuk: selectedStudent.tahunMasuk,
      status: selectedStudent.status,
      tempatLahir: selectedStudent.tempatLahir || '',
      tanggalLahir: selectedStudent.tanggalLahir || '',
      alamat: selectedStudent.alamat || '',
      namaOrangTua: selectedStudent.namaOrangTua || '',
      noHpOrangTua: selectedStudent.noHpOrangTua || '',
      emailSiswa: selectedStudent.emailSiswa || '',
      catatanWaliKelas: selectedStudent.catatanWaliKelas || '',
    });
  }, [selectedStudent]);

  const matchesPeriod = (tahunAjaran: string, semester: 'Ganjil' | 'Genap') =>
    periodScope === 'semua' ||
    (tahunAjaran === selectedPeriod.tahunAjaran && semester === selectedPeriod.semester);

  const normalizedStudentName = (selectedStudent?.nama || '').trim().toLowerCase();

  const studentTahsin = useMemo(() => {
    if (!normalizedStudentName) return [];
    return tahsinRecords
      .filter((t) => t.namaSiswa.trim().toLowerCase() === normalizedStudentName)
      .filter((t) => matchesPeriod(t.tahunAjaran, t.semester))
      .sort((a, b) => b.tanggalSetoran.localeCompare(a.tanggalSetoran));
  }, [tahsinRecords, normalizedStudentName, periodScope, selectedPeriod]);

  const studentAttendance = useMemo(() => {
    if (!normalizedStudentName) return [];
    return attendanceRecords
      .filter((a) => a.namaSiswa.trim().toLowerCase() === normalizedStudentName)
      .filter((a) => matchesPeriod(a.tahunAjaran, a.semester))
      .sort((a, b) =>
        (b.bulan || b.tanggal).slice(0, 7).localeCompare((a.bulan || a.tanggal).slice(0, 7))
      );
  }, [attendanceRecords, normalizedStudentName, periodScope, selectedPeriod]);

  const studentAchievements = useMemo(() => {
    if (!normalizedStudentName) return [];
    return achievementRecords
      .filter((a) => a.namaSiswa.trim().toLowerCase() === normalizedStudentName)
      .filter((a) => matchesPeriod(a.tahunAjaran, a.semester))
      .sort((a, b) => b.tanggalRaih.localeCompare(a.tanggalRaih));
  }, [achievementRecords, normalizedStudentName, periodScope, selectedPeriod]);

  const studentDiscipline = useMemo(() => {
    return disciplineRecords
      .filter((d) =>
        disciplineScope === 'semua'
          ? true
          : d.namaSiswa.trim().toLowerCase() === normalizedStudentName
      )
      .filter((d) => matchesPeriod(d.tahunAjaran, d.semester))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [disciplineRecords, disciplineScope, normalizedStudentName, periodScope, selectedPeriod]);

  const selectedStudentDisciplineOnly = useMemo(() => {
    if (!normalizedStudentName) return [];
    return disciplineRecords
      .filter((d) => d.namaSiswa.trim().toLowerCase() === normalizedStudentName)
      .filter((d) => matchesPeriod(d.tahunAjaran, d.semester));
  }, [disciplineRecords, normalizedStudentName, periodScope, selectedPeriod]);

  const selectedClassRoom = useMemo(() => {
    if (!selectedStudent) return null;
    const clsKey = selectedStudent.kelas.trim().toLowerCase();
    return classes.find((c) => c.namaKelas.trim().toLowerCase() === clsKey) || null;
  }, [classes, selectedStudent]);

  const studentInternships = useMemo(() => {
    if (!normalizedStudentName) return [];
    return internships.filter((i) => i.namaSiswa.trim().toLowerCase() === normalizedStudentName);
  }, [internships, normalizedStudentName]);

  const studentRegistrations = useMemo(() => {
    if (!normalizedStudentName) return [];
    return registrations
      .filter((r) => r.namaSiswa.trim().toLowerCase() === normalizedStudentName)
      .filter((r) => matchesPeriod(r.tahunAjaran, r.semester));
  }, [registrations, normalizedStudentName, periodScope, selectedPeriod]);

  const attendanceBreakdown = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = {
      Izin: 0,
      Sakit: 0,
      Alpa: 0,
    };
    for (const a of studentAttendance) {
      const days = Math.max(1, Number(a.jumlahHari) || 1);
      if (a.status === 'Izin' || a.status === 'Sakit' || a.status === 'Alpa') {
        counts[a.status] += days;
      }
    }
    return counts;
  }, [studentAttendance]);

  const monthlyAttendanceRecap = useMemo(() => {
    const map = new Map<string, { Izin: number; Sakit: number; Alpa: number; totalHari: number }>();
    for (const a of studentAttendance) {
      const monthKey = (a.bulan || a.tanggal || '').slice(0, 7);
      if (!monthKey) continue;
      const days = Math.max(1, Number(a.jumlahHari) || 1);
      const curr = map.get(monthKey) || { Izin: 0, Sakit: 0, Alpa: 0, totalHari: 0 };
      if (a.status === 'Izin' || a.status === 'Sakit' || a.status === 'Alpa') {
        curr[a.status] += days;
        curr.totalHari += days;
      }
      map.set(monthKey, curr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([bulan, stats]) => ({ bulan, ...stats }));
  }, [studentAttendance]);

  // KPI computations for selected student
  const kpi = useMemo(() => {
    const maxJuz = studentTahsin.reduce((acc, t) => Math.max(acc, t.juzTercapai), 0);
    const totalAbsenceDays =
      attendanceBreakdown.Izin + attendanceBreakdown.Sakit + attendanceBreakdown.Alpa;
    const achCount = studentAchievements.length;
    const netDiscipline = selectedStudentDisciplineOnly.reduce((sum, d) => sum + d.poin, 0);
    return { maxJuz, totalAbsenceDays, achCount, netDiscipline };
  }, [studentTahsin, attendanceBreakdown, studentAchievements, selectedStudentDisciplineOnly]);

  const handlePullPhotosFromFirebase = useCallback(
    async (userOverride?: FirebaseUser, silent = false) => {
      const activeUser = userOverride || firebaseUser;
      if (!activeUser) return;
      setSyncingFirebase(true);
      if (!silent) {
        setPhotoError('');
        setPhotoFeedback('');
      }
      try {
        const cloudPhotos = await fetchStudentPhotosFromFirestore(activeUser);
        const currentStudents = studentsRef.current;
        let updatedCount = 0;

        for (const cloud of cloudPhotos) {
          if (!isSafeStudentPhotoUrl(cloud.fotoDataUrl)) continue;
          const match = currentStudents.find(
            (s) =>
              s.id === cloud.studentId ||
              (cloud.namaSiswa &&
                s.nama.trim().toLowerCase() === cloud.namaSiswa.trim().toLowerCase())
          );
          if (match && match.fotoUrl !== cloud.fotoDataUrl) {
            await onUpdateStudent(match.id, {
              fotoUrl: cloud.fotoDataUrl,
              fotoFileName: cloud.fileName,
              fotoFirebaseSyncedAt: new Date().toISOString(),
            });
            updatedCount += 1;
          }
        }

        if (!silent) {
          setPhotoFeedback(
            cloudPhotos.length === 0
              ? 'Belum ada foto siswa yang tersimpan di Firebase.'
              : updatedCount > 0
                ? `${updatedCount} foto siswa berhasil dimuat dari Firebase.`
                : `Semua ${cloudPhotos.length} foto siswa di Firebase sudah sinkron.`
          );
        }
      } catch (err) {
        if (!silent) {
          setPhotoError(formatStudentPhotoError(err));
        }
      } finally {
        setSyncingFirebase(false);
      }
    },
    [firebaseUser, onUpdateStudent]
  );

  useEffect(() => {
    let active = true;
    testConnection().then((res) => {
      if (active) setFirestoreConn(res.status);
    });

    const unsub = initAuth(
      (user) => {
        if (!active) return;
        setFirebaseUser(user);
        if (isAdmin && !hasAutoPulledRef.current) {
          hasAutoPulledRef.current = true;
          void handlePullPhotosFromFirebase(user, true);
        }
      },
      () => {
        if (!active) return;
        setFirebaseUser(null);
        hasAutoPulledRef.current = false;
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [isAdmin, handlePullPhotosFromFirebase]);

  async function handleFirebaseSignIn() {
    if (!isAdmin) return;
    setSigningIn(true);
    setPhotoError('');
    setPhotoFeedback('');
    try {
      const user = await googleFirebaseSignIn();
      if (user) {
        setFirebaseUser(user);
        setPhotoFeedback(`Terhubung dengan Firebase sebagai ${user.email || 'Admin'}.`);
        await handlePullPhotosFromFirebase(user, true);
      }
    } catch (err) {
      setPhotoError(formatStudentPhotoError(err));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleFirebaseSignOut() {
    setPhotoError('');
    setPhotoFeedback('');
    await logout();
    setFirebaseUser(null);
  }

  async function handleSyncAllLocalPhotosToFirebase() {
    if (!isAdmin || !firebaseUser) return;
    const uploadable = students.filter(
      (s) => s.fotoUrl && s.fotoUrl.startsWith('data:image/')
    );
    if (uploadable.length === 0) {
      setPhotoFeedback('Belum ada foto siswa hasil unggahan baru yang perlu disinkronkan ke Firebase.');
      return;
    }
    setSyncingFirebase(true);
    setPhotoError('');
    setPhotoFeedback('');
    try {
      let syncedCount = 0;
      for (const student of uploadable) {
        if (!student.fotoUrl?.startsWith('data:image/')) continue;
        const base64Part = student.fotoUrl.split(',')[1] || '';
        const sizeBytes = Math.max(1, Math.ceil((base64Part.length * 3) / 4));
        if (sizeBytes > 200000) continue;
        const mimeMatch = student.fotoUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
        const mimeType = (mimeMatch?.[1] || 'image/jpeg') as CompressedStudentPhoto['mimeType'];
        const { syncedAt } = await saveStudentPhotoToFirestore(
          student,
          {
            dataUrl: student.fotoUrl,
            mimeType,
            fileName: student.fotoFileName || `${student.id}.jpg`,
            sizeBytes,
          },
          firebaseUser
        );
        await onUpdateStudent(student.id, { fotoFirebaseSyncedAt: syncedAt });
        syncedCount += 1;
      }
      setPhotoFeedback(`${syncedCount} foto siswa tersinkronisasi online ke Firebase.`);
    } catch (err) {
      setPhotoError(formatStudentPhotoError(err));
    } finally {
      setSyncingFirebase(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedStudent || !isAdmin) return;
    if (!firebaseUser) {
      setPhotoError(
        'Silakan masuk dengan akun Google admin di panel Firebase di atas agar foto tersimpan online.'
      );
      return;
    }
    setPhotoError('');
    setPhotoFeedback('');
    setUploadingPhoto(true);
    try {
      const compressed = await compressStudentPhoto(file);
      const { syncedAt } = await saveStudentPhotoToFirestore(
        selectedStudent,
        compressed,
        firebaseUser
      );
      await onUpdateStudent(selectedStudent.id, {
        fotoUrl: compressed.dataUrl,
        fotoFileName: compressed.fileName,
        fotoFirebaseSyncedAt: syncedAt,
      });
      setPhotoFeedback(
        `Foto ${selectedStudent.nama} berhasil diunggah & disimpan online ke Firebase (${Math.round(
          compressed.sizeBytes / 1024
        )} KB).`
      );
    } catch (err) {
      setPhotoError(formatStudentPhotoError(err));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleRemoveStudentPhoto(student: StudentItem) {
    if (!isAdmin) return;
    setUploadingPhoto(true);
    setPhotoError('');
    setPhotoFeedback('');
    try {
      if (firebaseUser) {
        await deleteStudentPhotoFromFirestore(student.id);
      }
      await onUpdateStudent(student.id, {
        fotoUrl: '',
        fotoFileName: '',
        fotoFirebaseSyncedAt: '',
      });
      setPhotoFeedback(`Foto ${student.nama} telah dihapus.`);
    } catch (err) {
      setPhotoError(formatStudentPhotoError(err));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveBiodata(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !canManage || !bioForm.nama.trim()) return;
    setSavingBio(true);
    try {
      await onUpdateStudent(selectedStudent.id, {
        nis: bioForm.nis.trim() || selectedStudent.nis,
        nisn: bioForm.nisn.trim(),
        nama: bioForm.nama.trim(),
        kelas: bioForm.kelas.trim() || selectedStudent.kelas,
        jenisKelamin: bioForm.jenisKelamin,
        tahunMasuk: bioForm.tahunMasuk.trim() || selectedStudent.tahunMasuk,
        status: bioForm.status,
        tempatLahir: bioForm.tempatLahir.trim(),
        tanggalLahir: bioForm.tanggalLahir,
        alamat: bioForm.alamat.trim(),
        namaOrangTua: bioForm.namaOrangTua.trim(),
        noHpOrangTua: bioForm.noHpOrangTua.trim(),
        emailSiswa: bioForm.emailSiswa.trim(),
        catatanWaliKelas: bioForm.catatanWaliKelas.trim(),
      });
      setEditingBio(false);
    } finally {
      setSavingBio(false);
    }
  }

  async function handleQuickAddTahsin(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !tahsinForm.surahAtauJilid.trim()) return;
    setSubmittingQuick(true);
    try {
      await onAddTahsin({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        namaSiswa: selectedStudent.nama,
        kelas: selectedStudent.kelas,
        program: tahsinForm.program,
        surahAtauJilid: tahsinForm.surahAtauJilid.trim(),
        juzTercapai: Math.max(0, Math.min(30, Number(tahsinForm.juzTercapai) || 0)),
        predikat: tahsinForm.predikat,
        statusTarget: tahsinForm.statusTarget,
        pembina: tahsinForm.pembina.trim() || 'Pembina Tahfiz',
        tanggalSetoran: tahsinForm.tanggalSetoran || todayKey,
        catatan: tahsinForm.catatan.trim(),
      });
      setTahsinForm((prev) => ({ ...prev, surahAtauJilid: '', catatan: '' }));
      setShowTahsinForm(false);
    } finally {
      setSubmittingQuick(false);
    }
  }

  async function handleQuickAddAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !canManage) return;
    setSubmittingQuick(true);
    try {
      const monthKey = attendanceForm.bulan || todayKey.slice(0, 7);
      await onAddAttendance({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        bulan: monthKey,
        tanggal: `${monthKey}-01`,
        namaSiswa: selectedStudent.nama,
        kelas: selectedStudent.kelas,
        status: attendanceForm.status,
        jumlahHari: Math.max(1, Math.min(31, Number(attendanceForm.jumlahHari) || 1)),
        dicatatOleh: attendanceForm.dicatatOleh.trim() || 'Wali Kelas',
        keterangan: attendanceForm.keterangan.trim(),
        tindakLanjut: attendanceForm.tindakLanjut.trim(),
      });
      setAttendanceForm((prev) => ({
        ...prev,
        jumlahHari: 1,
        keterangan: '',
        tindakLanjut: '',
      }));
      setShowAttendanceForm(false);
    } finally {
      setSubmittingQuick(false);
    }
  }

  async function handleQuickAddAchievement(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !achievementForm.namaPrestasi.trim()) return;
    setSubmittingQuick(true);
    try {
      await onAddAchievement({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        namaSiswa: selectedStudent.nama,
        kelas: selectedStudent.kelas,
        namaPrestasi: achievementForm.namaPrestasi.trim(),
        kategori: achievementForm.kategori,
        tingkat: achievementForm.tingkat,
        peringkat: achievementForm.peringkat,
        penyelenggara: achievementForm.penyelenggara.trim() || 'Instansi Pendidikan',
        pembimbing: achievementForm.pembimbing.trim() || 'Guru Pembimbing',
        tanggalRaih: achievementForm.tanggalRaih || todayKey,
        catatan: achievementForm.catatan.trim(),
      });
      setAchievementForm((prev) => ({ ...prev, namaPrestasi: '', penyelenggara: '', catatan: '' }));
      setShowAchievementForm(false);
    } finally {
      setSubmittingQuick(false);
    }
  }

  async function handleQuickAddDiscipline(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !disciplineForm.kategori.trim()) return;
    setSubmittingQuick(true);
    try {
      const rawPoint = Number(disciplineForm.poin) || 0;
      const adjustedPoint =
        disciplineForm.jenis === 'Apresiasi / Poin Positif'
          ? Math.abs(rawPoint)
          : -Math.abs(rawPoint);
      await onAddDiscipline({
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        tanggal: disciplineForm.tanggal || todayKey,
        namaSiswa: selectedStudent.nama,
        kelas: selectedStudent.kelas,
        kategori: disciplineForm.kategori.trim(),
        jenis: disciplineForm.jenis,
        poin: adjustedPoint,
        pelapor: disciplineForm.pelapor.trim() || 'Wali Kelas',
        deskripsi: disciplineForm.deskripsi.trim(),
        tindakLanjut: disciplineForm.tindakLanjut.trim(),
        status: disciplineForm.status,
      });
      setDisciplineForm((prev) => ({ ...prev, deskripsi: '', tindakLanjut: '' }));
      setShowDisciplineForm(false);
    } finally {
      setSubmittingQuick(false);
    }
  }

  const showSection = (section: Exclude<ProfileSection, 'semua'>) =>
    activeSection === 'semua' || activeSection === section;

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Dedicated Print Header */}
      {selectedStudent && (
        <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
                {settings.schoolName}
              </p>
              <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                PROFIL &amp; PORTOFOLIO TERPADU SISWA
              </h1>
            </div>
            <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
              <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {selectedStudent.nama} · Kelas {selectedStudent.kelas}
              </p>
              <p className="mt-0.5 font-mono tabular-nums">
                NIS {selectedStudent.nis}
                {selectedStudent.nisn ? ` · NISN ${selectedStudent.nisn}` : ''} ·{' '}
                {periodScope === 'aktif'
                  ? `TA ${selectedPeriod.tahunAjaran} (${selectedPeriod.semester})`
                  : 'Rekap Seluruh Periode'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Rekam Jejak Akademik, Ibadah &amp; Karakter (Guru &amp; Admin Sekolah)
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Profil Siswa Terpadu
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Tinjau foto, biodata lengkap &amp; kontak wali murid, capaian Tahsin Tahfiz, rekap
            kehadiran, daftar prestasi, dan catatan kedisiplinan setiap siswa dalam satu lembar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setPeriodScope('aktif')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                periodScope === 'aktif'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              TA {selectedPeriod.tahunAjaran} · {selectedPeriod.semester}
            </button>
            <button
              type="button"
              onClick={() => setPeriodScope('semua')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                periodScope === 'semua'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Semua Periode
            </button>
          </div>

          <button
            type="button"
            onClick={() => triggerSafeA4Print({ orientation: 'portrait' })}
            disabled={!selectedStudent}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Profil Siswa
          </button>
        </div>
      </div>

      {/* Admin-only Firebase Cloud Photo Sync Control */}
      {isAdmin && (
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[#1C1B18] dark:text-[#F3F2EE]">
                <Cloud className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Penyimpanan Foto Siswa Online Firebase
                  </h2>
                  <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    ({firebaseProjectId})
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                  {firebaseUser
                    ? `Terhubung sebagai ${firebaseUser.email || 'Admin Sekolah'}. Foto yang diunggah di Profil Siswa otomatis tersimpan online di Firestore dan tampil di Data Siswa.`
                    : firestoreConn === 'offline'
                      ? 'Koneksi Firebase sedang offline. Periksa sambungan internet Anda.'
                      : 'Masuk dengan akun Google admin untuk mengunggah dan menyinkronkan foto profil siswa secara online di Firebase.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!firebaseUser ? (
                <GoogleSignInButton
                  onClick={handleFirebaseSignIn}
                  disabled={signingIn}
                  label={signingIn ? 'Menghubungkan...' : 'Masuk Google untuk Upload Foto'}
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handlePullPhotosFromFirebase()}
                    disabled={syncingFirebase}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${syncingFirebase ? 'animate-spin' : ''}`}
                    />
                    Muat dari Firebase
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncAllLocalPhotosToFirebase}
                    disabled={syncingFirebase}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    Sinkronkan ke Firebase
                  </button>
                  <button
                    type="button"
                    onClick={handleFirebaseSignOut}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap shrink-0"
                    title="Putuskan sesi Google Admin"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar
                  </button>
                </>
              )}
            </div>
          </div>

          {photoFeedback && (
            <p className="mt-3 rounded-md border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              {photoFeedback}
            </p>
          )}
          {photoError && (
            <p className="mt-3 rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-300">
              {photoError}
            </p>
          )}
        </div>
      )}

      {/* Student Selector Strip */}
      <section className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 print:hidden">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9E9A90] dark:text-[#A09C92]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari siswa menurut nama, NIS, atau NISN..."
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] placeholder:text-[#9E9A90] dark:placeholder:text-[#78746C] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter kelas siswa"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
            >
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c === 'Semua' ? 'Semua Kelas' : `Kelas ${c}`}
                </option>
              ))}
            </select>
          </div>

          <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums whitespace-nowrap shrink-0">
            {filteredStudents.length} siswa ditemukan
          </p>
        </div>

        {filteredStudents.length === 0 ? (
          <p className="mt-3 text-sm text-[#6B675F] dark:text-[#A09C92]">
            Tidak ada siswa yang sesuai dengan kata kunci atau kelas terpilih.
          </p>
        ) : (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {filteredStudents.map((st) => {
              const isSelected = selectedStudent?.id === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStudentId(st.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#FAF9F7] dark:bg-[#171714] text-[#1C1B18] dark:text-[#F3F2EE]'
                      : 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                  }`}
                >
                  <StudentAvatar
                    name={st.nama}
                    fotoUrl={st.fotoUrl}
                    sizeClass="h-9 w-9 text-xs"
                  />
                  <div className="min-w-0">
                    <p className="max-w-[165px] truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {st.nama}
                    </p>
                    <p className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {st.kelas} · {st.nis}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {!selectedStudent ? (
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-6 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
          Belum ada data siswa yang tersedia. Tambahkan siswa terlebih dahulu melalui menu Data
          Siswa.
        </div>
      ) : (
        <>
          {/* Photo + Identity Hero Card + 4 KPI Strip */}
          <section className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] overflow-hidden">
            <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="flex flex-col items-start gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPhotoModal(true)}
                    className="group relative shrink-0 focus:outline-none"
                    title={`Pratinjau foto ${selectedStudent.nama}`}
                  >
                    <StudentAvatar
                      name={selectedStudent.nama}
                      fotoUrl={selectedStudent.fotoUrl}
                      sizeClass="h-32 w-28 text-2xl print:h-28 print:w-24"
                    />
                    <span className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 print:hidden">
                      <Eye className="h-3 w-3" />
                      Perbesar
                    </span>
                  </button>

                  {isSafeStudentPhotoUrl(selectedStudent.fotoUrl) &&
                    selectedStudent.fotoFirebaseSyncedAt && (
                      <span
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-300 print:hidden"
                        title={`Tersimpan di Firebase: ${formatSyncDate(
                          selectedStudent.fotoFirebaseSyncedAt
                        )}`}
                      >
                        <Cloud className="h-2.5 w-2.5" />
                        Tersimpan Firebase
                      </span>
                    )}

                  {isAdmin && (
                    <div className="flex items-center gap-2 print:hidden">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                      {firebaseUser ? (
                        <button
                          type="button"
                          disabled={uploadingPhoto}
                          onClick={() => photoInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {uploadingPhoto ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Camera className="h-3 w-3" />
                          )}
                          {uploadingPhoto
                            ? 'Mengunggah...'
                            : isSafeStudentPhotoUrl(selectedStudent.fotoUrl)
                              ? 'Ganti Foto'
                              : 'Upload Foto'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={signingIn}
                          onClick={handleFirebaseSignIn}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Cloud className="h-3 w-3" />
                          {signingIn ? 'Menghubungkan...' : 'Masuk & Upload'}
                        </button>
                      )}
                      {isSafeStudentPhotoUrl(selectedStudent.fotoUrl) && (
                        <button
                          type="button"
                          disabled={uploadingPhoto}
                          onClick={() => handleRemoveStudentPhoto(selectedStudent)}
                          className="text-[11px] text-[#6B675F] dark:text-[#A09C92] hover:text-rose-700 dark:hover:text-rose-300 disabled:opacity-50 whitespace-nowrap"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                    Kelas {selectedStudent.kelas} · Angkatan {selectedStudent.tahunMasuk} ·{' '}
                    <span
                      className={
                        selectedStudent.status === 'Aktif'
                          ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                          : 'font-semibold text-amber-700 dark:text-amber-400'
                      }
                    >
                      {selectedStudent.status}
                    </span>
                  </p>
                  <h2 className="font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {selectedStudent.nama}
                  </h2>
                  <p className="font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                    NIS {selectedStudent.nis}
                    {selectedStudent.nisn ? ` · NISN ${selectedStudent.nisn}` : ''} ·{' '}
                    {selectedStudent.jenisKelamin}
                  </p>
                  {selectedClassRoom && (
                    <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                      Wali Kelas ({selectedClassRoom.ruang}):{' '}
                      <strong className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {selectedClassRoom.waliKelas}
                      </strong>
                    </p>
                  )}
                  {selectedStudent.namaOrangTua && (
                    <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                      Orang Tua/Wali: <strong className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{selectedStudent.namaOrangTua}</strong>
                      {selectedStudent.noHpOrangTua ? (
                        <span className="font-mono tabular-nums"> · {selectedStudent.noHpOrangTua}</span>
                      ) : null}
                    </p>
                  )}
                  {selectedStudent.catatanWaliKelas && (
                    <p className="max-w-2xl pt-1 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                      Catatan Wali Kelas: {selectedStudent.catatanWaliKelas}
                    </p>
                  )}
                </div>
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('biodata');
                      setEditingBio((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {editingBio ? 'Tutup Edit Biodata' : 'Sunting Biodata'}
                  </button>
                </div>
              )}
            </div>

            {/* 4 KPI Hairline Strip */}
            <div className="grid grid-cols-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] sm:grid-cols-4">
              <div className="border-b border-r border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3 sm:border-b-0">
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Capaian Tahfiz</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                  {kpi.maxJuz} Juz
                </p>
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">{studentTahsin.length} catatan setoran</p>
              </div>
              <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3 sm:border-b-0 sm:border-r">
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Ketidakhadiran Bulanan</p>
                <p
                  className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${
                    kpi.totalAbsenceDays === 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : attendanceBreakdown.Alpa > 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {kpi.totalAbsenceDays} Hari
                </p>
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92] font-mono tabular-nums">
                  Izin {attendanceBreakdown.Izin} · Sakit {attendanceBreakdown.Sakit} · Alpa{' '}
                  {attendanceBreakdown.Alpa}
                </p>
              </div>
              <div className="border-r border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3">
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Prestasi</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                  {kpi.achCount} Capaian
                </p>
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  {studentAchievements[0]?.peringkat || 'Belum ada entri periode ini'}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Skor Kedisiplinan</p>
                <p
                  className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${
                    kpi.netDiscipline >= 0 ? 'text-teal-700 dark:text-teal-400' : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {kpi.netDiscipline > 0 ? `+${kpi.netDiscipline}` : kpi.netDiscipline} Poin
                </p>
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  {selectedStudentDisciplineOnly.length} catatan karakter
                </p>
              </div>
            </div>
          </section>

          {/* Section Navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="inline-flex flex-wrap rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
              {(
                [
                  { id: 'semua', label: 'Semua Bagian' },
                  { id: 'biodata', label: 'Biodata & Wali' },
                  { id: 'tahfiz', label: `Catatan Tahfiz (${studentTahsin.length})` },
                  { id: 'kehadiran', label: `Kehadiran Bulanan (${kpi.totalAbsenceDays} hari)` },
                  { id: 'prestasi', label: `Prestasi (${studentAchievements.length})` },
                  {
                    id: 'kedisiplinan',
                    label: `Catatan Kedisiplinan (${selectedStudentDisciplineOnly.length})`,
                  },
                  {
                    id: 'magang-kegiatan',
                    label: `Magang & Kegiatan (${studentInternships.length + studentRegistrations.length})`,
                  },
                ] as { id: ProfileSection; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeSection === tab.id
                      ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                      : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section 1: Biodata & Wali */}
          <section
            className={`rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] overflow-hidden ${
              showSection('biodata') ? '' : 'hidden print:block'
            }`}
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-[#4A4740] dark:text-[#D5D2CA]" />
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Biodata Lengkap &amp; Kontak Orang Tua / Wali
                </h3>
              </div>
              <div className="flex items-center gap-3 print:hidden">
                {onNavigateMenu && (
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('data-siswa')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                  >
                    Kelola Data Siswa
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
                {canManage && !editingBio && (
                  <button
                    type="button"
                    onClick={() => setEditingBio(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline whitespace-nowrap"
                  >
                    <Pencil className="h-3 w-3" />
                    Sunting
                  </button>
                )}
              </div>
            </div>

            {editingBio && canManage ? (
              <form onSubmit={handleSaveBiodata} className="p-5 space-y-4 print:hidden">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">NIS</label>
                    <input
                      type="text"
                      value={bioForm.nis}
                      onChange={(e) => setBioForm({ ...bioForm, nis: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">NISN</label>
                    <input
                      type="text"
                      value={bioForm.nisn}
                      onChange={(e) => setBioForm({ ...bioForm, nisn: e.target.value })}
                      placeholder="10 digit NISN"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Nama Lengkap Siswa
                    </label>
                    <input
                      type="text"
                      required
                      value={bioForm.nama}
                      onChange={(e) => setBioForm({ ...bioForm, nama: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
                    <select
                      value={bioForm.kelas}
                      onChange={(e) => setBioForm({ ...bioForm, kelas: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-sm"
                    >
                      {DEFAULT_CLASSES.map((c) => (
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
                      value={bioForm.jenisKelamin}
                      onChange={(e) =>
                        setBioForm({
                          ...bioForm,
                          jenisKelamin: e.target.value as 'Laki-laki' | 'Perempuan',
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-sm"
                    >
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tahun Masuk</label>
                    <input
                      type="text"
                      value={bioForm.tahunMasuk}
                      onChange={(e) => setBioForm({ ...bioForm, tahunMasuk: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
                    <select
                      value={bioForm.status}
                      onChange={(e) =>
                        setBioForm({ ...bioForm, status: e.target.value as StudentStatus })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-sm"
                    >
                      {STUDENT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Tempat Lahir
                    </label>
                    <input
                      type="text"
                      value={bioForm.tempatLahir}
                      onChange={(e) => setBioForm({ ...bioForm, tempatLahir: e.target.value })}
                      placeholder="Kota/Kabupaten"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Tanggal Lahir
                    </label>
                    <input
                      type="date"
                      value={bioForm.tanggalLahir}
                      onChange={(e) => setBioForm({ ...bioForm, tanggalLahir: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Email Siswa</label>
                    <input
                      type="email"
                      value={bioForm.emailSiswa}
                      onChange={(e) => setBioForm({ ...bioForm, emailSiswa: e.target.value })}
                      placeholder="nama@siswa.aljannah.sch.id"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Nama Orang Tua / Wali
                    </label>
                    <input
                      type="text"
                      value={bioForm.namaOrangTua}
                      onChange={(e) => setBioForm({ ...bioForm, namaOrangTua: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      No. HP Orang Tua / Wali
                    </label>
                    <input
                      type="text"
                      value={bioForm.noHpOrangTua}
                      onChange={(e) => setBioForm({ ...bioForm, noHpOrangTua: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Alamat Domisili
                    </label>
                    <input
                      type="text"
                      value={bioForm.alamat}
                      onChange={(e) => setBioForm({ ...bioForm, alamat: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Catatan Wali Kelas / Pembina
                    </label>
                    <textarea
                      rows={2}
                      value={bioForm.catatanWaliKelas}
                      onChange={(e) =>
                        setBioForm({ ...bioForm, catatanWaliKelas: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingBio(false)}
                    className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingBio}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {savingBio ? 'Menyimpan...' : 'Simpan Biodata'}
                  </button>
                </div>
              </form>
            ) : (
              <dl className="grid divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] sm:grid-cols-2 sm:divide-y-0">
                <div className="space-y-3 p-5 sm:border-r sm:border-[#E7E5E0]">
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">Tempat, Tanggal Lahir</dt>
                    <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {selectedStudent.tempatLahir || '—'}
                      {selectedStudent.tanggalLahir
                        ? `, ${formatTanggal(selectedStudent.tanggalLahir)}`
                        : ''}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">NIS / NISN</dt>
                    <dd className="text-right font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                      {selectedStudent.nis} / {selectedStudent.nisn || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">Email Siswa</dt>
                    <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {selectedStudent.emailSiswa || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">Alamat Domisili</dt>
                    <dd className="max-w-xs text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {selectedStudent.alamat || 'Belum dilengkapi'}
                    </dd>
                  </div>
                </div>
                <div className="space-y-3 p-5">
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">Nama Orang Tua / Wali</dt>
                    <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {selectedStudent.namaOrangTua || 'Belum dilengkapi'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">No. HP Orang Tua / Wali</dt>
                    <dd className="text-right font-mono font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                      {selectedStudent.noHpOrangTua || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">Tahun Masuk &amp; Status</dt>
                    <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                      {selectedStudent.tahunMasuk} · {selectedStudent.status}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">Wali Kelas (Data Kelas)</dt>
                    <dd className="text-right font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {selectedClassRoom
                        ? `${selectedClassRoom.waliKelas} · ${selectedClassRoom.ruang}`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 text-sm">
                    <dt className="text-[#6B675F] dark:text-[#A09C92]">Catatan Wali Kelas</dt>
                    <dd className="max-w-xs text-right text-[#4A4740] dark:text-[#D5D2CA]">
                      {selectedStudent.catatanWaliKelas || '—'}
                    </dd>
                  </div>
                </div>
              </dl>
            )}
          </section>

          {/* Section 2: Catatan Tahfiz & Tahsin */}
          <section
            className={`rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] overflow-hidden ${
              showSection('tahfiz') ? '' : 'hidden print:block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
              <div className="flex items-center gap-2">
                <BookMarked className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Catatan Tahsin &amp; Tahfiz Al-Qur’an
                </h3>
                <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  · Maks. {kpi.maxJuz} Juz
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                {onNavigateMenu && (
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('tahsin-tahfiz')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    Buka Menu Data Tahfiz
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setShowTahsinForm((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Setoran Tahfiz
                  </button>
                )}
              </div>
            </div>

            {canManage && showTahsinForm && (
              <form
                onSubmit={handleQuickAddTahsin}
                className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3 print:hidden"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Program</label>
                    <select
                      value={tahsinForm.program}
                      onChange={(e) =>
                        setTahsinForm({ ...tahsinForm, program: e.target.value as TahsinProgram })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      <option value="Tahsin & Tahfiz">Tahsin &amp; Tahfiz</option>
                      <option value="Tahfiz">Tahfiz</option>
                      <option value="Tahsin">Tahsin</option>
                    </select>
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Surah / Jilid Terakhir
                    </label>
                    <input
                      type="text"
                      required
                      value={tahsinForm.surahAtauJilid}
                      onChange={(e) =>
                        setTahsinForm({ ...tahsinForm, surahAtauJilid: e.target.value })
                      }
                      placeholder="Contoh: Juz 30 · QS. Al-Mulk 1–30"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Capaian (Juz)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="30"
                      value={tahsinForm.juzTercapai}
                      onChange={(e) =>
                        setTahsinForm({ ...tahsinForm, juzTercapai: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Predikat</label>
                    <select
                      value={tahsinForm.predikat}
                      onChange={(e) =>
                        setTahsinForm({ ...tahsinForm, predikat: e.target.value as TahsinPredikat })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      <option value="Mumtaz">Mumtaz</option>
                      <option value="Jayyid Jiddan">Jayyid Jiddan</option>
                      <option value="Jayyid">Jayyid</option>
                      <option value="Perlu Bimbingan">Perlu Bimbingan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Status Target
                    </label>
                    <select
                      value={tahsinForm.statusTarget}
                      onChange={(e) =>
                        setTahsinForm({
                          ...tahsinForm,
                          statusTarget: e.target.value as TahsinTargetStatus,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      <option value="Melampaui Target">Melampaui Target</option>
                      <option value="Sesuai Target">Sesuai Target</option>
                      <option value="Perlu Murajaah">Perlu Murajaah</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Tanggal Setoran
                    </label>
                    <input
                      type="date"
                      value={tahsinForm.tanggalSetoran}
                      onChange={(e) =>
                        setTahsinForm({ ...tahsinForm, tanggalSetoran: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Pembina</label>
                    <input
                      type="text"
                      value={tahsinForm.pembina}
                      onChange={(e) => setTahsinForm({ ...tahsinForm, pembina: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Catatan Tajwid / Muraja’ah
                    </label>
                    <input
                      type="text"
                      value={tahsinForm.catatan}
                      onChange={(e) => setTahsinForm({ ...tahsinForm, catatan: e.target.value })}
                      placeholder="Catatan pengampu..."
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTahsinForm(false)}
                    className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuick}
                    className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                  >
                    Simpan Catatan Tahfiz
                  </button>
                </div>
              </form>
            )}

            {studentTahsin.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#6B675F] dark:text-[#A09C92]">
                Belum ada catatan setoran Tahsin/Tahfiz untuk {selectedStudent.nama} pada pilihan
                periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                      <th className="px-4 py-2.5">Tanggal</th>
                      <th className="px-4 py-2.5">Program</th>
                      <th className="px-4 py-2.5">Surah / Jilid</th>
                      <th className="px-4 py-2.5">Juz</th>
                      <th className="px-4 py-2.5">Predikat &amp; Target</th>
                      <th className="px-4 py-2.5">Pembina &amp; Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                    {studentTahsin.map((t) => (
                      <tr key={t.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                          {formatTanggal(t.tanggalSetoran)}
                          <span className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                            {t.tahunAjaran} · {t.semester}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {t.program}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {t.surahAtauJilid}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {t.juzTercapai} Juz
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                          <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{t.predikat}</span>
                          <span className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">{t.statusTarget}</span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                          <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{t.pembina}</p>
                          {t.catatan && <p className="mt-0.5 text-[#6B675F] dark:text-[#A09C92]">{t.catatan}</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 3: Rekap Ketidakhadiran Bulanan Siswa (Izin, Sakit, Alpa) */}
          <section
            className={`rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] overflow-hidden ${
              showSection('kehadiran') ? '' : 'hidden print:block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <CalendarCheck2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Rekap Kehadiran Bulanan (Izin, Sakit, Alpa)
                </h3>
                <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  · Izin {attendanceBreakdown.Izin} hari · Sakit {attendanceBreakdown.Sakit} hari ·
                  Alpa {attendanceBreakdown.Alpa} hari
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                {onNavigateMenu && canManage && (
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('kehadiran-siswa')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    Buka Menu Data Kehadiran
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setShowAttendanceForm((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Catat Bulanan
                  </button>
                )}
              </div>
            </div>

            {canManage && showAttendanceForm && (
              <form
                onSubmit={handleQuickAddAttendance}
                className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3 print:hidden"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Bulan</label>
                    <input
                      type="month"
                      required
                      value={attendanceForm.bulan}
                      onChange={(e) =>
                        setAttendanceForm({ ...attendanceForm, bulan: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Jenis Ketidakhadiran
                    </label>
                    <select
                      value={attendanceForm.status}
                      onChange={(e) =>
                        setAttendanceForm({
                          ...attendanceForm,
                          status: e.target.value as AttendanceStatus,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      <option value="Izin">Izin</option>
                      <option value="Sakit">Sakit</option>
                      <option value="Alpa">Alpa</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Jumlah Hari
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={attendanceForm.jumlahHari}
                      onChange={(e) =>
                        setAttendanceForm({
                          ...attendanceForm,
                          jumlahHari: Number(e.target.value) || 1,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Dicatat Oleh
                    </label>
                    <input
                      type="text"
                      value={attendanceForm.dicatatOleh}
                      onChange={(e) =>
                        setAttendanceForm({ ...attendanceForm, dicatatOleh: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Keterangan
                    </label>
                    <input
                      type="text"
                      value={attendanceForm.keterangan}
                      onChange={(e) =>
                        setAttendanceForm({ ...attendanceForm, keterangan: e.target.value })
                      }
                      placeholder="Keterangan surat izin / sakit atau catatan bulanan..."
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Tindak Lanjut
                    </label>
                    <input
                      type="text"
                      value={attendanceForm.tindakLanjut}
                      onChange={(e) =>
                        setAttendanceForm({ ...attendanceForm, tindakLanjut: e.target.value })
                      }
                      placeholder="Misal: Konfirmasi orang tua..."
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAttendanceForm(false)}
                    className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuick}
                    className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                  >
                    Simpan Rekap Bulanan
                  </button>
                </div>
              </form>
            )}

            {studentAttendance.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#6B675F] dark:text-[#A09C92]">
                Nihil — belum ada catatan ketidakhadiran bulanan (Izin, Sakit, atau Alpa) untuk{' '}
                {selectedStudent.nama} pada pilihan periode ini.
              </p>
            ) : (
              <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {/* Ringkasan Akumulasi per Bulan */}
                <div className="overflow-x-auto bg-[#FCFBF9] dark:bg-[#171714]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                        <th className="px-4 py-2">Rekap per Bulan</th>
                        <th className="px-4 py-2 text-amber-800 dark:text-amber-300">Izin</th>
                        <th className="px-4 py-2 text-sky-800 dark:text-sky-300">Sakit</th>
                        <th className="px-4 py-2 text-rose-800 dark:text-rose-300">Alpa</th>
                        <th className="px-4 py-2">Total Hari</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] font-mono tabular-nums">
                      {monthlyAttendanceRecap.map((row) => (
                        <tr key={row.bulan}>
                          <td className="px-4 py-2 font-sans font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {formatBulan(row.bulan)}
                          </td>
                          <td className="px-4 py-2 text-amber-700 dark:text-amber-400">{row.Izin} hari</td>
                          <td className="px-4 py-2 text-sky-700 dark:text-sky-400">{row.Sakit} hari</td>
                          <td className="px-4 py-2 text-rose-700 dark:text-rose-400">{row.Alpa} hari</td>
                          <td className="px-4 py-2 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {row.totalHari} hari
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Rincian Catatan Ketidakhadiran Bulanan */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                        <th className="px-4 py-2.5">Bulan</th>
                        <th className="px-4 py-2.5">Jenis Ketidakhadiran</th>
                        <th className="px-4 py-2.5">Jumlah Hari</th>
                        <th className="px-4 py-2.5">Keterangan &amp; Tindak Lanjut</th>
                        <th className="px-4 py-2.5">Pencatat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                      {studentAttendance.map((a) => (
                        <tr key={a.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                            {formatBulan((a.bulan || a.tanggal).slice(0, 7))}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold">
                            <span
                              className={
                                a.status === 'Izin'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : a.status === 'Sakit'
                                  ? 'text-sky-700 dark:text-sky-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }
                            >
                              {a.status}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] tabular-nums">
                            {Math.max(1, Number(a.jumlahHari) || 1)} hari
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                            <p>{a.keterangan || '—'}</p>
                            {a.tindakLanjut && a.tindakLanjut !== 'Tidak ada' && (
                              <p className="mt-0.5 text-[11px] text-amber-800 dark:text-amber-300">
                                Tindak lanjut: {a.tindakLanjut}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#6B675F] dark:text-[#A09C92]">{a.dicatatOleh}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* Section 4: Prestasi Siswa */}
          <section
            className={`rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] overflow-hidden ${
              showSection('prestasi') ? '' : 'hidden print:block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Prestasi &amp; Penghargaan</h3>
                <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  · {studentAchievements.length} capaian
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                {onNavigateMenu && (
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('prestasi-siswa')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    Buka Menu Data Prestasi
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setShowAchievementForm((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Prestasi
                  </button>
                )}
              </div>
            </div>

            {canManage && showAchievementForm && (
              <form
                onSubmit={handleQuickAddAchievement}
                className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3 print:hidden"
              >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Nama Prestasi / Kejuaraan
                    </label>
                    <input
                      type="text"
                      required
                      value={achievementForm.namaPrestasi}
                      onChange={(e) =>
                        setAchievementForm({ ...achievementForm, namaPrestasi: e.target.value })
                      }
                      placeholder="Contoh: Olimpiade Sains Kabupaten"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori</label>
                    <select
                      value={achievementForm.kategori}
                      onChange={(e) =>
                        setAchievementForm({
                          ...achievementForm,
                          kategori: e.target.value as AchievementCategory,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      <option value="Akademik & Sains">Akademik &amp; Sains</option>
                      <option value="Keagamaan & Tahfiz">Keagamaan &amp; Tahfiz</option>
                      <option value="Olahraga">Olahraga</option>
                      <option value="Seni & Budaya">Seni &amp; Budaya</option>
                      <option value="Riset & Teknologi">Riset &amp; Teknologi</option>
                      <option value="Organisasi & Sosial">Organisasi &amp; Sosial</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Tingkat</label>
                    <select
                      value={achievementForm.tingkat}
                      onChange={(e) =>
                        setAchievementForm({
                          ...achievementForm,
                          tingkat: e.target.value as AchievementLevel,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      <option value="Sekolah">Sekolah</option>
                      <option value="Kabupaten/Kota">Kabupaten/Kota</option>
                      <option value="Provinsi">Provinsi</option>
                      <option value="Nasional">Nasional</option>
                      <option value="Internasional">Internasional</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Peringkat
                    </label>
                    <select
                      value={achievementForm.peringkat}
                      onChange={(e) =>
                        setAchievementForm({
                          ...achievementForm,
                          peringkat: e.target.value as AchievementRank,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      <option value="Juara 1 / Emas">Juara 1 / Emas</option>
                      <option value="Juara 2 / Perak">Juara 2 / Perak</option>
                      <option value="Juara 3 / Perunggu">Juara 3 / Perunggu</option>
                      <option value="Harapan / Finalis">Harapan / Finalis</option>
                      <option value="Penghargaan Khusus">Penghargaan Khusus</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Penyelenggara
                    </label>
                    <input
                      type="text"
                      value={achievementForm.penyelenggara}
                      onChange={(e) =>
                        setAchievementForm({ ...achievementForm, penyelenggara: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Pembimbing
                    </label>
                    <input
                      type="text"
                      value={achievementForm.pembimbing}
                      onChange={(e) =>
                        setAchievementForm({ ...achievementForm, pembimbing: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Tanggal Raih
                    </label>
                    <input
                      type="date"
                      value={achievementForm.tanggalRaih}
                      onChange={(e) =>
                        setAchievementForm({ ...achievementForm, tanggalRaih: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAchievementForm(false)}
                    className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuick}
                    className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                  >
                    Simpan Prestasi
                  </button>
                </div>
              </form>
            )}

            {studentAchievements.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#6B675F] dark:text-[#A09C92]">
                Belum ada catatan prestasi untuk {selectedStudent.nama} pada pilihan periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                      <th className="px-4 py-2.5">Tanggal</th>
                      <th className="px-4 py-2.5">Nama Prestasi</th>
                      <th className="px-4 py-2.5">Kategori &amp; Tingkat</th>
                      <th className="px-4 py-2.5">Peringkat</th>
                      <th className="px-4 py-2.5">Penyelenggara &amp; Pembimbing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                    {studentAchievements.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                          {formatTanggal(p.tanggalRaih)}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          <p>{p.namaPrestasi}</p>
                          {p.catatan && (
                            <p className="mt-0.5 text-xs font-normal text-[#6B675F] dark:text-[#A09C92]">{p.catatan}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                          <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{p.kategori}</span>
                          <span className="block text-[11px] text-teal-700 dark:text-teal-400">{p.tingkat}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {p.peringkat}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                          <p>{p.penyelenggara}</p>
                          <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">Pembimbing: {p.pembimbing}</p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 5: Catatan Kedisiplinan */}
          <section
            className={`rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] overflow-hidden ${
              showSection('kedisiplinan') ? '' : 'hidden print:block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#1C1B18] dark:text-[#F3F2EE]" />
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Catatan Kedisiplinan
                </h3>
                <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  · Skor Bersih {kpi.netDiscipline > 0 ? `+${kpi.netDiscipline}` : kpi.netDiscipline}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                {onNavigateMenu && (
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('catatan-kedisiplinan')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    Buka Menu Kedisiplinan
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
                <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-0.5">
                  <button
                    type="button"
                    onClick={() => setDisciplineScope('siswa')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      disciplineScope === 'siswa'
                        ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                        : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                    }`}
                  >
                    Siswa Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisciplineScope('semua')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      disciplineScope === 'semua'
                        ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                        : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                    }`}
                  >
                    Semua Siswa
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    exportDisciplineToCsv(
                      studentDiscipline,
                      disciplineScope === 'siswa'
                        ? `kedisiplinan-${selectedStudent.nama.toLowerCase().replace(/\s+/g, '-')}`
                        : `kedisiplinan-semua-siswa-${selectedPeriod.tahunAjaran.replace('/', '-')}`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh CSV
                </button>

                {canManage && (
                  <>
                    <FormatToolbar
                      onDownloadFormat={() => downloadDisciplineFormat(selectedPeriod)}
                      onImportFile={async (file) => {
                        const items = await parseDisciplineCsv(file, selectedPeriod);
                        for (const item of items) {
                          await onAddDiscipline(item);
                        }
                        return { imported: items.length };
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => setShowDisciplineForm((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-2.5 py-1 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Kedisiplinan
                    </button>
                  </>
                )}
              </div>
            </div>

            {canManage && showDisciplineForm && (
              <form
                onSubmit={handleQuickAddDiscipline}
                className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3 print:hidden"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Catat Kedisiplinan untuk {selectedStudent.nama} ({selectedStudent.kelas})
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowDisciplineForm(false)}
                    className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal</label>
                    <input
                      type="date"
                      value={disciplineForm.tanggal}
                      onChange={(e) =>
                        setDisciplineForm({ ...disciplineForm, tanggal: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Kategori Kedisiplinan
                    </label>
                    <input
                      type="text"
                      required
                      value={disciplineForm.kategori}
                      onChange={(e) =>
                        setDisciplineForm({ ...disciplineForm, kategori: e.target.value })
                      }
                      placeholder="Misal: Ketertiban & Ibadah Pagi"
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Jenis</label>
                    <select
                      value={disciplineForm.jenis}
                      onChange={(e) =>
                        setDisciplineForm({
                          ...disciplineForm,
                          jenis: e.target.value as DisciplineType,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      {DISCIPLINE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Besar Poin (angka)
                    </label>
                    <input
                      type="number"
                      value={disciplineForm.poin}
                      onChange={(e) =>
                        setDisciplineForm({ ...disciplineForm, poin: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Status</label>
                    <select
                      value={disciplineForm.status}
                      onChange={(e) =>
                        setDisciplineForm({
                          ...disciplineForm,
                          status: e.target.value as DisciplineStatus,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    >
                      {DISCIPLINE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Deskripsi Kejadian / Apresiasi
                    </label>
                    <input
                      type="text"
                      value={disciplineForm.deskripsi}
                      onChange={(e) =>
                        setDisciplineForm({ ...disciplineForm, deskripsi: e.target.value })
                      }
                      placeholder="Uraian singkat perilaku atau apresiasi..."
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                      Tindak Lanjut Pembinaan
                    </label>
                    <input
                      type="text"
                      value={disciplineForm.tindakLanjut}
                      onChange={(e) =>
                        setDisciplineForm({ ...disciplineForm, tindakLanjut: e.target.value })
                      }
                      placeholder="Langkah pembinaan atau apresiasi..."
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">Pelapor</label>
                    <input
                      type="text"
                      value={disciplineForm.pelapor}
                      onChange={(e) =>
                        setDisciplineForm({ ...disciplineForm, pelapor: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDisciplineForm(false)}
                    className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuick}
                    className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                  >
                    Simpan Catatan Kedisiplinan
                  </button>
                </div>
              </form>
            )}

            {studentDiscipline.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#6B675F] dark:text-[#A09C92]">
                Belum ada catatan kedisiplinan pada filter yang dipilih.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                      <th className="px-4 py-2.5">Tanggal</th>
                      {disciplineScope === 'semua' && <th className="px-4 py-2.5">Siswa</th>}
                      <th className="px-4 py-2.5">Kategori &amp; Jenis</th>
                      <th className="px-4 py-2.5">Poin</th>
                      <th className="px-4 py-2.5">Deskripsi &amp; Tindak Lanjut</th>
                      <th className="px-4 py-2.5">Status</th>
                      {canManage && <th className="px-4 py-2.5 print:hidden">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                    {studentDiscipline.map((d) => (
                      <tr key={d.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                          {formatTanggal(d.tanggal)}
                          <span className="block text-[11px] text-[#6B675F] dark:text-[#A09C92]">{d.pelapor}</span>
                        </td>
                        {disciplineScope === 'semua' && (
                          <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{d.namaSiswa}</p>
                            <p className="text-[#6B675F] dark:text-[#A09C92]">{d.kelas}</p>
                          </td>
                        )}
                        <td className="px-4 py-2.5 text-xs">
                          <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{d.kategori}</p>
                          <p
                            className={
                              d.jenis === 'Apresiasi / Poin Positif'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : d.jenis === 'Pembinaan Ringan'
                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                : 'text-rose-700 dark:text-rose-400 font-medium'
                            }
                          >
                            {d.jenis}
                          </p>
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-2.5 font-mono text-xs font-bold tabular-nums ${
                            d.poin >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {d.poin > 0 ? `+${d.poin}` : d.poin}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                          <p>{d.deskripsi || '—'}</p>
                          {d.tindakLanjut && (
                            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                              Tindak lanjut: {d.tindakLanjut}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                          {canManage ? (
                            <>
                              <select
                                aria-label={`Status kedisiplinan ${d.namaSiswa}`}
                                value={d.status}
                                onChange={(e) =>
                                  onUpdateDiscipline(d.id, {
                                    status: e.target.value as DisciplineStatus,
                                  })
                                }
                                className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs text-[#1C1B18] dark:text-[#F3F2EE] print:hidden"
                              >
                                {DISCIPLINE_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                              <span className="hidden print:inline font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                {d.status}
                              </span>
                            </>
                          ) : (
                            <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{d.status}</span>
                          )}
                        </td>
                        {canManage && (
                          <td className="whitespace-nowrap px-4 py-2.5 print:hidden">
                            <button
                              type="button"
                              onClick={() => onDeleteDiscipline(d.id)}
                              className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-rose-50 dark:hover:bg-rose-950/65 hover:text-rose-700 dark:hover:text-rose-300"
                              title="Hapus catatan kedisiplinan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 6: Data Magang & Kegiatan Terdaftar */}
          <section
            className={`rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] overflow-hidden ${
              showSection('magang-kegiatan') ? '' : 'hidden print:block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Briefcase className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Riwayat Magang &amp; Kegiatan Sekolah Terdaftar
                </h3>
                <span className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  · {studentInternships.length} magang · {studentRegistrations.length} kegiatan
                </span>
              </div>
              {onNavigateMenu && (
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('data-magang')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    Buka Data Magang
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateMenu('pendaftaran')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                  >
                    Buka Pendaftaran
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {studentInternships.length === 0 && studentRegistrations.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#6B675F] dark:text-[#A09C92]">
                Belum ada penempatan magang atau pendaftaran kegiatan sekolah untuk{' '}
                {selectedStudent.nama}.
              </p>
            ) : (
              <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {studentInternships.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                          <th className="px-4 py-2.5">Instansi / Mitra Magang</th>
                          <th className="px-4 py-2.5">Bidang</th>
                          <th className="px-4 py-2.5">Periode</th>
                          <th className="px-4 py-2.5">Pembimbing Sekolah</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                        {studentInternships.map((m) => (
                          <tr key={m.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                            <td className="px-4 py-2.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {m.instansi}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 text-xs text-teal-800 dark:text-teal-300 font-medium">
                              {m.bidang}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                              {m.periode}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                              {m.pembimbingSekolah}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              {m.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {studentRegistrations.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-[11px] font-semibold uppercase tracking-wide text-[#6B675F] dark:text-[#A09C92]">
                          <th className="px-4 py-2.5">Kegiatan Terdaftar (Pendaftaran Daring)</th>
                          <th className="px-4 py-2.5">Periode</th>
                          <th className="px-4 py-2.5">Catatan Pendaftar</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                        {studentRegistrations.map((r) => (
                          <tr key={r.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                            <td className="px-4 py-2.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {r.activityName}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                              {r.tahunAjaran} · {r.semester}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                              {r.alasan || '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                              {r.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* Portrait Lightbox Modal for Profil Siswa */}
      {showPhotoModal && selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          onClick={() => setShowPhotoModal(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3">
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Pratinjau Foto Siswa</h3>
              <button
                type="button"
                onClick={() => setShowPhotoModal(false)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex justify-center">
                <StudentAvatar
                  name={selectedStudent.nama}
                  fotoUrl={selectedStudent.fotoUrl}
                  sizeClass="h-56 w-48 text-3xl"
                />
              </div>

              <div className="space-y-1 text-center">
                <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  NIS {selectedStudent.nis}
                  {selectedStudent.nisn ? ` · NISN ${selectedStudent.nisn}` : ''}
                </p>
                <h4 className="font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {selectedStudent.nama}
                </h4>
                <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  Kelas {selectedStudent.kelas} · {selectedStudent.status}
                </p>
                {selectedStudent.fotoFirebaseSyncedAt && (
                  <p className="pt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                    Tersimpan online di Firebase · {formatSyncDate(selectedStudent.fotoFirebaseSyncedAt)}
                  </p>
                )}
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-4">
                  {firebaseUser ? (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhoto}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {isSafeStudentPhotoUrl(selectedStudent.fotoUrl)
                        ? 'Ganti Foto via Firebase'
                        : 'Upload Foto ke Firebase'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleFirebaseSignIn}
                      disabled={signingIn}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                    >
                      <Cloud className="h-3.5 w-3.5" />
                      Masuk Google Admin untuk Upload
                    </button>
                  )}

                  {isSafeStudentPhotoUrl(selectedStudent.fotoUrl) && (
                    <button
                      type="button"
                      onClick={() => handleRemoveStudentPhoto(selectedStudent)}
                      disabled={uploadingPhoto}
                      className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/75 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus Foto
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
