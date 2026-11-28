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
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { ArchiveCategory, ArchiveDocumentItem } from '../types/portal';

const configWithOptionalDb = firebaseConfig as typeof firebaseConfig & {
  firestoreDatabaseId?: string;
};

export const firebaseProjectId = firebaseConfig.projectId;
export const firebaseDatabaseId = configWithOptionalDb.firestoreDatabaseId || '(default)';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = configWithOptionalDb.firestoreDatabaseId
  ? getFirestore(app, configWithOptionalDb.firestoreDatabaseId)
  : getFirestore(app);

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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { status: 'connected' };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return { status: 'offline', detail: msg };
    }
    if (msg.toLowerCase().includes('permission') || msg.includes('insufficient')) {
      // Server responded (online), read blocked prior to sign-in
      return { status: 'connected' };
    }
    return { status: 'unavailable', detail: msg };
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
  if (archive.fileDownloadUrl && /^(\/api\/|https:\/\/)/.test(archive.fileDownloadUrl)) {
    payload.fileDownloadUrl = archive.fileDownloadUrl.slice(0, 500);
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
        fileDownloadUrl: data.fileDownloadUrl ? String(data.fileDownloadUrl) : undefined,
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
