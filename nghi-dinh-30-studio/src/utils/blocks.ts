import type {
  ContentBlock,
  ND30Document,
  TableAlignment,
} from '../types/nd30.ts';

let seq = 0;

export function makeBlockId(prefix: 'txt' | 'tbl'): string {
  seq++;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function makeTextBlock(content = ''): ContentBlock {
  return { id: makeBlockId('txt'), type: 'text', content };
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

export const TWIPS_PER_MM = 56.6929;
export const MIN_COLUMN_WIDTH_PCT = 8;

export function mmToTwips(mm: number): number {
  return Math.round(mm * 56.69);
}

export function twipsToMm(twips: number): number {
  return +(twips / TWIPS_PER_MM).toFixed(1);
}

/**
 * Generates equal column width percentages summing to exactly 100.
 */
export function evenColumnWidths(colCount: number): number[] {
  const safe = Math.max(1, colCount);
  const base = Math.floor((100 / safe) * 10) / 10;
  const arr = Array.from({ length: safe }, () => base);
  const sum = arr.reduce((a, b) => a + b, 0);
  arr[safe - 1] = +(arr[safe - 1] + (100 - sum)).toFixed(1);
  return arr;
}

/**
 * Normalizes column width percentages so count matches `colCount`,
 * every column is >= MIN_COLUMN_WIDTH_PCT (8%), and sum equals 100.
 */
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

/**
 * Resizes column `colIndex` by `deltaPct` while compensating column `colIndex + 1`,
 * keeping both columns >= minPct (8%) and preserving total sum of 100%.
 */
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

export function makeTableBlock(
  headers: string[] = ['STT', 'Nội dung', 'Ghi chú'],
  rows: string[][] = [['1', '', '']],
  caption?: string,
  alignments?: TableAlignment[],
  options?: {
    columnWidths?: number[];
    rowHeights?: number[];
    bordered?: boolean;
  }
): ContentBlock {
  const colCount = Math.max(1, headers.length);
  const normHeaders = Array.from({ length: colCount }, (_, i) => headers[i] ?? '');
  const normRows = rows.map((row) =>
    Array.from({ length: colCount }, (_, i) => row[i] ?? '')
  );
  const normAligns = Array.from(
    { length: colCount },
    (_, i) => alignments?.[i] ?? inferColumnAlignment(normHeaders[i])
  );
  const totalRows = 1 + normRows.length;
  const normHeights = options?.rowHeights
    ? Array.from({ length: totalRows }, (_, i) => {
        const h = options.rowHeights![i];
        return typeof h === 'number' && h > 0 ? +h.toFixed(1) : 0;
      })
    : undefined;

  return {
    id: makeBlockId('tbl'),
    type: 'table',
    caption,
    headers: normHeaders,
    rows: normRows,
    alignments: normAligns,
    columnWidths: options?.columnWidths
      ? normalizeColumnWidths(options.columnWidths, colCount)
      : undefined,
    rowHeights: normHeights,
    bordered: options?.bordered ?? true,
  };
}

export function findLineSplitBoundary(content: string, cursorPos: number): number {
  const safeCursor = Math.max(0, Math.min(cursorPos, content.length));
  if (safeCursor === 0) return 0;
  if (safeCursor === content.length) return content.length;

  // If already right on a newline boundary
  if (content[safeCursor - 1] === '\n') return safeCursor;
  if (content[safeCursor] === '\n') return safeCursor + 1;

  // Snap to the end of the line where the cursor currently sits
  const nextNl = content.indexOf('\n', safeCursor);
  if (nextNl !== -1) return nextNl + 1;
  return content.length;
}

/**
 * Splits a text block at the nearest line boundary around `cursorPos`
 * and inserts a new table block right between the before/after text segments.
 */
export function insertTableAtCursor(
  blocks: ContentBlock[],
  blockIndex: number,
  cursorPos: number,
  newTable?: Extract<ContentBlock, { type: 'table' }>
): { blocks: ContentBlock[]; tableId: string } {
  const table =
    newTable ??
    (makeTableBlock(
      ['STT', 'Nội dung', 'Thời gian / Ghi chú'],
      [
        ['1', '', ''],
        ['2', '', ''],
      ]
    ) as Extract<ContentBlock, { type: 'table' }>);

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

/**
 * Splits a text block into two distinct text blocks at the nearest line boundary
 * around `cursorPos` (without merging them back together immediately).
 */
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

/**
 * Removes a block by index and normalizes adjacent text blocks back into one block.
 */
export function removeBlockAndNormalize(
  blocks: ContentBlock[],
  blockIndex: number
): ContentBlock[] {
  if (blocks.length <= 1) return blocks;
  const filtered = blocks.filter((_, i) => i !== blockIndex);
  return mergeAdjacentTextBlocks(filtered);
}

/**
 * Moves a block from `fromIndex` to `toIndex` and normalizes adjacent text blocks.
 */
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

/**
 * Merges adjacent `text` blocks into a single multi-line block so the editor
 * stays compact and never splits consecutive lines into tiny separate boxes.
 */
export function mergeAdjacentTextBlocks(blocks: ContentBlock[]): ContentBlock[] {
  const out: ContentBlock[] = [];
  for (const block of blocks) {
    if (block.type === 'text') {
      const prev = out[out.length - 1];
      if (prev && prev.type === 'text') {
        prev.content = [prev.content, block.content]
          .filter((s) => s.trim().length > 0)
          .join('\n');
        continue;
      }
      out.push({ ...block });
    } else {
      out.push({
        ...block,
        headers: [...block.headers],
        rows: block.rows.map((r) => [...r]),
        alignments: block.alignments
          ? [...block.alignments]
          : block.headers.map(inferColumnAlignment),
        columnWidths: block.columnWidths ? [...block.columnWidths] : undefined,
        rowHeights: block.rowHeights ? [...block.rowHeights] : undefined,
        bordered: block.bordered ?? true,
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

/**
 * Flattens all non-empty text lines across `text` blocks (preserving order).
 */
export function getTextLineRefs(blocks: ContentBlock[]): TextLineRef[] {
  const refs: TextLineRef[] = [];
  blocks.forEach((block, blockIndex) => {
    if (block.type !== 'text') return;
    const lines = block.content.split('\n');
    lines.forEach((raw, lineIndex) => {
      if (raw.trim().length > 0) {
        refs.push({ blockIndex, lineIndex, text: raw });
      }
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

/**
 * Detects major administrative section headings to auto-bold in Preview & OOXML `.docx`:
 * e.g. "I. MỤC ĐÍCH, YÊU CẦU", "II. NỘI DUNG", "PHẦN I", "MỤC 1."
 */
export function isMajorHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return /^(?:(?:[IVXLC]+)\.\s+|PHẦN\s+\S|MỤC\s+\S)/i.test(trimmed);
}

/**
 * Normalizes informal Vietnamese time expressions into standard Decree 30 format:
 *   7h30  -> 07 giờ 30 phút
 *   8h00  -> 08 giờ 00 phút
 *   23h00 -> 23 giờ 00 phút
 *   8h    -> 08 giờ 00 phút
 */
export const INFORMAL_TIME_REGEX = /(?<![a-zA-Z0-9._%+\-/])(\d{1,2})h(\d{2})?(?![a-zA-Z0-9_%+\-/])(?!\.\w)/gi;

export function findInformalTimes(text: string): { match: string; standard: string }[] {
  const hits: { match: string; standard: string }[] = [];
  const re = new RegExp(INFORMAL_TIME_REGEX.source, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const hour = parseInt(m[1], 10);
    const min = m[2] !== undefined ? parseInt(m[2], 10) : 0;
    if (isNaN(hour) || hour < 0 || hour > 23 || isNaN(min) || min < 0 || min > 59) {
      continue;
    }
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
    if (isNaN(hour) || hour < 0 || hour > 23 || isNaN(min) || min < 0 || min > 59) {
      return full;
    }
    const hh = hour < 10 ? `0${hour}` : `${hour}`;
    const mm = min < 10 ? `0${min}` : `${min}`;
    return `${hh} giờ ${mm} phút`;
  });
}

/**
 * Safely migrates legacy saved drafts (which used `paragraphs: string[]`) to `blocks: ContentBlock[]`.
 */
export function migrateLegacyDocument(raw: Partial<ND30Document> & { paragraphs?: string[] }): ND30Document {
  let blocks: ContentBlock[];
  if (Array.isArray(raw.blocks) && raw.blocks.length > 0) {
    blocks = mergeAdjacentTextBlocks(raw.blocks);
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
