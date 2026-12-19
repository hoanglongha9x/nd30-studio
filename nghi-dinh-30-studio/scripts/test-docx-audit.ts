import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import { auditDocument } from '../src/utils/nd30Auditor.ts';

const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const preferredRef = resolve(baseDir, 'docs/Cong_van_chuan_ND30.docx');
const fallbackRef = resolve(baseDir, 'docs/05_THPTMH-VP_test.docx');
const validPath = existsSync(preferredRef) ? preferredRef : fallbackRef;

if (!existsSync(preferredRef)) {
  console.log(
    '[INFO] Cong_van_chuan_ND30.docx chưa có trong docs/, dùng mẫu chuẩn tương đương 05_THPTMH-VP_test.docx.'
  );
}

// ---------------------------------------------------------------------------
// TEST 1: Compliant ND30 .docx (with physical OOXML metadata)
// ---------------------------------------------------------------------------
const validBuf = readFileSync(validPath);
const validImported = await importDocxFromBuffer(validBuf, validPath.split('/').pop());
const validAudit = auditDocument(validImported.doc);

console.log('TEST 1 — COMPLIANT DOCX:');
console.log('  physicalMeta:', validImported.doc.physicalMeta);
console.log('  score:', `${validAudit.score}/${validAudit.maxScore} (${validAudit.grade})`);
console.log('  errors:', validAudit.errorCount, 'warnings:', validAudit.warningCount);

assert.equal(validAudit.errorCount, 0, 'Expected 0 errors on compliant docx');
assert.equal(validAudit.warningCount, 0, 'Expected 0 warnings on compliant docx');
assert.equal(validAudit.score, validAudit.maxScore, 'Expected 100% score on compliant docx');

// ---------------------------------------------------------------------------
// TEST 2: Deliberately non-compliant .docx (US Letter, wrong margins, Arial 11pt,
// page number in footer, no titlePg, split <w:r>, <w:br/>, <w:numPr>, content table)
// ---------------------------------------------------------------------------
const badZip = new JSZip();
badZip.file(
  'word/_rels/document.xml.rels',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
  </Relationships>`
);
badZip.file(
  'word/styles.xml',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:docDefaults>
      <w:rPrDefault><w:rPr>
        <w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>
        <w:sz w:val="22"/>
      </w:rPr></w:rPrDefault>
    </w:docDefaults>
  </w:styles>`
);
badZip.file(
  'word/footer1.xml',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:p><w:pPr><w:jc w:val="center"/></w:pPr>
      <w:r><w:fldChar w:fldCharType="begin"/></w:r>
      <w:r><w:instrText> PAGE </w:instrText></w:r>
      <w:r><w:fldChar w:fldCharType="end"/></w:r>
    </w:p>
  </w:ftr>`
);
badZip.file(
  'word/document.xml',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>
      <w:p>
        <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">CỘNG HÒA XÃ HỘI </w:t></w:r>
        <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr><w:t>CHỦ NGHĨA VIỆT NAM</w:t></w:r>
      </w:p>
      <w:p><w:r><w:t>Độc lập - Tự do - Hạnh phúc</w:t></w:r></w:p>
      <w:p><w:r><w:t>Số: 05/THPTMH-VP</w:t></w:r></w:p>
      <w:p><w:r><w:t>Gia Lai, ngày 05 tháng 3 năm 2026</w:t></w:r></w:p>
      <w:p>
        <w:r><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">Đoạn tách </w:t></w:r>
        <w:r><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/></w:rPr><w:t>run</w:t></w:r>
        <w:r><w:br/></w:r>
        <w:r><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/></w:rPr><w:t>Dòng hai sau br</w:t></w:r>
      </w:p>
      <w:p>
        <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
        <w:r><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="22"/></w:rPr><w:t>Mục danh sách tự động</w:t></w:r>
      </w:p>
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>STT</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Nội dung</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Ghi chú</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
      <w:sectPr>
        <w:pgSz w:w="12240" w:h="15840"/>
        <w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="900"/>
      </w:sectPr>
    </w:body>
  </w:document>`
);

const badBuf = await badZip.generateAsync({ type: 'uint8array' });
const badOutPath = resolve(baseDir, 'docs/05_THPTMH-VP_bad_format_test.docx');
writeFileSync(badOutPath, badBuf);

const badImported = await importDocxFromBuffer(badBuf, '05_THPTMH-VP_bad_format_test.docx');
const badAudit = auditDocument(badImported.doc);

console.log('\nTEST 2 — NON-COMPLIANT DOCX:');
console.log('  stats:', badImported.stats);
console.log('  paragraphs:', badImported.doc.paragraphs);
console.log('  physicalMeta:', badImported.doc.physicalMeta);
const failedPhysical = badAudit.items
  .filter((i) => i.category === 'dinh-dang-vat-ly' && i.severity !== 'pass')
  .map((i) => `${i.id} (${i.severity}): ${i.detail}`);
console.log('  caught physical errors:\n    - ' + failedPhysical.join('\n    - '));

assert.equal(badImported.stats.contentTablesSkipped, 1, 'Expected 1 content table skipped');
assert.ok(
  badImported.doc.paragraphs.some((p) => p.includes('Đoạn tách run\nDòng hai sau br')),
  'Expected merged runs + <w:br/> newline preservation'
);
assert.ok(
  badImported.doc.paragraphs.some((p) => p === '- Mục danh sách tự động'),
  'Expected leading "- " for <w:numPr>'
);
assert.equal(failedPhysical.length, 4, 'Expected all 4 physical checks to fail on bad docx');

console.log('\nALL PHYSICAL DOCX AUDIT UNIT TESTS PASSED!');
