import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Camera,
  Check,
  Cloud,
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
import type { EmploymentStatus, TeacherStaffItem } from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { GoogleSignInButton } from './GoogleSignInButton';
import { exportTeachersToCsv } from '../utils/formatters';
import { downloadTeacherFormat, parseTeacherCsv } from '../utils/formatTemplates';
import { triggerSafeA4Print } from '../utils/printCoordinator';
import {
  compressTeacherPhoto,
  deleteTeacherPhotoFromFirestore,
  fetchTeacherPhotosFromFirestore,
  firebaseProjectId,
  googleFirebaseSignIn,
  initAuth,
  isSafeTeacherPhotoUrl,
  logout,
  saveTeacherPhotoToFirestore,
  testConnection,
  type CompressedTeacherPhoto,
  type FirestoreConnectionState,
} from '../lib/firebase';

interface TeachersStaffViewProps {
  schoolName?: string;
  teachers: TeacherStaffItem[];
  canManage: boolean;
  isAdmin: boolean;
  onAddTeacher: (payload: Omit<TeacherStaffItem, 'id'>) => Promise<TeacherStaffItem | void>;
  onUpdateTeacher: (id: string, patch: Partial<TeacherStaffItem>) => Promise<void>;
  onDeleteTeacher: (id: string) => Promise<void>;
}

const EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  'Guru Tetap Yayasan',
  'PNS / ASN',
  'Guru Tidak Tetap',
  'Staf Kependidikan',
];

function getTeacherInitials(name: string): string {
  const cleaned = name
    .replace(/\b(Ustadz|Ustadzah|H\.|Hj\.|Dr\.|Drs\.|Ir\.|Prof\.)\b/gi, '')
    .split(',')[0]
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GR';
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

function formatPhotoErrorMessage(err: unknown): string {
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
      // Fallback to raw text
    }
  }
  return raw || 'Terjadi kendala saat memproses foto guru.';
}

interface TeacherAvatarProps {
  nama: string;
  fotoUrl?: string;
  className?: string;
  textClassName?: string;
}

function TeacherAvatar({
  nama,
  fotoUrl,
  className = 'h-12 w-12 rounded-xl',
  textClassName = 'text-sm',
}: TeacherAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [fotoUrl]);

  const validUrl = isSafeTeacherPhotoUrl(fotoUrl) && !imgError ? fotoUrl : '';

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
      {getTeacherInitials(nama)}
    </div>
  );
}

export function TeachersStaffView({
  schoolName = 'SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  teachers,
  canManage,
  isAdmin,
  onAddTeacher,
  onUpdateTeacher,
  onDeleteTeacher,
}: TeachersStaffViewProps) {
  const [viewMode, setViewMode] = useState<'foto' | 'tabel' | 'matriks'>('foto');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [fieldFilter, setFieldFilter] = useState<string>('Semua');
  const [roleFilter, setRoleFilter] = useState<string>('Semua');

  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    nip: '',
    nama: '',
    jabatan: '',
    bidang: '',
    statusKepegawaian: 'Guru Tetap Yayasan' as EmploymentStatus,
    noHp: '',
  });
  const [newTeacherPhoto, setNewTeacherPhoto] = useState<CompressedTeacherPhoto | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState({
    nip: '',
    nama: '',
    jabatan: '',
    bidang: '',
    statusKepegawaian: 'Guru Tetap Yayasan' as EmploymentStatus,
    noHp: '',
  });

  // Firebase Photo Storage states (Upload/Sync only enabled for Admin)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firestoreConn, setFirestoreConn] = useState<FirestoreConnectionState>('checking');
  const [signingIn, setSigningIn] = useState(false);
  const [uploadingTeacherId, setUploadingTeacherId] = useState<string | null>(null);
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [previewTeacherId, setPreviewTeacherId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetTeacherRef = useRef<TeacherStaffItem | null>(null);
  const newTeacherFileRef = useRef<HTMLInputElement | null>(null);
  const hasAutoPulledRef = useRef(false);

  const teachersRef = useRef(teachers);
  teachersRef.current = teachers;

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
        const cloudPhotos = await fetchTeacherPhotosFromFirestore(activeUser);
        const currentTeachers = teachersRef.current;
        let updatedCount = 0;

        for (const cloud of cloudPhotos) {
          if (!isSafeTeacherPhotoUrl(cloud.fotoDataUrl)) continue;
          const match = currentTeachers.find(
            (t) =>
              t.id === cloud.teacherId ||
              (cloud.namaGuru &&
                t.nama.trim().toLowerCase() === cloud.namaGuru.trim().toLowerCase())
          );
          if (match && match.fotoUrl !== cloud.fotoDataUrl) {
            await onUpdateTeacher(match.id, {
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
              ? 'Belum ada foto guru yang tersimpan di Firebase.'
              : updatedCount > 0
                ? `${updatedCount} foto guru berhasil dimuat dari Firebase.`
                : `Semua ${cloudPhotos.length} foto guru di Firebase sudah sinkron.`
          );
        }
      } catch (err) {
        if (!silent) {
          setPhotoError(formatPhotoErrorMessage(err));
        }
      } finally {
        setSyncingFirebase(false);
      }
    },
    [firebaseUser, onUpdateTeacher]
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

  const previewTeacher = useMemo(
    () => teachers.find((t) => t.id === previewTeacherId) || null,
    [teachers, previewTeacherId]
  );

  const photoCount = useMemo(
    () => teachers.filter((t) => isSafeTeacherPhotoUrl(t.fotoUrl)).length,
    [teachers]
  );

  const fieldOptions = useMemo(() => {
    const unique = Array.from(new Set(teachers.map((t) => t.bidang))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [teachers]);

  const roleOptions = useMemo(() => {
    const unique = Array.from(new Set(teachers.map((t) => t.jabatan))).sort((a, b) =>
      a.localeCompare(b, 'id')
    );
    return ['Semua', ...unique];
  }, [teachers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers
      .filter((t) => (statusFilter === 'Semua' ? true : t.statusKepegawaian === statusFilter))
      .filter((t) => (fieldFilter === 'Semua' ? true : t.bidang === fieldFilter))
      .filter((t) => (roleFilter === 'Semua' ? true : t.jabatan === roleFilter))
      .filter((t) => {
        if (!q) return true;
        return (
          t.nama.toLowerCase().includes(q) ||
          t.nip.toLowerCase().includes(q) ||
          t.jabatan.toLowerCase().includes(q) ||
          t.bidang.toLowerCase().includes(q) ||
          t.noHp.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [teachers, search, statusFilter, fieldFilter, roleFilter]);

  const visibleStatuses = useMemo(() => {
    if (statusFilter !== 'Semua') return [statusFilter as EmploymentStatus];
    return EMPLOYMENT_STATUSES.filter((st) =>
      filtered.some((t) => t.statusKepegawaian === st)
    );
  }, [filtered, statusFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    statusFilter !== 'Semua' ||
    fieldFilter !== 'Semua' ||
    roleFilter !== 'Semua';

  function resetFilters() {
    setSearch('');
    setStatusFilter('Semua');
    setFieldFilter('Semua');
    setRoleFilter('Semua');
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
      setPhotoError(formatPhotoErrorMessage(err));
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

  function triggerPhotoPicker(teacher: TeacherStaffItem) {
    if (!isAdmin) return;
    setPhotoError('');
    setPhotoFeedback('');
    if (!firebaseUser) {
      setPhotoError(
        'Silakan masuk dengan akun Google admin di panel Firebase di atas terlebih dahulu agar foto tersimpan online.'
      );
      return;
    }
    uploadTargetTeacherRef.current = teacher;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }

  async function handleTeacherPhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetTeacher = uploadTargetTeacherRef.current;
    e.target.value = '';
    if (!file || !targetTeacher || !isAdmin) return;

    if (!firebaseUser) {
      setPhotoError('Sesi Google admin diperlukan untuk mengunggah foto ke Firebase.');
      return;
    }

    setUploadingTeacherId(targetTeacher.id);
    setPhotoError('');
    setPhotoFeedback('');
    try {
      const compressed = await compressTeacherPhoto(file);
      const { syncedAt } = await saveTeacherPhotoToFirestore(
        targetTeacher,
        compressed,
        firebaseUser
      );
      await onUpdateTeacher(targetTeacher.id, {
        fotoUrl: compressed.dataUrl,
        fotoFileName: compressed.fileName,
        fotoFirebaseSyncedAt: syncedAt,
      });
      setPhotoFeedback(
        `Foto ${targetTeacher.nama} berhasil diunggah & disimpan ke Firebase (${Math.round(
          compressed.sizeBytes / 1024
        )} KB).`
      );
    } catch (err) {
      setPhotoError(formatPhotoErrorMessage(err));
    } finally {
      setUploadingTeacherId(null);
      uploadTargetTeacherRef.current = null;
    }
  }

  async function handleRemoveTeacherPhoto(teacher: TeacherStaffItem) {
    if (!isAdmin) return;
    setUploadingTeacherId(teacher.id);
    setPhotoError('');
    setPhotoFeedback('');
    try {
      if (firebaseUser) {
        await deleteTeacherPhotoFromFirestore(teacher.id);
      }
      await onUpdateTeacher(teacher.id, {
        fotoUrl: '',
        fotoFileName: '',
        fotoFirebaseSyncedAt: '',
      });
      setPhotoFeedback(`Foto ${teacher.nama} telah dihapus.`);
    } catch (err) {
      setPhotoError(formatPhotoErrorMessage(err));
    } finally {
      setUploadingTeacherId(null);
    }
  }

  async function handleSyncAllLocalPhotosToFirebase() {
    if (!isAdmin || !firebaseUser) return;
    const withPhotos = teachers.filter((t) => isSafeTeacherPhotoUrl(t.fotoUrl));
    if (withPhotos.length === 0) {
      setPhotoFeedback('Belum ada foto guru yang perlu disinkronkan ke Firebase.');
      return;
    }
    setSyncingFirebase(true);
    setPhotoError('');
    setPhotoFeedback('');
    try {
      let syncedCount = 0;
      for (const teacher of withPhotos) {
        if (!teacher.fotoUrl?.startsWith('data:image/')) continue;
        const base64Part = teacher.fotoUrl.split(',')[1] || '';
        const sizeBytes = Math.max(1, Math.ceil((base64Part.length * 3) / 4));
        if (sizeBytes > 200000) continue;
        const mimeMatch = teacher.fotoUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
        const mimeType = (mimeMatch?.[1] || 'image/jpeg') as CompressedTeacherPhoto['mimeType'];
        const { syncedAt } = await saveTeacherPhotoToFirestore(
          teacher,
          {
            dataUrl: teacher.fotoUrl,
            mimeType,
            fileName: teacher.fotoFileName || `${teacher.id}.jpg`,
            sizeBytes,
          },
          firebaseUser
        );
        await onUpdateTeacher(teacher.id, { fotoFirebaseSyncedAt: syncedAt });
        syncedCount += 1;
      }
      setPhotoFeedback(`${syncedCount} foto guru tersinkronisasi online ke Firebase.`);
    } catch (err) {
      setPhotoError(formatPhotoErrorMessage(err));
    } finally {
      setSyncingFirebase(false);
    }
  }

  async function handleNewTeacherPhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressTeacherPhoto(file);
      setNewTeacherPhoto(compressed);
    } catch (err) {
      setPhotoError(formatPhotoErrorMessage(err));
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !formState.nama.trim() || !formState.jabatan.trim()) return;
    setSubmitting(true);
    setPhotoError('');
    try {
      const created = await onAddTeacher({
        nip: formState.nip.trim() || `NUPTK-${Math.floor(10000 + Math.random() * 89999)}`,
        nama: formState.nama.trim(),
        jabatan: formState.jabatan.trim(),
        bidang: formState.bidang.trim() || 'Umum',
        statusKepegawaian: formState.statusKepegawaian,
        noHp: formState.noHp.trim() || '-',
        ...(isAdmin && newTeacherPhoto
          ? {
              fotoUrl: newTeacherPhoto.dataUrl,
              fotoFileName: newTeacherPhoto.fileName,
            }
          : {}),
      });

      if (isAdmin && newTeacherPhoto && created && firebaseUser) {
        const { syncedAt } = await saveTeacherPhotoToFirestore(
          created,
          newTeacherPhoto,
          firebaseUser
        );
        await onUpdateTeacher(created.id, {
          fotoUrl: newTeacherPhoto.dataUrl,
          fotoFileName: newTeacherPhoto.fileName,
          fotoFirebaseSyncedAt: syncedAt,
        });
        setPhotoFeedback(`Data dan foto ${created.nama} berhasil disimpan ke Firebase.`);
      }

      setFormState((prev) => ({ ...prev, nip: '', nama: '', jabatan: '', bidang: '', noHp: '' }));
      setNewTeacherPhoto(null);
      setShowAddForm(false);
    } catch (err) {
      setPhotoError(formatPhotoErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: TeacherStaffItem) {
    setEditingId(item.id);
    setEditState({
      nip: item.nip,
      nama: item.nama,
      jabatan: item.jabatan,
      bidang: item.bidang,
      statusKepegawaian: item.statusKepegawaian,
      noHp: item.noHp,
    });
  }

  async function saveEdit(id: string) {
    if (!canManage || !editState.nama.trim() || !editState.jabatan.trim()) return;
    await onUpdateTeacher(id, {
      nip: editState.nip.trim(),
      nama: editState.nama.trim(),
      jabatan: editState.jabatan.trim(),
      bidang: editState.bidang.trim(),
      statusKepegawaian: editState.statusKepegawaian,
      noHp: editState.noHp.trim(),
    });
    setEditingId(null);
  }

  const printModeLabel =
    viewMode === 'foto'
      ? 'GALERI FOTO GURU'
      : viewMode === 'tabel'
        ? 'TAMPILAN TABEL'
        : 'MATRIKS KEPEGAWAIAN';

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-16 print:max-w-none print:space-y-4 print:pb-0">
      {/* Hidden input for per-teacher Admin photo upload */}
      {isAdmin && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleTeacherPhotoSelected}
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
              DATA GURU &amp; STAF KEPENDIDIKAN — {printModeLabel}
            </h1>
          </div>
          <div className="text-right text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Direktori Pendidik &amp; Tenaga Kependidikan</p>
            <p className="mt-0.5 font-mono tabular-nums">
              Total ditampilkan: {filtered.length} personel
            </p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-2 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Status:</strong> {statusFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Bidang/Mapel:</strong> {fieldFilter}
          </span>
          <span>
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">Jabatan:</strong> {roleFilter}
          </span>
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92] tabular-nums">
            {filtered.length} guru &amp; staf ditampilkan · {photoCount} memiliki foto profil
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Data Guru dan Staf
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Direktori foto profil, jabatan, bidang ajar, dan data kepegawaian pendidik serta staf
            sekolah.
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
              Matriks Status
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
                onClick={() => exportTeachersToCsv(filtered, 'data-guru-dan-staf')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh CSV
              </button>

              <FormatToolbar
                onDownloadFormat={() => downloadTeacherFormat()}
                onImportFile={async (file) => {
                  const items = await parseTeacherCsv(file);
                  for (const item of items) {
                    await onAddTeacher(item);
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
                Tambah Guru / Staf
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
                    Penyimpanan Foto Guru Online Firebase
                  </h2>
                  <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    ({firebaseProjectId})
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                  {firebaseUser
                    ? `Terhubung sebagai ${firebaseUser.email || 'Admin Sekolah'}. Foto yang diunggah admin tersimpan online di Firestore dan langsung tampil di akun Guru.`
                    : firestoreConn === 'offline'
                      ? 'Koneksi Firebase sedang offline. Periksa sambungan internet Anda.'
                      : 'Masuk dengan akun Google admin untuk mengunggah dan menyinkronkan foto guru secara online di Firebase.'}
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

      {/* Add Teacher/Staff Form */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Input Data Guru / Staf Baru
            </h2>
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
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">NIP / NUPTK</label>
              <input
                type="text"
                value={formState.nip}
                onChange={(e) => setFormState({ ...formState, nip: e.target.value })}
                placeholder="Contoh: NUPTK-202601"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Lengkap &amp; Gelar
              </label>
              <input
                type="text"
                required
                value={formState.nama}
                onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                placeholder="Contoh: Ustadz Ahmad Fauzi, S.Pd.I."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jabatan / Tugas</label>
              <input
                type="text"
                required
                value={formState.jabatan}
                onChange={(e) => setFormState({ ...formState, jabatan: e.target.value })}
                placeholder="Contoh: Wali Kelas 10 X & Guru Mapel"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">No. HP</label>
              <input
                type="text"
                value={formState.noHp}
                onChange={(e) => setFormState({ ...formState, noHp: e.target.value })}
                placeholder="0812-xxxx-xxxx"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Bidang / Mata Pelajaran
              </label>
              <input
                type="text"
                value={formState.bidang}
                onChange={(e) => setFormState({ ...formState, bidang: e.target.value })}
                placeholder="Contoh: Biologi Alam & Sains / Administrasi TU"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Status Kepegawaian
              </label>
              <select
                value={formState.statusKepegawaian}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    statusKepegawaian: e.target.value as EmploymentStatus,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-sm"
              >
                {EMPLOYMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-3">
              <div className="flex items-center gap-3">
                <TeacherAvatar
                  nama={formState.nama || 'Guru'}
                  fotoUrl={newTeacherPhoto?.dataUrl}
                  className="h-12 w-12 rounded-lg"
                />
                <div>
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Foto Profil Guru (Opsional)
                  </p>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    {newTeacherPhoto
                      ? `${newTeacherPhoto.fileName} (${Math.round(
                          newTeacherPhoto.sizeBytes / 1024
                        )} KB)`
                      : firebaseUser
                        ? 'Otomatis disimpan online ke Firebase saat data ditambahkan.'
                        : 'Masuk Google admin di atas agar foto tersinkronisasi ke Firebase.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={newTeacherFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleNewTeacherPhotoPick}
                />
                <button
                  type="button"
                  onClick={() => newTeacherFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {newTeacherPhoto ? 'Ganti Foto' : 'Pilih Foto'}
                </button>
                {newTeacherPhoto && (
                  <button
                    type="button"
                    onClick={() => setNewTeacherPhoto(null)}
                    className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                  >
                    Batal Foto
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Data Guru / Staf'}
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
              placeholder="Cari nama, NIP, jabatan, atau mapel..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter Status Kepegawaian"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            <option value="Semua">Status: Semua</option>
            {EMPLOYMENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Bidang / Mapel"
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-3"
          >
            {fieldOptions.map((f) => (
              <option key={f} value={f}>
                {f === 'Semua' ? 'Bidang / Mapel: Semua' : f}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jabatan"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] lg:col-span-2"
          >
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {r === 'Semua' ? 'Jabatan: Semua' : r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
            {['Semua', ...EMPLOYMENT_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {st === 'Semua' ? 'Semua Status' : st}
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

      {/* View Mode 1: Photo Gallery Cards */}
      {viewMode === 'foto' ? (
        filtered.length === 0 ? (
          <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
            Tidak ada data guru/staf yang sesuai dengan filter saat ini.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-3">
            {filtered.map((item) => {
              const hasPhoto = isSafeTeacherPhotoUrl(item.fotoUrl);
              const isUploading = uploadingTeacherId === item.id;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] break-inside-avoid print:border-[#D6D3CB]"
                >
                  {/* Portrait Showcase Header */}
                  <div className="p-4">
                    <div className="flex items-start gap-3.5">
                      <button
                        type="button"
                        onClick={() => setPreviewTeacherId(item.id)}
                        className="group relative shrink-0 focus:outline-none"
                        title={`Lihat foto ${item.nama}`}
                      >
                        <TeacherAvatar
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
                            {item.nip}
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
                        <p className="text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">{item.jabatan}</p>
                        <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">{item.bidang}</p>
                      </div>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                      <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{item.statusKepegawaian}</span>
                      <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                        {item.noHp}
                      </span>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-4 py-2.5 print:hidden">
                    <button
                      type="button"
                      onClick={() => setPreviewTeacherId(item.id)}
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
                            onClick={() => handleRemoveTeacherPhoto(item)}
                            disabled={isUploading}
                            className="rounded-md p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65 disabled:opacity-50"
                            title="Hapus foto guru dari Firebase"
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
          <table className="w-full min-w-[860px] border-collapse text-left text-sm print:min-w-0 print:text-xs">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3 print:px-3 print:py-2">Foto</th>
                <th className="px-4 py-3 print:px-3 print:py-2">NIP / NUPTK</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Nama Lengkap</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Jabatan</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Bidang / Mapel</th>
                <th className="px-4 py-3 print:px-3 print:py-2">Status Kepegawaian</th>
                <th className="px-4 py-3 print:px-3 print:py-2">No. HP</th>
                {canManage && <th className="px-4 py-3 text-right print:hidden">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 8 : 7}
                    className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]"
                  >
                    Tidak ada data guru/staf yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isEditing = canManage && editingId === item.id;
                  const isUploading = uploadingTeacherId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] break-inside-avoid">
                      <td className="px-4 py-2.5 print:px-3 print:py-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewTeacherId(item.id)}
                          className="block focus:outline-none"
                          title={`Lihat foto ${item.nama}`}
                        >
                          <TeacherAvatar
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
                              value={editState.nip}
                              onChange={(e) =>
                                setEditState({ ...editState, nip: e.target.value })
                              }
                              className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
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
                            <input
                              type="text"
                              value={editState.jabatan}
                              onChange={(e) =>
                                setEditState({ ...editState, jabatan: e.target.value })
                              }
                              className="w-full min-w-[140px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.bidang}
                              onChange={(e) =>
                                setEditState({ ...editState, bidang: e.target.value })
                              }
                              className="w-full min-w-[120px] rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={editState.statusKepegawaian}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  statusKepegawaian: e.target.value as EmploymentStatus,
                                })
                              }
                              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-xs"
                            >
                              {EMPLOYMENT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editState.noHp}
                              onChange={(e) =>
                                setEditState({ ...editState, noHp: e.target.value })
                              }
                              className="w-28 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 font-mono text-xs"
                            />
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
                            {item.nip}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.nama}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] print:px-3 print:py-2">
                            {item.jabatan}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] print:px-3 print:py-2">
                            {item.bidang}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap print:px-3 print:py-2">
                            {item.statusKepegawaian}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap tabular-nums print:px-3 print:py-2">
                            {item.noHp}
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
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                className="mr-1 rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                                title="Sunting data guru/staf"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTeacher(item.id)}
                                className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                title="Hapus data guru/staf"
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
        /* View Mode 3: Employment Status Matrix with Photo Thumbnails */
        <div
          className={`grid gap-4 md:grid-cols-2 lg:grid-cols-3 print:gap-2 ${
            visibleStatuses.length <= 1 ? 'print:grid-cols-1' : 'print:grid-cols-3'
          }`}
        >
          {visibleStatuses.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
              Tidak ada data guru/staf yang sesuai dengan filter saat ini.
            </div>
          ) : (
            visibleStatuses.map((st) => {
              const items = filtered.filter((t) => t.statusKepegawaian === st);
              return (
                <div
                  key={st}
                  className="flex flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] print:rounded-md print:border-[#D6D3CB]"
                >
                  <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] px-3.5 py-2.5 print:px-2.5 print:py-1.5">
                    <h2 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{st}</h2>
                    <span className="font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                      {items.length} orang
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
                          onClick={() => setPreviewTeacherId(item.id)}
                          className="shrink-0 focus:outline-none"
                          title={`Lihat foto ${item.nama}`}
                        >
                          <TeacherAvatar
                            nama={item.nama}
                            fotoUrl={item.fotoUrl}
                            className="h-10 w-10 rounded-lg"
                            textClassName="text-xs"
                          />
                        </button>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                              {item.nip}
                            </span>
                            <span className="font-mono text-[#4A4740] dark:text-[#D5D2CA] tabular-nums">
                              {item.noHp}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] print:text-[11px]">
                            {item.nama}
                          </p>
                          <p className="text-[11px] text-[#4A4740] dark:text-[#D5D2CA] print:text-[10px]">
                            {item.jabatan}
                          </p>
                          <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300 print:text-[10px]">
                            {item.bidang}
                          </p>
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

      {/* Teacher Portrait Lightbox Modal */}
      {previewTeacher && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          onClick={() => setPreviewTeacherId(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-4 py-3">
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">Pratinjau Foto Guru</h3>
              <button
                type="button"
                onClick={() => setPreviewTeacherId(null)}
                className="rounded p-1 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex justify-center">
                <TeacherAvatar
                  nama={previewTeacher.nama}
                  fotoUrl={previewTeacher.fotoUrl}
                  className="h-56 w-48 rounded-xl"
                  textClassName="text-3xl"
                />
              </div>

              <div className="space-y-1 text-center">
                <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                  {previewTeacher.nip}
                </p>
                <h4 className="font-serif text-lg font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {previewTeacher.nama}
                </h4>
                <p className="text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA]">{previewTeacher.jabatan}</p>
                <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  {previewTeacher.bidang} · {previewTeacher.statusKepegawaian}
                </p>
                {previewTeacher.fotoFirebaseSyncedAt && (
                  <p className="pt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                    Tersimpan online di Firebase · {formatSyncDate(previewTeacher.fotoFirebaseSyncedAt)}
                  </p>
                )}
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-4">
                  {firebaseUser ? (
                    <button
                      type="button"
                      onClick={() => triggerPhotoPicker(previewTeacher)}
                      disabled={uploadingTeacherId === previewTeacher.id}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {isSafeTeacherPhotoUrl(previewTeacher.fotoUrl)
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

                  {isSafeTeacherPhotoUrl(previewTeacher.fotoUrl) && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTeacherPhoto(previewTeacher)}
                      disabled={uploadingTeacherId === previewTeacher.id}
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
