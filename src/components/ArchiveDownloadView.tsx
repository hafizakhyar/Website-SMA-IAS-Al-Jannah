import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  HardDrive,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteArchiveFromFirestore,
  fetchArchivesFromFirestore,
  firebaseProjectId,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
  syncArchiveToFirestore,
  testConnection,
  type FirestoreConnectionState,
} from '../lib/firebase';
import {
  fetchDriveFilePreview,
  formatDriveMimeLabel,
  getDriveEmbedUrl,
  listDriveFiles,
  uploadFileToDrive,
  type DrivePreviewResult,
} from '../lib/googleDrive';
import type {
  AcademicPeriod,
  ArchiveCategory,
  ArchiveDocumentItem,
  DriveFileItem,
  PortalState,
} from '../types/portal';
import {
  downloadSingleArchiveDoc,
  downloadUnifiedArchive,
  formatRentangTanggal,
  formatTanggal,
  type UnifiedArchiveRow,
} from '../utils/formatters';
import { FormatToolbar } from './FormatToolbar';
import { GoogleSignInButton } from './GoogleSignInButton';
import { downloadArchiveFormat, parseArchiveCsv } from '../utils/formatTemplates';

interface ArchiveDownloadViewProps {
  portal: PortalState;
  selectedPeriod: AcademicPeriod;
  isAdmin: boolean;
  canUseFormats?: boolean;
  onAddArchive: (payload: Omit<ArchiveDocumentItem, 'id'>) => Promise<ArchiveDocumentItem | void>;
  onUpdateArchive: (
    id: string,
    payload: Partial<ArchiveDocumentItem>
  ) => Promise<ArchiveDocumentItem | void>;
  onDeleteArchive: (id: string) => Promise<void>;
}

type SourceFilter =
  | 'Semua'
  | 'Dokumen Resmi'
  | 'Jadwal Kegiatan'
  | 'Kalender Pendidikan'
  | 'Jadwal Pelajaran'
  | 'Pendaftaran Daring';

const SOURCE_OPTIONS: SourceFilter[] = [
  'Semua',
  'Dokumen Resmi',
  'Jadwal Kegiatan',
  'Kalender Pendidikan',
  'Jadwal Pelajaran',
  'Pendaftaran Daring',
];

const DOC_CATEGORIES: ('Semua' | ArchiveCategory)[] = [
  'Semua',
  'Surat Edaran',
  'Kalender & Jadwal',
  'Laporan Kegiatan',
  'Rekap Prestasi',
  'Notulen & Komite',
];

const QUICK_KEYWORDS = ['ASAS', 'PORAK', 'Rapor', 'MPLS', 'Wisuda', 'Matematika', 'Komite'];

function isSafeUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('/api/') || url.startsWith('https://');
}

export function ArchiveDownloadView({
  portal,
  selectedPeriod,
  isAdmin,
  canUseFormats,
  onAddArchive,
  onUpdateArchive,
  onDeleteArchive,
}: ArchiveDownloadViewProps) {
  const canInputFormats = isAdmin || Boolean(canUseFormats);
  const [keyword, setKeyword] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('Semua');
  const [docCategoryFilter, setDocCategoryFilter] = useState<'Semua' | ArchiveCategory>(
    'Semua'
  );
  const [periodScope, setPeriodScope] = useState<'semua' | string>('semua');
  const [exportFormat, setExportFormat] = useState<'csv' | 'json' | 'txt'>('csv');

  // Document preview state (Portal Archive + Optional Drive preview)
  const [previewDoc, setPreviewDoc] = useState<ArchiveDocumentItem | null>(null);
  const [previewTab, setPreviewTab] = useState<'konten' | 'berkas' | 'drive'>('konten');

  // Add / Edit Archive form state
  const [showDocForm, setShowDocForm] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [pendingLocalFile, setPendingLocalFile] = useState<File | null>(null);
  const [syncToFirebaseOnSave, setSyncToFirebaseOnSave] = useState(true);
  const [docForm, setDocForm] = useState({
    kode: '',
    judul: '',
    kategori: 'Surat Edaran' as ArchiveCategory,
    tanggalTerbit: new Date().toISOString().slice(0, 10),
    penerbit: 'Tata Usaha & Kesiswaan',
    ringkasan: '',
    kataKunciText: '',
    isiDokumen: '',
    fileName: '',
    mimeType: '',
    fileSizeBytes: 0,
    ukuranLabel: '',
    fileDownloadUrl: '',
    driveFileId: '',
    driveWebViewLink: '',
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Firebase Auth & Firestore state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [firestoreConn, setFirestoreConn] = useState<FirestoreConnectionState>('checking');
  const [firebaseMsg, setFirebaseMsg] = useState('');
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const [cloudDocs, setCloudDocs] = useState<ArchiveDocumentItem[]>([]);

  // Google Drive Explorer & Letter Preview state
  const [drivePanelOpen, setDrivePanelOpen] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [driveMimeFilter, setDriveMimeFilter] = useState<'semua' | 'docs' | 'pdf' | 'image'>(
    'semua'
  );
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState('');

  // Standalone Google Drive Letter Preview Modal
  const [activeDriveFile, setActiveDriveFile] = useState<DriveFileItem | null>(null);
  const [drivePreviewData, setDrivePreviewData] = useState<DrivePreviewResult | null>(null);
  const [loadingDrivePreview, setLoadingDrivePreview] = useState(false);
  const [drivePreviewMode, setDrivePreviewMode] = useState<'konten' | 'embed'>('konten');

  // Explicit Confirmation Dialog before uploading/writing to Google Drive
  const [driveConfirmUpload, setDriveConfirmUpload] = useState<{
    name: string;
    mimeType: string;
    content: Blob | string;
    archiveId?: string;
    description?: string;
  } | null>(null);
  const [uploadingToDrive, setUploadingToDrive] = useState(false);

  // Initialize Firebase connection check and Auth listener
  useEffect(() => {
    let active = true;
    testConnection().then((res) => {
      if (active) setFirestoreConn(res.status);
    });

    const unsub = initAuth(
      async (user, token) => {
        if (!active) return;
        setFirebaseUser(user);
        setDriveToken(token);
        setNeedsAuth(!token);
      },
      () => {
        if (!active) return;
        setFirebaseUser(null);
        setDriveToken(null);
        setNeedsAuth(true);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Revoke any created Blob preview URLs on unmount/change
  useEffect(() => {
    return () => {
      if (drivePreviewData?.objectUrl) {
        URL.revokeObjectURL(drivePreviewData.objectUrl);
      }
    };
  }, [drivePreviewData]);

  async function handleGoogleConnect() {
    setSigningIn(true);
    setDriveError('');
    setFirebaseMsg('');
    try {
      const res = await googleSignIn();
      if (res) {
        setFirebaseUser(res.user);
        setDriveToken(res.accessToken);
        setNeedsAuth(false);
        setDrivePanelOpen(true);
        await loadDriveFiles(res.accessToken, driveSearch, driveMimeFilter);
      }
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.'
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function handleGoogleLogout() {
    await logout();
    setFirebaseUser(null);
    setDriveToken(null);
    setNeedsAuth(true);
    setDriveFiles([]);
    setDrivePanelOpen(false);
  }

  async function loadDriveFiles(
    tokenOverride?: string | null,
    searchOverride?: string,
    mimeOverride?: 'semua' | 'docs' | 'pdf' | 'image'
  ) {
    const token = tokenOverride ?? driveToken ?? (await getAccessToken());
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setLoadingDrive(true);
    setDriveError('');
    try {
      const files = await listDriveFiles(
        token,
        searchOverride ?? driveSearch,
        mimeOverride ?? driveMimeFilter
      );
      setDriveFiles(files);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat berkas Google Drive.';
      setDriveError(msg);
      if (msg.includes('401')) {
        setNeedsAuth(true);
        setDriveToken(null);
      }
    } finally {
      setLoadingDrive(false);
    }
  }

  async function openDriveLetterPreview(file: DriveFileItem) {
    const token = driveToken ?? (await getAccessToken());
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    if (drivePreviewData?.objectUrl) {
      URL.revokeObjectURL(drivePreviewData.objectUrl);
    }
    setActiveDriveFile(file);
    setDrivePreviewData(null);
    setDrivePreviewMode('konten');
    setLoadingDrivePreview(true);
    try {
      const result = await fetchDriveFilePreview(token, file);
      setDrivePreviewData(result);
      if (result.kind === 'embed-only') {
        setDrivePreviewMode('embed');
      }
    } catch {
      setDrivePreviewData({
        kind: 'embed-only',
        embedUrl: getDriveEmbedUrl(file.id, file.mimeType),
      });
      setDrivePreviewMode('embed');
    } finally {
      setLoadingDrivePreview(false);
    }
  }

  async function openPortalDocDrivePreview(doc: ArchiveDocumentItem) {
    setPreviewDoc(doc);
    if (doc.fileDownloadUrl) {
      setPreviewTab('berkas');
    } else if (doc.driveFileId) {
      setPreviewTab('drive');
    } else {
      setPreviewTab('konten');
    }
  }

  async function handleLinkDriveFileToPortal(file: DriveFileItem) {
    const previewText =
      drivePreviewData?.kind === 'text' && drivePreviewData.textContent
        ? drivePreviewData.textContent.slice(0, 12000)
        : `Surat tertaut dari Google Drive (${file.name}). Gunakan tab Pratinjau Drive untuk membaca isi dokumen lengkap.`;

    const saved = await onAddArchive({
      kode: `DRV-${file.id.slice(0, 6).toUpperCase()}`,
      judul: file.name.replace(/\.[^/.]+$/, ''),
      kategori: 'Surat Edaran',
      tahunAjaran: selectedPeriod.tahunAjaran,
      semester: selectedPeriod.semester,
      tanggalTerbit: (file.modifiedTime || new Date().toISOString()).slice(0, 10),
      penerbit: file.owners?.[0]?.displayName || 'Google Drive Sekolah',
      ringkasan: `Surat resmi tertaut dari Google Drive (${formatDriveMimeLabel(file.mimeType)}).`,
      kataKunci: ['surat', 'google drive', formatDriveMimeLabel(file.mimeType).toLowerCase()],
      isiDokumen: previewText,
      fileName: file.name,
      mimeType: file.mimeType,
      driveFileId: file.id,
      driveWebViewLink: file.webViewLink || getDriveEmbedUrl(file.id, file.mimeType),
      sourceStorage: 'google-drive',
    });

    if (saved && firebaseUser && firestoreConn === 'connected') {
      try {
        await syncArchiveToFirestore(
          saved,
          firebaseUser,
          `${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester}`,
          portal.archives.length + 1
        );
      } catch {
        // ErrorBoundary / status handles if permissions reject
      }
    }
    setActiveDriveFile(null);
    setFirebaseMsg(`Surat "${file.name}" berhasil ditautkan ke arsip portal.`);
  }

  async function handleConfirmDriveUpload() {
    if (!driveConfirmUpload) return;
    const token = driveToken ?? (await getAccessToken());
    if (!token) {
      setNeedsAuth(true);
      setDriveConfirmUpload(null);
      return;
    }
    setUploadingToDrive(true);
    try {
      const uploaded = await uploadFileToDrive(token, driveConfirmUpload);
      if (driveConfirmUpload.archiveId) {
        await onUpdateArchive(driveConfirmUpload.archiveId, {
          driveFileId: uploaded.id,
          driveWebViewLink:
            uploaded.webViewLink || getDriveEmbedUrl(uploaded.id, uploaded.mimeType),
          sourceStorage: 'hybrid',
        });
      } else if (showDocForm) {
        setDocForm((prev) => ({
          ...prev,
          driveFileId: uploaded.id,
          driveWebViewLink:
            uploaded.webViewLink || getDriveEmbedUrl(uploaded.id, uploaded.mimeType),
        }));
      }
      setFirebaseMsg(`Berkas "${uploaded.name}" berhasil diunggah ke Google Drive.`);
      if (drivePanelOpen) {
        await loadDriveFiles(token);
      }
      setDriveConfirmUpload(null);
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Gagal mengunggah dokumen ke Google Drive.'
      );
      setDriveConfirmUpload(null);
    } finally {
      setUploadingToDrive(false);
    }
  }

  async function handleSyncCatalogToFirebase() {
    if (!firebaseUser) {
      setFirebaseMsg('Silakan masuk dengan Google terlebih dahulu untuk menyinkronkan ke Firebase.');
      return;
    }
    setSyncingFirebase(true);
    setFirebaseMsg('');
    try {
      const docsToSync = portal.archives;
      for (const item of docsToSync) {
        await syncArchiveToFirestore(
          item,
          firebaseUser,
          `${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester}`,
          docsToSync.length
        );
      }
      const fetched = await fetchArchivesFromFirestore(firebaseUser);
      setCloudDocs(fetched);
      setFirestoreConn('connected');
      setFirebaseMsg(
        `Berhasil menyinkronkan ${docsToSync.length} dokumen arsip ke Firebase Firestore (${firebaseProjectId}).`
      );
    } catch (err) {
      setFirebaseMsg(
        err instanceof Error
          ? `Sinkronisasi Firebase perlu perhatian: ${err.message}`
          : 'Gagal menyinkronkan ke Firebase.'
      );
    } finally {
      setSyncingFirebase(false);
    }
  }

  async function handlePullFromFirebase() {
    if (!firebaseUser) return;
    setSyncingFirebase(true);
    setFirebaseMsg('');
    try {
      const fetched = await fetchArchivesFromFirestore(firebaseUser);
      setCloudDocs(fetched);
      setFirebaseMsg(
        `Terhubung ke Firestore: ditemukan ${fetched.length} dokumen arsip tersimpan di cloud.`
      );
    } catch (err) {
      setFirebaseMsg(
        err instanceof Error ? err.message : 'Gagal memuat arsip dari Firestore.'
      );
    } finally {
      setSyncingFirebase(false);
    }
  }

  function openNewDocForm() {
    setEditingDocId(null);
    setUploadError('');
    setPendingLocalFile(null);
    setDocForm({
      kode: '',
      judul: '',
      kategori: 'Surat Edaran',
      tanggalTerbit: new Date().toISOString().slice(0, 10),
      penerbit: 'Tata Usaha & Kesiswaan',
      ringkasan: '',
      kataKunciText: '',
      isiDokumen: '',
      fileName: '',
      mimeType: '',
      fileSizeBytes: 0,
      ukuranLabel: '',
      fileDownloadUrl: '',
      driveFileId: '',
      driveWebViewLink: '',
    });
    setShowDocForm(true);
  }

  function openEditDocForm(doc: ArchiveDocumentItem) {
    setEditingDocId(doc.id);
    setUploadError('');
    setPendingLocalFile(null);
    setDocForm({
      kode: doc.kode,
      judul: doc.judul,
      kategori: doc.kategori,
      tanggalTerbit: doc.tanggalTerbit,
      penerbit: doc.penerbit,
      ringkasan: doc.ringkasan,
      kataKunciText: doc.kataKunci.join(', '),
      isiDokumen: doc.isiDokumen,
      fileName: doc.fileName || '',
      mimeType: doc.mimeType || '',
      fileSizeBytes: doc.fileSizeBytes || 0,
      ukuranLabel: doc.ukuranLabel || '',
      fileDownloadUrl: doc.fileDownloadUrl || '',
      driveFileId: doc.driveFileId || '',
      driveWebViewLink: doc.driveWebViewLink || '',
    });
    setShowDocForm(true);
  }

  async function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ukuran berkas maksimal 10 MB.');
      return;
    }

    setUploadingFile(true);
    setPendingLocalFile(file);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca berkas lokal.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/archives/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Gagal mengunggah berkas.');
      }

      setDocForm((prev) => ({
        ...prev,
        judul: prev.judul || file.name.replace(/\.[^/.]+$/, ''),
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileSizeBytes: data.fileSizeBytes,
        ukuranLabel: data.ukuranLabel,
        fileDownloadUrl: data.fileDownloadUrl,
        isiDokumen: prev.isiDokumen || data.extractedText || prev.isiDokumen,
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah berkas.');
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSaveArchiveForm(e: React.FormEvent) {
    e.preventDefault();
    if (!docForm.judul.trim() || !docForm.ringkasan.trim()) return;
    setSavingDoc(true);
    try {
      const payload: Omit<ArchiveDocumentItem, 'id'> = {
        kode:
          docForm.kode.trim() ||
          `ARS-${Math.floor(100 + Math.random() * 900)}/${selectedPeriod.tahunAjaran.slice(0, 4)}`,
        judul: docForm.judul.trim(),
        kategori: docForm.kategori,
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        tanggalTerbit: docForm.tanggalTerbit,
        penerbit: docForm.penerbit.trim() || 'Tata Usaha Sekolah',
        ringkasan: docForm.ringkasan.trim(),
        kataKunci: docForm.kataKunciText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isiDokumen: docForm.isiDokumen.trim() || docForm.ringkasan.trim(),
        fileName: docForm.fileName || undefined,
        mimeType: docForm.mimeType || undefined,
        fileSizeBytes: docForm.fileSizeBytes || undefined,
        ukuranLabel: docForm.ukuranLabel || undefined,
        fileDownloadUrl: docForm.fileDownloadUrl || undefined,
        driveFileId: docForm.driveFileId || undefined,
        driveWebViewLink: docForm.driveWebViewLink || undefined,
        sourceStorage:
          docForm.driveFileId && firebaseUser
            ? 'hybrid'
            : docForm.driveFileId
            ? 'google-drive'
            : firebaseUser && syncToFirebaseOnSave
            ? 'firebase'
            : 'portal',
      };

      let savedItem: ArchiveDocumentItem | void;
      if (editingDocId) {
        savedItem = await onUpdateArchive(editingDocId, payload);
      } else {
        savedItem = await onAddArchive(payload);
      }

      if (savedItem && firebaseUser && syncToFirebaseOnSave && firestoreConn === 'connected') {
        try {
          await syncArchiveToFirestore(
            savedItem,
            firebaseUser,
            `${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester}`,
            portal.archives.length + (editingDocId ? 0 : 1)
          );
          setFirebaseMsg(`Arsip "${savedItem.judul}" tersimpan & tersinkron ke Firebase.`);
        } catch {
          // Handled cleanly without breaking local portal save
        }
      }

      setShowDocForm(false);
      setEditingDocId(null);
      setPendingLocalFile(null);
    } finally {
      setSavingDoc(false);
    }
  }

  async function handleDeleteArchiveDoc(doc: ArchiveDocumentItem) {
    await onDeleteArchive(doc.id);
    if (firebaseUser && firestoreConn === 'connected') {
      try {
        await deleteArchiveFromFirestore(doc.id);
      } catch {
        // Ignore if doc wasn't stored in Firestore
      }
    }
  }

  // Build unified searchable archive catalog across all portal modules
  const unifiedRows = useMemo<UnifiedArchiveRow[]>(() => {
    const docRows: UnifiedArchiveRow[] = portal.archives.map((d) => ({
      id: `doc-${d.id}`,
      sumber: 'Dokumen Resmi',
      kode: d.kode,
      judul: d.judul,
      kategori: d.kategori,
      tahunAjaran: d.tahunAjaran,
      semester: d.semester,
      tanggal: formatTanggal(d.tanggalTerbit, true),
      ringkasan: `${d.ringkasan} (Kata kunci: ${d.kataKunci.join(', ')})`,
      rawDoc: d,
    }));

    const activityRows: UnifiedArchiveRow[] = portal.activities.map((a) => ({
      id: `act-${a.id}`,
      sumber: 'Jadwal Kegiatan',
      kode: a.kode,
      judul: a.nama,
      kategori: a.kategori,
      tahunAjaran: a.tahunAjaran,
      semester: a.semester,
      tanggal: formatRentangTanggal(a.tanggalMulai, a.tanggalSelesai),
      ringkasan: `${a.lokasi} · ${a.waktu} · Pembina: ${a.pembina} · Kuota ${a.terdaftar}/${a.kuota}`,
    }));

    const kaldikRows: UnifiedArchiveRow[] = portal.kaldik.map((k) => ({
      id: `kal-${k.id}`,
      sumber: 'Kalender Pendidikan',
      kode: 'KALDIK',
      judul: k.judul,
      kategori: k.kategori,
      tahunAjaran: k.tahunAjaran,
      semester: k.semester,
      tanggal: formatRentangTanggal(k.tanggalMulai, k.tanggalSelesai),
      ringkasan: `${k.keterangan} · Sasaran: ${k.untukSiapa}`,
    }));

    const scheduleRows: UnifiedArchiveRow[] = portal.schedules.map((s) => ({
      id: `sch-${s.id}`,
      sumber: 'Jadwal Pelajaran',
      kode: s.kelas,
      judul: `${s.mataPelajaran} (${s.kelas})`,
      kategori: s.kelompok,
      tahunAjaran: s.tahunAjaran,
      semester: s.semester,
      tanggal: `${s.hari}, ${s.waktu}`,
      ringkasan: `Guru: ${s.guru} · Ruang: ${s.ruang} · Jam ke-${s.jamKe}`,
    }));

    const regRows: UnifiedArchiveRow[] = portal.registrations.map((r) => ({
      id: `reg-${r.id}`,
      sumber: 'Pendaftaran Daring',
      kode: r.nisn,
      judul: `${r.namaSiswa} (${r.kelas}) — ${r.activityName}`,
      kategori: r.status,
      tahunAjaran: r.tahunAjaran,
      semester: r.semester,
      tanggal: r.createdAt.slice(0, 10),
      ringkasan: r.alasan || 'Pendaftaran peserta kegiatan sekolah',
    }));

    return [...docRows, ...activityRows, ...kaldikRows, ...scheduleRows, ...regRows];
  }, [portal]);

  const filteredRows = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (sourceFilter !== 'Semua' && row.sumber !== sourceFilter) return false;
      if (
        docCategoryFilter !== 'Semua' &&
        row.sumber === 'Dokumen Resmi' &&
        row.kategori !== docCategoryFilter
      ) {
        return false;
      }
      if (
        docCategoryFilter !== 'Semua' &&
        sourceFilter === 'Semua' &&
        row.sumber !== 'Dokumen Resmi'
      ) {
        return false;
      }

      if (periodScope === 'aktif_terpilih') {
        if (
          row.tahunAjaran !== selectedPeriod.tahunAjaran ||
          row.semester !== selectedPeriod.semester
        ) {
          return false;
        }
      } else if (periodScope !== 'semua') {
        const matchedPeriod = portal.academicPeriods.find((p) => p.id === periodScope);
        if (
          matchedPeriod &&
          (row.tahunAjaran !== matchedPeriod.tahunAjaran ||
            row.semester !== matchedPeriod.semester)
        ) {
          return false;
        }
      }

      if (!q) return true;
      return (
        row.judul.toLowerCase().includes(q) ||
        row.kode.toLowerCase().includes(q) ||
        row.kategori.toLowerCase().includes(q) ||
        row.ringkasan.toLowerCase().includes(q) ||
        row.tahunAjaran.toLowerCase().includes(q) ||
        row.sumber.toLowerCase().includes(q)
      );
    });
  }, [
    unifiedRows,
    keyword,
    sourceFilter,
    docCategoryFilter,
    periodScope,
    selectedPeriod,
    portal.academicPeriods,
  ]);

  const filteredDocs = useMemo(
    () =>
      filteredRows
        .filter((r) => r.sumber === 'Dokumen Resmi' && r.rawDoc)
        .map((r) => r.rawDoc!),
    [filteredRows]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F]">
            Pusat Arsip Digital · Unggah Dokumen, Pratinjau Google Drive &amp; Sinkronisasi Firebase
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] sm:text-3xl">
            Unduh Arsip Sekolah
          </h1>
          <p className="mt-1 text-sm text-[#4A4740]">
            Cari, pratinjau surat dari Google Drive atau berkas unggahan, sunting arsip,
            dan ekspor data sekolah berdasarkan kata kunci serta periode tahun ajaran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canInputFormats && (
            <FormatToolbar
              onDownloadFormat={() => downloadArchiveFormat(selectedPeriod)}
              onImportFile={async (file) => {
                const items = await parseArchiveCsv(file, selectedPeriod);
                for (const item of items) {
                  await onAddArchive(item);
                }
                return { imported: items.length };
              }}
            />
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => (showDocForm ? setShowDocForm(false) : openNewDocForm())}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {showDocForm && !editingDocId ? 'Tutup Form' : 'Unggah / Terbitkan Arsip'}
            </button>
          )}
          <button
            type="button"
            disabled={filteredRows.length === 0}
            onClick={() => downloadUnifiedArchive(filteredRows, exportFormat, keyword)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Hasil Filter ({filteredRows.length})
          </button>
        </div>
      </div>

      {/* Connected Storage & Google Drive Integration Bar */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Google Drive Access Card */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E7E5E0] bg-white p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 rounded-md bg-[#F4F3F0] p-2 text-[#1C1B18]">
                <HardDrive className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1C1B18]">
                  Akses Google Drive (Pratinjau &amp; Simpan Surat)
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F]">
                  {driveToken && firebaseUser
                    ? `Terhubung sebagai ${firebaseUser.displayName || firebaseUser.email}`
                    : 'Masuk dengan akun Google Anda untuk melihat pratinjau surat di Google Drive atau mengunggah surat.'}
                </p>
              </div>
            </div>
            {driveToken && (
              <button
                type="button"
                onClick={handleGoogleLogout}
                className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] px-2.5 py-1 text-[11px] font-medium text-[#4A4740] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3 w-3" />
                Keluar
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {needsAuth || !driveToken ? (
              <GoogleSignInButton
                onClick={handleGoogleConnect}
                disabled={signingIn}
                label={signingIn ? 'Menghubungkan...' : 'Sign in with Google'}
              />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !drivePanelOpen;
                    setDrivePanelOpen(nextOpen);
                    if (nextOpen && driveFiles.length === 0) {
                      loadDriveFiles(driveToken);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#33312C] whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  {drivePanelOpen ? 'Sembunyikan Jelajah Drive' : 'Jelajahi Surat di Google Drive'}
                </button>
                <button
                  type="button"
                  onClick={() => loadDriveFiles(driveToken)}
                  disabled={loadingDrive}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
                  Muat Daftar Drive
                </button>
              </>
            )}
          </div>
          {driveError && (
            <p className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {driveError}
            </p>
          )}
        </div>

        {/* Firebase Firestore Cloud Storage Sync Card */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E7E5E0] bg-white p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 rounded-md bg-[#F4F3F0] p-2 text-[#1C1B18]">
                <Cloud className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1C1B18]">
                  Penyimpanan Cloud Firebase Firestore
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F]">
                  Proyek <span className="font-mono">{firebaseProjectId}</span> · Status:{' '}
                  <span
                    className={`font-semibold ${
                      firestoreConn === 'connected'
                        ? 'text-emerald-700'
                        : firestoreConn === 'checking'
                        ? 'text-[#6B675F]'
                        : 'text-amber-700'
                    }`}
                  >
                    {firestoreConn === 'connected'
                      ? 'Terhubung'
                      : firestoreConn === 'checking'
                      ? 'Memeriksa...'
                      : 'Siaga (Lokal Aktif)'}
                  </span>
                  {cloudDocs.length > 0 && ` · ${cloudDocs.length} dokumen di cloud`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {firebaseUser ? (
              <>
                <button
                  type="button"
                  onClick={handleSyncCatalogToFirebase}
                  disabled={syncingFirebase}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-[#FAF9F7] px-3.5 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#1C1B18] hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {syncingFirebase ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" />
                  )}
                  Sinkronkan Arsip ke Firebase
                </button>
                <button
                  type="button"
                  onClick={handlePullFromFirebase}
                  disabled={syncingFirebase}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#4A4740] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Cek Data Cloud
                </button>
              </>
            ) : (
              <p className="text-xs text-[#6B675F]">
                Masuk dengan Google di panel samping untuk mengaktifkan sinkronisasi langsung ke
                Firebase Firestore.
              </p>
            )}
          </div>
          {firebaseMsg && (
            <p className="rounded-md bg-teal-50 px-3 py-2 text-xs text-teal-800">
              {firebaseMsg}
            </p>
          )}
        </div>
      </div>

      {/* Google Drive Letter Explorer Panel */}
      {drivePanelOpen && driveToken && (
        <div className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4">
          <div className="flex flex-col justify-between gap-3 border-b border-[#E7E5E0] pb-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18]">
                Jelajah Surat &amp; Dokumen Google Drive
              </h2>
              <p className="text-xs text-[#6B675F]">
                Klik Pratinjau Surat untuk membaca isi dokumen langsung dari Google Drive Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrivePanelOpen(false)}
              className="text-xs text-[#6B675F] hover:text-[#1C1B18] self-start sm:self-auto"
            >
              Tutup Panel Drive
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F]" />
              <input
                type="text"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    loadDriveFiles(driveToken, driveSearch, driveMimeFilter);
                  }
                }}
                placeholder="Cari nama surat di Google Drive..."
                className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-xs text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filter tipe berkas Google Drive"
                value={driveMimeFilter}
                onChange={(e) => {
                  const val = e.target.value as 'semua' | 'docs' | 'pdf' | 'image';
                  setDriveMimeFilter(val);
                  loadDriveFiles(driveToken, driveSearch, val);
                }}
                className="w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs text-[#1C1B18]"
              >
                <option value="semua">Semua Tipe Berkas</option>
                <option value="docs">Google Docs &amp; Word</option>
                <option value="pdf">Dokumen PDF</option>
                <option value="image">Gambar / Scan Surat</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="button"
                onClick={() => loadDriveFiles(driveToken, driveSearch, driveMimeFilter)}
                disabled={loadingDrive}
                className="w-full rounded-md bg-[#1C1B18] px-3 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50"
              >
                {loadingDrive ? 'Memuat...' : 'Cari di Drive'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E7E5E0]">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] font-semibold text-[#4A4740]">
                  <th className="px-3.5 py-2.5">Nama Berkas / Surat</th>
                  <th className="px-3.5 py-2.5">Tipe</th>
                  <th className="px-3.5 py-2.5">Diperbarui</th>
                  <th className="px-3.5 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0]">
                {loadingDrive ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#6B675F]">
                      Memuat daftar berkas dari Google Drive...
                    </td>
                  </tr>
                ) : driveFiles.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#6B675F]">
                      Tidak ada berkas yang cocok di Google Drive.
                    </td>
                  </tr>
                ) : (
                  driveFiles.map((file) => (
                    <tr key={file.id} className="hover:bg-[#FAF9F7]">
                      <td className="px-3.5 py-2.5 font-medium text-[#1C1B18]">
                        {file.name}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#4A4740] whitespace-nowrap">
                        {formatDriveMimeLabel(file.mimeType)}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#6B675F] tabular-nums whitespace-nowrap">
                        {file.modifiedTime ? formatTanggal(file.modifiedTime.slice(0, 10), true) : '-'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openDriveLetterPreview(file)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] bg-white px-2.5 py-1 font-medium text-[#1C1B18] hover:bg-[#1C1B18] hover:text-white"
                          >
                            <Eye className="h-3 w-3" />
                            Pratinjau Surat
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleLinkDriveFileToPortal(file)}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 font-medium text-white hover:bg-teal-800"
                            >
                              Tautkan ke Arsip
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Admin Publish / Edit & Upload Archive Document Form */}
      {isAdmin && showDocForm && (
        <form
          onSubmit={handleSaveArchiveForm}
          className="rounded-xl border border-[#D6D3CB] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18]">
                {editingDocId
                  ? 'Sunting Dokumen Arsip'
                  : `Unggah & Terbitkan Dokumen Arsip (${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester})`}
              </h2>
              <p className="text-xs text-[#6B675F]">
                Unggah berkas PDF, Word, teks, atau gambar surat, lalu lengkapi metadata arsip.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowDocForm(false);
                setEditingDocId(null);
              }}
              className="text-xs text-[#6B675F] hover:text-[#1C1B18]"
            >
              Tutup
            </button>
          </div>

          {/* File Upload Dropzone */}
          <div className="rounded-lg border border-dashed border-[#C7C2B6] bg-[#FAF9F7] p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <Upload className="mt-0.5 h-4 w-4 shrink-0 text-[#4A4740]" />
                <div>
                  <p className="text-xs font-semibold text-[#1C1B18]">
                    Unggah Dokumen / Surat Resmi (PDF, DOC/DOCX, TXT, CSV, PNG/JPG, maks. 10 MB)
                  </p>
                  {docForm.fileName ? (
                    <p className="mt-1 font-mono text-xs text-teal-700">
                      Berkas terlampir: {docForm.fileName} ({docForm.ukuranLabel || 'terunggah'})
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[11px] text-[#6B675F]">
                      Opsional — berkas unggahan dapat langsung dipratinjau dan diunduh warga sekolah.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.csv,.md,.doc,.docx,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0] whitespace-nowrap shrink-0"
                >
                  {uploadingFile ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {docForm.fileName ? 'Ganti Berkas' : 'Pilih Berkas'}
                </button>
                {driveToken && (pendingLocalFile || docForm.isiDokumen.trim()) && (
                  <button
                    type="button"
                    onClick={() =>
                      setDriveConfirmUpload({
                        name:
                          pendingLocalFile?.name ||
                          docForm.fileName ||
                          `${docForm.judul || 'surat-arsip'}.txt`,
                        mimeType: pendingLocalFile?.type || 'text/plain',
                        content: pendingLocalFile || docForm.isiDokumen,
                        archiveId: editingDocId || undefined,
                        description: docForm.ringkasan,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-teal-700/30 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 whitespace-nowrap shrink-0"
                  >
                    <HardDrive className="h-3.5 w-3.5" />
                    Simpan ke Google Drive
                  </button>
                )}
              </div>
            </div>
            {uploadError && (
              <p className="mt-2 text-xs font-medium text-rose-700">{uploadError}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Nomor / Kode</label>
              <input
                type="text"
                value={docForm.kode}
                onChange={(e) => setDocForm({ ...docForm, kode: e.target.value })}
                placeholder="SE-430/2026"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">Judul Dokumen</label>
              <input
                type="text"
                required
                value={docForm.judul}
                onChange={(e) => setDocForm({ ...docForm, judul: e.target.value })}
                placeholder="Contoh: Pengumuman Pembagian Rapor & Libur Semester"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Kategori</label>
              <select
                value={docForm.kategori}
                onChange={(e) =>
                  setDocForm({ ...docForm, kategori: e.target.value as ArchiveCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              >
                {DOC_CATEGORIES.filter((c) => c !== 'Semua').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Tanggal Terbit</label>
              <input
                type="date"
                value={docForm.tanggalTerbit}
                onChange={(e) => setDocForm({ ...docForm, tanggalTerbit: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F]">Penerbit / Unit</label>
              <input
                type="text"
                value={docForm.penerbit}
                onChange={(e) => setDocForm({ ...docForm, penerbit: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F]">
                Kata Kunci (pisahkan koma)
              </label>
              <input
                type="text"
                value={docForm.kataKunciText}
                onChange={(e) => setDocForm({ ...docForm, kataKunciText: e.target.value })}
                placeholder="rapor, orang tua, libur semester"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F]">Ringkasan</label>
              <input
                type="text"
                required
                value={docForm.ringkasan}
                onChange={(e) => setDocForm({ ...docForm, ringkasan: e.target.value })}
                placeholder="Deskripsi singkat isi dokumen arsip..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F]">
                Isi Lengkap Dokumen / Catatan Surat
              </label>
              <textarea
                rows={4}
                value={docForm.isiDokumen}
                onChange={(e) => setDocForm({ ...docForm, isiDokumen: e.target.value })}
                placeholder="Tulis isi surat edaran atau laporan lengkap..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] pt-3">
            {firebaseUser ? (
              <label className="inline-flex items-center gap-2 text-xs text-[#4A4740]">
                <input
                  type="checkbox"
                  checked={syncToFirebaseOnSave}
                  onChange={(e) => setSyncToFirebaseOnSave(e.target.checked)}
                  className="rounded border-[#D6D3CB]"
                />
                Sinkronkan metadata arsip ke Firebase Firestore
              </label>
            ) : (
              <span className="text-xs text-[#6B675F]">
                Tersimpan di penyimpanan portal lokal
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowDocForm(false);
                  setEditingDocId(null);
                }}
                className="rounded-md border border-[#D6D3CB] px-4 py-2 text-xs font-medium text-[#4A4740] hover:bg-[#F4F3F0]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingDoc}
                className="rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50"
              >
                {savingDoc
                  ? 'Menyimpan...'
                  : editingDocId
                  ? 'Simpan Perubahan'
                  : 'Simpan ke Pusat Arsip'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Keyword & Filter Builder Panel */}
      <div className="rounded-xl border border-[#E7E5E0] bg-white p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F]" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ketik kata kunci arsip (misal: ASAS, PORAK, rapor, MPLS)..."
              className="w-full rounded-md border border-[#D6D3CB] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#1C1B18] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter Sumber Arsip"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              className="w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
            >
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  Sumber: {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter Periode Tahun Ajaran"
              value={periodScope}
              onChange={(e) => setPeriodScope(e.target.value)}
              className="w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
            >
              <option value="semua">Semua Tahun Ajaran</option>
              <option value="aktif_terpilih">
                Periode Dipilih ({selectedPeriod.tahunAjaran} - {selectedPeriod.semester})
              </option>
              {portal.academicPeriods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.tahunAjaran} - {p.semester} ({p.status})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Format File Unduhan"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as 'csv' | 'json' | 'txt')}
              className="w-full rounded-md border border-[#D6D3CB] bg-white px-3 py-2 text-xs font-medium text-[#1C1B18]"
            >
              <option value="csv">Format: CSV (Excel)</option>
              <option value="txt">Format: Teks (.txt)</option>
              <option value="json">Format: JSON</option>
            </select>
          </div>
        </div>

        {/* Quick Keyword Shortcuts & Document Category Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#6B675F]">Kata kunci cepat:</span>
            {QUICK_KEYWORDS.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => setKeyword(keyword === kw ? '' : kw)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  keyword.toLowerCase() === kw.toLowerCase()
                    ? 'bg-[#1C1B18] text-white'
                    : 'bg-[#F4F3F0] text-[#4A4740] hover:bg-[#E7E5E0]'
                }`}
              >
                {kw}
              </button>
            ))}
          </div>

          <select
            aria-label="Kategori Dokumen Resmi"
            value={docCategoryFilter}
            onChange={(e) =>
              setDocCategoryFilter(e.target.value as 'Semua' | ArchiveCategory)
            }
            className="rounded-md border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-xs text-[#1C1B18]"
          >
            {DOC_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                Kategori Dokumen: {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Official Archive Documents Section */}
      {filteredDocs.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-[#1C1B18]">
            Dokumen Resmi Siap Unduh ({filteredDocs.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-xl border border-[#E7E5E0] bg-white p-4"
              >
                <div>
                  <p className="text-xs text-[#6B675F]">
                    <span className="font-mono font-semibold text-[#1C1B18]">
                      {doc.kode}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>{doc.kategori}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      TA {doc.tahunAjaran} ({doc.semester})
                    </span>
                  </p>
                  <h3 className="mt-1.5 text-sm font-semibold text-[#1C1B18]">
                    {doc.judul}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A4740]">
                    {doc.ringkasan}
                  </p>
                  <p className="mt-2 text-[11px] text-[#6B675F]">
                    Diterbitkan {formatTanggal(doc.tanggalTerbit, true)} oleh {doc.penerbit}
                    {doc.fileName ? ` · Lampiran: ${doc.fileName}` : ''}
                    {doc.driveFileId ? ' · Tertaut Google Drive' : ''}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] pt-3">
                  <button
                    type="button"
                    onClick={() => openPortalDocDrivePreview(doc)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A4740] hover:text-[#1C1B18] whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Pratinjau Surat
                  </button>
                  <div className="flex items-center gap-1.5">
                    {isSafeUrl(doc.fileDownloadUrl) ? (
                      <a
                        href={doc.fileDownloadUrl}
                        download={doc.fileName || true}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#1C1B18] hover:bg-[#1C1B18] hover:text-white whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Unduh Berkas
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => downloadSingleArchiveDoc(doc)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#1C1B18] hover:bg-[#1C1B18] hover:text-white whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Unduh Dokumen
                      </button>
                    )}
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditDocForm(doc)}
                          className="rounded p-1.5 text-[#4A4740] hover:bg-[#F4F3F0] hover:text-[#1C1B18]"
                          title="Sunting dokumen arsip"
                          aria-label={`Sunting ${doc.judul}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteArchiveDoc(doc)}
                          className="rounded p-1.5 text-rose-700 hover:bg-rose-50"
                          title="Hapus dokumen arsip"
                          aria-label={`Hapus ${doc.judul}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Filtered Results Preview Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#1C1B18]">
            Pratinjau Data Arsip Terfilter ({filteredRows.length} entri)
          </h2>
          {keyword && (
            <button
              type="button"
              onClick={() => setKeyword('')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Hapus kata kunci &quot;{keyword}&quot;
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] bg-white">
          <table className="w-full min-w-[840px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] bg-[#F4F3F0] text-xs font-semibold text-[#4A4740]">
                <th className="px-4 py-3">Sumber Data</th>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Judul / Nama Entri</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Tanggal / Waktu</th>
                <th className="px-4 py-3">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#6B675F]">
                    Tidak ditemukan arsip yang cocok dengan kata kunci atau filter Anda.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF9F7]">
                    <td className="px-4 py-3 text-xs font-medium text-teal-700 whitespace-nowrap">
                      {row.sumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#6B675F] whitespace-nowrap">
                      {row.kode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#1C1B18]">{row.judul}</p>
                      <p className="mt-0.5 text-[11px] text-[#6B675F]">{row.kategori}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A4740] whitespace-nowrap">
                      {row.tahunAjaran} · {row.semester}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A4740] tabular-nums whitespace-nowrap">
                      {row.tanggal}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4740] max-w-xs truncate">
                      {row.ringkasan}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Portal Document Preview Modal (Text + Uploaded File + Google Drive Preview) */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setPreviewDoc(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-[#E7E5E0] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] pb-3">
              <div>
                <p className="font-mono text-xs text-[#6B675F]">
                  {previewDoc.kode} · {previewDoc.kategori} · TA {previewDoc.tahunAjaran} (
                  {previewDoc.semester})
                </p>
                <h3 className="mt-1 font-serif text-xl font-bold text-[#1C1B18]">
                  {previewDoc.judul}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded p-1.5 text-[#6B675F] hover:bg-[#F4F3F0]"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Preview Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E5E0] pb-2">
              <button
                type="button"
                onClick={() => setPreviewTab('konten')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  previewTab === 'konten'
                    ? 'bg-[#1C1B18] text-white'
                    : 'bg-[#F4F3F0] text-[#4A4740] hover:bg-[#E7E5E0]'
                }`}
              >
                Teks Surat
              </button>
              {isSafeUrl(previewDoc.fileDownloadUrl) && (
                <button
                  type="button"
                  onClick={() => setPreviewTab('berkas')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    previewTab === 'berkas'
                      ? 'bg-[#1C1B18] text-white'
                      : 'bg-[#F4F3F0] text-[#4A4740] hover:bg-[#E7E5E0]'
                  }`}
                >
                  Pratinjau Berkas Unggahan ({previewDoc.fileName || 'Lampiran'})
                </button>
              )}
              {previewDoc.driveFileId && (
                <button
                  type="button"
                  onClick={() => setPreviewTab('drive')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    previewTab === 'drive'
                      ? 'bg-[#1C1B18] text-white'
                      : 'bg-[#F4F3F0] text-[#4A4740] hover:bg-[#E7E5E0]'
                  }`}
                >
                  Pratinjau Google Drive
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto">
              {previewTab === 'konten' && (
                <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-4 text-sm leading-relaxed text-[#1C1B18] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#6B675F]">
                    <FileText className="h-3.5 w-3.5" />
                    <span>
                      Diterbitkan {formatTanggal(previewDoc.tanggalTerbit, false)} oleh{' '}
                      {previewDoc.penerbit}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap">{previewDoc.isiDokumen}</p>
                </div>
              )}

              {previewTab === 'berkas' && isSafeUrl(previewDoc.fileDownloadUrl) && (
                <div className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
                  {previewDoc.mimeType?.startsWith('image/') ? (
                    <img
                      src={previewDoc.fileDownloadUrl}
                      alt={previewDoc.fileName || previewDoc.judul}
                      className="mx-auto max-h-[55vh] rounded object-contain"
                    />
                  ) : previewDoc.mimeType === 'application/pdf' ||
                    previewDoc.mimeType?.startsWith('text/') ? (
                    <iframe
                      title={previewDoc.fileName || previewDoc.judul}
                      src={previewDoc.fileDownloadUrl}
                      className="h-[55vh] w-full rounded border border-[#E7E5E0] bg-white"
                    />
                  ) : (
                    <div className="py-10 text-center text-xs text-[#4A4740] space-y-2">
                      <p>
                        Berkas <span className="font-mono">{previewDoc.fileName}</span> siap
                        diunduh untuk dibuka di aplikasi pengolah dokumen.
                      </p>
                      <a
                        href={previewDoc.fileDownloadUrl}
                        download={previewDoc.fileName || true}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Unduh {previewDoc.fileName}
                      </a>
                    </div>
                  )}
                </div>
              )}

              {previewTab === 'drive' && previewDoc.driveFileId && (
                <div className="space-y-2">
                  <iframe
                    title={`Pratinjau Drive: ${previewDoc.judul}`}
                    src={getDriveEmbedUrl(
                      previewDoc.driveFileId,
                      previewDoc.mimeType || 'application/pdf'
                    )}
                    className="h-[55vh] w-full rounded-lg border border-[#E7E5E0] bg-[#FAF9F7]"
                  />
                  {isSafeUrl(previewDoc.driveWebViewLink) && (
                    <div className="flex justify-end">
                      <a
                        href={previewDoc.driveWebViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                      >
                        Buka di tab Google Drive
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] pt-3">
              <p className="text-xs text-[#6B675F]">
                Kata kunci: {previewDoc.kataKunci.join(' · ')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {driveToken && (
                  <button
                    type="button"
                    onClick={() =>
                      setDriveConfirmUpload({
                        name: previewDoc.fileName || `${previewDoc.kode}.txt`,
                        mimeType: previewDoc.mimeType || 'text/plain',
                        content: previewDoc.isiDokumen,
                        archiveId: previewDoc.id,
                        description: previewDoc.ringkasan,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] px-3 py-2 text-xs font-medium text-[#1C1B18] hover:bg-[#F4F3F0]"
                  >
                    <HardDrive className="h-3.5 w-3.5" />
                    Salin ke Drive
                  </button>
                )}
                {isSafeUrl(previewDoc.fileDownloadUrl) ? (
                  <a
                    href={previewDoc.fileDownloadUrl}
                    download={previewDoc.fileName || true}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh Lampiran
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => downloadSingleArchiveDoc(previewDoc)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh Dokumen (.txt)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Google Drive Letter Preview Modal */}
      {activeDriveFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setActiveDriveFile(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-[#E7E5E0] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] pb-3">
              <div>
                <p className="font-mono text-xs text-[#6B675F]">
                  Google Drive · {formatDriveMimeLabel(activeDriveFile.mimeType)}
                </p>
                <h3 className="mt-1 font-serif text-xl font-bold text-[#1C1B18]">
                  {activeDriveFile.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveDriveFile(null)}
                className="rounded p-1.5 text-[#6B675F] hover:bg-[#F4F3F0]"
                aria-label="Tutup pratinjau Google Drive"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrivePreviewMode('konten')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  drivePreviewMode === 'konten'
                    ? 'bg-[#1C1B18] text-white'
                    : 'bg-[#F4F3F0] text-[#4A4740]'
                }`}
              >
                Pratinjau Konten Surat
              </button>
              <button
                type="button"
                onClick={() => setDrivePreviewMode('embed')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  drivePreviewMode === 'embed'
                    ? 'bg-[#1C1B18] text-white'
                    : 'bg-[#F4F3F0] text-[#4A4740]'
                }`}
              >
                Penampil Resmi Google Drive
              </button>
            </div>

            <div className="flex-1 overflow-y-auto rounded-lg border border-[#E7E5E0] bg-[#FAF9F7] p-3">
              {loadingDrivePreview ? (
                <div className="flex h-64 items-center justify-center gap-2 text-xs text-[#6B675F]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat pratinjau surat dari Google Drive...
                </div>
              ) : drivePreviewMode === 'embed' && drivePreviewData?.embedUrl ? (
                <iframe
                  title={`Pratinjau Drive ${activeDriveFile.name}`}
                  src={drivePreviewData.embedUrl}
                  className="h-[58vh] w-full rounded border border-[#E7E5E0] bg-white"
                />
              ) : drivePreviewData?.kind === 'text' ? (
                <pre className="whitespace-pre-wrap p-3 font-sans text-sm leading-relaxed text-[#1C1B18]">
                  {drivePreviewData.textContent || '(Dokumen kosong)'}
                </pre>
              ) : drivePreviewData?.kind === 'pdf' && drivePreviewData.objectUrl ? (
                <iframe
                  title={activeDriveFile.name}
                  src={drivePreviewData.objectUrl}
                  className="h-[58vh] w-full rounded border border-[#E7E5E0] bg-white"
                />
              ) : drivePreviewData?.kind === 'image' && drivePreviewData.objectUrl ? (
                <img
                  src={drivePreviewData.objectUrl}
                  alt={activeDriveFile.name}
                  className="mx-auto max-h-[58vh] rounded object-contain"
                />
              ) : (
                <iframe
                  title={activeDriveFile.name}
                  src={
                    drivePreviewData?.embedUrl ||
                    getDriveEmbedUrl(activeDriveFile.id, activeDriveFile.mimeType)
                  }
                  className="h-[58vh] w-full rounded border border-[#E7E5E0] bg-white"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] pt-3">
              {isSafeUrl(activeDriveFile.webViewLink) ? (
                <a
                  href={activeDriveFile.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline"
                >
                  Buka Asli di Google Drive
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleLinkDriveFileToPortal(activeDriveFile)}
                    className="rounded-md bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
                  >
                    Tautkan ke Arsip Portal
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveDriveFile(null)}
                  className="rounded-md border border-[#D6D3CB] px-4 py-2 text-xs font-medium text-[#4A4740] hover:bg-[#F4F3F0]"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Dialog for Google Drive Write/Upload */}
      {driveConfirmUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => !uploadingToDrive && setDriveConfirmUpload(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-[#D6D3CB] bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#1C1B18]">
              Konfirmasi Unggah ke Google Drive
            </h3>
            <p className="text-xs leading-relaxed text-[#4A4740]">
              Aplikasi akan membuat dan menyimpan berkas baru{' '}
              <span className="font-mono font-semibold text-[#1C1B18]">
                {driveConfirmUpload.name}
              </span>{' '}
              ke akun Google Drive Anda. Lanjutkan tindakan ini?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={uploadingToDrive}
                onClick={() => setDriveConfirmUpload(null)}
                className="rounded-md border border-[#D6D3CB] px-4 py-2 text-xs font-medium text-[#4A4740] hover:bg-[#F4F3F0]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={uploadingToDrive}
                onClick={handleConfirmDriveUpload}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] px-4 py-2 text-xs font-medium text-white hover:bg-[#33312C] disabled:opacity-50"
              >
                {uploadingToDrive && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Ya, Unggah ke Drive
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
