import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  Camera,
  Check,
  Cloud,
  ContactRound,
  Download,
  Eye,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { StudentItem, StudentStatus } from '../types/portal';
import { ConfirmDialog } from './ConfirmDialog';
import { FormatToolbar } from './FormatToolbar';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PrintConfidentialityFooter } from './SecurityIndicators';
import { exportStudentsToCsv } from '../utils/formatters';
import { downloadStudentFormat, parseStudentCsv } from '../utils/formatTemplates';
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

interface StudentsViewProps {
  schoolName?: string;
  students: StudentItem[];
  canManage: boolean;
  isAdmin: boolean;
  onAddStudent: (payload: Omit<StudentItem, 'id'>) => Promise<StudentItem | void>;
  onUpdateStudent: (id: string, patch: Partial<StudentItem>) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onOpenStudentProfile?: (studentIdOrName: string) => void;
  onOpenTransferRecord?: (transferIdOrStudent: string) => void;
  highlightedStudentId?: string | null;
  onClearHighlightedStudent?: () => void;
}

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

function isStudentPindahan(item: StudentItem): boolean {
  return Boolean(
    item.isPindahan ||
      item.pindahanId ||
      (item.keterangan && /pindahan/i.test(item.keterangan))
  );
}

function getStudentPindahanLabel(item: StudentItem): string {
  if (!isStudentPindahan(item)) return item.keterangan || 'Reguler';
  if (item.jenisPindahan) return `Pindahan (${item.jenisPindahan})`;
  return item.keterangan || 'Pindahan';
}

function getStudentInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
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

interface StudentAvatarProps {
  nama: string;
  fotoUrl?: string;
  className?: string;
  textClassName?: string;
}

function StudentAvatar({
  nama,
  fotoUrl,
  className = 'h-12 w-12 rounded-xl',
  textClassName = 'text-sm',
}: StudentAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [fotoUrl]);

  const validUrl = isSafeStudentPhotoUrl(fotoUrl) && !imgError ? fotoUrl : '';

  if (validUrl) {
    return (
      <div
        className={`shrink-0 overflow-hidden border border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] ${className}`}
      >
        <img
          src={validUrl}
          alt={`Foto ${nama}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center border border-[#D6D3CB] dark:border-[#3A3833] bg-[#F4F3F0] dark:bg-[#252420] font-serif font-semibold text-[#4A4740] dark:text-[#D5D2CA] ${className} ${textClassName}`}
      aria-label={`Inisial ${nama}`}
    >
      {getStudentInitials(nama)}
    </div>
  );
}

export function StudentsView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  students,
  canManage,
  isAdmin,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onOpenStudentProfile,
  onOpenTransferRecord,
  highlightedStudentId,
  onClearHighlightedStudent,
}: StudentsViewProps) {
  const [viewMode, setViewMode] = useState<'foto' | 'tabel' | 'matriks'>('foto');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [genderFilter, setGenderFilter] = useState<string>('Semua');
  const [yearFilter, setYearFilter] = useState<string>('Semua');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [keteranganFilter, setKeteranganFilter] = useState<string>('Semua');
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    nis: '',
    nama: '',
    kelas: '10 X',
    jenisKelamin: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    tahunMasuk: String(new Date().getFullYear()),
    status: 'Aktif' as StudentStatus,
    keterangan: '',
  });
  const [newStudentPhoto, setNewStudentPhoto] = useState<CompressedStudentPhoto | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    nis: '',
    nama: '',
    kelas: '10 X',
    jenisKelamin: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    tahunMasuk: '',
    status: 'Aktif' as StudentStatus,
    keterangan: '',
  });

  // Firebase Photo Storage states (Upload/Sync enabled for Admin)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firestoreConn, setFirestoreConn] = useState<FirestoreConnectionState>('checking');
  const [signingIn, setSigningIn] = useState(false);
  const [uploadingStudentId, setUploadingStudentId] = useState<string | null>(null);
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [previewStudentId, setPreviewStudentId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    run: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetStudentRef = useRef<StudentItem | null>(null);
  const newStudentFileRef = useRef<HTMLInputElement | null>(null);
  const hasAutoPulledRef = useRef(false);
  const studentRowRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!highlightedStudentId) return;
    const match = students.find(
      (s) =>
        s.id === highlightedStudentId ||
        s.nama.trim().toLowerCase() === highlightedStudentId.trim().toLowerCase()
    );
    if (match) {
      setSearch('');
      setClassFilter('Semua');
      setGenderFilter('Semua');
      setYearFilter('Semua');
      setStatusFilter('Semua');
      setKeteranganFilter('Semua');
      setViewMode('tabel');
      setActiveHighlightId(match.id);
      window.setTimeout(() => {
        studentRowRefs.current[match.id]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 90);
    }
    onClearHighlightedStudent?.();
  }, [highlightedStudentId, students, onClearHighlightedStudent]);

  const studentsRef = useRef(students);
  studentsRef.current = students;

  const handlePullPhotosFromFirebase = useCallback(
    async (userOverride?: User, silent = false) => {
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

  const previewStudent = useMemo(
    () => students.find((s) => s.id === previewStudentId) || null,
    [students, previewStudentId]
  );

  const photoCount = useMemo(
    () => students.filter((s) => isSafeStudentPhotoUrl(s.fotoUrl)).length,
    [students]
  );

  const classOptions = useMemo(() => {
    const extras = Array.from(
      new Set(students.map((s) => s.kelas).filter((c) => !DEFAULT_CLASSES.includes(c)))
    ).sort();
    return ['Semua', ...DEFAULT_CLASSES, ...extras];
  }, [students]);

  const yearOptions = useMemo(() => {
    const unique = Array.from(new Set(students.map((s) => s.tahunMasuk))).sort((a, b) =>
      b.localeCompare(a)
    );
    return ['Semua', ...unique];
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.jenisPindahan !== 'Keluar')
      .filter((s) => (classFilter === 'Semua' ? true : s.kelas === classFilter))
      .filter((s) => (genderFilter === 'Semua' ? true : s.jenisKelamin === genderFilter))
      .filter((s) => (yearFilter === 'Semua' ? true : s.tahunMasuk === yearFilter))
      .filter((s) => (statusFilter === 'Semua' ? true : s.status === statusFilter))
      .filter((s) => {
        if (keteranganFilter === 'Semua') return true;
        const pindahan = isStudentPindahan(s);
        if (keteranganFilter === 'Pindahan') return pindahan;
        return !pindahan;
      })
      .filter((s) => {
        if (!q) return true;
        return (
          s.nama.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.kelas.toLowerCase().includes(q) ||
          s.tahunMasuk.toLowerCase().includes(q) ||
          (s.keterangan || '').toLowerCase().includes(q) ||
          (s.asalAtauTujuanSekolah || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const clsCmp = a.kelas.localeCompare(b.kelas, 'id');
        if (clsCmp !== 0) return clsCmp;
        return a.nama.localeCompare(b.nama, 'id');
      });
  }, [
    students,
    search,
    classFilter,
    genderFilter,
    yearFilter,
    statusFilter,
    keteranganFilter,
  ]);

  const visibleClasses = useMemo(() => {
    const classesInFiltered = Array.from(new Set(filtered.map((s) => s.kelas))).sort((a, b) => {
      const ia = DEFAULT_CLASSES.indexOf(a);
      const ib = DEFAULT_CLASSES.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'id');
    });
    if (classFilter !== 'Semua') return [classFilter];
    return classesInFiltered;
  }, [filtered, classFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    classFilter !== 'Semua' ||
    genderFilter !== 'Semua' ||
    yearFilter !== 'Semua' ||
    statusFilter !== 'Semua' ||
    keteranganFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setClassFilter('Semua');
    setGenderFilter('Semua');
    setYearFilter('Semua');
    setStatusFilter('Semua');
    setKeteranganFilter('Semua');
  }

  function handlePrint() {
    if (!canManage) return;
    triggerSafeA4Print({ orientation: 'landscape' });
  }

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

  function triggerPhotoPicker(student: StudentItem) {
    if (!isAdmin) return;
    setPhotoError('');
    setPhotoFeedback('');
    if (!firebaseUser) {
      setPhotoError(
        'Silakan masuk dengan akun Google admin di panel Firebase di atas terlebih dahulu agar foto tersimpan online.'
      );
      return;
    }
    uploadTargetStudentRef.current = student;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }

  async function handleStudentPhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetStudent = uploadTargetStudentRef.current;
    e.target.value = '';
    if (!file || !targetStudent || !isAdmin) return;

    if (!firebaseUser) {
      setPhotoError('Sesi Google admin diperlukan untuk mengunggah foto ke Firebase.');
      return;
    }

    setUploadingStudentId(targetStudent.id);
    setPhotoError('');
    setPhotoFeedback('');
    try {
      const compressed = await compressStudentPhoto(file);
      const { syncedAt } = await saveStudentPhotoToFirestore(
        targetStudent,
        compressed,
        firebaseUser
      );
      await onUpdateStudent(targetStudent.id, {
        fotoUrl: compressed.dataUrl,
        fotoFileName: compressed.fileName,
        fotoFirebaseSyncedAt: syncedAt,
      });
      setPhotoFeedback(
        `Foto ${targetStudent.nama} berhasil diunggah & disimpan ke Firebase (${Math.round(
          compressed.sizeBytes / 1024
        )} KB).`
      );
    } catch (err) {
      setPhotoError(formatStudentPhotoError(err));
    } finally {
      setUploadingStudentId(null);
      uploadTargetStudentRef.current = null;
    }
  }

  async function handleRemoveStudentPhoto(student: StudentItem) {
    if (!isAdmin) return;
    setUploadingStudentId(student.id);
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
      setUploadingStudentId(null);
    }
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

  async function handleNewStudentPhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressStudentPhoto(file);
      setNewStudentPhoto(compressed);
    } catch (err) {
      setPhotoError(formatStudentPhotoError(err));
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.nama.trim() || !formState.kelas.trim()) return;
    setSubmitting(true);
    setPhotoError('');
    try {
      const created = await onAddStudent({
        nis: formState.nis.trim() || `NIS-${Math.floor(100000 + Math.random() * 899999)}`,
        nama: formState.nama.trim(),
        kelas: formState.kelas.trim(),
        jenisKelamin: formState.jenisKelamin,
        tahunMasuk: formState.tahunMasuk.trim() || String(new Date().getFullYear()),
        status: formState.status,
        ...(formState.keterangan.trim()
          ? {
              keterangan: formState.keterangan.trim(),
              isPindahan: /pindahan/i.test(formState.keterangan),
            }
          : {}),
        ...(isAdmin && newStudentPhoto
          ? {
              fotoUrl: newStudentPhoto.dataUrl,
              fotoFileName: newStudentPhoto.fileName,
            }
          : {}),
      });

      if (isAdmin && newStudentPhoto && created && firebaseUser) {
        const { syncedAt } = await saveStudentPhotoToFirestore(
          created,
          newStudentPhoto,
          firebaseUser
        );
        await onUpdateStudent(created.id, {
          fotoUrl: newStudentPhoto.dataUrl,
          fotoFileName: newStudentPhoto.fileName,
          fotoFirebaseSyncedAt: syncedAt,
        });
        setPhotoFeedback(`Data dan foto ${created.nama} berhasil disimpan ke Firebase.`);
      }

      setFormState((prev) => ({ ...prev, nis: '', nama: '', keterangan: '' }));
      setNewStudentPhoto(null);
      setShowAddForm(false);
    } catch (err) {
      setPhotoError(formatStudentPhotoError(err));
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: StudentItem) {
    setEditingId(item.id);
    setEditState({
      nis: item.nis,
      nama: item.nama,
      kelas: item.kelas,
      jenisKelamin: item.jenisKelamin,
      tahunMasuk: item.tahunMasuk,
      status: item.status,
      keterangan: item.keterangan || '',
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.nama.trim() || !editState.kelas.trim()) return;
    await onUpdateStudent(id, {
      nis: editState.nis.trim(),
      nama: editState.nama.trim(),
      kelas: editState.kelas.trim(),
      jenisKelamin: editState.jenisKelamin,
      tahunMasuk: editState.tahunMasuk.trim(),
      status: editState.status,
      keterangan: editState.keterangan.trim(),
      isPindahan: /pindahan/i.test(editState.keterangan),
    });
    setEditingId(null);
  }

  const activeCount = useMemo(
    () => filtered.filter((s) => s.status === 'Aktif').length,
    [filtered]
  );

  const printModeLabel =
    viewMode === 'foto'
      ? 'GALERI FOTO SISWA'
      : viewMode === 'tabel'
        ? 'TAMPILAN TABEL'
        : 'MATRIKS KELAS';

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Hidden input for per-student Admin photo upload */}
      {isAdmin && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleStudentPhotoSelected}
        />
      )}

      {/* Dedicated Print Header */}
      <div className="hidden border-b-2 border-[#1C1B18] dark:border-[#E8E6DF] pb-3 print:block">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A4740] dark:text-[#D5D2CA]">
              {schoolName}
            </p>
            <h1 className="mt-0.5 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
              DATA INDUK SISWA — {printModeLabel}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Buku Induk Siswa Aktif &amp; Angkatan</p>
            <p className="mt-0.5 font-mono tabular-nums">
              Total ditampilkan: {filtered.length} siswa ({activeCount} aktif)
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Kelas:</strong> {classFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Jenis Kelamin:</strong> {genderFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Angkatan:</strong> {yearFilter}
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
            {filtered.length} siswa ditampilkan · {activeCount} aktif · {photoCount} memiliki foto
            profil
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Siswa Sekolah
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Direktori foto profil, kelas, angkatan masuk, dan status peserta didik yang terhubung
            langsung dengan Profil Siswa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            <button
              type="button"
              onClick={() => setViewMode('foto')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'foto'
                  ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                  : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              Galeri Foto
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
              Matriks Kelas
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
                Cetak {viewMode === 'foto' ? 'Foto' : viewMode === 'tabel' ? 'Tabel' : 'Matriks'}
              </button>

              <button
                type="button"
                onClick={() =>
                  exportStudentsToCsv(
                    filtered,
                    classFilter === 'Semua'
                      ? 'data-siswa-semua-kelas'
                      : `data-siswa-${classFilter.toLowerCase().replace(/\s+/g, '-')}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadStudentFormat()}
                onImportFile={async (file) => {
                  const items = await parseStudentCsv(file);
                  for (const item of items) {
                    await onAddStudent(item);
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
                Tambah Data Siswa
              </button>
            </>
          )}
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
                    ? `Terhubung sebagai ${firebaseUser.email || 'Admin Sekolah'}. Foto siswa yang diunggah otomatis tersimpan online di Firestore dan sinkron ke Profil Siswa.`
                    : firestoreConn === 'offline'
                      ? 'Koneksi Firebase sedang offline. Periksa sambungan internet Anda.'
                      : 'Masuk dengan akun Google admin untuk mengunggah dan menyinkronkan foto siswa secara online di Firebase.'}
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

      {/* Add Student Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Input Data Siswa Baru</h2>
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">NIS / NISN</label>
              <input
                type="text"
                value={formState.nis}
                onChange={(e) => setFormState({ ...formState, nis: e.target.value })}
                placeholder="Contoh: 26271001"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nama Lengkap Siswa</label>
              <input
                type="text"
                required
                value={formState.nama}
                onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                placeholder="Contoh: Ahmad Fauzan Ramadhan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kelas</label>
              <select
                value={formState.kelas}
                onChange={(e) => setFormState({ ...formState, kelas: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {DEFAULT_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jenis Kelamin</label>
              <select
                value={formState.jenisKelamin}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    jenisKelamin: e.target.value as 'Laki-laki' | 'Perempuan',
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tahun Masuk</label>
              <input
                type="text"
                value={formState.tahunMasuk}
                onChange={(e) => setFormState({ ...formState, tahunMasuk: e.target.value })}
                placeholder="2026"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-3">
              <div className="flex items-center gap-3">
                <StudentAvatar
                  nama={formState.nama || 'Siswa'}
                  fotoUrl={newStudentPhoto?.dataUrl}
                  className="h-12 w-12 rounded-lg"
                />
                <div>
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Foto Profil Siswa (Opsional)
                  </p>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    {newStudentPhoto
                      ? `${newStudentPhoto.fileName} (${Math.round(
                          newStudentPhoto.sizeBytes / 1024
                        )} KB)`
                      : firebaseUser
                        ? 'Otomatis disimpan online ke Firebase saat data ditambahkan.'
                        : 'Masuk Google admin di atas agar foto tersinkronisasi ke Firebase.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={newStudentFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleNewStudentPhotoPick}
                />
                <button
                  type="button"
                  onClick={() => newStudentFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {newStudentPhoto ? 'Ganti Foto' : 'Pilih Foto'}
                </button>
                {newStudentPhoto && (
                  <button
                    type="button"
                    onClick={() => setNewStudentPhoto(null)}
                    className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                  >
                    Batal Foto
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Status:</label>
              <select
                value={formState.status}
                onChange={(e) =>
                  setFormState({ ...formState, status: e.target.value as StudentStatus })
                }
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs"
              >
                {STUDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Keterangan:</label>
              <select
                value={formState.keterangan}
                onChange={(e) =>
                  setFormState({ ...formState, keterangan: e.target.value })
                }
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs"
              >
                <option value="">Reguler</option>
                <option value="Pindahan">Pindahan</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Data Siswa'}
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
              placeholder="Cari nama siswa, NIS, kelas, atau keterangan..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Kelas"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'Semua' ? 'Kelas: Semua' : `Kelas ${c}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jenis Kelamin"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Gender: Semua</option>
            <option value="Laki-laki">Laki-laki</option>
            <option value="Perempuan">Perempuan</option>
          </select>

          <select
            aria-label="Filter Status Siswa"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Status: Semua</option>
            {STUDENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Keterangan Pindahan"
            value={keteranganFilter}
            onChange={(e) => setKeteranganFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            <option value="Semua">Keterangan: Semua</option>
            <option value="Pindahan">Siswa Pindahan</option>
            <option value="Reguler">Siswa Reguler</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {classOptions.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  classFilter === cls
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {cls === 'Semua' ? 'Semua Kelas' : cls}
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

      {/* View Mode 1: Student Photo Gallery Cards */}
      {viewMode === 'foto' ? (
        filtered.length === 0 ? (
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
            Tidak ada data siswa yang sesuai dengan filter saat ini.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-3">
            {filtered.map((item) => {
              const hasPhoto = isSafeStudentPhotoUrl(item.fotoUrl);
              const isUploading = uploadingStudentId === item.id;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] break-inside-avoid print:border-[#D6D3CB]"
                >
                  <div className="p-4">
                    <div className="flex items-start gap-3.5">
                      <button
                        type="button"
                        onClick={() => setPreviewStudentId(item.id)}
                        className="group relative shrink-0 focus:outline-none"
                        title={`Lihat foto ${item.nama}`}
                      >
                        <StudentAvatar
                          nama={item.nama}
                          fotoUrl={item.fotoUrl}
                          className="h-24 w-20 rounded-xl print:h-20 print:w-16"
                          textClassName="text-lg"
                        />
                        <span className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 print:hidden">
                          <Eye className="h-2.5 w-2.5" />
                          Lihat
                        </span>
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {item.nis}
                          </span>
                          {hasPhoto && item.fotoFirebaseSyncedAt && (
                            <span
                              className="inline-flex items-center gap-1 rounded border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-300 whitespace-nowrap shrink-0"
                              title={`Tersimpan di Firebase: ${formatSyncDate(
                                item.fotoFirebaseSyncedAt
                              )}`}
                            >
                              <Cloud className="h-2.5 w-2.5" />
                              Firebase
                            </span>
                          )}
                        </div>
                        <h3 className="font-serif text-base font-bold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                          {item.nama}
                        </h3>
                        <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                          Kelas {item.kelas}
                        </p>
                        <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                          {item.jenisKelamin} · Angkatan {item.tahunMasuk}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-semibold ${
                            item.status === 'Aktif'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : item.status === 'Lulus'
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.status}
                        </span>
                        {isStudentPindahan(item) && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTransferRecord?.(item.pindahanId || item.id)
                            }
                            className="inline-flex items-center gap-1 rounded border border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/55 print:hidden whitespace-nowrap shrink-0"
                            title="Buka data pindahan terintegrasi"
                          >
                            <ArrowLeftRight className="h-3 w-3" />
                            {getStudentPindahanLabel(item)}
                          </button>
                        )}
                      </div>
                      {onOpenStudentProfile && (
                        <button
                          type="button"
                          onClick={() => onOpenStudentProfile(item.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 dark:text-teal-300 hover:underline print:hidden whitespace-nowrap shrink-0"
                        >
                          <ContactRound className="h-3.5 w-3.5" />
                          Profil Lengkap
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 py-2.5 print:hidden">
                    <button
                      type="button"
                      onClick={() => setPreviewStudentId(item.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap shrink-0"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      {hasPhoto ? 'Lihat Foto' : 'Pratinjau Profil'}
                    </button>

                    {isAdmin && (
                      <div className="flex items-center gap-1.5">
                        {firebaseUser ? (
                          <button
                            type="button"
                            onClick={() => triggerPhotoPicker(item)}
                            disabled={isUploading}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {isUploading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Camera className="h-3.5 w-3.5" />
                            )}
                            {isUploading
                              ? 'Mengunggah...'
                              : hasPhoto
                                ? 'Ganti Foto'
                                : 'Upload Foto'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleFirebaseSignIn}
                            disabled={signingIn}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <Cloud className="h-3.5 w-3.5" />
                            Masuk &amp; Upload
                          </button>
                        )}

                        {hasPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Hapus Foto Siswa?',
                                description: `Foto profil ${item.nama} (${item.kelas}) akan dihapus dari data siswa dan penyimpanan online.`,
                                confirmLabel: 'Hapus Foto',
                                run: () => handleRemoveStudentPhoto(item),
                              })
                            }
                            disabled={isUploading}
                            className="rounded-md p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65 disabled:opacity-50"
                            title="Hapus foto siswa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : viewMode === 'tabel' ? (
        /* View Mode 2: Structured Table with Photo Thumbnails */
        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:overflow-visible print:rounded-none print:border-[#D6D3CB]">
          <table className="w-full min-w-[940px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">Foto</th>
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">NIS / NISN</th>
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">Nama Siswa</th>
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">Kelas</th>
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">Jenis Kelamin</th>
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">Angkatan</th>
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 print:px-3 print:py-2 whitespace-nowrap">Keterangan</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden whitespace-nowrap">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 9 : 8}
                    className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Tidak ada data siswa yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = canManage && editingId === item.id;
                  const isUploading = uploadingStudentId === item.id;
                  const isHighlighted = activeHighlightId === item.id;
                  return (
                    <tr
                      key={item.id}
                      ref={(el) => {
                        studentRowRefs.current[item.id] = el;
                      }}
                      className={`break-inside-avoid transition-colors ${
                        isHighlighted
                          ? 'bg-teal-50/75 dark:bg-teal-950/35'
                          : 'hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]'
                      }`}
                    >
                      <td className="px-4 py-2.5 print:px-3 print:py-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewStudentId(item.id)}
                          className="block focus:outline-none"
                          title={`Lihat foto ${item.nama}`}
                        >
                          <StudentAvatar
                            nama={item.nama}
                            fotoUrl={item.fotoUrl}
                            className="h-10 w-10 rounded-lg"
                            textClassName="text-xs"
                          />
                        </button>
                      </td>
                      {isEditing ? (
                        <>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.nis}
                              onChange={(e) =>
                                setEditState({ ...editState, nis: e.target.value })
                              }
                              className="w-24 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.nama}
                              onChange={(e) =>
                                setEditState({ ...editState, nama: e.target.value })
                              }
                              className="w-full min-w-[160px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.kelas}
                              onChange={(e) =>
                                setEditState({ ...editState, kelas: e.target.value })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {DEFAULT_CLASSES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.jenisKelamin}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  jenisKelamin: e.target.value as 'Laki-laki' | 'Perempuan',
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              <option value="Laki-laki">Laki-laki</option>
                              <option value="Perempuan">Perempuan</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.tahunMasuk}
                              onChange={(e) =>
                                setEditState({ ...editState, tahunMasuk: e.target.value })
                              }
                              className="w-16 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.status}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  status: e.target.value as StudentStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {STUDENT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.keterangan}
                              onChange={(e) =>
                                setEditState({ ...editState, keterangan: e.target.value })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              <option value="">Reguler</option>
                              <option value="Pindahan">Pindahan</option>
                            </select>
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap print:hidden">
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
                          <td className="px-4 py-3 font-mono text-xs text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.nis}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.nama}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap print:px-3 print:py-2">
                            {item.kelas}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap print:px-3 print:py-2">
                            {item.jenisKelamin}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.tahunMasuk}
                          </td>
                          <td
                            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap print:px-3 print:py-2 ${
                              item.status === 'Aktif'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : item.status === 'Lulus'
                                  ? 'text-teal-700 dark:text-teal-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {item.status}
                          </td>
                          <td className="px-4 py-3 text-xs whitespace-nowrap print:px-3 print:py-2">
                            {isStudentPindahan(item) ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenTransferRecord?.(item.pindahanId || item.id)
                                }
                                className="inline-flex items-center gap-1 rounded border border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/55"
                                title={
                                  item.asalAtauTujuanSekolah
                                    ? `Klik untuk buka Data Pindahan (${item.asalAtauTujuanSekolah})`
                                    : 'Klik untuk buka Data Pindahan'
                                }
                              >
                                <ArrowLeftRight className="h-3 w-3" />
                                {getStudentPindahanLabel(item)}
                              </button>
                            ) : (
                              <span className="text-[#9E9A90] dark:text-[#78746C]">Reguler</span>
                            )}
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    firebaseUser
                                      ? triggerPhotoPicker(item)
                                      : handleFirebaseSignIn()
                                  }
                                  disabled={isUploading}
                                  className="mr-1 rounded p-1.5 text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50"
                                  title={
                                    firebaseUser
                                      ? 'Upload / ganti foto ke Firebase'
                                      : 'Masuk Google admin untuk upload foto'
                                  }
                                >
                                  {isUploading ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Camera className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                              {onOpenStudentProfile && (
                                <button
                                  type="button"
                                  onClick={() => onOpenStudentProfile(item.id)}
                                  className="mr-1.5 inline-flex items-center gap-1 rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                                  title="Buka Profil Siswa Lengkap"
                                >
                                  <ContactRound className="h-3 w-3" />
                                  Profil
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting data siswa"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    title: 'Hapus Data Siswa?',
                                    description: `Data siswa "${item.nama}" (${item.kelas} · NIS ${item.nis}) akan dihapus permanen dari Data Siswa.`,
                                    confirmLabel: 'Hapus Siswa',
                                    run: () => onDeleteStudent(item.id),
                                  })
                                }
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus data siswa"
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
        /* View Mode 3: Class Matrix with Photo Thumbnails */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleClasses.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleClasses.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada data siswa yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleClasses.map((cls) => {
              const items = filtered.filter((s) => s.kelas === cls);
              return (
                <div
                  key={cls}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Kelas {cls}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} siswa
                    </span>
                  </div>
                  <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] p-2 print:p-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start gap-2.5 p-2.5 break-inside-avoid print:p-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewStudentId(item.id)}
                          className="shrink-0 focus:outline-none"
                          title={`Lihat foto ${item.nama}`}
                        >
                          <StudentAvatar
                            nama={item.nama}
                            fotoUrl={item.fotoUrl}
                            className="h-10 w-10 rounded-lg"
                            textClassName="text-xs"
                          />
                        </button>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                              {item.nis}
                            </span>
                            <span
                              className={`font-semibold ${
                                item.status === 'Aktif' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                              {item.nama}
                            </p>
                            {onOpenStudentProfile && (
                              <button
                                type="button"
                                onClick={() => onOpenStudentProfile(item.id)}
                                className="inline-flex items-center gap-1 rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-1.5 py-0.5 text-[10px] font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] print:hidden whitespace-nowrap shrink-0"
                                title="Buka Profil Siswa"
                              >
                                <ContactRound className="h-2.5 w-2.5" />
                                Profil
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                            <span>
                              {item.jenisKelamin} · Angkatan {item.tahunMasuk}
                            </span>
                            {isStudentPindahan(item) && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenTransferRecord?.(item.pindahanId || item.id)
                                }
                                className="inline-flex items-center gap-1 rounded border border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/55 print:hidden whitespace-nowrap"
                                title="Buka di Data Pindahan"
                              >
                                <ArrowLeftRight className="h-2.5 w-2.5" />
                                Pindahan
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Student Portrait Lightbox Modal */}
      {previewStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          onClick={() => setPreviewStudentId(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3">
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Pratinjau Foto Siswa</h3>
              <button
                type="button"
                onClick={() => setPreviewStudentId(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex justify-center">
                <StudentAvatar
                  nama={previewStudent.nama}
                  fotoUrl={previewStudent.fotoUrl}
                  className="h-56 w-48 rounded-xl"
                  textClassName="text-3xl"
                />
              </div>

              <div className="space-y-1 text-center">
                <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  NIS {previewStudent.nis}
                  {previewStudent.nisn ? ` · NISN ${previewStudent.nisn}` : ''}
                </p>
                <h4 className="font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {previewStudent.nama}
                </h4>
                <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  Kelas {previewStudent.kelas} · {previewStudent.status}
                </p>
                <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                  {previewStudent.jenisKelamin} · Angkatan {previewStudent.tahunMasuk}
                </p>
                {isStudentPindahan(previewStudent) && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const target = previewStudent.pindahanId || previewStudent.id;
                        setPreviewStudentId(null);
                        onOpenTransferRecord?.(target);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-teal-200 dark:border-teal-800/80 bg-teal-50 dark:bg-teal-950/45 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/55"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      Keterangan: {getStudentPindahanLabel(previewStudent)}
                    </button>
                  </div>
                )}
                {previewStudent.fotoFirebaseSyncedAt && (
                  <p className="pt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                    Tersimpan online di Firebase · {formatSyncDate(previewStudent.fotoFirebaseSyncedAt)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-4">
                {onOpenStudentProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = previewStudent.id;
                      setPreviewStudentId(null);
                      onOpenStudentProfile(id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                  >
                    <ContactRound className="h-3.5 w-3.5" />
                    Buka Profil Lengkap
                  </button>
                )}

                {isAdmin && (
                  <>
                    {firebaseUser ? (
                      <button
                        type="button"
                        onClick={() => triggerPhotoPicker(previewStudent)}
                        disabled={uploadingStudentId === previewStudent.id}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        {isSafeStudentPhotoUrl(previewStudent.fotoUrl)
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

                    {isSafeStudentPhotoUrl(previewStudent.fotoUrl) && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            title: 'Hapus Foto Siswa?',
                            description: `Foto profil ${previewStudent.nama} (${previewStudent.kelas}) akan dihapus dari data siswa.`,
                            confirmLabel: 'Hapus Foto',
                            run: () => handleRemoveStudentPhoto(previewStudent),
                          })
                        }
                        disabled={uploadingStudentId === previewStudent.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/75 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus Foto
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <PrintConfidentialityFooter
        schoolName={schoolName}
        moduleLabel={`Data Siswa Sekolah (${printModeLabel})`}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmLabel}
        tone="danger"
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
        onConfirm={async () => {
          if (!confirmAction) return;
          setConfirmBusy(true);
          try {
            await confirmAction.run();
            setConfirmAction(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}
