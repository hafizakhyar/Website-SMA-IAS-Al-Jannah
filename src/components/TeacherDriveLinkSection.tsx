import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  HardDrive,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { getAccessToken, googleSignIn, initAuth, logout } from '../lib/firebase';
import {
  formatDriveMimeLabel,
  listDriveFiles,
  listDriveFolders,
  uploadFileToDrive,
} from '../lib/googleDrive';
import type { DriveFileItem } from '../types/portal';
import { getSafeExternalUrl } from '../utils/security';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ExternalLinkSecurityIndicator } from './SecurityIndicators';

const ALLOWED_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'sheets.google.com',
  'slides.google.com',
  'forms.google.com',
  'sites.google.com',
]);

export function isSafeGoogleDriveUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && ALLOWED_DRIVE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function validateGoogleDriveUrlInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !ALLOWED_DRIVE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return 'Tautan Google Drive harus diawali https:// dengan domain drive.google.com atau docs.google.com.';
    }
    return null;
  } catch {
    return 'Format tautan Google Drive tidak valid. Contoh: https://drive.google.com/...';
  }
}

export interface TeacherDriveLinkPayload {
  driveLink: string;
  driveLabel: string;
  driveFileId: string;
  driveFileName: string;
}

interface TeacherDriveLinkSectionProps {
  mode: 'pelatihan' | 'rapat' | 'karya';
  itemTitle: string;
  driveLink?: string;
  driveLabel?: string;
  driveFileName?: string;
  canManage: boolean;
  headingOverride?: string;
  helperOverride?: string;
  placeholderOverride?: string;
  onSaveDriveLink: (patch: TeacherDriveLinkPayload) => Promise<void>;
}

export function TeacherDriveLinkSection({
  mode,
  itemTitle,
  driveLink = '',
  driveLabel = '',
  driveFileName = '',
  canManage,
  headingOverride,
  helperOverride,
  placeholderOverride,
  onSaveDriveLink,
}: TeacherDriveLinkSectionProps) {
  const [urlInput, setUrlInput] = useState(driveLink);
  const [labelInput, setLabelInput] = useState(driveLabel);
  const [savingUrl, setSavingUrl] = useState(false);
  const [editingManual, setEditingManual] = useState(!driveLink);
  const [showPicker, setShowPicker] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setUrlInput(driveLink);
    setLabelInput(driveLabel);
    setEditingManual(!driveLink);
    setConfirmUnlink(false);
    setErrorMessage('');
  }, [driveLink, driveLabel, itemTitle]);

  useEffect(() => {
    if (!canManage) return;
    const unsub = initAuth(
      async (user, token) => {
        setFirebaseUser(user);
        const resolved = token || (await getAccessToken());
        setDriveToken(resolved);
      },
      () => {
        setFirebaseUser(null);
        setDriveToken(null);
      }
    );
    return () => unsub();
  }, [canManage]);

  if (!canManage) return null;

  const safeDriveHref = getSafeExternalUrl(driveLink);
  const hasValidLink = isSafeGoogleDriveUrl(driveLink) && Boolean(safeDriveHref);
  const sectionHeading =
    headingOverride ||
    (mode === 'pelatihan'
      ? 'Link Google Drive Materi & Sertifikat (Khusus Guru & Admin)'
      : mode === 'rapat'
      ? 'Link Google Drive Materi & Hasil Rapat (Khusus Guru & Admin)'
      : 'Link Google Drive Karya & Berkas Siswa (Guru & Admin)');
  const sectionHelper =
    helperOverride ||
    (mode === 'pelatihan'
      ? 'Tautkan folder/file Google Drive agar guru dan admin dapat melihat materi, modul, dan sertifikat pelatihan.'
      : mode === 'rapat'
      ? 'Tautkan folder/file Google Drive agar guru dan admin dapat melihat bahan paparan, daftar hadir, dan hasil rapat.'
      : 'Tautkan folder/file Google Drive berisi video demo, laporan, atau berkas karya lengkap siswa agar dapat diakses dari galeri.');
  const defaultLabelPlaceholder =
    placeholderOverride ||
    (mode === 'pelatihan'
      ? 'Contoh: Materi Slide, Modul & Sertifikat Pelatihan'
      : mode === 'rapat'
      ? 'Contoh: Bahan Rapat, Daftar Hadir & Notulensi'
      : 'Contoh: Folder Dokumentasi & Laporan Karya Siswa');

  async function handleSaveManualUrl(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const trimmed = urlInput.trim();
    const validationError = validateGoogleDriveUrlInput(trimmed);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSavingUrl(true);
    try {
      await onSaveDriveLink({
        driveLink: trimmed,
        driveLabel: labelInput.trim(),
        driveFileId: trimmed === driveLink ? '' : '',
        driveFileName: trimmed ? driveFileName : '',
      });
      setEditingManual(!trimmed);
      setStatusMessage(
        trimmed
          ? mode === 'karya'
            ? 'Link Google Drive karya siswa berhasil disimpan.'
            : 'Link Google Drive berhasil disimpan untuk guru & admin.'
          : 'Tautan Google Drive dikosongkan.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan tautan Google Drive.'
      );
    } finally {
      setSavingUrl(false);
    }
  }

  async function handleClearLink() {
    setSavingUrl(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await onSaveDriveLink({
        driveLink: '',
        driveLabel: '',
        driveFileId: '',
        driveFileName: '',
      });
      setUrlInput('');
      setLabelInput('');
      setConfirmUnlink(false);
      setEditingManual(true);
      setStatusMessage('Tautan Google Drive berhasil dilepas.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal melepas tautan Google Drive.');
    } finally {
      setSavingUrl(false);
    }
  }

  async function loadDriveItems(token: string, query = '') {
    setLoadingDrive(true);
    setErrorMessage('');
    try {
      const [files, folders] = await Promise.all([
        listDriveFiles(token, query, 'semua'),
        listDriveFolders(token, 'root', query),
      ]);
      const combined = [...folders.slice(0, 8), ...files.filter((f) => f.mimeType !== 'application/vnd.google-apps.folder')];
      setDriveFiles(combined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar berkas Google Drive.';
      setErrorMessage(msg);
      if (msg.includes('(401)')) {
        setDriveToken(null);
      }
    } finally {
      setLoadingDrive(false);
    }
  }

  async function handleConnectDrive() {
    setSigningIn(true);
    setErrorMessage('');
    try {
      const res = await googleSignIn();
      if (res) {
        setFirebaseUser(res.user);
        setDriveToken(res.accessToken);
        await loadDriveItems(res.accessToken, driveSearch);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungkan akun Google Drive.'
      );
    } finally {
      setSigningIn(false);
    }
  }

  async function handleDisconnectDrive() {
    await logout();
    setFirebaseUser(null);
    setDriveToken(null);
    setDriveFiles([]);
  }

  async function handlePickDriveItem(file: DriveFileItem) {
    const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
    const resolvedUrl =
      file.webViewLink ||
      (isFolder
        ? `https://drive.google.com/drive/folders/${encodeURIComponent(file.id)}`
        : `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/view`);

    setSavingUrl(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await onSaveDriveLink({
        driveLink: resolvedUrl,
        driveLabel: labelInput.trim() || file.name,
        driveFileId: file.id,
        driveFileName: file.name,
      });
      setUrlInput(resolvedUrl);
      setLabelInput(labelInput.trim() || file.name);
      setEditingManual(false);
      setShowPicker(false);
      setStatusMessage(`Berkas "${file.name}" dari Google Drive berhasil ditautkan.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menautkan berkas Drive.');
    } finally {
      setSavingUrl(false);
    }
  }

  async function handleConfirmUpload() {
    if (!driveToken || !pendingUploadFile) return;
    setUploading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const uploaded = await uploadFileToDrive(driveToken, {
        name: pendingUploadFile.name,
        mimeType: pendingUploadFile.type || 'application/octet-stream',
        content: pendingUploadFile,
        description: `${
          mode === 'pelatihan'
            ? 'Materi Pelatihan Guru'
            : mode === 'rapat'
            ? 'Materi & Hasil Rapat Guru'
            : 'Karya Siswa Galeri Pembelajaran'
        }: ${itemTitle}`,
      });
      const resolvedUrl =
        uploaded.webViewLink ||
        `https://drive.google.com/file/d/${encodeURIComponent(uploaded.id)}/view`;

      await onSaveDriveLink({
        driveLink: resolvedUrl,
        driveLabel: labelInput.trim() || uploaded.name,
        driveFileId: uploaded.id,
        driveFileName: uploaded.name,
      });
      setUrlInput(resolvedUrl);
      setLabelInput(labelInput.trim() || uploaded.name);
      setPendingUploadFile(null);
      setEditingManual(false);
      setShowPicker(false);
      setStatusMessage(`"${uploaded.name}" diunggah ke Google Drive dan ditautkan.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengunggah ke Google Drive.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="rounded-xl border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
        <div className="flex items-start gap-2">
          <div className="mt-0.5 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-1.5 text-[#1C1B18] dark:text-[#F3F2EE]">
            <HardDrive className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">{sectionHeading}</h3>
            <p className="mt-0.5 text-[11px] text-[#6B675F] dark:text-[#A09C92]">{sectionHelper}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !showPicker;
            setShowPicker(next);
            if (next && driveToken && driveFiles.length === 0) {
              void loadDriveItems(driveToken, driveSearch);
            }
          }}
          className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
        >
          <HardDrive className="h-3 w-3" />
          {showPicker ? 'Tutup Browser Drive' : 'Pilih / Unggah Drive'}
        </button>
      </div>

      {/* Linked Google Drive Summary */}
      {hasValidLink && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 px-3 py-2.5 text-xs">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-teal-950 dark:text-teal-200">
              {driveLabel ||
                driveFileName ||
                (mode === 'pelatihan'
                  ? 'Materi & Sertifikat Google Drive'
                  : mode === 'rapat'
                  ? 'Materi & Hasil Rapat Drive'
                  : 'Berkas Karya Siswa di Google Drive')}
            </p>
            <p className="truncate font-mono text-[11px] text-teal-800 dark:text-teal-300">{driveLink}</p>
            <div className="mt-1">
              <ExternalLinkSecurityIndicator url={driveLink} />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={safeDriveHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-[11px] font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] whitespace-nowrap shrink-0"
            >
              Lihat di Drive
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={() => setEditingManual((v) => !v)}
              className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
            >
              Ubah
            </button>
            <button
              type="button"
              onClick={() => setConfirmUnlink(true)}
              className="rounded p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/65"
              title="Lepas tautan Drive"
              aria-label="Lepas tautan Drive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {confirmUnlink && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/45 p-3 text-xs text-amber-950 dark:text-amber-200 space-y-2">
          <p className="font-medium">
            Lepaskan link Google Drive dari item ini? Berkas di Google Drive Anda tidak akan terhapus.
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
              disabled={savingUrl}
              onClick={() => void handleClearLink()}
              className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-800 disabled:opacity-50"
            >
              Ya, Lepas Link
            </button>
          </div>
        </div>
      )}

      {/* Manual Link Input Form */}
      {editingManual && (
        <form onSubmit={handleSaveManualUrl} className="space-y-2.5">
          <div className="grid gap-2 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                Tautan Google Drive / Docs
              </label>
              <div className="relative mt-1">
                <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/... atau .../file/d/..."
                  className="w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] py-1.5 pl-8 pr-2.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
                />
              </div>
            </div>
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                Keterangan Tautan (opsional)
              </label>
              <input
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder={defaultLabelPlaceholder}
                className="mt-1 w-full rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1.5 text-xs text-[#1C1B18] dark:text-[#F3F2EE] focus:border-[#1C1B18] dark:focus:border-[#E8E6DF] focus:outline-none"
              />
            </div>
          </div>
          {urlInput.trim() && (
            <div>
              <ExternalLinkSecurityIndicator url={urlInput} />
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            {hasValidLink && (
              <button
                type="button"
                onClick={() => {
                  setUrlInput(driveLink);
                  setLabelInput(driveLabel);
                  setEditingManual(false);
                  setErrorMessage('');
                }}
                className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-[11px] font-medium text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26]"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={savingUrl}
              className="rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-[11px] font-medium text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {savingUrl ? 'Menyimpan...' : 'Simpan Link Google Drive'}
            </button>
          </div>
        </form>
      )}

      {/* Optional Google Drive Picker / Uploader */}
      {showPicker && (
        <div className="rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3 space-y-3">
          {!driveToken ? (
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div className="text-xs text-[#4A4740] dark:text-[#D5D2CA]">
                Hubungkan akun Google Anda untuk memilih berkas/folder atau mengunggah file langsung
                ke Google Drive.
              </div>
              <GoogleSignInButton onClick={handleConnectDrive} disabled={signingIn} />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                  Terhubung: {firebaseUser?.email || 'Akun Google'}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setPendingUploadFile(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3 w-3" />
                    Unggah ke Drive
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnectDrive}
                    className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2 py-1 text-[11px] text-[#6B675F] dark:text-[#A09C92] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                  >
                    <LogOut className="h-3 w-3" />
                    Keluar
                  </button>
                </div>
              </div>

              {pendingUploadFile && (
                <div className="rounded-md border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/45 p-2.5 text-xs space-y-2">
                  <p className="font-medium text-teal-950 dark:text-teal-200">
                    Unggah &ldquo;{pendingUploadFile.name}&rdquo; ke Google Drive dan tautkan ke{' '}
                    {mode === 'pelatihan' ? 'pelatihan' : mode === 'rapat' ? 'rapat' : 'karya siswa'} ini?
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingUploadFile(null)}
                      className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => void handleConfirmUpload()}
                      className="rounded bg-[#1C1B18] dark:bg-[#F3F2EE] px-2.5 py-1 text-[11px] font-medium text-white dark:text-[#181715] disabled:opacity-50"
                    >
                      {uploading ? 'Mengunggah...' : 'Unggah & Tautkan'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B675F] dark:text-[#A09C92]" />
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void loadDriveItems(driveToken, driveSearch);
                      }
                    }}
                    placeholder="Cari folder atau dokumen materi di Google Drive..."
                    className="w-full rounded border border-[#D6D3CB] dark:border-[#3A3833] py-1.5 pl-8 pr-2.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadDriveItems(driveToken, driveSearch)}
                  disabled={loadingDrive}
                  className="inline-flex items-center gap-1 rounded border border-[#D6D3CB] dark:border-[#3A3833] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
                >
                  {loadingDrive ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  Muat
                </button>
              </div>

              {driveFiles.length > 0 && (
                <div className="max-h-44 divide-y divide-[#E7E5E0] dark:divide-[#2C2B27] overflow-y-auto rounded border border-[#E7E5E0] dark:border-[#2C2B27]">
                  {driveFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs hover:bg-[#FAF9F7] dark:hover:bg-[#22211E]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#6B675F] dark:text-[#A09C92]" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">{file.name}</p>
                          <p className="text-[10px] text-[#6B675F] dark:text-[#A09C92]">
                            {file.mimeType === 'application/vnd.google-apps.folder'
                              ? 'Folder Google Drive'
                              : formatDriveMimeLabel(file.mimeType)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={savingUrl}
                        onClick={() => void handlePickDriveItem(file)}
                        className="rounded border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#1C1B18] dark:hover:bg-[#F3F2EE] hover:text-white dark:hover:text-[#181715] whitespace-nowrap shrink-0"
                      >
                        Tautkan
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {errorMessage && (
        <p className="rounded-md border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs text-rose-800 dark:text-rose-300">
          {errorMessage}
        </p>
      )}
      {statusMessage && (
        <p className="flex items-center gap-1.5 rounded-md border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{statusMessage}</span>
        </p>
      )}
    </div>
  );
}
