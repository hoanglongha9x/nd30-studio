import assert from 'node:assert/strict';
import { Packer } from 'docx';
import { PRESET_TEMPLATES } from '../src/data/templates.ts';
import { auditDocument } from '../src/utils/nd30Auditor.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import {
  anonymizeDocumentPii,
  restoreDocumentPii,
} from '../src/utils/aiAdvisor.ts';

// 1. Check all compliant presets score 100/100 and round-trip 120/120 with 0 errors
for (const tpl of PRESET_TEMPLATES) {
  if (tpl.id === 'tpl-loi-test') continue;
  const doc = { ...tpl.doc, id: tpl.id, updatedAt: '' };
  const baseAudit = auditDocument(doc);
  console.log(
    `${doc.docType} (${doc.docNumber}) -> base: ${baseAudit.score}/${baseAudit.maxScore}`
  );
  assert.equal(baseAudit.score, baseAudit.maxScore, `Preset failed: ${tpl.id}`);

  const buf = await Packer.toBuffer(buildDocxDocument(doc));
  const imp = await importDocxFromBuffer(buf, `${tpl.id}.docx`);
  const rtAudit = auditDocument(imp.doc);
  console.log(
    `  round-trip docx -> ${imp.doc.docType} (${imp.doc.docNumber}): ${rtAudit.score}/${rtAudit.maxScore}, errors=${rtAudit.errorCount}`
  );
  assert.equal(
    imp.doc.docType,
    doc.docType,
    `Round-trip docType mismatch for ${tpl.id}`
  );
  assert.equal(
    rtAudit.errorCount,
    0,
    `Round-trip errors for ${tpl.id}: ${JSON.stringify(
      rtAudit.items.filter((i) => i.severity !== 'pass')
    )}`
  );
}

// 2. Check PII anonymizer & restorer
const sampleP =
  'Đề nghị ông Nguyễn Văn An gửi danh sách qua vanphong@donvi-mau.edu.vn hoặc gọi (0269) 382.1234 trước ngày 15 tháng 3 năm 2026./.';
const anon = anonymizeDocumentPii([sampleP], 'Nguyễn Văn An');
console.log('\nANONYMIZED:', anon.paragraphs[0]);
console.log('ENTRIES:', anon.entries);
assert.ok(!anon.paragraphs[0].includes('Nguyễn Văn An'));
assert.ok(!anon.paragraphs[0].includes('vanphong@donvi-mau.edu.vn'));
assert.ok(!anon.paragraphs[0].includes('382.1234'));
const restored = restoreDocumentPii(anon.paragraphs[0], anon.entries);
assert.equal(restored, sampleP, 'Restore did not match original!');
console.log('PII ROUND-TRIP: OK');
console.log('\nALL DOC-TYPE & PII TESTS PASSED!');
