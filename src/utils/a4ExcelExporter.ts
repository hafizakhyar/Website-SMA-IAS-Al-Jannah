import { portalFetch } from './authClient';
import type { ExtractedPortalDocument } from './a4DomExtractor';

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'tabel-portal'
  );
}

export async function downloadExcelA4Workbook(
  docData: ExtractedPortalDocument,
  orientation: 'portrait' | 'landscape'
): Promise<void> {
  if (docData.tables.length === 0) {
    throw new Error('Menu atau tampilan aktif saat ini tidak memuat tabel untuk diekspor ke Excel.');
  }

  const res = await portalFetch('/api/export/excel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pageTitle: docData.pageTitle,
      schoolName: docData.schoolName,
      academicYear: docData.academicYear,
      semester: docData.semester,
      periodStatus: docData.periodStatus,
      roleLabel: docData.roleLabel,
      printedBy: docData.printedBy,
      exportedAtLabel: docData.exportedAtLabel,
      orientation,
      activeFilters: docData.activeFilters,
      tables: docData.tables,
    }),
  });

  if (!res.ok) {
    let message = 'Gagal membuat berkas Excel A4.';
    try {
      const errData = (await res.json()) as { message?: string };
      if (errData.message) message = errData.message;
    } catch {
      // Fallback
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${slugifyFilename(docData.pageTitle)}-A4-${orientation}-${dateStamp}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
