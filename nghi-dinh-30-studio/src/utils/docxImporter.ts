import JSZip from 'jszip';
import type {
  ContentBlock,
  DocType,
  DocxPhysicalMeta,
  ND30Document,
  TableAlignment,
} from '../types/nd30.ts';
import {
  inferColumnAlignment,
  makeTableBlock,
  makeTextBlock,
  mergeAdjacentTextBlocks,
  normalizeColumnWidths,
  twipsToMm,
} from './blocks.ts';

export interface DocxImportResult {
  doc: ND30Document;
  fileName: string;
  warnings: string[];
  stats: {
    tablesFound: number;
    contentTablesCount: number;
    paragraphsFound: number;
    hasFooterFile: boolean;
    hasHeaderFile: boolean;
  };
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function getAttr(tagAttrs: string, attrName: string): string | undefined {
  const escaped = attrName.replace(/[:]/g, '\\:');
  const re = new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*"([^"]*)"`);
  const m = tagAttrs.match(re);
  return m ? m[1] : undefined;
}

function extractParagraphText(pXml: string): string {
  // Strip any embedded drawing/picture/logo objects so header agency text stays pure Decree 30
  const cleanedXml = pXml
    .replace(/<w:drawing\b[\s\S]*?<\/w:drawing>/g, '')
    .replace(/<w:pict\b[\s\S]*?<\/w:pict>/g, '')
    .replace(/<w:object\b[\s\S]*?<\/w:object>/g, '');

  const hasNumPr = /<w:numPr(?:\s|>|\/)/.test(cleanedXml);
  const parts: string[] = [];

  const tokenRegex =
    /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab(?:\s[^>]*)?\/>|<w:br(?:\s[^>]*)?\/>|<w:cr(?:\s[^>]*)?\/>/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(cleanedXml)) !== null) {
    if (match[1] !== undefined) {
      parts.push(decodeXmlEntities(match[1]));
    } else if (match[0].startsWith('<w:tab')) {
      parts.push(' ');
    } else {
      parts.push('\n');
    }
  }

  const rawMerged = parts.join('').replace(/\u00A0/g, ' ');
  const cleanedLines = rawMerged
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, (m) => (m.length > 1 ? m : ' ')).trim());
  const text = cleanedLines.join('\n').trim();

  if (!text) return '';
  if (hasNumPr && !/^[-–•*]\s/.test(text) && !/^\d+[.)]\s/.test(text)) {
    return `- ${text}`;
  }
  return text;
}

function extractParagraphsFromFragment(xmlFragment: string): string[] {
  const result: string[] = [];
  const pRegex = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(xmlFragment)) !== null) {
    const text = extractParagraphText(m[1]);
    if (text.length > 0) result.push(text);
  }
  return result;
}

interface ParsedCell {
  lines: string[];
  align?: TableAlignment;
  widthTwip?: number;
}

interface ParsedTable {
  rows: ParsedCell[][];
  rowHeightsMm: number[];
  columnWidthsPct?: number[];
  bordered: boolean;
}

function extractRichTable(tblXml: string): ParsedTable {
  // 1. Read <w:tblGrid><w:gridCol w:w="..."/> for column widths
  let rawGridWidths: number[] = [];
  const tblGridMatch = tblXml.match(/<w:tblGrid\b[^>]*>([\s\S]*?)<\/w:tblGrid>/);
  if (tblGridMatch) {
    for (const gm of tblGridMatch[1].matchAll(/<w:gridCol\b([^/>]*)\/?>/g)) {
      const wAttr = getAttr(gm[1], 'w:w');
      const w = wAttr ? parseInt(wAttr, 10) : NaN;
      if (!isNaN(w) && w > 0) rawGridWidths.push(w);
    }
  }

  // 2. Detect borderless table from <w:tblBorders>
  let bordered = true;
  const tblBordersMatch = tblXml.match(/<w:tblBorders\b[^>]*>([\s\S]*?)<\/w:tblBorders>/);
  if (tblBordersMatch) {
    const bXml = tblBordersMatch[1];
    const borderVals = [...bXml.matchAll(/<w:(?:top|bottom|left|right|insideH|insideV)\b[^>]*w:val="([^"]+)"/g)].map(
      (m) => m[1].toLowerCase()
    );
    if (borderVals.length > 0 && borderVals.every((v) => v === 'none' || v === 'nil')) {
      bordered = false;
    }
  }

  // 3. Parse rows, <w:trHeight>, and cells (<w:tcW>, <w:jc>, multiline <w:p>)
  const rows: ParsedCell[][] = [];
  const rowHeightsMm: number[] = [];
  const trRegex = /<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(tblXml)) !== null) {
    const trXml = trMatch[1];
    const trHeightMatch = trXml.match(/<w:trHeight\b([^/>]*)\/?>/);
    const trValAttr = trHeightMatch ? getAttr(trHeightMatch[1], 'w:val') : undefined;
    const trTwip = trValAttr ? parseInt(trValAttr, 10) : 0;
    rowHeightsMm.push(!isNaN(trTwip) && trTwip > 0 ? twipsToMm(trTwip) : 0);

    const cells: ParsedCell[] = [];
    const tcRegex = /<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g;
    let tcMatch: RegExpExecArray | null;
    while ((tcMatch = tcRegex.exec(trXml)) !== null) {
      const cellXml = tcMatch[1];
      const lines = extractParagraphsFromFragment(cellXml);
      let align: TableAlignment | undefined;
      const jcMatch = cellXml.match(/<w:jc\b[^>]*w:val="([^"]+)"/i);
      if (jcMatch) {
        const val = jcMatch[1].toLowerCase();
        if (val === 'center') align = 'center';
        else if (val === 'right' || val === 'end') align = 'right';
        else if (val === 'left' || val === 'start') align = 'left';
      }
      const tcWMatch = cellXml.match(/<w:tcW\b([^/>]*)\/?>/);
      const tcWVal = tcWMatch ? getAttr(tcWMatch[1], 'w:w') : undefined;
      const widthTwip = tcWVal ? parseInt(tcWVal, 10) : undefined;
      cells.push({
        lines,
        align,
        widthTwip: widthTwip && !isNaN(widthTwip) && widthTwip > 0 ? widthTwip : undefined,
      });
    }
    if (cells.length > 0) rows.push(cells);
  }

  // Fallback column widths from first row <w:tcW> if <w:tblGrid> missing
  if (rawGridWidths.length === 0 && rows[0]) {
    const tcWs = rows[0].map((c) => c.widthTwip || 0);
    if (tcWs.every((w) => w > 0)) rawGridWidths = tcWs;
  }

  const colCount = rows.length > 0 ? Math.max(...rows.map((r) => r.length)) : 0;
  const columnWidthsPct =
    rawGridWidths.length > 0 && colCount > 0
      ? normalizeColumnWidths(rawGridWidths, colCount)
      : undefined;

  return { rows, rowHeightsMm, columnWidthsPct, bordered };
}

function extractTableMatrix(tblXml: string): string[][][] {
  return extractRichTable(tblXml).rows.map((row) => row.map((c) => c.lines));
}

interface BodyBlock {
  type: 'table' | 'paragraph';
  xml: string;
}

function parseTopLevelBlocks(bodyXml: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  let cursor = 0;

  const isValidPTag = (idx: number) => {
    if (idx === -1) return false;
    const ch = bodyXml[idx + 4];
    return ch === '>' || ch === ' ';
  };
  const isValidTblTag = (idx: number) => {
    if (idx === -1) return false;
    const ch = bodyXml[idx + 6];
    return ch === '>' || ch === ' ';
  };

  while (cursor < bodyXml.length) {
    let tblPos = bodyXml.indexOf('<w:tbl', cursor);
    while (tblPos !== -1 && !isValidTblTag(tblPos)) {
      tblPos = bodyXml.indexOf('<w:tbl', tblPos + 1);
    }

    let pPos = bodyXml.indexOf('<w:p', cursor);
    while (pPos !== -1 && !isValidPTag(pPos)) {
      pPos = bodyXml.indexOf('<w:p', pPos + 1);
    }

    if (tblPos === -1 && pPos === -1) break;

    if (tblPos !== -1 && (pPos === -1 || tblPos < pPos)) {
      let depth = 0;
      let scan = tblPos;
      let endIdx = -1;
      while (scan < bodyXml.length) {
        const openIdx = bodyXml.indexOf('<w:tbl', scan);
        const closeIdx = bodyXml.indexOf('</w:tbl>', scan);
        if (closeIdx === -1) break;

        if (openIdx !== -1 && openIdx < closeIdx && isValidTblTag(openIdx)) {
          depth++;
          scan = openIdx + 6;
        } else if (openIdx !== -1 && openIdx < closeIdx) {
          scan = openIdx + 6;
        } else {
          depth--;
          if (depth === 0) {
            endIdx = closeIdx + '</w:tbl>'.length;
            break;
          }
          scan = closeIdx + '</w:tbl>'.length;
        }
      }
      if (endIdx === -1) break;
      blocks.push({ type: 'table', xml: bodyXml.slice(tblPos, endIdx) });
      cursor = endIdx;
    } else {
      const closeIdx = bodyXml.indexOf('</w:p>', pPos);
      if (closeIdx === -1) break;
      const endIdx = closeIdx + '</w:p>'.length;
      blocks.push({ type: 'paragraph', xml: bodyXml.slice(pPos, endIdx) });
      cursor = endIdx;
    }
  }

  return blocks;
}

function hasPageField(xml: string): boolean {
  if (/<w:instrText[^>]*>[^<]*\bPAGE\b[^<]*<\/w:instrText>/i.test(xml)) return true;
  if (/<w:fldSimple[^>]*w:instr="[^"]*\bPAGE\b[^"]*"/i.test(xml)) return true;
  return false;
}

function isPageFieldCentered(xml: string): boolean {
  const pRegex = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(xml)) !== null) {
    const pXml = m[1];
    if (hasPageField(pXml) && /<w:jc[^>]*w:val="center"/i.test(pXml)) {
      return true;
    }
  }
  return false;
}

function resolveZipTarget(target: string): string {
  const cleaned = target.replace(/^\/+/, '');
  return cleaned.startsWith('word/') ? cleaned : `word/${cleaned}`;
}

function extractMostFrequent<T extends string | number>(counts: Map<T, number>): T | undefined {
  let bestKey: T | undefined;
  let bestCount = 0;
  for (const [k, v] of counts.entries()) {
    if (v > bestCount) {
      bestKey = k;
      bestCount = v;
    }
  }
  return bestKey;
}

async function inspectPhysicalMeta(
  zip: JSZip,
  documentXml: string,
  blocks: BodyBlock[],
  bodyParagraphIndices: number[]
): Promise<DocxPhysicalMeta> {
  const stylesFile = zip.file('word/styles.xml');
  const stylesXml = stylesFile ? await stylesFile.async('string') : '';

  const relsFile = zip.file('word/_rels/document.xml.rels');
  const relsXml = relsFile ? await relsFile.async('string') : '';

  const sectMatches = [...documentXml.matchAll(/<w:sectPr(?:\s[^>]*)?>([\s\S]*?)<\/w:sectPr>/g)];
  const sectXml = sectMatches.length > 0 ? sectMatches[sectMatches.length - 1][1] : '';

  let pageWidthTwip: number | undefined;
  let pageHeightTwip: number | undefined;
  const pgSzMatch = sectXml.match(/<w:pgSz\b([^/>]*)\/?>/);
  if (pgSzMatch) {
    const w = getAttr(pgSzMatch[1], 'w:w');
    const h = getAttr(pgSzMatch[1], 'w:h');
    if (w) pageWidthTwip = parseInt(w, 10);
    if (h) pageHeightTwip = parseInt(h, 10);
  }

  let marginTopTwip: number | undefined;
  let marginBottomTwip: number | undefined;
  let marginLeftTwip: number | undefined;
  let marginRightTwip: number | undefined;
  const pgMarMatch = sectXml.match(/<w:pgMar\b([^/>]*)\/?>/);
  if (pgMarMatch) {
    const mt = getAttr(pgMarMatch[1], 'w:top');
    const mb = getAttr(pgMarMatch[1], 'w:bottom');
    const ml = getAttr(pgMarMatch[1], 'w:left');
    const mr = getAttr(pgMarMatch[1], 'w:right');
    if (mt) marginTopTwip = parseInt(mt, 10);
    if (mb) marginBottomTwip = parseInt(mb, 10);
    if (ml) marginLeftTwip = parseInt(ml, 10);
    if (mr) marginRightTwip = parseInt(mr, 10);
  }

  const hasTitlePg = /<w:titlePg\b/.test(sectXml);

  const fontCounts = new Map<string, number>();
  const addFont = (name: string | undefined, weight = 1) => {
    if (!name) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    fontCounts.set(trimmed, (fontCounts.get(trimmed) || 0) + weight);
  };

  const docDefaultsMatch = stylesXml.match(/<w:docDefaults>([\s\S]*?)<\/w:docDefaults>/);
  const docDefaultsXml = docDefaultsMatch ? docDefaultsMatch[1] : '';
  const defaultFontMatch = docDefaultsXml.match(/<w:rFonts\b([^/>]*)\/?>/);
  if (defaultFontMatch) {
    addFont(
      getAttr(defaultFontMatch[1], 'w:ascii') ||
        getAttr(defaultFontMatch[1], 'w:hAnsi') ||
        getAttr(defaultFontMatch[1], 'w:cs'),
      1
    );
  }

  const runRegex = /<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g;
  const targetXmlForRuns =
    bodyParagraphIndices.length > 0
      ? bodyParagraphIndices.map((i) => blocks[i].xml).join('\n')
      : documentXml;

  let runMatch: RegExpExecArray | null;
  while ((runMatch = runRegex.exec(targetXmlForRuns)) !== null) {
    const rXml = runMatch[1];
    if (!/<w:t[\s>]/.test(rXml)) continue;
    const fMatch = rXml.match(/<w:rFonts\b([^/>]*)\/?>/);
    if (fMatch) {
      addFont(
        getAttr(fMatch[1], 'w:ascii') ||
          getAttr(fMatch[1], 'w:hAnsi') ||
          getAttr(fMatch[1], 'w:cs'),
        3
      );
    }
  }

  if (fontCounts.size === 0) {
    for (const fm of documentXml.matchAll(/<w:rFonts\b([^/>]*)\/?>/g)) {
      addFont(
        getAttr(fm[1], 'w:ascii') || getAttr(fm[1], 'w:hAnsi') || getAttr(fm[1], 'w:cs'),
        1
      );
    }
  }

  const detectedFonts = [...fontCounts.keys()];
  const primaryFont = extractMostFrequent(fontCounts);

  const sizeCounts = new Map<number, number>();
  const addSize = (val: string | undefined, weight = 1) => {
    if (!val) return;
    const n = parseInt(val, 10);
    if (!isNaN(n) && n >= 8 && n <= 96) {
      sizeCounts.set(n, (sizeCounts.get(n) || 0) + weight);
    }
  };

  for (const i of bodyParagraphIndices) {
    const pXml = blocks[i].xml;
    const textLen = extractParagraphText(pXml).length;
    if (textLen < 4) continue;
    for (const sm of pXml.matchAll(/<w:sz\b([^/>]*)\/?>/g)) {
      addSize(getAttr(sm[1], 'w:val'), Math.max(1, Math.min(20, Math.floor(textLen / 10))));
    }
  }

  if (sizeCounts.size === 0) {
    const defSz = docDefaultsXml.match(/<w:sz\b([^/>]*)\/?>/);
    if (defSz) addSize(getAttr(defSz[1], 'w:val'), 1);
  }
  if (sizeCounts.size === 0) {
    for (const sm of documentXml.matchAll(/<w:sz\b([^/>]*)\/?>/g)) {
      addSize(getAttr(sm[1], 'w:val'), 1);
    }
  }

  const bodyFontSizeHalfPt = extractMostFrequent(sizeCounts);

  const headerFilesChecked: string[] = [];
  const footerFilesChecked: string[] = [];
  let pageNumberInHeader = false;
  let pageNumberHeaderCentered = false;
  let pageNumberInFooter = false;

  const relRegex = /<Relationship\b([^>]*?)\s*\/?>/g;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relRegex.exec(relsXml)) !== null) {
    const type = getAttr(relMatch[1], 'Type') || '';
    const target = getAttr(relMatch[1], 'Target') || '';
    if (!target) continue;
    const resolved = resolveZipTarget(target);

    if (/\/header$/i.test(type)) {
      const f = zip.file(resolved);
      if (f) {
        headerFilesChecked.push(resolved);
        const hXml = await f.async('string');
        if (hasPageField(hXml)) {
          pageNumberInHeader = true;
          if (isPageFieldCentered(hXml)) pageNumberHeaderCentered = true;
        }
      }
    } else if (/\/footer$/i.test(type)) {
      const f = zip.file(resolved);
      if (f) {
        footerFilesChecked.push(resolved);
        const fXml = await f.async('string');
        if (hasPageField(fXml)) pageNumberInFooter = true;
      }
    }
  }

  return {
    pageWidthTwip,
    pageHeightTwip,
    marginTopTwip,
    marginBottomTwip,
    marginLeftTwip,
    marginRightTwip,
    detectedFonts,
    primaryFont,
    bodyFontSizeHalfPt,
    hasTitlePg,
    pageNumberInHeader,
    pageNumberHeaderCentered,
    pageNumberInFooter,
    headerFilesChecked,
    footerFilesChecked,
  };
}

function parseDateLine(line: string): {
  location?: string;
  day?: string;
  month?: string;
  year?: string;
} {
  const m = line.match(
    /^(.*?),\s*ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i
  );
  if (m) {
    return {
      location: m[1].trim(),
      day: m[2].trim(),
      month: m[3].trim(),
      year: m[4].trim(),
    };
  }
  const m2 = line.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (m2) {
    return { day: m2[1].trim(), month: m2[2].trim(), year: m2[3].trim() };
  }
  return {};
}

function detectDocType(title: string, docNumber: string): DocType {
  const t = title.toUpperCase();
  if (t.includes('THÔNG BÁO') || /\/TB-/i.test(docNumber)) return 'thong-bao';
  if (t.includes('TỜ TRÌNH') || /\/TTr-/i.test(docNumber)) return 'to-trinh';
  if (t.includes('KẾ HOẠCH') || /\/KH-/i.test(docNumber)) return 'ke-hoach';
  if (t.includes('QUYẾT ĐỊNH') || /\/QĐ-/i.test(docNumber)) return 'quyet-dinh';
  if (t.includes('GIẤY MỜI') || /\/GM-/i.test(docNumber)) return 'giay-moi';
  return 'cong-van';
}

function stripLeadingDash(value: string): string {
  return value.replace(/^[-–•]\s*/, '').trim();
}

export async function importDocxFromBuffer(
  data: ArrayBuffer | Uint8Array,
  fileName = 'van-ban.docx'
): Promise<DocxImportResult> {
  const zip = await JSZip.loadAsync(data);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('File không hợp lệ: không tìm thấy word/document.xml bên trong gói .docx.');
  }

  const documentXml = await docFile.async('string');
  const bodyMatch = documentXml.match(/<w:body(?:\s[^>]*)?>([\s\S]*?)<\/w:body>/);
  const bodyXml = bodyMatch ? bodyMatch[1] : documentXml;

  const blocks = parseTopLevelBlocks(bodyXml);
  const warnings: string[] = [];

  let nationalMottoTop = '';
  let nationalMottoBottom = '';
  let parentAgency = '';
  let issuingAgency = '';
  let docNumber = '';
  let location = '';
  let day = '';
  let month = '';
  let year = '';
  let docTitle = '';
  let issuerAuthority = '';
  let subject = '';
  const recipients: string[] = [];
  const rawBodyBlocks: ContentBlock[] = [];
  const bodyParagraphIndices: number[] = [];
  const ccList: string[] = [];
  let signerAuthority = '';
  let signerTitle = '';
  let signerName = '';
  let contactNote = '';

  const tableBlocks = blocks.filter((b) => b.type === 'table');
  let headerTableIndex = -1;
  let footerTableIndex = -1;
  let contentTablesCount = 0;

  // Header table near top (2 columns mentioning Quốc hiệu or Số:)
  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    if (block.type !== 'table') continue;
    const matrix = extractTableMatrix(block.xml);
    const colCount = matrix[0]?.length || 0;
    const flat = matrix.flat(2).join(' ');
    if (
      headerTableIndex === -1 &&
      idx <= 3 &&
      colCount === 2 &&
      (/CỘNG HÒA|Độc lập/i.test(flat) || /Số:\s*/i.test(flat))
    ) {
      headerTableIndex = idx;
      break;
    }
  }

  // Footer signature table from the end (last 2-column table containing Nơi nhận:)
  for (let idx = blocks.length - 1; idx >= 0; idx--) {
    if (idx === headerTableIndex) continue;
    const block = blocks[idx];
    if (block.type !== 'table') continue;
    const matrix = extractTableMatrix(block.xml);
    const colCount = matrix[0]?.length || 0;
    const flat = matrix.flat(2).join(' ');
    if (colCount === 2 && /Nơi nhận\s*:/i.test(flat)) {
      footerTableIndex = idx;
      break;
    }
  }

  let pendingCaption: string | undefined;

  const flushPendingCaptionAsText = () => {
    if (pendingCaption) {
      rawBodyBlocks.push(makeTextBlock(pendingCaption));
      pendingCaption = undefined;
    }
  };

  blocks.forEach((block, idx) => {
    if (block.type === 'table') {
      const richTable = extractRichTable(block.xml);
      const richMatrix = richTable.rows;
      const matrix = richMatrix.map((row) => row.map((c) => c.lines));

      if (idx === headerTableIndex) {
        const row0 = matrix[0] || [];
        const left0 = row0[0] || [];
        const right0 = row0[1] || [];
        if (left0.length >= 2) {
          parentAgency = left0[0];
          issuingAgency = left0[1];
        } else if (left0.length === 1) {
          issuingAgency = left0[0];
        }
        if (right0.length >= 2) {
          nationalMottoTop = right0[0];
          nationalMottoBottom = right0[1];
        } else if (right0.length === 1) {
          nationalMottoTop = right0[0];
        }

        const row1 = matrix[1];
        if (row1) {
          const left1 = row1[0] || [];
          const right1 = row1[1] || [];
          for (const line of left1) {
            if (/^Số\s*:/i.test(line)) {
              docNumber = line.replace(/^Số\s*:\s*/i, '').trim();
            } else if (!subject) {
              subject = line.trim();
            }
          }
          for (const line of right1) {
            const parsed = parseDateLine(line);
            if (parsed.year) {
              location = parsed.location || location;
              day = parsed.day || day;
              month = parsed.month || month;
              year = parsed.year || year;
            }
          }
        }
        return;
      }

      if (idx === footerTableIndex) {
        flushPendingCaptionAsText();
        const row = matrix[0] || [];
        const left = row[0] || [];
        const right = row[1] || [];

        for (const line of left) {
          if (/^Nơi nhận\s*:/i.test(line)) continue;
          ccList.push(stripLeadingDash(line));
        }

        const cleanRight = right.map((s) => s.trim()).filter(Boolean);
        if (cleanRight.length >= 3) {
          signerAuthority = cleanRight[0];
          signerTitle = cleanRight[1];
          signerName = cleanRight[cleanRight.length - 1];
        } else if (cleanRight.length === 2) {
          if (/^(KT|TL|TUQ|TM|Q)\.?\s/i.test(cleanRight[0])) {
            signerAuthority = cleanRight[0];
            signerTitle = cleanRight[1];
          } else {
            signerTitle = cleanRight[0];
            signerName = cleanRight[1];
          }
        } else if (cleanRight.length === 1) {
          signerTitle = cleanRight[0];
        }
        return;
      }

      // Kính gửi mini-table (only before body starts)
      const flat = matrix.flat(2).join(' ');
      if (rawBodyBlocks.length === 0 && /Kính gửi\s*:/i.test(flat) && matrix.length <= 2) {
        const allLines = matrix.flat(2).map((s) => s.trim()).filter(Boolean);
        for (const line of allLines) {
          if (/^Kính gửi\s*:?$/i.test(line)) continue;
          const cleaned = stripLeadingDash(line.replace(/^Kính gửi\s*:\s*/i, ''));
          if (cleaned) recipients.push(cleaned);
        }
        return;
      }

      // Real structured content table inside main body (join cell paragraphs with \n!)
      if (richMatrix.length > 0) {
        contentTablesCount++;
        const colCount = Math.max(...richMatrix.map((r) => r.length));
        const headerRow = richMatrix[0];
        const headers = Array.from({ length: colCount }, (_, c) =>
          (headerRow[c]?.lines.join('\n') || '').trim()
        );
        const bodyRows = richMatrix.slice(1).map((row) =>
          Array.from({ length: colCount }, (_, c) =>
            (row[c]?.lines.join('\n') || '').trim()
          )
        );
        const alignments: TableAlignment[] = Array.from({ length: colCount }, (_, c) => {
          const sampleAlign = richMatrix[1]?.[c]?.align;
          return sampleAlign ?? inferColumnAlignment(headers[c]);
        });
        const hasAnyHeight = richTable.rowHeightsMm.some((h) => h > 0);

        rawBodyBlocks.push(
          makeTableBlock(
            headers,
            bodyRows.length > 0 ? bodyRows : [Array(colCount).fill('')],
            pendingCaption,
            alignments,
            {
              columnWidths: richTable.columnWidthsPct,
              rowHeights: hasAnyHeight ? richTable.rowHeightsMm : undefined,
              bordered: richTable.bordered,
            }
          )
        );
        pendingCaption = undefined;
      }
      return;
    }

    // Top-level paragraph
    const text = extractParagraphText(block.xml);
    if (!text) return;

    if (!nationalMottoTop && /cộng\s+hòa\s+xã\s+hội/i.test(text)) {
      nationalMottoTop = text;
      return;
    }
    if (!nationalMottoBottom && /độc\s+lập/i.test(text) && /hạnh\s+phúc/i.test(text)) {
      nationalMottoBottom = text;
      return;
    }
    if (!docNumber && /^Số\s*:/i.test(text)) {
      docNumber = text.replace(/^Số\s*:\s*/i, '').trim();
      return;
    }
    if (!year && /ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}/i.test(text) && text.length < 70) {
      const parsed = parseDateLine(text);
      if (parsed.year) {
        location = parsed.location || location;
        day = parsed.day || day;
        month = parsed.month || month;
        year = parsed.year || year;
        return;
      }
    }
    if (
      !docTitle &&
      /^(THÔNG BÁO|TỜ TRÌNH|KẾ HOẠCH|QUYẾT ĐỊNH|GIẤY MỜI)$/i.test(text)
    ) {
      docTitle = text.toUpperCase();
      return;
    }
    if (!subject && /^V\/v\s+/i.test(text)) {
      subject = text;
      return;
    }
    if (/^Kính gửi\s*:/i.test(text)) {
      const rest = text.replace(/^Kính gửi\s*:\s*/i, '').trim();
      if (rest) recipients.push(stripLeadingDash(rest));
      return;
    }
    if (
      docTitle &&
      !subject &&
      rawBodyBlocks.length === 0 &&
      recipients.length === 0 &&
      text.length < 180
    ) {
      subject = text;
      return;
    }
    // Quyết định issuing authority line directly under title & subject
    if (
      docTitle === 'QUYẾT ĐỊNH' &&
      !issuerAuthority &&
      rawBodyBlocks.length === 0 &&
      text === text.toUpperCase() &&
      !/^(Căn cứ|Theo đề nghị|QUYẾT ĐỊNH)/i.test(text) &&
      text.length < 120
    ) {
      issuerAuthority = text;
      return;
    }
    if (footerTableIndex === -1 && /^Nơi nhận\s*:/i.test(text)) {
      return;
    }

    // Hold table caption paragraph to attach directly onto the immediately following table
    if (/^Bảng\s+\d+[.:]?\s+/i.test(text) && text.length < 160) {
      flushPendingCaptionAsText();
      pendingCaption = text;
      return;
    }

    flushPendingCaptionAsText();
    bodyParagraphIndices.push(idx);
    rawBodyBlocks.push(makeTextBlock(text));
  });

  flushPendingCaptionAsText();
  const mergedBlocks = mergeAdjacentTextBlocks(rawBodyBlocks);

  const physicalMeta = await inspectPhysicalMeta(
    zip,
    documentXml,
    blocks,
    bodyParagraphIndices
  );

  for (const footerPath of physicalMeta.footerFilesChecked) {
    const f = zip.file(footerPath);
    if (!f) continue;
    const footerXml = await f.async('string');
    const footerLines = extractParagraphsFromFragment(footerXml).filter(
      (line) => !/^PAGE$/i.test(line.trim())
    );
    if (footerLines.length > 0 && !contactNote) {
      contactNote = footerLines.join(' ');
    }
  }

  if (tableBlocks.length === 0) {
    warnings.push(
      'File .docx không dùng bảng 2 cột chuẩn NĐ30 ở Header/Chữ ký — hệ thống đã tự động bóc tách văn bản thô để bạn kiểm tra và chuẩn hóa.'
    );
  }
  if (!issuingAgency) {
    warnings.push('Chưa nhận diện được tên cơ quan ban hành trong file tải lên.');
  }
  if (!signerName) {
    warnings.push('Chưa nhận diện được họ tên người ký — vui lòng bổ sung trước khi xuất file.');
  }

  const docType = detectDocType(docTitle, docNumber);

  const doc: ND30Document = {
    id: `import-${Date.now()}`,
    docType,
    nationalMottoTop,
    nationalMottoBottom,
    parentAgency,
    issuingAgency,
    docNumber,
    location,
    day,
    month,
    year,
    docTitle,
    issuerAuthority: issuerAuthority || undefined,
    subject,
    recipients,
    blocks: mergedBlocks,
    ccList,
    signerAuthority,
    signerTitle,
    signerName,
    contactNote,
    updatedAt: new Date().toISOString(),
    physicalMeta,
  };

  return {
    doc,
    fileName,
    warnings,
    stats: {
      tablesFound: tableBlocks.length,
      contentTablesCount,
      paragraphsFound: bodyParagraphIndices.length || mergedBlocks.filter((b) => b.type === 'text').length,
      hasFooterFile: physicalMeta.footerFilesChecked.length > 0,
      hasHeaderFile: physicalMeta.headerFilesChecked.length > 0,
    },
  };
}

export async function importDocxFile(file: File): Promise<DocxImportResult> {
  const buffer = await file.arrayBuffer();
  return importDocxFromBuffer(buffer, file.name);
}
