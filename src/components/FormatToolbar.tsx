import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { validateAndReadCsvFile } from '../utils/security';
import { ConfirmDialog } from './ConfirmDialog';

export interface FormatImportResult {
  imported: number;
  skipped?: number;
  message?: string;
}

interface FormatToolbarProps {
  onDownloadFormat: () => void;
  onImportFile: (file: File) => Promise<FormatImportResult>;
  disabled?: boolean;
  formatLabel?: string;
  importLabel?: string;
}

export function FormatToolbar({
  onDownloadFormat,
  onImportFile,
  disabled = false,
  formatLabel = 'Unduh Format',
  importLabel = 'Impor Format',
}: FormatToolbarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    file: File;
    rowCount: number;
    colCount: number;
  } | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 6500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  if (disabled) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeedback(null);
    try {
      const check = await validateAndReadCsvFile(file);
      setPendingImport({
        file,
        rowCount: check.dataRowCount,
        colCount: check.colCount,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Berkas CSV tidak lolos pemeriksaan struktur.',
        tone: 'err',
      });
    }
  }

  async function handleConfirmImport() {
    if (!pendingImport) return;
    setImporting(true);
    setFeedback(null);
    try {
      const res = await onImportFile(pendingImport.file);
      if (res.imported === 0) {
        setFeedback({
          text: res.message || 'Tidak ada baris valid yang dapat diimpor dari berkas format.',
          tone: 'err',
        });
      } else {
        const skippedNote =
          res.skipped && res.skipped > 0 ? ` (${res.skipped} baris dilewati)` : '';
        setFeedback({
          text: res.message || `${res.imported} data berhasil diimpor${skippedNote}.`,
          tone: 'ok',
        });
      }
      setPendingImport(null);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal memproses berkas CSV format.',
        tone: 'err',
      });
      setPendingImport(null);
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2 print:hidden">
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={onDownloadFormat}
        className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#171714] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] whitespace-nowrap shrink-0"
        title="Unduh template format CSV untuk pengisian massal"
      >
        <FileSpreadsheet className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
        {formatLabel}
      </button>

      <button
        type="button"
        disabled={importing}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-2 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-45 whitespace-nowrap shrink-0"
        title="Unggah berkas format CSV yang sudah diisi"
      >
        {importing ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4A4740] dark:text-[#D5D2CA]" />
        ) : (
          <Upload className="h-3.5 w-3.5 text-[#4A4740] dark:text-[#D5D2CA]" />
        )}
        {importing ? 'Mengimpor...' : importLabel}
      </button>

      {feedback && (
        <span
          role="status"
          className={`text-xs font-medium ${
            feedback.tone === 'ok'
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-rose-700 dark:text-rose-400'
          }`}
        >
          {feedback.text}
        </span>
      )}

      <ConfirmDialog
        open={Boolean(pendingImport)}
        tone="warning"
        title="Konfirmasi Impor Massal CSV"
        description={
          pendingImport
            ? `Berkas "${pendingImport.file.name}" siap diimpor ke modul aktif. Pastikan struktur kolom sudah sesuai template resmi.`
            : ''
        }
        details={
          pendingImport
            ? [
                `Jumlah baris data terdeteksi: ${pendingImport.rowCount} baris (${pendingImport.colCount} kolom)`,
                'Sel yang diawali rumus spreadsheet berbahaya otomatis dibersihkan sebelum disimpan.',
                'Data yang sudah tersimpan dapat ditinjau atau dihapus satu per satu setelah impor.',
              ]
            : undefined
        }
        confirmLabel="Ya, Impor Data Sekarang"
        cancelLabel="Batal"
        busy={importing}
        onConfirm={handleConfirmImport}
        onCancel={() => setPendingImport(null)}
      />
    </div>
  );
}
