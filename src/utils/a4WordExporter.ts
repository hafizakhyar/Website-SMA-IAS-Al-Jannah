import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type { ExtractedPortalDocument, ExtractedTable } from './a4DomExtractor';

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'dokumen-portal'
  );
}

function computeColumnWidthsPercent(headers: string[], rows: string[][]): number[] {
  const colCount = headers.length;
  if (colCount === 0) return [];

  const weights = headers.map((h, colIdx) => {
    let maxLen = Math.max(h.length, 6);
    const sampleRows = rows.slice(0, 40);
    for (const r of sampleRows) {
      const cell = r[colIdx] || '';
      const longestLine = cell
        .split('\n')
        .reduce((best, line) => Math.max(best, line.length), 0);
      if (longestLine > maxLen) {
        maxLen = longestLine;
      }
    }
    return Math.min(Math.max(maxLen, 8), 44);
  });

  const sum = weights.reduce((acc, w) => acc + w, 0) || colCount;
  const percents = weights.map((w) => Math.max(6, Math.round((w / sum) * 100)));
  const diff = 100 - percents.reduce((a, b) => a + b, 0);
  if (percents.length > 0 && diff !== 0) {
    percents[percents.length - 1] = Math.max(5, percents[percents.length - 1] + diff);
  }
  return percents;
}

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: 'D6D3CB',
};

const DARK_BORDER = {
  style: BorderStyle.SINGLE,
  size: 8,
  color: '1C1B18',
};

function buildWordTable(tbl: ExtractedTable, fontSizeHalfPt = 18): Table {
  const colPercents = computeColumnWidthsPercent(tbl.headers, tbl.rows);

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: tbl.headers.map((headerText, idx) => {
      return new TableCell({
        width: { size: colPercents[idx] || 10, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: '1C1B18' },
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 100, bottom: 100, left: 110, right: 110 },
        borders: {
          top: DARK_BORDER,
          bottom: DARK_BORDER,
          left: THIN_BORDER,
          right: THIN_BORDER,
        },
        children: [
          new Paragraph({
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text: headerText,
                bold: true,
                size: fontSizeHalfPt,
                color: 'FFFFFF',
                font: 'Calibri',
              }),
            ],
          }),
        ],
      });
    }),
  });

  const bodyRows = tbl.rows.map((row, rowIdx) => {
    const zebraFill = rowIdx % 2 === 1 ? 'FAF9F7' : 'FFFFFF';
    return new TableRow({
      cantSplit: true,
      children: tbl.headers.map((_, colIdx) => {
        const rawCell = row[colIdx] || '-';
        const lines = rawCell.split('\n').filter((l) => l.trim().length > 0);
        const cellParagraphs = (lines.length > 0 ? lines : ['-']).map(
          (line, lineIdx) =>
            new Paragraph({
              spacing: {
                before: lineIdx === 0 ? 0 : 30,
                after: 0,
                line: 240,
              },
              children: [
                new TextRun({
                  text: line,
                  bold: lines.length > 1 && lineIdx === 0,
                  size: lineIdx === 0 ? fontSizeHalfPt : Math.max(15, fontSizeHalfPt - 2),
                  color: lineIdx === 0 ? '1C1B18' : '4A4740',
                  font: 'Calibri',
                }),
              ],
            })
        );

        return new TableCell({
          width: { size: colPercents[colIdx] || 10, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: zebraFill },
          verticalAlign: VerticalAlign.TOP,
          margins: { top: 85, bottom: 85, left: 110, right: 110 },
          borders: {
            top: THIN_BORDER,
            bottom: THIN_BORDER,
            left: THIN_BORDER,
            right: THIN_BORDER,
          },
          children: cellParagraphs,
        });
      }),
    });
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: [headerRow, ...bodyRows],
  });
}

function buildMetadataBox(docData: ExtractedPortalDocument): Table {
  const filterSummary =
    docData.activeFilters.length > 0
      ? docData.activeFilters.map((f) => `${f.label}: ${f.value}`).join(' · ')
      : 'Semua data aktif (tanpa filter tambahan)';

  const metaRows: [string, string, string, string][] = [
    [
      'Tahun Ajaran / Semester',
      `${docData.academicYear} · Semester ${docData.semester} (${docData.periodStatus})`,
      'Waktu Ekspor',
      docData.exportedAtLabel,
    ],
    [
      'Dicetak Oleh',
      docData.printedBy ? `${docData.roleLabel} — ${docData.printedBy}` : docData.roleLabel,
      'Cakupan / Filter',
      filterSummary,
    ],
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: metaRows.map(
      ([k1, v1, k2, v2]) =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: 18, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F3F0' },
              margins: { top: 70, bottom: 70, left: 100, right: 80 },
              borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: k1, bold: true, size: 17, color: '4A4740', font: 'Calibri' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 32, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
              margins: { top: 70, bottom: 70, left: 100, right: 80 },
              borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: v1, size: 17, color: '1C1B18', font: 'Calibri' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 16, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F3F0' },
              margins: { top: 70, bottom: 70, left: 100, right: 80 },
              borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: k2, bold: true, size: 17, color: '4A4740', font: 'Calibri' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FFFFFF' },
              margins: { top: 70, bottom: 70, left: 100, right: 80 },
              borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: v2, size: 17, color: '1C1B18', font: 'Calibri' }),
                  ],
                }),
              ],
            }),
          ],
        })
    ),
  });
}

export async function downloadWordA4Document(
  docData: ExtractedPortalDocument,
  orientation: 'portrait' | 'landscape'
): Promise<void> {
  const isLandscape = orientation === 'landscape';
  const a4Short = convertMillimetersToTwip(210);
  const a4Long = convertMillimetersToTwip(297);

  const children: (Paragraph | Table)[] = [];

  // Institutional Letterhead / Kop Dokumen
  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 0, after: 40 },
      children: [
        new TextRun({
          text: docData.schoolName.toUpperCase(),
          bold: true,
          size: 20,
          color: '4A4740',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 0, after: docData.pageSubtitle ? 60 : 120 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: '1C1B18', space: 6 },
      },
      children: [
        new TextRun({
          text: docData.pageTitle,
          bold: true,
          size: 30,
          color: '1C1B18',
          font: 'Calibri',
        }),
      ],
    })
  );

  if (docData.pageSubtitle) {
    children.push(
      new Paragraph({
        spacing: { before: 60, after: 140 },
        children: [
          new TextRun({
            text: docData.pageSubtitle,
            size: 19,
            color: '4A4740',
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  // Metadata Summary Grid
  children.push(buildMetadataBox(docData));

  // Optional KPI Strip
  if (docData.kpis.length > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 180, after: 80 },
        children: [
          new TextRun({
            text: 'Ringkasan Indikator',
            bold: true,
            size: 21,
            color: '1C1B18',
            font: 'Calibri',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        layout: TableLayoutType.FIXED,
        rows: [
          new TableRow({
            cantSplit: true,
            children: docData.kpis.map(
              (kpi) =>
                new TableCell({
                  width: {
                    size: Math.floor(100 / docData.kpis.length),
                    type: WidthType.PERCENTAGE,
                  },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FAF9F7' },
                  margins: { top: 80, bottom: 80, left: 100, right: 100 },
                  borders: {
                    top: THIN_BORDER,
                    bottom: THIN_BORDER,
                    left: THIN_BORDER,
                    right: THIN_BORDER,
                  },
                  children: [
                    new Paragraph({
                      spacing: { after: 30 },
                      children: [
                        new TextRun({
                          text: kpi.label,
                          size: 16,
                          color: '6B675F',
                          font: 'Calibri',
                        }),
                      ],
                    }),
                    new Paragraph({
                      spacing: { after: 0 },
                      children: [
                        new TextRun({
                          text: kpi.value,
                          bold: true,
                          size: 22,
                          color: '1C1B18',
                          font: 'Calibri',
                        }),
                      ],
                    }),
                  ],
                })
            ),
          }),
        ],
      })
    );
  }

  // Tables
  if (docData.tables.length > 0) {
    docData.tables.forEach((tbl, idx) => {
      const headingLabel =
        tbl.title && tbl.title !== docData.pageTitle
          ? tbl.title
          : docData.tables.length === 1
            ? `Daftar Data (${tbl.rows.length} baris)`
            : `Tabel ${idx + 1} (${tbl.rows.length} baris)`;

      children.push(
        new Paragraph({
          spacing: { before: 220, after: 90 },
          keepNext: true,
          children: [
            new TextRun({
              text: headingLabel,
              bold: true,
              size: 22,
              color: '1C1B18',
              font: 'Calibri',
            }),
            new TextRun({
              text: `  ·  ${tbl.rows.length} entri`,
              size: 18,
              color: '6B675F',
              font: 'Calibri',
            }),
          ],
        }),
        buildWordTable(tbl, tbl.headers.length >= 7 ? 16 : 18)
      );
    });
  }

  // Non-table sections (rendered especially cleanly for non-table views or supplementary notes)
  const shouldIncludeSections =
    docData.tables.length === 0 || docData.sections.some((s) => s.bullets.length > 0 || s.paragraphs.length > 0);
  if (shouldIncludeSections && docData.sections.length > 0) {
    const sectionsToRender =
      docData.tables.length === 0 ? docData.sections : docData.sections.slice(0, 6);

    for (const sec of sectionsToRender) {
      if (
        sec.paragraphs.length === 0 &&
        sec.bullets.length === 0 &&
        sec.keyValues.length === 0
      ) {
        continue;
      }
      children.push(
        new Paragraph({
          spacing: { before: 200, after: 80 },
          keepNext: true,
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E7E5E0', space: 3 },
          },
          children: [
            new TextRun({
              text: sec.heading,
              bold: true,
              size: 22,
              color: '1C1B18',
              font: 'Calibri',
            }),
          ],
        })
      );

      for (const p of sec.paragraphs.slice(0, 12)) {
        children.push(
          new Paragraph({
            spacing: { before: 0, after: 80, line: 276 },
            children: [
              new TextRun({
                text: p,
                size: 19,
                color: '32302B',
                font: 'Calibri',
              }),
            ],
          })
        );
      }

      for (const b of sec.bullets.slice(0, 20)) {
        children.push(
          new Paragraph({
            spacing: { before: 0, after: 55, line: 260 },
            indent: { left: convertMillimetersToTwip(6) },
            children: [
              new TextRun({
                text: `•  ${b}`,
                size: 18,
                color: '32302B',
                font: 'Calibri',
              }),
            ],
          })
        );
      }
    }
  }

  // Signature & Verification Block
  const todayLabel = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  children.push(
    new Paragraph({
      spacing: { before: 280, after: 60 },
      children: [new TextRun({ text: '', size: 16 })],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  spacing: { after: 600 },
                  children: [
                    new TextRun({
                      text: 'Mengetahui,\nKepala Sekolah / Pimpinan Unit',
                      size: 18,
                      color: '4A4740',
                      font: 'Calibri',
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: '_______________________________',
                      size: 18,
                      color: '1C1B18',
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { after: 600 },
                  children: [
                    new TextRun({
                      text: `Depok, ${todayLabel}\n${docData.roleLabel}`,
                      size: 18,
                      color: '4A4740',
                      font: 'Calibri',
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({
                      text: docData.printedBy || '_______________________________',
                      bold: Boolean(docData.printedBy),
                      size: 18,
                      color: '1C1B18',
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  const wordDoc = new Document({
    creator: docData.schoolName,
    title: `${docData.pageTitle} - ${docData.schoolName}`,
    description: `Ekspor A4 (${orientation}) Portal Sekolah`,
    sections: [
      {
        properties: {
          page: {
            size: {
              width: isLandscape ? a4Long : a4Short,
              height: isLandscape ? a4Short : a4Long,
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: convertMillimetersToTwip(15),
              right: convertMillimetersToTwip(14),
              bottom: convertMillimetersToTwip(15),
              left: convertMillimetersToTwip(14),
              header: convertMillimetersToTwip(8),
              footer: convertMillimetersToTwip(8),
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E7E5E0', space: 4 },
                },
                children: [
                  new TextRun({
                    text: `${docData.schoolName} · ${docData.pageTitle} · TA ${docData.academicYear} (${docData.semester})`,
                    size: 15,
                    color: '6B675F',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                border: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'E7E5E0', space: 4 },
                },
                children: [
                  new TextRun({
                    text: `${docData.confidentialityNotice}   |   Halaman `,
                    size: 14,
                    color: '6B675F',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 14,
                    bold: true,
                    color: '4A4740',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    text: ' dari ',
                    size: 14,
                    color: '6B675F',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 14,
                    bold: true,
                    color: '4A4740',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${slugifyFilename(docData.pageTitle)}-A4-${orientation}-${dateStamp}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
