import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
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
import type { ND30Document } from '../types/nd30';
import { formatND30Date } from './nd30Auditor.ts';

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

/**
 * Centered crisp horizontal rule paragraph matching Decree 30 line proportions
 * inside a table cell without relying on underscore characters.
 */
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
        size: 6, // 0.75pt solid black rule
        space: 1,
        color: '000000',
      },
    },
    children: [makeRun('', { sizePt: 1 })],
  });
}

/**
 * Builds an OOXML Document compliant with Appendix I of Decree 30/2020/NĐ-CP.
 * Exported directly so both browser download (`exportDocx`) and Node XML verification tests can reuse it.
 */
export function buildDocxDocument(doc: ND30Document): Document {
  const isCongVan = doc.docType === 'cong-van';
  const leftColWidth = Math.round(CONTENT_WIDTH_TWIP * 0.43); // ~4023 twips
  const rightColWidth = CONTENT_WIDTH_TWIP - leftColWidth; // ~5332 twips

  const footerLeftWidth = Math.round(CONTENT_WIDTH_TWIP * 0.48); // ~4490 twips
  const footerRightWidth = CONTENT_WIDTH_TWIP - footerLeftWidth; // ~4865 twips

  // Header 2-column borderless table (Cơ quan ban hành | Quốc hiệu & Tiêu ngữ, then Số/Trích yếu | Địa danh ngày tháng)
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
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 240 },
                children: [
                  makeRun((doc.parentAgency || '').toUpperCase(), { sizePt: 12 }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0, line: 240 },
                children: [
                  makeRun((doc.issuingAgency || '').toUpperCase(), {
                    sizePt: 12,
                    bold: true,
                  }),
                ],
              }),
              // Decree 30 rule under issuing agency: ~1/3 to 1/2 width of agency name
              makeCenteredRule(Math.round(leftColWidth * 0.28), 80),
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
              // Decree 30 rule under Tiêu ngữ: equal to text width (~60% of 57% col = ~3200 twips)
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

  // Optional title block for non-Công văn documents (Thông báo, Tờ trình, Quyết định, Giấy mời)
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
                doc.docType === 'quyet-dinh' && doc.issuerAuthority?.trim() ? 140 : 200
              ),
            ]
          : []),
        ...(doc.docType === 'quyet-dinh' && doc.issuerAuthority?.trim()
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
    const labelCol = 1600; // ~28mm
    const listCol = 4200; // ~74mm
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

  // Body paragraphs: 1.27cm first-line indent, 6pt spacing after, justified
  // Special Decree 30 rules for Quyết định (italic Căn cứ/Theo đề nghị, centered bold QUYẾT ĐỊNH:, bold Điều <n>.)
  const isQD = doc.docType === 'quyet-dinh';
  const bodyParagraphs = doc.paragraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .map((text) => {
      if (isQD && /^QUYẾT ĐỊNH:?$/i.test(text)) {
        return new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: {
            before: 120,
            after: 120,
            line: 280,
          },
          children: [makeRun('QUYẾT ĐỊNH:', { sizePt: 13, bold: true })],
        });
      }

      const isBasis = isQD && /^(Căn cứ|Theo đề nghị)\s+/i.test(text);
      const dieuMatch = isQD ? text.match(/^(Điều\s+\d+\.)\s*([\s\S]*)$/) : null;

      return new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: {
          firstLine: FIRST_LINE_INDENT_TWIP, // 1.27cm = 720 twips
        },
        spacing: {
          before: 0,
          after: PARA_SPACING_AFTER_TWIP, // 6pt = 120 twips
          line: 300, // 1.25x comfortable Decree 30 line spacing
        },
        children: dieuMatch
          ? [
              makeRun(dieuMatch[1], { sizePt: 13, bold: true }),
              makeRun(dieuMatch[2] ? ` ${dieuMatch[2]}` : '', { sizePt: 13 }),
            ]
          : [makeRun(text, { sizePt: 13, italics: isBasis })],
      });
    });

  // Footer block: 2-column borderless table (Nơi nhận | Chữ ký với 5 dòng trống đóng dấu)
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
        children: [
          // Left column: Nơi nhận (heading 12pt bold italic, items 11pt)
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
          // Right column: Quyền hạn ký + Chức vụ + 5 dòng trống đóng dấu + Họ tên người ký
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
            size: 26, // 13pt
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

  // Page footer contact note (matching bottom line in the sample PDF)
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
    description:
      'Văn bản hành chính chuẩn Phụ lục I Nghị định 30/2020/NĐ-CP',
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FAMILY,
            size: 26, // 13pt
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
          titlePage: true, // <w:titlePg/>: hide page number on page 1 per Decree 30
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
          ...bodyParagraphs,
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

/**
 * Generates and downloads a real OOXML `.docx` file in the browser.
 */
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
