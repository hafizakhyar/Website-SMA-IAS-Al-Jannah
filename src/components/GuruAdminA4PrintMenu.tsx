import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
} from 'lucide-react';
import {
  extractPortalDocumentFromMain,
  inspectMainPrintCapabilities,
  type PrintCapabilities,
} from '../utils/a4DomExtractor';
import { downloadExcelA4Workbook } from '../utils/a4ExcelExporter';
import { downloadStandaloneA4Html } from '../utils/a4HtmlExporter';
import { downloadWordA4Document } from '../utils/a4WordExporter';
import {
  notifyPrintToast,
  openA4PrintPreview,
  triggerSafeA4Print,
} from '../utils/printCoordinator';
import type { AcademicPeriod, PageId, UserRole } from '../types/portal';

interface GuruAdminA4PrintMenuProps {
  activePage: PageId;
  pageLabel: string;
  schoolName: string;
  selectedPeriod: AcademicPeriod;
  role: UserRole;
  activeTeacherName?: string | null;
  mainContainerRef: React.RefObject<HTMLElement | null>;
}

export function GuruAdminA4PrintMenu({
  activePage,
  pageLabel,
  schoolName,
  selectedPeriod,
  role,
  activeTeacherName,
  mainContainerRef,
}: GuruAdminA4PrintMenuProps) {
  const isStaff = role === 'guru' || role === 'admin';
  const [open, setOpen] = useState(false);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [capabilities, setCapabilities] = useState<PrintCapabilities>({
    tableCount: 0,
    maxTableColumns: 0,
    recommendedOrientation: 'portrait',
    hasDedicatedPrintHeader: false,
  });
  const [busyMode, setBusyMode] = useState<'word' | 'excel' | 'html' | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    tone: 'ok' | 'err';
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpen(false);
    setStatusMessage(null);
  }, [activePage]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (!isStaff) return null;

  const roleLabel = role === 'admin' ? 'Admin Sekolah' : 'Guru';
  const printedBy =
    role === 'guru' ? activeTeacherName || 'Akun Guru Aktif' : 'Administrator Portal';

  function handleToggleOpen() {
    if (!open) {
      const caps = inspectMainPrintCapabilities(mainContainerRef.current);
      setCapabilities(caps);
      setOrientation(caps.recommendedOrientation);
      setStatusMessage(null);
    }
    setOpen((prev) => !prev);
  }

  function buildDocSnapshot() {
    return extractPortalDocumentFromMain(mainContainerRef.current, {
      pageId: activePage,
      fallbackTitle: pageLabel,
      schoolName,
      academicYear: selectedPeriod.tahunAjaran,
      semester: selectedPeriod.semester,
      periodStatus: selectedPeriod.status,
      roleLabel,
      printedBy,
    });
  }

  function handleOpenPreview() {
    setOpen(false);
    openA4PrintPreview({ orientation });
  }

  function handleBrowserPrintA4() {
    setOpen(false);
    triggerSafeA4Print({ orientation });
  }

  async function handleExportWord() {
    setBusyMode('word');
    setStatusMessage(null);
    try {
      const snapshot = buildDocSnapshot();
      await downloadWordA4Document(snapshot, orientation);
      const msg = `Dokumen Word A4 (${orientation === 'portrait' ? 'Potret' : 'Lanskap'}) berhasil diunduh.`;
      setStatusMessage({ text: msg, tone: 'ok' });
      notifyPrintToast(msg, 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file Word A4.';
      setStatusMessage({ text: msg, tone: 'err' });
      notifyPrintToast(msg, 'err');
    } finally {
      setBusyMode(null);
    }
  }

  async function handleExportExcel() {
    if (capabilities.tableCount === 0) {
      const msg = 'Menu atau tampilan ini tidak memuat tabel untuk diekspor ke Excel.';
      setStatusMessage({ text: msg, tone: 'err' });
      notifyPrintToast(msg, 'err');
      return;
    }
    setBusyMode('excel');
    setStatusMessage(null);
    try {
      const snapshot = buildDocSnapshot();
      await downloadExcelA4Workbook(snapshot, orientation);
      const msg = `File Excel A4 (${snapshot.tables.length} tabel) berhasil diunduh.`;
      setStatusMessage({ text: msg, tone: 'ok' });
      notifyPrintToast(msg, 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file Excel A4.';
      setStatusMessage({ text: msg, tone: 'err' });
      notifyPrintToast(msg, 'err');
    } finally {
      setBusyMode(null);
    }
  }

  function handleExportHtml() {
    setBusyMode('html');
    setStatusMessage(null);
    try {
      const snapshot = buildDocSnapshot();
      downloadStandaloneA4Html(snapshot, orientation);
      const msg = 'Berkas HTML Siap-Cetak A4 berhasil diunduh.';
      setStatusMessage({ text: msg, tone: 'ok' });
      notifyPrintToast(msg, 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat berkas HTML siap cetak.';
      setStatusMessage({ text: msg, tone: 'err' });
      notifyPrintToast(msg, 'err');
    } finally {
      setBusyMode(null);
    }
  }

  return (
    <div ref={menuRef} className="relative shrink-0 print:hidden">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Pilih cetak A4, pratinjau A4, unduh Word (.docx), atau unduh Excel (.xlsx)"
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          open
            ? 'border-[#1C1B18] dark:border-[#E8E6DF] bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
            : 'border-[#D6D3CB] dark:border-[#3A3833] bg-[#FAF9F7] dark:bg-[#22211E] text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B27]'
        }`}
      >
        <Printer className="h-3.5 w-3.5" />
        <span>Cetak A4</span>
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] p-3.5 shadow-xl"
        >
          <div className="border-b border-[#E7E5E0] dark:border-[#2C2B27] pb-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Cetak &amp; Ekspor Kertas A4
              </p>
              <span className="font-mono text-[10px] font-medium text-[#6B675F] dark:text-[#A09C92]">
                {role === 'admin' ? 'Admin' : 'Guru'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
              {pageLabel} · TA {selectedPeriod.tahunAjaran} ({selectedPeriod.semester})
            </p>
          </div>

          {/* Orientation A4 Toggle */}
          <div className="mt-2.5">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6B675F] dark:text-[#A09C92]">
              Orientasi Halaman A4
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#141412] p-0.5">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  orientation === 'portrait'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {orientation === 'portrait' && <Check className="h-3 w-3" />}
                Potret (Tegak)
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  orientation === 'landscape'
                    ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                    : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
                }`}
              >
                {orientation === 'landscape' && <Check className="h-3 w-3" />}
                Lanskap (Mendatar)
              </button>
            </div>
          </div>

          {/* Export Format Options */}
          <div className="mt-3 space-y-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={handleBrowserPrintA4}
              disabled={busyMode !== null}
              className="flex w-full items-start gap-2.5 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#22211E] px-3 py-2 text-left transition-colors hover:border-[#1C1B18] dark:hover:border-[#E8E6DF] disabled:opacity-50"
            >
              <Printer className="mt-0.5 h-4 w-4 shrink-0 text-[#1C1B18] dark:text-[#F3F2EE]" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Cetak Langsung / PDF (A4)
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#6B675F] dark:text-[#A09C92]">
                  Otomatis tampilkan pratinjau jika frame membatasi cetak
                </p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleOpenPreview}
              disabled={busyMode !== null}
              className="flex w-full items-start gap-2.5 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-2 text-left transition-colors hover:border-[#1C1B18] dark:hover:border-[#E8E6DF] disabled:opacity-50"
            >
              <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Pratinjau Kertas A4
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#6B675F] dark:text-[#A09C92]">
                  Lihat tata letak A4, kop surat &amp; tanda tangan sebelum cetak
                </p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => void handleExportWord()}
              disabled={busyMode !== null}
              className="flex w-full items-start gap-2.5 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-2 text-left transition-colors hover:border-sky-600 dark:hover:border-sky-500 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 disabled:opacity-50"
            >
              {busyMode === 'word' ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-sky-700 dark:text-sky-400" />
              ) : (
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {busyMode === 'word' ? 'Menyusun Word A4...' : 'Unduh Word A4 (.docx)'}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#6B675F] dark:text-[#A09C92]">
                  Dokumen rapi ber-kop sekolah, tabel &amp; blok tanda tangan
                </p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => void handleExportExcel()}
              disabled={busyMode !== null || capabilities.tableCount === 0}
              className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                capabilities.tableCount > 0
                  ? 'border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] hover:border-emerald-700 dark:hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20'
                  : 'cursor-not-allowed border-[#E7E5E0]/70 dark:border-[#2C2B27]/70 bg-[#FAF9F7]/60 dark:bg-[#141412]/60 opacity-55'
              }`}
            >
              {busyMode === 'excel' ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-emerald-700 dark:text-emerald-400" />
              ) : (
                <FileSpreadsheet
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    capabilities.tableCount > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[#6B675F] dark:text-[#A09C92]'
                  }`}
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {busyMode === 'excel' ? 'Menyusun Excel A4...' : 'Unduh Excel A4 (.xlsx)'}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#6B675F] dark:text-[#A09C92]">
                  {capabilities.tableCount > 0
                    ? `Siap cetak A4 · ${capabilities.tableCount} tabel aktif terdeteksi`
                    : 'Khusus tampilan tabel (menu/tab ini tidak memakai tabel)'}
                </p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleExportHtml}
              disabled={busyMode !== null}
              className="flex w-full items-start gap-2.5 rounded-lg border border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-3 py-2 text-left transition-colors hover:border-[#1C1B18] dark:hover:border-[#E8E6DF] disabled:opacity-50"
            >
              <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4A4740] dark:text-[#D5D2CA]" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Unduh Siap-Cetak (.html)
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#6B675F] dark:text-[#A09C92]">
                  Buka file di tab browser untuk cetak / simpan PDF bebas sandbox
                </p>
              </div>
            </button>
          </div>

          {statusMessage && (
            <p
              role="status"
              className={`mt-2.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                statusMessage.tone === 'ok'
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  : 'border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300'
              }`}
            >
              {statusMessage.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
