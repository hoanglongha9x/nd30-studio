import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { Packer } from 'docx';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import {
  mergeCellDown,
  mergeCellRight,
  splitCell,
} from '../src/utils/blocks.ts';

const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Build a synthetic DOCX matching a real competition rulebook ("THỂ LỆ CUỘC THI"):
// - NO Số:
// - 3-line title/subject/subtitle (NO bottom border under trích yếu)
// - Table with:
//   - Row 0: gridSpan="2" (non-bold!)
//   - Row 1: gridSpan="2" (non-bold!)
//   - Row 2: vMerge="restart" on col 0 + normal col 1
//   - Row 3: vMerge continue on col 0 + normal col 1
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
      <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>THỂ LỆ CUỘC THI</w:t></w:r></w:p>
      <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>"FPT SCHOOLS AI &amp; ROBOTICS CHALLENGE 2026-2027"</w:t></w:r></w:p>
      <w:p><w:r><w:rPr><w:i/></w:rPr><w:t>(Dành cho Hạng mục Mở rộng)</w:t></w:r></w:p>

      <w:tbl>
        <w:tblGrid>
          <w:gridCol w:w="3000"/>
          <w:gridCol w:w="6355"/>
        </w:tblGrid>
        <w:tr>
          <w:tc>
            <w:tcPr><w:gridSpan w:val="2"/></w:tcPr>
            <w:p><w:r><w:t>Hàng 1 gộp 2 cột (chữ thường, không đậm)</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
        <w:tr>
          <w:tc>
            <w:tcPr><w:gridSpan w:val="2"/></w:tcPr>
            <w:p><w:r><w:t>Hàng 2 gộp 2 cột</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
        <w:tr>
          <w:tc>
            <w:tcPr><w:vMerge w:val="restart"/></w:tcPr>
            <w:p><w:r><w:t>Nhóm A (hàng 3–4)</w:t></w:r></w:p>
          </w:tc>
          <w:tc>
            <w:p><w:r><w:t>Chi tiết A1</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
        <w:tr>
          <w:tc>
            <w:tcPr><w:vMerge/></w:tcPr>
            <w:p/>
          </w:tc>
          <w:tc>
            <w:p><w:r><w:t>Chi tiết A2</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
      </w:tbl>

      <w:p><w:r><w:t>Hết thể lệ./.</w:t></w:r></w:p>
      <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701"/></w:sectPr>
    </w:body>
  </w:document>`
);

const inputBuf = await zip.generateAsync({ type: 'uint8array' });
const imp1 = await importDocxFromBuffer(inputBuf, 'the_le_cuoc_thi.docx');

// Assert header/title fidelity
assert.equal(imp1.doc.docNumber, '', 'Must NOT invent docNumber when absent');
assert.equal(imp1.doc.docTitle, 'THỂ LỆ CUỘC THI');
assert.equal(imp1.doc.subject, '"FPT SCHOOLS AI & ROBOTICS CHALLENGE 2026-2027"');
assert.equal(imp1.doc.subjectBold, true);
assert.equal(imp1.doc.subjectSubtitle, '(Dành cho Hạng mục Mở rộng)');
assert.equal(imp1.doc.showSubjectLine, false, 'Must NOT add underline when source lacks one');
console.log('PASS (1): 3-line title/subject/subtitle, empty docNumber, showSubjectLine=false');

// Assert merged table fidelity (ZERO fake Cột 3!)
const tables1 = imp1.doc.blocks.filter((b) => b.type === 'table');
assert.equal(tables1.length, 1);
const t1 = tables1[0];
assert.equal(t1.hasHeaderRow, false, 'Row 0 has no <w:tblHeader/>');
assert.equal(t1.rows.length, 4);
assert.equal(t1.rows[0].length, 2, 'Exact 2 grid columns from <w:tblGrid> — NO fake Cột 3!');
assert.equal(t1.rows[0][0].colSpan, 2);
assert.equal(t1.rows[0][0].bold, false, 'Row 0 must remain non-bold');
assert.equal(t1.rows[0][1].mergedInto, true);
assert.equal(t1.rows[1][0].colSpan, 2);
assert.equal(t1.rows[1][1].mergedInto, true);
assert.equal(t1.rows[2][0].rowSpan, 2);
assert.equal(t1.rows[2][0].text, 'Nhóm A (hàng 3–4)');
assert.equal(t1.rows[3][0].mergedInto, true);
assert.equal(t1.rows[3][1].text, 'Chi tiết A2');
console.log('PASS (2): Imported gridSpan=2 (rows 0,1), vMerge rowSpan=2 (col 0 rows 2-3), bold=false');

// Round-trip export to OOXML .docx and verify raw XML
const outBuf = await Packer.toBuffer(buildDocxDocument(imp1.doc));
writeFileSync(resolve(baseDir, 'docs/merged_table_roundtrip_test.docx'), outBuf);

const outZip = await JSZip.loadAsync(outBuf);
const outXml = await outZip.file('word/document.xml')!.async('string');
assert.ok(!outXml.includes('Số:'), 'Must NOT render "Số:" when docNumber is blank');
assert.ok(outXml.includes('<w:gridSpan w:val="2"/>'), 'Must emit <w:gridSpan w:val="2"/>');
assert.ok(outXml.includes('<w:vMerge w:val="restart"/>'), 'Must emit <w:vMerge w:val="restart"/>');
assert.ok(/<w:vMerge\/>|<w:vMerge w:val="continue"\/>/.test(outXml), 'Must emit vMerge continue');
assert.ok(!outXml.includes('<w:tblHeader'), 'Must NOT emit <w:tblHeader/> when hasHeaderRow=false');
assert.ok(!outXml.includes('Cột 3'), 'Must NEVER fabricate Cột 3');
console.log('PASS (3): Exported OOXML XML verified (gridSpan, vMerge, no Số:, no tblHeader)');

// Re-import exported file and verify 100% round-trip match
const imp2 = await importDocxFromBuffer(outBuf, 'merged_table_roundtrip_test.docx');
const t2 = imp2.doc.blocks.find((b) => b.type === 'table')!;
assert.equal(imp2.doc.docNumber, '');
assert.equal(imp2.doc.showSubjectLine, false);
assert.equal(imp2.doc.docTitle, 'THỂ LỆ CUỘC THI');
assert.equal(imp2.doc.subjectSubtitle, '(Dành cho Hạng mục Mở rộng)');
assert.equal(t2.rows[0][0].colSpan, 2);
assert.equal(t2.rows[0][0].bold, false);
assert.equal(t2.rows[1][0].colSpan, 2);
assert.equal(t2.rows[2][0].rowSpan, 2);
assert.equal(t2.rows[3][0].mergedInto, true);
assert.equal(t2.rows[3][1].text, 'Chi tiết A2');
console.log('PASS (4): Second round-trip import matches 100%!');

// Test merge/split helpers
let grid = [
  [{ text: 'A' }, { text: 'B' }],
  [{ text: 'C' }, { text: 'D' }],
];
grid = mergeCellRight(grid, 0, 0);
assert.equal(grid[0][0].colSpan, 2);
assert.equal(grid[0][1].mergedInto, true);
grid = splitCell(grid, 0, 0);
assert.equal(grid[0][0].colSpan, undefined);
assert.equal(grid[0][1].mergedInto, undefined);
grid = mergeCellDown(grid, 0, 0);
assert.equal(grid[0][0].rowSpan, 2);
assert.equal(grid[1][0].mergedInto, true);
console.log('PASS (5): mergeCellRight, mergeCellDown, splitCell helpers verified');

console.log('\nALL MERGED TABLE & HEADER FIDELITY TESTS PASSED!');
