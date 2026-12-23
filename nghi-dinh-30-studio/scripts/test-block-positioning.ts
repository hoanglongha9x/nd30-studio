import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { Packer } from 'docx';
import {
  insertTableAtCursor,
  makeTableBlock,
  makeTextBlock,
  removeBlockAndNormalize,
  reorderBlocksAndNormalize,
  splitTextBlockAtCursor,
} from '../src/utils/blocks.ts';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import type { ND30Document } from '../src/types/nd30.ts';

// ---------------------------------------------------------------------------
// Scenario (a): Insert table at cursor position + split + delete auto-merge
// ---------------------------------------------------------------------------
const initialText = [
  'Đoạn mở đầu.',
  'Bảng kê dự trù chi phí:',
  'Đoạn kết luận./.',
].join('\n');

const initialBlocks = [makeTextBlock(initialText)];

// Place cursor inside the 2nd line ("Bảng kê dự trù chi phí:")
const cursorInLine2 = initialText.indexOf('dự trù');
const inserted = insertTableAtCursor(initialBlocks, 0, cursorInLine2);

assert.deepEqual(
  inserted.blocks.map((b) => b.type),
  ['text', 'table', 'text'],
  'Should split into [text_before, table_new, text_after]'
);
assert.equal(inserted.blocks[0].type, 'text');
assert.equal(
  inserted.blocks[0].type === 'text' ? inserted.blocks[0].content : '',
  'Đoạn mở đầu.\nBảng kê dự trù chi phí:'
);
assert.equal(
  inserted.blocks[2].type === 'text' ? inserted.blocks[2].content : '',
  'Đoạn kết luận./.'
);
assert.equal(inserted.blocks[1].id, inserted.tableId);
console.log('PASS (a1): Insert table at cursor splits text cleanly into [text, table, text]');

// Cursor at position 0 inserts table BEFORE the text block
const atStart = insertTableAtCursor(initialBlocks, 0, 0);
assert.deepEqual(atStart.blocks.map((b) => b.type), ['table', 'text']);
console.log('PASS (a2): Insert table at cursor=0 prepends [table, text]');

// Explicit splitTextBlockAtCursor splits into 2 text blocks
const splitOnly = splitTextBlockAtCursor(initialBlocks, 0, cursorInLine2);
assert.deepEqual(splitOnly.map((b) => b.type), ['text', 'text']);
console.log('PASS (a3): splitTextBlockAtCursor splits into [text, text]');

// Deleting the middle table auto-merges adjacent text blocks back into 1 block
const mergedAfterDelete = removeBlockAndNormalize(inserted.blocks, 1);
assert.equal(mergedAfterDelete.length, 1);
assert.equal(mergedAfterDelete[0].type, 'text');
assert.equal(
  mergedAfterDelete[0].type === 'text' ? mergedAfterDelete[0].content : '',
  initialText
);
console.log('PASS (a4): Removing middle table auto-merges adjacent text blocks back into 1');

// Reordering table past text normalizes adjacent text blocks
const reordered = reorderBlocksAndNormalize(inserted.blocks, 1, 0);
assert.deepEqual(reordered.map((b) => b.type), ['table', 'text']);
console.log('PASS (a5): Reordering table normalizes adjacent text blocks');

// ---------------------------------------------------------------------------
// Scenario (b): Import .docx with exact order [Đoạn 1] -> [Bảng 1] -> [Đoạn 2] -> [Bảng 2] -> [Đoạn 3]
// ---------------------------------------------------------------------------
const zip = new JSZip();
zip.file(
  'word/_rels/document.xml.rels',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  </Relationships>`
);
zip.file(
  'word/styles.xml',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="26"/></w:rPr></w:rPrDefault></w:docDefaults>
  </w:styles>`
);
zip.file(
  'word/document.xml',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>SỞ GIÁO DỤC VÀ ĐÀO TẠO</w:t></w:r></w:p><w:p><w:r><w:t>TRƯỜNG THPT MẪU MINH HỌA</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</w:t></w:r></w:p><w:p><w:r><w:t>Độc lập - Tự do - Hạnh phúc</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Số: 09/KH-THPTMH</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Gia Lai, ngày 09 tháng 3 năm 2026</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
      <w:p><w:r><w:t>KẾ HOẠCH</w:t></w:r></w:p>
      <w:p><w:r><w:t>Kế hoạch tổ chức hoạt động năm 2026</w:t></w:r></w:p>

      <w:p><w:r><w:t>Đoạn 1 mở đầu:</w:t></w:r></w:p>
      <w:tbl>
        <w:tr><w:tc><w:p><w:r><w:t>STT</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Hạng mục 1</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Nội dung bảng 1</w:t></w:r></w:p></w:tc></w:tr>
      </w:tbl>
      <w:p><w:r><w:t>Đoạn 2 dẫn vào bảng chi phí:</w:t></w:r></w:p>
      <w:tbl>
        <w:tr><w:tc><w:p><w:r><w:t>STT</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Số tiền</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2.000.000</w:t></w:r></w:p></w:tc></w:tr>
      </w:tbl>
      <w:p><w:r><w:t>Đoạn 3 kết luận./.</w:t></w:r></w:p>

      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Nơi nhận:</w:t></w:r></w:p><w:p><w:r><w:t>- Lưu: VT, VP.</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>HIỆU TRƯỞNG</w:t></w:r></w:p><w:p><w:r><w:t>Trần Minh Quân</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
      <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701"/></w:sectPr>
    </w:body>
  </w:document>`
);

const buf = await zip.generateAsync({ type: 'uint8array' });
const imported = await importDocxFromBuffer(buf, 'interleaved_5_blocks.docx');
assert.equal(imported.doc.blocks.length, 5);
assert.deepEqual(
  imported.doc.blocks.map((b) => b.type),
  ['text', 'table', 'text', 'table', 'text']
);
assert.equal(
  imported.doc.blocks[0].type === 'text' ? imported.doc.blocks[0].content : '',
  'Đoạn 1 mở đầu:'
);
assert.equal(
  imported.doc.blocks[1].type === 'table' ? imported.doc.blocks[1].rows[1][1].text : '',
  'Nội dung bảng 1'
);
assert.equal(
  imported.doc.blocks[2].type === 'text' ? imported.doc.blocks[2].content : '',
  'Đoạn 2 dẫn vào bảng chi phí:'
);
assert.equal(
  imported.doc.blocks[3].type === 'table' ? imported.doc.blocks[3].rows[1][1].text : '',
  '2.000.000'
);
assert.equal(
  imported.doc.blocks[4].type === 'text' ? imported.doc.blocks[4].content : '',
  'Đoạn 3 kết luận./.'
);
console.log('PASS (b): Import .docx preserves exact 5-block order [text, table, text, table, text]');

// ---------------------------------------------------------------------------
// Scenario (c): Export keeps inline table + keepNext: true on lead-in line ending with ":"
// ---------------------------------------------------------------------------
const exportDoc: ND30Document = {
  id: 'exp-keepnext',
  docType: 'ke-hoach',
  nationalMottoTop: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
  nationalMottoBottom: 'Độc lập - Tự do - Hạnh phúc',
  parentAgency: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
  issuingAgency: 'TRƯỜNG THPT MẪU MINH HỌA',
  docNumber: '09/KH-THPTMH',
  location: 'Gia Lai',
  day: '09',
  month: '3',
  year: '2026',
  docTitle: 'KẾ HOẠCH',
  subject: 'Kế hoạch kiểm thử giữ vị trí bảng',
  recipients: [],
  blocks: [
    makeTextBlock('Bảng kê dự trù chi phí:'),
    makeTableBlock(['STT', 'Khoản mục', 'Số tiền'], [['1', 'In tài liệu', '1.000.000']]),
    makeTextBlock('Kết thúc kế hoạch./.'),
  ],
  ccList: ['Lưu: VT, VP.'],
  signerAuthority: '',
  signerTitle: 'HIỆU TRƯỞNG',
  signerName: 'Trần Minh Quân',
  contactNote: '',
  updatedAt: '',
};

const exportedBuf = await Packer.toBuffer(buildDocxDocument(exportDoc));
const expZip = await JSZip.loadAsync(exportedBuf);
const expXml = await expZip.file('word/document.xml')!.async('string');

assert.ok(expXml.includes('<w:keepNext'), 'Expected <w:keepNext/> on lead-in line before table');
assert.ok(!expXml.includes('<w:tblpPr'), 'Must NOT emit floating table <w:tblpPr>');
console.log('PASS (c): Export emits <w:keepNext/> on lead-in ":" line and strictly inline tables');

console.log('\nALL BLOCK POSITIONING TESTS PASSED!');
