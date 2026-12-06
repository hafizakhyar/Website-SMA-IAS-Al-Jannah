import { CONFIDENTIAL_PRINT_NOTICE, formatExportTimestampLabel } from './security';

export interface ExtractedTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface ExtractedSection {
  heading: string;
  paragraphs: string[];
  bullets: string[];
  keyValues: { label: string; value: string }[];
}

export interface ExtractedPortalDocument {
  pageId: string;
  pageTitle: string;
  pageSubtitle: string;
  schoolName: string;
  academicYear: string;
  semester: string;
  periodStatus: string;
  roleLabel: string;
  printedBy: string;
  exportedAtLabel: string;
  activeFilters: { label: string; value: string }[];
  kpis: { label: string; value: string }[];
  tables: ExtractedTable[];
  sections: ExtractedSection[];
  recommendedOrientation: 'portrait' | 'landscape';
  confidentialityNotice: string;
}

export interface PrintCapabilities {
  tableCount: number;
  maxTableColumns: number;
  recommendedOrientation: 'portrait' | 'landscape';
  hasDedicatedPrintHeader: boolean;
}

const ACTION_COLUMN_HEADER_RE =
  /^(aksi|tindakan|kelola|opsi|operasi|tautan\s*\/\s*aksi|action|actions)$/i;

const UI_NOISE_BUTTON_LABELS = new Set([
  'edit',
  'ubah',
  'hapus',
  'detail',
  'lihat',
  'tutup',
  'batal',
  'simpan',
  'tambah',
  'unduh csv',
  'unduh format',
  'impor format',
  'cetak',
  'cetak tabel',
  'cetak matriks',
  'cetak rekap',
  'cetak profil',
  'cetak profil siswa',
  'cetak rekap kode',
  'reset',
  'reset filter',
  'salin',
  'buka',
  'menu',
]);

function normalizeInlineSpace(text: string): string {
  return text.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

function normalizeMultilineText(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line.length > 0 && (idx === 0 || line !== arr[idx - 1]))
    .join('\n')
    .trim();
}

function safeCssEscape(val: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(val);
  }
  return val.replace(/["\\]/g, '\\$&');
}

function isElementExcluded(el: Element): boolean {
  if (el.getAttribute('aria-hidden') === 'true') return true;
  if (el.getAttribute('data-no-export') === 'true') return true;
  if (el.getAttribute('data-print-kop') === 'true') return true;
  if (el.matches('svg, style, script, noscript, template, dialog, [role="dialog"]')) {
    return true;
  }
  const className = typeof el.className === 'string' ? el.className : '';
  if (className.includes('fixed') && className.includes('inset-0')) {
    return true;
  }
  if (className.split(/\s+/).includes('print:hidden')) {
    return true;
  }
  if (typeof window !== 'undefined') {
    const computed = window.getComputedStyle(el);
    if (computed.display === 'none' || computed.visibility === 'hidden') {
      return true;
    }
  }
  return false;
}

const BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'LI',
  'UL',
  'OL',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'TR',
  'ARTICLE',
  'SECTION',
  'HEADER',
  'FOOTER',
]);

function extractCellReadableText(cell: Element): string {
  const chunks: string[] = [];

  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (text) chunks.push(text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (isElementExcluded(el)) return;

    const upperTag = el.tagName.toUpperCase();
    if (upperTag === 'BR') {
      chunks.push('\n');
      return;
    }

    if (upperTag === 'INPUT' || upperTag === 'SELECT' || upperTag === 'TEXTAREA') {
      return;
    }

    if (upperTag === 'BUTTON') {
      const btnText = normalizeInlineSpace(el.textContent || '');
      if (!btnText || UI_NOISE_BUTTON_LABELS.has(btnText.toLowerCase())) {
        return;
      }
    }

    const isBlock = BLOCK_TAGS.has(upperTag);
    if (isBlock && chunks.length > 0 && !chunks[chunks.length - 1].endsWith('\n')) {
      chunks.push('\n');
    }

    for (const child of Array.from(el.childNodes)) {
      walk(child);
    }

    if (isBlock && chunks.length > 0 && !chunks[chunks.length - 1].endsWith('\n')) {
      chunks.push('\n');
    }
  }

  walk(cell);
  return normalizeMultilineText(chunks.join(''));
}

function getVisibleTables(mainEl: HTMLElement | null): HTMLTableElement[] {
  if (!mainEl) return [];
  const allTables = Array.from(mainEl.querySelectorAll('table'));
  return allTables.filter((table) => {
    let cur: Element | null = table;
    while (cur && cur !== mainEl) {
      if (isElementExcluded(cur)) return false;
      cur = cur.parentElement;
    }
    const rect = table.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function findPrecedingHeading(table: Element, mainEl: HTMLElement): string {
  let current: Element | null = table;
  while (current && current !== mainEl) {
    let prev = current.previousElementSibling;
    while (prev) {
      if (!isElementExcluded(prev)) {
        if (/^H[2-4]$/.test(prev.tagName.toUpperCase())) {
          const text = normalizeInlineSpace(prev.textContent || '');
          if (text) return text;
        }
        const nestedHeading = prev.querySelector('h2, h3, h4');
        if (nestedHeading && !isElementExcluded(nestedHeading)) {
          const text = normalizeInlineSpace(nestedHeading.textContent || '');
          if (text) return text;
        }
      }
      prev = prev.previousElementSibling;
    }
    current = current.parentElement;
  }
  return '';
}

function parseTableElement(
  table: HTMLTableElement,
  fallbackTitle: string,
  mainEl: HTMLElement
): ExtractedTable | null {
  const headerRows = Array.from(table.querySelectorAll('thead tr')).filter(
    (tr) => !isElementExcluded(tr)
  );
  const bodyRows = Array.from(table.querySelectorAll('tbody tr')).filter(
    (tr) => !isElementExcluded(tr)
  );

  let rawHeaderCells: Element[] = [];
  let dataRowElements: HTMLTableRowElement[] = [];

  if (headerRows.length > 0) {
    rawHeaderCells = Array.from(headerRows[headerRows.length - 1].children).filter((c) =>
      c.matches('th, td')
    );
    dataRowElements = bodyRows as HTMLTableRowElement[];
  } else {
    const allRows = Array.from(table.querySelectorAll('tr')).filter(
      (tr) => !isElementExcluded(tr)
    );
    if (allRows.length === 0) return null;
    rawHeaderCells = Array.from(allRows[0].children).filter((c) => c.matches('th, td'));
    dataRowElements = allRows.slice(1) as HTMLTableRowElement[];
  }

  if (rawHeaderCells.length === 0) return null;

  const keptColIndices: number[] = [];
  const headers: string[] = [];

  rawHeaderCells.forEach((cell, idx) => {
    if (isElementExcluded(cell)) return;
    const label = normalizeInlineSpace(cell.textContent || '');
    if (!label && cell.querySelector('input[type="checkbox"], button')) return;
    if (ACTION_COLUMN_HEADER_RE.test(label)) return;
    keptColIndices.push(idx);
    headers.push(label || `Kolom ${keptColIndices.length}`);
  });

  if (headers.length === 0) return null;

  const rows: string[][] = [];
  for (const tr of dataRowElements) {
    const cells = Array.from(tr.children).filter((c) => c.matches('th, td'));
    if (cells.length === 0) continue;

    if (cells.length === 1 && Number((cells[0] as HTMLTableCellElement).colSpan || 1) > 1) {
      const emptyMsg = normalizeInlineSpace(cells[0].textContent || '');
      if (emptyMsg) {
        const row = new Array(headers.length).fill('');
        row[0] = emptyMsg;
        rows.push(row);
      }
      continue;
    }

    const rowValues: string[] = [];
    for (const colIdx of keptColIndices) {
      const cell = cells[colIdx];
      if (!cell || isElementExcluded(cell)) {
        rowValues.push('');
      } else {
        rowValues.push(extractCellReadableText(cell));
      }
    }

    if (rowValues.some((v) => v.length > 0)) {
      rows.push(rowValues);
    }
  }

  const detectedHeading = findPrecedingHeading(table, mainEl);
  return {
    title: detectedHeading || fallbackTitle,
    headers,
    rows,
  };
}

function extractActiveFilters(mainEl: HTMLElement): { label: string; value: string }[] {
  const filters: { label: string; value: string }[] = [];
  const seen = new Set<string>();

  const selects = Array.from(mainEl.querySelectorAll('select'));
  for (const sel of selects) {
    if (sel.closest('[role="dialog"], .fixed.inset-0, form')) continue;
    if (typeof window !== 'undefined' && window.getComputedStyle(sel).display === 'none') {
      continue;
    }
    const selectedOpt = sel.options[sel.selectedIndex];
    const value = normalizeInlineSpace(selectedOpt?.text || sel.value || '');
    if (!value || /^(semua|all|-)$/i.test(value)) continue;

    let label =
      sel.getAttribute('aria-label') ||
      sel.getAttribute('title') ||
      '';
    if (!label && sel.id) {
      const lbl = mainEl.querySelector(`label[for="${safeCssEscape(sel.id)}"]`);
      if (lbl) label = normalizeInlineSpace(lbl.textContent || '');
    }
    if (!label) {
      const prev = sel.previousElementSibling;
      if (prev && prev.tagName.toUpperCase() === 'LABEL') {
        label = normalizeInlineSpace(prev.textContent || '');
      }
    }
    if (!label) label = 'Filter';
    const key = `${label}::${value}`;
    if (!seen.has(key)) {
      seen.add(key);
      filters.push({ label, value });
    }
  }

  const inputs = Array.from(
    mainEl.querySelectorAll('input[type="text"], input[type="search"]')
  ) as HTMLInputElement[];
  for (const inp of inputs) {
    if (inp.closest('[role="dialog"], .fixed.inset-0, form')) continue;
    if (typeof window !== 'undefined' && window.getComputedStyle(inp).display === 'none') {
      continue;
    }
    const value = normalizeInlineSpace(inp.value || '');
    if (!value) continue;
    const label =
      inp.getAttribute('aria-label') ||
      inp.getAttribute('placeholder')?.replace(/^cari\s+/i, 'Pencarian: ') ||
      'Kata Kunci';
    const key = `${label}::${value}`;
    if (!seen.has(key)) {
      seen.add(key);
      filters.push({ label, value });
    }
  }

  return filters.slice(0, 6);
}

function extractPageTitleAndSubtitle(
  mainEl: HTMLElement | null,
  fallbackTitle: string
): { title: string; subtitle: string } {
  if (!mainEl) return { title: fallbackTitle, subtitle: '' };

  const h1List = Array.from(mainEl.querySelectorAll('h1'));
  const visibleH1 = h1List.find((el) => {
    if (el.closest('[role="dialog"], .fixed.inset-0, [data-print-kop="true"]')) return false;
    const cs = window.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  });

  if (!visibleH1) {
    return { title: fallbackTitle, subtitle: '' };
  }

  const title = normalizeInlineSpace(visibleH1.textContent || '') || fallbackTitle;
  let subtitle = '';
  const next = visibleH1.nextElementSibling;
  if (next && next.tagName.toUpperCase() === 'P') {
    const candidate = normalizeInlineSpace(next.textContent || '');
    if (candidate && candidate.length <= 280) {
      subtitle = candidate;
    }
  }
  return { title, subtitle };
}

function extractKpiCards(mainEl: HTMLElement): { label: string; value: string }[] {
  const kpis: { label: string; value: string }[] = [];
  const potentialCards = Array.from(mainEl.querySelectorAll('div')).filter((div) => {
    if (div.closest('table, [role="dialog"], .fixed.inset-0, form')) return false;
    const children = Array.from(div.children);
    return (
      children.length >= 2 &&
      children.length <= 3 &&
      children[0].tagName.toUpperCase() === 'P' &&
      children[1].tagName.toUpperCase() === 'P'
    );
  });

  const seenKpi = new Set<string>();
  for (const card of potentialCards) {
    if (typeof window !== 'undefined' && window.getComputedStyle(card).display === 'none') {
      continue;
    }
    const ps = Array.from(card.children).filter((c) => c.tagName.toUpperCase() === 'P');
    const lbl = normalizeInlineSpace(ps[0]?.textContent || '');
    const val = normalizeInlineSpace(ps[1]?.textContent || '');
    if (
      lbl &&
      val &&
      lbl.length <= 45 &&
      val.length <= 30 &&
      /\d/.test(val) &&
      !seenKpi.has(lbl)
    ) {
      seenKpi.add(lbl);
      kpis.push({ label: lbl, value: val });
    }
  }
  return kpis.slice(0, 6);
}

function extractNonTableSections(
  mainEl: HTMLElement,
  visibleTables: HTMLTableElement[],
  pageTitle: string,
  pageSubtitle: string
): ExtractedSection[] {
  const tableSet = new Set<Element>(visibleTables);
  const sections: ExtractedSection[] = [];
  let currentSection: ExtractedSection = {
    heading: 'Ringkasan Konten',
    paragraphs: [],
    bullets: [],
    keyValues: [],
  };

  const seenText = new Set<string>();
  if (pageTitle) seenText.add(pageTitle);
  if (pageSubtitle) seenText.add(pageSubtitle);

  function flushCurrentSection() {
    if (
      currentSection.paragraphs.length > 0 ||
      currentSection.bullets.length > 0 ||
      currentSection.keyValues.length > 0
    ) {
      sections.push(currentSection);
    }
  }

  const walker = document.createTreeWalker(mainEl, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      const el = node as Element;
      if (tableSet.has(el)) return NodeFilter.FILTER_REJECT;
      if (
        el.closest(
          '[role="dialog"], .fixed.inset-0, form, nav, [data-no-export="true"], [data-print-kop="true"]'
        )
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      // Skip print-only header kop banners (border-b-2 with h1) so Kop isn't repeated in body
      const cls = typeof el.className === 'string' ? el.className : '';
      if (cls.includes('print:block') && cls.includes('border-b-2') && el.querySelector('h1')) {
        return NodeFilter.FILTER_REJECT;
      }
      const upperTag = el.tagName.toUpperCase();
      if (
        upperTag === 'SVG' ||
        upperTag === 'BUTTON' ||
        upperTag === 'INPUT' ||
        upperTag === 'SELECT' ||
        upperTag === 'TEXTAREA'
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      if (cls.split(/\s+/).includes('print:hidden')) {
        return NodeFilter.FILTER_REJECT;
      }
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let node = walker.nextNode() as Element | null;
  while (node) {
    const tag = node.tagName.toUpperCase();
    if (/^H[2-4]$/.test(tag)) {
      const headingText = normalizeInlineSpace(node.textContent || '');
      if (headingText && !seenText.has(headingText)) {
        seenText.add(headingText);
        flushCurrentSection();
        currentSection = {
          heading: headingText,
          paragraphs: [],
          bullets: [],
          keyValues: [],
        };
      }
    } else if (tag === 'DT') {
      const dtText = normalizeInlineSpace(node.textContent || '');
      const nextEl = node.nextElementSibling;
      const ddText =
        nextEl && nextEl.tagName.toUpperCase() === 'DD'
          ? normalizeInlineSpace(nextEl.textContent || '')
          : '';
      if (dtText && ddText) {
        currentSection.keyValues.push({ label: dtText, value: ddText });
      }
    } else if (tag === 'LI') {
      const liText = normalizeInlineSpace(extractCellReadableText(node));
      if (
        liText &&
        liText.length > 3 &&
        !seenText.has(liText) &&
        !UI_NOISE_BUTTON_LABELS.has(liText.toLowerCase())
      ) {
        seenText.add(liText);
        currentSection.bullets.push(liText);
      }
    } else if (tag === 'P') {
      const pText = normalizeInlineSpace(extractCellReadableText(node));
      if (
        pText &&
        pText.length > 4 &&
        !seenText.has(pText) &&
        !UI_NOISE_BUTTON_LABELS.has(pText.toLowerCase()) &&
        !/^Tahun Ajaran \d{4}\/\d{4}/i.test(pText)
      ) {
        seenText.add(pText);
        currentSection.paragraphs.push(pText);
      }
    }
    node = walker.nextNode() as Element | null;
  }

  flushCurrentSection();
  return sections.slice(0, 28);
}

export function inspectMainPrintCapabilities(mainEl: HTMLElement | null): PrintCapabilities {
  if (!mainEl) {
    return {
      tableCount: 0,
      maxTableColumns: 0,
      recommendedOrientation: 'portrait',
      hasDedicatedPrintHeader: false,
    };
  }

  const hasDedicatedPrintHeader = Boolean(mainEl.querySelector('.print\\:block'));
  let visibleTables: HTMLTableElement[] = [];
  let maxTableColumns = 0;

  mainEl.classList.add('portal-extracting-print');
  try {
    visibleTables = getVisibleTables(mainEl);
    for (const tbl of visibleTables) {
      const parsed = parseTableElement(tbl, 'Tabel', mainEl);
      if (parsed && parsed.headers.length > maxTableColumns) {
        maxTableColumns = parsed.headers.length;
      }
    }
  } finally {
    mainEl.classList.remove('portal-extracting-print');
  }

  return {
    tableCount: visibleTables.length,
    maxTableColumns,
    recommendedOrientation: maxTableColumns >= 6 ? 'landscape' : 'portrait',
    hasDedicatedPrintHeader,
  };
}

export function extractPortalDocumentFromMain(
  mainEl: HTMLElement | null,
  ctx: {
    pageId: string;
    fallbackTitle: string;
    schoolName: string;
    academicYear: string;
    semester: string;
    periodStatus: string;
    roleLabel: string;
    printedBy: string;
  }
): ExtractedPortalDocument {
  // 1. Read screen-level title, subtitle, filters, and KPIs before toggling print-extract class
  const { title: pageTitle, subtitle: pageSubtitle } = extractPageTitleAndSubtitle(
    mainEl,
    ctx.fallbackTitle
  );
  const activeFilters = mainEl ? extractActiveFilters(mainEl) : [];
  const kpis = mainEl ? extractKpiCards(mainEl) : [];

  const tables: ExtractedTable[] = [];
  let sections: ExtractedSection[] = [];

  if (mainEl) {
    // 2. Temporarily mirror @media print visibility synchronously so hidden print:block reports
    // (e.g. Profil Sekolah, Kalender Nasional table, all tabs of Profil Siswa) extract completely
    mainEl.classList.add('portal-extracting-print');
    try {
      const visibleTables = getVisibleTables(mainEl);
      visibleTables.forEach((tbl, idx) => {
        const fallback =
          visibleTables.length === 1 ? pageTitle : `${pageTitle} (Tabel ${idx + 1})`;
        const parsed = parseTableElement(tbl, fallback, mainEl);
        if (parsed && parsed.headers.length > 0) {
          tables.push(parsed);
        }
      });

      sections = extractNonTableSections(mainEl, visibleTables, pageTitle, pageSubtitle);
    } finally {
      mainEl.classList.remove('portal-extracting-print');
    }
  }

  const maxCols = tables.reduce((max, t) => Math.max(max, t.headers.length), 0);

  return {
    pageId: ctx.pageId,
    pageTitle,
    pageSubtitle,
    schoolName: ctx.schoolName,
    academicYear: ctx.academicYear,
    semester: ctx.semester,
    periodStatus: ctx.periodStatus,
    roleLabel: ctx.roleLabel,
    printedBy: ctx.printedBy,
    exportedAtLabel: formatExportTimestampLabel(),
    activeFilters,
    kpis,
    tables,
    sections,
    recommendedOrientation: maxCols >= 6 ? 'landscape' : 'portrait',
    confidentialityNotice: CONFIDENTIAL_PRINT_NOTICE,
  };
}
