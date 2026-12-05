import type { PortalState } from '../types/portal';

export const CONFIDENTIAL_PRINT_NOTICE =
  'DOKUMEN RAHASIA INTERNAL SEKOLAH — Hanya untuk penggunaan resmi guru, BK, dan pengelola yang berwenang. Dilarang menyebarluaskan tanpa izin.';

export function formatExportTimestampLabel(date = new Date()): string {
  try {
    return date.toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'medium',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB';
  } catch {
    return date.toISOString();
  }
}

/**
 * Neutralizes spreadsheet formula triggers (=, +, -, @, tab, CR) and quotes CSV cells safely.
 */
export function sanitizeCsvCell(val: unknown): string {
  let raw = String(val ?? '')
    .replace(/\r\n/g, ' ')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

  const trimmedStart = raw.replace(/^[\t ]+/, '');
  if (
    trimmedStart.startsWith('=') ||
    trimmedStart.startsWith('+') ||
    trimmedStart.startsWith('-') ||
    trimmedStart.startsWith('@') ||
    raw.startsWith('\t')
  ) {
    raw = `'${raw}`;
  }

  const escaped = raw.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function getConfidentialCsvBanner(meta?: {
  moduleName?: string;
  periodLabel?: string;
  extraNote?: string;
}): string[] {
  const exportedAt = formatExportTimestampLabel();
  const lines = [
    `# ${CONFIDENTIAL_PRINT_NOTICE}`,
    `# Diekspor pada: ${exportedAt}`,
  ];
  if (meta?.moduleName) {
    lines.push(`# Modul: ${meta.moduleName}`);
  }
  if (meta?.periodLabel) {
    lines.push(`# Periode: ${meta.periodLabel}`);
  }
  if (meta?.extraNote) {
    lines.push(`# Catatan: ${meta.extraNote}`);
  }
  return lines;
}

export function buildConfidentialCsv(
  headers: string[],
  rows: unknown[][],
  meta?: {
    moduleName?: string;
    periodLabel?: string;
    extraNote?: string;
  }
): string {
  const banner = getConfidentialCsvBanner(meta);
  const headerLine = headers.map(sanitizeCsvCell).join(',');
  const rowLines = rows.map((row) => row.map(sanitizeCsvCell).join(','));
  return '\uFEFF' + [...banner, headerLine, ...rowLines].join('\n');
}

export function sanitizeImportedCell(raw: string, maxLen = 400): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);

  // Strip formula injection prefixes like =CMD(...), +CMD(...), @SUM(...) while preserving phone numbers (+62...) and negative numbers
  const strippedLeadingPrefix = cleaned.startsWith("'") ? cleaned.slice(1) : cleaned;
  if (/^[=@]/.test(strippedLeadingPrefix) || /^\+(?![0-9\s()-]+$)/.test(strippedLeadingPrefix)) {
    return strippedLeadingPrefix.replace(/^[=+@]+/, '').trim();
  }
  return cleaned;
}

const ALLOWED_CSV_MIME_PREFIXES = [
  'text/csv',
  'text/plain',
  'application/csv',
  'application/vnd.ms-excel',
  'text/comma-separated-values',
];

export async function validateAndReadCsvFile(
  file: File,
  options?: { maxBytes?: number; maxRows?: number; maxCols?: number }
): Promise<{ text: string; dataRowCount: number; colCount: number }> {
  const maxBytes = options?.maxBytes ?? 2 * 1024 * 1024; // 2 MB
  const maxRows = options?.maxRows ?? 500;
  const maxCols = options?.maxCols ?? 35;

  const lowerName = (file.name || '').toLowerCase();
  if (!lowerName.endsWith('.csv')) {
    throw new Error('Hanya berkas berformat .csv yang diperbolehkan untuk impor massal.');
  }

  if (file.type && !ALLOWED_CSV_MIME_PREFIXES.some((prefix) => file.type.toLowerCase().startsWith(prefix))) {
    throw new Error(`Tipe berkas tidak didukung (${file.type}). Gunakan berkas CSV teks standar.`);
  }

  if (file.size === 0) {
    throw new Error('Berkas CSV kosong dan tidak berisi data.');
  }

  if (file.size > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(1);
    throw new Error(`Ukuran berkas CSV melebihi batas maksimal ${mb} MB.`);
  }

  const rawText = await file.text();
  if (/[\u0000-\u0008\u000E-\u001A]/.test(rawText.slice(0, 4096))) {
    throw new Error('Berkas berisi karakter biner yang tidak valid. Pastikan file merupakan CSV teks UTF-8.');
  }

  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length < 2) {
    throw new Error('Berkas CSV harus memuat minimal 1 baris header dan 1 baris data.');
  }

  const dataRowCount = lines.length - 1;
  if (dataRowCount > maxRows) {
    throw new Error(
      `Jumlah baris melebihi batas keamanan sekali impor (${dataRowCount} > ${maxRows} baris). Pecah berkas menjadi beberapa bagian.`
    );
  }

  const firstHeaderCells = lines[0].split(/[;,]/);
  if (firstHeaderCells.length > maxCols) {
    throw new Error(`Jumlah kolom CSV melebihi batas (${firstHeaderCells.length} > ${maxCols}).`);
  }

  return {
    text: rawText,
    dataRowCount,
    colCount: firstHeaderCells.length,
  };
}

const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  's.id',
  'cutt.ly',
  't.co',
  'rb.gy',
  'shorturl.at',
  'is.gd',
  'ow.ly',
]);

const GOOGLE_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'sheets.google.com',
  'slides.google.com',
  'forms.google.com',
  'sites.google.com',
]);

export function getSafeExternalUrl(raw?: string, allowRelativeApi = false): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (allowRelativeApi && trimmed.startsWith('/api/')) {
    return trimmed;
  }

  let candidate = trimmed;
  if (/^(drive|docs|sheets|slides)\.google\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export interface ExternalLinkAnalysis {
  valid: boolean;
  safeUrl: string;
  level: 'empty' | 'unsafe' | 'caution' | 'verified';
  isGoogleDrive: boolean;
  badgeText: string;
  warningText: string;
}

export function analyzeExternalLink(raw?: string): ExternalLinkAnalysis {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      safeUrl: '',
      level: 'empty',
      isGoogleDrive: false,
      badgeText: 'Belum Ada Tautan',
      warningText: 'Tautan belum diisi.',
    };
  }

  let candidate = trimmed;
  if (/^(drive|docs|sheets|slides)\.google\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      safeUrl: '',
      level: 'unsafe',
      isGoogleDrive: false,
      badgeText: 'Tautan Tidak Valid',
      warningText: 'Format tautan tidak valid atau bukan alamat web yang aman.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      safeUrl: '',
      level: 'unsafe',
      isGoogleDrive: false,
      badgeText: 'Protokol Ditolak',
      warningText: 'Tautan ditolak karena tidak menggunakan alamat web http/https.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isGoogleDrive = GOOGLE_DRIVE_HOSTS.has(host);

  if (parsed.protocol !== 'https:') {
    return {
      valid: true,
      safeUrl: parsed.toString(),
      level: 'unsafe',
      isGoogleDrive,
      badgeText: 'Belum HTTPS',
      warningText: 'Tautan belum menggunakan HTTPS terenkripsi. Harap periksa sebelum membuka.',
    };
  }

  if (isGoogleDrive) {
    const usp = (parsed.searchParams.get('usp') || '').toLowerCase();
    const fullLower = parsed.toString().toLowerCase();
    if (
      usp === 'sharing' ||
      usp === 'drive_link' ||
      usp === 'share_link' ||
      fullLower.includes('anyone')
    ) {
      return {
        valid: true,
        safeUrl: parsed.toString(),
        level: 'caution',
        isGoogleDrive: true,
        badgeText: 'Tautan Drive Terbuka / Sharing',
        warningText:
          'Tautan memakai parameter berbagi umum (usp=sharing). Pastikan izin Google Drive hanya dibuka untuk guru/akun sekolah yang berwenang agar dokumen siswa tidak terbuka ke publik luas.',
      };
    }
    return {
      valid: true,
      safeUrl: parsed.toString(),
      level: 'verified',
      isGoogleDrive: true,
      badgeText: 'Google Drive HTTPS',
      warningText: '',
    };
  }

  if (SHORTENER_HOSTS.has(host)) {
    return {
      valid: true,
      safeUrl: parsed.toString(),
      level: 'caution',
      isGoogleDrive: false,
      badgeText: 'Pemendek Tautan Eksternal',
      warningText:
        'Tautan memakai pemendek URL sehingga alamat tujuan asli tidak terlihat langsung. Pastikan berasal dari sumber terpercaya.',
    };
  }

  const isOfficialSchoolOrGov =
    host.endsWith('.go.id') ||
    host.endsWith('.ac.id') ||
    host.endsWith('.sch.id') ||
    host.endsWith('google.com');

  if (isOfficialSchoolOrGov) {
    return {
      valid: true,
      safeUrl: parsed.toString(),
      level: 'verified',
      isGoogleDrive: false,
      badgeText: 'Domain Resmi HTTPS',
      warningText: '',
    };
  }

  return {
    valid: true,
    safeUrl: parsed.toString(),
    level: 'caution',
    isGoogleDrive: false,
    badgeText: 'Tautan Eksternal Belum Terverifikasi',
    warningText:
      'Tautan mengarah ke domain eksternal di luar sistem sekolah/Google Drive. Pastikan keamanan tautan sebelum membuka.',
  };
}

export function maskPhoneNumber(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '-';
  if (clean.length <= 6) return '••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

export function detectDataModeStatus(portal: PortalState): {
  mode: 'simulasi' | 'sekolah';
  label: string;
  description: string;
  isSample: boolean;
} {
  if (portal.settings.dataMode === 'sekolah') {
    return {
      mode: 'sekolah',
      label: 'Data Sekolah Asli',
      description:
        portal.settings.dataModeNote ||
        'Portal ditandai aktif menggunakan data operasional resmi sekolah.',
      isSample: false,
    };
  }

  return {
    mode: 'simulasi',
    label: 'Data Contoh / Simulasi',
    description:
      portal.settings.dataModeNote ||
      'Portal masih memuat data contoh awal untuk simulasi. Admin dapat menandai atau mencadangkan data melalui menu Kelola Modul & TA.',
    isSample: true,
  };
}
