import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { Packer } from 'docx';
import {
  evenColumnWidths,
  makeTableBlock,
  makeTextBlock,
  resizeAdjacentColumns,
} from '../src/utils/blocks.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import type { ND30Document } from '../src/types/nd30.ts';

// 1. Helper unit checks
const even3 = evenColumnWidths(3);
assert.equal(+(even3.reduce((a, b) => a + b, 0)).toFixed(1), 100);
const clamped = resizeAdjacentColumns([15, 55, 30], 0, -40, 8);
assert.equal(clamped[0], 8, 'Column 0 must clamp to >= 8%');
assert.equal(clamped[1], 62, 'Column 1 must compensate to keep pair sum = 70%');
assert.equal(+(clamped.reduce((a, b) => a + b, 0)).toFixed(1), 100);
console.log('PASS (1): evenColumnWidths & resizeAdjacentColumns clamp >= 8%');

// 2. Round-trip uneven columnWidths [15, 55, 30], rowHeights [12, 25], multiline cell, bordered=true & bordered=false
const doc: ND30Document = {
  id: 'tbl-dim-test',
  docType: 'ke-hoach',
  nationalMottoTop: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
  nationalMottoBottom: 'Độc lập - Tự do - Hạnh phúc',
  parentAgency: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
  issuingAgency: 'TRƯỜNG THPT MẪU MINH HỌA',
  docNumber: '20/KH-THPTMH',
  location: 'Gia Lai',
  day: '20',
  month: '3',
  year: '2026',
  docTitle: 'KẾ HOẠCH',
  subject: 'Kiểm thử độ rộng cột, chiều cao dòng và nội dung nhiều dòng',
  recipients: [],
  blocks: [
    makeTextBlock('I. BẢNG KẾ HOẠCH TÙY CHỈNH KÍCH THƯỚC'),
    makeTableBlock(
      ['STT', 'NGƯỜI XEM XÉT\nPHÓ HIỆU TRƯỞNG', 'Ghi chú'],
      [['1', 'Dòng 1\nDòng 2\nDòng 3', 'Chỗ ký duyệt']],
      'Bảng 1. Bảng kích thước tùy chỉnh',
      ['center', 'left', 'center'],
      {
        columnWidths: [15, 55, 30],
        rowHeights: [12, 25],
        bordered: true,
      }
    ),
    makeTextBlock('II. BẢNG KÝ DUYỆT KHÔNG VIỀN'),
    makeTableBlock(
      ['NGƯỜI LẬP\nVĂN PHÒNG', 'NGƯỜI DUYỆT\nHIỆU TRƯỞNG'],
      [['Nguyễn Văn A', 'Trần Minh Quân']],
      undefined,
      ['center', 'center'],
      {
        columnWidths: [50, 50],
        rowHeights: [12, 25],
        bordered: false,
      }
    ),
    makeTextBlock('Kết thúc./.'),
  ],
  ccList: ['Lưu: VT, VP.'],
  signerAuthority: '',
  signerTitle: 'HIỆU TRƯỞNG',
  signerName: 'Trần Minh Quân',
  contactNote: '',
  updatedAt: '',
};

const buf = await Packer.toBuffer(buildDocxDocument(doc));
const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
writeFileSync(resolve(baseDir, 'docs/table_dimensions_test.docx'), buf);

// Inspect raw XML directly
const zip = await JSZip.loadAsync(buf);
const xml = await zip.file('word/document.xml')!.async('string');
assert.ok(xml.includes('<w:tblLayout w:type="fixed"/>'), 'Expected fixed table layout');
assert.ok(xml.includes('w:hRule="atLeast"'), 'Expected HeightRule.ATLEAST on rows');
assert.ok(xml.includes('w:val="none"'), 'Expected borderless table edges for bordered=false');
assert.ok(xml.includes('NGƯỜI XEM XÉT') && xml.includes('PHÓ HIỆU TRƯỞNG'));

// Re-import and assert exact round-trip preservation
const imp = await importDocxFromBuffer(buf, 'table_dimensions_test.docx');
const tables = imp.doc.blocks.filter((b) => b.type === 'table');
assert.equal(tables.length, 2, 'Expected 2 imported tables');

const t1 = tables[0];
assert.equal(t1.type, 'table');
assert.equal(t1.bordered, true);
assert.equal(
  t1.rows[0][1].text,
  'NGƯỜI XEM XÉT\nPHÓ HIỆU TRƯỞNG',
  `Expected newline preserved in header, got: ${JSON.stringify(t1.rows[0][1].text)}`
);
assert.equal(
  t1.rows[1][1].text,
  'Dòng 1\nDòng 2\nDòng 3',
  `Expected multiline cell preserved, got: ${JSON.stringify(t1.rows[1][1].text)}`
);
assert.ok(t1.columnWidths && Math.abs(t1.columnWidths[0] - 15) <= 1, `Expected col0≈15%, got ${t1.columnWidths}`);
assert.ok(t1.columnWidths && Math.abs(t1.columnWidths[1] - 55) <= 1, `Expected col1≈55%, got ${t1.columnWidths}`);
assert.ok(t1.columnWidths && Math.abs(t1.columnWidths[2] - 30) <= 1, `Expected col2≈30%, got ${t1.columnWidths}`);
assert.ok(t1.rowHeights && Math.abs(t1.rowHeights[0] - 12) <= 0.5, `Expected row0≈12mm, got ${t1.rowHeights}`);
assert.ok(t1.rowHeights && Math.abs(t1.rowHeights[1] - 25) <= 0.5, `Expected row1≈25mm, got ${t1.rowHeights}`);

const t2 = tables[1];
assert.equal(t2.bordered, false, 'Expected bordered=false preserved on signature table');
assert.equal(t2.rows[0][0].text, 'NGƯỜI LẬP\nVĂN PHÒNG');
assert.equal(t2.rows[0][1].text, 'NGƯỜI DUYỆT\nHIỆU TRƯỞNG');
assert.ok(t2.rowHeights && Math.abs(t2.rowHeights[1] - 25) <= 0.5);

console.log('PASS (2): Table 1 round-trip:', {
  columnWidths: t1.columnWidths,
  rowHeights: t1.rowHeights,
  header1: t1.rows[0][1].text,
  cell1: t1.rows[1][1].text,
  bordered: t1.bordered,
});
console.log('PASS (3): Borderless Table 2 round-trip:', {
  columnWidths: t2.columnWidths,
  rowHeights: t2.rowHeights,
  headers: t2.rows[0].map((c) => c.text),
  bordered: t2.bordered,
});
console.log('\nALL TABLE DIMENSIONS & MULTILINE TESTS PASSED!');
