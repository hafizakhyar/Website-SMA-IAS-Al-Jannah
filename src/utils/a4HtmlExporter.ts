import type { ExtractedPortalDocument } from './a4DomExtractor';

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'cetak-a4'
  );
}

export function buildStandaloneA4Html(
  docData: ExtractedPortalDocument,
  orientation: 'portrait' | 'landscape'
): string {
  const filterText =
    docData.activeFilters.length > 0
      ? docData.activeFilters.map((f) => `${f.label}: ${f.value}`).join(' · ')
      : 'Semua data aktif';

  const kpiHtml =
    docData.kpis.length > 0
      ? `<div class="kpi-grid">${docData.kpis
          .map(
            (k) =>
              `<div class="kpi-card"><div class="kpi-label">${escapeHtml(
                k.label
              )}</div><div class="kpi-value">${escapeHtml(k.value)}</div></div>`
          )
          .join('')}</div>`
      : '';

  const tablesHtml = docData.tables
    .map((tbl, idx) => {
      const heading =
        tbl.title && tbl.title !== docData.pageTitle
          ? tbl.title
          : docData.tables.length === 1
            ? `Daftar Data (${tbl.rows.length} baris)`
            : `Tabel ${idx + 1} (${tbl.rows.length} baris)`;

      const thead = `<tr>${tbl.headers
        .map((h) => `<th>${escapeHtml(h)}</th>`)
        .join('')}</tr>`;
      const tbody =
        tbl.rows.length === 0
          ? `<tr><td colspan="${tbl.headers.length}" class="empty">Tidak ada data.</td></tr>`
          : tbl.rows
              .map(
                (row) =>
                  `<tr>${tbl.headers
                    .map((_, ci) => {
                      const val = row[ci] || '-';
                      const formatted = escapeHtml(val).replace(/\n/g, '<br>');
                      return `<td>${formatted}</td>`;
                    })
                    .join('')}</tr>`
              )
              .join('');

      return `<section class="block">
        <h2>${escapeHtml(heading)} <span class="muted">· ${tbl.rows.length} entri</span></h2>
        <table><thead>${thead}</thead><tbody>${tbody}</tbody></table>
      </section>`;
    })
    .join('');

  const sectionsToRender =
    docData.tables.length === 0 ? docData.sections : docData.sections.slice(0, 5);
  const sectionsHtml = sectionsToRender
    .filter(
      (s) => s.paragraphs.length > 0 || s.bullets.length > 0 || s.keyValues.length > 0
    )
    .map((sec) => {
      const kvHtml =
        sec.keyValues.length > 0
          ? `<dl class="kv-list">${sec.keyValues
              .map(
                (kv) =>
                  `<div class="kv-row"><dt>${escapeHtml(kv.label)}</dt><dd>${escapeHtml(
                    kv.value
                  )}</dd></div>`
              )
              .join('')}</dl>`
          : '';
      const pHtml = sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
      const bHtml =
        sec.bullets.length > 0
          ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
      return `<section class="block"><h3>${escapeHtml(sec.heading)}</h3>${kvHtml}${pHtml}${bHtml}</section>`;
    })
    .join('');

  const todayLabel = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(docData.pageTitle)} — ${escapeHtml(docData.schoolName)}</title>
<style>
  @page { size: A4 ${orientation}; margin: ${orientation === 'portrait' ? '14mm 12mm' : '11mm 12mm'}; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #1c1b18; background: #f4f3f0; font-size: 11px; line-height: 1.45; }
  .toolbar { position: sticky; top: 0; z-index: 10; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 18px; background: #1c1b18; color: #fff; }
  .toolbar button { border: 0; border-radius: 6px; background: #fff; color: #1c1b18; padding: 7px 14px; font-weight: 600; font-size: 12px; cursor: pointer; }
  .sheet { max-width: ${orientation === 'landscape' ? '297mm' : '210mm'}; margin: 18px auto; background: #fff; padding: 14mm 13mm; box-shadow: 0 2px 14px rgba(0,0,0,0.08); }
  .kop { border-bottom: 2px solid #1c1b18; padding-bottom: 10px; margin-bottom: 12px; }
  .kop-school { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #4a4740; }
  .kop h1 { margin: 3px 0 0; font-size: 18px; font-family: Georgia, serif; }
  .kop p { margin: 4px 0 0; font-size: 11px; color: #4a4740; }
  .meta { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 10.5px; }
  .meta td { border: 1px solid #d6d3cb; padding: 5px 8px; vertical-align: top; }
  .meta td.lbl { background: #f4f3f0; font-weight: 600; width: 18%; color: #4a4740; }
  .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-bottom: 14px; }
  .kpi-card { border: 1px solid #d6d3cb; background: #faf9f7; padding: 7px 9px; border-radius: 4px; }
  .kpi-label { font-size: 9.5px; color: #6b675f; }
  .kpi-value { font-size: 13px; font-weight: 700; margin-top: 2px; }
  .block { margin-top: 14px; }
  .block h2, .block h3 { font-size: 12.5px; margin: 0 0 7px; border-bottom: 1px solid #e7e5e0; padding-bottom: 3px; }
  .muted { font-weight: 400; font-size: 10.5px; color: #6b675f; }
  table:not(.meta):not(.sig) { width: 100%; border-collapse: collapse; font-size: 10px; }
  table:not(.meta):not(.sig) thead { display: table-header-group; }
  table:not(.meta):not(.sig) tr { break-inside: avoid; page-break-inside: avoid; }
  table:not(.meta):not(.sig) th { background: #1c1b18; color: #fff; text-align: left; padding: 6px 7px; border: 1px solid #1c1b18; font-weight: 600; }
  table:not(.meta):not(.sig) td { padding: 5px 7px; border: 1px solid #d6d3cb; vertical-align: top; word-break: break-word; }
  table:not(.meta):not(.sig) tbody tr:nth-child(even) { background: #faf9f7; }
  .empty { text-align: center; color: #6b675f; padding: 14px; }
  .kv-list { margin: 0 0 8px; }
  .kv-row { display: flex; gap: 10px; border-bottom: 1px solid #f0eee9; padding: 3px 0; }
  .kv-row dt { width: 32%; font-weight: 600; color: #4a4740; }
  .kv-row dd { margin: 0; flex: 1; }
  .sig { width: 100%; border-collapse: collapse; margin-top: 26px; font-size: 11px; break-inside: avoid; }
  .sig td { width: 50%; vertical-align: top; }
  .sig td.right { text-align: right; }
  .sig-space { height: 52px; }
  .footer { margin-top: 14px; border-top: 1px solid #d6d3cb; padding-top: 6px; font-size: 9px; color: #6b675f; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none !important; }
    .sheet { box-shadow: none; margin: 0; padding: 0; max-width: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span>Dokumen Siap Cetak A4 (${orientation === 'portrait' ? 'Potret' : 'Lanskap'}) — ${escapeHtml(docData.pageTitle)}</span>
    <button type="button" onclick="window.print()">Cetak / Simpan PDF (Ctrl+P)</button>
  </div>
  <div class="sheet">
    <div class="kop">
      <div class="kop-school">${escapeHtml(docData.schoolName)}</div>
      <h1>${escapeHtml(docData.pageTitle)}</h1>
      ${docData.pageSubtitle ? `<p>${escapeHtml(docData.pageSubtitle)}</p>` : ''}
    </div>
    <table class="meta">
      <tr>
        <td class="lbl">Tahun Ajaran</td>
        <td>${escapeHtml(docData.academicYear)} · Semester ${escapeHtml(docData.semester)} (${escapeHtml(docData.periodStatus)})</td>
        <td class="lbl">Waktu Ekspor</td>
        <td>${escapeHtml(docData.exportedAtLabel)}</td>
      </tr>
      <tr>
        <td class="lbl">Dicetak Oleh</td>
        <td>${escapeHtml(docData.printedBy ? `${docData.roleLabel} — ${docData.printedBy}` : docData.roleLabel)}</td>
        <td class="lbl">Filter Aktif</td>
        <td>${escapeHtml(filterText)}</td>
      </tr>
    </table>
    ${kpiHtml}
    ${tablesHtml}
    ${sectionsHtml}
    <table class="sig">
      <tr>
        <td>Mengetahui,<br/>Kepala Sekolah / Pimpinan Unit<div class="sig-space"></div>______________________________</td>
        <td class="right">Depok, ${escapeHtml(todayLabel)}<br/>${escapeHtml(docData.roleLabel)}<div class="sig-space"></div><strong>${escapeHtml(docData.printedBy || '______________________________')}</strong></td>
      </tr>
    </table>
    <div class="footer">${escapeHtml(docData.confidentialityNotice)}</div>
  </div>
</body>
</html>`;
}

export function downloadStandaloneA4Html(
  docData: ExtractedPortalDocument,
  orientation: 'portrait' | 'landscape'
): void {
  const html = buildStandaloneA4Html(docData, orientation);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${slugifyFilename(docData.pageTitle)}-Cetak-A4-${orientation}-${dateStamp}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
