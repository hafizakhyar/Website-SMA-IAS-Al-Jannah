import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import type { ExtractedPortalDocument } from '../utils/a4DomExtractor';
import { downloadExcelA4Workbook } from '../utils/a4ExcelExporter';
import { downloadStandaloneA4Html } from '../utils/a4HtmlExporter';
import { downloadWordA4Document } from '../utils/a4WordExporter';
import {
  applyA4PageOrientationCss,
  isRunningInsideIframe,
  notifyPrintToast,
  type A4Orientation,
} from '../utils/printCoordinator';

interface A4PrintPreviewModalProps {
  open: boolean;
  docData: ExtractedPortalDocument | null;
  initialOrientation?: A4Orientation;
  blockedBySandbox?: boolean;
  reasonMessage?: string;
  onClose: () => void;
}

export function A4PrintPreviewModal({
  open,
  docData,
  initialOrientation = 'portrait',
  blockedBySandbox = false,
  reasonMessage = '',
  onClose,
}: A4PrintPreviewModalProps) {
  const [orientation, setOrientation] = useState<A4Orientation>(initialOrientation);
  const [busyMode, setBusyMode] = useState<'word' | 'excel' | 'html' | null>(null);
  const [modalFeedback, setModalFeedback] = useState<{
    text: string;
    tone: 'ok' | 'err' | 'info';
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setOrientation(initialOrientation);
    setModalFeedback(
      blockedBySandbox && reasonMessage
        ? { text: reasonMessage, tone: 'info' }
        : null
    );
  }, [open, initialOrientation, blockedBySandbox, reasonMessage]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !docData) return null;

  const hasTables = docData.tables.length > 0;
  const filterSummary =
    docData.activeFilters.length > 0
      ? docData.activeFilters.map((f) => `${f.label}: ${f.value}`).join(' · ')
      : 'Semua data aktif (tanpa filter tambahan)';

  const todayLabel = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  function handleTryBrowserPrint() {
    applyA4PageOrientationCss(orientation);
    const root = document.documentElement;
    const wasDark = root.classList.contains('dark');
    if (wasDark) root.classList.remove('dark');

    try {
      const t0 = performance.now();
      window.print();
      const elapsed = performance.now() - t0;
      if (elapsed < 40 && isRunningInsideIframe()) {
        setModalFeedback({
          text: 'Browser memblokir dialog cetak otomatis di dalam frame preview. Gunakan Unduh Siap-Cetak (.html), Word A4 (.docx), atau Excel A4 (.xlsx) di sebelah kanan.',
          tone: 'info',
        });
      }
    } catch {
      setModalFeedback({
        text: 'Cetak langsung dibatasi browser pada mode pratinjau. Silakan unduh berkas Word (.docx), Excel (.xlsx), atau HTML Siap-Cetak.',
        tone: 'info',
      });
    } finally {
      if (wasDark) root.classList.add('dark');
    }
  }

  async function handleDownloadWord() {
    if (!docData) return;
    setBusyMode('word');
    setModalFeedback(null);
    try {
      await downloadWordA4Document(docData, orientation);
      const msg = `Dokumen Word A4 (${orientation === 'portrait' ? 'Potret' : 'Lanskap'}) berhasil diunduh.`;
      setModalFeedback({ text: msg, tone: 'ok' });
      notifyPrintToast(msg, 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat dokumen Word A4.';
      setModalFeedback({ text: msg, tone: 'err' });
      notifyPrintToast(msg, 'err');
    } finally {
      setBusyMode(null);
    }
  }

  async function handleDownloadExcel() {
    if (!docData || !hasTables) return;
    setBusyMode('excel');
    setModalFeedback(null);
    try {
      await downloadExcelA4Workbook(docData, orientation);
      const msg = `Workbook Excel A4 (${docData.tables.length} tabel) berhasil diunduh.`;
      setModalFeedback({ text: msg, tone: 'ok' });
      notifyPrintToast(msg, 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file Excel A4.';
      setModalFeedback({ text: msg, tone: 'err' });
      notifyPrintToast(msg, 'err');
    } finally {
      setBusyMode(null);
    }
  }

  function handleDownloadHtml() {
    if (!docData) return;
    setBusyMode('html');
    setModalFeedback(null);
    try {
      downloadStandaloneA4Html(docData, orientation);
      const msg =
        'Berkas HTML Siap-Cetak A4 berhasil diunduh. Buka file tersebut di tab browser lalu tekan Ctrl+P / Cmd+P untuk mencetak atau menyimpan PDF.';
      setModalFeedback({ text: msg, tone: 'ok' });
      notifyPrintToast('Berkas HTML Siap-Cetak A4 berhasil diunduh.', 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat berkas HTML siap cetak.';
      setModalFeedback({ text: msg, tone: 'err' });
      notifyPrintToast(msg, 'err');
    } finally {
      setBusyMode(null);
    }
  }

  const sectionsToRender =
    docData.tables.length === 0 ? docData.sections : docData.sections.slice(0, 4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau Cetak A4 ${docData.pageTitle}`}
      className="fixed inset-0 z-50 flex flex-col bg-black/55 backdrop-blur-[1px] print:hidden"
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E0] dark:border-[#2C2B27] bg-white dark:bg-[#1B1B18] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 shrink-0 text-[#1C1B18] dark:text-[#F3F2EE]" />
            <h2 className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Pratinjau Cetak A4 — {docData.pageTitle}
            </h2>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-[#6B675F] dark:text-[#A09C92]">
            TA {docData.academicYear} · Semester {docData.semester} · {docData.tables.length} tabel ·{' '}
            {orientation === 'portrait' ? 'A4 Potret (210 × 297 mm)' : 'A4 Lanskap (297 × 210 mm)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#141412] p-0.5">
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                orientation === 'portrait'
                  ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                  : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              {orientation === 'portrait' && <Check className="h-3 w-3" />}
              Potret
            </button>
            <button
              type="button"
              onClick={() => setOrientation('landscape')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                orientation === 'landscape'
                  ? 'bg-[#1C1B18] dark:bg-[#F3F2EE] text-white dark:text-[#181715]'
                  : 'text-[#4A4740] dark:text-[#D5D2CA] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]'
              }`}
            >
              {orientation === 'landscape' && <Check className="h-3 w-3" />}
              Lanskap
            </button>
          </div>

          <button
            type="button"
            onClick={handleTryBrowserPrint}
            disabled={busyMode !== null}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1B18] dark:bg-[#F3F2EE] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#181715] hover:bg-[#33312C] dark:hover:bg-[#E2DFD7] disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak / PDF
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadWord()}
            disabled={busyMode !== null}
            className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300 hover:bg-sky-100/70 dark:hover:bg-sky-950/70 disabled:opacity-50 whitespace-nowrap"
          >
            {busyMode === 'word' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            Word A4 (.docx)
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadExcel()}
            disabled={busyMode !== null || !hasTables}
            title={
              hasTables
                ? 'Unduh semua tabel dalam format Excel siap cetak A4'
                : 'Menu atau tampilan ini tidak memuat tabel'
            }
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              hasTables
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70'
                : 'cursor-not-allowed border-[#E7E5E0] dark:border-[#2C2B27] bg-[#FAF9F7] dark:bg-[#141412] text-[#8C887F] opacity-55'
            }`}
          >
            {busyMode === 'excel' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            Excel A4 (.xlsx)
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            disabled={busyMode !== null}
            title="Unduh lembar cetak A4 mandiri (.html) untuk dicetak di tab browser"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6D3CB] dark:border-[#3A3833] bg-white dark:bg-[#1B1B18] px-3 py-1.5 text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE] hover:bg-[#F4F3F0] dark:hover:bg-[#2C2B26] disabled:opacity-50 whitespace-nowrap"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Siap-Cetak (.html)
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau cetak"
            className="rounded-md border border-[#E7E5E0] dark:border-[#2C2B27] p-1.5 text-[#4A4740] dark:text-[#D5D2CA] hover:bg-[#F4F3F0] dark:hover:bg-[#252420]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Feedback / Sandbox Alert Banner */}
      {modalFeedback && (
        <div
          role="status"
          className={`flex items-center gap-2 border-b px-4 py-2 text-xs font-medium sm:px-6 ${
            modalFeedback.tone === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
              : modalFeedback.tone === 'err'
                ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200'
                : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{modalFeedback.text}</span>
        </div>
      )}

      {/* A4 Paper Desk Viewport */}
      <div className="flex-1 overflow-auto bg-[#E5E2DA] dark:bg-[#11110F] p-4 sm:p-8">
        <div
          className={`mx-auto rounded-sm bg-white text-[#1C1B18] shadow-xl ring-1 ring-black/10 p-6 sm:p-10 ${
            orientation === 'landscape' ? 'max-w-[1080px]' : 'max-w-[794px]'
          }`}
        >
          {/* Kop Surat */}
          <div className="border-b-2 border-[#1C1B18] pb-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4A4740]">
              {docData.schoolName}
            </p>
            <h1 className="mt-1 font-serif text-xl font-bold text-[#1C1B18]">
              {docData.pageTitle}
            </h1>
            {docData.pageSubtitle && (
              <p className="mt-1 text-xs text-[#4A4740]">{docData.pageSubtitle}</p>
            )}
          </div>

          {/* Metadata Table */}
          <table className="mt-4 w-full border-collapse text-[11px]">
            <tbody>
              <tr>
                <td className="w-[18%] border border-[#D6D3CB] bg-[#F4F3F0] px-2.5 py-1.5 font-semibold text-[#4A4740]">
                  Tahun Ajaran
                </td>
                <td className="w-[32%] border border-[#D6D3CB] px-2.5 py-1.5">
                  {docData.academicYear} · Semester {docData.semester} ({docData.periodStatus})
                </td>
                <td className="w-[16%] border border-[#D6D3CB] bg-[#F4F3F0] px-2.5 py-1.5 font-semibold text-[#4A4740]">
                  Waktu Ekspor
                </td>
                <td className="w-[34%] border border-[#D6D3CB] px-2.5 py-1.5">
                  {docData.exportedAtLabel}
                </td>
              </tr>
              <tr>
                <td className="border border-[#D6D3CB] bg-[#F4F3F0] px-2.5 py-1.5 font-semibold text-[#4A4740]">
                  Dicetak Oleh
                </td>
                <td className="border border-[#D6D3CB] px-2.5 py-1.5">
                  {docData.printedBy ? `${docData.roleLabel} — ${docData.printedBy}` : docData.roleLabel}
                </td>
                <td className="border border-[#D6D3CB] bg-[#F4F3F0] px-2.5 py-1.5 font-semibold text-[#4A4740]">
                  Filter Aktif
                </td>
                <td className="border border-[#D6D3CB] px-2.5 py-1.5">{filterSummary}</td>
              </tr>
            </tbody>
          </table>

          {/* KPI Strip */}
          {docData.kpis.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {docData.kpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded border border-[#D6D3CB] bg-[#FAF9F7] px-2.5 py-2"
                >
                  <p className="text-[10px] text-[#6B675F]">{kpi.label}</p>
                  <p className="mt-0.5 text-sm font-bold text-[#1C1B18] tabular-nums">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Extracted Tables */}
          {docData.tables.map((tbl, tblIdx) => {
            const heading =
              tbl.title && tbl.title !== docData.pageTitle
                ? tbl.title
                : docData.tables.length === 1
                  ? 'Daftar Data'
                  : `Tabel ${tblIdx + 1}`;
            return (
              <div key={`${heading}-${tblIdx}`} className="mt-5">
                <div className="mb-1.5 flex items-baseline justify-between border-b border-[#E7E5E0] pb-1">
                  <h3 className="text-xs font-bold text-[#1C1B18]">{heading}</h3>
                  <span className="font-mono text-[10px] text-[#6B675F]">
                    {tbl.rows.length} entri
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[10.5px]">
                    <thead>
                      <tr className="bg-[#1C1B18] text-white">
                        {tbl.headers.map((h, hIdx) => (
                          <th
                            key={`${h}-${hIdx}`}
                            className="border border-[#1C1B18] px-2 py-1.5 font-semibold"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tbl.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={tbl.headers.length}
                            className="border border-[#D6D3CB] px-3 py-4 text-center text-[#6B675F]"
                          >
                            Tidak ada baris data yang ditampilkan.
                          </td>
                        </tr>
                      ) : (
                        tbl.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={rIdx % 2 === 1 ? 'bg-[#FAF9F7]' : 'bg-white'}
                          >
                            {tbl.headers.map((_, cIdx) => (
                              <td
                                key={cIdx}
                                className="border border-[#D6D3CB] px-2 py-1.5 align-top whitespace-pre-line break-words"
                              >
                                {row[cIdx] || '-'}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

          {/* Non-table sections */}
          {sectionsToRender
            .filter(
              (s) =>
                s.paragraphs.length > 0 || s.bullets.length > 0 || s.keyValues.length > 0
            )
            .map((sec, sIdx) => (
              <div key={`${sec.heading}-${sIdx}`} className="mt-5">
                <h3 className="border-b border-[#E7E5E0] pb-1 text-xs font-bold text-[#1C1B18]">
                  {sec.heading}
                </h3>
                {sec.keyValues.length > 0 && (
                  <dl className="mt-2 divide-y divide-[#F0EEE9] text-[11px]">
                    {sec.keyValues.map((kv, kIdx) => (
                      <div key={kIdx} className="flex gap-3 py-1">
                        <dt className="w-1/3 shrink-0 font-semibold text-[#4A4740]">
                          {kv.label}
                        </dt>
                        <dd className="flex-1 text-[#1C1B18]">{kv.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {sec.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="mt-1.5 text-[11px] leading-relaxed text-[#32302B]">
                    {p}
                  </p>
                ))}
                {sec.bullets.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px] text-[#32302B]">
                    {sec.bullets.map((b, bIdx) => (
                      <li key={bIdx}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}

          {/* Signature Block */}
          <div className="mt-8 grid grid-cols-2 gap-6 text-[11px] text-[#4A4740]">
            <div>
              <p>Mengetahui,</p>
              <p>Kepala Sekolah / Pimpinan Unit</p>
              <div className="h-14" />
              <p className="font-semibold text-[#1C1B18]">______________________________</p>
            </div>
            <div className="text-right">
              <p>Depok, {todayLabel}</p>
              <p>{docData.roleLabel}</p>
              <div className="h-14" />
              <p className="font-semibold text-[#1C1B18]">
                {docData.printedBy || '______________________________'}
              </p>
            </div>
          </div>

          <p className="mt-5 border-t border-[#D6D3CB] pt-2 text-[9.5px] italic text-[#6B675F]">
            {docData.confidentialityNotice}
          </p>
        </div>
      </div>
    </div>
  );
}
