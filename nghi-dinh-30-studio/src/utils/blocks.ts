import type {
  ContentBlock,
  LineStyleOverride,
  ND30Document,
  TableAlignment,
  TableCellData,
} from '../types/nd30.ts';

let seq = 0;

export const TWIPS_PER_MM = 56.6929;
export const MIN_COLUMN_WIDTH_PCT = 8;

export function makeBlockId(prefix: 'txt' | 'tbl'): string {
  seq++;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function mmToTwips(mm: number): number {
  return Math.round(mm * 56.69);
}

export function twipsToMm(twips: number): number {
  return +(twips / TWIPS_PER_MM).toFixed(1);
}

export function makeTextBlock(
  content = '',
  lineStyles?: Record<number, LineStyleOverride>
): ContentBlock {
  return {
    id: makeBlockId('txt'),
    type: 'text',
    content,
    lineStyles: lineStyles ? { ...lineStyles } : undefined,
  };
}

export function makeTableCell(
  text = '',
  options?: Omit<TableCellData, 'text'>
): TableCellData {
  return {
    text,
    ...(options?.colSpan && options.colSpan > 1 ? { colSpan: options.colSpan } : {}),
    ...(options?.rowSpan && options.rowSpan > 1 ? { rowSpan: options.rowSpan } : {}),
    ...(options?.mergedInto ? { mergedInto: true } : {}),
    ...(options?.bold !== undefined ? { bold: options.bold } : {}),
    ...(options?.italic !== undefined ? { italic: options.italic } : {}),
    ...(options?.align ? { align: options.align } : {}),
  };
}

export function inferColumnAlignment(header: string): TableAlignment {
  const h = header.trim().toLowerCase();
  if (/^(stt|tt|số tt|mã|ngày|thời gian|buổi|ca|năm|số lượng|sl)$/.test(h)) {
    return 'center';
  }
  if (
    /số tiền|thành tiền|đơn giá|kinh phí|dự toán|chi phí|tổng cộng|tổng tiền|ngân sách|vnđ|đồng/.test(
      h
    )
  ) {
    return 'right';
  }
  return 'left';
}

export function evenColumnWidths(colCount: number): number[] {
  const safe = Math.max(1, colCount);
  const base = Math.floor((100 / safe) * 10) / 10;
  const arr = Array.from({ length: safe }, () => base);
  const sum = arr.reduce((a, b) => a + b, 0);
  arr[safe - 1] = +(arr[safe - 1] + (100 - sum)).toFixed(1);
  return arr;
}

export function normalizeColumnWidths(
  widths: number[] | undefined,
  colCount: number
): number[] {
  const safe = Math.max(1, colCount);
  if (!widths || widths.length === 0) return evenColumnWidths(safe);
  const minPct = safe * MIN_COLUMN_WIDTH_PCT <= 100 ? MIN_COLUMN_WIDTH_PCT : 100 / safe;
  const raw = Array.from({ length: safe }, (_, i) => {
    const v = widths[i];
    return typeof v === 'number' && isFinite(v) && v > 0 ? v : 100 / safe;
  });
  const total = raw.reduce((a, b) => a + b, 0) || 1;
  const scaled = raw.map((v) => Math.max(minPct, (v / total) * 100));
  const scaledSum = scaled.reduce((a, b) => a + b, 0) || 1;
  const out = scaled.map((v) => +((v / scaledSum) * 100).toFixed(1));
  const diff = +(100 - out.reduce((a, b) => a + b, 0)).toFixed(1);
  out[safe - 1] = +(out[safe - 1] + diff).toFixed(1);
  return out;
}

export function resizeAdjacentColumns(
  widths: number[],
  colIndex: number,
  deltaPct: number,
  minPct = MIN_COLUMN_WIDTH_PCT
): number[] {
  if (colIndex < 0 || colIndex >= widths.length - 1) return widths;
  const copy = [...widths];
  const pairSum = copy[colIndex] + copy[colIndex + 1];
  const effectiveMin = Math.min(minPct, pairSum / 2);
  let nextLeft = copy[colIndex] + deltaPct;
  nextLeft = Math.max(effectiveMin, Math.min(pairSum - effectiveMin, nextLeft));
  const nextRight = pairSum - nextLeft;
  copy[colIndex] = +nextLeft.toFixed(1);
  copy[colIndex + 1] = +nextRight.toFixed(1);
  return copy;
}

export function cloneTableRows(rows: TableCellData[][]): TableCellData[][] {
  return rows.map((r) => r.map((c) => ({ ...c })));
}

export function getTableColCount(rows: TableCellData[][]): number {
  if (rows.length === 0) return 0;
  return Math.max(...rows.map((r) => r.length));
}

export function makeTableBlockFromCells(
  rows: TableCellData[][],
  options?: {
    caption?: string;
    hasHeaderRow?: boolean;
    columnWidths?: number[];
    rowHeights?: number[];
    bordered?: boolean;
  }
): Extract<ContentBlock, { type: 'table' }> {
  const rowCount = Math.max(1, rows.length);
  const colCount = Math.max(1, getTableColCount(rows));
  const normRows: TableCellData[][] = Array.from({ length: rowCount }, (_, r) =>
    Array.from({ length: colCount }, (_, c) => {
      const cell = rows[r]?.[c];
      return cell ? { ...cell } : makeTextCell('');
    })
  );
  const normHeights = options?.rowHeights
    ? Array.from({ length: rowCount }, (_, i) => {
        const h = options.rowHeights![i];
        return typeof h === 'number' && h > 0 ? +h.toFixed(1) : 0;
      })
    : undefined;

  return {
    id: makeBlockId('tbl'),
    type: 'table',
    caption: options?.caption,
    rows: normRows,
    hasHeaderRow: options?.hasHeaderRow ?? false,
    columnWidths: options?.columnWidths
      ? normalizeColumnWidths(options.columnWidths, colCount)
      : undefined,
    rowHeights: normHeights,
    bordered: options?.bordered ?? true,
  };
}

function makeTextCell(text: string): TableCellData {
  return { text };
}

/**
 * Convenience helper creating a standard administrative table with a bold centered header row.
 */
export function makeTableBlock(
  headers: string[] = ['STT', 'Nội dung', 'Ghi chú'],
  dataRows: string[][] = [['1', '', '']],
  caption?: string,
  alignments?: TableAlignment[],
  options?: {
    hasHeaderRow?: boolean;
    columnWidths?: number[];
    rowHeights?: number[];
    bordered?: boolean;
  }
): Extract<ContentBlock, { type: 'table' }> {
  const colCount = Math.max(1, headers.length);
  const colAligns = Array.from(
    { length: colCount },
    (_, i) => alignments?.[i] ?? inferColumnAlignment(headers[i] ?? '')
  );

  const headerCells: TableCellData[] = Array.from({ length: colCount }, (_, c) => ({
    text: headers[c] ?? '',
    bold: true,
    align: 'center',
  }));

  const bodyCells: TableCellData[][] = dataRows.map((row) =>
    Array.from({ length: colCount }, (_, c) => ({
      text: row[c] ?? '',
      align: colAligns[c],
    }))
  );

  return makeTableBlockFromCells([headerCells, ...bodyCells], {
    caption,
    hasHeaderRow: options?.hasHeaderRow ?? true,
    columnWidths: options?.columnWidths,
    rowHeights: options?.rowHeights,
    bordered: options?.bordered,
  });
}

// ---------------------------------------------------------------------------
// Cell merge / split operations
// ---------------------------------------------------------------------------

export function canMergeRight(
  rows: TableCellData[][],
  r: number,
  c: number
): boolean {
  const cell = rows[r]?.[c];
  if (!cell || cell.mergedInto) return false;
  const colSpan = cell.colSpan ?? 1;
  const rowSpan = cell.rowSpan ?? 1;
  const nextCol = c + colSpan;
  const right = rows[r]?.[nextCol];
  if (!right || right.mergedInto) return false;
  return (right.rowSpan ?? 1) === rowSpan;
}

export function mergeCellRight(
  rows: TableCellData[][],
  r: number,
  c: number
): TableCellData[][] {
  if (!canMergeRight(rows, r, c)) return rows;
  const next = cloneTableRows(rows);
  const origin = next[r][c];
  const colSpan = origin.colSpan ?? 1;
  const rowSpan = origin.rowSpan ?? 1;
  const nextCol = c + colSpan;
  const right = next[r][nextCol];
  const rightColSpan = right.colSpan ?? 1;

  const combinedText = [origin.text, right.text]
    .filter((s) => s.trim().length > 0)
    .join('\n');

  origin.text = combinedText;
  origin.colSpan = colSpan + rightColSpan;

  for (let rr = r; rr < r + rowSpan; rr++) {
    for (let cc = nextCol; cc < nextCol + rightColSpan; cc++) {
      if (next[rr]?.[cc]) {
        next[rr][cc] = { text: '', mergedInto: true };
      }
    }
  }
  return next;
}

export function canMergeDown(
  rows: TableCellData[][],
  r: number,
  c: number
): boolean {
  const cell = rows[r]?.[c];
  if (!cell || cell.mergedInto) return false;
  const colSpan = cell.colSpan ?? 1;
  const rowSpan = cell.rowSpan ?? 1;
  const nextRow = r + rowSpan;
  const below = rows[nextRow]?.[c];
  if (!below || below.mergedInto) return false;
  return (below.colSpan ?? 1) === colSpan;
}

export function mergeCellDown(
  rows: TableCellData[][],
  r: number,
  c: number
): TableCellData[][] {
  if (!canMergeDown(rows, r, c)) return rows;
  const next = cloneTableRows(rows);
  const origin = next[r][c];
  const colSpan = origin.colSpan ?? 1;
  const rowSpan = origin.rowSpan ?? 1;
  const nextRow = r + rowSpan;
  const below = next[nextRow][c];
  const belowRowSpan = below.rowSpan ?? 1;

  const combinedText = [origin.text, below.text]
    .filter((s) => s.trim().length > 0)
    .join('\n');

  origin.text = combinedText;
  origin.rowSpan = rowSpan + belowRowSpan;

  for (let rr = nextRow; rr < nextRow + belowRowSpan; rr++) {
    for (let cc = c; cc < c + colSpan; cc++) {
      if (next[rr]?.[cc]) {
        next[rr][cc] = { text: '', mergedInto: true };
      }
    }
  }
  return next;
}

export function splitCell(
  rows: TableCellData[][],
  r: number,
  c: number
): TableCellData[][] {
  const cell = rows[r]?.[c];
  if (!cell || cell.mergedInto) return rows;
  const colSpan = cell.colSpan ?? 1;
  const rowSpan = cell.rowSpan ?? 1;
  if (colSpan <= 1 && rowSpan <= 1) return rows;

  const next = cloneTableRows(rows);
  const origin = next[r][c];
  delete origin.colSpan;
  delete origin.rowSpan;

  for (let rr = r; rr < r + rowSpan; rr++) {
    for (let cc = c; cc < c + colSpan; cc++) {
      if (rr === r && cc === c) continue;
      if (next[rr]?.[cc]) {
        next[rr][cc] = {
          text: '',
          align: origin.align,
          bold: origin.bold,
          italic: origin.italic,
        };
      }
    }
  }
  return next;
}

// ---------------------------------------------------------------------------
// Cursor split, table insert, reorder, normalize
// ---------------------------------------------------------------------------

export function findLineSplitBoundary(content: string, cursorPos: number): number {
  const safeCursor = Math.max(0, Math.min(cursorPos, content.length));
  if (safeCursor === 0) return 0;
  if (safeCursor === content.length) return content.length;
  if (content[safeCursor - 1] === '\n') return safeCursor;
  if (content[safeCursor] === '\n') return safeCursor + 1;
  const nextNl = content.indexOf('\n', safeCursor);
  return nextNl !== -1 ? nextNl + 1 : content.length;
}

export function insertTableAtCursor(
  blocks: ContentBlock[],
  blockIndex: number,
  cursorPos: number,
  newTable?: Extract<ContentBlock, { type: 'table' }>
): { blocks: ContentBlock[]; tableId: string } {
  const table =
    newTable ??
    makeTableBlock(
      ['STT', 'Nội dung', 'Thời gian / Ghi chú'],
      [
        ['1', '', ''],
        ['2', '', ''],
      ]
    );

  const target = blocks[blockIndex];
  if (!target || target.type !== 'text') {
    const next = [...blocks];
    next.splice(blockIndex + 1, 0, table);
    return { blocks: next, tableId: table.id };
  }

  const splitAt = findLineSplitBoundary(target.content, cursorPos);
  const before = target.content.slice(0, splitAt).replace(/\n+$/, '');
  const after = target.content.slice(splitAt).replace(/^\n+/, '');

  const replacements: ContentBlock[] = [];
  if (before.trim().length > 0) replacements.push(makeTextBlock(before));
  replacements.push(table);
  if (after.trim().length > 0) replacements.push(makeTextBlock(after));

  const next = [...blocks];
  next.splice(blockIndex, 1, ...replacements);
  return { blocks: next, tableId: table.id };
}

export function splitTextBlockAtCursor(
  blocks: ContentBlock[],
  blockIndex: number,
  cursorPos: number
): ContentBlock[] {
  const target = blocks[blockIndex];
  if (!target || target.type !== 'text') return blocks;

  const splitAt = findLineSplitBoundary(target.content, cursorPos);
  const before = target.content.slice(0, splitAt).replace(/\n+$/, '');
  const after = target.content.slice(splitAt).replace(/^\n+/, '');
  if (!before.trim() || !after.trim()) return blocks;

  const next = [...blocks];
  next.splice(blockIndex, 1, makeTextBlock(before), makeTextBlock(after));
  return next;
}

export function removeBlockAndNormalize(
  blocks: ContentBlock[],
  blockIndex: number
): ContentBlock[] {
  if (blocks.length <= 1) return blocks;
  return mergeAdjacentTextBlocks(blocks.filter((_, i) => i !== blockIndex));
}

export function reorderBlocksAndNormalize(
  blocks: ContentBlock[],
  fromIndex: number,
  toIndex: number
): ContentBlock[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length
  ) {
    return blocks;
  }
  const copy = [...blocks];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return mergeAdjacentTextBlocks(copy);
}

export function mergeAdjacentTextBlocks(blocks: ContentBlock[]): ContentBlock[] {
  const out: ContentBlock[] = [];
  for (const block of blocks) {
    if (block.type === 'text') {
      const prev = out[out.length - 1];
      if (prev && prev.type === 'text') {
        const prevLineCount = prev.content.trim().length > 0 ? prev.content.split('\n').length : 0;
        prev.content = [prev.content, block.content]
          .filter((s) => s.trim().length > 0)
          .join('\n');
        if (block.lineStyles) {
          const mergedStyles: Record<number, LineStyleOverride> = {
            ...(prev.lineStyles || {}),
          };
          for (const [k, v] of Object.entries(block.lineStyles)) {
            mergedStyles[prevLineCount + Number(k)] = v;
          }
          prev.lineStyles = mergedStyles;
        }
        continue;
      }
      out.push({
        ...block,
        lineStyles: block.lineStyles ? { ...block.lineStyles } : undefined,
      });
    } else {
      out.push({
        ...block,
        rows: cloneTableRows(block.rows),
        columnWidths: block.columnWidths ? [...block.columnWidths] : undefined,
        rowHeights: block.rowHeights ? [...block.rowHeights] : undefined,
        bordered: block.bordered ?? true,
        hasHeaderRow: block.hasHeaderRow ?? false,
      });
    }
  }
  return out.length > 0 ? out : [makeTextBlock('')];
}

export interface TextLineRef {
  blockIndex: number;
  lineIndex: number;
  text: string;
}

export function getTextLineRefs(blocks: ContentBlock[]): TextLineRef[] {
  const refs: TextLineRef[] = [];
  blocks.forEach((block, blockIndex) => {
    if (block.type !== 'text') return;
    block.content.split('\n').forEach((raw, lineIndex) => {
      if (raw.trim().length > 0) refs.push({ blockIndex, lineIndex, text: raw });
    });
  });
  return refs;
}

export function getParagraphLines(blocks: ContentBlock[]): string[] {
  return getTextLineRefs(blocks).map((r) => r.text.trim());
}

export function updateTextLineAtGlobalIndex(
  blocks: ContentBlock[],
  globalIndex: number,
  nextValue: string
): ContentBlock[] {
  const refs = getTextLineRefs(blocks);
  const target = refs[globalIndex];
  if (!target) return blocks;

  return blocks.map((block, bIdx) => {
    if (bIdx !== target.blockIndex || block.type !== 'text') return block;
    const lines = block.content.split('\n');
    lines[target.lineIndex] = nextValue;
    return { ...block, content: lines.join('\n') };
  });
}

export function getTableBlocks(
  blocks: ContentBlock[]
): Extract<ContentBlock, { type: 'table' }>[] {
  return blocks.filter(
    (b): b is Extract<ContentBlock, { type: 'table' }> => b.type === 'table'
  );
}

export function isMajorHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return /^(?:(?:[IVXLC]+)\.\s+|PHẦN\s+\S|MỤC\s+\S)/i.test(trimmed);
}

export function resolveLineFormat(
  line: string,
  isQD: boolean,
  override?: LineStyleOverride
): { bold: boolean; italic: boolean; isSectionHeading: boolean } {
  const trimmed = line.trim();
  const isSectionHeading = isMajorHeadingLine(trimmed);
  if (override && override !== 'auto') {
    return {
      bold: override === 'bold' || override === 'bold-italic',
      italic: override === 'italic' || override === 'bold-italic',
      isSectionHeading,
    };
  }
  const isBasis = isQD && /^(Căn cứ|Theo đề nghị)\s+/i.test(trimmed);
  return {
    bold: isSectionHeading,
    italic: isBasis,
    isSectionHeading,
  };
}

export const INFORMAL_TIME_REGEX = /(?<![a-zA-Z0-9._%+\-/])(\d{1,2})h(\d{2})?(?![a-zA-Z0-9_%+\-/])(?!\.\w)/gi;

export function findInformalTimes(text: string): { match: string; standard: string }[] {
  const hits: { match: string; standard: string }[] = [];
  const re = new RegExp(INFORMAL_TIME_REGEX.source, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const hour = parseInt(m[1], 10);
    const min = m[2] !== undefined ? parseInt(m[2], 10) : 0;
    if (isNaN(hour) || hour < 0 || hour > 23 || isNaN(min) || min < 0 || min > 59) continue;
    const hh = hour < 10 ? `0${hour}` : `${hour}`;
    const mm = min < 10 ? `0${min}` : `${min}`;
    hits.push({ match: m[0], standard: `${hh} giờ ${mm} phút` });
  }
  return hits;
}

export function standardizeTimeFormat(text: string): string {
  return text.replace(INFORMAL_TIME_REGEX, (full, hStr: string, mStr?: string) => {
    const hour = parseInt(hStr, 10);
    const min = mStr !== undefined ? parseInt(mStr, 10) : 0;
    if (isNaN(hour) || hour < 0 || hour > 23 || isNaN(min) || min < 0 || min > 59) return full;
    const hh = hour < 10 ? `0${hour}` : `${hour}`;
    const mm = min < 10 ? `0${min}` : `${min}`;
    return `${hh} giờ ${mm} phút`;
  });
}

/**
 * Safely migrates legacy saved drafts (paragraphs: string[] or table headers/rows: string[][])
 * to the unified ContentBlock schema with TableCellData[][].
 */
export function migrateLegacyDocument(
  raw: Partial<ND30Document> & {
    paragraphs?: string[];
    blocks?: unknown[];
    logo?: unknown;
  }
): ND30Document {
  let blocks: ContentBlock[];
  if (Array.isArray(raw.blocks) && raw.blocks.length > 0) {
    const converted: ContentBlock[] = raw.blocks.map((b) => {
      const obj = b as Record<string, unknown>;
      if (obj.type === 'table') {
        // Legacy table shape: { headers: string[], rows: string[][], alignments?: TableAlignment[] }
        if (Array.isArray(obj.headers)) {
          const headers = obj.headers as string[];
          const dataRows = Array.isArray(obj.rows) ? (obj.rows as string[][]) : [];
          const aligns = Array.isArray(obj.alignments)
            ? (obj.alignments as TableAlignment[])
            : undefined;
          return makeTableBlock(headers, dataRows, obj.caption as string | undefined, aligns, {
            columnWidths: obj.columnWidths as number[] | undefined,
            rowHeights: obj.rowHeights as number[] | undefined,
            bordered: obj.bordered as boolean | undefined,
          });
        }
        // Unified TableCellData[][] shape
        const rows = Array.isArray(obj.rows) ? (obj.rows as TableCellData[][]) : [[{ text: '' }]];
        return makeTableBlockFromCells(rows, {
          caption: obj.caption as string | undefined,
          hasHeaderRow: obj.hasHeaderRow as boolean | undefined,
          columnWidths: obj.columnWidths as number[] | undefined,
          rowHeights: obj.rowHeights as number[] | undefined,
          bordered: obj.bordered as boolean | undefined,
        });
      }
      return {
        id: (obj.id as string) || makeBlockId('txt'),
        type: 'text',
        content: typeof obj.content === 'string' ? obj.content : '',
        lineStyles: obj.lineStyles as Record<number, LineStyleOverride> | undefined,
      };
    });
    blocks = mergeAdjacentTextBlocks(converted);
  } else if (Array.isArray(raw.paragraphs) && raw.paragraphs.length > 0) {
    blocks = [makeTextBlock(raw.paragraphs.join('\n'))];
  } else {
    blocks = [makeTextBlock('')];
  }

  return {
    id: raw.id || `doc-${Date.now()}`,
    docType: raw.docType || 'cong-van',
    nationalMottoTop: raw.nationalMottoTop ?? 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
    nationalMottoBottom: raw.nationalMottoBottom ?? 'Độc lập - Tự do - Hạnh phúc',
    parentAgency: raw.parentAgency ?? '',
    issuingAgency: raw.issuingAgency ?? '',
    docNumber: raw.docNumber ?? '',
    location: raw.location ?? '',
    day: raw.day ?? '',
    month: raw.month ?? '',
    year: raw.year ?? '',
    docTitle: raw.docTitle ?? '',
    issuerAuthority: raw.issuerAuthority,
    subject: raw.subject ?? '',
    subjectBold: raw.subjectBold,
    subjectSubtitle: raw.subjectSubtitle,
    showSubjectLine: raw.showSubjectLine,
    recipients: Array.isArray(raw.recipients) ? raw.recipients : [],
    blocks,
    ccList: Array.isArray(raw.ccList) ? raw.ccList : [],
    signerAuthority: raw.signerAuthority ?? '',
    signerTitle: raw.signerTitle ?? '',
    signerName: raw.signerName ?? '',
    contactNote: raw.contactNote ?? '',
    updatedAt: raw.updatedAt || new Date().toISOString(),
    physicalMeta: raw.physicalMeta,
  };
}
