import JSZip from 'jszip';
import type {
  ContentBlock,
  DocType,
  DocxPhysicalMeta,
  ND30Document,
  TableAlignment,
  TableCellData,
} from '../types/nd30.ts';
import {
  makeTableBlockFromCells,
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

function stripDrawings(xml: string): string {
  return xml
    .replace(/<w:drawing\b[\s\S]*?<\/w:drawing>/g, '')
    .replace(/<w:pict\b[\s\S]*?<\/w:pict>/g, '')
    .replace(/<w:object\b[\s\S]*?<\/w:object>/g, '');
}

function extractParagraphText(pXml: string): string {
  const cleanedXml = stripDrawings(pXml);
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

function hasBooleanPropOn(xml: string, tag: 'b' | 'i'): boolean {
  const re = new RegExp(`<w:${tag}\\b([^/>]*)\\/?>`, 'g');
  const matches = [...xml.matchAll(re)];
  if (matches.length === 0) return false;
  return matches.some((m) => {
    const val = getAttr(m[1], 'w:val')?.toLowerCase();
    return val !== '0' && val !== 'false' && val !== 'off';
  });
}

/**
 * Checks whether a fragment (paragraph/cell) is predominantly bold or italic
 * by inspecting `<w:r>` runs that carry actual text (ignoring empty formatting tags).
 */
function detectRunStyles(xml: string): { bold: boolean; italic: boolean } {
  const runRegex = /<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g;
  let totalChars = 0;
  let boldChars = 0;
  let italicChars = 0;

  let m: RegExpExecArray | null;
  while ((m = runRegex.exec(stripDrawings(xml))) !== null) {
    const rXml = m[1];
    const tMatches = [...rXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)];
    const text = tMatches.map((t) => decodeXmlEntities(t[1])).join('').trim();
    if (!text) continue;
    const len = text.length;
    totalChars += len;
    const rPrMatch = rXml.match(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/);
    if (rPrMatch) {
      if (hasBooleanPropOn(rPrMatch[1], 'b')) boldChars += len;
      if (hasBooleanPropOn(rPrMatch[1], 'i')) italicChars += len;
    }
  }

  if (totalChars === 0) {
    // Fallback check on paragraph pPr/rPr
    const pPrRpr = xml.match(/<w:pPr\b[\s\S]*?<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/);
    if (pPrRpr) {
      return {
        bold: hasBooleanPropOn(pPrRpr[1], 'b'),
        italic: hasBooleanPropOn(pPrRpr[1], 'i'),
      };
    }
    return { bold: false, italic: false };
  }

  return {
    bold: boldChars > totalChars * 0.5,
    italic: italicChars > totalChars * 0.5,
  };
}

function hasParagraphBottomBorder(pXml: string): boolean {
  const bdrMatch = pXml.match(/<w:pBdr\b[^>]*>([\s\S]*?)<\/w:pBdr>/);
  if (!bdrMatch) return false;
  const botMatch = bdrMatch[1].match(/<w:bottom\b([^/>]*)\/?>/);
  if (!botMatch) return false;
  const val = (getAttr(botMatch[1], 'w:val') || '').toLowerCase();
  return Boolean(val && val !== 'none' && val !== 'nil');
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

interface ParsedRichTable {
  rows: TableCellData[][];
  hasHeaderRow: boolean;
  rowHeightsMm: number[];
  columnWidthsPct?: number[];
  bordered: boolean;
}

/**
 * Parses an OOXML `<w:tbl>` into a rectangular matrix of `TableCellData[][]`:
 * - Exact column count from `<w:tblGrid><w:gridCol/>` (or max row span sum)
 * - Expands `<w:gridSpan w:val="N"/>` into `colSpan: N` + `mergedInto: true` placeholders
 * - Resolves `<w:vMerge w:val="restart"/>` and `<w:vMerge/>` into `rowSpan` + `mergedInto: true`
 * - Reads exact `<w:b/>` / `<w:i/>` / `<w:jc/>` per cell (never forces row 0 bold!)
 */
function parseRichTable(tblXml: string): ParsedRichTable {
  // 1. Read <w:tblGrid><w:gridCol w:w="..."/>
  const gridWidths: number[] = [];
  const tblGridMatch = tblXml.match(/<w:tblGrid\b[^>]*>([\s\S]*?)<\/w:tblGrid>/);
  if (tblGridMatch) {
    for (const gm of tblGridMatch[1].matchAll(/<w:gridCol\b([^/>]*)\/?>/g)) {
      const wAttr = getAttr(gm[1], 'w:w');
      const w = wAttr ? parseInt(wAttr, 10) : NaN;
      if (!isNaN(w) && w > 0) gridWidths.push(w);
    }
  }

  // 2. Detect borderless table from <w:tblBorders>
  let bordered = true;
  const tblBordersMatch = tblXml.match(/<w:tblBorders\b[^>]*>([\s\S]*?)<\/w:tblBorders>/);
  if (tblBordersMatch) {
    const bXml = tblBordersMatch[1];
    const borderVals = [
      ...bXml.matchAll(/<w:(?:top|bottom|left|right|insideH|insideV)\b[^>]*w:val="([^"]+)"/g),
    ].map((m) => m[1].toLowerCase());
    if (borderVals.length > 0 && borderVals.every((v) => v === 'none' || v === 'nil')) {
      bordered = false;
    }
  }

  // 3. Parse raw rows
  const trMatches = [...tblXml.matchAll(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g)];
  const rowHeightsMm: number[] = [];
  let hasHeaderRow = false;

  const parsedRows: TableCellData[][] = [];
  // Tracks active vMerge origin cell coordinate for each grid column
  const activeVMergeOrigin = new Map<number, { r: number; c: number; span: number }>();

  let maxCols = gridWidths.length;

  trMatches.forEach((trMatch, rIdx) => {
    const trXml = trMatch[1];

    // Check <w:tblHeader/> on row 0
    if (rIdx === 0 && /<w:tblHeader\b/.test(trXml)) {
      const hdrTag = trXml.match(/<w:tblHeader\b([^/>]*)\/?>/);
      const hdrVal = hdrTag ? getAttr(hdrTag[1], 'w:val')?.toLowerCase() : undefined;
      if (hdrVal !== '0' && hdrVal !== 'false' && hdrVal !== 'off') {
        hasHeaderRow = true;
      }
    }

    // Row height
    const trHeightMatch = trXml.match(/<w:trHeight\b([^/>]*)\/?>/);
    const trValAttr = trHeightMatch ? getAttr(trHeightMatch[1], 'w:val') : undefined;
    const trTwip = trValAttr ? parseInt(trValAttr, 10) : 0;
    rowHeightsMm.push(!isNaN(trTwip) && trTwip > 0 ? twipsToMm(trTwip) : 0);

    const rowCells: TableCellData[] = [];
    let colCursor = 0;

    const tcMatches = [...trXml.matchAll(/<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g)];
    for (const tcMatch of tcMatches) {
      const cellXml = tcMatch[1];
      const tcPrMatch = cellXml.match(/<w:tcPr\b[^>]*>([\s\S]*?)<\/w:tcPr>/);
      const tcPrXml = tcPrMatch ? tcPrMatch[1] : '';

      // Horizontal span (<w:gridSpan w:val="N"/>)
      const gsMatch = tcPrXml.match(/<w:gridSpan\b([^/>]*)\/?>/);
      const gsVal = gsMatch ? parseInt(getAttr(gsMatch[1], 'w:val') || '1', 10) : 1;
      const colSpan = !isNaN(gsVal) && gsVal > 1 ? gsVal : 1;

      // Vertical merge (<w:vMerge w:val="restart"/> or <w:vMerge/> / continue)
      const vmMatch = tcPrXml.match(/<w:vMerge\b([^/>]*)\/?>/);
      const hasVMerge = Boolean(vmMatch);
      const vmVal = vmMatch ? (getAttr(vmMatch[1], 'w:val') || 'continue').toLowerCase() : undefined;

      // Extract text (joining <w:p> inside <w:tc> with \n)
      const lines = extractParagraphsFromFragment(cellXml);
      const text = lines.join('\n').trim();

      // Alignment
      let align: TableAlignment | undefined;
      const jcMatch = cellXml.match(/<w:jc\b[^>]*w:val="([^"]+)"/i);
      if (jcMatch) {
        const val = jcMatch[1].toLowerCase();
        if (val === 'center') align = 'center';
        else if (val === 'right' || val === 'end') align = 'right';
        else if (val === 'left' || val === 'start') align = 'left';
      }

      // Actual bold / italic from source runs (do NOT force bold!)
      const styles = detectRunStyles(cellXml);

      if (hasVMerge && vmVal !== 'restart') {
        // Continuation cell: increment active origin rowSpan and mark slots mergedInto
        const origin = activeVMergeOrigin.get(colCursor);
        if (origin) {
          const originCell = parsedRows[origin.r]?.[origin.c];
          if (originCell) {
            originCell.rowSpan = (originCell.rowSpan ?? 1) + 1;
          }
        }
        for (let k = 0; k < colSpan; k++) {
          rowCells[colCursor + k] = { text: '', mergedInto: true };
        }
      } else {
        // Normal cell or vMerge restart origin
        rowCells[colCursor] = {
          text,
          ...(colSpan > 1 ? { colSpan } : {}),
          bold: styles.bold,
          italic: styles.italic,
          ...(align ? { align } : {}),
        };
        for (let k = 1; k < colSpan; k++) {
          rowCells[colCursor + k] = { text: '', mergedInto: true };
        }
        if (hasVMerge && vmVal === 'restart') {
          activeVMergeOrigin.set(colCursor, { r: rIdx, c: colCursor, span: colSpan });
          for (let k = 1; k < colSpan; k++) {
            activeVMergeOrigin.delete(colCursor + k);
          }
        } else {
          for (let k = 0; k < colSpan; k++) {
            activeVMergeOrigin.delete(colCursor + k);
          }
        }
      }

      colCursor += colSpan;
    }

    if (colCursor > maxCols) maxCols = colCursor;
    parsedRows.push(rowCells);
  });

  // Pad missing trailing cells quietly with empty text (NO fake "Cột 3" labels!)
  const finalColCount = Math.max(1, maxCols);
  const normRows: TableCellData[][] = parsedRows.map((row) =>
    Array.from({ length: finalColCount }, (_, c) =>
      row[c] ? row[c] : { text: '' }
    )
  );

  const columnWidthsPct =
    gridWidths.length > 0 && finalColCount > 0
      ? normalizeColumnWidths(gridWidths, finalColCount)
      : undefined;

  return {
    rows: normRows,
    hasHeaderRow,
    rowHeightsMm,
    columnWidthsPct,
    bordered,
  };
}

function extractTableTextMatrix(tblXml: string): string[][][] {
  const rows: string[][][] = [];
  for (const trMatch of tblXml.matchAll(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g)) {
    const cells: string[][] = [];
    for (const tcMatch of trMatch[1].matchAll(/<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g)) {
      cells.push(extractParagraphsFromFragment(tcMatch[1]));
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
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
  for (const m of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    if (hasPageField(m[1]) && /<w:jc[^>]*w:val="center"/i.test(m[1])) {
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
    if (trimmed) fontCounts.set(trimmed, (fontCounts.get(trimmed) || 0) + weight);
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

  const targetXmlForRuns =
    bodyParagraphIndices.length > 0
      ? bodyParagraphIndices.map((i) => blocks[i].xml).join('\n')
      : documentXml;

  for (const runMatch of targetXmlForRuns.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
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
    return { location: m[1].trim(), day: m[2].trim(), month: m[3].trim(), year: m[4].trim() };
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

const KNOWN_TITLE_REGEX =
  /^(THÔNG BÁO|TỜ TRÌNH|KẾ HOẠCH|QUYẾT ĐỊNH|GIẤY MỜI|THỂ LỆ(?:\s+CUỘC\s+THI)?|QUY CHẾ|BÁO CÁO|BIÊN BẢN|PHIẾU(?:\s+[A-ZÀ-ỸĐ\s]+)?|BIỂU MẪU(?:\s+[A-ZÀ-ỸĐ\s]+)?)$/i;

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
  const subjectLines: string[] = [];
  let subjectBold: boolean | undefined;
  let subjectSubtitle = '';
  let showSubjectLine = false;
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
    const matrix = extractTableTextMatrix(block.xml);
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

  // Footer signature table from end (last 2-column table containing Nơi nhận:)
  for (let idx = blocks.length - 1; idx >= 0; idx--) {
    if (idx === headerTableIndex) continue;
    const block = blocks[idx];
    if (block.type !== 'table') continue;
    const matrix = extractTableTextMatrix(block.xml);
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

  let inTitleZone = true; // Collects multi-line subject / subtitle directly beneath docTitle

  blocks.forEach((block, idx) => {
    if (block.type === 'table') {
      inTitleZone = false;
      const matrix = extractTableTextMatrix(block.xml);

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
            } else if (line.trim()) {
              subjectLines.push(line.trim());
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

      // Real structured content table with colSpan, rowSpan, mergedInto, actual bold/italic
      const rich = parseRichTable(block.xml);
      if (rich.rows.length > 0) {
        contentTablesCount++;
        const hasAnyHeight = rich.rowHeightsMm.some((h) => h > 0);
        rawBodyBlocks.push(
          makeTableBlockFromCells(rich.rows, {
            caption: pendingCaption,
            hasHeaderRow: rich.hasHeaderRow,
            columnWidths: rich.columnWidthsPct,
            rowHeights: hasAnyHeight ? rich.rowHeightsMm : undefined,
            bordered: rich.bordered,
          })
        );
        pendingCaption = undefined;
      }
      return;
    }

    // Top-level paragraph
    const text = extractParagraphText(block.xml);
    const hasBotBorder = hasParagraphBottomBorder(block.xml);

    // Pure rule paragraph right after subject sets showSubjectLine = true without adding text
    if (!text) {
      if (hasBotBorder && (subjectLines.length > 0 || subjectSubtitle)) {
        showSubjectLine = true;
      }
      return;
    }

    // Pure underscore divider line right after subject -> detect rule, skip storing underscores
    if (/^[_\-–—]{4,}$/.test(text)) {
      if (subjectLines.length > 0 || subjectSubtitle) showSubjectLine = true;
      return;
    }

    const styles = detectRunStyles(block.xml);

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
    if (!docTitle && KNOWN_TITLE_REGEX.test(text)) {
      docTitle = text.toUpperCase();
      inTitleZone = true;
      if (hasBotBorder) showSubjectLine = true;
      return;
    }
    if (subjectLines.length === 0 && /^V\/v\s+/i.test(text)) {
      subjectLines.push(text);
      subjectBold = styles.bold;
      if (hasBotBorder) showSubjectLine = true;
      return;
    }
    if (/^Kính gửi\s*:/i.test(text)) {
      inTitleZone = false;
      const rest = text.replace(/^Kính gửi\s*:\s*/i, '').trim();
      if (rest) recipients.push(stripLeadingDash(rest));
      return;
    }

    // Multi-line title/subject/subtitle collector directly under docTitle
    if (docTitle && inTitleZone && rawBodyBlocks.length === 0 && recipients.length === 0) {
      // Quyết định issuing authority line
      if (
        docTitle === 'QUYẾT ĐỊNH' &&
        !issuerAuthority &&
        text === text.toUpperCase() &&
        !/^(Căn cứ|Theo đề nghị|QUYẾT ĐỊNH)/i.test(text) &&
        text.length < 120 &&
        subjectLines.length > 0
      ) {
        issuerAuthority = text;
        inTitleZone = false;
        return;
      }

      // Stop title zone on obvious body paragraphs (headings like I., II., Điều 1., Căn cứ, or long prose ending in .)
      const looksLikeBody =
        /^(?:[IVXLC]+\.\s|PHẦN\s|MỤC\s|Điều\s+\d+\.|Căn cứ\s|Theo đề nghị\s|QUYẾT ĐỊNH:?$|\d+\.\s)/i.test(
          text
        ) || (subjectLines.length > 0 && text.length > 150);

      if (!looksLikeBody) {
        const isParenSubtitle = /^\([\s\S]+\)$/.test(text);
        if (subjectLines.length > 0 && (isParenSubtitle || (styles.italic && !styles.bold))) {
          subjectSubtitle = subjectSubtitle ? `${subjectSubtitle}\n${text}` : text;
          if (hasBotBorder) showSubjectLine = true;
          return;
        }
        if (subjectLines.length === 0 || (styles.bold && text.length < 160)) {
          subjectLines.push(text);
          if (subjectBold === undefined) subjectBold = styles.bold;
          if (hasBotBorder) showSubjectLine = true;
          return;
        }
      }
      inTitleZone = false;
    }

    if (footerTableIndex === -1 && /^Nơi nhận\s*:/i.test(text)) {
      return;
    }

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
    subject: subjectLines.join('\n'),
    subjectBold,
    subjectSubtitle: subjectSubtitle || undefined,
    showSubjectLine,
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
      paragraphsFound:
        bodyParagraphIndices.length || mergedBlocks.filter((b) => b.type === 'text').length,
      hasFooterFile: physicalMeta.footerFilesChecked.length > 0,
      hasHeaderFile: physicalMeta.headerFilesChecked.length > 0,
    },
  };
}

export async function importDocxFile(file: File): Promise<DocxImportResult> {
  const buffer = await file.arrayBuffer();
  return importDocxFromBuffer(buffer, file.name);
}
