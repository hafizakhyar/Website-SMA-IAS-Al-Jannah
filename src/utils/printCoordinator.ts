export type A4Orientation = 'portrait' | 'landscape';

export interface SafePrintRequest {
  orientation?: A4Orientation;
  blockedBySandbox?: boolean;
  reasonMessage?: string;
}

type PrintPreviewHandler = (req: SafePrintRequest) => void;
type FallbackKopSetter = (visible: boolean) => void;
type PrintToastHandler = (toast: { text: string; tone: 'ok' | 'err' | 'info' }) => void;

let registeredPreviewHandler: PrintPreviewHandler | null = null;
let registeredFallbackKopSetter: FallbackKopSetter | null = null;
let registeredToastHandler: PrintToastHandler | null = null;
let registeredMainGetter: (() => HTMLElement | null) | null = null;

export function registerPrintCoordinator(handlers: {
  openPreviewModal: PrintPreviewHandler;
  setFallbackKop: FallbackKopSetter;
  notifyToast: PrintToastHandler;
  getMainEl: () => HTMLElement | null;
}): () => void {
  registeredPreviewHandler = handlers.openPreviewModal;
  registeredFallbackKopSetter = handlers.setFallbackKop;
  registeredToastHandler = handlers.notifyToast;
  registeredMainGetter = handlers.getMainEl;

  return () => {
    registeredPreviewHandler = null;
    registeredFallbackKopSetter = null;
    registeredToastHandler = null;
    registeredMainGetter = null;
  };
}

export function notifyPrintToast(text: string, tone: 'ok' | 'err' | 'info' = 'info'): void {
  registeredToastHandler?.({ text, tone });
}

export function applyA4PageOrientationCss(orientation: A4Orientation): void {
  if (typeof document === 'undefined') return;
  const styleId = 'portal-a4-print-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@media print { @page { size: A4 ${orientation}; margin: ${
    orientation === 'portrait' ? '14mm 12mm' : '11mm 12mm'
  }; } }`;
}

export function isRunningInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function openA4PrintPreview(options?: {
  orientation?: A4Orientation;
  blockedBySandbox?: boolean;
  reasonMessage?: string;
}): void {
  if (registeredPreviewHandler) {
    registeredPreviewHandler({
      orientation: options?.orientation,
      blockedBySandbox: options?.blockedBySandbox,
      reasonMessage: options?.reasonMessage,
    });
    return;
  }
  notifyPrintToast('Pratinjau cetak A4 belum siap. Silakan muat ulang halaman.', 'err');
}

export function triggerSafeA4Print(options?: {
  orientation?: A4Orientation;
  forcePreview?: boolean;
}): void {
  if (typeof window === 'undefined') return;

  if (options?.forcePreview) {
    openA4PrintPreview({ orientation: options.orientation });
    return;
  }

  const mainEl = registeredMainGetter?.() || document.querySelector('main');
  const hasDedicatedKop = Boolean(mainEl?.querySelector('.print\\:block'));
  const orientation: A4Orientation = options?.orientation || 'landscape';

  applyA4PageOrientationCss(orientation);
  registeredFallbackKopSetter?.(!hasDedicatedKop);

  const root = document.documentElement;
  const wasDark = root.classList.contains('dark');
  if (wasDark) {
    root.classList.remove('dark');
  }

  let restored = false;
  const cleanupPrintState = () => {
    if (restored) return;
    restored = true;
    if (wasDark) {
      root.classList.add('dark');
    }
    registeredFallbackKopSetter?.(false);
    window.removeEventListener('afterprint', cleanupPrintState);
  };
  window.addEventListener('afterprint', cleanupPrintState);

  window.setTimeout(() => {
    let blocked = false;
    let errorReason = '';

    try {
      const start = performance.now();
      window.print();
      const elapsed = performance.now() - start;
      // In sandboxed iframes without allow-modals, Chrome/Safari silently ignore window.print() in < 40ms
      if (elapsed < 40 && isRunningInsideIframe()) {
        blocked = true;
        errorReason =
          'Dialog cetak browser dibatasi oleh sandbox pratinjau/iframe. Gunakan Pratinjau A4 di bawah atau unduh Word (.docx), Excel (.xlsx), atau HTML Siap-Cetak.';
      }
    } catch (err) {
      blocked = true;
      errorReason =
        err instanceof Error
          ? `Cetak langsung diblokir (${err.message}). Menampilkan pratinjau A4 alternatif.`
          : 'Cetak langsung diblokir browser. Menampilkan pratinjau A4 alternatif.';
    }

    cleanupPrintState();

    if (blocked) {
      openA4PrintPreview({
        orientation,
        blockedBySandbox: true,
        reasonMessage: errorReason,
      });
    }
  }, 60);
}
