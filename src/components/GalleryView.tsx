import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Camera,
  CheckCircle2,
  Cloud,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  compressDocumentScan,
  deleteGalleryItemFromFirestore,
  fetchGalleryItemsFromFirestore,
  firebaseProjectId,
  googleFirebaseSignIn,
  initAuth,
  isSafeGalleryUrl,
  logout,
  syncGalleryItemToFirestore,
  testConnection,
  type FirestoreConnectionState,
} from '../lib/firebase';
import type {
  AcademicPeriod,
  ActivityCategory,
  GalleryItem,
  GalleryItemKind,
} from '../types/portal';
import { FormatToolbar } from './FormatToolbar';
import { GoogleSignInButton } from './GoogleSignInButton';
import { formatTanggal } from '../utils/formatters';
import { downloadGalleryFormat, parseGalleryCsv } from '../utils/formatTemplates';
import { portalFetch } from '../utils/authClient';

interface GalleryViewProps {
  selectedPeriod: AcademicPeriod;
  gallery: GalleryItem[];
  allGallery: GalleryItem[];
  isAdmin: boolean;
  canManage: boolean;
  onAddGalleryItem: (payload: Omit<GalleryItem, 'id'> & { id?: string }) => Promise<GalleryItem | void>;
  onUpdateGalleryItem: (id: string, payload: Partial<GalleryItem>) => Promise<GalleryItem | void>;
  onDeleteGalleryItem: (id: string) => Promise<void>;
  selectedItem: GalleryItem | null;
  onSelectItem: (item: GalleryItem | null) => void;
}

const PRESET_CAMPUS_IMAGES = [
  {
    label: 'Halaman Kampus Utama',
    url: '/src/assets/images/school_cover_banner_1795827230798.jpg',
  },
  {
    label: 'Laboratorium Sains & Robotika',
    url: '/src/assets/images/gallery_science_olympiad_1795827230307.jpg',
  },
  {
    label: 'Auditorium Festival Seni',
    url: '/src/assets/images/gallery_arts_festival_1795827230617.jpg',
  },
  {
    label: 'Lapangan Olahraga Basket',
    url: '/src/assets/images/gallery_sports_week_1795827231236.jpg',
  },
  {
    label: 'Perpustakaan & Taman Eco',
    url: '/src/assets/images/gallery_eco_literacy_1795827232081.jpg',
  },
  {
    label: 'Aula Penganugerahan Prestasi',
    url: '/src/assets/images/gallery_academic_awards_1795827231490.jpg',
  },
];

function isSafeDownloadUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('/api/') || url.startsWith('https://');
}

export function GalleryView({
  selectedPeriod,
  gallery,
  allGallery,
  isAdmin,
  canManage,
  onAddGalleryItem,
  onUpdateGalleryItem,
  onDeleteGalleryItem,
  selectedItem,
  onSelectItem,
}: GalleryViewProps) {
  const [accessFilter, setAccessFilter] = useState<'Semua' | 'Orang Tua & Staf' | 'Publik'>(
    'Semua'
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxTab, setLightboxTab] = useState<'gambar' | 'berkas'>('gambar');

  // Upload states
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingDocFile, setUploadingDocFile] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);

  // Firebase Firestore states
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firestoreConn, setFirestoreConn] = useState<FirestoreConnectionState>('checking');
  const [signingInFirebase, setSigningInFirebase] = useState(false);
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const [firebaseMsg, setFirebaseMsg] = useState('');
  const [firebaseError, setFirebaseError] = useState('');
  const [cloudCount, setCloudCount] = useState<number | null>(null);
  const pulledUidRef = useRef<string | null>(null);
  const allGalleryRef = useRef(allGallery);
  allGalleryRef.current = allGallery;

  const [formState, setFormState] = useState({
    judul: '',
    acara: '',
    tanggal: new Date().toISOString().slice(0, 10),
    kategori: 'Akademik' as ActivityCategory,
    fotografer: 'Tim Humas & Staf Sekolah',
    akses: 'Orang Tua & Staf' as 'Orang Tua & Staf' | 'Publik',
    jenisItem: 'Foto Dokumentasi' as GalleryItemKind,
    imageUrl: PRESET_CAMPUS_IMAGES[0].url,
    deskripsi: '',
    jumlahFoto: 1,
    fileName: '',
    mimeType: '',
    ukuranLabel: '',
    fileDownloadUrl: '',
    syncToFirebase: true,
  });

  useEffect(() => {
    let active = true;
    testConnection().then((res) => {
      if (active) setFirestoreConn(res.status);
    });
    const unsub = initAuth(
      (user) => {
        if (!active) return;
        setFirebaseUser(user);
      },
      () => {
        if (!active) return;
        setFirebaseUser(null);
        pulledUidRef.current = null;
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Auto-pull gallery documents from Firestore once upon Google sign-in (staff/admin only)
  useEffect(() => {
    if (!canManage || !firebaseUser || firestoreConn !== 'connected') return;
    if (pulledUidRef.current === firebaseUser.uid) return;
    pulledUidRef.current = firebaseUser.uid;
    void pullFromFirebase(firebaseUser, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, firebaseUser, firestoreConn]);

  useEffect(() => {
    if (selectedItem) {
      setLightboxTab(
        selectedItem.jenisItem === 'Dokumen & Berkas' && isSafeDownloadUrl(selectedItem.fileDownloadUrl)
          ? 'berkas'
          : 'gambar'
      );
    }
  }, [selectedItem]);

  async function pullFromFirebase(userOverride?: User, silent = false) {
    const activeUser = userOverride || firebaseUser;
    if (!activeUser) return;
    setSyncingFirebase(true);
    setFirebaseError('');
    if (!silent) setFirebaseMsg('');
    try {
      const cloudItems = await fetchGalleryItemsFromFirestore(activeUser);
      setCloudCount(cloudItems.length);
      const localMap = new Map(allGalleryRef.current.map((item) => [item.id, item]));
      let importedCount = 0;

      for (const cloud of cloudItems) {
        const existing = localMap.get(cloud.id);
        if (!existing) {
          await onAddGalleryItem({ ...cloud });
          importedCount += 1;
        } else if (!existing.firebaseSyncedAt) {
          await onUpdateGalleryItem(existing.id, {
            firebaseSyncedAt: cloud.firebaseSyncedAt,
            sourceStorage: 'firebase',
          });
        }
      }

      setFirebaseMsg(
        importedCount > 0
          ? `Berhasil memuat ${cloudItems.length} item galeri dari Firebase (${importedCount} ditambahkan ke portal).`
          : `Terhubung ke Firebase: ${cloudItems.length} item galeri dokumen tersimpan online.`
      );
    } catch (err) {
      if (!silent) {
        setFirebaseError(
          err instanceof Error ? err.message : 'Gagal memuat data galeri dari Firebase.'
        );
      }
    } finally {
      setSyncingFirebase(false);
    }
  }

  async function handleFirebaseSignIn() {
    setSigningInFirebase(true);
    setFirebaseError('');
    setFirebaseMsg('');
    try {
      const user = await googleFirebaseSignIn();
      if (user) {
        setFirebaseUser(user);
      }
    } catch (err) {
      setFirebaseError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.'
      );
    } finally {
      setSigningInFirebase(false);
    }
  }

  async function handleFirebaseLogout() {
    await logout();
    setFirebaseUser(null);
    setCloudCount(null);
    pulledUidRef.current = null;
    setFirebaseMsg('Sesi Google Firebase telah keluar.');
  }

  async function handleSyncAllToFirebase() {
    if (!firebaseUser) {
      setFirebaseError('Silakan masuk dengan Google terlebih dahulu untuk menyinkronkan ke Firebase.');
      return;
    }
    setSyncingFirebase(true);
    setFirebaseError('');
    setFirebaseMsg('');
    try {
      const itemsToSync = allGallery;
      let synced = 0;
      for (const item of itemsToSync) {
        const res = await syncGalleryItemToFirestore(
          item,
          firebaseUser,
          `${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester}`,
          itemsToSync.length
        );
        await onUpdateGalleryItem(item.id, {
          firebaseSyncedAt: res.syncedAt,
          sourceStorage: 'firebase',
        });
        synced += 1;
      }
      const fetched = await fetchGalleryItemsFromFirestore(firebaseUser);
      setCloudCount(fetched.length);
      setFirestoreConn('connected');
      setFirebaseMsg(
        `Berhasil menyinkronkan ${synced} item galeri & dokumen ke Firebase Firestore (${firebaseProjectId}).`
      );
    } catch (err) {
      setFirebaseError(
        err instanceof Error ? err.message : 'Gagal menyinkronkan galeri ke Firebase.'
      );
    } finally {
      setSyncingFirebase(false);
    }
  }

  function openNewForm(defaultKind: GalleryItemKind = 'Foto Dokumentasi') {
    setEditingId(null);
    setUploadError('');
    setFormState({
      judul: '',
      acara: '',
      tanggal: new Date().toISOString().slice(0, 10),
      kategori: 'Akademik',
      fotografer: 'Tim Humas & Staf Sekolah',
      akses: 'Orang Tua & Staf',
      jenisItem: defaultKind,
      imageUrl: PRESET_CAMPUS_IMAGES[0].url,
      deskripsi: '',
      jumlahFoto: 1,
      fileName: '',
      mimeType: '',
      ukuranLabel: '',
      fileDownloadUrl: '',
      syncToFirebase: true,
    });
    setShowAddForm(true);
  }

  function openEditForm(item: GalleryItem) {
    setEditingId(item.id);
    setUploadError('');
    setFormState({
      judul: item.judul,
      acara: item.acara,
      tanggal: item.tanggal,
      kategori: item.kategori,
      fotografer: item.fotografer,
      akses: item.akses,
      jenisItem: item.jenisItem || 'Foto Dokumentasi',
      imageUrl: item.imageUrl,
      deskripsi: item.deskripsi,
      jumlahFoto: item.jumlahFoto,
      fileName: item.fileName || '',
      mimeType: item.mimeType || '',
      ukuranLabel: item.ukuranLabel || '',
      fileDownloadUrl: item.fileDownloadUrl || '',
      syncToFirebase: true,
    });
    setShowAddForm(true);
  }

  async function handleImageFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploadingImage(true);
    try {
      const compressed = await compressDocumentScan(file);
      setFormState((prev) => ({
        ...prev,
        judul: prev.judul || file.name.replace(/\.[^/.]+$/, ''),
        imageUrl: compressed.dataUrl,
        fileName: prev.fileName || compressed.fileName,
        mimeType: prev.mimeType || compressed.mimeType,
        ukuranLabel:
          prev.ukuranLabel || `${Math.max(1, Math.round(compressed.sizeBytes / 1024))} KB`,
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal memproses gambar unggahan.');
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  }

  async function handleDocFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ukuran berkas dokumen maksimal 10 MB.');
      return;
    }

    setUploadingDocFile(true);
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
        throw new Error(data.message || 'Gagal mengunggah berkas dokumen.');
      }

      let nextPreviewImage = formState.imageUrl;
      if (file.type.startsWith('image/')) {
        try {
          const compressed = await compressDocumentScan(file);
          nextPreviewImage = compressed.dataUrl;
        } catch {
          // Keep existing imageUrl fallback
        }
      }

      setFormState((prev) => ({
        ...prev,
        jenisItem: 'Dokumen & Berkas',
        judul: prev.judul || file.name.replace(/\.[^/.]+$/, ''),
        acara: prev.acara || 'Dokumen Resmi Sekolah',
        imageUrl: nextPreviewImage,
        fileName: data.fileName,
        mimeType: data.mimeType,
        ukuranLabel: data.ukuranLabel,
        fileDownloadUrl: data.fileDownloadUrl,
        deskripsi:
          prev.deskripsi ||
          (data.extractedText ? String(data.extractedText).slice(0, 300) : prev.deskripsi),
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah berkas dokumen.');
    } finally {
      setUploadingDocFile(false);
      if (docFileInputRef.current) docFileInputRef.current.value = '';
    }
  }

  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!formState.judul.trim() || !formState.acara.trim()) return;
    setSavingItem(true);
    setFirebaseError('');

    try {
      const payload: Omit<GalleryItem, 'id'> = {
        judul: formState.judul.trim(),
        acara: formState.acara.trim(),
        tanggal: formState.tanggal,
        kategori: formState.kategori,
        tahunAjaran: selectedPeriod.tahunAjaran,
        semester: selectedPeriod.semester,
        fotografer: formState.fotografer.trim() || 'Tim Humas & Staf Sekolah',
        akses: formState.akses,
        jenisItem: formState.jenisItem,
        imageUrl: formState.imageUrl,
        deskripsi: formState.deskripsi.trim(),
        jumlahFoto: Math.max(1, Number(formState.jumlahFoto) || 1),
        fileName: formState.fileName || undefined,
        mimeType: formState.mimeType || undefined,
        ukuranLabel: formState.ukuranLabel || undefined,
        fileDownloadUrl: formState.fileDownloadUrl || undefined,
        sourceStorage: firebaseUser && formState.syncToFirebase ? 'firebase' : 'portal',
      };

      let savedItem: GalleryItem | void;
      if (editingId) {
        savedItem = await onUpdateGalleryItem(editingId, payload);
      } else {
        savedItem = await onAddGalleryItem(payload);
      }

      if (savedItem && firebaseUser && formState.syncToFirebase && firestoreConn === 'connected') {
        try {
          const syncRes = await syncGalleryItemToFirestore(
            savedItem,
            firebaseUser,
            `${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester}`,
            allGallery.length + (editingId ? 0 : 1)
          );
          await onUpdateGalleryItem(savedItem.id, {
            firebaseSyncedAt: syncRes.syncedAt,
            sourceStorage: 'firebase',
          });
          setFirebaseMsg(
            `"${savedItem.judul}" tersimpan online ke Firebase Firestore.`
          );
        } catch (err) {
          setFirebaseError(
            err instanceof Error
              ? `Tersimpan di portal lokal, gagal sinkron ke Firebase: ${err.message}`
              : 'Tersimpan di portal lokal.'
          );
        }
      }

      setShowAddForm(false);
      setEditingId(null);
    } finally {
      setSavingItem(false);
    }
  }

  async function handleDelete(item: GalleryItem) {
    await onDeleteGalleryItem(item.id);
    if (firebaseUser && firestoreConn === 'connected') {
      try {
        await deleteGalleryItemFromFirestore(item.id);
        setFirebaseMsg(`"${item.judul}" dihapus dari portal & Firebase Firestore.`);
      } catch {
        // Ignore if not stored in Firestore
      }
    }
  }

  const filtered = useMemo(() => {
    if (!canManage) return gallery;
    return gallery.filter((g) =>
      accessFilter === 'Semua' ? true : g.akses === accessFilter
    );
  }, [gallery, accessFilter, canManage]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
            Tahun Ajaran {selectedPeriod.tahunAjaran} · Semester {selectedPeriod.semester} ·
            Akses Orang Tua &amp; Staf
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-3xl">
            Galeri Kegiatan
          </h1>
          <p className="mt-1 text-sm text-[#4A4740] dark:text-[#D5D2CA]">
            Kumpulan dokumentasi kegiatan akademik, prestasi siswa, dan acara sekolah yang
            dikurasi oleh staf humas.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#F4F3F0] dark:bg-[#252420] p-1">
              {(['Semua', 'Orang Tua & Staf', 'Publik'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setAccessFilter(tab)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    accessFilter === tab
                      ? 'bg-white dark:bg-[#1B1B18] text-[#1C1B18] dark:text-[#F3F2EE] shadow-sm'
                      : 'text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <FormatToolbar
              onDownloadFormat={() => downloadGalleryFormat(selectedPeriod)}
              onImportFile={async (file) => {
                const items = await parseGalleryCsv(file, selectedPeriod);
                for (const item of items) {
                  await onAddGalleryItem(item);
                }
                return { imported: items.length };
              }}
            />
            <button
              type="button"
              onClick={() => openNewForm('Dokumen & Berkas')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              Unggah Galeri Dokumen
            </button>
            <button
              type="button"
              onClick={() => openNewForm('Foto Dokumentasi')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3.5 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Unggah Dokumentasi
            </button>
          </div>
        )}
      </div>

      {/* Firebase Online Cloud Sync Bar (Staff / Guru / Admin only) */}
      {canManage && (
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-4 space-y-3">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 rounded-md bg-[#F4F3F0] dark:bg-[#252420] p-2 text-[#1C1B18] dark:text-[#F3F2EE]">
                <Cloud className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Penyimpanan Online Galeri Dokumen &amp; Foto (Firebase Firestore)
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
                  {cloudCount !== null && ` · ${cloudCount} item di Firebase`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {firebaseUser ? (
                <>
                  <button
                    type="button"
                    onClick={handleSyncAllToFirebase}
                    disabled={syncingFirebase}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3.5 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {syncingFirebase ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                    )}
                    Sinkronkan Galeri ke Firebase
                  </button>
                  <button
                    type="button"
                    onClick={() => pullFromFirebase()}
                    disabled={syncingFirebase}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingFirebase ? 'animate-spin' : ''}`} />
                    Muat dari Firebase
                  </button>
                  <button
                    type="button"
                    onClick={handleFirebaseLogout}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] px-2.5 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar
                  </button>
                </>
              ) : (
                <GoogleSignInButton
                  onClick={handleFirebaseSignIn}
                  disabled={signingInFirebase}
                  label={signingInFirebase ? 'Menghubungkan...' : 'Masuk Google (Firebase)'}
                />
              )}
            </div>
          </div>

          {firebaseMsg && (
            <p className="rounded-md bg-teal-50 dark:bg-teal-950/45 px-3 py-2 text-xs text-teal-800 dark:text-teal-300">{firebaseMsg}</p>
          )}
          {firebaseError && (
            <p className="rounded-md bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">{firebaseError}</p>
          )}
        </div>
      )}

      {/* Add / Edit Form (Admin / Guru / Staf) */}
      {canManage && showAddForm && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {editingId
                  ? 'Sunting Item Galeri & Dokumen'
                  : `Unggah ke Galeri (${selectedPeriod.tahunAjaran} - ${selectedPeriod.semester})`}
              </h2>
              <p className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Unggah foto kegiatan, pindai dokumen (PNG/JPG/WEBP), atau lampirkan berkas PDF/Word/Teks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingId(null);
              }}
              className="text-xs text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              Tutup
            </button>
          </div>

          {/* Upload Visual Image & Document File Dropzones */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-dashed border-[#C7C2B6] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Unggah Foto / Gambar Pratinjau
                  </p>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    PNG, JPG, WEBP — dikompresi otomatis agar tersimpan online di Firebase.
                  </p>
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  {uploadingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Pilih Gambar
                </button>
              </div>
              {formState.imageUrl && (
                <div className="flex items-center gap-3 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-2">
                  <img
                    src={formState.imageUrl}
                    alt="Pratinjau sampul"
                    referrerPolicy="no-referrer"
                    className="h-12 w-16 rounded object-cover border border-[#E7E5E0] dark:border-[#2C2B27]"
                  />
                  <div className="min-w-0 flex-1 text-[11px] text-[#4A4740] dark:text-[#D5D2CA]">
                    <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {formState.imageUrl.startsWith('data:image/')
                        ? 'Gambar terkompresi siap simpan cloud'
                        : 'Sampul galeri terpilih'}
                    </p>
                    <p className="text-[#6B675F] dark:text-[#A09C92]">Digunakan sebagai tampilan kartu galeri.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-dashed border-[#C7C2B6] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Unggah Berkas Dokumen (Opsional)
                  </p>
                  <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                    PDF, DOC/DOCX, TXT, CSV, atau gambar pindai surat (maks. 10 MB).
                  </p>
                </div>
                <input
                  ref={docFileInputRef}
                  type="file"
                  accept=".pdf,.txt,.csv,.md,.doc,.docx,.png,.jpg,.jpeg,.webp"
                  onChange={handleDocFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingDocFile}
                  onClick={() => docFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  {uploadingDocFile ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                  {formState.fileName ? 'Ganti Berkas' : 'Pilih Dokumen'}
                </button>
              </div>
              {formState.fileName ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 px-3 py-2 text-xs text-teal-800 dark:text-teal-300">
                  <span className="truncate font-mono">
                    {formState.fileName} ({formState.ukuranLabel || 'siap'})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((prev) => ({
                        ...prev,
                        fileName: '',
                        mimeType: '',
                        ukuranLabel: '',
                        fileDownloadUrl: '',
                      }))
                    }
                    className="text-[11px] font-medium text-rose-700 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Hapus Lampiran
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  Lampiran dokumen memungkinkan warga sekolah mengunduh atau membaca surat di galeri.
                </p>
              )}
            </div>
          </div>

          {uploadError && (
            <p className="rounded-md bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
              {uploadError}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Jenis Item Galeri</label>
              <select
                value={formState.jenisItem}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    jenisItem: e.target.value as GalleryItemKind,
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                <option value="Foto Dokumentasi">Foto Dokumentasi</option>
                <option value="Dokumen & Berkas">Dokumen &amp; Berkas</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Judul Album / Dokumen
              </label>
              <input
                type="text"
                required
                value={formState.judul}
                onChange={(e) => setFormState({ ...formState, judul: e.target.value })}
                placeholder="Contoh: Dokumentasi Tasmi Akbar & Galeri Kegiatan"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Nama Acara / Unit Sumber
              </label>
              <input
                type="text"
                required
                value={formState.acara}
                onChange={(e) => setFormState({ ...formState, acara: e.target.value })}
                placeholder="Contoh: Rapat Komite Semester Ganjil"
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Tanggal</label>
              <input
                type="date"
                value={formState.tanggal}
                onChange={(e) => setFormState({ ...formState, tanggal: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Kategori</label>
              <select
                value={formState.kategori}
                onChange={(e) =>
                  setFormState({ ...formState, kategori: e.target.value as ActivityCategory })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                <option value="Akademik">Akademik</option>
                <option value="Ekstrakurikuler">Ekstrakurikuler</option>
                <option value="Olimpiade & Riset">Olimpiade &amp; Riset</option>
                <option value="Seni & Budaya">Seni &amp; Budaya</option>
                <option value="Olahraga">Olahraga</option>
                <option value="Sosial & Lingkungan">Sosial &amp; Lingkungan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Akses Galeri</label>
              <select
                value={formState.akses}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    akses: e.target.value as 'Orang Tua & Staf' | 'Publik',
                  })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                <option value="Orang Tua & Staf">Orang Tua &amp; Staf</option>
                <option value="Publik">Publik</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Sampul Alternatif Kampus
              </label>
              <select
                value={
                  PRESET_CAMPUS_IMAGES.some((p) => p.url === formState.imageUrl)
                    ? formState.imageUrl
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) {
                    setFormState({ ...formState, imageUrl: e.target.value });
                  }
                }}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              >
                {!PRESET_CAMPUS_IMAGES.some((p) => p.url === formState.imageUrl) && (
                  <option value="">(Menggunakan Gambar Unggahan Sendiri)</option>
                )}
                {PRESET_CAMPUS_IMAGES.map((img) => (
                  <option key={img.url} value={img.url}>
                    {img.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Fotografer / Pengunggah
              </label>
              <input
                type="text"
                value={formState.fotografer}
                onChange={(e) => setFormState({ ...formState, fotografer: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                Jumlah Foto / Halaman
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={formState.jumlahFoto}
                onChange={(e) =>
                  setFormState({ ...formState, jumlahFoto: Number(e.target.value) || 1 })
                }
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">Deskripsi</label>
              <textarea
                rows={2}
                value={formState.deskripsi}
                onChange={(e) => setFormState({ ...formState, deskripsi: e.target.value })}
                placeholder="Ringkasan momen acara atau isi dokumen untuk orang tua dan staf..."
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3">
            {firebaseUser ? (
              <label className="inline-flex items-center gap-2 text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                <input
                  type="checkbox"
                  checked={formState.syncToFirebase}
                  onChange={(e) =>
                    setFormState({ ...formState, syncToFirebase: e.target.checked })
                  }
                  className="rounded border-[#D6D3CB] dark:border-[#3A3833]"
                />
                Simpan otomatis ke Firebase Firestore ({firebaseProjectId})
              </label>
            ) : (
              <span className="text-xs text-[#6B675F] dark:text-[#A09C92]">
                Masuk Google (Firebase) di atas agar unggahan tersimpan otomatis secara online.
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setEditingId(null);
                }}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-4 py-2 text-xs font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50"
              >
                {savingItem
                  ? 'Menyimpan...'
                  : editingId
                  ? 'Simpan Perubahan'
                  : 'Terbitkan ke Galeri'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Editorial Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-6 py-16 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-[#9E9A90] dark:text-[#A09C92]" />
          <p className="mt-3 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Belum ada item galeri untuk filter ini pada periode {selectedPeriod.tahunAjaran} -{' '}
            {selectedPeriod.semester}
          </p>
          <p className="mt-1 text-xs text-[#6B675F] dark:text-[#A09C92]">
            Pilih periode atau filter lain, atau unggah dokumentasi foto dan dokumen baru.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const isFailed = failedImages[item.id];
            const isDocument = item.jenisItem === 'Dokumen & Berkas';
            const isCloudSynced =
              Boolean(item.firebaseSyncedAt) || item.sourceStorage === 'firebase';
            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] transition-colors hover:border-[#C9C5BA] dark:hover:border-[#4A4740]"
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[#EAE7DF] dark:bg-[#252420] text-left"
                >
                  {!isFailed && isSafeGalleryUrl(item.imageUrl) ? (
                    <img
                      src={item.imageUrl}
                      alt={item.judul}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F3F0] to-[#E7E5E0] p-4 text-center text-[#6B675F] dark:text-[#A09C92]">
                      {isDocument ? (
                        <FileText className="h-8 w-8 opacity-70" />
                      ) : (
                        <ImageIcon className="h-8 w-8 opacity-60" />
                      )}
                      <p className="mt-2 text-xs font-medium">{item.acara}</p>
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B675F] dark:text-[#A09C92]">
                      <span>
                        <span className="font-mono tabular-nums">
                          {formatTanggal(item.tanggal, true)}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{isDocument ? 'Dokumen' : item.kategori}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-medium text-teal-700 dark:text-teal-400">{item.akses}</span>
                      </span>
                      {isCloudSynced && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          <Cloud className="h-3 w-3" />
                          Firebase
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="mt-1.5 text-left text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE] hover:underline"
                    >
                      {item.judul}
                    </button>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                      {item.deskripsi || item.acara}
                    </p>
                    {item.fileName && (
                      <p className="mt-1.5 truncate font-mono text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                        Berkas: {item.fileName}
                        {item.ukuranLabel ? ` (${item.ukuranLabel})` : ''}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E7E5E0] dark:border-[#2C2B27] pt-3 text-xs text-[#6B675F] dark:text-[#A09C92]">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      {isDocument ? (
                        <FileText className="h-3.5 w-3.5" />
                      ) : (
                        <Camera className="h-3.5 w-3.5" />
                      )}
                      {isDocument
                        ? `${item.jumlahFoto} hal/lampiran`
                        : `${item.jumlahFoto} foto`}
                    </span>
                    <div className="flex items-center gap-2">
                      {isSafeDownloadUrl(item.fileDownloadUrl) && (
                        <a
                          href={item.fileDownloadUrl}
                          download={item.fileName || true}
                          className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                          title="Unduh berkas"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Unduh
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectItem(item)}
                        className="font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:underline whitespace-nowrap"
                      >
                        Lihat Rincian
                      </button>
                      {(canManage || isAdmin) && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            className="rounded p-1 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                            title="Sunting item galeri"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="rounded p-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
                            title="Hapus item galeri"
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

      {/* Lightbox Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => onSelectItem(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-3xl overflow-hidden rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E7E5E0] dark:border-[#2C2B27] px-5 py-3.5">
              <p className="text-xs font-medium text-[#6B675F] dark:text-[#A09C92]">
                {selectedItem.acara} · TA {selectedItem.tahunAjaran} ({selectedItem.semester}) ·{' '}
                {selectedItem.akses}
              </p>
              <button
                type="button"
                onClick={() => onSelectItem(null)}
                className="rounded-md p-1.5 text-[#6B675F] dark:text-[#A09C92] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
                aria-label="Tutup lightbox"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isSafeDownloadUrl(selectedItem.fileDownloadUrl) && (
              <div className="flex items-center gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-5 py-2">
                <button
                  type="button"
                  onClick={() => setLightboxTab('gambar')}
                  className={`rounded-md px-3 py-1 text-xs font-medium ${
                    lightboxTab === 'gambar'
                      ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] border border-[#E7E5E0] dark:border-[#2C2B27]'
                  }`}
                >
                  Gambar / Pindai Sampul
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxTab('berkas')}
                  className={`rounded-md px-3 py-1 text-xs font-medium ${
                    lightboxTab === 'berkas'
                      ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                      : 'bg-white dark:bg-[#1B1B18] text-[#4A4740] dark:text-[#D5D2CA] border border-[#E7E5E0] dark:border-[#2C2B27]'
                  }`}
                >
                  Pratinjau Dokumen ({selectedItem.fileName || 'Berkas'})
                </button>
              </div>
            )}

            <div className="aspect-[16/10] w-full bg-[#1C1B18] dark:bg-[#252420]">
              {lightboxTab === 'berkas' && isSafeDownloadUrl(selectedItem.fileDownloadUrl) ? (
                selectedItem.mimeType?.startsWith('image/') ? (
                  <img
                    src={selectedItem.fileDownloadUrl}
                    alt={selectedItem.fileName || selectedItem.judul}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                ) : selectedItem.mimeType === 'application/pdf' ||
                  selectedItem.mimeType?.startsWith('text/') ? (
                  <iframe
                    title={selectedItem.fileName || selectedItem.judul}
                    src={selectedItem.fileDownloadUrl}
                    className="h-full w-full bg-white dark:bg-[#1B1B18]"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center bg-[#FAF9F7] dark:bg-[#171714] p-6 text-center">
                    <FileText className="h-10 w-10 text-[#6B675F] dark:text-[#A09C92]" />
                    <p className="mt-3 text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {selectedItem.fileName || selectedItem.judul}
                    </p>
                    <p className="mt-1 text-xs text-[#6B675F] dark:text-[#A09C92]">
                      Klik tombol Unduh Berkas di bawah untuk membuka dokumen.
                    </p>
                  </div>
                )
              ) : (
                <img
                  src={selectedItem.imageUrl}
                  alt={selectedItem.judul}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              )}
            </div>

            <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {selectedItem.judul}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4A4740] dark:text-[#D5D2CA]">
                  {selectedItem.deskripsi}
                </p>
                <p className="mt-3 text-xs text-[#6B675F] dark:text-[#A09C92]">
                  Tanggal: {formatTanggal(selectedItem.tanggal, false)}
                  <span className="mx-2" aria-hidden="true">·</span>
                  Oleh {selectedItem.fotografer}
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {selectedItem.jumlahFoto}{' '}
                    {selectedItem.jenisItem === 'Dokumen & Berkas' ? 'berkas/hal' : 'arsip foto'}
                  </span>
                </p>
              </div>
              {isSafeDownloadUrl(selectedItem.fileDownloadUrl) && (
                <a
                  href={selectedItem.fileDownloadUrl}
                  download={selectedItem.fileName || true}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-4 py-2 text-xs font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh Berkas
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
