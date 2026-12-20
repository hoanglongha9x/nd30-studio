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

export function makeTableBlock(
  headers: string[] = ['STT', 'Nội dung', 'Ghi chú'],
  rows: string[][] = [['1', '', '']],
  caption?: string,
  alignments?: TableAlignment[]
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
  return {
    id: makeBlockId('tbl'),
    type: 'table',
    caption,
    headers: normHeaders,
    rows: normRows,
    alignments: normAligns,
  };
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
