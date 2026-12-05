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
  Image as ImageIcon,
  LayoutGrid,
  List,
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
  compressDocumentScan,
  deleteArchiveFromFirestore,
  fetchArchivesFromFirestore,
  firebaseProjectId,
  getAccessToken,
  googleFirebaseSignIn,
  googleSignIn,
  initAuth,
  isSafeGalleryUrl,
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
import { portalFetch } from '../utils/authClient';

interface ArchiveDownloadViewProps {
  portal: PortalState;
  selectedPeriod: AcademicPeriod;
  isAdmin: boolean;
  canUseFormats?: boolean;
  onAddArchive: (
    payload: Omit<ArchiveDocumentItem, 'id'> & { id?: string }
  ) => Promise<ArchiveDocumentItem | void>;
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
  const [docViewMode, setDocViewMode] = useState<'tabel' | 'galeri'>('tabel');

  // Document preview state (Portal Archive + Optional Drive preview)
  const [previewDoc, setPreviewDoc] = useState<ArchiveDocumentItem | null>(null);
  const [previewTab, setPreviewTab] = useState<'konten' | 'berkas' | 'drive'>('konten');

  // Add / Edit Archive form state
  const [showDocForm, setShowDocForm] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadingPreviewImg, setUploadingPreviewImg] = useState(false);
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
    previewImageUrl: '',
    driveFileId: '',
    driveWebViewLink: '',
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewImgInputRef = useRef<HTMLInputElement | null>(null);

  // Firebase Auth & Firestore state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [signingInFirebase, setSigningInFirebase] = useState(false);
  const [firestoreConn, setFirestoreConn] = useState<FirestoreConnectionState>('checking');
  const [firebaseMsg, setFirebaseMsg] = useState('');
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const [cloudDocs, setCloudDocs] = useState<ArchiveDocumentItem[]>([]);
  const pulledArchivesUidRef = useRef<string | null>(null);
  const archivesRef = useRef(portal.archives);
  archivesRef.current = portal.archives;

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
        pulledArchivesUidRef.current = null;
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Auto-pull & merge Firestore archives when signed in and connected
  useEffect(() => {
    if (!firebaseUser || firestoreConn !== 'connected') return;
    if (pulledArchivesUidRef.current === firebaseUser.uid) return;
    pulledArchivesUidRef.current = firebaseUser.uid;
    void handlePullFromFirebase(firebaseUser, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser, firestoreConn]);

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

  async function handleFirebaseConnectOnly() {
    setSigningInFirebase(true);
    setFirebaseMsg('');
    try {
      const user = await googleFirebaseSignIn();
      if (user) {
        setFirebaseUser(user);
        setFirebaseMsg(`Terhubung ke Firebase sebagai ${user.displayName || user.email}.`);
      }
    } catch (err) {
      setFirebaseMsg(
        err instanceof Error ? err.message : 'Gagal masuk ke Google Firebase.'
      );
    } finally {
      setSigningInFirebase(false);
    }
  }

  async function handleGoogleLogout() {
    await logout();
    setFirebaseUser(null);
    setDriveToken(null);
    setNeedsAuth(true);
    setDriveFiles([]);
    setCloudDocs([]);
    pulledArchivesUidRef.current = null;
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
    if (isSafeUrl(doc.fileDownloadUrl) || isSafeGalleryUrl(doc.previewImageUrl)) {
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
        if (!item.firebaseSyncedAt) {
          await onUpdateArchive(item.id, {
            firebaseSyncedAt: new Date().toISOString(),
            sourceStorage: item.driveFileId ? 'hybrid' : 'firebase',
          });
        }
      }
      const fetched = await fetchArchivesFromFirestore(firebaseUser);
      setCloudDocs(fetched);
      setFirestoreConn('connected');
      setFirebaseMsg(
        `Berhasil menyinkronkan ${docsToSync.length} dokumen arsip & galeri dokumen ke Firebase Firestore (${firebaseProjectId}).`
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

  async function handlePullFromFirebase(userOverride?: User, silent = false) {
    const activeUser = userOverride || firebaseUser;
    if (!activeUser) return;
    setSyncingFirebase(true);
    if (!silent) setFirebaseMsg('');
    try {
      const fetched = await fetchArchivesFromFirestore(activeUser);
      setCloudDocs(fetched);
      const localMap = new Map(archivesRef.current.map((d) => [d.id, d]));
      let importedCount = 0;

      for (const cloudDoc of fetched) {
        const existing = localMap.get(cloudDoc.id);
        if (!existing) {
          await onAddArchive({ ...cloudDoc });
          importedCount += 1;
        } else if (
          (!existing.previewImageUrl && cloudDoc.previewImageUrl) ||
          !existing.firebaseSyncedAt
        ) {
          await onUpdateArchive(existing.id, {
            previewImageUrl: existing.previewImageUrl || cloudDoc.previewImageUrl,
            firebaseSyncedAt: cloudDoc.firebaseSyncedAt,
            sourceStorage: existing.driveFileId ? 'hybrid' : 'firebase',
          });
        }
      }

      setFirebaseMsg(
        importedCount > 0
          ? `Terhubung ke Firestore: ditemukan ${fetched.length} dokumen (${importedCount} ditambahkan ke arsip portal).`
          : `Terhubung ke Firestore: ditemukan ${fetched.length} dokumen arsip tersimpan di cloud.`
      );
    } catch (err) {
      if (!silent) {
        setFirebaseMsg(
          err instanceof Error ? err.message : 'Gagal memuat arsip dari Firestore.'
        );
      }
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
      previewImageUrl: '',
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
      previewImageUrl: doc.previewImageUrl || '',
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

      const res = await portalFetch('/api/archives/upload', {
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

      let compressedPreviewUrl = '';
      if (file.type.startsWith('image/')) {
        try {
          const compressed = await compressDocumentScan(file);
          compressedPreviewUrl = compressed.dataUrl;
        } catch {
          // Non-fatal fallback
        }
      }

      setDocForm((prev) => ({
        ...prev,
        judul: prev.judul || file.name.replace(/\.[^/.]+$/, ''),
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileSizeBytes: data.fileSizeBytes,
        ukuranLabel: data.ukuranLabel,
        fileDownloadUrl: data.fileDownloadUrl,
        previewImageUrl: compressedPreviewUrl || prev.previewImageUrl,
        isiDokumen: prev.isiDokumen || data.extractedText || prev.isiDokumen,
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah berkas.');
    } finally {
      setUploadingFile(false);
    }
  }

  async function handlePreviewImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadingPreviewImg(true);
    try {
      const compressed = await compressDocumentScan(file);
      setDocForm((prev) => ({
        ...prev,
        previewImageUrl: compressed.dataUrl,
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal memproses gambar pratinjau.');
    } finally {
      setUploadingPreviewImg(false);
      if (previewImgInputRef.current) previewImgInputRef.current.value = '';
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
        previewImageUrl: docForm.previewImageUrl || undefined,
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
          await onUpdateArchive(savedItem.id, {
            firebaseSyncedAt: new Date().toISOString(),
            sourceStorage: savedItem.driveFileId ? 'hybrid' : 'firebase',
          });
          setFirebaseMsg(`Arsip & galeri dokumen "${savedItem.judul}" tersimpan online di Firebase.`);
        } catch (err) {
          setFirebaseMsg(
            err instanceof Error
              ? `Tersimpan di portal lokal, gagal sinkron ke Firebase: ${err.message}`
              : 'Tersimpan di portal lokal.'
          );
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
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Pusat Arsip Digital · Unggah Dokumen, Pratinjau Google Drive &amp; Sinkronisasi Firebase
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Unduh Arsip Sekolah
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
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
          {canInputFormats && (
            <button
              type="button"
              onClick={() => (showDocForm ? setShowDocForm(false) : openNewDocForm())}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {showDocForm && !editingDocId ? 'Tutup Form' : 'Unggah Galeri Dokumen & Arsip'}
            </button>
          )}
          <button
            type="button"
            disabled={filteredRows.length === 0}
            onClick={() => downloadUnifiedArchive(filteredRows, exportFormat, keyword)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Hasil Filter ({filteredRows.length})
          </button>
        </div>
      </div>

      {/* Connected Storage & Google Drive Integration Bar */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Google Drive Access Card */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 rounded-md bg-[#F4F3F0] dark:bg-[#252420] p-2 text-[#1C1B18] dark:text-[#F3F2EE]">
                <HardDrive className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Akses Google Drive (Pratinjau &amp; Simpan Surat)
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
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
                className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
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
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  {drivePanelOpen ? 'Sembunyikan Jelajah Drive' : 'Jelajahi Surat di Google Drive'}
                </button>
                <button
                  type="button"
                  onClick={() => loadDriveFiles(driveToken)}
                  disabled={loadingDrive}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
                  Muat Daftar Drive
                </button>
              </>
            )}
          </div>
          {driveError && (
            <p className="rounded-md bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">
              {driveError}
            </p>
          )}
        </div>

        {/* Firebase Firestore Cloud Storage Sync Card */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 rounded-md bg-[#F4F3F0] dark:bg-[#252420] p-2 text-[#1C1B18] dark:text-[#F3F2EE]">
                <Cloud className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Penyimpanan Cloud Firebase Firestore (Arsip &amp; Galeri Dokumen)
                </h2>
                <p className="mt-0.5 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Proyek <span className="font-mono">{firebaseProjectId}</span> · Status:{' '}
                  <span
                    className={`font-semibold ${
                      firestoreConn === 'connected'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : firestoreConn === 'checking'
                        ? 'text-[#6B675F] dark:text-[#A09C92]'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {firestoreConn === 'connected'
                      ? 'Terhubung'
                      : firestoreConn === 'checking'
                      ? 'Memeriksa...'
                      : 'Siaga (Lokal Aktif)'}
                  </span>
                  {firebaseUser && ` · ${firebaseUser.displayName || firebaseUser.email}`}
                  {cloudDocs.length > 0 && ` · ${cloudDocs.length} dokumen di cloud`}
                </p>
              </div>
            </div>
            {firebaseUser && (
              <button
                type="button"
                onClick={handleGoogleLogout}
                className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3 w-3" />
                Keluar
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {firebaseUser ? (
              <>
                <button
                  type="button"
                  onClick={handleSyncCatalogToFirebase}
                  disabled={syncingFirebase}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {syncingFirebase ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                  )}
                  Sinkronkan Arsip ke Firebase
                </button>
                <button
                  type="button"
                  onClick={() => handlePullFromFirebase()}
                  disabled={syncingFirebase}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingFirebase ? 'animate-spin' : ''}`} />
                  Muat dari Firebase
                </button>
              </>
            ) : (
              <GoogleSignInButton
                onClick={handleFirebaseConnectOnly}
                disabled={signingInFirebase}
                label={signingInFirebase ? 'Menghubungkan...' : 'Masuk Google (Firebase)'}
              />
            )}
          </div>
          {firebaseMsg && (
            <p className="rounded-md bg-teal-50 dark:bg-teal-950/45 px-3 py-2 text-xs text-teal-800 dark:text-teal-300">
              {firebaseMsg}
            </p>
          )}
        </div>
      </div>

      {/* Google Drive Letter Explorer Panel */}
      {drivePanelOpen && driveToken && (
        <div className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4">
          <div className="flex flex-col justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Jelajah Surat &amp; Dokumen Google Drive
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Klik Pratinjau Surat untuk membaca isi dokumen langsung dari Google Drive Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrivePanelOpen(false)}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] self-start sm:self-auto"
            >
              Tutup Panel Drive
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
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
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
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
                className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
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
                className="w-full rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
              >
                {loadingDrive ? 'Memuat...' : 'Cari di Drive'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27]">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                  <th className="px-3.5 py-2.5">Nama Berkas / Surat</th>
                  <th className="px-3.5 py-2.5">Tipe</th>
                  <th className="px-3.5 py-2.5">Diperbarui</th>
                  <th className="px-3.5 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {loadingDrive ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#6B675F] dark:text-[#A09C92]">
                      Memuat daftar berkas dari Google Drive...
                    </td>
                  </tr>
                ) : driveFiles.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#6B675F] dark:text-[#A09C92]">
                      Tidak ada berkas yang cocok di Google Drive.
                    </td>
                  </tr>
                ) : (
                  driveFiles.map((file) => (
                    <tr key={file.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                      <td className="px-3.5 py-2.5 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {file.name}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                        {formatDriveMimeLabel(file.mimeType)}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#6B675F] dark:text-[#A09C92] tabular-nums whitespace-nowrap">
                        {file.modifiedTime ? formatTanggal(file.modifiedTime.slice(0, 10), true) : '-'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openDriveLetterPreview(file)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715]"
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

      {/* Admin / Staf Publish, Edit & Upload Document Gallery + Archive Form */}
      {canInputFormats && showDocForm && (
        <form
          onSubmit={handleSaveArchiveForm}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingDocId
                  ? 'Sunting Dokumen Arsip & Galeri'
                  : `Unggah Galeri Dokumen & Arsip Sekolah (${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester})`}
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Unggah berkas PDF, Word, teks, atau foto pindai dokumen untuk ditampilkan di Galeri Dokumen dan disimpan ke Firebase.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowDocForm(false);
                setEditingDocId(null);
              }}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>

          {/* File & Gallery Scan Thumbnail Dropzones */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-dashed border-[#C7C2B6] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-2.5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="flex items-start gap-2.5">
                  <Upload className="mt-0.5 h-4 w-4 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
                  <div>
                    <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Unggah Berkas Dokumen / Surat Resmi
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      PDF, DOC/DOCX, TXT, CSV, atau gambar pindai (PNG/JPG, maks. 10 MB).
                    </p>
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
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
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
                      className="inline-flex items-center gap-1.5 rounded-md border border-teal-700/30 bg-teal-50 dark:bg-teal-950/45 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/75 whitespace-nowrap shrink-0"
                    >
                      <HardDrive className="h-3.5 w-3.5" />
                      Simpan ke Drive
                    </button>
                  )}
                </div>
              </div>
              {docForm.fileName && (
                <p className="rounded-md bg-teal-50/70 dark:bg-teal-950/45 px-3 py-1.5 font-mono text-xs text-teal-800 dark:text-teal-300">
                  Berkas terlampir: {docForm.fileName} ({docForm.ukuranLabel || 'terunggah'})
                </p>
              )}
            </div>

            <div className="rounded-lg border border-dashed border-[#C7C2B6] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-2.5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="flex items-start gap-2.5">
                  <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
                  <div>
                    <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Gambar Sampul / Scan Galeri Dokumen (Opsional)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                      Tampil di kartu Galeri Dokumen &amp; otomatis tersimpan online di Firebase.
                    </p>
                  </div>
                </div>
                <input
                  ref={previewImgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePreviewImageChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPreviewImg}
                  onClick={() => previewImgInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  {uploadingPreviewImg ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5" />
                  )}
                  {docForm.previewImageUrl ? 'Ganti Gambar' : 'Unggah Gambar'}
                </button>
              </div>
              {docForm.previewImageUrl && (
                <div className="flex items-center justify-between gap-3 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={docForm.previewImageUrl}
                      alt="Pratinjau galeri dokumen"
                      referrerPolicy="no-referrer"
                      className="h-11 w-16 rounded object-cover border border-[#E7E5E0] dark:border-[#2C2B27]"
                    />
                    <span className="truncate text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      Gambar galeri dokumen siap simpan cloud
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDocForm((prev) => ({ ...prev, previewImageUrl: '' }))}
                    className="text-[11px] font-medium text-rose-700 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Hapus
                  </button>
                </div>
              )}
            </div>
          </div>

          {uploadError && (
            <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{uploadError}</p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Nomor / Kode</label>
              <input
                type="text"
                value={docForm.kode}
                onChange={(e) => setDocForm({ ...docForm, kode: e.target.value })}
                placeholder="SE-430/2026"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Judul Dokumen</label>
              <input
                type="text"
                required
                value={docForm.judul}
                onChange={(e) => setDocForm({ ...docForm, judul: e.target.value })}
                placeholder="Contoh: Pengumuman Pembagian Rapor & Libur Semester"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori</label>
              <select
                value={docForm.kategori}
                onChange={(e) =>
                  setDocForm({ ...docForm, kategori: e.target.value as ArchiveCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {DOC_CATEGORIES.filter((c) => c !== 'Semua').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal Terbit</label>
              <input
                type="date"
                value={docForm.tanggalTerbit}
                onChange={(e) => setDocForm({ ...docForm, tanggalTerbit: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Penerbit / Unit</label>
              <input
                type="text"
                value={docForm.penerbit}
                onChange={(e) => setDocForm({ ...docForm, penerbit: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Kata Kunci (pisahkan koma)
              </label>
              <input
                type="text"
                value={docForm.kataKunciText}
                onChange={(e) => setDocForm({ ...docForm, kataKunciText: e.target.value })}
                placeholder="rapor, orang tua, libur semester"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Ringkasan</label>
              <input
                type="text"
                required
                value={docForm.ringkasan}
                onChange={(e) => setDocForm({ ...docForm, ringkasan: e.target.value })}
                placeholder="Deskripsi singkat isi dokumen arsip..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Isi Lengkap Dokumen / Catatan Surat
              </label>
              <textarea
                rows={4}
                value={docForm.isiDokumen}
                onChange={(e) => setDocForm({ ...docForm, isiDokumen: e.target.value })}
                placeholder="Tulis isi surat edaran atau laporan lengkap..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
            {firebaseUser ? (
              <label className="inline-flex items-center gap-2 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                <input
                  type="checkbox"
                  checked={syncToFirebaseOnSave}
                  onChange={(e) => setSyncToFirebaseOnSave(e.target.checked)}
                  className="rounded border-[#D6D3CB] dark:border-[#3A3833]"
                />
                Sinkronkan metadata arsip ke Firebase Firestore
              </label>
            ) : (
              <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">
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
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingDoc}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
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
      <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ketik kata kunci arsip (misal: ASAS, PORAK, rapor, MPLS)..."
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] py-2 pl-9 pr-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:bg-white dark:focus:bg-[#1B1B18] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter Sumber Arsip"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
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
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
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
              className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              <option value="csv">Format: CSV (Excel)</option>
              <option value="txt">Format: Teks (.txt)</option>
              <option value="json">Format: JSON</option>
            </select>
          </div>
        </div>

        {/* Quick Keyword Shortcuts & Document Category Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">Kata kunci cepat:</span>
            {QUICK_KEYWORDS.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => setKeyword(keyword === kw ? '' : kw)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  keyword.toLowerCase() === kw.toLowerCase()
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0] dark:hover:bg-[#32302B]'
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
            className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            {DOC_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                Kategori Dokumen: {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Official Archive Documents & Document Gallery Section (Table-first with Filter) */}
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tabel Dokumen &amp; Arsip Resmi Sekolah ({filteredDocs.length})
            </h2>
            <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
              Daftar dokumen surat edaran, unggahan galeri dokumen, dan berkas arsip siap unduh sesuai filter.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
              <button
                type="button"
                onClick={() => setDocViewMode('tabel')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  docViewMode === 'tabel'
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Tampilan Tabel
              </button>
              <button
                type="button"
                onClick={() => setDocViewMode('galeri')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  docViewMode === 'galeri'
                    ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                    : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Galeri Dokumen
              </button>
            </div>
            {canInputFormats && (
              <button
                type="button"
                onClick={() => openNewDocForm()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                Unggah Dokumen
              </button>
            )}
          </div>
        </div>

        {docViewMode === 'tabel' ? (
          <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Dokumen &amp; Ringkasan</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Periode &amp; Terbit</th>
                  <th className="px-4 py-3">Berkas / Cloud</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                      Tidak ada dokumen resmi yang cocok dengan kata kunci atau filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((doc) => {
                    const visualUrl = isSafeGalleryUrl(doc.previewImageUrl)
                      ? doc.previewImageUrl
                      : doc.mimeType?.startsWith('image/') && isSafeUrl(doc.fileDownloadUrl)
                      ? doc.fileDownloadUrl
                      : undefined;
                    const isCloudSynced =
                      Boolean(doc.firebaseSyncedAt) ||
                      doc.sourceStorage === 'firebase' ||
                      doc.sourceStorage === 'hybrid';
                    return (
                      <tr key={doc.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E] align-top">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE] whitespace-nowrap">
                          {doc.kode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-3">
                            {visualUrl && (
                              <button
                                type="button"
                                onClick={() => openPortalDocDrivePreview(doc)}
                                className="h-11 w-14 shrink-0 overflow-hidden rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714]"
                                title="Lihat pratinjau dokumen"
                              >
                                <img
                                  src={visualUrl}
                                  alt={doc.judul}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              </button>
                            )}
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openPortalDocDrivePreview(doc)}
                                className="text-left text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                              >
                                {doc.judul}
                              </button>
                              <p className="mt-0.5 line-clamp-2 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                                {doc.ringkasan}
                              </p>
                              <p className="mt-1 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                                Penerbit: {doc.penerbit}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                          {doc.kategori}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                          <p className="font-mono">
                            {doc.tahunAjaran} · {doc.semester}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92] tabular-nums">
                            {formatTanggal(doc.tanggalTerbit, true)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <div className="space-y-1">
                            {doc.fileName ? (
                              <p className="font-mono text-[11px] text-[#1C1B18] dark:text-[#F3F2EE]">
                                {doc.fileName} {doc.ukuranLabel ? `(${doc.ukuranLabel})` : ''}
                              </p>
                            ) : (
                              <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                                {doc.ukuranLabel || 'Dokumen Teks'}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              {isCloudSynced && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                  <Cloud className="h-3 w-3" />
                                  Firebase
                                </span>
                              )}
                              {doc.driveFileId && (
                                <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                                  Google Drive
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPortalDocDrivePreview(doc)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap"
                            >
                              <Eye className="h-3 w-3" />
                              Pratinjau
                            </button>
                            {isSafeUrl(doc.fileDownloadUrl) ? (
                              <a
                                href={doc.fileDownloadUrl}
                                download={doc.fileName || true}
                                className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] whitespace-nowrap"
                              >
                                <Download className="h-3 w-3" />
                                Unduh
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => downloadSingleArchiveDoc(doc)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] whitespace-nowrap"
                              >
                                <Download className="h-3 w-3" />
                                Unduh
                              </button>
                            )}
                            {canInputFormats && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditDocForm(doc)}
                                  className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                                  title="Sunting dokumen"
                                  aria-label={`Sunting ${doc.judul}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteArchiveDoc(doc)}
                                  className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                                  title="Hapus dokumen"
                                  aria-label={`Hapus ${doc.judul}`}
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
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDocs.map((doc) => {
              const visualUrl = isSafeGalleryUrl(doc.previewImageUrl)
                ? doc.previewImageUrl
                : doc.mimeType?.startsWith('image/') && isSafeUrl(doc.fileDownloadUrl)
                ? doc.fileDownloadUrl
                : undefined;
              const isCloudSynced =
                Boolean(doc.firebaseSyncedAt) ||
                doc.sourceStorage === 'firebase' ||
                doc.sourceStorage === 'hybrid';
              const formatBadge = doc.fileName
                ? doc.fileName.split('.').pop()?.toUpperCase() || 'BERKAS'
                : doc.driveFileId
                ? 'DRIVE'
                : 'SURAT';

              return (
                <article
                  key={doc.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
                >
                  <button
                    type="button"
                    onClick={() => openPortalDocDrivePreview(doc)}
                    className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] text-left"
                  >
                    {visualUrl ? (
                      <img
                        src={visualUrl}
                        alt={doc.judul}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-[#FAF9F7] to-[#F1EFEA] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {doc.kode}
                          </span>
                          <span className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                            {formatBadge}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            <FileText className="h-3.5 w-3.5" />
                            <span>{doc.kategori}</span>
                          </div>
                          <p className="line-clamp-3 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                            {doc.isiDokumen || doc.ringkasan}
                          </p>
                        </div>
                        <p className="font-mono text-[10px] text-[#6B675F] dark:text-[#A09C92]">
                          {doc.penerbit} · {doc.ukuranLabel || 'Arsip Resmi'}
                        </p>
                      </div>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        <span>
                          <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {doc.kode}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{doc.kategori}</span>
                        </span>
                        {isCloudSynced && (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <Cloud className="h-3 w-3" />
                            Firebase
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openPortalDocDrivePreview(doc)}
                        className="mt-1.5 text-left text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                      >
                        {doc.judul}
                      </button>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                        {doc.ringkasan}
                      </p>
                      <p className="mt-2 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        {formatTanggal(doc.tanggalTerbit, true)} · TA {doc.tahunAjaran} (
                        {doc.semester})
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
                      <button
                        type="button"
                        onClick={() => openPortalDocDrivePreview(doc)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE] whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Pratinjau
                      </button>
                      <div className="flex items-center gap-1.5">
                        {isSafeUrl(doc.fileDownloadUrl) ? (
                          <a
                            href={doc.fileDownloadUrl}
                            download={doc.fileName || true}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] whitespace-nowrap"
                          >
                            <Download className="h-3 w-3" />
                            Unduh
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => downloadSingleArchiveDoc(doc)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] whitespace-nowrap"
                          >
                            <Download className="h-3 w-3" />
                            Unduh
                          </button>
                        )}
                        {canInputFormats && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditDocForm(doc)}
                              className="rounded p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                              title="Sunting dokumen"
                              aria-label={`Sunting ${doc.judul}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteArchiveDoc(doc)}
                              className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                              title="Hapus dokumen"
                              aria-label={`Hapus ${doc.judul}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Unified Filtered Results Preview Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Pratinjau Data Arsip Terfilter ({filteredRows.length} entri)
          </h2>
          {keyword && (
            <button
              type="button"
              onClick={() => setKeyword('')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              Hapus kata kunci &quot;{keyword}&quot;
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
          <table className="w-full min-w-[840px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] text-xs font-semibold text-[#4A4740] dark:text-[#D5D2CA]">
                <th className="px-4 py-3">Sumber Data</th>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Judul / Nama Entri</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Tanggal / Waktu</th>
                <th className="px-4 py-3">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27]">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#6B675F] dark:text-[#A09C92]">
                    Tidak ditemukan arsip yang cocok dengan kata kunci atau filter Anda.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]">
                    <td className="px-4 py-3 text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {row.sumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#6B675F] dark:text-[#A09C92] whitespace-nowrap">
                      {row.kode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{row.judul}</p>
                      <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{row.kategori}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] whitespace-nowrap">
                      {row.tahunAjaran} · {row.semester}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A4740] dark:text-[#D5D2CA] tabular-nums whitespace-nowrap">
                      {row.tanggal}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A4740] dark:text-[#D5D2CA] max-w-xs truncate">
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
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92]">
                  {previewDoc.kode} · {previewDoc.kategori} · TA {previewDoc.tahunAjaran} (
                  {previewDoc.semester})
                </p>
                <h3 className="mt-1 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {previewDoc.judul}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Preview Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2">
              <button
                type="button"
                onClick={() => setPreviewTab('konten')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  previewTab === 'konten'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0] dark:hover:bg-[#32302B]'
                }`}
              >
                Teks Surat
              </button>
              {(isSafeUrl(previewDoc.fileDownloadUrl) ||
                isSafeGalleryUrl(previewDoc.previewImageUrl)) && (
                <button
                  type="button"
                  onClick={() => setPreviewTab('berkas')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    previewTab === 'berkas'
                      ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0] dark:hover:bg-[#32302B]'
                  }`}
                >
                  Pratinjau Gambar / Berkas ({previewDoc.fileName || 'Lampiran'})
                </button>
              )}
              {previewDoc.driveFileId && (
                <button
                  type="button"
                  onClick={() => setPreviewTab('drive')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    previewTab === 'drive'
                      ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#E7E5E0] dark:hover:bg-[#32302B]'
                  }`}
                >
                  Pratinjau Google Drive
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto">
              {previewTab === 'konten' && (
                <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-4 text-sm leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                    <FileText className="h-3.5 w-3.5" />
                    <span>
                      Diterbitkan {formatTanggal(previewDoc.tanggalTerbit, false)} oleh{' '}
                      {previewDoc.penerbit}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap">{previewDoc.isiDokumen}</p>
                </div>
              )}

              {previewTab === 'berkas' &&
                (isSafeUrl(previewDoc.fileDownloadUrl) ||
                  isSafeGalleryUrl(previewDoc.previewImageUrl)) && (
                  <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3 space-y-3">
                    {isSafeGalleryUrl(previewDoc.previewImageUrl) && (
                      <img
                        src={previewDoc.previewImageUrl}
                        alt={previewDoc.fileName || previewDoc.judul}
                        referrerPolicy="no-referrer"
                        className="mx-auto max-h-[55vh] rounded object-contain"
                      />
                    )}
                    {isSafeUrl(previewDoc.fileDownloadUrl) &&
                      previewDoc.mimeType?.startsWith('image/') &&
                      !isSafeGalleryUrl(previewDoc.previewImageUrl) && (
                        <img
                          src={previewDoc.fileDownloadUrl}
                          alt={previewDoc.fileName || previewDoc.judul}
                          referrerPolicy="no-referrer"
                          className="mx-auto max-h-[55vh] rounded object-contain"
                        />
                      )}
                    {isSafeUrl(previewDoc.fileDownloadUrl) &&
                      (previewDoc.mimeType === 'application/pdf' ||
                        previewDoc.mimeType?.startsWith('text/')) && (
                        <iframe
                          title={previewDoc.fileName || previewDoc.judul}
                          src={previewDoc.fileDownloadUrl}
                          className="h-[55vh] w-full rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]"
                        />
                      )}
                    {isSafeUrl(previewDoc.fileDownloadUrl) &&
                      !previewDoc.mimeType?.startsWith('image/') &&
                      previewDoc.mimeType !== 'application/pdf' &&
                      !previewDoc.mimeType?.startsWith('text/') && (
                        <div className="py-10 text-center text-xs text-[#4A4740] dark:text-[#D5D2CA] space-y-2">
                          <p>
                            Berkas <span className="font-mono">{previewDoc.fileName}</span> siap
                            diunduh untuk dibuka di aplikasi pengolah dokumen.
                          </p>
                          <a
                            href={previewDoc.fileDownloadUrl}
                            download={previewDoc.fileName || true}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715]"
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
                    className="h-[55vh] w-full rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714]"
                  />
                  {isSafeUrl(previewDoc.driveWebViewLink) && (
                    <div className="flex justify-end">
                      <a
                        href={previewDoc.driveWebViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        Buka di tab Google Drive
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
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
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                  >
                    <HardDrive className="h-3.5 w-3.5" />
                    Salin ke Drive
                  </button>
                )}
                {isSafeUrl(previewDoc.fileDownloadUrl) ? (
                  <a
                    href={previewDoc.fileDownloadUrl}
                    download={previewDoc.fileName || true}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh Lampiran
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => downloadSingleArchiveDoc(previewDoc)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7]"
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
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
              <div>
                <p className="font-mono text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Google Drive · {formatDriveMimeLabel(activeDriveFile.mimeType)}
                </p>
                <h3 className="mt-1 font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {activeDriveFile.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveDriveFile(null)}
                className="rounded p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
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
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA]'
                }`}
              >
                Pratinjau Konten Surat
              </button>
              <button
                type="button"
                onClick={() => setDrivePreviewMode('embed')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  drivePreviewMode === 'embed'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'bg-[#F4F3F0] dark:bg-[#252420] text-[#4A4740] dark:text-[#D5D2CA]'
                }`}
              >
                Penampil Resmi Google Drive
              </button>
            </div>

            <div className="flex-1 overflow-y-auto rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] p-3">
              {loadingDrivePreview ? (
                <div className="flex h-64 items-center justify-center gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat pratinjau surat dari Google Drive...
                </div>
              ) : drivePreviewMode === 'embed' && drivePreviewData?.embedUrl ? (
                <iframe
                  title={`Pratinjau Drive ${activeDriveFile.name}`}
                  src={drivePreviewData.embedUrl}
                  className="h-[58vh] w-full rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]"
                />
              ) : drivePreviewData?.kind === 'text' ? (
                <pre className="whitespace-pre-wrap p-3 font-sans text-sm leading-relaxed text-[#1C1B18] dark:text-[#F3F2EE]">
                  {drivePreviewData.textContent || '(Dokumen kosong)'}
                </pre>
              ) : drivePreviewData?.kind === 'pdf' && drivePreviewData.objectUrl ? (
                <iframe
                  title={activeDriveFile.name}
                  src={drivePreviewData.objectUrl}
                  className="h-[58vh] w-full rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]"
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
                  className="h-[58vh] w-full rounded border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
              {isSafeUrl(activeDriveFile.webViewLink) ? (
                <a
                  href={activeDriveFile.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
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
                  className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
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
          <div className="relative z-10 w-full max-w-md rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Konfirmasi Unggah ke Google Drive
            </h3>
            <p className="text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
              Aplikasi akan membuat dan menyimpan berkas baru{' '}
              <span className="font-mono font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {driveConfirmUpload.name}
              </span>{' '}
              ke akun Google Drive Anda. Lanjutkan tindakan ini?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={uploadingToDrive}
                onClick={() => setDriveConfirmUpload(null)}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={uploadingToDrive}
                onClick={handleConfirmDriveUpload}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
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
