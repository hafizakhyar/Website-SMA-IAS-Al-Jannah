import type { DriveFileItem } from '../types/portal';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export async function listDriveFiles(
  accessToken: string,
  searchQuery = '',
  mimeFilter: 'semua' | 'docs' | 'pdf' | 'image' = 'semua'
): Promise<DriveFileItem[]> {
  const conditions: string[] = ['trashed = false'];

  if (searchQuery.trim()) {
    const escaped = searchQuery.trim().replace(/'/g, "\\'");
    conditions.push(`name contains '${escaped}'`);
  }

  if (mimeFilter === 'docs') {
    conditions.push(
      "(mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' or mimeType = 'application/msword')"
    );
  } else if (mimeFilter === 'pdf') {
    conditions.push("mimeType = 'application/pdf'");
  } else if (mimeFilter === 'image') {
    conditions.push("mimeType contains 'image/'");
  }

  const params = new URLSearchParams({
    q: conditions.join(' and '),
    pageSize: '24',
    orderBy: 'modifiedTime desc',
    fields:
      'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,owners(displayName))',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive API (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files || [];
}

export async function listDriveFolders(
  accessToken: string,
  parentFolderId = 'root',
  searchQuery = ''
): Promise<DriveFileItem[]> {
  const conditions: string[] = [
    "mimeType = 'application/vnd.google-apps.folder'",
    'trashed = false',
  ];

  if (searchQuery.trim()) {
    const escaped = searchQuery.trim().replace(/'/g, "\\'");
    conditions.push(`name contains '${escaped}'`);
  } else if (parentFolderId) {
    const safeParent = parentFolderId.replace(/'/g, "\\'");
    conditions.push(`'${safeParent}' in parents`);
  }

  const params = new URLSearchParams({
    q: conditions.join(' and '),
    pageSize: '40',
    orderBy: 'name',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,owners(displayName))',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive Folder API (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files || [];
}

export async function listDriveFolderItems(
  accessToken: string,
  folderId: string
): Promise<DriveFileItem[]> {
  const safeId = folderId.replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `'${safeId}' in parents and trashed = false`,
    pageSize: '50',
    orderBy: 'folder,modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,owners(displayName))',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal memuat isi folder Drive (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files || [];
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentFolderId?: string
): Promise<DriveFileItem> {
  const body: { name: string; mimeType: string; parents?: string[] } = {
    name: name.trim(),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentFolderId && parentFolderId !== 'root') {
    body.parents = [parentFolderId];
  }

  const res = await fetch(
    `${DRIVE_API_BASE}/files?fields=id,name,mimeType,modifiedTime,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal membuat folder Drive (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as DriveFileItem;
}

export interface DrivePreviewResult {
  kind: 'text' | 'pdf' | 'image' | 'embed-only';
  textContent?: string;
  objectUrl?: string;
  embedUrl: string;
}

export function getDriveEmbedUrl(fileId: string, mimeType: string): string {
  const safeId = encodeURIComponent(fileId);
  if (mimeType === 'application/vnd.google-apps.document') {
    return `https://docs.google.com/document/d/${safeId}/preview`;
  }
  if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    return `https://docs.google.com/spreadsheets/d/${safeId}/preview`;
  }
  if (mimeType === 'application/vnd.google-apps.presentation') {
    return `https://docs.google.com/presentation/d/${safeId}/preview`;
  }
  return `https://drive.google.com/file/d/${safeId}/preview`;
}

export async function fetchDriveFilePreview(
  accessToken: string,
  file: DriveFileItem
): Promise<DrivePreviewResult> {
  const embedUrl = getDriveEmbedUrl(file.id, file.mimeType);
  const safeId = encodeURIComponent(file.id);

  // Google Workspace native Docs/Slides/Sheets -> export readable plain text or CSV
  if (
    file.mimeType === 'application/vnd.google-apps.document' ||
    file.mimeType === 'application/vnd.google-apps.presentation'
  ) {
    const res = await fetch(
      `${DRIVE_API_BASE}/files/${safeId}/export?mimeType=text/plain`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (res.ok) {
      return {
        kind: 'text',
        textContent: await res.text(),
        embedUrl,
      };
    }
    return { kind: 'embed-only', embedUrl };
  }

  if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
    const res = await fetch(
      `${DRIVE_API_BASE}/files/${safeId}/export?mimeType=text/csv`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (res.ok) {
      return {
        kind: 'text',
        textContent: await res.text(),
        embedUrl,
      };
    }
    return { kind: 'embed-only', embedUrl };
  }

  // Standard binary/text files
  if (
    file.mimeType === 'application/pdf' ||
    file.mimeType.startsWith('image/') ||
    file.mimeType.startsWith('text/')
  ) {
    const res = await fetch(`${DRIVE_API_BASE}/files/${safeId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) {
      if (file.mimeType.startsWith('text/')) {
        return {
          kind: 'text',
          textContent: await res.text(),
          embedUrl,
        };
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      return {
        kind: file.mimeType === 'application/pdf' ? 'pdf' : 'image',
        objectUrl,
        embedUrl,
      };
    }
  }

  return { kind: 'embed-only', embedUrl };
}

export async function uploadFileToDrive(
  accessToken: string,
  input: {
    name: string;
    mimeType: string;
    content: Blob | string;
    description?: string;
    parentFolderId?: string;
  }
): Promise<DriveFileItem> {
  const metadata: { name: string; description: string; parents?: string[] } = {
    name: input.name,
    description:
      input.description || 'Diunggah dari Portal Kegiatan SMA ISLAM ALAM DAN SAINS AL-JANNAH',
  };
  if (input.parentFolderId && input.parentFolderId !== 'root') {
    metadata.parents = [input.parentFolderId];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  const fileBlob =
    typeof input.content === 'string'
      ? new Blob([input.content], { type: input.mimeType || 'text/plain' })
      : input.content;
  form.append('file', fileBlob);

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengunggah ke Google Drive (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as DriveFileItem;
}

export function formatDriveMimeLabel(mimeType: string): string {
  switch (mimeType) {
    case 'application/vnd.google-apps.document':
      return 'Google Docs';
    case 'application/vnd.google-apps.spreadsheet':
      return 'Google Sheets';
    case 'application/vnd.google-apps.presentation':
      return 'Google Slides';
    case 'application/pdf':
      return 'PDF';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/msword':
      return 'Microsoft Word';
    default:
      if (mimeType.startsWith('image/')) return 'Gambar';
      if (mimeType.startsWith('text/')) return 'Dokumen Teks';
      return 'Berkas Drive';
  }
}
