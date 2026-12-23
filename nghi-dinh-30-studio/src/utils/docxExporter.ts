import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalMergeType,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type { ContentBlock, ND30Document, TableAlignment } from '../types/nd30.ts';
import { formatND30Date } from './nd30Auditor.ts';
import {
  getTableColCount,
  mmToTwips,
  normalizeColumnWidths,
  resolveLineFormat,
} from './blocks.ts';

const FONT_FAMILY = 'Times New Roman';

// Exact Decree 30/2020/NĐ-CP Appendix I measurements (in twips)
const A4_WIDTH_TWIP = convertMillimetersToTwip(210); // ~11906
const A4_HEIGHT_TWIP = convertMillimetersToTwip(297); // ~16838
const MARGIN_TOP_TWIP = convertMillimetersToTwip(20); // ~1134
const MARGIN_BOTTOM_TWIP = convertMillimetersToTwip(20); // ~1134
const MARGIN_LEFT_TWIP = convertMillimetersToTwip(30); // ~1701
const MARGIN_RIGHT_TWIP = convertMillimetersToTwip(15); // ~850
const CONTENT_WIDTH_TWIP = A4_WIDTH_TWIP - MARGIN_LEFT_TWIP - MARGIN_RIGHT_TWIP; // ~9355 (165mm)

const FIRST_LINE_INDENT_TWIP = convertMillimetersToTwip(12.7); // 720 twips = 1.27cm
const PARA_SPACING_AFTER_TWIP = 120; // 6pt = 120 twips

const NONE_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'auto',
};

const NO_BORDERS = {
  top: NONE_BORDER,
  bottom: NONE_BORDER,
  left: NONE_BORDER,
  right: NONE_BORDER,
  insideHorizontal: NONE_BORDER,
  insideVertical: NONE_BORDER,
};

const NO_CELL_BORDERS = {
  top: NONE_BORDER,
  bottom: NONE_BORDER,
  left: NONE_BORDER,
  right: NONE_BORDER,
};

const THIN_BLACK_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '000000',
};

const DATA_TABLE_BORDERS = {
  top: THIN_BLACK_BORDER,
  bottom: THIN_BLACK_BORDER,
  left: THIN_BLACK_BORDER,
  right: THIN_BLACK_BORDER,
  insideHorizontal: THIN_BLACK_BORDER,
  insideVertical: THIN_BLACK_BORDER,
};

const DATA_CELL_BORDERS = {
  top: THIN_BLACK_BORDER,
  bottom: THIN_BLACK_BORDER,
  left: THIN_BLACK_BORDER,
  right: THIN_BLACK_BORDER,
};

const DATA_CELL_MARGINS = {
  top: 80,
  bottom: 80,
  left: 100,
  right: 100,
};

const ZERO_CELL_MARGINS = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
};

function makeRun(
  text: string,
  options: {
    sizePt?: number;
    bold?: boolean;
    italics?: boolean;
  } = {}
): TextRun {
  return new TextRun({
    text,
    font: FONT_FAMILY,
    size: (options.sizePt ?? 13) * 2,
    bold: options.bold ?? false,
    italics: options.italics ?? false,
    color: '000000',
  });
}

function makeCenteredRule(sideIndentTwip: number, spaceAfterTwip = 0): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    indent: {
      left: sideIndentTwip,
      right: sideIndentTwip,
    },
    spacing: {
      before: 0,
      after: spaceAfterTwip,
      line: 120,
    },
    border: {
      bottom: {
        style: BorderStyle.SINGLE,
        size: 6,
        space: 1,
        color: '000000',
      },
    },
    children: [makeRun('', { sizePt: 1 })],
  });
}

function toDocxAlignment(align: TableAlignment) {
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  return AlignmentType.LEFT;
}

function computeTableColumnWidths(colCount: number, percentWidths?: number[]): number[] {
  const pcts = normalizeColumnWidths(percentWidths, colCount);
  const widths = pcts.map((pct) => Math.floor((pct / 100) * CONTENT_WIDTH_TWIP));
  const diff = CONTENT_WIDTH_TWIP - widths.reduce((a, b) => a + b, 0);
  if (widths.length > 0) widths[widths.length - 1] += diff;
  return widths;
}

function makeMultilineCellParagraphs(
  text: string,
  options: {
    sizePt: number;
    bold?: boolean;
    italics?: boolean;
    alignment: (typeof AlignmentType)[keyof typeof AlignmentType];
  }
): Paragraph[] {
  const lines = text.split('\n');
  if (lines.length === 0) lines.push('');
  return lines.map(
    (line) =>
      new Paragraph({
        alignment: options.alignment,
        spacing: { before: 0, after: 0, line: 240 },
        children: [
          makeRun(line, {
            sizePt: options.sizePt,
            bold: options.bold,
            italics: options.italics,
          }),
        ],
      })
  );
}

/**
 * Exports a unified `TableBlock` with exact `colSpan` (`columnSpan`),
 * `rowSpan` (`VerticalMergeType.RESTART` / `CONTINUE`), exact per-cell bold/italic,
 * and `tableHeader: true` ONLY when `block.hasHeaderRow === true`.
 */
function buildContentTableElements(
  block: Extract<ContentBlock, { type: 'table' }>
): (Paragraph | Table)[] {
  const elements: (Paragraph | Table)[] = [];
  if (block.caption?.trim()) {
    elements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        keepNext: true,
        spacing: { before: 140, after: 80, line: 260 },
        children: [makeRun(block.caption.trim(), { sizePt: 12, bold: true, italics: true })],
      })
    );
  }

  const colCount = Math.max(1, getTableColCount(block.rows));
  const colWidths = computeTableColumnWidths(colCount, block.columnWidths);
  const cellFontSize = colCount > 5 ? 11 : 12;
  const isBordered = block.bordered !== false;
  const tableBorders = isBordered ? DATA_TABLE_BORDERS : NO_BORDERS;
  const cellBorders = isBordered ? DATA_CELL_BORDERS : NO_CELL_BORDERS;

  // Map every covered coordinate (r, c) to its vertical merge origin's columnSpan
  const vMergeContinueMap = new Map<string, number>();
  block.rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell.mergedInto) return;
      const rSpan = cell.rowSpan ?? 1;
      const cSpan = cell.colSpan ?? 1;
      if (rSpan > 1) {
        for (let rr = r + 1; rr < r + rSpan && rr < block.rows.length; rr++) {
          vMergeContinueMap.set(`${rr}:${c}`, cSpan);
        }
      }
    });
  });

  const docxRows = block.rows.map((row, rIdx) => {
    const rowHeightMm = block.rowHeights?.[rIdx] ?? 0;
    const isHeaderRow = rIdx === 0 && block.hasHeaderRow === true;
    const rowCells: TableCell[] = [];

    let c = 0;
    while (c < colCount) {
      const contSpan = vMergeContinueMap.get(`${rIdx}:${c}`);
      if (contSpan !== undefined) {
        const spanWidth = colWidths.slice(c, c + contSpan).reduce((a, b) => a + b, 0);
        rowCells.push(
          new TableCell({
            width: { size: spanWidth, type: WidthType.DXA },
            columnSpan: contSpan > 1 ? contSpan : undefined,
            verticalMerge: VerticalMergeType.CONTINUE,
            borders: cellBorders,
            margins: DATA_CELL_MARGINS,
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0, line: 240 },
                children: [makeRun('', { sizePt: cellFontSize })],
              }),
            ],
          })
        );
        c += contSpan;
        continue;
      }

      const cell = row[c];
      if (!cell || cell.mergedInto) {
        c++;
        continue;
      }

      const cSpan = Math.max(1, Math.min(cell.colSpan ?? 1, colCount - c));
      const rSpan = cell.rowSpan ?? 1;
      const spanWidth = colWidths.slice(c, c + cSpan).reduce((a, b) => a + b, 0);
      const align = cell.align ?? (isHeaderRow ? 'center' : 'left');

      rowCells.push(
        new TableCell({
          width: { size: spanWidth, type: WidthType.DXA },
          columnSpan: cSpan > 1 ? cSpan : undefined,
          verticalMerge: rSpan > 1 ? VerticalMergeType.RESTART : undefined,
          borders: cellBorders,
          margins: DATA_CELL_MARGINS,
          verticalAlign: isHeaderRow ? VerticalAlign.CENTER : VerticalAlign.TOP,
          children: makeMultilineCellParagraphs(cell.text ?? '', {
            sizePt: cellFontSize,
            bold: cell.bold === true,
            italics: cell.italic === true,
            alignment: toDocxAlignment(align),
          }),
        })
      );
      c += cSpan;
    }

    return new TableRow({
      tableHeader: isHeaderRow ? true : undefined,
      cantSplit: true,
      height:
        rowHeightMm > 0
          ? { value: mmToTwips(rowHeightMm), rule: HeightRule.ATLEAST }
          : undefined,
      children: rowCells,
    });
  });

  elements.push(
    new Table({
      width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
      columnWidths: colWidths,
      layout: TableLayoutType.FIXED,
      borders: tableBorders,
      rows: docxRows,
    }),
    new Paragraph({
      spacing: { before: 0, after: 100, line: 100 },
      children: [makeRun('', { sizePt: 4 })],
    })
  );

  return elements;
}

export function buildDocxDocument(doc: ND30Document): Document {
  const isCongVan = doc.docType === 'cong-van';
  const hasCenteredTitle = !isCongVan || doc.docTitle.trim().length > 0;
  const isQD = doc.docType === 'quyet-dinh';
  const hasDocNumber = doc.docNumber.trim().length > 0;
  const hasDate = Boolean(doc.location.trim() || doc.day.trim() || doc.month.trim() || doc.year.trim());
  const subjectIsBold = doc.subjectBold !== false;
  const showSubjectRule = Boolean(doc.showSubjectLine);

  const leftColWidth = Math.round(CONTENT_WIDTH_TWIP * 0.43);
  const rightColWidth = CONTENT_WIDTH_TWIP - leftColWidth;
  const footerLeftWidth = Math.round(CONTENT_WIDTH_TWIP * 0.48);
  const footerRightWidth = CONTENT_WIDTH_TWIP - footerLeftWidth;

  const headerRows: TableRow[] = [
    new TableRow({
      children: [
        new TableCell({
          width: { size: leftColWidth, type: WidthType.DXA },
          borders: NO_CELL_BORDERS,
          margins: ZERO_CELL_MARGINS,
          verticalAlign: VerticalAlign.TOP,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 20, line: 240 },
              children: [
                makeRun((doc.parentAgency || '').toUpperCase(), { sizePt: 12 }),
              ],
            }),
            ...(doc.issuingAgency.trim()
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: 240 },
                    children: [
                      makeRun(doc.issuingAgency.toUpperCase(), {
                        sizePt: 12,
                        bold: true,
                      }),
                    ],
                  }),
                  makeCenteredRule(Math.round(leftColWidth * 0.28), 80),
                ]
              : []),
          ],
        }),
        new TableCell({
          width: { size: rightColWidth, type: WidthType.DXA },
          borders: NO_CELL_BORDERS,
          margins: ZERO_CELL_MARGINS,
          verticalAlign: VerticalAlign.TOP,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 20, line: 240 },
              children: [
                makeRun(
                  (
                    doc.nationalMottoTop || 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM'
                  ).toUpperCase(),
                  { sizePt: 12, bold: true }
                ),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0, line: 240 },
              children: [
                makeRun(
                  doc.nationalMottoBottom || 'Độc lập - Tự do - Hạnh phúc',
                  { sizePt: 13, bold: true }
                ),
              ],
            }),
            makeCenteredRule(Math.round(rightColWidth * 0.19), 80),
          ],
        }),
      ],
    }),
  ];

  // Add Số / Date row ONLY when there's actually a document number, Công văn subject, or date
  if (hasDocNumber || (isCongVan && doc.subject.trim()) || hasDate) {
    headerRows.push(
      new TableRow({
        children: [
          new TableCell({
            width: { size: leftColWidth, type: WidthType.DXA },
            borders: NO_CELL_BORDERS,
            margins: { top: 80, bottom: 0, left: 0, right: 60 },
            verticalAlign: VerticalAlign.TOP,
            children: [
              ...(hasDocNumber
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 40, after: isCongVan ? 60 : 0, line: 260 },
                      children: [makeRun(`Số: ${doc.docNumber.trim()}`, { sizePt: 13 })],
                    }),
                  ]
                : []),
              ...(!hasCenteredTitle && doc.subject.trim()
                ? doc.subject
                    .trim()
                    .split('\n')
                    .map(
                      (line) =>
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { before: 0, after: 40, line: 250 },
                          children: [makeRun(line, { sizePt: 12, bold: subjectIsBold })],
                        })
                    )
                : []),
              ...(!hasCenteredTitle && !(doc.docNumber.trim() || doc.subject.trim())
                ? [new Paragraph({ children: [] })]
                : []),
              ...(hasCenteredTitle && !hasDocNumber
                ? [new Paragraph({ children: [] })]
                : []),
            ],
          }),
          new TableCell({
            width: { size: rightColWidth, type: WidthType.DXA },
            borders: NO_CELL_BORDERS,
            margins: { top: 80, bottom: 0, left: 60, right: 0 },
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 60, line: 260 },
                children: [
                  makeRun(hasDate ? formatND30Date(doc) : '', {
                    sizePt: 13,
                    italics: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  const headerTable = new Table({
    width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
    columnWidths: [leftColWidth, rightColWidth],
    layout: TableLayoutType.FIXED,
    borders: NO_BORDERS,
    rows: headerRows,
  });

  // Title, multi-line subject, optional italic subtitle, and optional rule (ONLY if showSubjectLine === true)
  const titleBlock: Paragraph[] = [];
  if (hasCenteredTitle) {
    if (doc.docTitle.trim()) {
      titleBlock.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 280, after: 60, line: 260 },
          children: [makeRun(doc.docTitle.trim().toUpperCase(), { sizePt: 14, bold: true })],
        })
      );
    }
    if (doc.subject.trim()) {
      for (const line of doc.subject.trim().split('\n')) {
        titleBlock.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40, line: 260 },
            children: [makeRun(line, { sizePt: 13, bold: subjectIsBold })],
          })
        );
      }
    }
    if (doc.subjectSubtitle?.trim()) {
      for (const line of doc.subjectSubtitle.trim().split('\n')) {
        titleBlock.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40, line: 260 },
            children: [makeRun(line, { sizePt: 13, italics: true, bold: false })],
          })
        );
      }
    }
    if (showSubjectRule) {
      titleBlock.push(
        makeCenteredRule(
          Math.round(CONTENT_WIDTH_TWIP * 0.34),
          isQD && doc.issuerAuthority?.trim() ? 140 : 200
        )
      );
    }
    if (isQD && doc.issuerAuthority?.trim()) {
      titleBlock.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 60, after: 120, line: 260 },
          children: [
            makeRun(doc.issuerAuthority.trim().toUpperCase(), {
              sizePt: 13,
              bold: true,
            }),
          ],
        })
      );
    }
  }

  // Kính gửi block
  const recipients = doc.recipients.map((r) => r.trim()).filter(Boolean);
  const recipientElements: (Paragraph | Table)[] = [];

  if (recipients.length === 1) {
    recipientElements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: isCongVan ? 240 : 100, after: 200, line: 280 },
        children: [makeRun(`Kính gửi: ${recipients[0]}`, { sizePt: 13 })],
      })
    );
  } else if (recipients.length > 1) {
    const labelCol = 1600;
    const listCol = 4200;
    const spacerLeft = Math.round((CONTENT_WIDTH_TWIP - labelCol - listCol) / 2);
    const spacerRight = CONTENT_WIDTH_TWIP - spacerLeft - labelCol - listCol;

    recipientElements.push(
      new Paragraph({
        spacing: { before: isCongVan ? 180 : 60, after: 0, line: 100 },
        children: [makeRun('', { sizePt: 4 })],
      }),
      new Table({
        width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
        columnWidths: [spacerLeft, labelCol, listCol, spacerRight],
        layout: TableLayoutType.FIXED,
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: spacerLeft, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: ZERO_CELL_MARGINS,
                children: [new Paragraph({ children: [] })],
              }),
              new TableCell({
                width: { size: labelCol, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: { top: 0, bottom: 0, left: 0, right: 80 },
                verticalAlign: VerticalAlign.TOP,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: { before: 0, after: 40, line: 280 },
                    children: [makeRun('Kính gửi:', { sizePt: 13 })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: listCol, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: ZERO_CELL_MARGINS,
                verticalAlign: VerticalAlign.TOP,
                children: recipients.map(
                  (r) =>
                    new Paragraph({
                      alignment: AlignmentType.LEFT,
                      spacing: { before: 0, after: 30, line: 280 },
                      children: [makeRun(`- ${r}`, { sizePt: 13 })],
                    })
                ),
              }),
              new TableCell({
                width: { size: spacerRight, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: ZERO_CELL_MARGINS,
                children: [new Paragraph({ children: [] })],
              }),
            ],
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 0, after: 140, line: 100 },
        children: [makeRun('', { sizePt: 4 })],
      })
    );
  } else {
    recipientElements.push(
      new Paragraph({
        spacing: { before: 120, after: 0, line: 100 },
        children: [makeRun('', { sizePt: 4 })],
      })
    );
  }

  // Body elements: strictly inline sequential order respecting per-line format overrides
  const bodyElements: (Paragraph | Table)[] = [];
  for (let bIdx = 0; bIdx < doc.blocks.length; bIdx++) {
    const block = doc.blocks[bIdx];
    if (block.type === 'table') {
      bodyElements.push(...buildContentTableElements(block));
      continue;
    }

    const nextBlock = doc.blocks[bIdx + 1];
    const followedByTable = nextBlock?.type === 'table';
    const rawLines = block.content.split('\n');
    const lastNonEmptyIdx = rawLines.reduce(
      (acc, l, idx) => (l.trim().length > 0 ? idx : acc),
      -1
    );

    rawLines.forEach((rawLine, lIdx) => {
      const text = rawLine.trim();
      if (!text) return;

      const override = block.lineStyles?.[lIdx];
      const isLastLineBeforeTable =
        followedByTable && lIdx === lastNonEmptyIdx && text.endsWith(':');

      if (isQD && /^QUYẾT ĐỊNH:?$/i.test(text) && (!override || override === 'auto')) {
        bodyElements.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { before: 120, after: 120, line: 280 },
            children: [makeRun('QUYẾT ĐỊNH:', { sizePt: 13, bold: true })],
          })
        );
        return;
      }

      const fmt = resolveLineFormat(text, isQD, override);
      const dieuMatch =
        isQD && (!override || override === 'auto')
          ? text.match(/^(Điều\s+\d+\.)\s*([\s\S]*)$/)
          : null;

      bodyElements.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          keepNext:
            isLastLineBeforeTable ||
            (followedByTable && fmt.isSectionHeading && lIdx === lastNonEmptyIdx),
          indent: {
            firstLine:
              fmt.isSectionHeading && /^PHẦN\s/i.test(text) ? 0 : FIRST_LINE_INDENT_TWIP,
          },
          spacing: {
            before: fmt.isSectionHeading && (!override || override === 'auto') ? 120 : 0,
            after: PARA_SPACING_AFTER_TWIP,
            line: 300,
          },
          children: dieuMatch
            ? [
                makeRun(dieuMatch[1], { sizePt: 13, bold: true }),
                makeRun(dieuMatch[2] ? ` ${dieuMatch[2]}` : '', { sizePt: 13 }),
              ]
            : [makeRun(text, { sizePt: 13, italics: fmt.italic, bold: fmt.bold })],
        })
      );
    });
  }

  // Footer signature block (only if Nơi nhận or Signer info present)
  const ccItems = doc.ccList.map((c) => c.trim()).filter(Boolean);
  const hasFooterBlock =
    ccItems.length > 0 || doc.signerTitle.trim().length > 0 || doc.signerName.trim().length > 0;

  const footerBlockElements: (Paragraph | Table)[] = [];
  if (hasFooterBlock) {
    const blankSignatureLines: Paragraph[] = Array.from({ length: 5 }).map(
      () =>
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0, line: 280 },
          children: [makeRun('', { sizePt: 13 })],
        })
    );

    footerBlockElements.push(
      new Paragraph({
        spacing: { before: 160, after: 0, line: 100 },
        children: [makeRun('', { sizePt: 4 })],
      }),
      new Table({
        width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
        columnWidths: [footerLeftWidth, footerRightWidth],
        layout: TableLayoutType.FIXED,
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: footerLeftWidth, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: { top: 240, bottom: 0, left: 0, right: 120 },
                verticalAlign: VerticalAlign.TOP,
                children:
                  ccItems.length > 0
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.LEFT,
                          spacing: { before: 0, after: 40, line: 240 },
                          children: [
                            makeRun('Nơi nhận:', {
                              sizePt: 12,
                              bold: true,
                              italics: true,
                            }),
                          ],
                        }),
                        ...ccItems.map(
                          (item) =>
                            new Paragraph({
                              alignment: AlignmentType.LEFT,
                              spacing: { before: 0, after: 20, line: 240 },
                              children: [makeRun(`- ${item}`, { sizePt: 11 })],
                            })
                        ),
                      ]
                    : [new Paragraph({ children: [] })],
              }),
              new TableCell({
                width: { size: footerRightWidth, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: { top: 240, bottom: 0, left: 120, right: 0 },
                verticalAlign: VerticalAlign.TOP,
                children: [
                  ...(doc.signerAuthority.trim()
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { before: 0, after: 20, line: 260 },
                          children: [
                            makeRun(doc.signerAuthority.trim().toUpperCase(), {
                              sizePt: 13,
                              bold: true,
                            }),
                          ],
                        }),
                      ]
                    : []),
                  ...(doc.signerTitle.trim()
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { before: 0, after: 0, line: 260 },
                          children: [
                            makeRun(doc.signerTitle.trim().toUpperCase(), {
                              sizePt: 13,
                              bold: true,
                            }),
                          ],
                        }),
                      ]
                    : []),
                  ...(doc.signerTitle.trim() || doc.signerName.trim()
                    ? blankSignatureLines
                    : []),
                  ...(doc.signerName.trim()
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { before: 0, after: 0, line: 260 },
                          children: [
                            makeRun(doc.signerName.trim(), {
                              sizePt: 13,
                              bold: true,
                            }),
                          ],
                        }),
                      ]
                    : []),
                  ...(!doc.signerTitle.trim() && !doc.signerName.trim()
                    ? [new Paragraph({ children: [] })]
                    : []),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  const defaultHeader = new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0, line: 240 },
        children: [
          new TextRun({
            children: [PageNumber.CURRENT],
            font: FONT_FAMILY,
            size: 26,
            color: '000000',
          }),
        ],
      }),
    ],
  });

  const firstPageHeader = new Header({
    children: [
      new Paragraph({
        spacing: { before: 0, after: 0, line: 120 },
        children: [],
      }),
    ],
  });

  const makeContactFooter = () =>
    new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 40, after: 0, line: 240 },
          border: {
            top: {
              style: BorderStyle.SINGLE,
              size: 4,
              space: 4,
              color: '000000',
            },
          },
          children: [makeRun(doc.contactNote.trim(), { sizePt: 11 })],
        }),
      ],
    });

  return new Document({
    creator: 'ND30 Studio',
    title: `${doc.docNumber} - ${doc.subject.replace(/\n/g, ' ')}`.trim(),
    description: 'Văn bản hành chính chuẩn Phụ lục I Nghị định 30/2020/NĐ-CP',
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FAMILY,
            size: 26,
            color: '000000',
          },
          paragraph: {
            spacing: {
              after: PARA_SPACING_AFTER_TWIP,
            },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: {
              width: A4_WIDTH_TWIP,
              height: A4_HEIGHT_TWIP,
            },
            margin: {
              top: MARGIN_TOP_TWIP,
              bottom: MARGIN_BOTTOM_TWIP,
              left: MARGIN_LEFT_TWIP,
              right: MARGIN_RIGHT_TWIP,
              header: convertMillimetersToTwip(10),
              footer: convertMillimetersToTwip(12),
            },
          },
        },
        headers: {
          default: defaultHeader,
          first: firstPageHeader,
        },
        footers: doc.contactNote.trim()
          ? { default: makeContactFooter(), first: makeContactFooter() }
          : undefined,
        children: [
          headerTable,
          ...titleBlock,
          ...recipientElements,
          ...bodyElements,
          ...footerBlockElements,
        ],
      },
    ],
  });
}

export async function exportDocx(doc: ND30Document): Promise<void> {
  const wordDoc = buildDocxDocument(doc);
  const blob = await Packer.toBlob(wordDoc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = (doc.docNumber || doc.docTitle || 'van-ban-nd30')
    .replace(/[^\w\-]+/g, '_')
    .slice(0, 60);
  a.download = `${safeName}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
