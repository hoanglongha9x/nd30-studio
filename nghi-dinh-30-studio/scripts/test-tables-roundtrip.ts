import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { Packer } from 'docx';
import { PRESET_TEMPLATES } from '../src/data/templates.ts';
import { auditDocument, applyAllFixes } from '../src/utils/nd30Auditor.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import {
  getParagraphLines,
  getTableBlocks,
  makeTableBlockFromCells,
  standardizeTimeFormat,
} from '../src/utils/blocks.ts';

const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const khTpl = PRESET_TEMPLATES.find((t) => t.id === 'tpl-ke-hoach')!;
const khDoc = { ...khTpl.doc, id: 'kh-test', updatedAt: '' };
assert.equal(auditDocument(khDoc).score, 100);
assert.equal(getTableBlocks(khDoc.blocks).length, 2);

const khBuf = await Packer.toBuffer(buildDocxDocument(khDoc));
writeFileSync(resolve(baseDir, 'docs/ke_hoach_2_bang_test.docx'), khBuf);

const zip = await JSZip.loadAsync(khBuf);
const docXml = await zip.file('word/document.xml')!.async('string');
assert.ok(docXml.includes('<w:tblHeader'), 'Missing <w:tblHeader/> in exported table');
assert.ok(docXml.includes('<w:cantSplit'), 'Missing <w:cantSplit/> in exported table');

const imported = await importDocxFromBuffer(khBuf, 'ke_hoach_2_bang_test.docx');
assert.deepEqual(
  imported.doc.blocks.map((b) => b.type),
  ['text', 'table', 'text', 'table', 'text']
);

const impTables = getTableBlocks(imported.doc.blocks);
assert.equal(impTables.length, 2);
assert.equal(impTables[0].caption, 'Bảng 1. Tiến độ tổ chức tập huấn');
assert.deepEqual(
  impTables[0].rows[0].map((c) => c.text),
  ['STT', 'Nội dung chuyên đề', 'Thời gian', 'Đơn vị phụ trách']
);
assert.equal(impTables[0].rows.length, 3);
assert.equal(impTables[1].caption, 'Bảng 2. Dự toán kinh phí dự kiến');
assert.equal(impTables[1].rows[1][3].text, '3.500.000');

const rtAudit = auditDocument(imported.doc);
assert.equal(rtAudit.score, 100);
assert.equal(rtAudit.errorCount, 0);
assert.equal(rtAudit.warningCount, 0);
console.log('KH 2-table round-trip: 100/100 (0 errors, 0 warnings)');

assert.equal(
  standardizeTimeFormat('Họp từ 7h30 đến 8h00, nộp trước 23h00.'),
  'Họp từ 07 giờ 30 phút đến 08 giờ 00 phút, nộp trước 23 giờ 00 phút.'
);

const badTpl = PRESET_TEMPLATES.find((t) => t.id === 'tpl-loi-test')!;
const badDoc = {
  ...badTpl.doc,
  id: 'bad-anti-100',
  updatedAt: '',
  blocks: [
    ...badTpl.doc.blocks,
    makeTableBlockFromCells(
      [
        [{ text: 'STT', bold: true }, { text: '', bold: true }],
        [{ text: '1' }, { text: '' }],
      ],
      { hasHeaderRow: true }
    ),
  ],
};
const badAudit = auditDocument(badDoc);
const ids = new Set(badAudit.items.filter((i) => i.severity !== 'pass').map((i) => i.id));
assert.ok(ids.has('nd-time-format'));
assert.ok(ids.has('nd-raw-table-text'));
assert.ok(ids.has('nd-table-format'));

const fixedLines = getParagraphLines(applyAllFixes(badDoc).blocks).join('\n');
assert.ok(fixedLines.includes('07 giờ 30 phút'));
assert.ok(fixedLines.includes('08 giờ 00 phút'));
assert.ok(fixedLines.includes('23 giờ 00 phút'));

console.log('ALL TABLES ROUND-TRIP & ANTI-FAKE-100 TESTS PASSED!');
