import assert from 'node:assert/strict';
import { Packer } from 'docx';
import { PRESET_TEMPLATES } from '../src/data/templates.ts';
import { auditDocument } from '../src/utils/nd30Auditor.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import {
  anonymizeDocumentPii,
  restoreDocumentPii,
  verifyPlaceholderIntegrity,
} from '../src/utils/aiAdvisor.ts';

// 1. All 6 templates normalized 0–100 + round-trip formatScore & physicalScore
for (const tpl of PRESET_TEMPLATES) {
  if (tpl.id === 'tpl-loi-test') continue;
  const doc = { ...tpl.doc, id: tpl.id, updatedAt: '' };
  const baseAudit = auditDocument(doc);
  assert.equal(baseAudit.score, 100);
  assert.equal(baseAudit.maxScore, 100);
  assert.equal(baseAudit.formatScore, 100);
  assert.equal(baseAudit.physicalScore, undefined);

  const buf = await Packer.toBuffer(buildDocxDocument(doc));
  const imp = await importDocxFromBuffer(buf, `${tpl.id}.docx`);
  const rtAudit = auditDocument(imp.doc);
  console.log(
    `${doc.docType} -> tổng=${rtAudit.score}/100 (thể thức=${rtAudit.formatScore}/100, OOXML=${rtAudit.physicalScore}/100)`
  );
  assert.equal(rtAudit.score, 100);
  assert.equal(rtAudit.maxScore, 100);
  assert.equal(rtAudit.formatScore, 100);
  assert.equal(rtAudit.physicalScore, 100);
  assert.equal(rtAudit.errorCount, 0);
}

// 2. Quyết định legal basis punctuation check catches missing ";"
const qdTpl = PRESET_TEMPLATES.find((t) => t.id === 'tpl-quyet-dinh')!;
const badQd = {
  ...qdTpl.doc,
  id: 'bad-qd',
  updatedAt: '',
  paragraphs: [
    'Căn cứ Luật Giáo dục', // missing ;
    'Theo đề nghị của Văn phòng nhà trường,',
    'QUYẾT ĐỊNH:',
    'Điều 1. Nội dung thử nghiệm./.',
  ],
};
const badQdAudit = auditDocument(badQd);
const qdCheck = badQdAudit.items.find((i) => i.id === 'qd-can-cu');
assert.ok(qdCheck && qdCheck.severity === 'warning', 'Expected qd-can-cu warning');
console.log('QD basis check caught:', qdCheck.detail);

// 3. Hardened PII anonymizer: name, custom keyword, email, CCCD (12 & 9 digits), phone + integrity verifier
const p =
  'Ông Nguyễn Văn An (CCCD 052095001234, CMND 215123456) thuộc Tổ Văn thư gửi qua vanphong@donvi-mau.edu.vn hoặc gọi (0269) 382.1234./.';
const anon = anonymizeDocumentPii([p], 'Nguyễn Văn An', ['Tổ Văn thư']);
console.log('ANONYMIZED:', anon.paragraphs[0]);
assert.ok(anon.paragraphs[0].includes('[HO_TEN_1]'));
assert.ok(anon.paragraphs[0].includes('[TU_KHOA_1]'));
assert.ok(anon.paragraphs[0].includes('[CCCD_1]'));
assert.ok(anon.paragraphs[0].includes('[CCCD_2]'));
assert.ok(anon.paragraphs[0].includes('[EMAIL_1]'));
assert.ok(anon.paragraphs[0].includes('[SDT_1]'));
assert.equal(restoreDocumentPii(anon.paragraphs[0], anon.entries), p);

const missing = verifyPlaceholderIntegrity(
  anon.paragraphs[0],
  anon.paragraphs[0].replace('[CCCD_1]', '052095XXXXXX')
);
assert.deepEqual(missing, ['[CCCD_1]']);
console.log('PLACEHOLDER VERIFY caught missing:', missing);

console.log('\nALL POLISH VERIFICATION TESTS PASSED!');
