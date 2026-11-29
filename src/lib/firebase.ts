import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ActivityCategory,
  ArchiveCategory,
  ArchiveDocumentItem,
  GalleryItem,
} from '../types/portal';

const configWithOptionalDb = firebaseConfig as typeof firebaseConfig & {
  firestoreDatabaseId?: string;
};

export const firebaseProjectId = firebaseConfig.projectId;
export const firebaseDatabaseId = configWithOptionalDb.firestoreDatabaseId || '(default)';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

function createFirestoreInstance() {
  const dbId = configWithOptionalDb.firestoreDatabaseId;
  try {
    return dbId
      ? initializeFirestore(app, { experimentalForceLongPolling: true }, dbId)
      : initializeFirestore(app, { experimentalForceLongPolling: true });
  } catch {
    return dbId ? getFirestore(app, dbId) : getFirestore(app);
  }
}

export const db = createFirestoreInstance();

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive.readonly');
provider.addScope('https://www.googleapis.com/auth/drive.file');

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type FirestoreConnectionState = 'checking' | 'connected' | 'offline' | 'unavailable';

export async function testConnection(): Promise<{
  status: FirestoreConnectionState;
  detail?: string;
}> {
  const checkOnce = async () => {
    await getDocFromServer(doc(db, 'test', 'connection'));
  };

  try {
    await checkOnce();
    return { status: 'connected' };
  } catch (error) {
    const firstMsg = error instanceof Error ? error.message : String(error);
    if (firstMsg.toLowerCase().includes('permission') || firstMsg.includes('insufficient')) {
      return { status: 'connected' };
    }
    if (firstMsg.includes('the client is offline')) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      try {
        await checkOnce();
        return { status: 'connected' };
      } catch (retryError) {
        const retryMsg = retryError instanceof Error ? retryError.message : String(retryError);
        if (
          retryMsg.toLowerCase().includes('permission') ||
          retryMsg.includes('insufficient')
        ) {
          return { status: 'connected' };
        }
        if (retryMsg.includes('the client is offline')) {
          if (typeof navigator === 'undefined' || navigator.onLine !== false) {
            console.error('Please check your Firebase configuration.');
          }
          return { status: 'offline', detail: retryMsg };
        }
        return { status: 'unavailable', detail: retryMsg };
      }
    }
    return { status: 'unavailable', detail: firstMsg };
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthSuccess?.(user, null);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal memperoleh token akses Google Drive dari Firebase Auth.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const googleFirebaseSignIn = async (): Promise<User | null> => {
  try {
    isSigningIn = true;
    const baseProvider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, baseProvider);
    return result.user;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

function sanitizeArchivePayload(archive: ArchiveDocumentItem) {
  const safeTahunAjaran = /^[0-9]{4}\/[0-9]{4}$/.test(archive.tahunAjaran)
    ? archive.tahunAjaran
    : '2026/2027';
  const safeSemester = archive.semester === 'Genap' ? 'Genap' : 'Ganjil';
  const safeDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(archive.tanggalTerbit)
    ? archive.tanggalTerbit
    : new Date().toISOString().slice(0, 10);

  const allowedCategories: ArchiveCategory[] = [
    'Surat Edaran',
    'Kalender & Jadwal',
    'Laporan Kegiatan',
    'Rekap Prestasi',
    'Notulen & Komite',
  ];
  const safeCategory = allowedCategories.includes(archive.kategori)
    ? archive.kategori
    : 'Surat Edaran';

  const keywords = (archive.kataKunci || [])
    .map((k) => String(k).trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 15);

  const payload: Record<string, unknown> = {
    tahunAjaran: safeTahunAjaran.slice(0, 20),
    semester: safeSemester,
    judul: String(archive.judul || 'Dokumen Arsip').trim().slice(0, 180).padEnd(3, '.'),
    kategori: safeCategory,
    nomorDokumen: String(archive.kode || 'ARS-001').trim().slice(0, 80).padEnd(2, '0'),
    tanggalTerbit: safeDate,
    ringkasan: String(archive.ringkasan || '').trim().slice(0, 600),
    kataKunci: keywords,
    isiDokumen: String(archive.isiDokumen || archive.ringkasan || '').trim().slice(0, 25000),
    ukuranLabel: String(archive.ukuranLabel || '12 KB').trim().slice(0, 32),
    penulis: String(archive.penerbit || 'Tata Usaha Sekolah').trim().slice(0, 120).padEnd(2, '.'),
    sourceStorage: archive.sourceStorage || 'firebase',
  };

  if (archive.fileName) payload.fileName = String(archive.fileName).slice(0, 200);
  if (archive.mimeType) payload.mimeType = String(archive.mimeType).slice(0, 120);
  if (
    typeof archive.fileSizeBytes === 'number' &&
    Number.isFinite(archive.fileSizeBytes) &&
    archive.fileSizeBytes >= 0
  ) {
    payload.fileSizeBytes = Math.min(52428800, Math.round(archive.fileSizeBytes));
  }
  if (archive.fileDownloadUrl && /^(\/api\/|https:\/\/)/.test(archive.fileDownloadUrl)) {
    payload.fileDownloadUrl = archive.fileDownloadUrl.slice(0, 500);
  }
  if (
    archive.previewImageUrl &&
    /^(data:image\/(jpeg|png|webp);base64,|https:\/\/|\/api\/archives\/files\/|\/src\/assets\/images\/)/.test(
      archive.previewImageUrl
    )
  ) {
    payload.previewImageUrl = archive.previewImageUrl.slice(0, 250000);
  }
  if (archive.driveFileId && /^[a-zA-Z0-9_-]+$/.test(archive.driveFileId)) {
    payload.driveFileId = archive.driveFileId.slice(0, 128);
  }
  if (archive.driveWebViewLink && /^https:\/\//.test(archive.driveWebViewLink)) {
    payload.driveWebViewLink = archive.driveWebViewLink.slice(0, 500);
  }

  return payload;
}

function sanitizeDocId(rawId: string): string {
  return rawId.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 120) || `arc-${Date.now()}`;
}

export async function syncArchiveToFirestore(
  archive: ArchiveDocumentItem,
  user: User,
  activePeriodLabel: string,
  totalArchiveCount: number
): Promise<string> {
  const safeId = sanitizeDocId(archive.id);
  const path = `archives/${safeId}`;
  const docRef = doc(db, 'archives', safeId);
  const basePayload = sanitizeArchivePayload(archive);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(docRef, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        ...basePayload,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  const syncPath = 'portalSync/archives';
  try {
    await setDoc(doc(db, 'portalSync', 'archives'), {
      lastSyncedByUid: user.uid,
      lastSyncedEmail: (user.email || '').slice(0, 160),
      activePeriodLabel: activePeriodLabel.slice(0, 60),
      archiveCount: Math.max(0, Math.min(5000, totalArchiveCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, syncPath);
  }

  return safeId;
}

export async function deleteArchiveFromFirestore(archiveId: string): Promise<void> {
  const safeId = sanitizeDocId(archiveId);
  const path = `archives/${safeId}`;
  try {
    await deleteDoc(doc(db, 'archives', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchArchivesFromFirestore(user: User): Promise<ArchiveDocumentItem[]> {
  const path = 'archives';
  const isBootstrapAdmin =
    user.emailVerified && user.email === 'hafizakhyar31@guru.sma.belajar.id';

  const q = isBootstrapAdmin
    ? query(collection(db, 'archives'))
    : query(collection(db, 'archives'), where('authorUid', '==', user.uid));

  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        kode: String(data.nomorDokumen || d.id),
        judul: String(data.judul || 'Dokumen Firestore'),
        kategori: (data.kategori as ArchiveCategory) || 'Surat Edaran',
        tahunAjaran: String(data.tahunAjaran || '2026/2027'),
        semester: data.semester === 'Genap' ? 'Genap' : 'Ganjil',
        tanggalTerbit: String(data.tanggalTerbit || new Date().toISOString().slice(0, 10)),
        penerbit: String(data.penulis || 'Admin Sekolah'),
        ringkasan: String(data.ringkasan || ''),
        kataKunci: Array.isArray(data.kataKunci) ? data.kataKunci.map(String) : [],
        isiDokumen: String(data.isiDokumen || ''),
        ukuranLabel: data.ukuranLabel ? String(data.ukuranLabel) : undefined,
        fileName: data.fileName ? String(data.fileName) : undefined,
        mimeType: data.mimeType ? String(data.mimeType) : undefined,
        fileSizeBytes:
          typeof data.fileSizeBytes === 'number' ? Number(data.fileSizeBytes) : undefined,
        fileDownloadUrl: data.fileDownloadUrl ? String(data.fileDownloadUrl) : undefined,
        previewImageUrl: data.previewImageUrl ? String(data.previewImageUrl) : undefined,
        driveFileId: data.driveFileId ? String(data.driveFileId) : undefined,
        driveWebViewLink: data.driveWebViewLink ? String(data.driveWebViewLink) : undefined,
        sourceStorage: 'firebase',
        firebaseSyncedAt: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CompressedTeacherPhoto {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileName: string;
  sizeBytes: number;
}

export interface TeacherPhotoCloudRecord {
  teacherId: string;
  namaGuru: string;
  jabatan: string;
  fotoDataUrl: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}

export function isSafeTeacherPhotoUrl(url?: string): boolean {
  if (!url) return false;
  return /^(data:image\/(jpeg|png|webp);base64,|https:\/\/|\/api\/archives\/files\/|\/src\/assets\/images\/)/.test(
    url
  );
}

export async function compressTeacherPhoto(file: File): Promise<CompressedTeacherPhoto> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Format foto harus berupa PNG, JPG/JPEG, atau WEBP.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran file foto maksimal 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Berkas gambar tidak dapat diproses.'));
    el.src = rawDataUrl;
  });

  const renderResized = (maxDim: number, quality: number): string => {
    const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
    const width = Math.max(1, Math.round((img.width || maxDim) * scale));
    const height = Math.max(1, Math.round((img.height || maxDim) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas gambar tidak tersedia.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  let dataUrl = renderResized(380, 0.82);
  if (dataUrl.length > 180000) {
    dataUrl = renderResized(300, 0.72);
  }
  if (dataUrl.length > 220000) {
    dataUrl = renderResized(240, 0.65);
  }
  if (dataUrl.length > 240000) {
    throw new Error('Ukuran hasil kompresi foto masih melebihi batas penyimpanan cloud.');
  }

  const base64Part = dataUrl.split(',')[1] || '';
  const sizeBytes = Math.max(1, Math.ceil((base64Part.length * 3) / 4));
  const cleanFileName = (file.name || 'foto-guru.jpg').replace(/[^\w.\-]+/g, '_').slice(0, 180);

  return {
    dataUrl,
    mimeType: 'image/jpeg',
    fileName: cleanFileName,
    sizeBytes,
  };
}

export async function saveTeacherPhotoToFirestore(
  teacher: { id: string; nama: string; jabatan: string },
  photo: CompressedTeacherPhoto,
  user: User
): Promise<{ safeId: string; syncedAt: string }> {
  if (!user.emailVerified) {
    throw new Error('Email akun Google admin harus terverifikasi untuk menyimpan ke Firebase.');
  }

  const safeId = sanitizeDocId(teacher.id);
  const path = `teacherPhotos/${safeId}`;
  const docRef = doc(db, 'teacherPhotos', safeId);

  const sharedFields = {
    namaGuru: String(teacher.nama || 'Guru Sekolah').trim().slice(0, 140).padEnd(2, '.'),
    jabatan: String(teacher.jabatan || 'Pendidik').trim().slice(0, 140),
    fotoDataUrl: photo.dataUrl.slice(0, 250000),
    mimeType: photo.mimeType,
    fileName: String(photo.fileName || 'foto-guru.jpg').slice(0, 200),
    sizeBytes: Math.max(1, Math.min(200000, Math.round(photo.sizeBytes))),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(docRef, {
        ...sharedFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        teacherId: safeId,
        ...sharedFields,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  return { safeId, syncedAt: new Date().toISOString() };
}

export async function deleteTeacherPhotoFromFirestore(teacherId: string): Promise<void> {
  const safeId = sanitizeDocId(teacherId);
  const path = `teacherPhotos/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teacherPhotos', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTeacherPhotosFromFirestore(
  user: User
): Promise<TeacherPhotoCloudRecord[]> {
  const path = 'teacherPhotos';
  const isBootstrapAdmin =
    user.emailVerified && user.email === 'hafizakhyar31@guru.sma.belajar.id';

  const q = isBootstrapAdmin
    ? query(collection(db, 'teacherPhotos'))
    : query(collection(db, 'teacherPhotos'), where('authorUid', '==', user.uid));

  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        teacherId: String(data.teacherId || d.id),
        namaGuru: String(data.namaGuru || ''),
        jabatan: String(data.jabatan || ''),
        fotoDataUrl: String(data.fotoDataUrl || ''),
        mimeType: String(data.mimeType || 'image/jpeg'),
        fileName: String(data.fileName || 'foto-guru.jpg'),
        sizeBytes: Number(data.sizeBytes || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export type CompressedStudentPhoto = CompressedTeacherPhoto;

export interface StudentPhotoCloudRecord {
  studentId: string;
  namaSiswa: string;
  kelas: string;
  fotoDataUrl: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}

export function isSafeStudentPhotoUrl(url?: string): boolean {
  return isSafeTeacherPhotoUrl(url);
}

export async function compressStudentPhoto(file: File): Promise<CompressedStudentPhoto> {
  return compressTeacherPhoto(file);
}

export async function saveStudentPhotoToFirestore(
  student: { id: string; nama: string; kelas?: string },
  photo: CompressedStudentPhoto,
  user: User
): Promise<{ safeId: string; syncedAt: string }> {
  if (!user.emailVerified) {
    throw new Error('Email akun Google admin harus terverifikasi untuk menyimpan ke Firebase.');
  }

  const safeId = sanitizeDocId(student.id);
  const path = `studentPhotos/${safeId}`;
  const docRef = doc(db, 'studentPhotos', safeId);

  const sharedFields = {
    namaSiswa: String(student.nama || 'Siswa Sekolah').trim().slice(0, 140).padEnd(2, '.'),
    kelas: String(student.kelas || '').trim().slice(0, 60),
    fotoDataUrl: photo.dataUrl.slice(0, 250000),
    mimeType: photo.mimeType,
    fileName: String(photo.fileName || 'foto-siswa.jpg').slice(0, 200),
    sizeBytes: Math.max(1, Math.min(200000, Math.round(photo.sizeBytes))),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(docRef, {
        ...sharedFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        studentId: safeId,
        ...sharedFields,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  return { safeId, syncedAt: new Date().toISOString() };
}

export async function deleteStudentPhotoFromFirestore(studentId: string): Promise<void> {
  const safeId = sanitizeDocId(studentId);
  const path = `studentPhotos/${safeId}`;
  try {
    await deleteDoc(doc(db, 'studentPhotos', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchStudentPhotosFromFirestore(
  user: User
): Promise<StudentPhotoCloudRecord[]> {
  const path = 'studentPhotos';
  const isBootstrapAdmin =
    user.emailVerified && user.email === 'hafizakhyar31@guru.sma.belajar.id';

  const q = isBootstrapAdmin
    ? query(collection(db, 'studentPhotos'))
    : query(collection(db, 'studentPhotos'), where('authorUid', '==', user.uid));

  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        studentId: String(data.studentId || d.id),
        namaSiswa: String(data.namaSiswa || ''),
        kelas: String(data.kelas || ''),
        fotoDataUrl: String(data.fotoDataUrl || ''),
        mimeType: String(data.mimeType || 'image/jpeg'),
        fileName: String(data.fileName || 'foto-siswa.jpg'),
        sizeBytes: Number(data.sizeBytes || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function isSafeGalleryUrl(url?: string): boolean {
  if (!url) return false;
  return /^(data:image\/(jpeg|png|webp);base64,|https:\/\/|\/api\/archives\/files\/|\/src\/assets\/images\/)/.test(
    url
  );
}

export async function compressDocumentScan(file: File): Promise<CompressedTeacherPhoto> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Format gambar dokumen harus berupa PNG, JPG/JPEG, atau WEBP.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran file gambar maksimal 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Berkas gambar tidak dapat diproses.'));
    el.src = rawDataUrl;
  });

  const renderResized = (maxDim: number, quality: number): string => {
    const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
    const width = Math.max(1, Math.round((img.width || maxDim) * scale));
    const height = Math.max(1, Math.round((img.height || maxDim) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas gambar tidak tersedia.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  let dataUrl = renderResized(720, 0.8);
  if (dataUrl.length > 200000) {
    dataUrl = renderResized(540, 0.72);
  }
  if (dataUrl.length > 220000) {
    dataUrl = renderResized(420, 0.65);
  }
  if (dataUrl.length > 240000) {
    dataUrl = renderResized(320, 0.58);
  }
  if (dataUrl.length > 245000) {
    throw new Error('Ukuran hasil kompresi gambar dokumen masih melebihi batas cloud.');
  }

  const base64Part = dataUrl.split(',')[1] || '';
  const sizeBytes = Math.max(1, Math.ceil((base64Part.length * 3) / 4));
  const cleanFileName = (file.name || 'dokumen-galeri.jpg')
    .replace(/[^\w.\-]+/g, '_')
    .slice(0, 180);

  return {
    dataUrl,
    mimeType: 'image/jpeg',
    fileName: cleanFileName,
    sizeBytes,
  };
}

function sanitizeGalleryPayload(item: GalleryItem) {
  const safeTahunAjaran = /^[0-9]{4}\/[0-9]{4}$/.test(item.tahunAjaran)
    ? item.tahunAjaran
    : '2026/2027';
  const safeSemester = item.semester === 'Genap' ? 'Genap' : 'Ganjil';
  const safeDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(item.tanggal)
    ? item.tanggal
    : new Date().toISOString().slice(0, 10);

  const allowedCategories: ActivityCategory[] = [
    'Akademik',
    'Ekstrakurikuler',
    'Olimpiade & Riset',
    'Seni & Budaya',
    'Olahraga',
    'Sosial & Lingkungan',
  ];
  const safeCategory = allowedCategories.includes(item.kategori) ? item.kategori : 'Akademik';
  const safeImageUrl = isSafeGalleryUrl(item.imageUrl)
    ? item.imageUrl.slice(0, 250000)
    : '/src/assets/images/school_cover_banner_1795827230798.jpg';

  const payload: Record<string, unknown> = {
    judul: String(item.judul || 'Dokumentasi Sekolah').trim().slice(0, 180).padEnd(2, '.'),
    acara: String(item.acara || 'Kegiatan Sekolah').trim().slice(0, 180).padEnd(2, '.'),
    tanggal: safeDate,
    kategori: safeCategory,
    tahunAjaran: safeTahunAjaran.slice(0, 20),
    semester: safeSemester,
    fotografer: String(item.fotografer || 'Tim Humas & Staf Sekolah')
      .trim()
      .slice(0, 120)
      .padEnd(2, '.'),
    akses: item.akses === 'Publik' ? 'Publik' : 'Orang Tua & Staf',
    jenisItem:
      item.jenisItem === 'Dokumen & Berkas' ? 'Dokumen & Berkas' : 'Foto Dokumentasi',
    imageUrl: safeImageUrl,
    deskripsi: String(item.deskripsi || '').trim().slice(0, 1000),
    jumlahFoto: Math.max(1, Math.min(500, Math.round(Number(item.jumlahFoto) || 1))),
  };

  if (item.fileName) payload.fileName = String(item.fileName).slice(0, 200);
  if (item.mimeType) payload.mimeType = String(item.mimeType).slice(0, 120);
  if (item.ukuranLabel) payload.ukuranLabel = String(item.ukuranLabel).slice(0, 32);
  if (item.fileDownloadUrl && /^(\/api\/|https:\/\/)/.test(item.fileDownloadUrl)) {
    payload.fileDownloadUrl = item.fileDownloadUrl.slice(0, 500);
  }

  return payload;
}

export async function syncGalleryItemToFirestore(
  item: GalleryItem,
  user: User,
  activePeriodLabel: string,
  totalGalleryCount: number
): Promise<{ safeId: string; syncedAt: string }> {
  if (!user.emailVerified) {
    throw new Error('Email akun Google harus terverifikasi untuk menyimpan ke Firebase.');
  }

  const safeId = sanitizeDocId(item.id);
  const path = `galleryItems/${safeId}`;
  const docRef = doc(db, 'galleryItems', safeId);
  const basePayload = sanitizeGalleryPayload(item);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(docRef, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        galleryId: safeId,
        ...basePayload,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  const syncPath = 'portalSync/gallery';
  try {
    await setDoc(doc(db, 'portalSync', 'gallery'), {
      lastSyncedByUid: user.uid,
      lastSyncedEmail: (user.email || '').slice(0, 160),
      activePeriodLabel: activePeriodLabel.slice(0, 60),
      archiveCount: Math.max(0, Math.min(5000, totalGalleryCount)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, syncPath);
  }

  return { safeId, syncedAt: new Date().toISOString() };
}

export async function deleteGalleryItemFromFirestore(galleryId: string): Promise<void> {
  const safeId = sanitizeDocId(galleryId);
  const path = `galleryItems/${safeId}`;
  try {
    await deleteDoc(doc(db, 'galleryItems', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchGalleryItemsFromFirestore(user: User): Promise<GalleryItem[]> {
  const path = 'galleryItems';
  const isBootstrapAdmin =
    user.emailVerified && user.email === 'hafizakhyar31@guru.sma.belajar.id';

  const q = isBootstrapAdmin
    ? query(collection(db, 'galleryItems'))
    : query(collection(db, 'galleryItems'), where('authorUid', '==', user.uid));

  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.galleryId || d.id),
        judul: String(data.judul || 'Dokumentasi Galeri'),
        acara: String(data.acara || 'Kegiatan Sekolah'),
        tanggal: String(data.tanggal || new Date().toISOString().slice(0, 10)),
        kategori: (data.kategori as ActivityCategory) || 'Akademik',
        tahunAjaran: String(data.tahunAjaran || '2026/2027'),
        semester: data.semester === 'Genap' ? 'Genap' : 'Ganjil',
        fotografer: String(data.fotografer || 'Tim Humas & Staf Sekolah'),
        akses: data.akses === 'Publik' ? 'Publik' : 'Orang Tua & Staf',
        jenisItem:
          data.jenisItem === 'Dokumen & Berkas' ? 'Dokumen & Berkas' : 'Foto Dokumentasi',
        imageUrl: String(
          data.imageUrl || '/src/assets/images/school_cover_banner_1795827230798.jpg'
        ),
        deskripsi: String(data.deskripsi || ''),
        jumlahFoto: Number(data.jumlahFoto || 1),
        fileName: data.fileName ? String(data.fileName) : undefined,
        mimeType: data.mimeType ? String(data.mimeType) : undefined,
        ukuranLabel: data.ukuranLabel ? String(data.ukuranLabel) : undefined,
        fileDownloadUrl: data.fileDownloadUrl ? String(data.fileDownloadUrl) : undefined,
        sourceStorage: 'firebase',
        firebaseSyncedAt: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
