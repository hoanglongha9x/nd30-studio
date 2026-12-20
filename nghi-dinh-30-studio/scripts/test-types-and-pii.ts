import assert from 'node:assert/strict';
import { Packer } from 'docx';
import { PRESET_TEMPLATES } from '../src/data/templates.ts';
import { auditDocument } from '../src/utils/nd30Auditor.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';

for (const tpl of PRESET_TEMPLATES) {
  if (tpl.id === 'tpl-loi-test') continue;
  const doc = { ...tpl.doc, id: tpl.id, updatedAt: '' };
  assert.equal(auditDocument(doc).score, 100);
  const buf = await Packer.toBuffer(buildDocxDocument(doc));
  const imp = await importDocxFromBuffer(buf, `${tpl.id}.docx`);
  const rt = auditDocument(imp.doc);
  assert.equal(imp.doc.docType, doc.docType);
  assert.equal(rt.errorCount, 0);
}
console.log('ALL 6 DOC TYPES ROUND-TRIP PASSED!');
