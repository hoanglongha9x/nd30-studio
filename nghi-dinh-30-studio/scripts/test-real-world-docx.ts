import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import { auditDocument } from '../src/utils/nd30Auditor.ts';

const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const refPath = resolve(baseDir, 'docs/Cong_van_chuan_ND30.docx');
const fallbackPath = resolve(baseDir, 'docs/05_THPTMH-VP_test.docx');
const validPath = existsSync(refPath) ? refPath : fallbackPath;

if (!existsSync(refPath)) {
  console.log(
    '[INFO] Cong_van_chuan_ND30.docx chưa có trong docs/, dùng mẫu chuẩn tương đương 05_THPTMH-VP_test.docx.'
  );
}

// 1. Verify compliant document
const validBuf = readFileSync(validPath);
const validResult = await importDocxFromBuffer(
  validBuf,
  validPath.split('/').pop()
);
const validAudit = auditDocument(validResult.doc);
console.log(
  `[VALID] ${validResult.fileName}: tổng=${validAudit.score}/100 (thể thức=${validAudit.formatScore}/100, OOXML=${validAudit.physicalScore}/100), errors=${validAudit.errorCount}`
);
assert.equal(validAudit.score, 100);
assert.equal(validAudit.formatScore, 100);
assert.equal(validAudit.physicalScore, 100);
assert.equal(validAudit.errorCount, 0);

// 2. Build realistic flawed Word .docx:
//    - US Letter (12240 × 15840)
//    - Margins 25.4mm all around (1440 twips)
//    - Font Calibri 11pt (w:sz="22")
//    - Real 2-col header + 2-col footer signature block + 3-col data table inside body
//    - Automatic bullet list (<w:numPr>), <w:br/> line break, split <w:r> runs
//    - Page number in footer1.xml, no <w:titlePg/>
const zip = new JSZip();
zip.file(
  'word/_rels/document.xml.rels',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
  </Relationships>`
);
zip.file(
  'word/styles.xml',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:docDefaults>
      <w:rPrDefault><w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
        <w:sz w:val="22"/>
      </w:rPr></w:rPrDefault>
    </w:docDefaults>
  </w:styles>`
);
zip.file(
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
zip.file(
  'word/document.xml',
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>
      <w:tbl>
        <w:tr>
          <w:tc>
            <w:p><w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>SỞ GIÁO DỤC VÀ ĐÀO TẠO</w:t></w:r></w:p>
            <w:p><w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>TRƯỜNG THPT MẪU MINH HỌA</w:t></w:r></w:p>
          </w:tc>
          <w:tc>
            <w:p><w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</w:t></w:r></w:p>
            <w:p><w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>Độc lập - Tự do - Hạnh phúc</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
        <w:tr>
          <w:tc>
            <w:p><w:r><w:t>Số: 05/THPTMH-VP</w:t></w:r></w:p>
            <w:p><w:r><w:t>V/v báo cáo lịch tập huấn văn thư</w:t></w:r></w:p>
          </w:tc>
          <w:tc>
            <w:p><w:r><w:t>Gia Lai, ngày 05 tháng 3 năm 2026</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
      </w:tbl>

      <w:p>
        <w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>Kính gửi: Các tổ chuyên môn.</w:t></w:r>
      </w:p>

      <w:p>
        <w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">Nhà trường triển khai </w:t></w:r>
        <w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>tập huấn văn thư năm 2026.</w:t></w:r>
        <w:r><w:br/></w:r>
        <w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>Lịch chi tiết theo bảng dưới đây:</w:t></w:r>
      </w:p>

      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>STT</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Nội dung</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Thời gian</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Thể thức Nghị định 30</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>08 giờ 00</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>

      <w:p>
        <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
        <w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>Mỗi tổ cử 01 giáo viên tham dự</w:t></w:r>
      </w:p>

      <w:p>
        <w:r><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr><w:t>Đề nghị các tổ thực hiện đúng quy định./.</w:t></w:r>
      </w:p>

      <w:tbl>
        <w:tr>
          <w:tc>
            <w:p><w:r><w:t>Nơi nhận:</w:t></w:r></w:p>
            <w:p><w:r><w:t>- Như trên;</w:t></w:r></w:p>
            <w:p><w:r><w:t>- Lưu: VT, VP.</w:t></w:r></w:p>
          </w:tc>
          <w:tc>
            <w:p><w:r><w:t>KT. HIỆU TRƯỞNG</w:t></w:r></w:p>
            <w:p><w:r><w:t>PHÓ HIỆU TRƯỞNG</w:t></w:r></w:p>
            <w:p><w:r><w:t>Nguyễn Văn An</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
      </w:tbl>

      <w:sectPr>
        <w:pgSz w:w="12240" w:h="15840"/>
        <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
      </w:sectPr>
    </w:body>
  </w:document>`
);

const badBuf = await zip.generateAsync({ type: 'uint8array' });
const badOutPath = resolve(baseDir, 'docs/real_world_bad_sample.docx');
writeFileSync(badOutPath, badBuf);

const badResult = await importDocxFromBuffer(badBuf, 'real_world_bad_sample.docx');
const badAudit = auditDocument(badResult.doc);

console.log(
  `[REAL-WORLD BAD] tổng=${badAudit.score}/100 (thể thức=${badAudit.formatScore}/100, OOXML=${badAudit.physicalScore}/100)`
);
console.log('  header preserved:', {
  docNumber: badResult.doc.docNumber,
  issuingAgency: badResult.doc.issuingAgency,
  signerName: badResult.doc.signerName,
});
console.log('  contentTablesSkipped:', badResult.stats.contentTablesSkipped);
console.log('  paragraphs:', badResult.doc.paragraphs);

const physicalErrors = badAudit.items.filter(
  (i) => i.category === 'dinh-dang-vat-ly' && i.severity !== 'pass'
);
console.log(
  '  caught physical errors:',
  physicalErrors.map((e) => e.id)
);

assert.equal(badResult.doc.docNumber, '05/THPTMH-VP');
assert.equal(badResult.doc.signerName, 'Nguyễn Văn An');
assert.equal(badResult.stats.contentTablesSkipped, 1);
assert.ok(
  badResult.doc.paragraphs.some((p) =>
    p.includes('Nhà trường triển khai tập huấn văn thư năm 2026.\nLịch chi tiết theo bảng dưới đây:')
  )
);
assert.ok(badResult.doc.paragraphs.includes('- Mỗi tổ cử 01 giáo viên tham dự'));
assert.ok(badResult.doc.paragraphs.some((p) => p.includes('[Bảng nội dung]') && p.includes('Thể thức Nghị định 30')));
assert.equal(badResult.doc.physicalMeta?.primaryFont, 'Calibri');
assert.equal(physicalErrors.length, 4);
assert.equal(badAudit.physicalScore, 0);

console.log('\nALL REAL-WORLD DOCX TESTS PASSED!');
