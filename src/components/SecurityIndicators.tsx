import { AlertTriangle, ShieldCheck, ShieldX } from 'lucide-react';
import {
  analyzeExternalLink,
  CONFIDENTIAL_PRINT_NOTICE,
  formatExportTimestampLabel,
} from '../utils/security';

export function ExternalLinkSecurityIndicator({
  url,
  compact = false,
}: {
  url?: string;
  compact?: boolean;
}) {
  const info = analyzeExternalLink(url);
  if (info.level === 'empty') return null;

  if (info.level === 'unsafe') {
    return (
      <span
        title={info.warningText}
        className="inline-flex items-center gap-1 rounded border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 dark:text-rose-300 whitespace-nowrap shrink-0"
      >
        <ShieldX className="h-3 w-3 shrink-0" />
        {compact ? 'Tautan Ditolak' : info.badgeText}
      </span>
    );
  }

  if (info.level === 'caution') {
    return (
      <span
        title={info.warningText}
        className="inline-flex items-center gap-1 rounded border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0"
      >
        <AlertTriangle className="h-3 w-3 shrink-0" />
        {compact ? 'Periksa Akses' : info.badgeText}
      </span>
    );
  }

  return (
    <span
      title="Tautan terverifikasi menggunakan HTTPS."
      className="inline-flex items-center gap-1 rounded border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/45 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-300 whitespace-nowrap shrink-0"
    >
      <ShieldCheck className="h-3 w-3 shrink-0" />
      {compact ? 'HTTPS Aman' : info.badgeText}
    </span>
  );
}

export function PrintConfidentialityFooter({
  schoolName,
  moduleLabel,
  periodLabel,
}: {
  schoolName?: string;
  moduleLabel?: string;
  periodLabel?: string;
}) {
  return (
    <div className="hidden print:block mt-6 border-t border-[#1C1B18] pt-2 text-[10px] text-[#4A4740]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-[#1C1B18]">
          {schoolName || 'SMA IAS Al-Jannah'}
          {moduleLabel ? ` · ${moduleLabel}` : ''}
          {periodLabel ? ` · ${periodLabel}` : ''}
        </span>
        <span className="font-mono tabular-nums">
          Dicetak: {formatExportTimestampLabel()}
        </span>
      </div>
      <p className="mt-1 font-medium text-[#1C1B18]">{CONFIDENTIAL_PRINT_NOTICE}</p>
    </div>
  );
}
