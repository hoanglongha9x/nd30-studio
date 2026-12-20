import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type { ContentBlock, ND30Document, TableAlignment } from '../types/nd30.ts';
import { formatND30Date } from './nd30Auditor.ts';
import { inferColumnAlignment, isMajorHeadingLine } from './blocks.ts';
import { dataUrlToUint8Array, getLogoDimensionsPx96 } from './logoHelper.ts';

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
  color: 'FFFFFF',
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
  size: 4, // 0.5pt crisp black border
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
    size: (options.sizePt ?? 13) * 2, // OOXML half-points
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

/**
 * Computes proportional column widths summing exactly to `CONTENT_WIDTH_TWIP`
 * (STT columns narrower, main content columns wider).
 */
function computeTableColumnWidths(headers: string[]): number[] {
  const weights = headers.map((raw) => {
    const h = raw.trim().toLowerCase();
    if (/^(stt|tt|số tt)$/.test(h)) return 0.7;
    if (/^(đvt|đơn vị tính|sl|số lượng)$/.test(h)) return 1.1;
    if (/thời gian|ngày|mã/.test(h)) return 1.6;
    if (/số tiền|thành tiền|kinh phí|đơn giá|dự toán|chi phí/.test(h)) return 1.8;
    return 2.8;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const widths = weights.map((w) => Math.floor((w / totalWeight) * CONTENT_WIDTH_TWIP));
  const diff = CONTENT_WIDTH_TWIP - widths.reduce((a, b) => a + b, 0);
  if (widths.length > 0) widths[widths.length - 1] += diff;
  return widths;
}

function buildContentTableElements(
  block: Extract<ContentBlock, { type: 'table' }>
): (Paragraph | Table)[] {
  const elements: (Paragraph | Table)[] = [];
  if (block.caption?.trim()) {
    elements.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        keepNext: true, // Keep table caption glued to the table below
        spacing: { before: 140, after: 80, line: 260 },
        children: [makeRun(block.caption.trim(), { sizePt: 12, bold: true, italics: true })],
      })
    );
  }

  const colWidths = computeTableColumnWidths(block.headers);
  const cellFontSize = block.headers.length > 5 ? 11 : 12;

  const headerRow = new TableRow({
    tableHeader: true, // Repeat header row when table breaks across pages
    cantSplit: true,
    children: block.headers.map(
      (header, cIdx) =>
        new TableCell({
          width: { size: colWidths[cIdx], type: WidthType.DXA },
          borders: DATA_CELL_BORDERS,
          margins: DATA_CELL_MARGINS,
          verticalAlign: VerticalAlign.CENTER,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0, line: 240 },
              children: [makeRun(header || '', { sizePt: cellFontSize, bold: true })],
            }),
          ],
        })
    ),
  });

  const dataRows = block.rows.map(
    (row) =>
      new TableRow({
        cantSplit: true, // Prevent awkward row splits across pages
        children: block.headers.map((header, cIdx) => {
          const align = block.alignments?.[cIdx] ?? inferColumnAlignment(header);
          return new TableCell({
            width: { size: colWidths[cIdx], type: WidthType.DXA },
            borders: DATA_CELL_BORDERS,
            margins: DATA_CELL_MARGINS,
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: toDocxAlignment(align),
                spacing: { before: 0, after: 0, line: 240 },
                children: [makeRun(row[cIdx] ?? '', { sizePt: cellFontSize })],
              }),
            ],
          });
        }),
      })
  );

  elements.push(
    new Table({
      width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
      columnWidths: colWidths,
      layout: TableLayoutType.FIXED,
      borders: DATA_TABLE_BORDERS,
      rows: [headerRow, ...dataRows],
    }),
    new Paragraph({
      spacing: { before: 0, after: 100, line: 100 },
      children: [makeRun('', { sizePt: 4 })],
    })
  );

  return elements;
}

/**
 * Builds an OOXML Document compliant with Appendix I of Decree 30/2020/NĐ-CP.
 * Supports real structured administrative tables (`tableHeader: true`, `cantSplit: true`),
 * bold major section headings (`I.`, `II.`, `PHẦN`, `MỤC`), and Quyết định rules.
 */
export function buildDocxDocument(doc: ND30Document): Document {
  const isCongVan = doc.docType === 'cong-van';
  const isQD = doc.docType === 'quyet-dinh';
  const leftColWidth = Math.round(CONTENT_WIDTH_TWIP * 0.43);
  const rightColWidth = CONTENT_WIDTH_TWIP - leftColWidth;

  const footerLeftWidth = Math.round(CONTENT_WIDTH_TWIP * 0.48);
  const footerRightWidth = CONTENT_WIDTH_TWIP - footerLeftWidth;

  const activeLogo = doc.logo?.enabled && doc.logo.dataUrl ? doc.logo : undefined;
  const makeLogoRun = (maxWidthPx?: number): ImageRun | null => {
    if (!activeLogo) return null;
    const raw = getLogoDimensionsPx96(activeLogo);
    const scale = maxWidthPx && raw.width > maxWidthPx ? maxWidthPx / raw.width : 1;
    return new ImageRun({
      type: 'png',
      data: dataUrlToUint8Array(activeLogo.dataUrl),
      transformation: {
        width: Math.max(1, Math.round(raw.width * scale)),
        height: Math.max(1, Math.round(raw.height * scale)),
      },
    });
  };

  // top-left logo sits in the body right ABOVE headerTable (never in Page Header)
  const topLeftLogoBlock: Paragraph[] =
    activeLogo?.position === 'top-left'
      ? [
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { before: 0, after: 120, line: 120 },
            children: [makeLogoRun(Math.round(CONTENT_WIDTH_TWIP / 15))!],
          }),
        ]
      : [];

  // Build left header cell content depending on logo position
  const buildAgencyParagraphs = (sizePt = 12): Paragraph[] => [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20, line: 240 },
      children: [makeRun((doc.parentAgency || '').toUpperCase(), { sizePt })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0, line: 240 },
      children: [
        makeRun((doc.issuingAgency || '').toUpperCase(), {
          sizePt,
          bold: true,
        }),
      ],
    }),
    makeCenteredRule(Math.round(leftColWidth * 0.24), 80),
  ];

  const leftHeaderChildren: (Paragraph | Table)[] = [];
  if (activeLogo?.position === 'above-org') {
    leftHeaderChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 80, line: 120 },
        children: [makeLogoRun(Math.round((leftColWidth * 0.85) / 15))!],
      }),
      ...buildAgencyParagraphs(12)
    );
  } else if (activeLogo?.position === 'left-of-org') {
    const logoColTwip = Math.round(leftColWidth * 0.34);
    const orgColTwip = leftColWidth - logoColTwip;
    leftHeaderChildren.push(
      new Table({
        width: { size: leftColWidth, type: WidthType.DXA },
        columnWidths: [logoColTwip, orgColTwip],
        layout: TableLayoutType.FIXED,
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: logoColTwip, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: { top: 0, bottom: 0, left: 0, right: 60 },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: 120 },
                    children: [makeLogoRun(Math.round((logoColTwip * 0.92) / 15))!],
                  }),
                ],
              }),
              new TableCell({
                width: { size: orgColTwip, type: WidthType.DXA },
                borders: NO_CELL_BORDERS,
                margins: ZERO_CELL_MARGINS,
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 20, line: 230 },
                    children: [makeRun((doc.parentAgency || '').toUpperCase(), { sizePt: 11 })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0, line: 230 },
                    children: [
                      makeRun((doc.issuingAgency || '').toUpperCase(), {
                        sizePt: 11,
                        bold: true,
                      }),
                    ],
                  }),
                  makeCenteredRule(Math.round(orgColTwip * 0.25), 60),
                ],
              }),
            ],
          }),
        ],
      })
    );
  } else {
    leftHeaderChildren.push(...buildAgencyParagraphs(12));
  }

  const headerRowVerticalAlign =
    activeLogo?.position === 'above-org'
      ? VerticalAlign.BOTTOM
      : activeLogo?.position === 'left-of-org'
        ? VerticalAlign.CENTER
        : VerticalAlign.TOP;

  const headerTable = new Table({
    width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
    columnWidths: [leftColWidth, rightColWidth],
    layout: TableLayoutType.FIXED,
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: leftColWidth, type: WidthType.DXA },
            borders: NO_CELL_BORDERS,
            margins: ZERO_CELL_MARGINS,
            verticalAlign: headerRowVerticalAlign,
            children: leftHeaderChildren,
          }),
          new TableCell({
            width: { size: rightColWidth, type: WidthType.DXA },
            borders: NO_CELL_BORDERS,
            margins: ZERO_CELL_MARGINS,
            verticalAlign: headerRowVerticalAlign,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [
                  makeRun(
                    (
                      doc.nationalMottoTop ||
                      'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM'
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
      new TableRow({
        children: [
          new TableCell({
            width: { size: leftColWidth, type: WidthType.DXA },
            borders: NO_CELL_BORDERS,
            margins: { top: 80, bottom: 0, left: 0, right: 60 },
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: isCongVan ? 60 : 0, line: 260 },
                children: [makeRun(`Số: ${doc.docNumber || ''}`, { sizePt: 13 })],
              }),
              ...(isCongVan && doc.subject.trim()
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 60, line: 250 },
                      children: [makeRun(doc.subject.trim(), { sizePt: 12 })],
                    }),
                  ]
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
                  makeRun(formatND30Date(doc), { sizePt: 13, italics: true }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const titleBlock: Paragraph[] = !isCongVan
    ? [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 280, after: 60, line: 260 },
          children: [
            makeRun((doc.docTitle || '').toUpperCase(), {
              sizePt: 14,
              bold: true,
            }),
          ],
        }),
        ...(doc.subject.trim()
          ? [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0, line: 260 },
                children: [makeRun(doc.subject.trim(), { sizePt: 13, bold: true })],
              }),
              makeCenteredRule(
                Math.round(CONTENT_WIDTH_TWIP * 0.34),
                isQD && doc.issuerAuthority?.trim() ? 140 : 200
              ),
            ]
          : []),
        ...(isQD && doc.issuerAuthority?.trim()
          ? [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 120, line: 260 },
                children: [
                  makeRun(doc.issuerAuthority.trim().toUpperCase(), {
                    sizePt: 13,
                    bold: true,
                  }),
                ],
              }),
            ]
          : []),
      ]
    : [];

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

  // Body elements: strictly inline sequential order (no floating tables)
  const bodyElements: (Paragraph | Table)[] = [];
  for (let bIdx = 0; bIdx < doc.blocks.length; bIdx++) {
    const block = doc.blocks[bIdx];
    if (block.type === 'table') {
      bodyElements.push(...buildContentTableElements(block));
      continue;
    }

    const nextBlock = doc.blocks[bIdx + 1];
    const followedByTable = nextBlock?.type === 'table';

    const lines = block.content
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    for (let lIdx = 0; lIdx < lines.length; lIdx++) {
      const text = lines[lIdx];
      const isLastLineBeforeTable =
        followedByTable && lIdx === lines.length - 1 && text.endsWith(':');

      if (isQD && /^QUYẾT ĐỊNH:?$/i.test(text)) {
        bodyElements.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { before: 120, after: 120, line: 280 },
            children: [makeRun('QUYẾT ĐỊNH:', { sizePt: 13, bold: true })],
          })
        );
        continue;
      }

      const isBasis = isQD && /^(Căn cứ|Theo đề nghị)\s+/i.test(text);
      const isHeading = isMajorHeadingLine(text);
      const dieuMatch = isQD ? text.match(/^(Điều\s+\d+\.)\s*([\s\S]*)$/) : null;

      bodyElements.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          keepNext: isLastLineBeforeTable || (followedByTable && isHeading && lIdx === lines.length - 1),
          indent: {
            firstLine:
              isHeading && /^PHẦN\s/i.test(text) ? 0 : FIRST_LINE_INDENT_TWIP,
          },
          spacing: {
            before: isHeading ? 120 : 0,
            after: PARA_SPACING_AFTER_TWIP,
            line: 300,
          },
          children: dieuMatch
            ? [
                makeRun(dieuMatch[1], { sizePt: 13, bold: true }),
                makeRun(dieuMatch[2] ? ` ${dieuMatch[2]}` : '', { sizePt: 13 }),
              ]
            : [makeRun(text, { sizePt: 13, italics: isBasis, bold: isHeading })],
        })
      );
    }
  }

  // Footer signature block: 2-column borderless table (Nơi nhận | Chữ ký với 5 dòng trống)
  const ccItems = doc.ccList.map((c) => c.trim()).filter(Boolean);
  const blankSignatureLines: Paragraph[] = Array.from({ length: 5 }).map(
    () =>
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0, line: 280 },
        children: [makeRun('', { sizePt: 13 })],
      })
  );

  const footerBlockTable = new Table({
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
            children: [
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
            ],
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
              ...blankSignatureLines,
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
            ],
          }),
        ],
      }),
    ],
  });

  // Decree 30 page numbering: centered PAGE field in header, hidden on page 1 (<w:titlePg/>)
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
    title: `${doc.docNumber} - ${doc.subject}`,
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
          ...topLeftLogoBlock,
          headerTable,
          ...titleBlock,
          ...recipientElements,
          ...bodyElements,
          new Paragraph({
            spacing: { before: 160, after: 0, line: 100 },
            children: [makeRun('', { sizePt: 4 })],
          }),
          footerBlockTable,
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
  const safeName = (doc.docNumber || 'van-ban-nd30').replace(/[^\w\-]+/g, '_');
  a.download = `${safeName}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
