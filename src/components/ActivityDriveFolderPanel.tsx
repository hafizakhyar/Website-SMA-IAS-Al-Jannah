import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { getAccessToken, googleSignIn, initAuth, logout } from '../lib/firebase';
import {
  createDriveFolder,
  formatDriveMimeLabel,
  listDriveFolderItems,
  listDriveFolders,
  uploadFileToDrive,
} from '../lib/googleDrive';
import type { ActivityDriveFile, ActivityItem, DriveFileItem } from '../types/portal';
import { getSafeExternalUrl } from '../utils/security';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ExternalLinkSecurityIndicator } from './SecurityIndicators';

interface ActivityDriveFolderPanelProps {
  activity: ActivityItem;
  onUpdateActivity: (id: string, patch: Partial<ActivityItem>) => Promise<void>;
}

interface BreadcrumbNode {
  id: string;
  name: string;
}

function isSafeDriveUrl(url?: string): boolean {
  const safe = getSafeExternalUrl(url);
  return Boolean(safe && safe.startsWith('https://'));
}

export function ActivityDriveFolderPanel({
  activity,
  onUpdateActivity,
}: ActivityDriveFolderPanelProps) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  // Folder browser state
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([
    { id: 'root', name: 'Drive Saya' },
  ]);
  const [folderSearch, setFolderSearch] = useState('');
  const [folders, setFolders] = useState<DriveFileItem[]>([]);
  const [folderItems, setFolderItems] = useState<DriveFileItem[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [driveStatus, setDriveStatus] = useState('');

  // Create new folder state
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  // File upload + explicit confirmation dialog state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  const currentNode = breadcrumbs[breadcrumbs.length - 1];
  const activeFolderId =
    currentNode.id !== 'root'
      ? currentNode.id
      : activity.driveFolderId || 'root';
  const activeFolderName =
    currentNode.id !== 'root'
      ? currentNode.name
      : activity.driveFolderName || 'Drive Saya (Utama)';

  useEffect(() => {
    const unsub = initAuth(
      async (user, token) => {
        setFirebaseUser(user);
        const resolved = token || (await getAccessToken());
        setDriveToken(resolved);
        setNeedsAuth(!resolved);
      },
      () => {
        setFirebaseUser(null);
        setDriveToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, []);

  // Sync initial folder view when switching activity while connected
  useEffect(() => {
    setDriveError('');
    setDriveStatus('');
    setConfirmUnlink(false);
    setPendingUploadFile(null);
    if (activity.driveFolderId && activity.driveFolderName) {
      setBreadcrumbs([
        { id: 'root', name: 'Drive Saya' },
        { id: activity.driveFolderId, name: activity.driveFolderName },
      ]);
    } else {
      setBreadcrumbs([{ id: 'root', name: 'Drive Saya' }]);
    }
  }, [activity.id, activity.driveFolderId, activity.driveFolderName]);

  useEffect(() => {
    if (!driveToken) return;
    void refreshFolderView(driveToken, currentNode.id, folderSearch);
  }, [driveToken, currentNode.id]);

  async function refreshFolderView(token: string, folderId: string, queryText = '') {
    setDriveError('');
    setLoadingFolders(true);
    setLoadingItems(true);
    try {
      const [subFolders, items] = await Promise.all([
        listDriveFolders(token, folderId, queryText),
        folderId !== 'root' ? listDriveFolderItems(token, folderId) : Promise.resolve([]),
      ]);
      setFolders(subFolders);
      setFolderItems(items.filter((i) => i.mimeType !== 'application/vnd.google-apps.folder'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat folder Google Drive.';
      setDriveError(msg);
      if (msg.includes('(401)')) {
        setDriveToken(null);
        setNeedsAuth(true);
      }
    } finally {
      setLoadingFolders(false);
      setLoadingItems(false);
    }
  }

  async function handleConnectGoogle() {
    setSigningIn(true);
    setDriveError('');
    try {
      const res = await googleSignIn();
      if (res) {
        setFirebaseUser(res.user);
        setDriveToken(res.accessToken);
        setNeedsAuth(false);
        await refreshFolderView(res.accessToken, currentNode.id, folderSearch);
      }
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Gagal menghubungkan akun Google Drive.'
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function handleDisconnect() {
    await logout();
    setFirebaseUser(null);
    setDriveToken(null);
    setNeedsAuth(true);
    setFolders([]);
    setFolderItems([]);
  }

  function handleOpenFolder(folder: DriveFileItem) {
    setFolderSearch('');
    setBreadcrumbs((prev) => {
      if (prev.some((b) => b.id === folder.id)) return prev;
      return [...prev, { id: folder.id, name: folder.name }];
    });
  }

  function handleJumpBreadcrumb(idx: number) {
    setFolderSearch('');
    setBreadcrumbs((prev) => prev.slice(0, idx + 1));
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!driveToken || !newFolderName.trim()) return;
    setCreatingFolder(true);
    setDriveError('');
    try {
      const created = await createDriveFolder(driveToken, newFolderName.trim(), currentNode.id);
      setNewFolderName('');
      setDriveStatus(`Folder "${created.name}" berhasil dibuat di Google Drive.`);
      setBreadcrumbs((prev) => [...prev, { id: created.id, name: created.name }]);
      await onUpdateActivity(activity.id, {
        driveFolderId: created.id,
        driveFolderName: created.name,
        driveFolderUrl:
          created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
      });
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Gagal membuat folder.');
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleLinkCurrentFolder() {
    if (currentNode.id === 'root') return;
    const matched = folders.find((f) => f.id === currentNode.id);
    const folderUrl =
      matched?.webViewLink ||
      `https://drive.google.com/drive/folders/${encodeURIComponent(currentNode.id)}`;
    await onUpdateActivity(activity.id, {
      driveFolderId: currentNode.id,
      driveFolderName: currentNode.name,
      driveFolderUrl: folderUrl,
    });
    setDriveStatus(`Folder "${currentNode.name}" ditautkan ke kegiatan ini.`);
  }

  async function handleConfirmUnlink() {
    await onUpdateActivity(activity.id, {
      driveFolderId: '',
      driveFolderName: '',
      driveFolderUrl: '',
    });
    setConfirmUnlink(false);
    setBreadcrumbs([{ id: 'root', name: 'Drive Saya' }]);
    setDriveStatus('Tautan folder Google Drive pada kegiatan ini dilepaskan.');
  }

  async function handleConfirmUploadToDrive() {
    if (!driveToken || !pendingUploadFile) return;
    const file = pendingUploadFile;
    const targetFolderId = activeFolderId;
    const targetFolderLabel = activeFolderName;

    setUploading(true);
    setDriveError('');
    try {
      const uploaded = await uploadFileToDrive(driveToken, {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        content: file,
        description: `Berkas kegiatan ${activity.nama} (${activity.tahunAjaran} - ${activity.semester})`,
        parentFolderId: targetFolderId !== 'root' ? targetFolderId : undefined,
      });

      const newEntry: ActivityDriveFile = {
        id: uploaded.id,
        name: uploaded.name,
        mimeType: uploaded.mimeType,
        webViewLink:
          uploaded.webViewLink ||
          `https://drive.google.com/file/d/${encodeURIComponent(uploaded.id)}/view`,
        uploadedAt: new Date().toISOString(),
        uploadedBy: firebaseUser?.email || 'Admin/Guru',
      };

      const existing = activity.driveFiles || [];
      const nextFiles = [newEntry, ...existing.filter((f) => f.id !== newEntry.id)];

      await onUpdateActivity(activity.id, {
        ...(targetFolderId !== 'root' && !activity.driveFolderId
          ? {
              driveFolderId: targetFolderId,
              driveFolderName: targetFolderLabel,
              driveFolderUrl: `https://drive.google.com/drive/folders/${encodeURIComponent(
                targetFolderId
              )}`,
            }
          : {}),
        driveFiles: nextFiles,
      });

      setPendingUploadFile(null);
      setDriveStatus(`Berkas "${uploaded.name}" tersimpan ke Google Drive (${targetFolderLabel}).`);
      if (targetFolderId !== 'root') {
        await refreshFolderView(driveToken, targetFolderId, folderSearch);
      }
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Gagal mengunggah berkas ke Drive.');
    } finally {
      setUploading(false);
    }
  }

  const savedFiles = activity.driveFiles || [];

  return (
    <div className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-3">
        <div className="flex items-start gap-2">
          <div className="mt-0.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-1.5 text-[#1C1B18] dark:text-[#F3F2EE]">
            <HardDrive className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Folder Penyimpanan Google Drive (Admin &amp; Guru)
            </h3>
            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
              Pilih atau buat folder kegiatan di Google Drive untuk menyimpan proposal, surat,
              daftar hadir, dan dokumentasi.
            </p>
          </div>
        </div>

        {driveToken && firebaseUser && (
          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3 w-3" />
            Keluar Drive
          </button>
        )}
      </div>

      {/* Linked Folder Summary */}
      {activity.driveFolderId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Folder className="h-4 w-4 shrink-0 text-teal-800 dark:text-teal-300" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-teal-950 dark:text-teal-200">
                Folder Kegiatan: {activity.driveFolderName || activity.driveFolderId}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isSafeDriveUrl(activity.driveFolderUrl) && (
              <>
                <ExternalLinkSecurityIndicator url={activity.driveFolderUrl} compact />
                <a
                  href={getSafeExternalUrl(activity.driveFolderUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-teal-800 dark:text-teal-300 hover:underline whitespace-nowrap"
                >
                  Buka Folder
                  <ExternalLink className="h-3 w-3" />
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() => setConfirmUnlink(true)}
              className="text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92] hover:text-rose-700 dark:hover:text-rose-300"
            >
              Lepas
            </button>
          </div>
        </div>
      )}

      {confirmUnlink && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/45 p-3 text-xs text-amber-950 dark:text-amber-200 space-y-2">
          <p className="font-medium">
            Lepaskan tautan folder &ldquo;{activity.driveFolderName}&rdquo; dari jadwal kegiatan
            ini? Berkas di Google Drive tidak akan terhapus.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmUnlink(false)}
              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmUnlink}
              className="rounded bg-[#1C1B18] dark:bg-[#F3F2EE] px-2.5 py-1 text-[11px] font-medium text-white dark:text-[#181715]"
            >
              Konfirmasi Lepas
            </button>
          </div>
        </div>
      )}

      {/* Auth Gate or Connected Folder Browser */}
      {needsAuth || !driveToken ? (
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5 space-y-2.5">
          <p className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">
            Hubungkan akun Google Anda untuk menelusuri folder Drive, membuat folder kegiatan baru,
            dan mengunggah berkas langsung.
          </p>
          <GoogleSignInButton
            onClick={handleConnectGoogle}
            disabled={signingIn}
            label={signingIn ? 'Menghubungkan...' : 'Sign in with Google'}
          />
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Terhubung: {firebaseUser?.email}
            </span>
            <button
              type="button"
              onClick={() => refreshFolderView(driveToken, currentNode.id, folderSearch)}
              className="inline-flex items-center gap-1 text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
            >
              <RefreshCw className="h-3 w-3" />
              Muat Ulang
            </button>
          </div>

          {/* Breadcrumb Path */}
          <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1.5 text-xs">
            {breadcrumbs.map((node, idx) => (
              <span key={node.id} className="inline-flex items-center gap-1">
                {idx > 0 && <ChevronRight className="h-3 w-3 text-[#8C877D] dark:text-[#A09C92]" />}
                <button
                  type="button"
                  onClick={() => handleJumpBreadcrumb(idx)}
                  className={`hover:underline ${
                    idx === breadcrumbs.length - 1
                      ? 'font-semibold text-[#1C1B18] dark:text-[#F3F2EE]'
                      : 'text-[#6B675F] dark:text-[#A09C92]'
                  }`}
                >
                  {node.name}
                </button>
              </span>
            ))}
          </div>

          {/* Link Current Subfolder + Upload Action */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {currentNode.id !== 'root' && currentNode.id !== activity.driveFolderId && (
                <button
                  type="button"
                  onClick={handleLinkCurrentFolder}
                  className="inline-flex items-center gap-1 rounded-md border border-[#BFE0DA] dark:border-teal-800/80 bg-[#F2F9F7] dark:bg-teal-950/45 px-2.5 py-1.5 text-[11px] font-medium text-teal-900 dark:text-teal-200 hover:bg-[#E4F4EF] dark:hover:bg-teal-950/75 whitespace-nowrap"
                >
                  <Folder className="h-3 w-3" />
                  Tautkan Folder Ini
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) setPendingUploadFile(file);
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-[11px] font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="h-3 w-3" />
                Simpan Berkas ke Folder Ini
              </button>
            </div>
            <span className="text-[11px] text-[#6B675F] dark:text-[#A09C92]">
              Tujuan: <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">{activeFolderName}</strong>
            </span>
          </div>

          {/* Explicit Confirmation Dialog before uploading to Drive */}
          {pendingUploadFile && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/45 p-3 text-xs text-amber-950 dark:text-amber-200 space-y-2">
              <p className="font-semibold">Konfirmasi Simpan Berkas ke Google Drive</p>
              <p className="text-[11px] leading-relaxed">
                Unggah berkas <strong className="font-mono">{pendingUploadFile.name}</strong> ke
                folder <strong>{activeFolderName}</strong>?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setPendingUploadFile(null)}
                  className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleConfirmUploadToDrive}
                  className="inline-flex items-center gap-1 rounded bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1 text-[11px] font-medium text-white dark:text-[#181715] disabled:opacity-50"
                >
                  {uploading && <Loader2 className="h-3 w-3 animate-spin" />}
                  {uploading ? 'Mengunggah...' : 'Simpan Sekarang'}
                </button>
              </div>
            </div>
          )}

          {/* Create Folder + Search Folders */}
          <div className="grid gap-2 sm:grid-cols-2">
            <form onSubmit={handleCreateFolder} className="flex gap-1.5">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={`Folder baru (${activity.kode})...`}
                className="min-w-0 flex-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] px-2.5 py-1.5 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={creatingFolder || !newFolderName.trim()}
                className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Buat
              </button>
            </form>

            <div className="relative flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
                <input
                  type="text"
                  value={folderSearch}
                  onChange={(e) => setFolderSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void refreshFolderView(driveToken, currentNode.id, folderSearch);
                    }
                  }}
                  placeholder="Cari folder Drive..."
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] py-1.5 pl-7 pr-2.5 text-xs focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => refreshFolderView(driveToken, currentNode.id, folderSearch)}
                className="rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
              >
                Cari
              </button>
            </div>
          </div>

          {driveError && (
            <p className="rounded border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-400">
              {driveError}
            </p>
          )}
          {driveStatus && (
            <p className="rounded border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
              {driveStatus}
            </p>
          )}

          {/* Subfolders List */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
              Daftar Folder ({folders.length})
            </p>
            {loadingFolders ? (
              <p className="py-3 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">Memuat folder Drive...</p>
            ) : folders.length === 0 ? (
              <p className="rounded border border-dashed border-[#E7E5E0] dark:border-[#2C2B27] py-3 text-center text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                Tidak ada subfolder di lokasi ini. Anda dapat membuat folder baru di atas.
              </p>
            ) : (
              <div className="max-h-40 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] overflow-y-auto rounded-md border border-[#E7E5E0] dark:border-[#2C2B27]">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenFolder(folder)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
                    >
                      <Folder className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                      <span className="truncate">{folder.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateActivity(activity.id, {
                          driveFolderId: folder.id,
                          driveFolderName: folder.name,
                          driveFolderUrl:
                            folder.webViewLink ||
                            `https://drive.google.com/drive/folders/${encodeURIComponent(
                              folder.id
                            )}`,
                        })
                      }
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      {activity.driveFolderId === folder.id ? 'Terpilih' : 'Pilih Folder'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Files Inside Selected Folder */}
          {currentNode.id !== 'root' && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
                Berkas di Dalam Folder ({folderItems.length})
              </p>
              {loadingItems ? (
                <p className="py-2 text-center text-xs text-[#6B675F] dark:text-[#A09C92]">Memuat berkas...</p>
              ) : folderItems.length === 0 ? (
                <p className="rounded border border-dashed border-[#E7E5E0] dark:border-[#2C2B27] py-2.5 text-center text-[11px] text-[#6B675F] dark:text-[#A09C92]">
                  Folder ini masih kosong. Klik &ldquo;Simpan Berkas ke Folder Ini&rdquo; untuk
                  mengunggah.
                </p>
              ) : (
                <div className="max-h-40 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] overflow-y-auto rounded-md border border-[#E7E5E0] dark:border-[#2C2B27]">
                  {folderItems.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{file.name}</p>
                          <p className="text-[10px] text-[#6B675F] dark:text-[#A09C92]">
                            {formatDriveMimeLabel(file.mimeType)}
                          </p>
                        </div>
                      </div>
                      {isSafeDriveUrl(file.webViewLink) && (
                        <a
                          href={getSafeExternalUrl(file.webViewLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Buka
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Activity Saved Drive File References (Persisted in Portal) */}
      {savedFiles.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#6B675F] dark:text-[#A09C92]">
            Riwayat Berkas Tersimpan untuk Kegiatan Ini ({savedFiles.length})
          </p>
          <div className="divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18]">
            {savedFiles.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{f.name}</p>
                  <p className="text-[10px] text-[#6B675F] dark:text-[#A09C92]">
                    {formatDriveMimeLabel(f.mimeType)}
                    {f.uploadedBy ? ` · ${f.uploadedBy}` : ''}
                  </p>
                </div>
                {isSafeDriveUrl(f.webViewLink) && (
                  <div className="flex items-center gap-2 shrink-0">
                    <ExternalLinkSecurityIndicator url={f.webViewLink} compact />
                    <a
                      href={getSafeExternalUrl(f.webViewLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      Buka di Drive
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
